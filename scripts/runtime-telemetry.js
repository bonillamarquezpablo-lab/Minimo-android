(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.document && !root.__ELSN_RUNTIME_TELEMETRY__) {
    root.__ELSN_RUNTIME_TELEMETRY__ = api.install(root);
  }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";

  const VERSION = 1;
  const MAX_EVENTS = 240;
  const DEFAULTS = Object.freeze({
    cacheReadSlowMs: 1200,
    indexedDbReadSlowMs: 1500,
    fetchSlowMs: 5000,
    genericSlowMs: 1800,
    pendingWarningMs: 9000
  });

  function install(root) {
    if (!root || root.__ELSN_RUNTIME_TELEMETRY__) return root && root.__ELSN_RUNTIME_TELEMETRY__;
    const startedAt = new Date().toISOString();
    const startedClock = clock();
    const events = [];
    const pending = new Map();
    const activeByKey = new Map();
    const recentByKey = new Map();
    const totals = Object.create(null);
    const patched = [];
    let sequence = 0;
    let operationId = 0;
    let watchdog = null;
    let disposed = false;

    function clock() {
      try {
        if (root.performance && typeof root.performance.now === "function") return root.performance.now();
      } catch (_) {}
      return Date.now();
    }

    function cleanText(value, limit) {
      return String(value == null ? "" : value).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, limit || 220);
    }

    function safeUrl(value) {
      let raw = "";
      try {
        raw = typeof value === "string" ? value : value && (value.url || value.href) || "";
        if (!raw) return "unknown-resource";
        const base = root.location && root.location.href || "https://local.invalid/";
        const parsed = new URL(String(raw), base);
        return (parsed.origin === "null" ? "" : parsed.origin) + parsed.pathname;
      } catch (_) {
        return cleanText(raw, 260).split("?")[0].split("#")[0] || "unknown-resource";
      }
    }

    function safeKey(value) {
      if (value === undefined || value === null) return "unspecified";
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        return cleanText(value, 120);
      }
      if (Array.isArray(value)) return "array-key[" + value.length + "]";
      return "complex-key";
    }

    function increment(category, field) {
      if (!totals[category]) totals[category] = { calls: 0, completed: 0, errors: 0, slow: 0, duplicates: 0 };
      totals[category][field] = (totals[category][field] || 0) + 1;
    }

    function emit(type, data) {
      if (disposed) return null;
      const event = Object.assign({
        sequence: ++sequence,
        at: new Date().toISOString(),
        elapsedMs: Number(Math.max(0, clock() - startedClock).toFixed(1)),
        type
      }, data || {});
      events.push(event);
      if (events.length > MAX_EVENTS) events.shift();
      increment("events", type);
      return event;
    }

    function removeActive(identity, id) {
      const set = activeByKey.get(identity);
      if (!set) return;
      set.delete(id);
      if (!set.size) activeByKey.delete(identity);
    }

    function scheduleWatchdog() {
      if (watchdog || !pending.size || disposed || typeof root.setTimeout !== "function") return;
      watchdog = root.setTimeout(() => {
        watchdog = null;
        const now = clock();
        for (const operation of pending.values()) {
          const ageMs = now - operation.startedClock;
          if (!operation.slowReported && ageMs >= operation.slowAfterMs) {
            operation.slowReported = true;
            increment(operation.category, "slow");
            emit("slow-operation", {
              operationId: operation.id,
              category: operation.category,
              key: operation.key,
              ageMs: Number(ageMs.toFixed(1)),
              thresholdMs: operation.slowAfterMs,
              detail: operation.detail
            });
          }
          if (!operation.pendingReported && ageMs >= DEFAULTS.pendingWarningMs) {
            operation.pendingReported = true;
            emit("operation-still-pending", {
              operationId: operation.id,
              category: operation.category,
              key: operation.key,
              ageMs: Number(ageMs.toFixed(1)),
              detail: operation.detail,
              note: "La operación sigue pendiente; la instrumentación no la cancela ni cambia su resultado."
            });
          }
        }
        scheduleWatchdog();
      }, 1000);
    }

    function startOperation(category, key, detail, options) {
      const opts = options || {};
      const id = ++operationId;
      const safeCategory = cleanText(category || "other", 60);
      const safeResource = cleanText(key || "unspecified", 260);
      const identity = safeCategory + "|" + safeResource;
      const startedClockAt = clock();
      const existing = activeByKey.get(identity);
      if (existing && existing.size) {
        increment(safeCategory, "duplicates");
        emit("duplicate-read", {
          category: safeCategory,
          key: safeResource,
          operationId: id,
          firstOperationId: existing.values().next().value,
          concurrentCount: existing.size + 1,
          detail: cleanText(detail || "", 160)
        });
      }
      const now = startedClockAt;
      const recent = recentByKey.get(identity) || [];
      const recentStarts = recent.filter(value => now - value < 1800);
      recentStarts.push(now);
      recentByKey.set(identity, recentStarts);
      if (recentStarts.length >= 3) {
        const lastReported = recentByKey.get(identity + "|reported") || 0;
        if (now - lastReported > 1800) {
          recentByKey.set(identity + "|reported", now);
          emit("repeated-read-candidate", {
            category: safeCategory,
            key: safeResource,
            countInWindow: recentStarts.length,
            windowMs: 1800,
            detail: cleanText(detail || "", 160)
          });
        }
      }

      const operation = {
        id,
        category: safeCategory,
        key: safeResource,
        detail: cleanText(detail || "", 160),
        startedClock: startedClockAt,
        startedAt: new Date().toISOString(),
        slowAfterMs: Number.isFinite(opts.slowAfterMs) ? Math.max(100, opts.slowAfterMs) :
          safeCategory === "cache-read" ? DEFAULTS.cacheReadSlowMs :
          safeCategory === "indexeddb-read" ? DEFAULTS.indexedDbReadSlowMs :
          safeCategory === "fetch" || safeCategory === "xhr" ? DEFAULTS.fetchSlowMs : DEFAULTS.genericSlowMs,
        slowReported: false,
        pendingReported: false
      };
      pending.set(id, operation);
      if (!activeByKey.has(identity)) activeByKey.set(identity, new Set());
      activeByKey.get(identity).add(id);
      increment(safeCategory, "calls");
      scheduleWatchdog();

      let finished = false;
      return function finish(status, error, extra) {
        if (finished) return;
        finished = true;
        const durationMs = Number(Math.max(0, clock() - startedClockAt).toFixed(1));
        pending.delete(id);
        removeActive(identity, id);
        if (!pending.size && watchdog && typeof root.clearTimeout === "function") {
          root.clearTimeout(watchdog);
          watchdog = null;
        }
        const result = status || "complete";
        if (result === "error") {
          increment(safeCategory, "errors");
          emit("operation-error", {
            operationId: id,
            category: safeCategory,
            key: safeResource,
            durationMs,
            error: cleanText(error && (error.message || error) || "unknown-error", 300),
            detail: operation.detail
          });
        } else {
          increment(safeCategory, "completed");
          if (operation.slowReported) {
            emit("slow-operation-completed", {
              operationId: id,
              category: safeCategory,
              key: safeResource,
              durationMs,
              detail: operation.detail
            });
          }
        }
        if (extra && typeof extra === "object" && Object.keys(extra).length) {
          emit("operation-metadata", {
            operationId: id,
            category: safeCategory,
            key: safeResource,
            metadata: extra
          });
        }
      };
    }

    function observePromise(category, key, promise, detail, options) {
      const finish = startOperation(category, key, detail, options);
      try {
        Promise.resolve(promise).then(
          () => finish("complete"),
          error => finish("error", error)
        );
      } catch (error) {
        finish("error", error);
      }
      return promise;
    }

    function observeRequest(category, key, request, detail, options) {
      const finish = startOperation(category, key, detail, options);
      if (!request || typeof request.addEventListener !== "function") {
        finish("complete", null, { requestObservable: false });
        return request;
      }
      let settled = false;
      const done = (status, error) => {
        if (settled) return;
        settled = true;
        finish(status, error);
      };
      request.addEventListener("success", () => done("complete"), { once: true });
      request.addEventListener("error", () => done("error", request.error || "IndexedDB request failed"), { once: true });
      return request;
    }

    function patchMethod(target, name, createWrapper) {
      if (!target || typeof target[name] !== "function") return false;
      const original = target[name];
      try {
        const wrapped = createWrapper(original);
        Object.defineProperty(target, name, { configurable: true, writable: true, value: wrapped });
        patched.push(() => {
          try { if (target[name] === wrapped) Object.defineProperty(target, name, { configurable: true, writable: true, value: original }); } catch (_) {}
        });
        return true;
      } catch (_) {
        return false;
      }
    }

    patchMethod(root, "fetch", original => function elsnObservedFetch(input, init) {
      const url = safeUrl(input);
      const method = cleanText(init && init.method || input && input.method || "GET", 12).toUpperCase();
      let result;
      try {
        result = original.apply(this, arguments);
      } catch (error) {
        const finish = startOperation("fetch", method + " " + url, "fetch");
        finish("error", error);
        throw error;
      }
      return observePromise("fetch", method + " " + url, result, "fetch");
    });

    try {
      if (root.caches && typeof root.caches.open === "function") {
        patchMethod(root.caches, "open", original => function elsnObservedCacheOpen(name) {
          const result = original.apply(this, arguments);
          return observePromise("cache-open", cleanText(name || "unnamed-cache", 120), result, "CacheStorage.open");
        });
      }
    } catch (_) {}

    try {
      const cachePrototype = root.Cache && root.Cache.prototype;
      for (const method of ["match", "matchAll"]) {
        patchMethod(cachePrototype, method, original => function elsnObservedCacheRead(request) {
          const key = safeUrl(request);
          const result = original.apply(this, arguments);
          return observePromise("cache-read", key, result, "Cache." + method);
        });
      }
      for (const method of ["add", "addAll", "put", "delete"]) {
        patchMethod(cachePrototype, method, original => function elsnObservedCacheWrite(request) {
          const key = method === "addAll" && Array.isArray(request)
            ? request.map(safeUrl).slice(0, 6).join(",") : safeUrl(request);
          const result = original.apply(this, arguments);
          return observePromise("cache-write", key, result, "Cache." + method);
        });
      }
    } catch (_) {}

    try {
      const storePrototype = root.IDBObjectStore && root.IDBObjectStore.prototype;
      const readMethods = ["get", "getKey", "getAll", "getAllKeys", "count", "openCursor", "openKeyCursor"];
      const writeMethods = ["put", "add", "delete", "clear"];
      for (const method of readMethods.concat(writeMethods)) {
        const category = readMethods.includes(method) ? "indexeddb-read" : "indexeddb-write";
        patchMethod(storePrototype, method, original => function elsnObservedIndexedDbRequest(key) {
          const dbName = this.transaction && this.transaction.db && this.transaction.db.name || "unknown-db";
          const identity = dbName + "/" + cleanText(this.name || "unknown-store", 100) + "/" + safeKey(key);
          const result = original.apply(this, arguments);
          return observeRequest(category, identity, result, "IDBObjectStore." + method);
        });
      }
    } catch (_) {}

    try {
      const idb = root.indexedDB;
      if (idb && typeof idb.open === "function") {
        patchMethod(idb, "open", original => function elsnObservedIndexedDbOpen(name) {
          const request = original.apply(this, arguments);
          return observeRequest("indexeddb-open", cleanText(name || "unnamed-db", 120), request, "indexedDB.open");
        });
      }
    } catch (_) {}

    try {
      const xhrPrototype = root.XMLHttpRequest && root.XMLHttpRequest.prototype;
      if (xhrPrototype && typeof xhrPrototype.open === "function" && typeof xhrPrototype.send === "function") {
        patchMethod(xhrPrototype, "open", original => function elsnObservedXhrOpen(method, url) {
          this.__elsnTelemetryRequest = {
            method: cleanText(method || "GET", 12).toUpperCase(),
            url: safeUrl(url)
          };
          return original.apply(this, arguments);
        });
        patchMethod(xhrPrototype, "send", original => function elsnObservedXhrSend() {
          const request = this.__elsnTelemetryRequest || { method: "GET", url: "unknown-resource" };
          const finish = startOperation("xhr", request.method + " " + request.url, "XMLHttpRequest");
          const done = status => finish(status, status === "error" ? "XMLHttpRequest failed" : null);
          try {
            this.addEventListener("loadend", () => done("complete"), { once: true });
            this.addEventListener("error", () => done("error"), { once: true });
            this.addEventListener("timeout", () => done("error"), { once: true });
            this.addEventListener("abort", () => done("error"), { once: true });
          } catch (_) {}
          try { return original.apply(this, arguments); }
          catch (error) { done("error"); throw error; }
        });
      }
    } catch (_) {}

    try {
      if (typeof root.addEventListener === "function") {
        root.addEventListener("error", event => emit("runtime-error", {
          message: cleanText(event && (event.message || event.error && event.error.message) || "Runtime error", 320),
          source: safeUrl(event && event.filename || ""),
          line: Number(event && event.lineno) || null
        }));
        root.addEventListener("unhandledrejection", event => emit("unhandled-rejection", {
          message: cleanText(event && event.reason && (event.reason.message || event.reason) || "Unhandled rejection", 320)
        }));
      }
    } catch (_) {}

    try {
      if (typeof root.PerformanceObserver === "function") {
        const observer = new root.PerformanceObserver(list => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === "longtask" && entry.duration >= 50) {
              emit("long-task", {
                durationMs: Number(entry.duration.toFixed(1)),
                startTimeMs: Number(entry.startTime.toFixed(1))
              });
            } else if (entry.entryType === "resource" && entry.duration >= 1500) {
              emit("slow-resource", {
                key: safeUrl(entry.name),
                initiatorType: cleanText(entry.initiatorType || "unknown", 40),
                durationMs: Number(entry.duration.toFixed(1)),
                transferSize: Number.isFinite(entry.transferSize) ? entry.transferSize : null
              });
            }
          }
        });
        try { observer.observe({ entryTypes: ["longtask", "resource"] }); } catch (_) {
          try { observer.observe({ type: "longtask", buffered: true }); } catch (_) {}
        }
      }
    } catch (_) {}

    function snapshot(options) {
      const opts = options || {};
      const since = Math.max(0, Number(opts.sinceSequence) || 0);
      const max = Math.min(80, Math.max(1, Number(opts.maxEvents) || 30));
      const firstSequence = events.length ? events[0].sequence : sequence + 1;
      const selected = events.filter(event => event.sequence > since).slice(-max);
      const pendingOperations = Array.from(pending.values()).map(item => ({
        operationId: item.id,
        category: item.category,
        key: item.key,
        ageMs: Number(Math.max(0, clock() - item.startedClock).toFixed(1)),
        slowReported: item.slowReported
      })).sort((a, b) => b.ageMs - a.ageMs).slice(0, 20);
      let build = "unknown";
      try { build = root.document.querySelector('meta[name="el-sin-nombre-build"]')?.content || "unknown"; } catch (_) {}
      let memory = null;
      try {
        const value = root.performance && root.performance.memory;
        if (value) memory = {
          usedJSHeapSizeBytes: Number.isFinite(value.usedJSHeapSize) ? value.usedJSHeapSize : null,
          totalJSHeapSizeBytes: Number.isFinite(value.totalJSHeapSize) ? value.totalJSHeapSize : null,
          jsHeapLimitBytes: Number.isFinite(value.jsHeapSizeLimit) ? value.jsHeapSizeLimit : null
        };
      } catch (_) {}
      return {
        version: VERSION,
        sessionId: sessionId,
        startedAt,
        capturedAt: new Date().toISOString(),
        gameBuild: build,
        lastSequence: sequence,
        events: selected,
        eventsTruncated: since > 0 && since < firstSequence - 1,
        pendingOperations,
        pendingCount: pending.size,
        totals: JSON.parse(JSON.stringify(totals)),
        memory,
        device: {
          userAgent: cleanText(root.navigator && root.navigator.userAgent || "", 180),
          gpuRenderer: null
        }
      };
    }

    const sessionId = (() => {
      try { return root.crypto && typeof root.crypto.randomUUID === "function" ? root.crypto.randomUUID() : "runtime-" + Date.now().toString(36); }
      catch (_) { return "runtime-" + Date.now().toString(36); }
    })();

    emit("telemetry-started", { version: VERSION, gameBuild: (function () {
      try { return root.document.querySelector('meta[name="el-sin-nombre-build"]')?.content || "unknown"; } catch (_) { return "unknown"; }
    })() });

    const api = Object.freeze({
      version: VERSION,
      sessionId,
      snapshot,
      track(label, promise, options) {
        const opts = options || {};
        return observePromise(cleanText(opts.category || "tracked-operation", 60),
          cleanText(label || "unnamed-operation", 180), promise, "Explicit tracked operation",
          { slowAfterMs: opts.slowAfterMs });
      },
      start(category, key, detail, options) {
        return startOperation(category, key, detail, options);
      },
      record(type, details) { return emit(cleanText(type || "custom-event", 60), details); },
      dispose() {
        disposed = true;
        if (watchdog && typeof root.clearTimeout === "function") root.clearTimeout(watchdog);
        watchdog = null;
        while (patched.length) patched.pop()();
      }
    });
    try { Object.defineProperty(root, "__ELSN_RUNTIME_TELEMETRY__", { configurable: true, value: api }); }
    catch (_) { root.__ELSN_RUNTIME_TELEMETRY__ = api; }
    return api;
  }

  return Object.freeze({ VERSION, install });
});