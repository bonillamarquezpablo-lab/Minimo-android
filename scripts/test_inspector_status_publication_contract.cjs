'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const runner=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const publisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
const dashboard=fs.readFileSync('inspector/app.js','utf8');

const inspectorJob=workflow.split('  unified-inspector:')[1]?.split('  publish-inspector-status:')[0]||'';
const publisherJob=workflow.split('  publish-inspector-status:')[1]||'';
assert.ok(inspectorJob,'Missing unprotected Inspector diagnostic job.');
assert.ok(publisherJob,'Missing automatic publication job.');
assert.doesNotMatch(inspectorJob,/^\s*environment:/m,
  'The diagnostic job must not wait for the publication approval.');
assert.match(inspectorJob,/permissions:\s*\n\s+actions: write\s*\n\s+contents: read/,
  'The diagnostic job may cancel superseded Actions runs but must retain read-only repository contents permission.');
assert.match(inspectorJob,/INSPECTOR_GITHUB_TOKEN: ''/,
  'The diagnostic job must not publish to the persistent status branch.');
assert.match(inspectorJob,/INSPECTOR_DEFER_STATUS_PUBLISH: '1'/,
  'Deep image publication must be deferred until the protected job.');
assert.match(inspectorJob,/el-sin-nombre-status-payload-/,
  'The diagnostic job must package a final manifest for the publisher.');
const statusPayloadStep=inspectorJob.split('Package status manifest, original captures and previews for automatic publication')[1]||'';
assert.ok(statusPayloadStep.includes('artifacts/hrafn-before-after/before/'),
  'The publisher must receive original BEFORE PNGs so valid partial captures can be recovered.');
assert.ok(statusPayloadStep.includes('artifacts/hrafn-before-after/after/'),
  'The publisher must receive original AFTER PNGs so valid partial captures can be recovered.');
assert.ok(statusPayloadStep.includes('artifacts/hrafn-before-after/previews/'),
  'The publisher must receive the generated comparison previews for the slider gallery.');
assert.match(publisherJob,/needs: unified-inspector/);
assert.match(publisherJob,/^\s*if:\s*always\(\)\s*&&/m,
  'The automatic publisher must run when a status artifact exists, even after failed Inspector phases, so verified partial captures can be recovered.');
assert.doesNotMatch(publisherJob,/^    if:.*needs\.unified-inspector\.result == 'success'/m,
  'A later Inspector failure must not block publication of already verified partial captures.');
assert.doesNotMatch(publisherJob,/^\s*environment:/m,
  'The permanent capture publisher must not wait for a manual Environment approval.');
assert.match(publisherJob,/github\.event_name != 'pull_request'/,
  'Only trusted push, schedule and manual workflow-dispatch runs may publish to the permanent history.');
assert.match(publisherJob,/github\.ref_name == 'main'[\s\S]*?feat\/inspector-single-view-capture[\s\S]*?feat\/inspector-coastal-texture-ab-capture/,
  'Permanent publication must be restricted to the trusted Inspector branches.');
assert.match(publisherJob,/permissions:\s*\n\s+contents: write/);
assert.match(publisherJob,/permissions:\s*\n\s+contents: write/);
assert.match(publisherJob,/actions\/download-artifact@v4/);
assert.match(publisherJob,/INSPECTOR_GITHUB_TOKEN: \$\{\{ github\.token \}\}/);
assert.match(publisherJob,/node scripts\/publish-inspector-status\.mjs/);
assert.match(runner,/status='pending-publication'/,
  'Deep runs must record the automatic publication handoff as pending, not as a test failure.');
assert.match(runner,/se guardarán automáticamente en el historial del Centro de Inspección/);
assert.doesNotMatch(runner,/pending-approval|cuando se apruebe la publicación protegida/);
assert.match(runner,/comparisonPreviewPersistence\.status==='failed'/,
  'Only an actual failed publication may mark the inspection phase as failed.');
assert.match(publisher,/cameraVerified/);
assert.match(publisher,/full-resolution-per-zone-per-hour/);
assert.match(publisher,/publishPartialComparisonPreviews/,'The publisher must preserve valid PNGs from incomplete A/B runs.');
assert.match(publisher,/verified-original-png-partial/);
assert.match(publisher,/capture\.sha256/,'Partial PNG publication must verify the image digest before storing it.');
assert.match(publisher,/completeness:'partial'/);
assert.ok(publisher.includes("historyPath:'runs/'+RUN_ID+'/previews/'"),
  'The publication manifest must identify the permanent folder that stores this run’s images.');
assert.ok(publisher.includes("historyUrl:'https://github.com/'+REPOSITORY+'/tree/'+BRANCH+'/runs/'+RUN_ID+'/previews'"),
  'The capture gallery must retain a direct link to the permanent image history.');
assert.match(dashboard,/compareHistoryLink/);
assert.ok(publisher.includes("const runPath='runs/'+RUN_ID+'.json';"),
  'The protected job must persist the completed run manifest.');
assert.match(dashboard,/function publicationApprovalPending\(run=activeRun\)/);
assert.match(dashboard,/function publicationSaving\(run=activeRun\)/);
assert.match(dashboard,/GUARDANDO CAPTURAS EN EL HISTORIAL/);
assert.match(dashboard,/El Centro está guardando las imágenes verificadas/);
console.log('Automatic Inspector history publication contract: OK
assert.match(publisher,/referenceCameraVerified:capture\\.referenceCameraVerified===true/,
  'The compact index must preserve the camera-reference verification for all 16 matched pairs.');
assert.match(publisher,/referenceRunId:String\\(capture\\.referenceRunId\\)/,
  'The compact index must keep the original run ID for each matched capture.');
assert.match(publisher,/sourceOriginalRunId:String\\(source\\.capturePlan\\?\\.sourceOriginalRunId/,
  'The compact index must expose the exact source run to the Inspector UI.');
assert.match(publisher,/async function publishMatchedComparisonCatalog/,
  'The publisher must create the automatic catalog that joins the full original archive and focused captures.');
assert.match(publisher,/comparison-catalog\\.json/,
  'The automatic comparison catalog must be published on the persistent Inspector history branch.');
assert.match(publisher,/countVerifiedPairs\\(originalIndex\\)!==104/ &&
  /countVerifiedPairs\\(focusedIndex\\)!==16/,
  'The catalog must reject missing originals or an incomplete 16-pair focused set.');
assert.match(publisher,/cameraCoordinatesMatch\\(capture\\.referenceCamera,originalPhase\\.before\\?\\.camera\\)/,
  'The catalog must compare every focused camera against the actual immutable original index.');
assert.match(publisher,/comparisonCatalog:comparisonCatalogStatus/,
  'The final run report must expose the result of automatic archive linking.');
');

assert.match(publisher,/function createCompactComparisonIndex\(manifest\)/,
  'The Inspector publisher must create a compact comparison index.');
assert.match(publisher,/runs\/\'\+RUN_ID\+\'\-comparison\.json/,
  'The compact index must be written beside the full run report.');
assert.match(publisher,/comparisonIndex:comparisonIndexStatus/,
  'The final run report must expose whether the compact index was published.');
