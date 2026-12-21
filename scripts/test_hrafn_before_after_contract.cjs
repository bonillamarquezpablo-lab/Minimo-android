'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const capture=fs.readFileSync('scripts/hrafn-before-after.mjs','utf8');
const sceneCapture=fs.readFileSync('scripts/custom-scene-capture.mjs','utf8');
const report=fs.readFileSync('scripts/create_hrafn_ab_report.py','utf8');
const planner=fs.readFileSync('scripts/scene-capture-inspection.mjs','utf8');
const inspector=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
const game=fs.readFileSync('index.html','utf8');
for(const token of [
  'HRAFN_BEFORE_URL','HRAFN_AFTER_URL',"id: 'dawn'","id: 'noon'","id: 'dusk'","id: 'midnight'",
  'captureCanvas()','clock.pause()','clock.setTime(hour)','__ELSN_CAPTURE_SEED__',
  'typeof window.__ELSN_TEST__.prepareCaptureFrame === \'function\'','worldReady === true','#chooseQuality',
  '#continueUnnamed','#newGameChoice','sampleGraphicsPerformance','medianFps','medianFrameP95Ms',
  'ANGLE SwiftShader','expandCapturePlan','createZoneInspectionShots','api.setCamera(camera)',
  'api.setWaterState({time:hour,tide,freeze:true})','api.sceneViewSnapshot()','cameraVerified',
  'scripts/scene-capture-plan.json','framesPerBuild','manifest.zones'
]) assert.ok(capture.includes(token),'Missing deterministic multi-zone A/B capture feature: '+token);
assert.match(capture,/width: 852, height: 480/);
assert.match(capture,/deviceScaleFactor = 2/);
assert.match(capture,/isMobile: true, hasTouch: true/);
assert.match(capture,/SM-S948B/);
assert.match(capture,/deviceMemory/);
assert.match(capture,/hardwareConcurrency/);
assert.match(capture,/captureZoneFrame/);
assert.match(capture,/typeof clock\.pause !== 'function'/);
assert.match(capture,/captureCanvasBlob/,'A/B capture must use the asynchronous preserved-canvas Blob channel first.');
assert.match(capture,/native-canvas-blob-compat/,'The exact 0.6.407 baseline must use native toBlob when the newer game hook is absent.');
assert.match(capture,/targetCanvas\.toBlob\(/,'The asynchronous Blob channel must work on historical builds that do not expose captureCanvasBlob.');
assert.match(capture,/reader\.readAsDataURL\(blob\)/);
assert.match(capture,/full-viewport compositor capture/);
assert.match(capture,/JSON\.stringify\(captureErrors\)/,'A failed capture must report each independent capture-channel error.');
assert.match(capture,/Page\.captureScreenshot/,'A/B capture must read the already-composited canvas rather than serializing it through toDataURL first.');
assert.match(capture,/full-viewport compositor capture/,'A/B capture must use the full viewport compositor instead of the old canvas clip path.');
assert.match(capture,/format:'png',fromSurface:true,captureBeyondViewport:false,optimizeForSpeed:true/);
assert.match(capture,/page\.screenshot\(\{type:'png',fullPage:false,animations:'disabled'/,'Playwright viewport screenshot must remain as a bounded fallback.');
assert.match(capture,/page\.screenshot\(\{type:'png',fullPage:false,animations:'disabled'/);
assert.match(capture,/legacy canvas readback/,'The expensive data-URL method may only be used as a bounded last-resort fallback.');
assert.match(capture,/captureMs:Date\.now\(\)-captureStartedAt/);
assert.match(capture,/captureScope==='single-coast-zone'[\s\S]*?skipReason/,'The one-zone smoke must not report SwiftShader FPS as a device benchmark.');
assert.match(capture,/api\.stop\(\)/,'A/B capture must stop the continuous game render loop before reading pixels.');
assert.match(capture,/api\.render\(\)/,'Each selected time phase must render one full-quality scene frame after the loop is stopped.');
assert.match(capture,/stopped-loop-single-full-quality-scene-render/,'The manifest must identify the deterministic single-frame capture path.');
assert.ok(capture.includes("), 120000, label+' '+shot.zoneId+' '+phase.id+' preparación de cámara y fotograma');"),
  'The outer timeout must bound the manual render fallback without aborting at the old 90-second limit.');
assert.match(capture,/typeof api\.stop!=='function'/);
assert.match(capture,/renderLoopStopped:true/,'Each capture must record that the continuous render loop was stopped.');
const stopAt=capture.indexOf('api.stop();'),manualRenderAt=capture.indexOf('api.render();',stopAt);
assert.ok(stopAt>=0&&manualRenderAt>stopAt,'The loop must be stopped before the full-quality manual scene render.');
assert.match(capture,/api\.prepareCaptureFrame\(\{\s*timeoutMs:\s*120000\s*\}\)/,'The full startup readiness/texture audit must still run once per build.');
assert.match(capture,/preparación de cámara y fotograma/);
assert.match(capture,/frameBarrier:result\.frameBarrier/);
assert.match(capture,/asynchronous Blob capture'\)/,'The asynchronous Blob channel must allow enough time for a complete software-rendered frame.');
assert.match(capture,/if\(shots\.length>120\)/);
assert.match(capture,/if\(!manifest\.builds\.before\.build\|\|!manifest\.builds\.after\.build\)/);
assert.match(capture,/Comparación rechazada: antes y después apuntan al mismo build/);
assert.match(capture,/cameraReadback/);
assert.equal((capture.match(/visualAudit:result\.visualAudit,waterReadback:result\.waterReadback,captureMs:result\.captureMs,captureErrors:result\.captureErrors,frameBarrier:result\.frameBarrier,clock:result\.clockState/g)||[]).length,2,
  'Both baseline and candidate capture records must persist the actual water snapshot before A/B comparison.');
assert.match(capture,/profilesPerIsland: comparisonPlan\.profileCount/);
assert.match(capture,/shots\.length!==expectedFramesPerBuild/);
assert.ok(capture.includes('HRAFN_CAPTURE_SCOPE')&&capture.includes("expectedFramesPerBuild=selectedIndexes.length*selectedProfiles.length*phases.length"),'Capture scope must be bounded and its image budget derived from the selected zones/profiles.');
assert.ok(capture.includes("selectedIndexes=captureScope==='single-coast-zone'?[0]:expectedIndexes")&&capture.includes("selectedProfiles=captureScope==='single-coast-zone'?viewProfiles.slice(0,1):viewProfiles"),'Smoke mode must capture one real coastal zone while retaining full-scope defaults.');
assert.ok(capture.includes("expectedFramesPerBuild: captureScope==='single-coast-zone'?4:104"),'The manifest must declare 4 smoke frames or 104 full-scope frames per build.');
assert.match(capture,/surf-foam/);
assert.match(capture,/wet-dry-transition/);
assert.match(capture,/inspectPng/);
assert.match(capture,/inspectCameraPair/);
assert.match(capture,/createHash\('sha256'\)/);
assert.match(report,/deviation < 2\.2/,'The report builder must perform the strict nonblank-pixel audit after compositor capture.');
assert.match(game,/testWaterCaptureFreeze=freeze===true/);
assert.match(game,/waitForRenderFrame:async\(\{timeoutMs=60000\}=\{\}\)/,'The game must expose a lightweight render-loop barrier for repeated A/B frames.');
assert.match(game,/render:\(\)=>scene\.render\(\)/,'The test API must expose a full-quality synchronous render fallback for a stalled software render loop.');
assert.match(game,/framesDelta=currentFrame-initialFrame/);
assert.match(game,/method:'lightweight-render-loop-frame-counter'/);
assert.match(game,/testModeEnabled&&testWaterCaptureFreeze/);
assert.match(capture,/freeze:true/);
assert.match(capture,/rawWaterReadback=api\.snapshot\(\)/);
assert.match(capture,/clockVerification:Number\.isFinite\(actualWaterTime\)\?'snapshot-readback':'setWaterState-acknowledged-legacy'/,'The capture manifest must distinguish real water snapshot readback from the baseline setter acknowledgement.');
assert.match(capture,/oceanTime:Number\.isFinite\(actualWaterTime\)\?actualWaterTime:hour/);
assert.match(capture,/setWaterState-acknowledged-legacy/);
assert.match(capture,/rawWaterReadback\?\.tide\?\.mode/);
assert.match(capture,/estado interno del agua distinto/);
assert.match(report,/Internal ocean clock mismatch/);
assert.match(report,/Internal tide mode mismatch/);
assert.match(report,/def validate_capture_record/);
assert.ok(report.includes('capture_scope == "single-coast-zone"')&&report.includes('expected_frames != 4')&&report.includes('expected_frames != 104'),'The A/B report builder must accept the four-frame smoke and preserve strict 104-frame full mode.');
assert.match(report,/def validate_camera_pair/);
assert.match(report,/SHA-256 mismatch/);
assert.match(report,/PNG header dimensions mismatch/);
assert.match(report,/visually blank or nearly uniform/);
assert.ok(capture.includes("expectedFramesPerBuild: captureScope==='single-coast-zone'?4:104"),'The manifest must preserve the correct frame count for each capture scope.');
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
assert.doesNotMatch(workflow,/feature\/unified-atmosphere-system/);
assert.doesNotMatch(workflow,/manual-game-test-no-inspector|pull_request\.number\s*[!=]=\s*121/);
assert.doesNotMatch(workflow,/^    continue-on-error:\s*true$/m);
assert.match(report,/phasePreviews/);
assert.match(report,/quality=preview_jpeg_quality, subsampling=0/);
assert.match(inspector,/framesPerBuild/);
assert.match(sceneCapture,/await new Promise\(resolve=>requestAnimationFrame/,'Full-resolution scene captures must wait for the browser to present the selected camera before readback.');
console.log('MULTI-ZONE A/B + FOUR HOURS + FULL-RESOLUTION CAPTURE CONTRACT OK');
