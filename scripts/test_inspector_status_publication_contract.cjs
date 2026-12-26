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
assert.ok(publisherJob,'Missing protected publication job.');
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
assert.match(publisherJob,/needs: unified-inspector/);
assert.match(publisherJob,/^\s*if:\s*always\(\)\s*&&/m,
  'The protected publisher must run when a status artifact exists, even after failed Inspector phases, so verified partial captures can be recovered.');
assert.doesNotMatch(publisherJob,/^    if:.*needs\.unified-inspector\.result == 'success'/m,
  'A later Inspector failure must not block publication of already verified partial captures.');
assert.match(publisherJob,/github\.event_name != 'pull_request'/,
  'Untrusted pull-request runs must never publish to the persistent history branch.');
assert.match(publisherJob,/github\.ref_name == 'main'/,
  'History writes must be restricted to the allowlisted trusted project branches.');
assert.match(publisherJob,/environment:\s*\n\s+name: inspector-status-publish/,
  'Only the history publisher must require approval.');
assert.match(publisherJob,/permissions:\s*\n\s+contents: write/);
assert.match(publisherJob,/actions\/download-artifact@v4/);
assert.match(publisherJob,/INSPECTOR_GITHUB_TOKEN: \$\{\{ github\.token \}\}/);
assert.match(publisherJob,/node scripts\/publish-inspector-status\.mjs/);
assert.match(runner,/status='pending-approval'/,
  'Deep runs must record deferred publication as pending, not as a test failure.');
assert.match(runner,/comparisonPreviewPersistence\.status==='failed'/,
  'Only an actual failed publication may mark the inspection phase as failed.');
assert.match(publisher,/cameraVerified/);
assert.match(publisher,/full-resolution-per-zone-per-hour/);
assert.match(publisher,/publishPartialComparisonPreviews/,'The publisher must preserve valid PNGs from incomplete A/B runs.');
assert.match(publisher,/verified-original-png-partial/);
assert.match(publisher,/capture\.sha256/,'Partial PNG publication must verify the image digest before storing it.');
assert.match(publisher,/completeness:'partial'/);
assert.ok(publisher.includes("const runPath='runs/'+RUN_ID+'.json';"),
  'The protected job must persist the completed run manifest.');
assert.match(workflow,/artifacts\/autonomous-agents\//,'The protected status payload must retain the specialist report.');
assert.ok(publisher.includes("runs/'+RUN_ID+'-agents.json'") && publisher.includes("'latest-agents.json'"),
  'The protected publisher must preserve run-specific and latest specialist reports.');
assert.match(dashboard,/function publicationApprovalPending\(run=activeRun\)/);
assert.match(dashboard,/PRUEBAS TERMINADAS · PUBLICACIÓN PENDIENTE/);
console.log('Protected Inspector publication gate contract: OK');
