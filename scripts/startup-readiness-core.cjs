'use strict';
function isCompletedStartupSnapshot(snapshot) {
  if (!snapshot || snapshot.bootFailed === true) return false;
  const recorder = snapshot.recorder;
  const player = snapshot.player;
  const resourceGate = snapshot.resourceGate;
  if (!recorder || !player || !resourceGate) return false;
  const resourceGateReady = resourceGate.ready === true;
  if (!resourceGateReady) return false;

  const resources = resourceGate.resources || {};
  const preparation = resources.worldPreparation;
  const spatial = resources.spatialIndex;
  const scene = resources.scene;
  const fauna = resources.fauna;
  const npcRoster = resources.npcRoster;
  const npcVisuals = resources.npcVisuals;
  const clean = value => Array.isArray(value) && value.length === 0;
  const criticalSceneReady = scene?.criticalMeshesReady === true &&
    Number(scene.checkedMeshes) > 0 &&
    Number(scene.notReadyCriticalMeshes) === 0 &&
    Number(scene.stableReadySamples) >= 3;

  // A recoverable startup is complete only when the release's mandatory
  // pre-entry world systems and measured visible-scene readiness are complete.
  return recorder.worldReady === true &&
    preparation?.status === 'ready' &&
    spatial?.ready === true &&
    spatial?.state === 'ready' &&
    spatial?.deferred === false &&
    scene?.initialViewReady === true &&
    criticalSceneReady &&
    resources.audioRequiredForEntry === false &&
    fauna?.required === true &&
    fauna?.complete === true &&
    npcRoster?.gameplayReady === true &&
    npcVisuals?.gameplayActorsReady === true &&
    player.modelReady === true &&
    player.loading === false &&
    Number(player.realPlayerMeshCount) > 0 &&
    player.fallbackVisible === false &&
    clean(recorder.consoleErrors) &&
    clean(recorder.runtimeErrors) &&
    clean(recorder.unhandledRejections);
}
module.exports = { isCompletedStartupSnapshot };
