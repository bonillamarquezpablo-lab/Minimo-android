'use strict';
const assert = require('node:assert/strict');
const coordinator = require('./world-startup-coordinator.js');

async function main() {
  const order = [];
  const result = await coordinator.run([
    { id: 'assets', timeoutMs: 2000, run: async () => { order.push('assets:start'); await Promise.resolve(); order.push('assets:end'); return { count: 13 }; }, validate: value => value.count === 13 },
    { id: 'optional-performance-content', enabled: false, run: async () => { throw new Error('must not run'); } },
    { id: 'spatial-index', timeoutMs: 2000, run: async () => { order.push('spatial'); return true; }, validate: value => value === true }
  ]);
  assert.deepEqual(order, ['assets:start', 'assets:end', 'spatial']);
  assert.equal(result.status, 'ready');
  assert.equal(result.steps[0].status, 'ready');
  assert.equal(result.steps[1].status, 'skipped');
  assert.equal(result.steps[2].status, 'ready');

  await assert.rejects(() => coordinator.run([
    { id: 'broken-contract', timeoutMs: 2000, run: async () => ({ ready: false }), validate: value => value.ready === true }
  ]), /acceptance check/);
  assert.equal(coordinator.snapshot().status, 'failed');
  assert.equal(coordinator.snapshot().steps[0].status, 'failed');

  let timedOutSignal = null;
  await assert.rejects(() => coordinator.run([
    { id: 'hung-step', timeoutMs: 1000, run: ({ signal }) => { timedOutSignal = signal; return new Promise(() => {}); } }
  ]), /timed out/);
  assert.equal(timedOutSignal && timedOutSignal.aborted, true, 'A timed-out startup task must receive cancellation so it can release pending work.');
  assert.equal(coordinator.snapshot().error.step, 'hung-step');
  console.log('World startup coordinator contracts: PASS');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
