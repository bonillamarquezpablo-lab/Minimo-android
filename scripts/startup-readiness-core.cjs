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
  const npcVisuals = resources.npcVisuals;
  const clean = value => Array.isArray(value) && value.length === 0;

  // Keep the recovery decision aligned with the release smoke: the campaign
  // selector must never appear while mandatory actors or spatial preparation
  // are still queued for post-entry work.
  return recorder.worldReady === true &&
    preparation?.status === 'ready' &&
    spatial?.ready === true &&
    spatial?.state === 'ready' &&
    spatial?.deferred === false &&
    scene?.initialViewReady === true &&
    resources.audioRequiredForEntry === false &&
    fauna?.complete === true &&
    npcVisuals?.ready === true &&
    Number(npcVisuals.nearbyFallbackCount) === 0 &&
    recorder.playerModelReady === true &&
    player.modelReady === true &&
    player.loading === false &&
    Number(player.realPlayerMeshCount) > 0 &&
    player.fallbackVisible === false &&
    clean(recorder.consoleErrors) &&
    clean(recorder.runtimeErrors) &&
    clean(recorder.unhandledRejections);
}
module.exports = { isCompletedStartupSnapshot };
