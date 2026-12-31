'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const builder=fs.readFileSync('scripts/build_site.py','utf8');
const validator=fs.readFileSync('scripts/validate_release.py','utf8');
const gameSource=fs.readFileSync('index.html','utf8');
const atmosphere=fs.readFileSync('scripts/nordic/atmosphere-system.js','utf8');
const qualityLab=fs.readFileSync('scripts/quality-render-lab.js','utf8');

assert.ok(gameSource.includes('const meshSnapshot=scene.meshes.slice();') && gameSource.includes('const batchSize=isTouchDevice?24:40;') && gameSource.includes('await yieldWaterReflectionBuildFrame();') && gameSource.includes('const MAX_WATER_REFLECTION_MESHES=180;') && gameSource.includes('const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);') && gameSource.includes("mode:'time-sliced-180-mesh-cap-essential-sky-nearest-camera'"), 'Water reflections must reserve sky/sun while retaining the strict 180-entry cap.');

for(const marker of [
  'highTierGpuMatch=',
  'highHeadroomQualityMobile=',
  'qualityDprCurrent=qualityDpr',
  'qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)',
  'const targetFrameRate=isPerformanceMode?30:60;',
  'fpsHudTime+=rawFrameMs/1000;fpsHudFrames++',
  'renderedFps=measured',
  'renderedFps||engine.getFps()',
  'qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)',
  'window.__ELSN_RENDER_RESOLUTION=()=>{',
  'const gpuTimerQueryExtensionName=profileDiagnosticsEnabled?',
  'const gpuTimerQueryAutoEnabled=profileDiagnosticsEnabled&&!!gpuTimerQueryExtensionName;',
  'perf_gpu_query_marker',
  "if(perfAuditScenario==='sin seleccionar')return null;",
  'perf_audit_record_marker',
  'perf_render_loop_marker',
  'performanceAuditActive=perfAuditScenario',
  "if(perfAuditScenario==='sin seleccionar')return;",
  'const gpuDebugRendererInfo=profileDiagnosticsEnabled?',
  'gpuTimerQueryStatus:!profileDiagnosticsEnabled?',
  'gpuContextCanvas.addEventListener(\'webglcontextrestored\'',
  'renderPipelineDiagnostics:(()=>{try{const pipeline=renderPipeline||null;',
  'shadowCasterCount:map&&Array.isArray(map.renderList)?map.renderList.length:null',
  'customRenderTargetCount:scene&&Array.isArray(scene.customRenderTargets)?scene.customRenderTargets.length:null',
  'window.__ELSN_GPU_CONTEXT_LIFECYCLE=gpuContextLifecycle;',
  "perfGpuPending.length=0;perfGpuActiveQuery=null;perfGpuExtension=null;perfGpuMode='unavailable';perfGpuDisjoint=false;",
  'physicalPixelCoveragePct',
  'fullNativeResolution:drawingBufferAvailable&&renderWidth===physicalPixelWidth&&renderHeight===physicalPixelHeight',
  'EL SIN NOMBRE: estabilidad por debajo del objetivo de 60 FPS.',
  'renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples))',
  'renderPipeline.sharpen.edgeAmount=.34',
  'nordicWaterMirror.refreshRate=isTouchDevice?12:8',
  'shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:(highHeadroomQualityMobile?10:4))',
  'size=highHeadroomQualityMobile?1024:512',
  'highHeadroomQualityMobile?2048:1024',
  'const size=highHeadroomQualityMobile?512:256',
  'highHeadroomQualityMobile,reportedMemory',
]) assert.ok(builder.includes(marker),'Missing graphics-quality guardrail: '+marker);

const reflectionStart=gameSource.indexOf('let nordicWaterReflectionBuildPromise=null,requestedWaterReflectionIslandIndex=-2,waterReflectionBuildGeneration=0;');
const reflectionEnd=gameSource.indexOf("\n try{\n  if(B.MirrorTexture",reflectionStart);
assert.ok(reflectionStart>=0&&reflectionEnd>reflectionStart,'The active-island water reflection builder must be present in source.');
const reflectionBuilder=gameSource.slice(reflectionStart,reflectionEnd);
assert.ok(gameSource.includes('if(B.MirrorTexture&&B.Plane&&(!isPerformanceMode||(isTouchDevice&&!isConstrainedMobile)))'), 'Flagship phones in Performance must retain the bounded sky reflection; only constrained mobile hardware skips the mirror pass.');
for(const marker of ['const meshSnapshot=scene.meshes.slice();','const batchSize=isTouchDevice?24:40;','await yieldWaterReflectionBuildFrame();',"mode:'time-sliced-180-mesh-cap-essential-sky-nearest-camera'",'const MAX_WATER_REFLECTION_MESHES=180;','const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);','const nextRenderList=essentialReflectionMeshes.slice();','candidateReflectionMeshes.sort((a,b)=>a.distanceSquared-b.distanceSquared||a.order-b.order);','const availableSlots=Math.max(0,MAX_WATER_REFLECTION_MESHES-nextRenderList.length);','nordicWaterMirror.renderList=nextRenderList'])
 assert.ok(reflectionBuilder.includes(marker),'Missing 180-mesh water-reflection guardrail: '+marker);
assert.ok(reflectionBuilder.indexOf('const essentialReflectionMeshes=')<reflectionBuilder.indexOf('for(let offset=0;offset<meshSnapshot.length;offset+=batchSize)'), 'The sky/sun must be reserved before scanning scene meshes.');
assert.ok(reflectionBuilder.indexOf('candidateReflectionMeshes.sort(')<reflectionBuilder.indexOf('nordicWaterMirror.renderList=nextRenderList'), 'The bounded list must be selected by camera distance before publication.');
assert.ok(reflectionBuilder.includes('const selectedCandidateCount=Math.min(availableSlots,candidateReflectionMeshes.length);') && reflectionBuilder.includes('for(let i=0;i<selectedCandidateCount;i++)nextRenderList.push(candidateReflectionMeshes[i].mesh);'), 'Selected candidates must respect the remaining total reflection budget.');
for(const forbidden of ['foliageMesh','thinInstanceBatch','tinyReflectionDetail','reflectionFilteredMeshCount'])
 assert.ok(!reflectionBuilder.includes(forbidden),'Water reflections must not introduce unrelated destructive detail filters: '+forbidden);


assert.ok(builder.includes('qualityDprCurrent=qualityDpr') && builder.includes('qualityRuntimeAdaptiveActive=!isPerformanceMode;') && builder.includes('const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));') && builder.includes('qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)') && builder.includes('qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)') && builder.includes('physicalPixelCoveragePct'), 'Quality must use real adaptive internal resolution with a bounded high-quality floor and report actual physical-pixel coverage.');
assert.ok(builder.includes('highHeadroomQualityMobile?22:48') && builder.includes('highHeadroomQualityMobile?64:136'), 'Flagship Quality must use earlier grass LOD at 22 m / 64 m while preserving every tuft and the full near-detail geometry.');
const adaptiveCode=builder.split('quality_adaptive_code = r"""')[1]?.split('"""')[0]||'';
assert.ok(adaptiveCode.includes('qualityRuntimeAdaptiveActive=!isPerformanceMode;') && adaptiveCode.includes('const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));') && adaptiveCode.includes('gpu-pressure-inferred') && adaptiveCode.includes('gpuBoundInferred=!!gpuBound') && adaptiveCode.includes('renderP95Ms') && adaptiveCode.includes('renderBound') && adaptiveCode.includes('render-submission-pressure-inferred') && adaptiveCode.includes('cpu-bound-native-resolution-preserved') && adaptiveCode.includes('headroom-recovery') && adaptiveCode.includes('window.__ELSN_ADAPTIVE_RESOLUTION_TEST__=()=>{'), 'Quality must adapt to GPU pressure and expensive scene submission, but not pure world-update stalls, and recover gradually.');
assert.ok(adaptiveCode.includes('qualityRenderWindow=new Float32Array(120)') && adaptiveCode.includes('feedWindow(24,22,2,5000)') && adaptiveCode.includes('feedWindow(24,22,15,5000)') && adaptiveCode.includes('renderPressureHandled') && adaptiveCode.includes("renderPressure.adaptive.reason==='render-submission-native-floor'") && adaptiveCode.includes("gpuPressure.adaptive.reason==='gpu-pressure-native-floor'") && adaptiveCode.includes("headroomRecovery.adaptive.reason==='native-quality'"), 'The adaptive self-test must distinguish pure CPU stalls from CPU scene-submission pressure and verify bounded scale/recovery while preserving shadows and grass.');
assert.ok(adaptiveCode.includes('startupAgeMs<20000') && adaptiveCode.includes('fpsSample<(startupAdaptiveWindow?.35:.9)') && adaptiveCode.includes('qualityWindowCount<(startupAdaptiveWindow?12:30)') && adaptiveCode.includes('pressureRatio>=3?0.24') && adaptiveCode.includes('pressureRatio>=2?0.18:0.12') && adaptiveCode.includes('downscaleCooldownMs=pressureRatio>=3?(startupAdaptiveWindow?400:650):(pressureRatio>=2?(startupAdaptiveWindow?550:850):1200)') && adaptiveCode.includes('feedWindow(55,45,20,5000)') && adaptiveCode.includes('severeRenderPressureHandled') && adaptiveCode.includes('downscaleStep===.24'), 'Severe render pressure must trigger a faster, bounded internal-resolution response, with a shorter sampling window and a regression test.');
assert.ok(!adaptiveCode.includes('qualityDprSlowSamples') && !adaptiveCode.includes('qualityDprStableSamples'), 'The adaptive controller must use its bounded rolling frame/CPU windows instead of stale counters.');
assert.ok(builder.includes('let lastWorldUpdateMs=0,lastRenderCpuMs=0;'), 'Shared frame-loop timing bindings must remain available after the Quality-scale change.');
assert.ok(builder.includes('targetFrameRate=isPerformanceMode?30:60') && builder.includes('renderDpr:qualityDprCurrent') && builder.includes('qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)'), 'Performance diagnostics must retain the 60 FPS Quality target and report adaptive internal render scale.');
assert.ok(builder.includes('frame_loop_replacement = frame_loop_marker') && builder.includes('frame_clock_replacement = frame_clock_marker') && !builder.includes('frameIntervalMs=1000/targetFrameRate') && !builder.includes('if(now+.5<nextRenderAt)return'), 'Quality must not throttle Babylon rendering below the display refresh rate.');
assert.ok(builder.includes('window.__ELSN_RENDER_RESOLUTION=()=>') && builder.includes('engine._gl?.drawingBufferWidth') && builder.includes('engine._gl?.drawingBufferHeight') && builder.includes('drawingBufferAvailable') && builder.includes('physicalPixelWidth') && builder.includes('physicalPixelHeight') && builder.includes('physicalPixelCoveragePct') && builder.includes('contextLost:!!engine._gl?.isContextLost?.()'), 'The runtime must report the actual WebGL screen drawing buffer and context-loss state without clamping an unavailable buffer into a plausible 1x1 framebuffer.');
assert.ok(builder.includes('qualityLabFsr1Requested') && builder.includes('const fsr1InputScale=.87;') && builder.includes('if(fsr1Candidate){'), 'FSR1 must remain available behind the explicit debug opt-in.');
const lab=fs.readFileSync('scripts/quality-render-lab.js','utf8');
for(const marker of ['BENCHMARK_MS=15000','PRESETS=[1.8,2.1,2.5,3.0,3.75]','CROP_ZOOM=2','p95<14','p95>18','navigator.clipboard.writeText'])assert.ok(lab.includes(marker),'Missing quality lab feature: '+marker);
assert.ok(!lab.includes('localStorage'),'The quality lab must not persist settings by default.');
assert.ok(builder.includes('legacy_fsr_guard = "if(" + "fsr1" + "Candidate){"') && builder.includes('html.replace(legacy_fsr_guard, "if(!fsr1Candidate)'), 'The obsolete FSR block must be guarded before scene construction.');
assert.ok(gameSource.includes("antialias:activeGraphicsProfile!=='performance'"), 'Native engine antialiasing must remain enabled in Quality.');
assert.ok(builder.includes('class NordicWaterGpuPlugin extends B.MaterialPluginBase') &&
  builder.includes('CUSTOM_VERTEX_UPDATE_POSITION') && builder.includes('CUSTOM_VERTEX_UPDATE_NORMAL') &&
  builder.includes("ground.setVerticesData('norseWaterCoastalCap',waterCoastalCapStrength,false,1)"),
  'The ocean mesh must deform and rebuild analytical normals in its GPU vertex shader.');
assert.ok(builder.includes('waterLastUploadBytes=0;waterLastNormalMs=0;') &&
  builder.includes('cpuMeshVertexEvaluations:0') && builder.includes('dynamicPositionUploads:0') &&
  builder.includes('dynamicNormalUploads:0'),
  'The animated ocean must not stream per-vertex positions/normals from CPU to GPU.');
assert.ok(builder.includes('waterHeight(x,z,t=oceanTime,detailFade)') &&
  builder.includes("analyticGameplaySampler:'waterHeight'"),
  'The analytic water function must remain the gameplay/shoreline reference while rendering moves to GPU.');
assert.ok(gameSource.includes('targetFps:targetFrameRate') && gameSource.includes('framesOver90BudgetPct'), 'The runtime must report frame-budget diagnostics.');
assert.ok(builder.includes('const gpuTimerQueryAutoEnabled=profileDiagnosticsEnabled&&!!gpuTimerQueryExtensionName;') && builder.includes('const gpuTimerQueryExtensionName=profileDiagnosticsEnabled?') && builder.includes('const gpuDebugRendererInfo=profileDiagnosticsEnabled?'), 'GPU profiling and adapter queries must remain opt-in to explicit profile=1 or Phase 1 diagnostics, not through test mode or normal gameplay.');
assert.ok(builder.includes("const profileDiagnosticsEnabled=(()=>{const params=new URLSearchParams(window.location.search);return params.get('profile')==='1'||params.get('phase1-diagnostics')==='1';})();"), 'Only explicit profile=1 or Phase 1 incident captures may enable detailed profiling.');
assert.ok(!builder.includes('const profileDiagnosticsEnabled=!!(testModeEnabled'), 'The previous test-mode profiling coupling must stay removed.');
assert.ok(builder.includes('gpuTimerQueryStatus:!profileDiagnosticsEnabled?') && builder.includes('gpuContextLifecycle'), 'Runtime diagnostics must distinguish disabled profiling from unsupported timers and record WebGL context loss/restoration.');
assert.ok(builder.includes('perf_gpu_query_marker') && builder.includes("if(perfAuditScenario==='sin seleccionar')return null;") && builder.includes('perf_audit_record_marker') && builder.includes("if(perfAuditScenario==='sin seleccionar')return;"), 'The normal render loop must not initialize GPU timer queries or write audit samples until an explicit performance-audit scenario is selected.');
assert.ok(builder.includes('perf_render_loop_marker') && builder.includes("performanceAuditActive=perfAuditScenario!=='sin seleccionar'") && builder.includes('if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}'), 'The normal render loop must not even call audit helpers unless a diagnostic scenario is explicitly active.');
assert.ok(builder.includes('if(profileDiagnosticsEnabled||gpuTimerQueryAutoEnabled)'), 'The native profiling stack must remain available when diagnostics are explicitly requested.');
assert.ok(builder.includes('Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65)') && builder.includes('qualityLabDprOptions=[1.8,2.1,2.5,3.0,3.75]'), 'Preserve the existing flagship-tier DPR policy and expose manual DPR overrides only in the debug lab.');
assert.ok(atmosphere.includes("this.quality === 'mobile-high'"), 'Flagship touch devices must use the dedicated mobile-high atmosphere tier.');
assert.ok(atmosphere.includes('pipeline.fxaaEnabled = !mobileHigh;'), 'The mobile-high tier must not stack FXAA on top of native MSAA.');
assert.ok(atmosphere.includes("this.quality === 'high' && !this.isTouchDevice"), 'Volumetric rays and SSAO must remain desktop-only.');
assert.ok(atmosphere.includes("this.quality === 'low' || this.isTouchDevice"), 'Touch devices must keep one standard shadow map instead of a cascaded shadow pass.');
assert.ok(validator.includes('missing_graphics_quality'), 'The release validator must reject missing mobile rendering guardrails.');
assert.ok(qualityLab.includes('pointer-events:none'), 'The debug quality lab panel must not intercept pointer events on the underlying campaign selector.');
assert.ok(qualityLab.includes("panel.querySelectorAll('button,select,input,a').forEach(control=>{control.style.pointerEvents='auto';});"), 'Only actionable quality-lab controls may receive pointer events.');

assert.ok(validator.includes('this.highHeadroomQualityMobile = !!o.highHeadroomQualityMobile;'), 'The atmosphere hardware tier must be checked by release validation.');

console.log('OK graphics quality: Babylon native rendering cadence, GPU-aware reversible resolution, native 2x MSAA, preserved mobile-high atmosphere, water and shadow pipelines.');
