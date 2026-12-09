'use strict';
const assert = require('node:assert/strict');
const { isCompletedStartupSnapshot } = require('./startup-readiness-core.cjs');
const ready = {
  bootFailed: false,
  resourceGate: {
    ready: true,
    resources: {
      worldPreparation: { status: 'ready' },
      spatialIndex: { ready: true, deferred: false, state: 'ready-before-entry' },
      scene: { initialViewReady: true, allMeshesReady: true, waitingItemsAfter: 0 },
      world: { coastalReadyForAllIslands: true, grassAllIslandsPreloaded: true, profile: 'Calidad' },
      audioRequiredForEntry: false,
      fauna: { required: true, complete: true, state: 'ready-before-entry' }
    }
  },
  recorder: { worldReady: true, playerModelReady: true, consoleErrors: [], runtimeErrors: [], unhandledRejections: [] },
  player: { modelReady: true, loading: false, realPlayerMeshCount: 1, fallbackVisible: false }
};
assert.equal(isCompletedStartupSnapshot(ready), true);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, spatialIndex: { ready: false, deferred: true, state: 'queued-after-entry' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { initialViewReady: true, allMeshesReady: false, waitingItemsAfter: 12 } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, fauna: { required: true, complete: false, state: 'loading-after-entry' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, world: { coastalReadyForAllIslands: false, grassAllIslandsPreloaded: false, profile: 'Calidad' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, bootFailed: true }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: false } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, recorder: { ...ready.recorder, worldReady: false } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, recorder: { ...ready.recorder, runtimeErrors: ['boom'] } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, fallbackVisible: true } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, realPlayerMeshCount: 0 } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, loading: true } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, worldPreparation: { status: 'running' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, audioRequiredForEntry: true } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, scene: { initialViewReady: false, waitingItemsAfter: 0 } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, spatialIndex: { ready: false, deferred: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ...ready.resourceGate, resources: { ...ready.resourceGate.resources, fauna: { required: true, complete: false } } } }), false);
assert.equal(isCompletedStartupSnapshot(null), false);
console.log('Startup readiness core: PASS');
