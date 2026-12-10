'use strict';
const assert = require('node:assert/strict');
const { isCompletedStartupSnapshot } = require('./startup-readiness-core.cjs');

const ready = {
  bootFailed: false,
  resourceGate: {
    ready: true,
    resources: {
      worldPreparation: { status: 'ready' },
      spatialIndex: { ready: true, deferred: false, state: 'ready' },
      scene: { initialViewReady: true, allMeshesReady: false, waitingItemsAfter: 27 },
      audioRequiredForEntry: false,
      fauna: { required: true, complete: true, state: 'ready-before-entry' },
      npcVisuals: { ready: true, nearbyFallbackCount: 0 }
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
const resources = ready.resourceGate.resources;
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, worldPreparation: { status: 'running' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, audioRequiredForEntry: true } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, scene: { initialViewReady: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, spatialIndex: { ready: false, deferred: true, state: 'queued-after-entry' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, spatialIndex: { ready: true, deferred: true, state: 'ready' } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, fauna: { required: true, complete: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, fauna: { required: false, complete: false } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, npcVisuals: { ready: false, nearbyFallbackCount: 2 } } } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: true, resources: { ...resources, npcVisuals: { ready: true, nearbyFallbackCount: 1 } } } }), false);
assert.equal(isCompletedStartupSnapshot(null), false);
console.log('Startup readiness core: PASS');
