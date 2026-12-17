import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('./operation-trace-core.js', import.meta.url), 'utf8');
const timers = new Map();
let nextTimer = 1;
function IDBObjectStore() { this.name = 'villagers'; }
IDBObjectStore.prototype.get = function () { return { addEventListener() {} }; };
const context = {
  IDBObjectStore,
  performance: { now: (() => { let n = 0; return () => (n += 10); })() },
  setTimeout(fn) { const id = nextTimer++; timers.set(id, fn); return id; },
  clearTimeout(id) { timers.delete(id); },
  Date,
  Promise,
  Map,
  Set,
  Object,
  Array,
  Number,
  String,
  Math,
  Error,
  console
};
context.globalThis = context;
vm.runInNewContext(source, context);
const trace = context.ELSN_OPERATION_TRACE;
assert.ok(trace, 'runtime tracing API must attach');
assert.equal(trace.version, 1);

const store = new context.IDBObjectStore();
store.get('villager-17');
store.get('villager-17');
assert.ok(trace.snapshot().records.some(item => item.code === 'duplicate-operation-overlap' && item.operation === 'indexeddb.get'),
  'repeated reads of the same IndexedDB key must be detected automatically');

const first = trace.begin('cache.read', { key: 'villagers' });
const second = trace.begin('cache.read', { key: 'villagers' });
let report = trace.snapshot();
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

const bounded = trace.snapshot();
for (let i = 0; i < 300; i++) trace.begin('bounded.' + i).end();
assert.ok(trace.snapshot().records.length <= 240, 'record buffer must remain bounded');
assert.ok(trace.snapshot().counters.dropped > 0, 'dropped evidence must be counted');

const gameEntry = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const inspector = fs.readFileSync(new URL('../inspector/phase1-live.js', import.meta.url), 'utf8');
const serviceWorker = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
assert.ok(gameEntry.includes('./scripts/operation-trace-core.js?v=1'), 'the game entry must load the tracer before runtime work');
assert.ok(inspector.includes('win.ELSN_OPERATION_TRACE.snapshot()'), 'Inspector samples must retain runtime operation traces');
assert.ok(inspector.includes('operationTrace:'), 'operation traces must be included in exported session evidence');
const traceShellEntry = '"./scripts/operation-trace-core.js?v=1"';
assert.ok(serviceWorker.includes(traceShellEntry), 'the tracer must be precached for offline startup');
assert.ok(serviceWorker.includes('url.pathname.endsWith("/scripts/operation-trace-core.js")'), 'the tracer must be served from the offline shell cache');
const requiredShell = serviceWorker.split('const REQUIRED_SHELL_FILES = [')[1]?.split('];')[0] || '';
assert.ok(requiredShell.includes(traceShellEntry), 'the tracer must be a required offline shell resource');

console.log('Operation tracing core and Inspector integration: PASS');
