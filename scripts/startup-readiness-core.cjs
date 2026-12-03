'use strict';
function isCompletedStartupSnapshot(snapshot) {
  if (!snapshot || snapshot.bootFailed === true) return false;
  const recorder = snapshot.recorder;
  const player = snapshot.player;
  const resourceGate = snapshot.resourceGate;
  if (!recorder || !player || !resourceGate || resourceGate.ready !== true) return false;
  const resources = resourceGate.resources || {};
  const preparation = resources.worldPreparation;
  const spatial = resources.spatialIndex;
  const scene = resources.scene;
  const fauna = resources.fauna;
  const clean = value => Array.isArray(value) && value.length === 0;
  return recorder.worldReady === true &&
    preparation?.status === 'ready' &&
    spatial?.ready === true &&
    spatial?.exclusionComplete === true &&
    scene?.allMeshesReady === true &&
    scene?.waitingItemsAfter === 0 &&
    resources.audioRequiredForEntry === true &&
    fauna?.complete === true &&
    recorder.playerModelReady === true &&
    player.modelReady === true &&
    player.loading === false &&
    Number(player.realPlayerMeshCount) > 0 &&
    player.fallbackVisible === false &&
    (!resourceGate || resourceGate.ready === true) &&
    clean(recorder.consoleErrors) &&
    clean(recorder.runtimeErrors) &&
    clean(recorder.unhandledRejections);
}
module.exports = { isCompletedStartupSnapshot };
