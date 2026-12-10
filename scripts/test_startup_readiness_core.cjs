'use strict';
const assert = require('node:assert/strict');
const { isCompletedStartupSnapshot } = require('./startup-readiness-core.cjs');
const ready = {
  bootFailed: false,
  resourceGate: {
    ready: true,
    resources: {
      worldPreparation: { status: 'ready' },
      spatialIndex: { ready: false, deferred: true, state: 'queued-after-entry' },
      scene: {
        initialViewReady: true,
        criticalMeshesReady: true,
        checkedMeshes: 146,
        notReadyCriticalMeshes: 0,
        stableReadySamples: 3,
        allMeshesReady: false,
        waitingItemsAfter: 27
      },
      audioRequiredForEntry: false,
      fauna: { required: false, complete: false, state: 'queued-after-entry' }
    }
  },
  recorder: { worldReady: true, playerModelReady: true, consoleErrors: [], runtimeErrors: [], unhandledRejections: [] },
  player: { modelReady: true, loading: false, realPlayerMeshCount: 1, fallbackVisible: false }
};
assert.equal(isCompletedStartupSnapshot(ready), true);
assert.equal(isCompletedStartupSnapshot({ ...ready, bootFailed: true }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: false } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, recorder: { ...ready.recorder, worldReady: false } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, recorder: { ...ready.recorder, runtimeErrors: ['boom'] } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, fallbackVisible: true } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, realPlayerMeshCount: 0 } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, loading: true } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, worldPreparation: { status: 'running' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, audioRequiredForEntry: true } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { initialViewReady: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { ...ready.resourceGate.resources.scene, checkedMeshes: 0 } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { ...ready.resourceGate.resources.scene, criticalMeshesReady: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { ...ready.resourceGate.resources.scene, notReadyCriticalMeshes: 1 } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { ...ready.resourceGate.resources.scene, stableReadySamples: 2 } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, spatialIndex: { ready: false, deferred: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, fauna: { required: true, complete: false } } } }), false);
assert.equal(isCompletedStartupSnapshot(null), false);
console.log('Startup readiness core: PASS');
