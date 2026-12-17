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
  const activeInfo = new Map();
  const observerState = { fetch: false, xhr: false, indexedDb: false, cache: false, blobUrls: false, babylon: false, errors: false };
  const objectUrlIds = new Map();
  const objectUrlInfo = new Map();
  const blobSources = new WeakMap();
  const blobIdentities = new WeakMap();
  let nextBlobId = 0;
  let nextMountId = 0;
  let sequence = 0;
  const sessionId = 'trace-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  let babylonInstallTimer = null;
  let babylonInstallAttempts = 0;
  const now = () => {
    try { return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now(); }
    catch (_) { return Date.now(); }
  };
  const stamp = () => {
    try { return new Date().toISOString(); } catch (_) { return null; }
  };
  const clean = (value, max = 180) => String(value == null ? '' : value)
    .replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  function modelFormat() {
    for (const value of arguments) {
      const match = String(value == null ? '' : value).match(/\.(glb|gltf)(?:$|[?#\s])/i);
      if (match) return match[1].toLowerCase();
      if (/^\s*\.glb\s*$/i.test(String(value || ''))) return 'glb';
      if (/^\s*\.gltf\s*$/i.test(String(value || ''))) return 'gltf';
    }
    return null;
  }
  function describeResource(value, base) {
    const raw = String(value == null ? '' : value).trim().slice(0, 2400);
    if (!raw) return { key: 'unknown-resource', url: null, kind: 'unknown', format: modelFormat(base) };
    if (/^blob:/i.test(raw)) {
      const info = objectUrlInfo.get(raw);
      const blobId = objectUrlIds.get(raw) || info && info.blobId;
      const identity = blobId || ('url-' + fingerprint(raw));
      return { key: info && info.sourceKey || 'blob:' + identity,
        url: info && info.sourceUrl || 'blob:' + identity, kind: 'blob',
        blobId: identity, format: modelFormat(raw, base) || info && info.format || null };
    }
    if (/^data:/i.test(raw)) {
      const identity = raw.length + '-' + fingerprint(raw.slice(0, 512));
      return { key: 'data:' + identity, url: 'data:embedded-' + identity, kind: 'data', format: modelFormat(raw, base) };
    }
    try {
      const URLCtor = root.URL;
      if (typeof URLCtor === 'function') {
        const parsed = new URLCtor(raw, base || (root.location && root.location.href) || undefined);
        parsed.username = '';
        parsed.password = '';
        parsed.search = '';
        parsed.hash = '';
        const url = parsed.origin && parsed.origin !== 'null'
          ? parsed.origin + parsed.pathname : parsed.href;
        return { key: url.slice(0, 360), url: url.slice(0, 360), kind: 'url', format: modelFormat(raw, base) };
      }
    } catch (_) { /* Keep a safe, query-free relative key when URL parsing is unavailable. */ }
    const withoutQuery = raw.split('#')[0].split('?')[0].slice(0, 360);
    return { key: withoutQuery, url: withoutQuery, kind: 'relative', format: modelFormat(raw, base) };
  }
  function sanitizeDetails(details) {
    if (!details || typeof details !== 'object') return {};
    const allowed = ['transport', 'resourceKey', 'resourceUrl', 'assetFormat', 'loaderMethod',
      'httpMethod', 'sceneName', 'meshNames', 'sourceKind', 'blobId', 'origin',
      'meshCount', 'transformNodeCount', 'skeletonCount', 'animationGroupCount', 'rootNodeCount',
      'parentOperationId', 'phase'];
    const safe = {};
    for (const key of allowed) {
      if (!(key in details)) continue;
      const value = details[key];
      if (Array.isArray(value)) safe[key] = value.slice(0, 8).map(item => clean(item, 100));
      else if (typeof value === 'number' && Number.isFinite(value)) safe[key] = value;
      else if (typeof value === 'boolean' || value === null) safe[key] = value;
      else if (value !== undefined) safe[key] = clean(value, key === 'resourceUrl' ? 360 : 180);
    }
    return safe;
  }
  function captureOrigin() {
    try {
      const stack = String(new Error().stack || '').split('\n').slice(1)
        .filter(line => !/operation-trace-core\.js|tracedFetch|tracedXhr|tracedSceneLoader/i.test(line));
      return stack.slice(0, 4).map(line => clean(line, 180)).join(' <- ') || null;
    } catch (_) { return null; }
  }
  const push = record => {
    records.push(Object.assign({ at: stamp(), seq: ++sequence }, record));
    if (records.length > LIMIT) { records.shift(); counters.dropped++; }
    try {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function') {
        root.dispatchEvent(new root.CustomEvent('elsn:diagnostic', { detail: records[records.length - 1] }));
      }
    } catch (_) { /* Diagnostics must never affect gameplay. */ }
  };
  const keyFor = (name, key) => clean(key == null ? name : key, 220);
  function begin(name, options = {}) {
    const details = sanitizeDetails(options.details);
    if (options.captureOrigin) details.origin = captureOrigin();
    const label = clean(name, 100) || 'unnamed-operation';
    const key = keyFor(label, options.key);
    const started = now();
    const id = 'op-' + (++counters.started);
    const previous = recent.get(key);
    const concurrent = active.get(key);
    if (concurrent && concurrent.size) {
      counters.duplicate++;
      push(Object.assign({ type: 'anomaly', code: 'duplicate-operation-overlap', severity: 'warning',
        operation: label, key, activeCount: concurrent.size, previousOperationIds: Array.from(concurrent).slice(0, 4) }, details));
    } else if (previous && started - previous.started <= DUPLICATE_WINDOW_MS && options.detectRapidRepeat !== false) {
      counters.duplicate++;
      push(Object.assign({ type: 'anomaly', code: 'rapid-duplicate-operation', severity: 'info',
        operation: label, key, intervalMs: Number((started - previous.started).toFixed(1)) }, details));
    }
    if (!recent.has(key) && recent.size >= LIMIT * 2) recent.delete(recent.keys().next().value);
    recent.set(key, { started, id });
    if (!active.has(key)) active.set(key, new Set());
    active.get(key).add(id);
    activeInfo.set(id, { id, operation: label, key, started, details });
    push(Object.assign({ type: 'operation-start', id, operation: label, key }, details));
    let finished = false;
    let timer = null;
    const finish = (status, error) => {
      if (finished) return null;
      finished = true;
      if (timer !== null) root.clearTimeout(timer);
      const durationMs = Math.max(0, now() - started);
      const group = active.get(key);
      if (group) { group.delete(id); if (!group.size) active.delete(key); }
      activeInfo.delete(id);
      counters[status === 'ok' ? 'completed' : status === 'timeout' ? 'timedOut' : 'failed']++;
      if (durationMs >= (Number(options.slowMs) || SLOW_OPERATION_MS)) {
        counters.slow++;
        push(Object.assign({ type: 'anomaly', code: 'slow-operation', severity: 'warning', id, operation: label, key, durationMs: Number(durationMs.toFixed(1)) }, details));
      }
      const result = { type: 'operation-finish', id, operation: label, key, status, durationMs: Number(durationMs.toFixed(1)),
        error: error ? clean(error.message || error, 260) : null };
      push(Object.assign(result, details));
      return result;
    };
    const timeoutMs = Number(options.timeoutMs);
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = root.setTimeout(() => {
        finish('timeout', new Error('Diagnostic timeout after ' + timeoutMs + ' ms'));
      }, timeoutMs);
    }
    return Object.freeze({
      id,
      end: () => finish('ok'),
      fail: error => finish('failed', error),
      annotate: patch => Object.assign(details, sanitizeDetails(patch)),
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
  function snapshot(options = {}) {
    const hasCursor = options && Number.isFinite(Number(options.since));
    const since = hasCursor ? Math.max(0, Number(options.since)) : null;
    const selected = since === null ? records.slice(-LIMIT) : records.filter(record => record.seq > since);
    const firstSequence = records.length ? records[0].seq : sequence + 1;
    const droppedSinceCursor = since === null ? 0 : Math.max(0, firstSequence - since - 1);
    return { available: true, schema: VERSION, sessionId, capturedAt: stamp(), cursor: sequence,
      droppedSinceCursor, counters: Object.assign({}, counters), observers: Object.assign({}, observerState),
      active: Array.from(activeInfo.values()).map(item => ({
        id: item.id, operation: item.operation, key: item.key,
        elapsedMs: Number(Math.max(0, now() - item.started).toFixed(1)),
        details: Object.assign({}, item.details)
      })),
      records: selected.slice(-LIMIT) };
  }
  function clear() { records.length = 0; recent.clear(); }
  function installFetchObserver() {
    if (typeof root.fetch !== 'function') return false;
    if (root.fetch.__elsnTraceWrapped) return true;
    const original = root.fetch;
    function tracedFetch(input, init) {
      let url = '';
      try { url = typeof input === 'string' ? input : input && input.url || ''; } catch (_) {}
      const resource = describeResource(url);
      const span = begin('network.fetch', {
        key: 'network:' + resource.key, slowMs: resource.format ? 2500 : SLOW_OPERATION_MS,
        timeoutMs: resource.format ? 120000 : 15000, detectRapidRepeat: true, captureOrigin: !!resource.format,
        details: { transport: 'fetch', resourceKey: resource.key, resourceUrl: resource.url,
          assetFormat: resource.format, sourceKind: resource.kind }
      });
      let result;
      try { result = original.apply(this, arguments); }
      catch (error) { span.fail(error); throw error; }
      return Promise.resolve(result).then(response => {
        if (!response || Number(response.status) >= 400) span.fail(new Error('HTTP ' + (response && response.status)));
        else span.end();
        return response;
      }, error => { span.fail(error); throw error; });
    }
    try { Object.defineProperty(tracedFetch, '__elsnTraceWrapped', { value: true }); root.fetch = tracedFetch; observerState.fetch = true; return true; }
    catch (_) { return false; }
  }
  function fingerprint(value) {
    let source = '';
    try {
      source = typeof value === 'string' || typeof value === 'number' ? String(value)
        : value && typeof value === 'object' && typeof value.url === 'string' ? value.url
        : value === undefined ? 'all' : Object.prototype.toString.call(value);
    } catch (_) { source = typeof value; }
    let hash = 2166136261;
    for (let i = 0; i < source.length; i++) { hash ^= source.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(16);
  }
  function identifyBlob(blob) {
    if (!blob || typeof blob !== 'object') return null;
    let id = blobIdentities.get(blob);
    if (!id) {
      id = 'blob-' + (++nextBlobId);
      blobIdentities.set(blob, id);
    }
    return id;
  }
  function installIndexedDBObserver() {
    const proto = root.IDBObjectStore && root.IDBObjectStore.prototype;
    if (!proto) return false;
    let installed = false;
    for (const method of ['get', 'getKey', 'getAll', 'getAllKeys', 'count', 'openCursor', 'openKeyCursor']) {
      const original = proto[method];
      if (typeof original !== 'function' || original.__elsnTraceWrapped) continue;
      function tracedIDBRead() {
        const store = clean(this && this.name || 'unknown-store', 100);
        const key = 'idb:' + store + ':' + fingerprint(arguments[0]);
        const span = begin('indexeddb.' + method, { key, slowMs: 1200, timeoutMs: 10000, detectRapidRepeat: true });
        let request;
        try { request = original.apply(this, arguments); }
        catch (error) { span.fail(error); throw error; }
        if (request && typeof request.addEventListener === 'function') {
          request.addEventListener('success', () => {
            try {
              const value = request.result;
              const blob = typeof root.Blob === 'function'
                ? value instanceof root.Blob ? value
                  : value && value.blob instanceof root.Blob ? value.blob : null
                : null;
              if (blob) span.annotate({ blobId: identifyBlob(blob),
                assetFormat: modelFormat(blob.type), sourceKind: 'indexeddb-blob' });
            } catch (_) { /* IndexedDB tracing must not inspect or mutate application values. */ }
            span.end();
          }, { once: true });
          request.addEventListener('error', () => span.fail(request.error || new Error('IndexedDB read failed')), { once: true });
        } else span.end();
        return request;
      }
      try {
        Object.defineProperty(tracedIDBRead, '__elsnTraceWrapped', { value: true });
        proto[method] = tracedIDBRead;
        installed = true;
      } catch (_) { /* A locked browser prototype simply disables this observer. */ }
    }
    observerState.indexedDb = installed;
    return installed;
  }
  function installCacheObserver() {
    const prototypes = [root.Cache && root.Cache.prototype, root.CacheStorage && root.CacheStorage.prototype].filter(Boolean);
    let installed = false;
    for (const proto of prototypes) {
      for (const method of ['match', 'matchAll', 'keys', 'put', 'add', 'addAll', 'delete']) {
        const original = proto[method];
        if (typeof original !== 'function' || original.__elsnTraceWrapped) continue;
        function tracedCacheOperation() {
          let requestUrl = '';
          try { requestUrl = arguments[0] && arguments[0].url || arguments[0] || ''; } catch (_) {}
          const resource = describeResource(requestUrl);
          const span = begin('cache.' + method, {
            key: 'cache-api:' + method + ':' + resource.key,
            slowMs: 1200, timeoutMs: 15000, detectRapidRepeat: true,
            details: { transport: 'cache-api', resourceKey: resource.key,
              resourceUrl: resource.url, assetFormat: resource.format, sourceKind: resource.kind }
          });
          let result;
          try { result = original.apply(this, arguments); }
          catch (error) { span.fail(error); throw error; }
          return Promise.resolve(result).then(value => { span.end(); return value; }, error => { span.fail(error); throw error; });
        }
        try {
          Object.defineProperty(tracedCacheOperation, '__elsnTraceWrapped', { value: true });
          proto[method] = tracedCacheOperation;
          installed = true;
        } catch (_) { /* A locked browser prototype simply disables this observer. */ }
      }
    }
    observerState.cache = installed;
    return installed;
  }
  function installXMLHttpRequestObserver() {
    const proto = root.XMLHttpRequest && root.XMLHttpRequest.prototype;
    if (!proto || typeof proto.open !== 'function' || typeof proto.send !== 'function') return false;
    if (proto.send.__elsnTraceWrapped && proto.open.__elsnTraceWrapped) return true;
    const originalOpen = proto.open;
    const originalSend = proto.send;
    const requestInfo = new WeakMap();
    function tracedOpen(method, url) {
      const result = originalOpen.apply(this, arguments);
      const resource = describeResource(url);
      requestInfo.set(this, { method: clean(method, 16).toUpperCase(), resource });
      return result;
    }
    function tracedSend() {
      const info = requestInfo.get(this);
      let span = null;
      if (info && typeof this.addEventListener === 'function') {
        const resource = info.resource;
        span = begin('network.xhr', {
          key: 'network:' + resource.key, slowMs: resource.format ? 2500 : SLOW_OPERATION_MS,
          timeoutMs: resource.format ? 120000 : 15000,
          detectRapidRepeat: true, captureOrigin: !!resource.format,
          details: { transport: 'xhr', httpMethod: info.method, resourceKey: resource.key,
            resourceUrl: resource.url, assetFormat: resource.format, sourceKind: resource.kind }
        });
        let terminalEvent = null;
        const detach = [];
        const remove = (name, handler) => {
          try { this.removeEventListener(name, handler); } catch (_) {}
        };
        const finish = (status, failure) => {
          if (!span) return;
          const current = span;
          span = null;
          for (const pair of detach) remove(pair[0], pair[1]);
          detach.length = 0;
          if (status === 'error') current.fail(failure || new Error('XMLHttpRequest network error'));
          else if (status === 'abort') current.fail(new Error('XMLHttpRequest aborted'));
          else if (status === 'timeout') current.fail(new Error('XMLHttpRequest timed out'));
          else {
            let code = 0;
            try { code = Number(this.status) || 0; } catch (_) {}
            if (code >= 400) current.fail(new Error('HTTP ' + code));
            else current.end();
          }
        };
        const onLoadEnd = () => {
          try {
            if (this.response && typeof this.response === 'object' && info.resource.url &&
                (typeof root.Blob !== 'function' || this.response instanceof root.Blob)) {
              blobSources.set(this.response, info.resource.url);
            }
          } catch (_) { /* Blob correlation is best-effort; the XHR trace remains valid. */ }
          finish(terminalEvent || 'loadend');
        };
        const onError = () => { terminalEvent = 'error'; finish('error'); };
        const onAbort = () => { terminalEvent = 'abort'; finish('abort'); };
        const onTimeout = () => { terminalEvent = 'timeout'; finish('timeout'); };
        const handlers = [['loadend', onLoadEnd], ['error', onError], ['abort', onAbort], ['timeout', onTimeout]];
        try {
          for (const pair of handlers) {
            this.addEventListener(pair[0], pair[1]);
            detach.push(pair);
          }
        } catch (_) {
          finish('loadend');
        }
      }
      try { return originalSend.apply(this, arguments); }
      catch (error) { if (span) finish('error', error); throw error; }
    }
    try {
      Object.defineProperty(tracedOpen, '__elsnTraceWrapped', { value: true });
      Object.defineProperty(tracedSend, '__elsnTraceWrapped', { value: true });
      proto.open = tracedOpen;
      proto.send = tracedSend;
      observerState.xhr = proto.open === tracedOpen && proto.send === tracedSend;
      return observerState.xhr;
    } catch (_) { return false; }
  }
  function installResponseBlobObserver() {
    const proto = root.Response && root.Response.prototype;
    if (!proto || typeof proto.blob !== 'function') return false;
    if (proto.blob.__elsnTraceWrapped) return true;
    const original = proto.blob;
    function tracedResponseBlob() {
      const responseUrl = clean(this && this.url || '', 2400);
      let result;
      try { result = original.apply(this, arguments); }
      catch (error) { throw error; }
      return Promise.resolve(result).then(blob => {
        if (blob && typeof blob === 'object' && responseUrl) blobSources.set(blob, responseUrl);
        return blob;
      });
    }
    try {
      Object.defineProperty(tracedResponseBlob, '__elsnTraceWrapped', { value: true });
      proto.blob = tracedResponseBlob;
      return proto.blob === tracedResponseBlob;
    } catch (_) { return false; }
  }
  function installBlobUrlObserver() {
    const URLCtor = root.URL;
    if (!URLCtor || typeof URLCtor.createObjectURL !== 'function' || typeof URLCtor.revokeObjectURL !== 'function') return false;
    if (URLCtor.createObjectURL.__elsnTraceWrapped && URLCtor.revokeObjectURL.__elsnTraceWrapped) return true;
    const originalCreate = URLCtor.createObjectURL;
    const originalRevoke = URLCtor.revokeObjectURL;
    function tracedCreateObjectURL(object) {
      const url = originalCreate.apply(this, arguments);
      if (object && typeof object === 'object') {
        const id = identifyBlob(object);
        const sourceUrl = blobSources.get(object) || '';
        const source = sourceUrl ? describeResource(sourceUrl) : null;
        objectUrlIds.set(String(url), id);
        objectUrlInfo.set(String(url), { blobId: id,
          sourceKey: source && source.key || null, sourceUrl: source && source.url || null,
          format: source && source.format || modelFormat(object.type) });
        while (objectUrlIds.size > 256) {
          const oldest = objectUrlIds.keys().next().value;
          objectUrlIds.delete(oldest);
          objectUrlInfo.delete(oldest);
        }
      }
      return url;
    }
    function tracedRevokeObjectURL(url) {
      const result = originalRevoke.apply(this, arguments);
      objectUrlIds.delete(String(url));
      objectUrlInfo.delete(String(url));
      return result;
    }
    try {
      Object.defineProperty(tracedCreateObjectURL, '__elsnTraceWrapped', { value: true });
      Object.defineProperty(tracedRevokeObjectURL, '__elsnTraceWrapped', { value: true });
      URLCtor.createObjectURL = tracedCreateObjectURL;
      URLCtor.revokeObjectURL = tracedRevokeObjectURL;
      observerState.blobUrls = URLCtor.createObjectURL === tracedCreateObjectURL && URLCtor.revokeObjectURL === tracedRevokeObjectURL;
      return observerState.blobUrls;
    } catch (_) { return false; }
  }
  function babylonResource(method, args) {
    const importCall = method === 'ImportMeshAsync';
    const rootUrl = String(args[importCall ? 1 : 0] == null ? '' : args[importCall ? 1 : 0]);
    const fileName = String(args[importCall ? 2 : 1] == null ? '' : args[importCall ? 2 : 1]);
    const extension = importCall ? args[5] : args[4];
    const resource = describeResource(fileName || rootUrl, rootUrl);
    const format = modelFormat(fileName, rootUrl, extension) || resource.format;
    if (!format) return null;
    resource.format = format;
    const scene = args[importCall ? 3 : 2];
    const rawMeshes = importCall ? args[0] : null;
    const meshNames = Array.isArray(rawMeshes) ? rawMeshes.slice(0, 8).map(value => clean(value, 80))
      : typeof rawMeshes === 'string' ? [clean(rawMeshes, 80)] : [];
    let sceneName = '';
    try { sceneName = clean(scene && (scene.name || scene.uid) || '', 100); } catch (_) {}
    return { resource, format, sceneName, meshNames };
  }
  function resultCounts(value, fallback) {
    const primary = value && typeof value === 'object' ? value : {};
    const secondary = fallback && typeof fallback === 'object' ? fallback : {};
    const length = (object, key) => Array.isArray(object[key]) ? object[key].length : 0;
    return {
      rootNodeCount: length(primary, 'rootNodes') || length(secondary, 'rootNodes'),
      meshCount: length(primary, 'meshes') || length(secondary, 'meshes'),
      transformNodeCount: length(primary, 'transformNodes') || length(secondary, 'transformNodes'),
      skeletonCount: length(primary, 'skeletons') || length(secondary, 'skeletons'),
      animationGroupCount: length(primary, 'animationGroups') || length(secondary, 'animationGroups')
    };
  }
  function instrumentAssetContainer(container, descriptor, parentOperationId) {
    if (!container || typeof container !== 'object' || container.__elsnOperationMountTrace) return false;
    const methods = ['instantiateModelsToScene', 'addAllToScene'];
    let installed = false;
    for (const method of methods) {
      const original = container[method];
      if (typeof original !== 'function' || original.__elsnTraceWrapped) continue;
      function tracedContainerMount() {
        const mountId = ++nextMountId;
        const span = begin('babylon.' + method, {
          key: 'babylon-mount:' + descriptor.resource.key + ':' + mountId,
          slowMs: 1200, detectRapidRepeat: false, captureOrigin: true,
          details: { transport: 'babylon', loaderMethod: method, phase: 'character-instantiation',
            resourceKey: descriptor.resource.key, resourceUrl: descriptor.resource.url,
            assetFormat: descriptor.format, sourceKind: descriptor.resource.kind,
            blobId: descriptor.resource.blobId || null, sceneName: descriptor.sceneName,
            parentOperationId }
        });
        let result;
        const complete = value => {
          span.annotate(resultCounts(value, container));
          span.end();
          return value;
        };
        try { result = original.apply(this, arguments); }
        catch (error) { span.fail(error); throw error; }
        if (result && typeof result.then === 'function') {
          return Promise.resolve(result).then(complete, error => { span.fail(error); throw error; });
        }
        complete(result);
        return result;
      }
      try {
        Object.defineProperty(tracedContainerMount, '__elsnTraceWrapped', { value: true });
        container[method] = tracedContainerMount;
        if (container[method] === tracedContainerMount) installed = true;
      } catch (_) { /* A frozen container keeps its import trace but cannot expose its mount span. */ }
    }
    try { Object.defineProperty(container, '__elsnOperationMountTrace', { value: true, configurable: true }); } catch (_) {}
    return installed;
  }
  function installBabylonSceneLoaderObserver() {
    const loader = root.BABYLON && root.BABYLON.SceneLoader;
    if (!loader) return false;
    let installed = false;
    for (const method of ['ImportMeshAsync', 'LoadAssetContainerAsync', 'AppendAsync']) {
      const original = loader[method];
      if (typeof original !== 'function') continue;
      if (original.__elsnTraceWrapped) { installed = true; continue; }
      function tracedSceneLoader() {
        const descriptor = babylonResource(method, arguments);
        if (!descriptor) return original.apply(this, arguments);
        const resource = descriptor.resource;
        const span = begin('babylon.' + method, {
          key: 'babylon:' + resource.key, slowMs: 4000, timeoutMs: 120000,
          detectRapidRepeat: true, captureOrigin: true,
          details: { transport: 'babylon', loaderMethod: method, resourceKey: resource.key,
            resourceUrl: resource.url, assetFormat: descriptor.format, sourceKind: resource.kind,
            blobId: resource.blobId || null, sceneName: descriptor.sceneName, meshNames: descriptor.meshNames }
        });
        let result;
        try { result = original.apply(this, arguments); }
        catch (error) { span.fail(error); throw error; }
        return Promise.resolve(result).then(value => {
          span.annotate(resultCounts(value));
          if (method === 'LoadAssetContainerAsync' && value && typeof value === 'object') {
            instrumentAssetContainer(value, descriptor, span.id);
          }
          span.end();
          return value;
        }, error => { span.fail(error); throw error; });
      }
      try {
        Object.defineProperty(tracedSceneLoader, '__elsnTraceWrapped', { value: true });
        loader[method] = tracedSceneLoader;
        if (loader[method] === tracedSceneLoader) installed = true;
      } catch (_) { /* A non-writable loader method remains explicitly unobserved. */ }
    }
    observerState.babylon = installed;
    return installed;
  }
  function scheduleBabylonSceneLoaderObserver() {
    if (observerState.babylon) return true;
    if (babylonInstallTimer !== null || typeof root.setTimeout !== 'function') return false;
    const poll = () => {
      babylonInstallTimer = null;
      if (installBabylonSceneLoaderObserver()) return;
      babylonInstallAttempts++;
      if (babylonInstallAttempts < 600) babylonInstallTimer = root.setTimeout(poll, 100);
      else reportAnomaly('custom', { severity: 'warning', operation: 'babylon-observer-install',
        message: 'No se encontró Babylon.SceneLoader en 60 segundos; las importaciones GLB no están siendo interceptadas.' });
    };
    babylonInstallTimer = root.setTimeout(poll, 100);
    return false;
  }
  function installErrorObservers() {
    if (typeof root.addEventListener !== 'function') return false;
    if (root.__ELSN_OPERATION_TRACE_ERRORS__) { observerState.errors = true; return true; }
    root.__ELSN_OPERATION_TRACE_ERRORS__ = true;
    root.addEventListener('unhandledrejection', event => {
      reportAnomaly('custom', { severity: 'critical', operation: 'unhandledrejection',
        message: clean(event && event.reason && (event.reason.stack || event.reason.message) || event && event.reason || 'Unhandled promise rejection', 260) });
    });
    root.addEventListener('error', event => {
      reportAnomaly('custom', { severity: 'critical', operation: 'window-error',
        message: clean(event && (event.message || event.error && event.error.message) || 'Unknown window error', 260) });
    });
    observerState.errors = true;
    return true;
  }
  const api = Object.freeze({ version: VERSION, sessionId, begin, run, reportAnomaly, snapshot, clear,
    installFetchObserver, installXMLHttpRequestObserver, installResponseBlobObserver, installBlobUrlObserver,
    installBabylonSceneLoaderObserver, installErrorObservers });
  root.ELSN_OPERATION_TRACE = api;
  try {
    installFetchObserver();
    installIndexedDBObserver();
    installCacheObserver();
    installXMLHttpRequestObserver();
    installResponseBlobObserver();
    installBlobUrlObserver();
    observerState.babylon = installBabylonSceneLoaderObserver();
    if (!observerState.babylon) scheduleBabylonSceneLoaderObserver();
    installErrorObservers();
  } catch (_) { /* Optional observers are best-effort. */ }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
