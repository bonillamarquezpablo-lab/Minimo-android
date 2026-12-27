'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const capture=fs.readFileSync('scripts/hrafn-before-after.mjs','utf8');
const game=fs.readFileSync('index.html','utf8');
const buildSite=fs.readFileSync('scripts/build_site.py','utf8');
const report=fs.readFileSync('scripts/create_hrafn_ab_report.py','utf8');
const publisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
const planner=fs.readFileSync('scripts/scene-capture-inspection.mjs','utf8');
const inspector=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const app=fs.readFileSync('inspector/app.js','utf8');
const html=fs.readFileSync('inspector/index.html','utf8');
for(const token of [
  'HRAFN_BEFORE_URL','HRAFN_AFTER_URL','HRAFN_BEFORE_REVISION','HRAFN_AFTER_REVISION','revisionFor(label)',"id: 'dawn'","id: 'noon'","id: 'dusk'","id: 'midnight'",
  'captureCanvas()','clock.pause()','clock.setTime(hour)','__ELSN_CAPTURE_SEED__',
  'typeof window.__ELSN_TEST__.prepareCaptureFrame === \'function\'','worldReady === true','#chooseQuality',
  '#continueUnnamed','#newGameChoice','sampleGraphicsPerformance','medianFps','medianFrameP95Ms',
  'ANGLE SwiftShader','expandCapturePlan','createZoneInspectionShots','api.setCamera(camera)',
  'api.setWaterState({time:hour,tide})','api.sceneViewSnapshot()','cameraVerified',
  'scripts/scene-capture-plan.json','framesPerBuild','manifest.zones',
  "focus:'coast'",'const islandRadius=Number(island?.r),shoreAngle=Math.PI/4;','const shoreRadius=Math.max(4,islandRadius*1.02);','zone.radiusMeters=Math.max(14,islandRadius*.60);','zone.cameraDistanceMeters=Math.max(16,islandRadius*.68);',
  "zone.label=(zone.label||request.label||request.id)+' — costa desde mar abierto'",
  "process.env.HRAFN_CAPTURE_ISLANDS||''",'const selectedZones=requestedIslands.size','expanded.zones.filter(zone=>zone.absolute!==true&&Number.isInteger(zone.islandIndex)&&requestedIslands.has(zone.islandIndex))','HRAFN_CAPTURE_ISLANDS',
  "scope: 'capture-batch'", "cameraMatching: 'same-runtime-camera-replay'", "selectedProfiles: ['coastline-light-depth-shadows']"
]) assert.ok(capture.includes(token),'Missing deterministic multi-zone A/B capture feature: '+token);
assert.ok(capture.includes('const offshoreDistance=islandRadius*.50;'),'Coastal capture must include the complete offshore waterline framing.');
assert.ok(capture.includes('const cameraHeight=Math.max(14,islandRadius*.38);'),'Coastal capture must include the complete offshore waterline framing.');
assert.ok(capture.includes('beyond 1.5R'),'Coastal capture must include the complete offshore waterline framing.');
assert.ok(capture.includes("const islandRadius=Number(island?.r),shoreAngle=Math.PI/4;") &&
  capture.includes("const offshoreDistance=islandRadius*.50;") &&
  capture.includes("const cameraHeight=Math.max(14,islandRadius*.38);"),
  'The offshore camera must keep island radius and shoreline angle in scope for every phase.');
assert.match(capture,/width: 384, height: 832/);
assert.match(capture,/deviceScaleFactor = 3\.75/);
assert.match(capture,/targetPhysicalResolution = Object\.freeze\(\{[\s\S]*?width: Math\.round\(viewport\.width \* deviceScaleFactor\),[\s\S]*?height: Math\.round\(viewport\.height \* deviceScaleFactor\)/);
assert.ok(capture.includes('dimensions.width!==targetPhysicalResolution.width')&&capture.includes('dimensions.height!==targetPhysicalResolution.height')&&capture.includes('viewport: { ...viewport, deviceScaleFactor, targetPhysicalResolution },'),
  'Every published image must preserve the complete 1440×3120 emulated S26 Ultra physical framebuffer.');
assert.match(capture,/isMobile: true, hasTouch: true/);
assert.match(capture,/SM-S948B/);
assert.match(capture,/deviceMemory/);
assert.match(capture,/hardwareConcurrency/);
assert.match(capture,/captureZoneFrame/);
assert.ok(capture.includes("typeof api.stop!=='function'||typeof api.render!=='function'||typeof api.captureCanvas!=='function'") &&
  capture.includes('api.stop();') && capture.includes('api.render();') &&
  capture.includes('const dataUrl=api.captureCanvas();') && !capture.includes('api.captureCanvasBlob()'),
  'Large WebGL captures must stop the continuous loop and read one exact full-resolution Babylon canvas frame.');
assert.ok(!capture.includes('page.screenshot(') && !capture.includes('Page.captureScreenshot') &&
  capture.includes("frameStrategy:'shared-stop-render-canvas'") &&
  capture.includes("const prefix='data:image/png;base64,'"),
  'The Inspector must read the frozen native-resolution game canvas directly instead of timing out on continuous WebGL composition.');
assert.ok((capture.match(/width:result.width,height:result.height/g)||[]).length===2,'Before and after records must persist the actual full-resolution PNG dimensions for Inspector validation.');
assert.ok(capture.includes('const expectedWidth=Number(prepared.cameraReadback?.viewport?.width)')&&
  capture.includes('dimensions.width!==expectedWidth||dimensions.height!==expectedHeight') &&
  capture.includes('dimensions.width!==expectedWidth||dimensions.height!==expectedHeight'),
  'The stopped game-canvas PNG must be rejected unless its dimensions exactly match the physical viewport returned by Babylon.');
assert.ok(game.includes('captureCanvasBlob:()=>new Promise(resolve=>')&&game.includes("targetCanvas.toBlob(blob=>")&&game.includes('const gameRenderFrame=()=>{')&&game.includes('waitForCaptureFrame:()=>new Promise(resolve=>')&&game.includes('pauseForCapture:()=>{engine.stopRenderLoop()')&&game.includes('resumeAfterCapture:()=>{last=performance.now();engine.runRenderLoop(gameRenderFrame)'), 'The game must expose async PNG capture and pause/resume the existing Babylon render loop without changing scene quality.');
assert.ok(buildSite.includes('named_frame_loop_marker = "const gameRenderFrame=()=>{')&&buildSite.includes('engine.runRenderLoop(gameRenderFrame);')&&buildSite.includes('frame_loop_marker = named_frame_loop_marker')&&buildSite.includes('html.count("engine.runRenderLoop(gameRenderFrame);") == 2'),'The site builder must preserve the reusable native Babylon callback and account for its initial registration plus capture-resume registration.');
assert.match(capture,/typeof clock\.pause !== 'function'/);
assert.ok(capture.includes("typeof api.stop!=='function'||typeof api.render!=='function'||typeof api.captureCanvas!=='function'") &&
  capture.includes('api.stop();') && capture.includes('api.render();') &&
  capture.includes('const dataUrl=api.captureCanvas();') && !capture.includes('api.captureCanvasBlob()') &&
  capture.includes("frameStrategy:'shared-stop-render-canvas'") &&
  capture.includes('data:image/png;base64,') &&
  capture.includes('renderPaused:true') &&
  capture.indexOf('api.stop();')<capture.indexOf('api.render();') &&
  capture.indexOf('api.render();')<capture.indexOf('const dataUrl='),
  'A/B capture must stop only the inspection page loop, render one full-quality Babylon frame, then read the same canvas in both legacy and current builds.');
const standardCaptureBody=capture.slice(capture.indexOf('async function captureZoneFrame'),capture.indexOf('async function captureBeachLayerDiagnostics'));
assert.equal(standardCaptureBody.split('api.render();').length-1,1,'Each standard A/B image must request exactly one explicit scene render.');
assert.ok(capture.includes("async function captureBeachLayerDiagnostics(page, shot, phase, label)") &&
  capture.includes("const modes = ['sand-only','sand-no-cull','sand-alpha-blend','sand-legacy-material','no-shadow-receiver','no-shore-foundation','no-terrain','no-submerged-sand','no-water','no-foam','no-footprints','no-trails']") &&
  capture.includes("api.setBeachDiagnosticLayers('restore')") &&
  capture.includes("catch(error){auditError=String(error?.message||error);break;}") &&
  capture.includes("auditError:entry.auditError||null") &&  capture.includes("manifest.beachLayerDiagnostics=await captureBeachLayerDiagnostics"),
  'The candidate A/B must capture reversible beach-layer isolation frames and restore all visibility states afterward.');
assert.doesNotMatch(capture,/prepareStaticCaptureFrame|api\.pauseForCapture\(\)|api\.resumeAfterCapture\(\)/,'Capture must not use the legacy helper that removes reflection or the candidate-only loop scheduler.');
assert.ok(capture.includes('const bytes=Buffer.from(prepared.dataUrl.slice(prefix.length),\'base64\')') &&
  capture.includes('dimensions.width!==expectedWidth||dimensions.height!==expectedHeight'),
  'The canvas PNG readback must preserve and verify its actual physical device resolution.');
assert.ok(capture.includes('window.__ELSN_ATMOSPHERE_CONTROLS || window.__ELSN_ATMOSPHERE') &&
  capture.includes("frameStrategy:'shared-stop-render-canvas'") &&
  capture.includes('api.stop();') && capture.includes('api.render();') &&
  capture.includes('api.captureCanvas()') &&
  !capture.includes('page.screenshot(') &&
  !capture.includes('Page.captureScreenshot'),
  'Legacy and current builds must use the same deterministic game-canvas readback, not a continuously composited screenshot.');
assert.ok(capture.indexOf('api.stop();')<capture.indexOf('api.render();') &&
  capture.indexOf('api.render();')<capture.indexOf('const dataUrl=') &&
  capture.indexOf('const dataUrl=')<capture.indexOf('const bytes=Buffer.from(prepared.dataUrl.slice(prefix.length),\'base64\')'),
  'Capture order must be stop, render, PNG readback, then dimension validation; no timing delay is used as a readiness substitute.');
assert.match(capture,/if\(shots\.length>120\)/);
assert.match(capture,/beforeRevision===afterRevision/);
assert.match(capture,/\^\[a-f0-9\]\{40\}\$/);
assert.doesNotMatch(capture,/manifest\.builds\.before\.build!==\s*'0\.6\.404'/,'The A/B comparator must allow a source-code comparison when both commits share the same release version.');
assert.doesNotMatch(capture,/request\.zone\?\.islandIndex/,'Normalized zones must be filtered by their top-level zero-based islandIndex.');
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
for(const token of ['phase_previews = {"before": {}, "after": {}, "difference": {}}','phase_filename = zone_id + "-" + phase_id + "-" + kind + ".png"','format="PNG"','compress_level=6','zone["phasePreviews"] = phase_previews']) {
  assert.ok(report.includes(token),'The A/B report must export full-resolution phase assets for the Inspector gallery: '+token);
}
for(const token of [
  'scripts/hrafn-before-after.mjs','scripts/create_hrafn_ab_report.py','HRAFN_BEFORE_URL',
  'HRAFN_AFTER_URL','artifacts/hrafn-before-after/report.md','Comparación gráfica móvil S26 Ultra'
])assert.ok(inspector.includes(token),'Unified inspector missing A/B phase: '+token);
assert.ok(inspector.includes('zoneId+\'-\'+kind+\'.jpg\'')||inspector.includes('zoneId+\'-\'+kind'), 'Unified Inspector must publish one before/after/difference strip per zone.');
assert.match(app,/activeCompareZone/);
assert.match(app,/setCompareImageFrame/);
assert.match(app,/compareZone/);
assert.match(app,/width='400%'/);
const performanceSamplingPosition=capture.indexOf('const performance = await sampleGraphicsPerformance(page, label, startupHeapTrace);');
const visualCaptureProfilePosition=capture.indexOf("const inspectionVisualProfile = captureVisualProfileMode==='high-depth'");
assert.ok(capture.includes("const captureVisualProfileMode=(process.env.HRAFN_CAPTURE_VISUAL_PROFILE||'native').trim().toLowerCase()") &&
  capture.includes("if(!['native','high-depth'].includes(captureVisualProfileMode))"),
  'The A/B capture must default to native runtime lighting and validate an explicit high-depth opt-in.');
assert.ok(performanceSamplingPosition>=0&&visualCaptureProfilePosition>performanceSamplingPosition,
  'Gameplay performance must be sampled before any optional high-depth capture effects are enabled.');
assert.ok(capture.includes('async function enableInspectionVisualQuality(page,label)') &&
  capture.includes('new B.SSAO2RenderingPipeline') &&
  capture.includes('new B.CascadedShadowGenerator(2048,atmosphere.sunLight)') &&
  capture.includes('cascaded.numCascades=2') &&
  capture.includes('map.refreshRate=1') &&
  capture.includes("scope:'native-game-renderer'") &&
  capture.includes('captureVisualProfile: inspectionVisualProfile') &&
  capture.includes("appliedTo:'baseline-and-candidate'"),
  "The optional high-depth profile must remain available, while the default A/B preserves each build's native render pipeline.");

assert.ok(capture.includes("async function captureBeachLayerDiagnostics(page, shot, phase, label)") &&
  capture.includes("const modes = ['sand-only','sand-no-cull','sand-alpha-blend','sand-legacy-material','no-shadow-receiver','no-shore-foundation','no-terrain','no-submerged-sand','no-water','no-foam','no-footprints','no-trails']") &&
  capture.includes("api.setBeachDiagnosticLayers('restore')") &&
  capture.includes("manifest.beachLayerDiagnostics=await captureBeachLayerDiagnostics"),
  'The candidate A/B must capture reversible layer-isolation PNGs and restore every mesh after each diagnosis.');

assert.ok(capture.includes("const diagnosticShot=comparisonPlan.shots.find(shot=>shot.islandIndex===0&&shot.phaseId==='noon')") &&
  capture.includes("const diagnosticPhase=phases.find(phase=>phase.id==='noon')"),
  "Material and face-culling diagnostic captures must use the noon frame so their output is bright enough to inspect.");
assert.ok(capture.includes("sand-no-cull") && capture.includes("sand-alpha-blend") && capture.includes("sand-legacy-material"),
  "The beach diagnostics must compare the production culling/alpha mode against two independent and one combined legacy render variants.");
assert.ok(capture.includes("visibleLayers:entry.state?.layers||[]") && capture.includes("beachAudit:entry.audit||null"),
  "Every isolated frame must retain mesh visibility, enabled state, material readiness, bounds and depth-bias evidence.");


assert.ok(capture.includes("const materialReady=audit.meshState?.materialReady;") &&
  capture.includes("const sandMeshReady=!sandIsActive||(audit.meshState?.visible===true&&audit.meshState?.enabled===true)") &&
  capture.includes("await new Promise(resolve=>requestAnimationFrame(()=>resolve()))") &&
  capture.includes("if(!ready)throw new Error('La malla/material de arena no quedó listo en '+mode"),
  "Material-variant screenshots must wait for the real sand mesh to be enabled and its Babylon effect to compile before reading the canvas.");

assert.ok(game.includes("maxRadialRows:63") &&
  game.includes("radialStepMeters:Number(layer.radialStepMeters)||null") &&
  game.includes("dynamicNormals:{") &&
  game.includes("depthBiasUnits:Number(shadowMaterial?.zOffsetUnits)||0"),
  'The A/B manifest source must expose the 63-row index-safe mesh budget, actual radial spacing, dynamic-normal cost and shadow receiver depth bias.');
assert.ok(game.includes("mode==='no-shore-foundation'") &&
  game.includes("shoreFoundationMeshes[islandIndex]||null") &&
  game.includes("workBudgetMs:GroundDynamics.counts().beachWorkBudgetMs") &&
  game.includes("shoreFoundation:{") && capture.includes("La auditoría de arena falló en") &&
  capture.includes("'no-shore-foundation'"),
  'The visual audit must isolate the buried island foundation and read its performance budget through the owning subsystem.');
assert.ok(game.includes("material.zOffsetUnits=-1;") &&
  game.includes("coastalSandDepthBiasUnits:-1") &&
  game.includes("sandDepthBias:{") &&
  game.includes("zOffsetUnits:Number(layer.material?.zOffsetUnits)||0"),
  'The A/B manifest source must record the active sand-heightfield depth bias so a black z-fighting seam can be correlated with the render state.');
assert.ok(capture.includes("captureVisualProfileMode,") &&
  capture.includes("captureVisualProfileMode==='high-depth'") &&
  capture.includes("scope:'native-game-renderer'"),
  'The manifest must record whether the A/B used each build native renderer or the optional high-depth inspection profile.');
assert.ok(capture.includes("const profileKeys=[") &&
  capture.includes("JSON.stringify(profileSignature(beforeVisual))===JSON.stringify(profileSignature(afterVisual))") &&
  capture.includes("const nativeProfileValid=captureVisualProfileMode!=='native'") &&
  capture.includes("beforeVisual?.shadows==='runtime-native'"),
  'A/B validation must accept matching native profiles and matching opt-in high-depth profiles without forcing SSAO/CSM in native mode.');
assert.ok(report.includes("pixel_change_threshold = 12") &&
  report.includes("rawChangedPixelRatio") &&
  report.includes("pixelChangeThreshold"),
  'The headline change ratio must ignore tiny per-pixel shifts while retaining the raw ratio for audit.');
assert.ok(report.includes("Δ ≥ 12/255") &&
  report.includes("Cada build conserva su propio renderizador nativo"),
  'The report must explain the visible-change threshold and whether the native or optional high-depth profile was used.');
assert.ok(workflow.includes("capture_visual_profile:") &&
  workflow.includes("default: native") &&
  workflow.includes("HRAFN_CAPTURE_VISUAL_PROFILE:"),
  'The workflow must default to native renderer captures and allow explicit high-depth diagnostics.');
assert.ok(inspector.includes("HRAFN_CAPTURE_VISUAL_PROFILE:process.env.HRAFN_CAPTURE_VISUAL_PROFILE||'native'"),
  'The unified Inspector must pass the selected visual profile to the A/B capture runner.');

assert.ok(report.includes('format="PNG"') && report.includes('compress_level=6') && !report.includes('quality=90'),
  'Per-phase full-resolution captures must be retained as lossless PNG rather than JPEG.');
assert.ok(publisher.includes("89504e470d0a1a0a") &&
  publisher.includes("phaseId+'-'+kind+'.png'") &&
  publisher.includes("lossless-full-resolution-png-per-zone-per-hour") &&
  publisher.includes("captureVisualProfile:builds.after?.captureVisualProfile"),
  'The Inspector publisher must validate dimensions and retain lossless PNGs with the actual inspection profile.');

assert.ok(html.includes('id="compareZone"')&&html.includes('id="compareRange"')&&html.includes('id="beforeImage"')&&html.includes('id="afterImage"'),
  'Capturas must expose the zone selector and horizontal before/after wipe.');
for(const token of [
  'Build the baseline game in an isolated worktree','git rev-parse "$GITHUB_SHA^"',
  'for attempt in $(seq 1 32); do','No distinct buildable baseline found in the 32-commit recovery window',
  '4176','HRAFN_BEFORE_URL:','HRAFN_AFTER_URL: http://127.0.0.1:4175/','HRAFN_BEFORE_REVISION: ${{ steps.baseline.outputs.sha }}','HRAFN_AFTER_REVISION: ${{ github.sha }}','artifacts/hrafn-before-after/'
])assert.ok(workflow.includes(token),'Workflow missing exact parent baseline/mobile A/B wiring: '+token);
assert.doesNotMatch(workflow,/feature\/unified-atmosphere-system/);
assert.doesNotMatch(workflow,/manual-game-test-no-inspector|pull_request\.number\s*[!=]=\s*121/);
assert.doesNotMatch(workflow,/^    continue-on-error:\s*true$/m);
console.log('MULTI-ZONE A/B + FOUR HOURS + HORIZONTAL WIPE CONTRACT OK');
