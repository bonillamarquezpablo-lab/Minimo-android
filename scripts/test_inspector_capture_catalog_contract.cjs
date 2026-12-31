'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
const publisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');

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
assert.ok(publisher.includes("ELSN-ISLA1-06404-06409-R04") &&
          publisher.includes("label:'REV '+reviewRevision+' · ISLA 1 · MACRO 55 CM SOBRE ARENA'") &&
          publisher.includes("historyByRun") &&
          publisher.includes("const preservedRecent=previousLatest") &&
          publisher.includes("INSPECTOR_CAPTURE_REVIEW_CODE"),
  'The publisher must label R04/R05 55 cm ground-relative macro batches, keep the previous RECENT entry and append older reviews to history.');
assert.ok(app.includes("latest.capturePlan?.scope===String(catalog.latest?.captureScope||'')")&&
          app.includes("latest.previewPersistence?.completeness==='complete'")&&
          app.includes("countVerifiedComparisonPairs(latest)===Number(catalog.latest?.pairCount)"),
  'The UI must only show a latest capture when its scope, saved images and camera-verified pair count match the catalogue.');
assert.ok(publisher.includes('cameraPose:zone.camera')&&publisher.includes('islandGeometry:Array.isArray(comparison?.islands)'),
  'Published comparison zones must include the actual camera pose and island center/radius for a readable location map.');
assert.ok(html.includes('id="compareZoneMap"')&&app.includes('function renderCameraLocationMap(zone)')&&
          app.includes('renderCameraLocationMap(selectedZone)'),
  'The comparison viewer must show the exact island, camera position and land-to-sea sightline.');
assert.ok(app.includes("Encuadre '+viewPosition+' / '+viewTotal"),
  'The phase header must count the selected island encadre, not every saved view in the global archive.');
assert.ok(app.includes("const newestAvailable=availableLatest||availableRecent")&&
          app.includes("newestAvailable.zones.find(zone=>/wet-dry-transition/.test(String(zone.id||'')))")&&
          app.includes('activeCompareZone=prefix+defaultLatestZone.id;'),
  'A new capture batch must open directly on the wet/dry sand transition view when available.');
assert.ok(html.includes('app.js?v=20261231.1'),
  'The deployed page must request a fresh app.js URL so browsers do not keep the previous gallery code.');
console.log('Inspector automatic latest-capture catalogue and sand-first gallery contract: PASS');
