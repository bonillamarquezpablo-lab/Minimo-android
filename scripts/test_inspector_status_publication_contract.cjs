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
assert.match(inspectorJob,/permissions:\s*\n\s+actions: write\s*\n\s+contents: write/,
  'The capture job needs contents write only to publish its live progress snapshot to the Inspector status branch.');
assert.match(inspectorJob,/HRAFN_PROGRESS_GITHUB_TOKEN: \$\{\{ github\.token \}\}/,
  'Live progress publication must use its dedicated scoped token.');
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
assert.doesNotMatch(publisherJob,/^\\s+concurrency:/m,'The publisher resolves concurrent history conflicts through bounded retries without delaying Inspector cleanup.');
assert.match(publisherJob,/^\s*if:\s*always\(\)\s*&&/m,
  'The automatic publisher must run when a status artifact exists, even after failed Inspector phases, so verified partial captures can be recovered.');
assert.doesNotMatch(publisherJob,/^    if:.*needs\.unified-inspector\.result == 'success'/m,
  'A later Inspector failure must not block publication of already verified partial captures.');
assert.doesNotMatch(publisherJob,/^\s*environment:/m,
  'The permanent capture publisher must not wait for a manual Environment approval.');
assert.match(publisherJob,/github\.event_name != 'pull_request'/,
  'Only trusted push, schedule and manual workflow-dispatch runs may publish to the permanent history.');
assert.match(publisherJob,/github\.ref_name == 'main'[\s\S]*?feat\/inspector-single-view-capture[\s\S]*?feat\/inspector-coastal-texture-ab-capture/,
  'Permanent capture publication must be restricted to the three trusted project branches; pull-request runs remain excluded.');
assert.match(publisherJob,/permissions:\s*\n\s+contents: write/);
assert.match(publisherJob,/permissions:\s*\n\s+contents: write/);
assert.match(publisherJob,/actions\/download-artifact@v4/);
assert.match(publisherJob,/actions\/download-artifact@v4[\s\S]*?continue-on-error: true/,
  'A cancelled run with no uploaded manifest must not turn the automatic publisher into a false failure.');
assert.match(publisherJob,/INSPECTOR_GITHUB_TOKEN: \$\{\{ github\.token \}\}/);
assert.match(publisherJob,/node scripts\/publish-inspector-status\.mjs/);
assert.match(runner,/status='pending-publication'/,
  'Deep runs must record the automatic publication handoff as pending, not as a test failure.');
assert.match(runner,/se guardarán automáticamente en el historial del Centro de Inspección/);
assert.doesNotMatch(runner,/pending-approval|cuando se apruebe la publicación protegida/);
assert.match(runner,/comparisonPreviewPersistence\.status==='failed'/,
  'Only an actual failed publication may mark the inspection phase as failed.');
assert.match(publisher,/cameraVerified/);
assert.ok(publisher.includes('Math.abs((cameraY-groundY)-.55)<=.001')&&publisher.includes('Math.abs((cameraY-baselineGroundY)-.55)<=.01')&&publisher.includes('baselineCameraSurfaceVerified===true')&&publisher.includes('cameraSurfaceClearanceMeters')&&publisher.includes('shorelineResidualMeters'),
  'Capture-review publication must reject cameras that are not exactly 55 cm above rendered sand at the measured shoreline.');
assert.match(publisher,/full-resolution-per-zone-per-hour/);
assert.match(publisher,/publishPartialComparisonPreviews/,'The publisher must preserve valid PNGs from incomplete A/B runs.');
assert.match(publisher,/verified-original-png-partial/);
assert.match(publisher,/capture\.sha256/,'Partial PNG publication must verify the image digest before storing it.');
assert.match(publisher,/const maxAttempts=8/,'The persistent status publisher must retry GitHub branch-tip conflicts instead of dropping a complete capture set.');
assert.match(publisher,/INSPECTOR_STATUS_WRITE_RETRY/,'The publisher must log and retry HTTP 409 writes caused by concurrent history commits.');
assert.ok(publisher.includes('await new Promise(resolve=>setTimeout(resolve,waitMs));'),'History writes must back off between conflict retries.');
assert.match(publisher,/INSPECTOR_FULL_PREVIEW_PUBLISH_FAILED/,'A full-resolution preview failure must be visible instead of silently appearing as successful partial publication.');
assert.match(publisher,/completeness:'partial'/);
assert.ok(publisher.includes("historyPath:'runs/'+RUN_ID+'/previews/'"),
  'The publication manifest must identify the permanent folder that stores this run’s images.');
assert.ok(publisher.includes("historyUrl:'https://github.com/'+REPOSITORY+'/tree/'+BRANCH+'/runs/'+RUN_ID+'/previews'"),
  'The capture gallery must retain a direct link to the permanent image history.');
assert.match(dashboard,/compareHistoryLink/);
assert.match(publisher,/function buildPublishedComparisonIndex/,
  'A compact manifest must be generated for the comparison viewer.');
assert.match(publisher,/persistence.status==='published'&&persistence.completeness==='complete'/,
  'The automatic comparison index must only publish after all images are verified.');
assert.ok(publisher.includes("const indexPath='runs/'+RUN_ID+'-comparison.json';"),
  'The compact comparison index must use the URL read by the Capturas viewer.');
assert.match(publisher,/cameraVerified:phase\.before\?\.cameraVerified===true/);
assert.match(publisher,/cameraVerified:phase\.after\?\.cameraVerified===true/);
assert.match(publisher,/previews:persistence\?\.previews\|\|\{\}/);

assert.match(publisher,/sourceOriginalRunId:originalRunId/,
  'The compact index must preserve the immutable original run ID.');
assert.match(publisher,/referenceCameraVerified:phase\.before\?\.referenceCameraVerified===true/);
assert.match(publisher,/referenceCameraVerified:phase\.after\?\.referenceCameraVerified===true/);
assert.ok(publisher.includes("captureScope==='matched-original-16'") &&
  publisher.includes("['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch'].includes(captureScope)"),
  'Verified matched, coastal, single-view, single-zone, batch and full capture modes may update the shared comparison catalog.');
assert.ok(publisher.includes("latest={") && publisher.includes("captureScope,matchedCameras:false") &&
  publisher.includes("latestPairCount:catalog.latest.pairCount"),
  'Every complete coastal run must become the Inspector Center latest-capture entry without replacing the 24-pair archive.');
const genericPublication=publisher.split("}else if(['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch'].includes(captureScope)){")[1]||'';
assert.ok(genericPublication.split("\n    }\n\n  }")[0]?.includes("Buffer.from(JSON.stringify(catalog,null,2)+'\\n')"),
  'Generic capture catalogue writes must end with a valid JSON newline, not a literal backslash-n.');
assert.ok(publisher.includes('const previousLatest=existingCatalog?.latest') &&
  publisher.includes('const preservedRecent=previousLatest&&String(previousLatest.runId)!==RUN_ID') &&
  publisher.includes('if(preservedRecent)catalog.recent=preservedRecent') &&
  publisher.includes('Number(existingCatalog.original.pairCount)!==104') &&
  publisher.includes('Number(existingCatalog.focused.pairCount)!==16'),
  'R02 and later close-up batches must preserve the original 104-pair archive, matched 16-pair set and previously accepted recent batch.');

assert.ok(publisher.includes("await putFile('comparison-catalog.json'"),
  'The publisher must automatically connect the new 16 close-ups to the original 104-pair archive.');
assert.match(publisher,/pairCount:104/);
assert.match(publisher,/pairCount:16,matchedCameras:true/);
assert.match(publisher,/referenceRunId:originalRunId/);
assert.match(publisher,/cameraMatching:comparison\?\.capturePlan\?\.cameraMatching/);
assert.ok(publisher.includes("const runPath='runs/'+RUN_ID+'.json';"),
  'The protected job must persist the completed run manifest.');
assert.match(dashboard,/function publicationApprovalPending\(run=activeRun\)/);
assert.match(dashboard,/function publicationSaving\(run=activeRun\)/);
assert.match(dashboard,/GUARDANDO CAPTURAS EN EL HISTORIAL/);
assert.match(dashboard,/El Centro está guardando las imágenes verificadas/);

const nextWorkflowStep=String.fromCharCode(10)+'      - name:';
const captureReviewPublisherStep=publisherJob.split('- name: Publish final inspection manifest and verified capture gallery')[1]?.split(nextWorkflowStep)[0]||'';
const autonomousAgentStep=workflow.split('- name: Run autonomous specialist NPCs')[1]?.split(nextWorkflowStep)[0]||'';
assert.ok(captureReviewPublisherStep.includes("'ELSN-ISLA1-06404-06409-R04'") &&
          captureReviewPublisherStep.includes("'ELSN-ISLA1-06409-06410-R05'") &&
          captureReviewPublisherStep.includes("'Isla 1 · Cámara a 55 cm sobre arena real · comparación 0.6.404 → 0.6.409 · R04'") &&
          captureReviewPublisherStep.includes("'Isla 1 · Cámara a 55 cm sobre arena real · comparación 0.6.409 → 0.6.410 · R05'"),
  'The verified-capture publisher must preserve R04 and select the R05 review identity only for the R05 candidate.');
assert.ok(captureReviewPublisherStep.includes("INSPECTOR_CAPTURE_REVIEW_BEFORE_BUILD") &&
          captureReviewPublisherStep.includes("INSPECTOR_CAPTURE_REVIEW_AFTER_BUILD") &&
          captureReviewPublisherStep.includes("'0.6.409'") &&
          captureReviewPublisherStep.includes("'0.6.410'") &&
          captureReviewPublisherStep.includes("'7044b3dd85557ae8b88551ba92e1217061257d02'"),
  'The R05 publisher must use the exact R04 0.6.409 baseline commit and 0.6.410 candidate tag.');
assert.ok(!autonomousAgentStep.includes('INSPECTOR_CAPTURE_REVIEW_ID'),
  'The R01 review identity must not be assigned to the autonomous NPC agent step.');
assert.ok(publisher.includes('function buildCaptureReview(comparison)') &&
          publisher.includes("INSPECTOR_CAPTURE_REVIEW_BEFORE_BUILD||'0.6.404'") &&
          publisher.includes("INSPECTOR_CAPTURE_REVIEW_AFTER_BUILD||'0.6.409'") &&
          publisher.includes("INSPECTOR_CAPTURE_REVIEW_BEFORE_REVISION||'c6fc592095ffd453dfbf7830421a5d7087391fc5'") &&
          publisher.includes('INSPECTOR_CAPTURE_REVIEW_AFTER_REVISION') &&
          publisher.includes('Math.abs((cameraY-groundY)-.55)<=.001'),
  'The publisher must preserve R04 defaults and accept exact R05 baseline/candidate identities through explicit workflow inputs, while enforcing 55 cm clearance in both builds.');

console.log('Automatic Inspector history publication contract: OK');

// [quick-16-captures] Keep the next run limited to two islands, two views and four times.
