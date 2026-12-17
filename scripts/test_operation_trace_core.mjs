import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./operation-trace-core.js', import.meta.url), 'utf8');
const timers = new Map();
let nextTimer = 1;

function IDBObjectStore() { this.name = 'villagers'; this.resultToReturn = null; }
IDBObjectStore.prototype.get = function () {
  const handlers = {};
  return { result: this.resultToReturn, addEventListener(name, callback) {
    handlers[name] = callback;
    if (name === 'success') queueMicrotask(() => handlers.success?.());
  } };
};

class FakeXMLHttpRequest {
  constructor() { this.listeners = new Map(); this.status = 200; this.response = null; }
  addEventListener(name, callback) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(callback);
  }
  removeEventListener(name, callback) { this.listeners.get(name)?.delete(callback); }
  dispatch(name) { for (const callback of this.listeners.get(name) || []) callback.call(this, { type: name, target: this }); }
  open(method, url) { this.method = method; this.url = url; return this; }
  send() { queueMicrotask(() => this.dispatch('loadend')); }
}

const pendingImports = [];
const scene = { name: 'test-scene' };
class FakeAssetContainer {
  constructor() {
    this.meshes = [{ name: 'wolf-mesh' }];
    this.skeletons = [{ name: 'wolf-rig' }];
    this.animationGroups = [{ name: 'wolf-idle' }];
  }
  instantiateModelsToScene() {
    return {
      rootNodes: [{ name: 'wolf-root' }],
      skeletons: this.skeletons,
      animationGroups: this.animationGroups
    };
  }
  addAllToScene() {}
}
const SceneLoader = {
  ImportMeshAsync(...args) {
    return new Promise(resolve => pendingImports.push(() => resolve({
      meshes: [{ name: 'imported-mesh' }], skeletons: [{ name: 'imported-rig' }],
      animationGroups: [{ name: 'imported-idle' }], args
    })));
  },
  LoadAssetContainerAsync() { return Promise.resolve(new FakeAssetContainer()); },
  AppendAsync() { return Promise.resolve(undefined); }
};

class FakeBlob { constructor(type = 'model/gltf-binary') { this.type = type; } }
class FakeResponse {
  constructor(url) { this.url = url; this.status = 200; }
  blob() { return Promise.resolve(new FakeBlob()); }
}
class FakeURL extends URL {
  static createObjectURL(blob) {
    const id = ++FakeURL.nextId;
    FakeURL.blobs.set('blob:https://game.invalid/' + id, blob);
    return 'blob:https://game.invalid/' + id;
  }
  static revokeObjectURL(url) { FakeURL.blobs.delete(String(url)); }
}
FakeURL.nextId = 0;
FakeURL.blobs = new Map();

const context = {
  IDBObjectStore,
  XMLHttpRequest: FakeXMLHttpRequest,
  BABYLON: { SceneLoader, AssetContainer: FakeAssetContainer },
  Response: FakeResponse,
  Blob: FakeBlob,
  URL: FakeURL,
  location: { href: 'https://game.invalid/' },
  fetch: async () => ({ status: 200 }),
  addEventListener() {},
  performance: { now: (() => { let n = 0; return () => (n += 10); })() },
  setTimeout(fn) { const id = nextTimer++; timers.set(id, fn); return id; },
  clearTimeout(id) { timers.delete(id); },
  Date,
  Promise,
  Map,
  Set,
  WeakMap,
  Object,
  Array,
  Number,
  String,
  Math,
  Error,
  console,
  queueMicrotask
};
context.globalThis = context;
context.window = context;
vm.runInNewContext(source, context);
const trace = context.ELSN_OPERATION_TRACE;
assert.ok(trace, 'runtime tracing API must attach');
assert.equal(trace.version, 1);

let report = trace.snapshot();
assert.equal(report.observers.xhr, true, 'XMLHttpRequest must be intercepted automatically');
assert.equal(report.observers.babylon, true, 'Babylon SceneLoader must be intercepted automatically');
assert.equal(report.observers.fetch, true, 'fetch must be intercepted automatically');

const store = new context.IDBObjectStore();
store.get('villager-17');
store.get('villager-17');
assert.ok(trace.snapshot().records.some(item =>
  item.code === 'duplicate-operation-overlap' && item.operation === 'indexeddb.get'),
  'repeated reads of the same IndexedDB key must be detected automatically');

const first = trace.begin('cache.read', { key: 'villagers' });
const second = trace.begin('cache.read', { key: 'villagers' });
report = trace.snapshot();
assert.ok(report.counters.duplicate >= 1, 'overlapping identical operations must be detected');
assert.ok(report.records.some(item => item.code === 'duplicate-operation-overlap'));
first.end();
second.fail(new Error('cache unavailable'));
report = trace.snapshot();
assert.equal(report.counters.completed, 1);
assert.equal(report.counters.failed, 1);

const result = await trace.run('model.import', async () => 42);
assert.equal(result, 42);
await assert.rejects(() => trace.run('model.import', async () => { throw new Error('GLB failed'); }), /GLB failed/);
trace.reportAnomaly('cache-read-timeout', { operation: 'cache.read', durationMs: 4000 });
report = trace.snapshot();
assert.ok(report.records.some(item => item.code === 'cache-read-timeout'));
assert.ok(report.records.every(item => typeof item.type === 'string'), 'records must be structured');

const cursorBeforeGlb = trace.snapshot().cursor;
const firstImport = context.BABYLON.SceneLoader.ImportMeshAsync('', 'https://cdn.example/models/', 'wolf.glb', scene);
const secondImport = context.BABYLON.SceneLoader.ImportMeshAsync('', 'https://cdn.example/models/', 'wolf.glb', scene);
report = trace.snapshot();
assert.ok(report.records.some(item => item.code === 'duplicate-operation-overlap' &&
  item.operation === 'babylon.ImportMeshAsync'), 'overlapping imports of the same GLB must be detected');
assert.ok(report.active.some(item => item.operation === 'babylon.ImportMeshAsync' &&
  item.details.assetFormat === 'glb' && item.details.resourceKey === 'https://cdn.example/models/wolf.glb'),
  'active GLB imports must expose a stable resource identity');
assert.ok(report.active.some(item => typeof item.details.origin === 'string' && item.details.origin.length > 0),
  'GLB imports must retain the initiating call-site stack');
for (const complete of pendingImports.splice(0)) complete();
await Promise.all([firstImport, secondImport]);

await context.BABYLON.SceneLoader.LoadAssetContainerAsync(
  'https://cdn.example/models/', 'deer.glb', scene);
await context.BABYLON.SceneLoader.AppendAsync(
  'https://cdn.example/models/', 'village.glb', scene);
report = trace.snapshot({ since: cursorBeforeGlb });
assert.ok(report.records.some(item => item.operation === 'babylon.LoadAssetContainerAsync'));
assert.ok(report.records.some(item => item.operation === 'babylon.AppendAsync'));
assert.ok(report.records.some(item => item.operation === 'babylon.ImportMeshAsync' &&
  item.type === 'operation-finish' && item.status === 'ok'),
  'Babylon import completions must be recorded');

const xhrCursor = trace.snapshot().cursor;
const xhrOne = new context.XMLHttpRequest();
xhrOne.open('GET', 'https://cdn.example/models/wolf.glb');
xhrOne.send();
const xhrTwo = new context.XMLHttpRequest();
xhrTwo.open('GET', 'https://cdn.example/models/wolf.glb');
xhrTwo.send();
report = trace.snapshot({ since: xhrCursor });
assert.ok(report.records.some(item => item.code === 'duplicate-operation-overlap' &&
  item.operation === 'network.xhr'), 'duplicate GLB XHR requests must be detected');
assert.ok(report.records.some(item => item.operation === 'network.xhr' &&
  item.transport === 'xhr' && item.assetFormat === 'glb'));

const fetchResponse = await context.fetch('https://cdn.example/models/boar.glb');
assert.equal(fetchResponse.status, 200);

const idbBlob = new context.Blob();
store.resultToReturn = idbBlob;
const idbCursor = trace.snapshot().cursor;
store.get('cached-wolf-glb');
await Promise.resolve();
const idbUrl = context.URL.createObjectURL(idbBlob);
await context.BABYLON.SceneLoader.LoadAssetContainerAsync('', idbUrl, scene, null, '.glb');
const idbTrace = trace.snapshot({ since: idbCursor });
const idbReadFinish = idbTrace.records.find(item => item.operation === 'indexeddb.get' &&
  item.type === 'operation-finish' && item.blobId);
const idbModelImport = idbTrace.records.find(item => item.operation === 'babylon.LoadAssetContainerAsync' &&
  item.type === 'operation-start' && item.blobId);
assert.ok(idbReadFinish, 'IndexedDB reads returning a GLB Blob must expose its stable identity');
assert.equal(idbModelImport?.blobId, idbReadFinish.blobId,
  'the GLB identity from IndexedDB must be preserved through Blob URL creation into Babylon');
context.URL.revokeObjectURL(idbUrl);

const response = new context.Response('https://cdn.example/models/wolf.glb');
const blob = await response.blob();
const objectUrl = context.URL.createObjectURL(blob);
const blobImport = context.BABYLON.SceneLoader.LoadAssetContainerAsync('', objectUrl, scene);
const blobContainer = await blobImport;
report = trace.snapshot();
const blobImportStart = report.records.find(item => item.operation === 'babylon.LoadAssetContainerAsync' &&
  item.type === 'operation-start' && item.sourceKind === 'blob' &&
  item.resourceKey === 'https://cdn.example/models/wolf.glb');
assert.ok(blobImportStart, 'GLB imports through blob URLs must be traced');
assert.equal(blobImportStart.resourceKey, 'https://cdn.example/models/wolf.glb',
  'blob imports must remain correlated with the original fetched resource');
assert.ok(blobImportStart.blobId, 'blob imports must expose a bounded, local blob identity');
const blobImportFinish = report.records.find(item => item.operation === 'babylon.LoadAssetContainerAsync' &&
  item.type === 'operation-finish' && item.status === 'ok' &&
  item.resourceKey === blobImportStart.resourceKey && item.blobId === blobImportStart.blobId);
assert.equal(blobImportFinish.meshCount, 1, 'GLB import completion must record model resource counts');
const instance = blobContainer.instantiateModelsToScene(name => name + '_instance', false);
assert.equal(instance.rootNodes.length, 1);
report = trace.snapshot();
const mountFinish = report.records.find(item => item.operation === 'babylon.instantiateModelsToScene' &&
  item.type === 'operation-finish' && item.status === 'ok');
assert.ok(mountFinish, 'AssetContainer model instantiation must be recorded as a separate mount phase');
assert.equal(mountFinish.resourceKey, 'https://cdn.example/models/wolf.glb',
  'the character mount phase must retain the original GLB resource identity');
assert.equal(mountFinish.parentOperationId, blobImportFinish.id,
  'the character mount phase must be linked to the GLB import that created its container');
assert.equal(mountFinish.rootNodeCount, 1);
assert.equal(mountFinish.skeletonCount, 1);
assert.equal(mountFinish.animationGroupCount, 1);
context.URL.revokeObjectURL(objectUrl);

const afterCurrentCursor = trace.snapshot().cursor;
assert.equal(trace.snapshot({ since: afterCurrentCursor }).records.length, 0,
  'incremental snapshots must not repeat records already consumed');
const newSpan = trace.begin('incremental.probe');
newSpan.end();
const incremental = trace.snapshot({ since: afterCurrentCursor });
assert.ok(incremental.records.length > 0 && incremental.records.every(item => item.seq > afterCurrentCursor),
  'incremental snapshots must contain only events newer than their cursor');
assert.equal(incremental.sessionId, trace.sessionId, 'all records must belong to one trace session');

const boundedCursor = trace.snapshot().cursor;
for (let i = 0; i < 300; i++) trace.begin('bounded.' + i).end();
report = trace.snapshot();
assert.ok(report.records.length <= 240, 'record buffer must remain bounded');
assert.ok(report.counters.dropped > 0, 'dropped evidence must be counted');
const afterOverflow = trace.snapshot({ since: boundedCursor });
assert.ok(afterOverflow.droppedSinceCursor > 0,
  'incremental snapshots must disclose events evicted before the next sample could collect them');

const gameEntry = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inspector = fs.readFileSync(new URL('../inspector/phase1-live.js', import.meta.url), 'utf8');
const serviceWorker = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
assert.ok(gameEntry.includes('./scripts/operation-trace-core.js?v=1'),
  'the game entry must load the tracer before runtime work');
assert.ok(inspector.includes('snapshot({ since: operationTraceCursor })'),
  'Inspector samples must consume only new operation trace events');
assert.ok(inspector.includes('        operationTrace,') && inspector.includes('operationTraceCursor'),
  'incremental operation traces must be included in exported session evidence');
assert.ok(inspector.includes('operationTraceSessionId'),
  'the Inspector must reset the cursor when the player starts a new trace session');
assert.ok(inspector.includes('latestAnomalies') && inspector.includes('traceSummary'),
  'the live Inspector quick diagnostic must surface recent operation anomalies and observer status');
const traceShellEntry = '"./scripts/operation-trace-core.js?v=1"';
assert.ok(serviceWorker.includes(traceShellEntry), 'the tracer must be precached for offline startup');
assert.ok(serviceWorker.includes('url.pathname.endsWith("/scripts/operation-trace-core.js")'),
  'the tracer must be served from the offline shell cache');
const requiredShell = serviceWorker.split('const REQUIRED_SHELL_FILES = [')[1]?.split('];')[0] || '';
assert.ok(requiredShell.includes(traceShellEntry),
  'the tracer must be a required offline shell resource');

console.log('Operation tracing core, GLB/XHR instrumentation and incremental Inspector integration: PASS');
