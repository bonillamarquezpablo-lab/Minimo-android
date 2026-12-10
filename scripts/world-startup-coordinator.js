'use strict';
(function attachWorldStartupCoordinator(root) {
  const now = () => {
    try { return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now(); }
    catch (_) { return Date.now(); }
  };
  let latest = Object.freeze({ status: 'idle', startedAt: null, finishedAt: null, currentStep: null, steps: [], error: null });

  function snapshot() {
    return {
      status: latest.status,
      startedAt: latest.startedAt,
      finishedAt: latest.finishedAt,
      durationMs: latest.durationMs ?? null,
      currentStep: latest.currentStep,
      steps: latest.steps.map(step => ({ ...step })),
      error: latest.error
    };
  }

  function publish(onProgress) {
    if (typeof onProgress !== 'function') return;
    try { onProgress(snapshot()); } catch (_) { /* Diagnostics must never break startup. */ }
  }

  function createCancellationController() {
    const NativeController = root && root.AbortController;
    if (typeof NativeController === 'function') return new NativeController();

    // Small fallback for older embedded browsers. It deliberately implements only the
    // AbortSignal surface used by startup tasks, without depending on DOM Event classes.
    let aborted = false;
    let reason;
    const listeners = new Set();
    const signal = {
      get aborted() { return aborted; },
      get reason() { return reason; },
      addEventListener(type, listener) { if (type === 'abort' && typeof listener === 'function') { if (aborted) listener({ type: 'abort', target: signal }); else listeners.add(listener); } },
      removeEventListener(type, listener) { if (type === 'abort') listeners.delete(listener); }
    };
    return {
      signal,
      abort(nextReason) {
        if (aborted) return;
        aborted = true;
        reason = nextReason;
        for (const listener of Array.from(listeners)) {
          try { listener({ type: 'abort', target: signal }); } catch (_) { /* One listener cannot block cancellation. */ }
        }
        listeners.clear();
      }
    };
  }

  async function run(steps, options = {}) {
    if (!Array.isArray(steps) || steps.length === 0) throw new TypeError('World startup requires at least one preparation step.');
    if (latest.status === 'running') throw new Error('World startup coordinator is already running.');
    const startedAt = now();
    const records = [];
    const onProgress = options.onProgress;
    latest = { status: 'running', startedAt, finishedAt: null, durationMs: null, currentStep: null, steps: records, error: null };
    publish(onProgress);

    for (const step of steps) {
      if (!step || typeof step.id !== 'string' || typeof step.run !== 'function') {
        latest.status = 'failed';
        latest.error = 'Every world startup step requires a stable id and run function.';
        latest.finishedAt = now();
        latest.durationMs = Math.max(0, latest.finishedAt - startedAt);
        publish(onProgress);
        throw new TypeError(latest.error);
      }
      const record = {
        id: step.id, label: String(step.label || step.id), status: 'pending',
        startedAt: null, finishedAt: null, durationMs: null, result: null,
        error: null, cancelled: false
      };
      records.push(record);
      if (step.enabled === false) {
        record.status = 'skipped';
        record.finishedAt = now();
        record.durationMs = 0;
        latest.currentStep = step.id;
        publish(onProgress);
        continue;
      }

      record.status = 'running';
      record.startedAt = now();
      latest.currentStep = step.id;
      publish(onProgress);
      let timer = null;
      const timeoutMs = Math.max(1000, Number(step.timeoutMs || options.stepTimeoutMs || 180000));
      const controller = createCancellationController();
      let cleanupCalled = false;
      const cancel = reason => {
        if (!controller.signal.aborted) {
          try { controller.abort(reason); } catch (_) { /* Cancellation is best-effort on legacy runtimes. */ }
        }
        if (cleanupCalled) return;
        cleanupCalled = true;
        if (typeof step.cancel === 'function') {
          try {
            const cleanup = step.cancel({ id: step.id, startedAt: record.startedAt, signal: controller.signal, reason });
            if (cleanup && typeof cleanup.catch === 'function') cleanup.catch(() => {});
          } catch (_) { /* Cleanup must never mask the original startup failure. */ }
        }
        record.cancelled = true;
      };
      try {
        const work = Promise.resolve().then(() => step.run({
          id: step.id,
          startedAt: record.startedAt,
          signal: controller.signal
        }));
        const timeout = new Promise((_, reject) => {
          timer = root.setTimeout(() => {
            const error = new Error('Step timed out after ' + timeoutMs + ' ms: ' + step.id);
            cancel(error);
            reject(error);
          }, timeoutMs);
        });
        record.result = await Promise.race([work, timeout]);
        if (typeof step.validate === 'function' && step.validate(record.result) !== true) {
          throw new Error('World startup step did not satisfy its acceptance check: ' + step.id);
        }
        record.status = 'ready';
        record.finishedAt = now();
        record.durationMs = Math.max(0, record.finishedAt - record.startedAt);
      } catch (error) {
        cancel(error);
        record.status = 'failed';
        record.finishedAt = now();
        record.durationMs = Math.max(0, record.finishedAt - record.startedAt);
        record.error = String(error && error.message || error).slice(0, 500);
        latest.status = 'failed';
        latest.finishedAt = record.finishedAt;
        latest.durationMs = Math.max(0, latest.finishedAt - startedAt);
        latest.error = { step: step.id, message: record.error };
        publish(onProgress);
        throw error;
      } finally {
        if (timer !== null) root.clearTimeout(timer);
      }
      publish(onProgress);
    }

    latest.status = 'ready';
    latest.currentStep = null;
    latest.finishedAt = now();
    latest.durationMs = Math.max(0, latest.finishedAt - startedAt);
    publish(onProgress);
    return snapshot();
  }

  const api = Object.freeze({ run, snapshot });
  if (root) root.ELSNWorldStartupCoordinator = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
