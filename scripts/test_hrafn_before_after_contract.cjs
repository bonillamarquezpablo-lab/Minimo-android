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
for(const token of [
  'HRAFN_BEFORE_URL','HRAFN_AFTER_URL',"id: 'dawn'","id: 'noon'","id: 'dusk'","id: 'midnight'",
  'captureCanvas()','clock.pause()','clock.setTime(hour)','__ELSN_CAPTURE_SEED__',
  'typeof window.__ELSN_TEST__.prepareCaptureFrame === \'function\'','worldReady === true','#chooseQuality',
  '#continueUnnamed','#newGameChoice','sampleGraphicsPerformance','medianFps','medianFrameP95Ms',
  'ANGLE SwiftShader','expandCapturePlan','createZoneInspectionShots','api.setCamera(camera)',
  'api.setWaterState({time:hour,tide})','api.sceneViewSnapshot()','cameraVerified',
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
assert.doesNotMatch(capture,/api\.render\(\)/,'The A/B capture must not force an extra synchronous full-scene render.');
assert.match(capture,/60000,label\+' '\+shot\.zoneId\+' '\+phase\.id\+' lectura del lienzo'/);
assert.match(capture,/api\.waitForRenderFrame\(\{timeoutMs:15000,minFrames:2\}\)/,
  'Every A/B frame must wait for two actual Babylon render-loop frames after changing camera, time and tide.');
assert.match(capture,/function inspectPngBuffer\(bytes\)/);
assert.match(capture,/createHash\('sha256'\)/);
assert.match(capture,/const viewport=cameraReadback\?\.viewport/);
assert.match(capture,/frameBarrier:result\.frameBarrier/);
assert.match(capture,/function assertRuntimeClean\(build,label\)/);
assert.match(capture,/build\?\.pageErrors/,'The A/B runtime gate must read the pageErrors field actually persisted in each build manifest.');
assert.match(capture,/build\?\.consoleErrors/,'The A/B runtime gate must reject captured console errors from both builds.');
assert.match(capture,/captureIntegrity=\{status:'verified'/);
assert.match(capture,/row\.before\?\.sha256/);
assert.match(report,/hashlib\.sha256\(raw\)\.hexdigest\(\)/);
assert.match(report,/Blank, flat or corrupted-looking frame rejected/);
assert.match(report,/ensure_synced_pair\(row\["before"\], row\["after"\]/);
assert.match(inspector,/capture\.frameBarrier\?\.ready===true/);
assert.match(inspector,/captureIntegrity:m\.captureIntegrity\|\|null/);
assert.match(app,/function verifyCapturePair\(phase\)/);
assert.match(app,/function bindEvidenceImageValidation\(\)/);
assert.match(app,/function setCaptureTab\(tab\)/);
assert.match(app,/function renderCapturePerformance\(data\)/);
assert.match(html,/data-capture-tab="all"/);
assert.match(html,/id="captureEvidencePanel"/);
assert.match(html,/id="capturePerformancePanel"/);
assert.match(capture,/if\(shots\.length>120\)/);
assert.match(capture,/if\(manifest\.builds\.before\.build&&manifest\.builds\.after\.build&&manifest\.builds\.before\.build===manifest\.builds\.after\.build\)/);
assert.match(capture,/Comparación rechazada: antes y después apuntan al mismo build/);
assert.match(capture,/cameraReadback/);
assert.match(capture,/framesPerBuild:expected/);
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
  'for attempt in $(seq 1 32); do','No distinct buildable baseline found in the 32-commit recovery window',
  '4176','HRAFN_BEFORE_URL:','HRAFN_AFTER_URL: http://127.0.0.1:4175/','artifacts/hrafn-before-after/'
])assert.ok(workflow.includes(token),'Workflow missing exact parent baseline/mobile A/B wiring: '+token);
assert.doesNotMatch(workflow,/feature\/unified-atmosphere-system/);
assert.doesNotMatch(workflow,/manual-game-test-no-inspector|pull_request\.number\s*[!=]=\s*121/);
assert.doesNotMatch(workflow,/^    continue-on-error:\s*true$/m);
assert.match(report,/phasePreviews/);
assert.match(report,/quality=preview_jpeg_quality, subsampling=0/);
assert.match(inspector,/framesPerBuild/);
assert.match(sceneCapture,/await new Promise\(resolve=>requestAnimationFrame/,'Full-resolution scene captures must wait for the browser to present the selected camera before readback.');
console.log('MULTI-ZONE A/B + FOUR HOURS + FULL-RESOLUTION CAPTURE CONTRACT OK');
