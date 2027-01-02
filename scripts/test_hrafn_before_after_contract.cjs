// [coastal-smoke-4] One-time validation after tightening the live V4 sampler gate and correcting its contract assertion.
'use strict';
// [coastal-smoke-4] Trigger the focused four-pair V3 camera and build-identity check after the revision fix.
// [coastal-smoke-4] Run a bounded four-frame A/B smoke after the capture contract changes.
// Capture dispatch note: island 1 coastal close-up only (24 matched A/B views); preserve the 104-view archive.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const capture=fs.readFileSync('scripts/hrafn-before-after.mjs','utf8');
const buildSite=fs.readFileSync('scripts/build_site.py','utf8');
const sceneCapture=fs.readFileSync('scripts/custom-scene-capture.mjs','utf8');
const report=fs.readFileSync('scripts/create_hrafn_ab_report.py','utf8');
const planner=fs.readFileSync('scripts/scene-capture-inspection.mjs','utf8');
const inspector=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const skipContract=fs.readFileSync('scripts/test_inspector_capture_skip_contract.cjs','utf8');
const galleryContract=fs.readFileSync('scripts/test_inspector_capture_gallery_contract.cjs','utf8');
const workflowContract=fs.readFileSync('scripts/test_inspector_workflows_contract.cjs','utf8');
const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
const game=fs.readFileSync('index.html','utf8');
const focusedPlan=JSON.parse(fs.readFileSync('scripts/hrafn-focused-original-16.json','utf8'));
const reliabilityContract=fs.readFileSync('scripts/test_capture_reliability_contract.cjs','utf8');
assert.equal(focusedPlan.schema,1,'The focused camera plan must use the supported schema.');
assert.ok(skipContract.includes('fix/main-sand-v4-06409')&&galleryContract.includes("CAPTURE_BRANCH='fix/main-sand-v4-06409'"),
  'The V4 close-up run must be accepted by the audit routing and trusted Inspector publication contracts.');
assert.ok(workflow.includes("      - 'scripts/test_inspector_dashboard_contract.cjs'")&&
  skipContract.includes("assert.ok(pushBlock.includes('scripts/test_inspector_dashboard_contract.cjs')"),
  'The dashboard cache regression must run in focused capture validation without enabling a full-world audit.');
assert.ok(workflowContract.includes("BASE_REF=\"main\"")&&
  workflowContract.includes("currently installed main release to an immutable commit"),
  'The workflow suite must verify that the installed main release is resolved to an immutable baseline for the active candidate.');
assert.ok(workflowContract.includes("scopedPush.includes('scripts/test_inspector_dashboard_contract.cjs')")&&
  workflowContract.includes("Dashboard cache-key validation must run as an Inspector test"),
  'The dashboard cache regression must stay inside the focused Inspector trigger contract.');
assert.ok(workflow.includes('preserve_legacy = "preserveDrawingBuffer:testModeEnabled&&!captureRenderTargetMode,"')&&
  workflow.includes('preserve_count = game_source.count(preserve_old) + game_source.count(preserve_legacy)')&&
  workflow.includes('Baseline already has a compatible WebGL buffer configuration; no patch needed.'),
  'The pre-texture baseline patch must accept both known buffer options and leave already-compatible releases untouched.');
assert.ok(workflowContract.includes('Protect focused Island 1 capture from superseded general pushes')&&
  workflowContract.includes('CURRENT_RUN_IS_FOCUSED_CAPTURE')&&
  !workflowContract.includes('Cancel superseded push inspections on this branch'),
  'The workflow routing contract must test the focused-run protection rather than the obsolete blanket cancellation step.');
assert.ok(reliabilityContract.includes('Protect focused Island 1 capture from superseded general pushes')&&reliabilityContract.includes('CURRENT_RUN_IS_FOCUSED_CAPTURE'),
  'The capture reliability test must enforce protection of focused Island 1 runs from newer general pushes.');
const closeupScopeLine=workflow.split('\n').find(line=>line.includes('HRAFN_CAPTURE_SCOPE:'))||'';
const closeupIslandLine=workflow.split('\n').find(line=>line.includes('HRAFN_CAPTURE_ISLAND_INDEX:'))||'';
const closeupPhaseLine=workflow.split('\n').find(line=>line.includes('HRAFN_CAPTURE_PHASE:'))||'';
const closeupOnlyLine=workflow.split('\n').find(line=>line.includes('INSPECTOR_CAPTURE_ONLY:'))||'';
assert.ok(closeupScopeLine.includes('capture_island_coast_closeup_24')&&closeupScopeLine.includes("'island-coast-closeup-24'")&&
  closeupIslandLine.includes('capture_island_coast_closeup_24')&&closeupIslandLine.includes("'1'")&&
  closeupPhaseLine.includes('capture_island_coast_closeup_24')&&closeupPhaseLine.includes("'all'")&&
  closeupOnlyLine.includes('capture_island_coast_closeup_24')&&closeupOnlyLine.includes("'capture-only'"),
  'The dedicated capture must select only Island 1, all four hours and capture-only mode.');
assert.ok(skipContract.includes('capture_island_coast_closeup_24') && skipContract.includes('[island-closeup-24-captures]'),'The patrol-skip contract must cover the dedicated island-1 24-pair mode.');
assert.ok(closeupScopeLine.includes('[coastal-smoke-4]')&&closeupScopeLine.includes('island-coast-smoke-4')&&closeupOnlyLine.includes('[coastal-smoke-4]'),'The four-frame smoke marker must dispatch the close-up camera path and skip the world patrol.');
assert.ok(workflow.includes('BASELINE_COMMIT_SHA="c6fc592095ffd453dfbf7830421a5d7087391fc5"') &&
  workflow.includes('before_version=$BASELINE_VERSION') &&
  workflow.includes('Verified release comparison:'),
  'The V3 capture must pin the installed 0.6.404 release commit and verify it is older than the candidate.');
const focusedCaptureProtection=workflow.split('      - name: Protect focused Island 1 capture from superseded general pushes')[1]?.split('      - name: Set up Python')[0]||'';
assert.ok(focusedCaptureProtection.includes('CURRENT_RUN_IS_FOCUSED_CAPTURE')&&focusedCaptureProtection.includes('preserving any active focused Island 1 capture')&&focusedCaptureProtection.includes('exit 0'),
  'A newer general push must not cancel the dedicated 24-pair Island 1 capture.');
assert.ok(workflowContract.includes('capture_island_coast_closeup_24') && workflowContract.includes('CAPTURE_CLOSEUP_ONLY') && workflowContract.includes('Patrol report validation only runs after a successful patrol and is skipped in capture-only mode') && !workflow.includes("      - '.github/workflows/coastal-reference.yml'") && workflow.includes("      - 'scripts/hrafn-before-after.mjs'"),'The workflow regression contract must protect manual Island 1 close-up mode, its fixed plan, patrol exclusion and focused trigger isolation.');
assert.ok(workflow.includes("      - 'scripts/test_inspector_dashboard_contract.cjs'"),
  'Changes to the dashboard version/cache regression must rerun the Inspector validation workflow.');
assert.equal(focusedPlan.sourceOriginalRunId,'50818288471','The 16 close-ups must remain linked to the preserved 104-capture archive.');
assert.equal(focusedPlan.expectedPairs,16,'The focused run must produce exactly 16 before/after pairs.');
assert.deepEqual(focusedPlan.selectedIslands,[5,6],'The focused run must retain the two original sand-island selections.');
assert.deepEqual(focusedPlan.selectedProfiles,['surf-foam','wet-dry-transition'],'The focused run must cover foam and the wet/dry sand boundary.');
assert.equal(focusedPlan.zones.length,4,'The focused run must contain four matched camera zones.');
assert.ok(focusedPlan.zones.every(zone=>zone.phases?.length===4),'Every matched zone must contain all four original lighting phases.');
const cameraFields=['x','y','z','targetX','targetY','targetZ'];
const captureReliability=fs.readFileSync('scripts/test_capture_reliability_contract.cjs','utf8');
assert.ok(captureReliability.includes('La cámara se movió más de un centímetro durante scene'),
  'The capture regression test must assert the real post-render camera drift rejection message.');
assert.ok(capture.includes('function cameraFingerprint(readback')&&
  capture.includes("cameraPositionToleranceMeters:0.01")&&
  capture.includes("'ground-relative-camera-frame-v2'")&&capture.includes("'sha256-live-camera-readback-v1'")&&
  capture.includes("beforeFingerprint!==afterFingerprint")&&
  capture.includes("distinctCameraPresets.size!==6")&&
  capture.includes("profileCounts['surf-foam']!==3")&&
  capture.includes("profileCounts['wet-dry-transition']!==3"),
  'The 24-pair Island 1 plan must preserve six distinct close camera presets and reject any mismatched live camera fingerprint.');
assert.ok(capture.includes("Math.abs(Number(a)-Number(b))<=.01")&&capture.includes("cameraFingerprint:cameraFingerprint(result.cameraReadback)"),
  'Camera replay must be verified to within one centimetre and fingerprint the actual Babylon readback.');

assert.ok(capture.includes("previousRunId>Number(runId)")&&capture.includes("HRAFN_LIVE_PROGRESS_STALE_RUN"),
  'An older capture must never overwrite the live progress pointer of a newer run.');assert.ok(app.includes("const CAPTURE_BRANCH='fix/main-sand-v4-06409';"),
  'The Inspector must start manual capture runs on the V3 branch that owns the current camera and sand candidate.');
assert.ok(focusedPlan.zones.every(zone=>zone.phases.every(phase=>cameraFields.every(field=>Number.isFinite(phase.camera?.[field])))),
  'Every focused phase must carry the six original camera coordinates.');

for(const token of [
  'HRAFN_BEFORE_URL','HRAFN_AFTER_URL',"id: 'dawn'","id: 'noon'","id: 'dusk'","id: 'midnight'",
  'captureCanvasBlob()','clock.pause()','clock.setTime(hour)','__ELSN_CAPTURE_SEED__',
  'typeof window.__ELSN_TEST__.prepareCaptureFrame === \'function\'','worldReady === true','#chooseQuality',
  '#continueUnnamed','#newGameChoice','sampleGraphicsPerformance','medianFps','medianFrameP95Ms',
  'ANGLE SwiftShader','expandCapturePlan','createZoneInspectionShots','api.setCamera(camera)',
  'api.setWaterState({time:selectedWaterTime,tide,freeze:true})',
  'const selectedWaterTime=Number.isFinite(Number(waterTime))?Number(waterTime):hour',
  'waterTime:shot.waterTime??phase.hour','window.__ELSN_CAMERA_CONTROL',"setMode('free')",'api.getCaptureCameraReadback()','api.restoreCaptureCamera()','game-owned-capture-camera','renderedCameraReadback','cameraVerified',
  'scripts/scene-capture-plan.json','framesPerBuild','manifest.zones'
]) assert.ok(capture.includes(token),'Missing deterministic multi-zone A/B capture feature: '+token);
assert.match(capture,/width: 852, height: 480/);
assert.match(capture,/deviceScaleFactor = 2/);
assert.match(capture,/isMobile: true, hasTouch: true/);
assert.match(capture,/SM-S948B/);
assert.match(capture,/deviceMemory/);
assert.match(capture,/hardwareConcurrency/);
assert.match(capture,/captureZoneFrame/);
assert.match(capture,/api\.setCoastalInspectionIsland\(islandIndex\)/,'Every after-image must activate the actual V2 beach mesh for its own island.');
assert.ok(game.includes('let coastalInspectionHold=false;')&&game.includes('coastalInspectionHold||beachClock<(1/12)')&&game.includes('setCoastalInspectionHold'),
  'Coastal inspection must hold automatic background work while the capture verifies the selected beach, then drain the controlled queue.');
assert.match(capture,/requireCoastalIntegration:label==='after'/,'The candidate must fail instead of accepting an after-image without verified V2 integration.');
assert.match(capture,/coastalIntegration:result\.coastalIntegration\|\|null/,'Every captured image must preserve evidence of the live V2 material binding.');
assert.match(capture,/cameraHeight:7\.5,targetHeight:\.08,cameraOffsetMeters:6\.0,targetOffsetMeters:-5\.0/,'The wet/dry comparison must use a close raised view that makes the sand surface legible.');
assert.match(capture,/cameraHeight:4\.2,targetHeight:\.08,cameraOffsetMeters:7\.5,targetOffsetMeters:-\.6/,'The surf comparison must frame the sand/foam boundary at close range.');
assert.match(capture,/typeof clock\.pause !== 'function'/);
assert.match(capture,/captureSceneScreenshot/,'A/B capture must use Babylon render-target readback rather than the preserved WebGL drawing buffer.');
assert.match(capture,/babylon-render-target-msaa/,'The capture manifest must identify the render-target method and MSAA path.');
assert.match(capture,/Babylon render-target screenshot/,'Each still must be bounded by a named render-target capture timeout.');
assert.match(capture,/captureErrors\.renderTarget/,'A failed render-target capture must be recorded explicitly and must not silently fall back to a different camera/frame.');
assert.match(capture,/captureBackend',\['single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'\]\.includes\(captureScope\)\?'canvas':'render-target'/,'Matched captures use the presented canvas.');
assert.match(capture,/usePresentedCanvas=\['single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'\]\.includes\(captureScope\)/,'Matched captures use the presented frame.');
assert.match(capture,/api\.renderStaticCaptureFrame\(\)/,'A quick screenshot must render one full-quality static frame after pausing Babylon.');
assert.match(capture,/beachDeadline=Date\.now\(\)\+180000/,'The coastal capture must wait for pending beach work to settle after all cells are generated.');
assert.match(capture,/HRAFN_CAPTURE_PROGRESS/,'The capture runner must publish per-image progress and the missing-pair count.');
assert.match(capture,/verifyPersistedCapture\(target,result/,'Every saved PNG must be re-opened and checked against its hash and dimensions.');
assert.match(capture,/browser-decode-and-sampled-pixel-audit/,'The browser must reject blank or nearly black capture frames before saving them.');
assert.match(capture,/captureZoneFrameWithRetry/,'Transient capture failures must retry the affected frame instead of restarting the whole batch.');
assert.match(capture,/estimatedRemainingMs/,'The live manifest must estimate the remaining capture time from verified frame timings.');
assert.match(capture,/active-capture-progress\.json/,'The capture runner must publish a live progress snapshot for Inspector.');
assert.match(capture,/publishLiveProgress\(\)/,'The capture runner must publish progress as each image is saved.');
assert.match(app,/fetchLiveCaptureProgress/,'Inspector must read the live capture progress snapshot.');
assert.match(app,/Capturas en curso:/,'Inspector must display the current capture percentage and remaining time.');
assert.match(workflow,/HRAFN_PROGRESS_GITHUB_TOKEN: \$\{\{ github\.token \}\}/,'The capture runner must receive a dedicated scoped token for live progress.');

assert.match(capture,/lastCapture/,'The live manifest must identify the most recently saved frame.');
assert.match(capture,/focusStatus=edgeEnergy>=2\?'clear':edgeEnergy>=\.9\?'review':'soft'/,'Every decoded PNG must carry a sampled focus/sharpness assessment.');
assert.match(capture,/focusReviewCount/,'The progress report must count captures that need a visual focus review.');
assert.match(capture,/captureScope==='island-coast-smoke-4'\?\[0\]/,'The four-pair smoke mode must use one camera angle across both profiles and two lighting phases.');

assert.match(capture,/island-coast-smoke-4/,'The runner must provide a four-frame close-up smoke mode for both coastal profiles.');
assert.match(capture,/await api\.renderStaticCaptureFrame\(\)/,'A quick screenshot must await the asynchronous Babylon-ready frame.');
assert.match(capture,/frameBarrier\?\.sceneReady!==true/,'A quick screenshot must reject a scene that is not ready.');
assert.match(capture,/frameBarrier\?\.frameEndSignalled!==true/,'A quick screenshot must reject a manually rendered frame that never signalled frame end.');
assert.doesNotMatch(capture,/page\.screenshot\(/,'Quick A/B captures must not use a page-wide browser screenshot that can stall on WebGL compositing.');
assert.match(capture,/api\.captureCanvasBlob\(\)/,'Quick A/B captures must use the asynchronous PNG Blob API exposed by the game.');
assert.match(capture,/reader\.readAsDataURL\(blob\)/,'Quick A/B captures must serialize the asynchronous PNG Blob without a browser page screenshot.');
assert.doesNotMatch(capture,/page\.locator\('#renderCanvas'\)\.screenshot\(/,'An animated WebGL canvas must not use element screenshot stability waits.');
assert.match(capture,/blob\.type!=='image\/png'/,'Quick A/B captures must validate that the canvas Blob is a PNG before accepting it.');
assert.match(capture,/webgl-canvas-toBlob-png/,'The manifest must identify asynchronous WebGL canvas PNG Blob capture.');
assert.match(capture,/async WebGL canvas Blob PNG/,'Each asynchronous canvas Blob capture must have a bounded, named timeout.');
assert.match(capture,/captureCanvasBlob\(\)/,'The quick capture path must expose its asynchronous canvas PNG Blob API.');
assert.match(capture,/if\(pngAudit\.width!==canvasInfo\.width\|\|pngAudit\.height!==canvasInfo\.height\)/,
  'The full render-target path must still validate its requested output dimensions.');
assert.match(capture,/pngAudit=inspectPng\(bytes,label\+' '\+shot\.zoneId\+' '\+phase\.id\+' webgl-canvas-toBlob-png'\)/,
  'The asynchronous Blob path must validate the actual PNG header dimensions and payload.');
assert.match(capture,/if \(before\.width !== after\.width \|\| before\.height !== after\.height\)/,
  'Every ANTES/DESPUÉS camera-hour pair must still have identical actual PNG dimensions.');
assert.match(capture,/webgl-canvas-toBlob-png/,'Quick captures must be explicitly identified as asynchronous canvas PNGs.');
assert.match(capture,/method:'manual-static-scene-render'/,'The frame manifest must identify the paused, single-frame full-quality capture method.');
assert.match(capture,/page\.evaluate\(async\(\)=>\{[\s\S]*?api\.captureCanvasBlob\(\)[\s\S]*?reader\.readAsDataURL\(blob\)/,
  'The quick path must asynchronously encode the presented WebGL drawing buffer as a PNG Blob.');
assert.match(capture,/pngAudit=inspectPng\(bytes,label\+' '\+shot\.zoneId\+' '\+phase\.id\+' webgl-canvas-toBlob-png'\)/,
  'Every browser-composited PNG must be audited before it is accepted as evidence.');
assert.doesNotMatch(capture,/api\.captureCanvas\(\)/,'Quick capture must not fall back to synchronous toDataURL readback.');
assert.match(capture,/const prepared = captureOnlyMode/,'Quick capture modes skip the global texture-readiness inventory using the explicitly passed browser flag.');
const readinessBlock=capture.slice(capture.indexOf('const readiness = await page.evaluate'),capture.indexOf('const startupHeapTrace',capture.indexOf('const readiness = await page.evaluate')));
const presentedBranch=capture.slice(capture.indexOf('if(usePresentedCanvas){'),capture.indexOf('}else{',capture.indexOf('if(usePresentedCanvas){')));
assert.ok(presentedBranch.includes('api.renderStaticCaptureFrame()'),'Every quick camera must render its own static Babylon frame with reflections intact.');
assert.doesNotMatch(presentedBranch,/api\\.stop\\(\\)/,'Quick camera batches must use the dedicated one-frame pause API rather than stopping before the static frame is rendered.');

assert.match(readinessBlock,/async \(captureOnlyMode\) =>/,'The browser readiness callback must receive capture mode explicitly rather than reading a Node-only variable.');
assert.match(readinessBlock,/const prepared = captureOnlyMode/,'The browser readiness gate must use the passed capture-only flag.');
assert.match(readinessBlock,/includes\(captureScope\)\);/,'The Node-side capture mode must be passed into page.evaluate.');

assert.match(capture,/\['single-coast-zone','single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'\]\.includes\(captureScope\)/,'Matched mode skips unrelated FPS sampling.');
assert.match(capture,/\['single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'\]\.includes\(captureScope\)/,'Matched mode uses the bounded capture-only scene-readiness gate.');
assert.match(capture,/captureMs:Date\.now\(\)-captureStartedAt/);
assert.match(capture,/captureScope==='single-coast-zone'[\s\S]*?skipReason/,'The one-zone smoke must not report SwiftShader FPS as a device benchmark.');
assert.match(capture,/api\.stop\(\)/,'The continuous game render loop must pause between still captures.');
assert.match(capture,/renderLoopStopped:true/,'Each capture must record that the continuous game loop was paused.');
assert.doesNotMatch(capture,/api\.render\(\)/,'A/B must not manually redraw the preserved WebGL canvas before readback.');
assert.match(capture,/if\(shots\.length>120\)/);
assert.match(capture,/if\(!manifest\.builds\.before\.build\|\|!manifest\.builds\.after\.build\)/);
assert.match(capture,/HRAFN_BEFORE_REVISION/);
assert.match(capture,/HRAFN_AFTER_REVISION/);
assert.match(capture,/manifest\.builds\.before\.revision/);
assert.match(capture,/manifest\.builds\.after\.revision/);
assert.match(capture,/Comparación rechazada: ANTES y DESPUÉS proceden del mismo commit/);
assert.match(capture,/if\(beforeRevision===afterRevision\)/,'An identical source commit must block the A/B comparison.');
assert.match(capture,/if\(versionOrder===null\|\|versionOrder>=0\)/,'The Island 1 close-up comparison must reject equal or newer BEFORE game versions.');
assert.match(report,/if capture_scope == "island-coast-closeup-24":/,'The published report must enforce the close-up release comparison rule.');
assert.match(report,/before_version >= after_version/,'The published report must require a strictly older BEFORE release.');
assert.match(capture,/buildIdentity/);
assert.match(capture,/phases: phases\.map\(phase=>\(\{id:phase\.id,hour:phase\.hour,capturedZones:0\}\)\)/,'The selected phase list must be present in partial manifests before the first image is captured.');
assert.match(report,/build\.get\("revision"\)/,'The report must require exact source revisions for both builds.');
assert.match(report,/manifest\["builds"\]\["before"\]\["revision"\] == manifest\["builds"\]\["after"\]\["revision"\]/,'Only matching source commits should invalidate an A/B report.');

assert.ok(workflow.includes('HRAFN_BEFORE_REVISION: ${{ steps.baseline.outputs.sha }}')&&workflow.includes('HRAFN_AFTER_REVISION: ${{ github.sha }}'),'The exact baseline and candidate commits must reach the capture runner.');
assert.match(capture,/cameraReadback/);
assert.match(capture,/cameraControl\.setMode\('free'\)/,'The A/B camera must be locked in free mode before a frame is rendered.');
assert.match(game,/const readCaptureCameraState=/,'The game must expose a camera readback tied to its own scene and camera instance.');
assert.match(game,/const restoreCaptureCameraState=/,'The game must be able to restore the requested capture camera after temporary render-target camera changes.');
assert.match(game,/getCaptureCameraReadback:\(\)=>readCaptureCameraState\(\)/);
assert.match(game,/restoreCaptureCamera:\(\)=>restoreCaptureCameraState\(\)/);
assert.match(capture,/source==='game-owned-capture-camera'/,'Every saved image must be checked against the game-owned camera, not a global EngineStore camera.');
assert.match(capture,/activeCameraMatchesCapture===true/,'The camera check must confirm the game scene points at the requested camera.');
assert.match(capture,/captureLocked===true/,'The camera check must confirm the capture lock is still active.');
assert.match(capture,/renderedCameraReadback\.cameraMode==='free'/,'The final frame must still use the locked free camera.');
assert.doesNotMatch(capture,/EngineStore\?\.LastCreatedScene/,'The capture runner must not read the ambiguous last-created Babylon scene.');
assert.match(capture,/punto de mira\|activeCamera/,'Camera drift must be classified for a controlled retry.');
assert.match(capture,/cameraControlMode:result\.cameraControlMode/,'Both A/B records must persist the verified camera-control mode.');
assert.match(capture,/cameraReadback:prepared\.cameraReadback,cameraVerified:prepared\.cameraVerified,\s*cameraControlMode:prepared\.cameraControlMode/,'The verified free-camera mode read back from Babylon must survive into each saved capture record.');

assert.equal((capture.match(/visualAudit:result\.visualAudit,waterReadback:result\.waterReadback,captureMs:result\.captureMs,captureErrors:result\.captureErrors,frameBarrier:result\.frameBarrier,clock:result\.clockState/g)||[]).length,2,
  'Both baseline and candidate capture records must persist the actual water snapshot before A/B comparison.');
assert.match(capture,/profilesPerIsland: comparisonPlan\.profileCount/);
assert.match(capture,/shots\.length!==expectedFramesPerBuild/);
assert.ok(capture.includes('HRAFN_CAPTURE_SCOPE')&&capture.includes('expectedFramesPerBuild=shots.length'),'Capture scope must be bounded and its image budget derived from the selected shots.');
assert.ok(capture.includes("selectedIndexes=captureScope==='single-coast-zone'?[0]")&&capture.includes("['single-view','single-surf-macro','capture-batch','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?selectedIslandNumbers.map(value=>value-1)")&&capture.includes("HRAFN_CAPTURE_ISLANDS")&&capture.includes("HRAFN_CAPTURE_PROFILES")&&capture.includes("requestedPhase=process.env.HRAFN_CAPTURE_PHASE||'dawn'"),'The one-view and batch modes must select explicit islands, profiles and hours.');
assert.ok(capture.includes("expectedFramesPerBuild: comparisonPlan.shots.length"),'The manifest must declare the number of selected frames rather than assuming a full scan.');
assert.match(capture,/surf-foam/);
assert.match(capture,/wet-dry-transition/);
assert.match(capture,/inspectPng/);
assert.match(capture,/width < 640 \|\| height < 360/,
  'A dynamically resized presented-canvas PNG must still pass the real-image minimum resolution check.');
assert.match(capture,/inspectCameraPair/);
assert.match(capture,/createHash\('sha256'\)/);
assert.match(report,/deviation < 2\.2/,'The report builder must perform the strict nonblank-pixel audit after compositor capture.');
assert.match(game,/testWaterCaptureFreeze=freeze===true/);
assert.match(game,/waitForRenderFrame:async\(\{timeoutMs=60000\}=\{\}\)/,'The game must expose a lightweight render-loop barrier for repeated A/B frames.');
assert.match(game,/renderStaticCaptureFrame:async\(\)=>\{/,'The game must expose an asynchronous one-frame capture API.');
assert.match(game,/scene\.whenReadyAsync\(true\)/,'The capture must wait for scene and render-target readiness before pausing Babylon.');
assert.match(game,/!waterReflectionWasEnabled\|\|waterReflectionMeshes<1/,'A capture must refuse to proceed without active water reflections.');
assert.match(game,/engine\.beginFrame\(\)[\s\S]*scene\.render\(\)[\s\S]*engine\.endFrame\(\)/,
  'A paused manual Babylon capture must be wrapped in beginFrame/endFrame so the frame is actually presented.');
assert.match(game,/frameEndSignalled/,'The game must report that the manual Babylon frame ended before the PNG is read.');
assert.match(game,/cameraBeforeFrame/,'The game must record the camera state before the static frame.');
assert.match(game,/cameraAfterFrame/,'The game must return the restored camera state after reflections have rendered.');
assert.match(workflow,/camera_helpers =/,'The exact legacy baseline must receive the same authoritative camera readback helper.');
assert.match(workflow,/getCaptureCameraReadback:\(\)=>readCaptureCameraState\(\)/,'The baseline test build must expose the same camera readback API.');
assert.match(workflow,/restoreCaptureCamera:\(\)=>restoreCaptureCameraState\(\)/,'The baseline test build must expose the same camera restoration API.');
assert.match(workflow,/cameraBeforeFrame/,'The baseline static capture must use the authoritative camera lock.');
assert.match(capture,/publishLiveComparisonPair/,'Verified image pairs must be published to the live Inspector feed.');
assert.match(capture,/AbortSignal\.timeout\(10000\)/,'Live preview downloads must have a hard deadline.');
assert.match(capture,/AbortSignal\.timeout\(15000\)/,'Live preview uploads must have a hard deadline.');
assert.ok(capture.indexOf('await publishLiveProgress();')<capture.indexOf('await publishLiveComparisonPair(row.before,row.after'),
  'Verified pair counters must publish before preview uploads so a slow network cannot freeze the Inspector feed.');
assert.match(capture,/livePairs:\(manifest\.livePairs\|\|\[\]\)/,'The live progress snapshot must carry verified image-pair URLs.');
assert.match(capture,/640,height=360/,'Live previews must be compact 16:9 images, while original PNGs remain full resolution.');
assert.match(capture,/before\?\.cameraVerified!==true\|\|after\?\.cameraVerified!==true/,'The live preview publisher must reject any pair without two verified cameras.');

assert.match(game,/captureSceneScreenshot:async/,'The game must expose a deterministic render-target screenshot API for A/B capture.');
assert.match(game,/preserveDrawingBuffer:testModeEnabled&&!captureRenderTargetMode/,'The A/B capture mode must avoid the costly preserved WebGL backbuffer.');
assert.match(game,/CreateScreenshotUsingRenderTargetAsync/,'A/B screenshots must be rendered to a separate texture and read back from it.');
assert.match(game,/texture\.useCameraPostProcesses=true/,'The capture render target must retain camera post-processing.');
assert.match(game,/engine\.runRenderLoop\(tickOnly\)/,'The screenshot helper must receive a real frame-end event while the game loop is paused.');
assert.match(game,/engine\.stopRenderLoop\(tickOnly\)/,'The temporary screenshot frame loop must always be removed after capture.');
assert.match(game,/framesDelta=currentFrame-initialFrame/);
assert.match(game,/method:'lightweight-render-loop-frame-counter'/);
assert.match(game,/testModeEnabled&&testWaterCaptureFreeze/);
assert.match(capture,/freeze:true/);
assert.match(capture,/rawWaterReadback=api\.snapshot\(\)/);
assert.match(capture,/clockVerification:Number\.isFinite\(actualWaterTime\)\?'snapshot-readback':'setWaterState-acknowledged-legacy'/,'The capture manifest must distinguish real water snapshot readback from the baseline setter acknowledgement.');
assert.match(capture,/oceanTime:Number\.isFinite\(actualWaterTime\)\?actualWaterTime:selectedWaterTime/);
assert.match(capture,/setWaterState-acknowledged-legacy/);
assert.match(capture,/rawWaterReadback\?\.tide\?\.mode/);
assert.match(capture,/estado interno del agua distinto/);
assert.match(report,/Internal ocean clock mismatch/);
assert.match(report,/Internal tide mode mismatch/);
assert.match(report,/def validate_capture_record/);
assert.ok(report.includes('capture_scope == "single-view"')&&report.includes('expected_frames not in (1, 4)')&&report.includes('capture_scope == "single-coast-zone"')&&report.includes('expected_frames != 104')&&report.includes('capture_scope == "capture-batch"')&&report.includes('capture_scope == "matched-original-16"')&&report.includes('capture_scope == "island-coast-40"')&&report.includes('expected_frames != 40 or expected_zones != 10')&&report.includes('referenceCameraVerified')&&report.includes('expected_frames != 16'),'The A/B report builder must validate original-matched camera pairs.');
assert.match(report,/def validate_camera_pair/);
assert.match(report,/game-owned-capture-camera/,'The comparison report must require a game-owned camera readback.');
assert.match(report,/captureLocked.*is not True/,'The comparison report must reject a frame when the camera lock was lost.');
assert.match(report,/activeCameraMatchesCapture.*is not True/,'The comparison report must require the game scene to own the selected camera.');

assert.match(report,/SHA-256 mismatch/);
assert.match(report,/PNG header dimensions mismatch/);
assert.match(report,/visually blank or nearly uniform/);
assert.match(report,/Babylon render-frame barrier missing or not ready/,'Every accepted A/B image must prove that a new Babylon frame was presented or a render-target frame was explicitly paused.');
assert.match(report,/renderFrameBarriersVerified/,'The report must publish the count of verified Babylon frame barriers.');
assert.match(report,/No newly presented Babylon render frame was verified/,'A canvas PNG must be rejected when the frame counter did not advance.');

assert.ok(capture.includes("expectedFramesPerBuild: comparisonPlan.shots.length")&&capture.includes("selectedIslandIndex: ['single-view','single-surf-macro','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)"),'The manifest must retain the selected island and exact per-build frame count.');
assert.match(planner,/export function createZoneInspectionShots/);
assert.match(planner,/zone\.focus === 'water'/);
assert.match(report,/ImageChops\.difference/);
assert.match(report,/changedPixelRatio/);
assert.match(report,/meanAbsoluteRgbDelta/);
assert.match(report,/beforeEdgeEnergy/);
assert.match(report,/afterEdgeEnergy/);
assert.match(report,/edgeEnergyDeltaPct/);
assert.match(report,/Frame time p95 \(ms\)/);
assert.match(report,/DPR efectivo de entrada FSR1/);
assert.match(report,/Viewport mismatch/);
assert.match(report,/report\.md/);
assert.match(report,/ANTES/);
assert.match(report,/DESPUÉS/);
assert.match(report,/zone_id/);
assert.match(report,/preview_dir/);
for(const token of [
  'scripts/hrafn-before-after.mjs','scripts/create_hrafn_ab_report.py','HRAFN_BEFORE_URL',
  'HRAFN_AFTER_URL','artifacts/hrafn-before-after/report.md','Comparación gráfica móvil S26 Ultra'
])assert.ok(inspector.includes(token),'Unified inspector missing A/B phase: '+token);
assert.ok(inspector.includes("zoneId+'/'+phaseId+'-'+kind+'.jpg'") && inspector.includes('full-resolution-per-zone-per-hour'), 'Unified Inspector must publish each full-resolution hour separately per zone.');
assert.match(app,/activeCompareZone/);
assert.match(app,/setCompareImageFrame/);
assert.match(app,/compareZone/);
assert.match(app,/comparisonMode==='side-by-side'/);
assert.ok(html.includes('id="compareZone"')&&html.includes('id="compareRange"')&&html.includes('id="beforeImage"')&&html.includes('id="afterImage"'),
  'Capturas must expose the zone selector and horizontal before/after wipe.');
for(const token of [
  'Build the baseline game in an isolated worktree','git rev-parse "$GITHUB_SHA^"',
  'for attempt in 1; do','Exact pre-texture baseline could not be built within the 45-minute limit',
  'download_deadline = time.monotonic() + 300','timeout 45m','4176','HRAFN_BEFORE_URL:',
  'HRAFN_AFTER_URL: http://127.0.0.1:4175/','artifacts/hrafn-before-after/'
])assert.ok(workflow.includes(token),'Workflow missing exact parent baseline/mobile A/B wiring: '+token);
assert.ok(workflow.includes('BASELINE_GAME_SCRIPT="$RUNNER_TEMP/hrafn-before-source/index.html"'),'The exact baseline worktree must receive the compatibility-only game test hook.');
assert.ok(workflow.includes('game_source.count(frame_hook) != 1'),'The compatibility patch must verify its baseline insertion point.');
assert.ok(workflow.includes('waitForRenderFrame:async({timeoutMs=60000}={})=>'),'The baseline test build must expose the same lightweight frame barrier as the candidate.');
assert.ok(workflow.includes('renderStaticCaptureFrame:async()=>'),'The exact baseline must receive the same asynchronous scene-ready static-frame capture API.');
assert.ok(workflow.includes('preserveDrawingBuffer:testModeEnabled&&new URLSearchParams(location.search).get(\'captureBackend\')!==\'render-target\''),'The exact baseline must disable the expensive preserved WebGL buffer only for render-target capture tests.');
assert.ok(workflow.includes('captureSceneScreenshot:async({width,height}={})=>'),'The exact baseline must expose the same isolated screenshot channel as the candidate.');
assert.ok(workflow.includes('captureCanvasBlob:()=>new Promise'),'The exact baseline must expose the same asynchronous canvas PNG Blob API as the candidate.');
assert.ok(workflow.includes('CreateScreenshotUsingRenderTargetAsync'),'The baseline compatibility layer must use Babylon render-target screenshots, not a canvas Blob fallback.');
assert.doesNotMatch(workflow,/feature\/unified-atmosphere-system/);
assert.doesNotMatch(workflow,/manual-game-test-no-inspector|pull_request\.number\s*[!=]=\s*121/);
assert.doesNotMatch(workflow,/^    continue-on-error:\s*true$/m);
assert.match(report,/phasePreviews/);
assert.match(report,/quality=preview_jpeg_quality, subsampling=0/);
assert.match(inspector,/framesPerBuild/);
assert.match(sceneCapture,/await new Promise\(resolve=>requestAnimationFrame/,'Full-resolution scene captures must wait for the browser to present the selected camera before readback.');
const sampleStart=capture.indexOf('async function sampleGraphicsPerformance');
const bootStart=capture.indexOf('async function bootGame',sampleStart);
assert.ok(sampleStart>=0&&bootStart>sampleStart,'Performance sampler function must remain discoverable.');
const performanceSampler=capture.slice(sampleStart,bootStart);
assert.doesNotMatch(performanceSampler,/__elSinNombreWaterDebugSnapshot/,'The A/B performance sampler must not trigger a second full health/water diagnostic pass for every sample.');
assert.match(performanceSampler,/waterUpdateMs: runtime\.waterUpdateMs/,'Water update timing must come from the already-collected health snapshot.');
assert.match(performanceSampler,/waterNormalMs: runtime\.waterNormalMs/,'Water normal timing must come from the already-collected health snapshot.');
// Guard the full coastal audit budget: 13 islands × 2 coastal views × 4 clock phases = 104 frames per build.
const fullPhaseIds = [...capture.matchAll(/\{ id: '(dawn|noon|dusk|midnight)', hour: \d+ \}/g)].map(match=>match[1]);
assert.deepEqual(fullPhaseIds,['dawn','noon','dusk','midnight'],
  'The complete A/B run must preserve all four clock phases.');
const coastalProfileIds = [...capture.matchAll(/\{id:'(surf-foam|wet-dry-transition)'/g)].map(match=>match[1]);
assert.deepEqual(coastalProfileIds,['surf-foam','wet-dry-transition'],
  'The complete A/B run must preserve both coastal camera profiles.');
assert.match(capture,/expectedIndexes\.length!==13/,
  'The complete A/B run must reject any world with fewer or more than 13 islands.');
assert.match(capture,/selectedIndexes=captureScope==='single-coast-zone'\?\[0\][\s\S]*?:expectedIndexes;/,
  'Full capture scope must select every canonical island, not a single-view subset.');
assert.match(capture,/selectedProfileIds=captureScope==='capture-batch'[\s\S]*?selectedProfiles=viewProfiles\.filter/,
  'Full capture scope must retain both coastal camera profiles.');
assert.equal(13*coastalProfileIds.length*fullPhaseIds.length,104,
  'The full coastal A/B run must generate exactly 104 frames per build.');
assert.match(capture,/if\(shots\.length!==expectedFramesPerBuild\)/,
  'The runner must fail if the actual frame count differs from the planned capture budget.');

// Keep the full-world run at 104 views/build across all 13 islands; close-up framing must not reduce coverage.
// A full A/B capture is not accepted until the actual beach-state grid, wet/dry band and foam are ready.
assert.ok(game.includes('material.__norseCoastalTextureBindings=bindings')&&game.includes("material.setTexture('sandSampler',bindings.sandSampler)"),'The A/B capture readiness gate must inspect the exact sampler-to-texture mapping recorded by the shared binding helper, without calling ShaderMaterial.getTexture().');
assert.ok(game.includes('material.hasTexture(albedo)&&material.hasTexture(normal)&&material.hasTexture(roughness)'),'The A/B capture gate must verify all three actual V2 textures remain attached to the live shader material.');

const coastalGateStart=game.indexOf('function setCoastalInspectionIsland(index)');
const coastalGateEnd=game.indexOf('async function prepareCoastalBeachStateForInspection',coastalGateStart);
assert.ok(coastalGateStart>=0&&coastalGateEnd>coastalGateStart,
  'The candidate must expose one bounded coastal readiness gate.');
const coastalGate=game.slice(coastalGateStart,coastalGateEnd);
assert.ok(!coastalGate.includes('.getTexture'),
  'The coastal readiness gate must never call getTexture() on Babylon ShaderMaterial.');
assert.ok(coastalGate.includes('__norseCoastalTextureBindings')&&
  coastalGate.includes('material.hasTexture(albedo)')&&coastalGate.includes('textureMapsReady'),
  'The coastal readiness gate must verify the exact sampler bindings and the loaded PBR maps.');

assert.match(game,/function loadCoastalPbrTexture\(url,name,gammaSpace\)/,
  'The candidate runtime must load the three actual ambientCG PBR files.');
assert.match(game,/coastalPbrTextureState\.status==='ready'/,
  'The island readiness result must distinguish the shipped PBR maps from procedural fallback textures.');
assert.match(game,/function applyCoastalPbrTexturesToScene\(\)/);
assert.match(capture,/await api\.prepareCoastalPbrTextures\(\{timeoutMs:120000\}\)/,
  'A/B capture must wait for the real maps before it activates and photographs Arena V2.');
assert.match(capture,/coastalPbrTextures:result\.coastalPbrTextures\|\|null/,'Each saved after-image must preserve the three-map PBR proof.');
assert.match(capture,/coastalPbrTextures:prepared\.coastalPbrTextures/,
  'The saved A/B evidence must record the exact three PBR source maps.');
assert.match(capture,/coastalIntegration\.textureMapsReady!==true/,
  'The after-image gate must refuse a candidate that only uses procedural fallback maps.');

const coastalPrepStart=game.indexOf('async function prepareCoastalBeachStateForInspection');
const coastalPrepEnd=game.indexOf(' const isLand=(x,z)=>',coastalPrepStart);
assert.ok(coastalPrepStart>=0&&coastalPrepEnd>coastalPrepStart,
  'The coastal state preparation routine must have a bounded, inspectable scope.');
const coastalPrepSource=game.slice(coastalPrepStart,coastalPrepEnd);
assert.match(coastalPrepSource,/const inspectionStepSeconds=1\/12;/,
  'The capture routine must define its timestep locally; GroundDynamics constants are private to another scope.');
assert.match(coastalPrepSource,/GroundDynamics\.update\(inspectionStepSeconds\+\.001/,
  'The coastal inspection must call GroundDynamics with its own local timestep.');
assert.doesNotMatch(coastalPrepSource,/BEACH_STATE_INTERVAL/,
  'The capture routine must not reference the private BEACH_STATE_INTERVAL constant.');
assert.doesNotMatch(coastalPrepSource,/beachWorkLayer|processBeachWorkChunk|beachWorkCellCursor|beachWorkVertexCursor/,
  'Inspection must not access the private GroundDynamics work queue outside its closure.');
for(const method of ['coastalWorkState','resetCoastalWorkForInspection','processCoastalWorkChunkForInspection']){
  assert.ok(game.includes(method),'GroundDynamics must expose a safe coastal-work bridge: '+method);
}
const coastalResetStart=game.indexOf('function resetCoastalWorkForInspection');
const coastalResetEnd=game.indexOf('function processCoastalWorkChunkForInspection',coastalResetStart);
assert.ok(coastalResetStart>=0&&coastalResetEnd>coastalResetStart,
  'The inspection reset must have a bounded, inspectable scope.');
const coastalResetSource=game.slice(coastalResetStart,coastalResetEnd);
assert.match(coastalResetSource,/beachWorkLayer=null;beachWorkCellCursor=0;beachWorkVertexCursor=0/,
  'A new tide phase must discard any unfinished queue, including one from the same island.');
assert.match(coastalResetSource,/beachClock=0/,
  'A new inspection phase must schedule a fresh coastal simulation pass.');
assert.match(game,/return \{update,reset,cancelBeachWorkForIsland:index=>/,
  'GroundDynamics must cancel queued work before disposing an island beach.');
assert.match(game,/GroundDynamics\.cancelBeachWorkForIsland\(previousIndex\)/);
assert.match(game,/async function prepareCoastalBeachStateForInspection/);
assert.match(game,/coastalGroundReady/);
assert.match(game,/inspectionStatePrepared/);
assert.match(game,/inspectionStateKey===inspectionStateKey/);
assert.match(game,/debugForcedTideOffset===null\?'natural'/);
assert.match(game,/wetDryContrastVerified/);
assert.match(game,/foamReady/);
assert.match(game,/prepareCoastalBeachState:\(options\)=>prepareCoastalBeachStateForInspection\(options\)/);
assert.match(capture,/api\.prepareCoastalBeachState\(\{islandIndex,timeoutMs:45000\}\)/);
assert.match(capture,/coastalStatePrepared:result\.coastalStatePrepared\|\|null/);
assert.match(capture,/after\?\.coastalStatePrepared\?\.ready!==true/);
assert.match(capture,/const closeupMode=captureScope==='full'\|\|captureScope==='single-surf-macro'\|\|captureScope==='island-coast-closeup-24'\|\|captureScope==='island-coast-smoke-4'/);
assert.match(report,/Coastal wetness\/height state is incomplete/);
assert.match(report,/Wet\/dry shoreline contrast was not verified/);
assert.match(report,/Shore foam is not ready/);
assert.match(report,/full comparison must use a close land-to-sea shoreline view/i);
assert.match(report,/coastalStatePreparedImages/);
assert.match(game,/tidalFoamWorkPending\|\|tidalFoamAccumulator>=TIDAL_FOAM_UPDATE_STEP/);
assert.ok(buildSite.includes("VillageGuardIsland)_(\\d+)"),'The startup scanner must classify remote guard meshes by their island number.');
assert.match(buildSite,/if\(islandIndexHint!==null\)return islandIndexHint===activeIslandIndex/);
assert.match(buildSite,/mesh\.isEnabled\(false\)/);
assert.match(buildSite,/deferMeshFromStartup\(mesh\)/);

console.log('MULTI-ZONE A/B + COMPLETE COAST STATE + FOUR HOURS + CLOSE-UP FULL-RESOLUTION CONTRACT OK');

// Canvas size is immutable at the fixed mobile viewport, so read and verify it once per page only.
assert.match(capture,/const canvasDimensionsByPage = new WeakMap\(\)/);
assert.match(capture,/let canvasInfo=canvasDimensionsByPage\.get\(page\)/);
assert.match(capture,/canvasDimensionsByPage\.set\(page,canvasInfo\)/);
assert.match(capture,/initial canvas dimensions/);

// The fast batch is exactly two canonical islands x two coastal views x four hours.
assert.match(capture,/captureScope==='capture-batch'&&selectedIslandNumbers.length!==2/);
assert.match(capture,/captureScope==='capture-batch'&&selectedProfileIds.length!==2/);
assert.match(capture,/referencePlan\.sourceOriginalRunId!=='50818288471'/);
assert.match(capture,/cameraReadbackMatchesReference\(result\.cameraReadback,shot\.referenceCamera\)/);
assert.match(capture,/captureScope==='matched-original-16'/);
assert.ok(capture.includes("!/^coast-island-\\d{2}-(surf-foam|wet-dry-transition)$/.test(zoneId)"),
  'Matched mode must accept the four original coastal zone IDs from the 104-pair archive.');
assert.match(capture,/selectedIslands: \['single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'\]\.includes\(captureScope\) \? comparisonPlan\.selectedIslandNumbers : null/);
assert.match(capture,/selectedProfiles: \['single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'\]\.includes\(captureScope\) \? comparisonPlan\.selectedProfileIds : null/);
assert.match(report,/expected_frames != 16 or expected_zones != 4/);
assert.match(report,/expected_frames != 40 or expected_zones != 10/);
assert.match(capture,/cameraOffsetsDegrees=captureScope==='island-coast-closeup-24'\?\[-22,0,22\]:captureScope==='island-coast-smoke-4'\?\[0\]:captureScope==='island-coast-40'\?\[-18,-9,0,9,18\]:\[0\]/);
assert.ok(
  workflow.includes("capture_island_coast_40:") &&
  workflow.includes("[island-40-captures]") &&
  workflow.includes("inputs.capture_island_coast_40 == true") &&
  workflow.includes("island-coast-40") &&
  workflow.includes("inputs.capture_island_coast_40 != true") &&
  workflow.includes("capture_island_coast_closeup_24:") &&
  workflow.includes("inputs.capture_island_coast_closeup_24 == true") &&
  workflow.includes("inputs.capture_island_coast_closeup_24 != true") &&
  workflow.includes("island-coast-closeup-24") &&
  workflow.includes("HRAFN_CAPTURE_SCOPE:") &&
  workflow.includes("HRAFN_CAPTURE_PROFILES:") &&
  workflow.includes("'surf-foam,wet-dry-transition'") &&
  workflow.includes("HRAFN_CAPTURE_PHASE:") &&
  workflow.includes("&& 'all' ||") &&
  workflow.includes("(inputs.capture_only == true || inputs.capture_matched_original_16 == true || inputs.capture_island_coast_40 == true || inputs.capture_island_coast_closeup_24 == true) && 'deep'") &&
  workflow.includes("inputs.capture_island_coast_closeup_24 != true && !contains(github.event.head_commit.message, '[island-closeup-24-captures]')") &&
  workflow.includes("!contains(github.event.head_commit.message, '[island-40-captures]')"),
  'The one-island capture workflow must resolve its baseline, use the bounded close-up scope, capture all phases and skip the full island patrol.'
);

// Keep the fast, limited 16-view batch covered by the same A/B contract suite.

// Retry marker for the focused 16-pair sand comparison batch.

// Retry marker after correcting the Playwright browser-context binding.

// Retry marker for the focused coastal A/B capture after contract alignment.

// Retry marker for the bounded batch with continuous presented-frame rendering.

// Retry focused 16-pair capture after caching the per-page canvas dimensions.


// Keep the isolated pre-texture baseline capture hook synchronized with the candidate API.
assert.match(workflow,/baseline-dist-v3-static-frame/,
  'A changed manual capture contract must invalidate the cached baseline build.');
assert.match(workflow,/static_frame_start = game_source\.find\("   renderStaticCaptureFrame:"\)/,
  'The baseline builder must detect an existing capture API before inserting a replacement.');
assert.match(workflow,/required_frame_flags = \("sceneReadyWaitMs", "frameEndSignalled", "waterReflectionWasEnabled", "waterReflectionMeshes", "cameraBeforeFrame", "cameraAfterFrame"\)/,
  'A stale baseline capture API must be replaced with the scene-ready reflection-safe implementation.');


// R04 must solve a real rendered-ground/water intersection, then place the camera 55 cm above that ground.
assert.match(capture,/macroLandwardOffsetMeters:3\.1,macroTargetOffsetMeters:0/);
assert.match(capture,/async \(\{camera, hour, waterTime, tide, usePresentedCanvas, islandIndex, requireCoastalIntegration, isSurfMacroCapture\}\) =>/,'The browser-side capture must receive the surf-macro flag explicitly from Node rather than reading a Node-only variable.');
assert.match(capture,/isSurfMacroCapture===true&&requireCoastalIntegration/,'The browser-side foam refresh must run only when the explicit single-surf capture flag is set.');
assert.match(capture,/isSurfMacroCapture:captureScope==='single-surf-macro'/,'The Node capture scope must be passed into the browser evaluation payload.');
assert.match(capture,/macroLookTargetHeightOffsetMeters:0/,'The one-frame surf camera must aim at the measured waterline itself, not above it, so the breaker enters the frame.');
assert.match(capture,/targetY:target\.y,targetZ:target\.z/,'The verified live camera must actually use the elevated surf look target.');
assert.match(capture,/api\.setWaterState\(\{time:selectedWaterTime,tide,freeze:true\}\);[\s\S]*?api\.prepareCoastalBeachState[\s\S]*?api\.setWaterState\(\{time:selectedWaterTime,tide,freeze:true\}\);[\s\S]*?api\.advanceWaterWork\(\)/,'The frozen wave phase must be re-applied after the coastal foam mesh is prepared and its sliced update fully drained.');
assert.match(capture,/shorelineFoamDiagnostics\?\.workComplete!==true/,'The single-frame surf comparison must reject an incomplete shoreline foam update.');
assert.match(capture,/nonZeroAlphaVertices\)<1\|\|Number\(shorelineFoamDiagnostics\?\.maxEffectiveAlpha\)<=\.01/,'The single-frame surf comparison must reject a frame with no visible foam.');
assert.match(game,/advanceWaterWork:\(\)=>\{/,'The capture must use the existing bounded coastal update pump, not add per-frame rendering work.');
assert.match(game,/sheetOpacityDepth:\(\)=>getSheetOpacityDepthDiagnostics\(\)/,'The capture must call the actual test API export for foam diagnostics, not a private helper name.');
assert.match(capture,/typeof api\.sheetOpacityDepth!=='function'/,'The candidate must expose the public foam diagnostics method before capture.');
assert.match(capture,/shorelineFoamDiagnostics=api\.sheetOpacityDepth\(\)/,'The initial foam diagnostics must use the public test API export.');

assert.match(capture,/macroLandwardOffsetMeters:2\.8,macroTargetOffsetMeters:0/);
assert.match(capture,/const macroAnchor=macro55Mode\?await page\.evaluate\(\(\{islandIndex,angle,landwardOffsetMeters,targetOffsetMeters,waterTime\}\)=>[\s\S]*?resolveCoastalCameraAnchor\(\{islandIndex,angle,time:waterTime,landwardOffsetMeters,targetOffsetMeters,eyeHeightMeters:\.55\}\)[\s\S]*?waterTime:macroWaterTime\}\):null/,'The macro camera must use the frozen wave time while resolving the measured shoreline intersection.');
assert.match(capture,/cameraSurfaceClearanceMeters/);
assert.match(capture,/landwardOffsetMeters:captureScope==='single-surf-macro'\?2\.1:profile\.macroLandwardOffsetMeters/,'The one-frame surf macro must move closer to the breaker without changing the existing 24-pair camera plan.');
assert.match(capture,/cameraGroundY/);
assert.match(capture,/cameraHeightReference:\['island-coast-closeup-24','single-surf-macro'\]\.includes\(captureScope\)\?'rendered-ground-mesh-both-builds'/);
assert.match(capture,/cameraMatching:comparisonPlan\.sourceOriginalRunId\?'exact-original-camera-readback':\(\['island-coast-closeup-24','single-surf-macro'\]\.includes\(captureScope\)\?'ground-relative-translation-preserving-view-direction'/);
assert.match(capture,/function relativeCameraCoordinates\(readback,groundY\)/);
assert.match(capture,/function relativeCameraCoordinatesMatch\(a,b,tolerance=\.001\)/);
assert.doesNotMatch(capture,/macroCameraHeight:0\.55|y:macro55Mode\?profile\.macroCameraHeight/,
  'A world-space Y value of 0.55 must never be treated as 55 cm above the sand.');
assert.match(capture,/cameraGroundY=macroAnchor\?Number\(macroAnchor\.cameraGroundY\):null/);
assert.match(capture,/shorelineRadiusMeters=macroAnchor\?Number\(macroAnchor\.shorelineRadiusMeters\)/);
assert.match(capture,/direction:'land-to-sea'/);
assert.match(capture,/cameraHeightMeters:shot\.cameraHeightMeters,cameraGroundY:shot\.cameraGroundY/);
assert.match(capture,/cameraSurfaceClearanceMeters:shot\.cameraSurfaceClearanceMeters/);
assert.match(capture,/after = await bootGame\('after', afterUrl\);\s*const comparisonPlan = await buildComparisonShots\(after\.page\);\s*await safeClosePage\(after\.page\);\s*after = null;\s*before = await bootGame\('before', beforeUrl\);/,'The macro camera plan is resolved from the 0.6.410 candidate, then replayed against the pinned 0.6.404 baseline.');
assert.match(capture,/api\.measureRenderedFootprint\(\{/,'The baseline build must independently measure the rendered terrain below each camera.');
assert.match(capture,/const verticalOffset=measurement\.renderedGroundY-measurement\.candidateGroundY/,'The baseline camera must be translated by the measured ground-height difference.');
assert.match(capture,/const baselineCamera=\{\.\.\.zone\.camera,y:Number\(\(zone\.camera\.y\+verticalOffset\)\.toFixed\(5\)\)/,'The baseline camera must preserve its 55 cm clearance on the old rendered terrain.');
assert.match(capture,/const baselineClearance=baselineCamera\.y-measurement\.renderedGroundY/);
assert.match(capture,/Math\.abs\(baselineClearance-\.55\)>.01/,'Both builds must use a true 55 cm ground-relative camera height.');
assert.match(capture,/shot\.beforeCamera=\{\.\.\.baselineCamera\}/,'The ANTES capture must receive the baseline-specific camera.');
assert.match(capture,/baselineCameraVerticalOffsetMeters/);
assert.match(capture,/ground-relative-camera-frame-v2/);
assert.match(capture,/baselineCameraSurfaceVerified=true/);
assert.match(capture,/baselineCameraSurfaceClearanceMeters/);
assert.match(capture,/page\.evaluate\(\(requestedScope\) =>/,'The comparison scope must be passed into the browser callback, not read as an undefined Node variable.');
assert.match(capture,/const macro55Mode=captureScope==='island-coast-closeup-24'\|\|captureScope==='single-surf-macro'/);
assert.match(capture,/ground-relative-camera-frame-v2/);
assert.match(capture,/sha256-live-camera-readback-v1/);
assert.match(capture,/const shoreRadius=island\.r\*\.92/);
assert.match(capture,/targetRadialDistance=closeupMode\?shoreRadius\+profile\.closeupTargetOffsetMeters/);
assert.match(capture,/cameraRadialDistance=closeupMode\?shoreRadius\+profile\.closeupCameraOffsetMeters/);
assert.match(report,/geometry\.get\("direction"\) != "land-to-sea"/);
assert.match(report,/2\.5 <= camera_distance <= 5\.0/);
assert.match(report,/1\.8 <= camera_distance <= 3\.0/,'The single surf macro must use a closer low-angle breaker view.');
assert.match(report,/targetRadialDistanceMeters.*cameraRadialDistanceMeters/);


// Runner/workflow edits are routed through the bounded smoke marker, never the 13-island patrol.
// Capture-only routing contracts also protect the dedicated fast four-pair smoke mode.
// The dedicated workflow path is excluded from generic full-world scans but still runs marked smoke checks.
const workflowTriggers=workflow.slice(workflow.indexOf('on:\n'),workflow.indexOf('\npermissions:'));
assert.ok(workflowTriggers.includes("      - 'scripts/hrafn-before-after.mjs'")&&
  !workflowTriggers.includes("      - '.github/workflows/coastal-reference.yml'")&&
  !workflowTriggers.includes("      - 'scripts/create_hrafn_ab_report.py'")&&
  workflow.includes("contains(github.event.head_commit.message, '[coastal-smoke-4]')")&&
  workflow.includes("'island-coast-smoke-4'"),
  'Capture runner edits must trigger the dedicated marker-scoped four-pair smoke, not an unbounded full-world audit.');
assert.ok(capture.includes("'matched-original-16'")&&capture.includes("referencePlan.sourceOriginalRunId!=='50818288471'"),
  'The focused capture mode must use the immutable source archive ID.');
// [matched-original-16] Trigger the focused camera-matched 16-pair capture, not the full-world scan.

// [quick-16-captures] Bounded close-up batch: two islands, two views, four phases.

// The 24-pair replacement set is exclusively Island 1 and uses genuinely close camera positions.
assert.match(capture,/const closeupMode=captureScope==='full'\|\|captureScope==='single-surf-macro'\|\|captureScope==='island-coast-closeup-24'\|\|captureScope==='island-coast-smoke-4'/);
assert.match(capture,/cameraOffsetsDegrees=captureScope==='island-coast-closeup-24'\?\[-22,0,22\]/);
assert.match(capture,/\['island-coast-40','island-coast-closeup-24'\]\.includes\(captureScope\)\?'-view-'/);
assert.match(workflow,/HRAFN_CAPTURE_WATER_TIME:.*\x2737\x27/,"The targeted capture workflow must freeze the wave clock independently of the light clock.");
assert.match(workflow,/\[surf-single-frame-ab\]/,"The one-frame surf A/B must have its own bounded workflow marker.");
assert.match(report,/capture_scope == "island-coast-closeup-24"/);
assert.match(report,/expected_frames != 24 or expected_zones != 6/);
assert.match(report,/2\.5 <= captured_distance <= 5\.0/);
assert.ok(workflow.includes("[island-closeup-24-captures]") &&
  workflow.includes("'island-coast-closeup-24'") &&
  workflow.includes("!contains(github.event.head_commit.message, '[island-closeup-24-captures]')"),
  'The close-up capture trigger must use a bounded, one-island workflow and skip all-island patrol.');

assert.match(report,/before_camera = before\.get\("camera"\) or \{\}/);
assert.match(report,/after_camera = after\.get\("camera"\) or \{\}/);
assert.match(report,/camera = row\.get\("referenceCamera"\) or before_camera/);
assert.match(report,/ground-relative angle/);
assert.match(report,/55 cm ground clearance/);
assert.match(report,/def relative_camera_coordinates\(/);
assert.match(report,/relative_camera_coordinates_match\(live_before, live_after\)/,'The generic image validator must use numeric ground-relative tolerances, not exact hashes.');
assert.match(report,/def relative_camera_coordinates_match\(/);
assert.match(report,/1704 × 960 image/);
assert.match(report,/capture_scope == "single-surf-macro"/,"The report validator must enforce the one-frame surf A/B evidence contract.");
assert.match(report,/surf-one-frame-ab\.jpg/,"The report must publish the single full-resolution A/B comparison image.");
assert.match(report,/identical verified ground-relative live and planned camera frames/,"A/B report must prove the same ground-relative camera frame for the single surf image.");
assert.match(report,/Independent wave-time mismatch/,"The report must validate identical frozen wave time independently of lighting hour.");
assert.match(capture,/waterTime:captureScope==='single-surf-macro'\?macroWaterTime:phase\.hour/,"The chosen wave phase must be written into each capture record.");
assert.match(capture,/api\.setWaterState\(\{time:selectedWaterTime,tide,freeze:true\}\)/,"The wave phase must be frozen independently from the noon lighting clock.");
assert.match(report,/render_readback\.get\("source"\) != "game-owned-capture-camera"/,'The comparison report must require a readback from the actual Babylon render camera.');
assert.match(report,/render_readback\.get\("cameraMode"\) != "free"/,'The comparison report must reject captures that were not rendered with the verified free camera.');

// The close-up batch verifies the live Babylon render camera in free mode after every frame.
// [rerun-after-shebang-fix] Keep full A/B capture workflow on the candidate camera-lock revision.
// [island-closeup-24-captures] Re-run Island 1 after the shipped PBR binding and tide-state fixes.


assert.ok(capture.includes("after.coastalIntegration.detailMapReady!==true") &&
  capture.includes("after.coastalIntegration.detailTextureName!=='CoastalSandMicroDetailV4'") &&
  capture.includes("after.coastalIntegration.bindingsValid!==true"),
  'Every accepted AFTER image must prove that the V4 detail texture is bound to the live photographed beach material.');
assert.ok(capture.includes("coastalIntegration.detailMapReady!==true") &&
  capture.includes("coastalIntegration.detailTextureName!=='CoastalSandMicroDetailV4'"),
  'The candidate capture must stop before taking a photo when the actual V4 detail sampler is not active.');
assert.ok(html.includes('id="captureCloseup24Button"') &&
  html.includes('id="captureCloseup24Status"') &&
  html.includes('24 imágenes ANTES y 24 DESPUÉS'),
  'Inspector must expose the dedicated repeatable 24-pair Island 1 comparison control.');
assert.ok(app.includes('async function launchIslandCloseup24Capture') &&
  app.includes('capture_island_coast_closeup_24:true') &&
  app.includes('before_ref:CAPTURE_BASELINE') &&
  app.includes("JSON.stringify({ref:CAPTURE_BRANCH,inputs})"),
  'The Inspector button must dispatch a baseline-pinned 24-pair run without requiring a source-code marker commit.');

// [surf-single-frame-ab] Run one locked-camera, one-frozen-wave-phase, full-resolution Island 1 surf comparison.

// [surf-single-frame-ab] Re-run R10 after updating the independent frozen-wave clock contract.

// [surf-single-frame-ab] Re-run R10 with the pinned 0.6.404 baseline build enabled.

// [surf-single-frame-ab] R10 rerun: shallow checkout and cancellation of superseded R10 attempts.

// [surf-single-frame-ab] R10 test contract now covers the new single-frame capture-only readiness gate.

// [surf-single-frame-ab] R10 contracts now assert the separate frozen wave clock all the way through frame readback.

// [surf-single-frame-ab] R10 test contract now verifies the browser-side macro camera receives the frozen wave time.

// [surf-single-frame-ab] R10 workflow branch whitelist is now covered by the Inspector skip-contract test.

// [surf-single-frame-ab] R10 workflow branch audit contract now includes the dedicated capture branch.

// [surf-single-frame-ab] R10 workflow test now recognizes the shallow-checkout branch allowlist.

// [surf-single-frame-ab] R10 retry after parsing the Inspector workflow branch list robustly.

// [surf-single-frame-ab] R10 patrol-skip conditions are validated for the one-frame capture path.

// [surf-single-frame-ab] R10 now skips both physical patrol execution and patrol report validation.

// [surf-single-frame-ab] Preserve the generic close-up patrol contract while explicitly covering R10.

// [surf-single-frame-ab] Keep the legacy close-up workflow wording contract compatible with R10.

// [surf-single-frame-ab] R10 capture-skip contract now covers the dedicated one-frame surf path.

// [surf-single-frame-ab] R10 rerun with the locked camera safe over the higher baseline shoreline.

// [surf-single-frame-ab] R10 rerun after aligning baseline beach clearance to the shared camera.
