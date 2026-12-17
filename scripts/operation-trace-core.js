/* EL SIN NOMBRE · lightweight runtime operation tracing.
 * Bounded, local-only diagnostics. Never changes game readiness or rejects game work.
 */
(function attachOperationTrace(root) {
  'use strict';
  if (!root || root.ELSN_OPERATION_TRACE) return;
  const VERSION = 1;
  const LIMIT = 240;
  const DUPLICATE_WINDOW_MS = 1800;
  const SLOW_OPERATION_MS = 4000;
  const records = [];
  const active = new Map();
  const recent = new Map();
  const counters = { started: 0, completed: 0, failed: 0, timedOut: 0, duplicate: 0, slow: 0, dropped: 0 };
  const now = () => {
    try { return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now(); }
    catch (_) { return Date.now(); }
  };
  const stamp = () => {
    try { return new Date().toISOString(); } catch (_) { return null; }
  };
  const clean = (value, max = 180) => String(value == null ? '' : value)
    .replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  const push = record => {
    records.push(Object.assign({ at: stamp() }, record));
    if (records.length > LIMIT) { records.shift(); counters.dropped++; }
    try {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
        root.dispatchEvent(new root.CustomEvent('elsn:diagnostic', { detail: records[records.length - 1] }));
      }
    } catch (_) { /* Diagnostics must never affect gameplay. */ }
  };
  const keyFor = (name, key) => clean(key == null ? name : key, 220);
  function begin(name, options = {}) {
    const label = clean(name, 100) || 'unnamed-operation';
    const key = keyFor(label, options.key);
    const started = now();
    const id = 'op-' + (++counters.started);
    const previous = recent.get(key);
    const concurrent = active.get(key);
    if (concurrent && concurrent.size) {
      counters.duplicate++;
      push({ type: 'anomaly', code: 'duplicate-operation-overlap', severity: 'warning',
        operation: label, key, activeCount: concurrent.size, previousOperationIds: Array.from(concurrent).slice(0, 4) });
    } else if (previous && started - previous.started <= DUPLICATE_WINDOW_MS && options.detectRapidRepeat !== false) {
      counters.duplicate++;
      push({ type: 'anomaly', code: 'rapid-duplicate-operation', severity: 'info',
        operation: label, key, intervalMs: Number((started - previous.started).toFixed(1)) });
    }
    recent.set(key, { started, id });
    if (!active.has(key)) active.set(key, new Set());
    active.get(key).add(id);
    push({ type: 'operation-start', id, operation: label, key });
    let finished = false;
    let timer = null;
    const finish = (status, error) => {
      if (finished) return null;
      finished = true;
      if (timer !== null) root.clearTimeout(timer);
      const durationMs = Math.max(0, now() - started);
      const group = active.get(key);
      if (group) { group.delete(id); if (!group.size) active.delete(key); }
      counters[status === 'ok' ? 'completed' : status === 'timeout' ? 'timedOut' : 'failed']++;
      if (durationMs >= (Number(options.slowMs) || SLOW_OPERATION_MS)) {
        counters.slow++;
        push({ type: 'anomaly', code: 'slow-operation', severity: 'warning', id, operation: label, key, durationMs: Number(durationMs.toFixed(1)) });
      }
      const result = { type: 'operation-finish', id, operation: label, key, status, durationMs: Number(durationMs.toFixed(1)),
        error: error ? clean(error.message || error, 260) : null };
      push(result);
      return result;
    };
    const timeoutMs = Number(options.timeoutMs);
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = root.setTimeout(() => {
        counters.timedOut++;
        finish('timeout', new Error('Diagnostic timeout after ' + timeoutMs + ' ms'));
      }, timeoutMs);
    }
    return Object.freeze({
      id,
      end: () => finish('ok'),
      fail: error => finish('failed', error),
      snapshot: () => ({ id, operation: label, key, elapsedMs: Number(Math.max(0, now() - started).toFixed(1)), finished })
    });
  }
  async function run(name, operation, options = {}) {
    const span = begin(name, options);
    try {
      const result = await (typeof operation === 'function' ? operation() : operation);
      span.end();
      return result;
    } catch (error) {
      span.fail(error);
      throw error;
    }
  }
  function reportAnomaly(code, details = {}) {
    const allowed = ['cache-read-duplicate', 'cache-read-timeout', 'resource-load-failed',
      'readiness-stalled', 'dependency-cycle-suspected', 'custom'];
    const safeCode = allowed.includes(code) ? code : 'custom';
    push({ type: 'anomaly', code: safeCode, severity: details.severity || 'warning',
      operation: clean(details.operation || ''), key: clean(details.key || ''),
      durationMs: Number.isFinite(Number(details.durationMs)) ? Number(details.durationMs) : null,
      message: clean(details.message || '', 260), evidence: details.evidence && typeof details.evidence === 'object' ? details.evidence : null });
  }
  function snapshot() {
    return { schema: VERSION, capturedAt: stamp(), counters: Object.assign({}, counters),
      active: Array.from(active.entries()).flatMap(([key, ids]) => Array.from(ids).map(id => ({ key, id }))),
      records: records.slice(-LIMIT) };
  }
  function clear() { records.length = 0; recent.clear(); }
  function installFetchObserver() {
    if (typeof root.fetch !== 'function' || root.fetch.__elsnTraceWrapped) return false;
    const original = root.fetch;
    function tracedFetch(input, init) {
      let url = '';
      try { url = typeof input === 'string' ? input : input && input.url || ''; } catch (_) {}
      const span = begin('fetch', { key: 'fetch:' + clean(url, 220), slowMs: 2500, detectRapidRepeat: true });
      let result;
      try { result = original.apply(this, arguments); }
      catch (error) { span.fail(error); throw error; }
      return Promise.resolve(result).then(response => {
        if (!response || response.ok === false) span.fail(new Error('HTTP ' + (response && response.status)));
        else span.end();
        return response;
      }, error => { span.fail(error); throw error; });
    }
    try { Object.defineProperty(tracedFetch, '__elsnTraceWrapped', { value: true }); root.fetch = tracedFetch; return true; }
    catch (_) { return false; }
  }
  function installErrorObservers() {
    if (typeof root.addEventListener !== 'function' || root.__ELSN_OPERATION_TRACE_ERRORS__) return;
    root.__ELSN_OPERATION_TRACE_ERRORS__ = true;
    root.addEventListener('unhandledrejection', event => {
      reportAnomaly('custom', { severity: 'critical', operation: 'unhandledrejection',
        message: clean(event && event.reason && (event.reason.stack || event.reason.message) || event && event.reason || 'Unhandled promise rejection', 260) });
    });
    root.addEventListener('error', event => {
      reportAnomaly('custom', { severity: 'critical', operation: 'window-error',
        message: clean(event && (event.message || event.error && event.error.message) || 'Unknown window error', 260) });
    });
  }
  const api = Object.freeze({ version: VERSION, begin, run, reportAnomaly, snapshot, clear,
    installFetchObserver, installErrorObservers });
  root.ELSN_OPERATION_TRACE = api;
  try { installFetchObserver(); installErrorObservers(); } catch (_) { /* Optional observers are best-effort. */ }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
