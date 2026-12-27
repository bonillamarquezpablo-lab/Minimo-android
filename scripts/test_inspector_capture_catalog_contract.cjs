'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
const publisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));

assert.ok(app.includes("const CAPTURE_BRANCH='feat/arena-cinematic-06409'") && app.includes("const CAPTURE_BASELINE='main'") && app.includes("const CAPTURE_24_BASELINE='c6fc592095ffd453dfbf7830421a5d7087391fc5'"),
  'The 24-pair capture action must compare the exact 0.6.409 candidate against installed main 0.6.404.');
assert.ok(app.includes('capture_island_coast_closeup_24:true') && app.includes('before_ref:CAPTURE_24_BASELINE'),
  'The Inspector button must dispatch the 24-pair Island 1 run against the exact baseline.');
const inspectorShortcut=(manifest.shortcuts||[]).find(item=>item.url==='./inspector/');
assert.ok(inspectorShortcut && manifest.scope==='./' && manifest.display==='fullscreen',
  'The installed EL SIN NOMBRE PWA must expose an in-scope full-screen Inspector shortcut.');
const scopeMatch=app.match(/const allowedLatestScopes=\[([^\]]+)\]/);
assert.ok(scopeMatch,'The Inspector must explicitly validate supported latest-capture scopes.');
const uiScopes=[...scopeMatch[1].matchAll(/'([^']+)'/g)].map(match=>match[1]);
const requiredScopes=[
  'island-coast-smoke-4',
  'island-coast-closeup-24',
  'island-coast-40',
  'full',
  'single-view',
  'single-coast-zone',
  'capture-batch'
];
for(const scope of requiredScopes){
  assert.ok(uiScopes.includes(scope),'The Inspector must display the automatically published capture type: '+scope);
}
assert.ok(publisher.includes("['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch'].includes(captureScope)"),
  'The publisher must continue adding full, single-view, single-zone and batch runs to the latest slot.');
assert.ok(publisher.includes("runs/'+RUN_ID+'-comparison.json'")&&publisher.includes("'comparison-catalog.json'"),
  'The publisher must save the full-resolution comparison index and update the public catalogue.');
assert.ok(app.includes("latest.capturePlan?.scope===String(catalog.latest?.captureScope||'')")&&
          app.includes("latest.previewPersistence?.completeness==='complete'")&&
          app.includes("countVerifiedComparisonPairs(latest)===Number(catalog.latest?.pairCount)"),
  'The UI must only show a latest capture when its scope, saved images and camera-verified pair count match the catalogue.');
assert.ok(app.includes("const newestAvailable=availableLatest||availableRecent")&&
          app.includes("newestAvailable.zones.find(zone=>/wet-dry-transition/.test(String(zone.id||'')))")&&
          app.includes('activeCompareZone=prefix+defaultLatestZone.id;'),
  'A new capture batch must open directly on the wet/dry sand transition view when available.');
assert.ok(html.includes('app.js?v=20261227.1'),
  'The deployed page must request a fresh app.js URL so browsers do not keep the previous gallery code.');

assert.ok(app.includes("captureReview:data.review||null") &&
          app.includes("captureRunId:String(data.runId||'')") &&
          app.includes("REV '+review.id") &&
          app.includes("LOTE #'+(review.runId||publishedData.captureRunId||'—')"),
  'The latest verified batch must show its visual review ID and exact GitHub run in the Inspector, not blend into accepted historical captures.');
assert.ok(app.includes("captureReview:latestIsSeparate?latest?.review||null:(recent?.review||null)") &&
          app.includes("review:zone.captureReview||null") &&
          app.includes("captureCameraMatching:String(data.capturePlan?.cameraMatching||'')") &&
          app.includes("sameRuntimeCameraReplay:zone.captureCameraMatching==='same-runtime-camera-replay'") &&
          app.includes("MISMA CÁMARA A/B") &&
          app.includes("REFERENCIA DEL ARCHIVO HISTÓRICO"),
  'Each latest capture card must retain per-run review metadata and explicitly distinguish same-camera A/B replay from historical archive linkage.');
assert.ok(publisher.includes("function buildCaptureReview(comparison)") &&
          publisher.includes("c6fc592095ffd453dfbf7830421a5d7087391fc5") &&
          publisher.includes("review:comparison?.captureReview||null"),
  'The publisher must attach review metadata only to the exact 0.6.404 to 0.6.409 Island 1 comparison.');
assert.ok(publisher.includes("const previousLatestIsAccepted24=previousLatest") &&
          publisher.includes("Number(previousLatest.pairCount)===24") &&
          publisher.includes("String(previousLatest.captureScope||'')==='island-coast-closeup-24'") &&
          publisher.includes("const preservedRecent=previousLatestIsAccepted24?previousLatest:existingCatalog?.recent") &&
          publisher.includes("if(preservedRecent)catalog.recent=preservedRecent") &&
          !publisher.includes("catalog.recent={runId:RUN_ID,indexPath:indexPath"),
  'A 4-pair capture batch may become LATEST but must preserve the accepted 24-pair Island 1 batch as RECENT.');
assert.ok(html.includes('app.js?v=20261227.1') &&
          html.includes('REV R01 · COMPARACIÓN VISUAL') &&
          html.includes('pendiente de tu revisión visual'),
  'The deployed Inspector must expose the R01 review label and refresh its cached application script.');

assert.ok(app.includes("item.review?.runId||item.runId") && app.includes("const runId=review?.runId||publishedData.captureRunId") && app.includes("else if(runId)automaticDetails.textContent+=' · LOTE #'") && app.includes("52049731641"), 'Unreviewed batches must retain their exact run ID in cards and details.');

console.log('Inspector automatic latest-capture catalogue and sand-first gallery contract: PASS');
