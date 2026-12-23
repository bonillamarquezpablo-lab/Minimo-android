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
      scene: { initialViewReady: true, criticalMeshesReady: true, checkedMeshes: 146, notReadyCriticalMeshes: 0, stableReadySamples: 3, allMeshesReady: false, waitingItemsAfter: 27 },
      audioRequiredForEntry: false,
      fauna: { required: true, complete: true, state: 'ready-before-entry' },
      npcRoster: { gameplayReady: true, modelsReady: false, state: 'queued-after-entry' },
      npcVisuals: { gameplayActorsReady: true, modelsReady: false, nearbyFallbackCount: 2 }
    }
  },
  recorder: { worldReady: true, consoleErrors: [], runtimeErrors: [], unhandledRejections: [] },
  player: { modelReady: true, loading: false, realPlayerMeshCount: 1, fallbackVisible: false }
};
const resources = ready.resourceGate.resources;
const altered = patch => ({ ...ready, resourceGate: { ready: true, resources: { ...resources, ...patch } } });
assert.equal(isCompletedStartupSnapshot(ready), true);
assert.equal(isCompletedStartupSnapshot({ ...ready, bootFailed: true }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, resourceGate: { ready: false } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, recorder: { ...ready.recorder, worldReady: false } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, recorder: { ...ready.recorder, runtimeErrors: ['boom'] } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, fallbackVisible: true } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, realPlayerMeshCount: 0 } }), false);
assert.equal(isCompletedStartupSnapshot({ ...ready, player: { ...ready.player, loading: true } }), false);
assert.equal(isCompletedStartupSnapshot(altered({ worldPreparation: { status: 'running' } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ audioRequiredForEntry: true })), false);
assert.equal(isCompletedStartupSnapshot(altered({ scene: { initialViewReady: false } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ scene: { ...resources.scene, checkedMeshes: 0 } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ scene: { ...resources.scene, criticalMeshesReady: false } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ scene: { ...resources.scene, notReadyCriticalMeshes: 1 } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ scene: { ...resources.scene, stableReadySamples: 2 } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ spatialIndex: { ready: false, deferred: true, state: 'queued-after-entry' } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ spatialIndex: { ready: true, deferred: true, state: 'ready' } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ fauna: { required: true, complete: false } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ fauna: { required: false, complete: false } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ npcRoster: { gameplayReady: false, modelsReady: false } })), false);
assert.equal(isCompletedStartupSnapshot(altered({ npcVisuals: { gameplayActorsReady: false, modelsReady: false, nearbyFallbackCount: 2 } })), false);
assert.equal(isCompletedStartupSnapshot(null), false);
console.log('Startup readiness core: PASS');
