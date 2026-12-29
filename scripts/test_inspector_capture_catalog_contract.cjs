'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
const publisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
const workbenchCss=fs.readFileSync('inspector/unified-workbench.css','utf8');
const workbenchJs=fs.readFileSync('inspector/unified-workbench.js','utf8');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));

assert.ok(app.includes("const CAPTURE_BRANCH='feat/arena-cinematic-06409'") && app.includes("const CAPTURE_BASELINE='main'") && app.includes("const CAPTURE_24_BASELINE='c6fc592095ffd453dfbf7830421a5d7087391fc5'"),
  'The 24-pair capture action must compare the exact 0.6.409 candidate against installed main 0.6.404.');
assert.ok(app.includes('capture_island_coast_closeup_24:true') && app.includes('before_ref:CAPTURE_24_BASELINE'),
  'The Inspector button must dispatch the 24-pair Island 1 run against the exact baseline.');
const pwaScope='https://bonillamarquezpablo-lab.github.io/Minimo-android/';
const inspectorShortcut=(manifest.shortcuts||[]).find(item=>item.url===pwaScope+'inspector/');
assert.ok(inspectorShortcut && manifest.id===pwaScope && manifest.start_url===pwaScope &&
  manifest.scope===pwaScope && manifest.display==='fullscreen',
  'The installed EL SIN NOMBRE PWA must expose an explicit canonical in-scope full-screen Inspector shortcut.');
const scopeMatch=app.match(/const allowedScopes=\[([^\]]+)\]/);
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
assert.ok(html.includes('app.js?v=20261228.1'),
  'The deployed page must request a fresh app.js URL so browsers do not keep the previous gallery code.');

assert.ok(app.includes("captureReview:data.review||null") &&
          app.includes("captureRunId:String(data.runId||'')") &&
          app.includes("REV '+review.id") &&
          app.includes("LOTE #'+(review.runId||publishedData.captureRunId||'—')"),
  'The latest verified batch must show its visual review ID and exact GitHub run in the Inspector, not blend into accepted historical captures.');
assert.ok(app.includes("captureReview:latestIsSeparate?latest?.review||null:(recent?.review||null)") &&
          app.includes("review:zone.captureReview||null") &&
          app.includes("MISMA CÁMARA A/B"),
  'Each latest capture card must carry its own review metadata and distinguish A/B camera replay from old archive linkage.');
assert.ok(publisher.includes("function buildCaptureReview(comparison)") &&
          publisher.includes("c6fc592095ffd453dfbf7830421a5d7087391fc5") &&
          publisher.includes("review:comparison?.captureReview||null"),
  'The publisher must attach review metadata only to the exact 0.6.404 to 0.6.409 Island 1 comparison.');
assert.ok(publisher.includes("const preservedRecent=previousLatest") &&
          publisher.includes("if(preservedRecent)catalog.recent=preservedRecent") &&
          !publisher.includes("catalog.recent={runId:RUN_ID,indexPath:indexPath"),
  'Publishing a new review must keep the previously accepted batch as RECENT instead of replacing it with the new batch.');
assert.ok(html.includes('app.js?v=20261228.1') &&
          html.includes('REV R01 · COMPARACIÓN VISUAL') &&
          html.includes('pendiente de tu revisión visual'),
  'The deployed Inspector must expose the R01 review label and refresh its cached application script.');

assert.ok(app.includes("historyComparisonData")&&app.includes("catalog?.history")&&
          app.includes("historyPairCount")&&app.includes("'history-'+String(data.runId)"),
  'The Inspector must load, validate and display older verified batches without overwriting the original archive.');
assert.ok(publisher.includes("historyByRun")&&publisher.includes("Array.isArray(existingCatalog?.history)")&&
          publisher.includes("historyCount:history.length"),
  'Publishing a new batch must append the previous latest/recent batches to a cumulative, deduplicated history list.');
assert.ok(html.includes('id="captureLatestGeneration"') &&
          html.includes('id="latestGenerationId"') &&
          html.includes('id="latestGenerationDate"') &&
          html.includes('id="latestGenerationOpen"') &&
          html.includes('id="latestGenerationRefresh"'),
  'The comparison screen must expose a dedicated latest-generation identity card, date, direct-open action and refresh action.');
assert.ok(app.includes('function renderLatestGenerationCard()') &&
          app.includes("timeZone:'Europe/Madrid'") &&
          app.includes("countVerifiedComparisonPairs(data)===expectedPairs") &&
          app.includes("data.previewPersistence?.completeness==='complete'"),
  'The latest-generation label must use Madrid local time and only claim validation after full image persistence and exact pair-count checks.');
assert.ok(app.includes('async function refreshLatestGeneration()') &&
          app.includes('function openLatestGeneration()') &&
          app.includes("activeCompareZone=(latestIsSeparate?'latest:':'recent:')+String(target.id)") &&
          app.includes("window.__ELSN_CAPTURE_NAV__?.('comparativas')"),
  'The user must be able to refresh the public catalogue and jump straight into the exact newest validated batch.');
assert.ok(app.includes('entry?.matchedCameras===false') &&
          app.includes('La referencia de cámara común') &&
          app.includes("review?.status"),
  'The generation card must distinguish publication/review status and disclose when a shared camera reference is not validated.');
assert.ok(workbenchCss.includes('.latest-generation-card') &&
          workbenchCss.includes('.latest-generation-facts') &&
          workbenchCss.includes('@media(max-width:680px)'),
  'The latest-generation card must remain readable and operable on narrow mobile screens.');
assert.ok(html.includes('&latest-generation=1'),
  'The deployed Inspector must request the new app and style assets instead of reusing stale browser cache entries.');
assert.ok(workbenchJs.includes('const latestGenerationCard=captureSection.querySelector("#captureLatestGeneration")') &&
          workbenchJs.includes('comparisonSideControls.prepend(latestGenerationCard)') &&
          workbenchCss.includes('#captureComparisonSlot .capture-side-controls>.latest-generation-card'),
  'The latest-generation identity must live in the comparison side rail, not push the 16:9 canvas below the visible DeX viewport.');
assert.ok(html.includes('unified-workbench.js?v=31&latest-generation=1'),
  'The deployed Inspector must load the updated side-rail layout module instead of a stale cached copy.');
console.log('Inspector automatic latest-capture catalogue and sand-first gallery contract: PASS');
