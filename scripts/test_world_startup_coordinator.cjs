'use strict';
const assert = require('node:assert/strict');
const coordinator = require('./world-startup-coordinator.js');

async function main() {
  const order = [];
  let successfulSignal = null;
  const result = await coordinator.run([
    { id: 'assets', timeoutMs: 2000, run: async ({ signal }) => { successfulSignal = signal; order.push('assets:start'); await Promise.resolve(); order.push('assets:end'); return { count: 13 }; }, validate: value => value.count === 13 },
    { id: 'optional-performance-content', enabled: false, run: async () => { throw new Error('must not run'); } },
    { id: 'spatial-index', timeoutMs: 2000, run: async () => { order.push('spatial'); return true; }, validate: value => value === true }
  ]);
  assert.deepEqual(order, ['assets:start', 'assets:end', 'spatial']);
  assert.equal(result.status, 'ready');
  assert.equal(result.steps[0].status, 'ready');
  assert.equal(result.steps[1].status, 'skipped');
  assert.equal(result.steps[2].status, 'ready');
  assert.equal(successfulSignal.aborted, false, 'A successful task must not be aborted.');

  let abortObserved = false;
  let cancelCalls = 0;
  await assert.rejects(() => coordinator.run([
    {
      id: 'hung-step',
      timeoutMs: 1000,
      run: ({ signal }) => new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          abortObserved = true;
          reject(signal.reason || new Error('aborted'));
        }, { once: true });
      }),
      cancel: ({ signal, reason }) => {
        cancelCalls++;
        assert.equal(signal.aborted, true);
        assert.match(String(reason && reason.message), /timed out/);
      }
    }
  ]), /timed out/);
  assert.equal(abortObserved, true, 'A timed-out step must receive an abort signal.');
  assert.equal(cancelCalls, 1, 'A timed-out step cleanup must run exactly once.');
  assert.equal(coordinator.snapshot().error.step, 'hung-step');
  assert.equal(coordinator.snapshot().steps[0].cancelled, true);

  let validationCleanup = 0;
  let validationSignalAborted = false;
  await assert.rejects(() => coordinator.run([
    {
      id: 'broken-contract',
      timeoutMs: 2000,
      run: async ({ signal }) => { validationSignalAborted = signal.aborted; return { ready: false }; },
      validate: value => value.ready === true,
      cancel: ({ signal }) => { validationCleanup++; validationSignalAborted = signal.aborted; }
    }
  ]), /acceptance check/);
  assert.equal(validationCleanup, 1);
  assert.equal(validationSignalAborted, true);
  assert.equal(coordinator.snapshot().status, 'failed');
  assert.equal(coordinator.snapshot().steps[0].status, 'failed');

  console.log('World startup coordinator contracts: PASS');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
