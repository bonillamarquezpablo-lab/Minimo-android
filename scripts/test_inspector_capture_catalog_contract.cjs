'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
const publisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));

assert.ok(app.includes("const CAPTURE_BRANCH='feat/arena-cinematic-06409'") && app.includes("const CAPTURE_BASELINE='main'"),
  'The 24-pair capture action must compare the exact 0.6.409 candidate against installed main 0.6.404.');
assert.ok(app.includes('capture_island_coast_closeup_24:true') && app.includes('before_ref:CAPTURE_BASELINE'),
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
assert.ok(html.includes('app.js?v=20261226.1'),
  'The deployed page must request a fresh app.js URL so browsers do not keep the previous gallery code.');
console.log('Inspector automatic latest-capture catalogue and sand-first gallery contract: PASS');
