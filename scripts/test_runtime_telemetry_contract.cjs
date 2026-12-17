"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const telemetryModule = require("./runtime-telemetry.js");
const triage = require("./diagnostic-triage-core.js");

function makeRequest() {
  const listeners = new Map();
  return {
    addEventListener(type, callback) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(callback);
    },
    fire(type) {
      for (const callback of listeners.get(type) || []) callback({ type });
    },
    error: null
  };
}

function makeRoot() {
  const eventListeners = new Map();
  const fetchResolvers = [];
  const root = {
    document: {
      querySelector(selector) {
        return selector === 'meta[name="el-sin-nombre-build"]' ? { content: "0.6.test" } : null;
      }
    },
    location: { href: "https://game.test/" },
    navigator: { userAgent: "Telemetry contract test" },
    performance: {
      now: () => Date.now(),
      memory: { usedJSHeapSize: 1024, totalJSHeapSize: 2048, jsHeapSizeLimit: 4096 }
    },
    setTimeout,
    clearTimeout,
    addEventListener(type, callback) {
      if (!eventListeners.has(type)) eventListeners.set(type, []);
      eventListeners.get(type).push(callback);
    },
    fetch() {
      return new Promise(resolve => { fetchResolvers.push(resolve); });
    },
    resolveFetch(value) {
      while (fetchResolvers.length) fetchResolvers.shift()(value);
    },
    Cache: class Cache {
      match() { return Promise.resolve(null); }
      add() { return Promise.resolve(); }
    },
    IDBObjectStore: class IDBObjectStore {
      constructor() {
        this.name = "villagers";
        this.transaction = { db: { name: "elsn-world" } };
      }
      get() { return makeRequest(); }
    },
    caches: {
      open(name) { return Promise.resolve({ name }); }
    },
    crypto: { randomUUID: () => "telemetry-test-session" }
  };
  root.window = root;
  return root;
}

async function main() {
  assert.equal(telemetryModule.VERSION, 1);
  const root = makeRoot();
  const api = telemetryModule.install(root);
  assert.ok(api && typeof api.snapshot === "function", "The runtime API must install.");
  assert.equal(root.__ELSN_RUNTIME_TELEMETRY__, api, "The API must be exposed to the game and Inspector.");

  const firstFetch = root.fetch("/models/villager.glb?cache=one");
  const secondFetch = root.fetch("/models/villager.glb?cache=two");
  const concurrent = api.snapshot();
  assert.ok(concurrent.events.some(event =>
    event.type === "duplicate-read" && event.category === "fetch" &&
    event.key.includes("/models/villager.glb")
  ), "Concurrent requests for the same resource must be flagged even when query strings differ.");
  root.resolveFetch({ ok: true });
  await Promise.all([firstFetch, secondFetch]);

  const cache = new root.Cache();
  const cacheReadA = cache.match("/assets/world.bin");
  const cacheReadB = cache.match("/assets/world.bin");
  await Promise.all([cacheReadA, cacheReadB]);
  assert.ok(api.snapshot().events.some(event =>
    event.type === "duplicate-read" && event.category === "cache-read"
  ), "Concurrent Cache API reads must be observable.");

  const store = new root.IDBObjectStore();
  const requestA = store.get("village-01");
  const requestB = store.get("village-01");
  requestA.fire("success");
  requestB.fire("success");
  assert.ok(api.snapshot().events.some(event =>
    event.type === "duplicate-read" && event.category === "indexeddb-read" &&
    event.key.includes("elsn-world/villagers/village-01")
  ), "Concurrent IndexedDB reads must include database, store and key context.");

  const incremental = api.snapshot({ sinceSequence: concurrent.lastSequence, maxEvents: 20 });
  assert.ok(incremental.events.length > 0, "The Inspector must be able to request only new events.");
  assert.ok(incremental.lastSequence >= concurrent.lastSequence);
  assert.equal(incremental.gameBuild, "0.6.test");
  assert.ok(incremental.memory && incremental.memory.usedJSHeapSizeBytes === 1024);

  const report = triage.analyzeReportSingle({
    sessionId: "telemetry-contract",
    gameBuild: "0.6.test",
    device: { userAgent: "test", gpuRenderer: "Adreno 840" },
    samples: [
      { capturedAt: new Date().toISOString(), runtimeTelemetry: { sessionId: "s1", events: [
        { sequence: 4, type: "duplicate-read", category: "indexeddb-read", key: "elsn-world/villagers/village-01", concurrentCount: 2 },
        { sequence: 5, type: "slow-operation", category: "cache-read", key: "/assets/world.bin", ageMs: 1800, thresholdMs: 1200 },
        { sequence: 6, type: "operation-error", category: "fetch", key: "/assets/bad.glb", error: "404" }
      ] } }
    ]
  });
  assert.ok(report.incidents.some(item => item.code === "duplicate-resource-reads"),
    "Inspector triage must convert duplicate reads into a concrete incident.");
  assert.ok(report.incidents.some(item => item.code === "slow-resource-operations"),
    "Inspector triage must report slow pending cache/resource operations.");
  assert.ok(report.incidents.some(item => item.code === "resource-operation-errors"),
    "Inspector triage must report observed resource operation errors.");
  assert.ok(report.tasks.some(item => item.owner === "Eira"),
    "The resulting investigation must be assigned to the resource/performance specialist.");

  const indexHtml = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8");
  const buildScript = fs.readFileSync(path.join(process.cwd(), "scripts/build_site.py"), "utf8");
  const inspector = fs.readFileSync(path.join(process.cwd(), "inspector/phase1-live.js"), "utf8");
  const agents = fs.readFileSync(path.join(process.cwd(), "inspector/npc-agents.js"), "utf8");
  const workflow = fs.readFileSync(path.join(process.cwd(), ".github/workflows/validate-pr.yml"), "utf8");
  const serviceWorker = fs.readFileSync(path.join(process.cwd(), "sw.js"), "utf8");
  assert.match(indexHtml, /scripts\/runtime-telemetry\.js\?v=__ELSN_GAME_VERSION__/,
    "The runtime hook must load before game initialization.");
  assert.match(buildScript, /runtime-telemetry\.js/,
    "The production site build must package the runtime module.");
  assert.match(inspector, /__ELSN_RUNTIME_TELEMETRY__/,
    "The Inspector must collect telemetry directly from the game frame.");
  assert.match(inspector, /function readRuntimeTelemetry\(win\)/,
    "The Inspector must read runtime diagnostics independently of the world-health API.");
  assert.match(inspector, /if \(typeof win\.getGameHealthDebug !== 'function'\)[\s\S]*if \(!runtimeTelemetry\) return null;[\s\S]*gameStarted: false/,
    "The Inspector must preserve telemetry samples while the game is still booting.");
  assert.match(inspector, /MAX_STARTUP_TELEMETRY_SAMPLES = 180/,
    "Startup evidence must use a hard-bounded three-minute buffer.");
  assert.match(inspector, /startupTelemetrySamples\.push\(sample\)/,
    "The Inspector must retain pre-world startup telemetry.");
  assert.match(inspector, /const bufferedStartupSamples = startupTelemetrySamples\.splice\([\s\S]*for \(const startupSample of bufferedStartupSamples\) recordHistorySample\(startupSample\)/,
    "Startup telemetry must survive the live-session measurement reset.");
  assert.match(inspector, /if \(elapsed >= 180000\) \{[\s\S]*flushStartupTelemetrySamples\(\)/,
    "A stalled startup must keep its diagnostic evidence when the Inspector times out.");
  assert.match(inspector, /sessionId !== lastRuntimeTelemetrySessionId[\s\S]*lastRuntimeTelemetrySequence = 0/,
    "Incremental event cursors must reset when a newly loaded game creates a telemetry session.");
  assert.match(agents, /"Eira":\s*"performance"/,
    "Triage issues assigned to Eira must enter her actual specialist queue.");
  assert.match(serviceWorker, /runtime-telemetry\.js\?v=__ELSN_GAME_VERSION__-runtime-telemetry1/,
    "The runtime telemetry module must be part of the offline shell and mandatory shell cache.");
  assert.match(workflow, /test_runtime_telemetry_contract\.cjs/,
    "The telemetry contract must run in pull-request validation.");

  api.dispose();
  assert.notEqual(root.fetch, undefined);
  console.log("Runtime self-diagnostics and Inspector triage contracts: OK");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
