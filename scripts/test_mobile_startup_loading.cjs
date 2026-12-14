'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const build=fs.readFileSync('scripts/build_site.py','utf8');
const smoke=fs.readFileSync('scripts/player-startup-smoke.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/game-startup-validation.yml','utf8');
const releaseWorkflow=fs.readFileSync('.github/workflows/deploy-pages.yml','utf8');
const index=fs.readFileSync('index.html','utf8');
const recorder=fs.readFileSync('scripts/game-session-recorder.js','utf8');
const inspector=fs.readFileSync('inspector/unified-workbench.js','utf8');

assert.ok(build.includes('fetchpriority="high"'),'Babylon engine and GLTF loader must be preloaded at high priority.');
assert.ok(build.includes("progress_replacement =") && build.includes("currentLoadProgress=targetLoadProgress;") &&
  build.includes("loadProgressLabel.textContent=Math.floor(currentLoadProgress)+'%'") &&
  build.includes("loadProgressTrack.setAttribute('aria-valuenow'"),
  'Every startup milestone must update the visible percentage and accessibility value synchronously, not only queue a future animation frame.');
for (const marker of ['elsnStartupProgressPanel','startupProgressSteps','elsnStartupProgressElapsed','elsnStartupProgressTrack','elsnStartupProgressFill','elsn-sp-segments']) {
  assert.ok(build.includes(marker), 'The loading screen must expose the single cinematic progress HUD: ' + marker);
}
assert.ok(build.includes("#loading .loadBottom{display:none!important}") && build.includes("elsn-sp-content") && build.includes("elsn-sp-track"),
  'The obsolete loading footer must be hidden so only the new cinematic HUD remains visible.');
assert.ok(!build.includes("En esta fase:") && !build.includes(".elsn-sp-grid") && !build.includes("elsn-sp-step"),
  'The loading screen must not reintroduce overlapping text or boxed phase cards.');
assert.ok(smoke.includes("loading-screen-layout.png") && smoke.includes("#elsnStartupProgressPanel .elsn-sp-content") && smoke.includes("loadingScreenLayoutCapture"),
  'The real-player startup smoke must preserve a rendered screenshot of the loading HUD for visual review.');
assert.ok(build.includes("await yieldStartupFrame();await yieldStartupFrame();") &&
  build.includes("const yieldStartupFrame=()=>new Promise(resolve=>{") &&
  build.includes("timer=setTimeout(()=>{if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);finish();},50)") &&
  build.includes("Yield once before synchronous world construction"),
  'The browser must paint the 40% world-building milestone and use bounded frame yields before synchronous scene generation starts.');

assert.ok(build.includes('BABYLON_VERSION = "9.35.0"'));
assert.ok(build.includes('BABYLON_VERSION = "9.35.0"') &&
  build.includes('legacy_fallback_count = html.count("7.54.3")') &&
  build.includes('html = html.replace("7.54.3", BABYLON_VERSION)') &&
  build.includes('fallback_version_count = html.count(BABYLON_VERSION)') &&
  build.includes('if fallback_version_count < 4:'),
  'Fallback mirrors must be normalized idempotently to the bundled Babylon version, including when source HTML is already current.');
assert.ok(build.includes('same-origin-native-script'),'Same-origin Babylon must use the browser native script loader.');
assert.ok(build.includes("script.async=false;script.fetchPriority='high';script.src=url;"),'Critical Babylon scripts must execute in insertion order and retain high fetch priority.');
assert.ok(build.includes('function loadEngine(url,timeoutMs=30000,check=null)'), 'Native engine script loading must use a bounded 30-second default timeout.');
const nativeLoaderMatch=build.match(/native_loader = r"""([\s\S]*?)\n"""/);
assert.ok(nativeLoaderMatch,'The generated engine loader must be present.');
const nativeLoader=nativeLoaderMatch[1];
assert.ok(nativeLoader.includes("const source=sameOrigin?'same-origin-native-script':'external-script'"),'The engine loader must identify native same-origin script execution.');
assert.ok(nativeLoader.includes('result=await loadEngine(resolved.href,timeoutMs,check)'),'The engine must be executed from its same-origin URL by the browser.');
assert.ok(nativeLoader.includes("setLoadingProgress(progressStart,label+' · carga nativa del navegador…')"),'The loading screen must identify the native browser loading stage.');
assert.ok(!nativeLoader.includes('fetch(') && !nativeLoader.includes('response.body') && !nativeLoader.includes('reader.read()'),'The engine loader must not buffer the script with Fetch streams.');
assert.ok(!nativeLoader.includes('new Blob') && !nativeLoader.includes('URL.createObjectURL') && !nativeLoader.includes('new TextDecoder'),'The engine loader must not duplicate the bundle through Blob or text copies.');
for (const marker of ['window.__ELSN_RUNTIME_SCRIPT_LOADS','cacheStatus','transferSize','encodedBodySize','decodedBodySize','durationMs']) {
  assert.ok(build.includes(marker), 'Missing native script-load telemetry: ' + marker);
}
assert.ok(index.includes('id="retryEngine"') && index.includes("retryButton.addEventListener('click',retryGameStartup)") &&
  index.includes("retryButton.addEventListener('pointerup',retryGameStartup)"),
  'The player must have a visible, touch-safe retry action after a blocking startup failure.');
assert.ok(recorder.includes('captureStartupScriptLoads') && recorder.includes('startupScriptLoads: captureStartupScriptLoads()') &&
  recorder.includes('startupScriptLoadSummary'), 'Startup transfer/cache diagnostics must be saved with the match report.');
assert.ok(inspector.includes('Arranque del motor 3D') && inspector.includes('startupScriptLoads'),
  'Inspector Center must show the recorded engine startup timings and cache source.');
assert.ok(build.includes("const horizontalMin=Math.max(.055,sourceBounds.height*.045)"),'Animal GLB validation must tolerate valid asymmetric body proportions.');
assert.ok(build.includes("horizontalMajor=Math.max(.18,sourceBounds.height*.14)"),'Animal GLB validation must still reject near-degenerate geometry.');
assert.ok(smoke.includes("document.body.classList.contains('boot-failed')"),'The startup smoke must fail fast with the actual boot error instead of timing out opaquely.');

assert.ok(smoke.includes('identityClickDiagnostics') && smoke.includes('__ELSN_IDENTITY_START_COUNT'), 'The smoke must capture whether the first-run identity button actually started the engine.');
assert.ok(smoke.includes('startupTimeoutDiagnostics') && smoke.includes('elsnStartupProgressStage') &&
  smoke.includes('readiness:safe') && smoke.includes('actorRoots'),
  'A blocked world startup must preserve its exact loading stage, scene readiness and partial fauna state.');
assert.ok(smoke.includes('const IDENTITY_START_WAIT_MS = 45000') && smoke.includes('timeout: IDENTITY_START_WAIT_MS'), 'The identity-start assertion must tolerate the measured mobile main-thread stall instead of failing after 3.5 seconds.');
assert.ok(build.includes('identityStartupTriggered=false') && build.includes("continueUnnamedButton.addEventListener('pointerup',startUnnamedIdentity,{once:true})"), 'The identity start controls must be idempotent and pointer-safe.');
assert.ok(build.includes('GLB_IDENTITY_COMPARE_CHUNK_BYTES=256*1024'),'Mobile model integrity checks must compare GLB files in bounded memory blocks.');
assert.ok(build.includes('let playerHumanLoadPromise=Promise.resolve(null);') && build.includes('playerHumanLoadPromise=loadHumanViking();'), 'Large protagonist GLB import must start only after the static world has been constructed.');
assert.ok(build.includes('ensureIslandTerrain(index)') && build.includes('await ensureIslandTerrain(initialTerrainIslandIndex)') && build.includes('scheduleIslandContentStreaming(index)') && build.includes('releaseDistantIslandTerrain(focus)') && build.includes('terrainReadyForInitialIsland') && build.includes('terrainFarLodsReady') && build.includes('fullTerrainPreparationStartedAt') && build.includes("terrainStreamingMode:'all-islands-preloaded-before-entry'") && build.includes('prepareActiveCoastalIslandSystemsBeforeEntry') && build.includes("mode:'all-islands-preloaded-before-entry'") && build.includes('syncActiveBeachIsland();') && build.includes('syncActiveTidalFoamIsland();'), 'Terrain and coast for all thirteen islands must be ready before player entry.');
assert.ok(build.includes('if(window.__ELSN_FULL_WORLD_PREPARED__!==true&&nextIndex>=0&&bestRatioSquared<=4)scheduleIslandContentStreaming(nextIndex);') && build.includes('if(window.__ELSN_FULL_WORLD_PREPARED__!==true)releaseDistantIslandTerrain(focus);') && !build.includes('if(bestIndex>=0&&bestRatioSquared<=4)scheduleIslandContentStreaming(bestIndex);'), 'Streaming and terrain disposal must be disabled after full-world preparation; active index selection must remain valid.');
 assert.ok(build.includes('const startupCriticalMeshes=[];\n   const compileStartupViewMaterialVariants=async()=>{')&&build.includes('for(let index=0;index<startupCriticalMeshes.length;index++)'), 'The shared startup mesh list must be declared in the outer readiness scope, not hidden inside the compiler.');
assert.ok(build.includes('compileStartupViewMaterialVariants')&&build.includes('forceCompilationAsync(item.mesh,{useInstances:item.useInstances})')&&build.includes('waitForInitialViewReadiness')&&build.includes('const variants=[],seen=new Map(),deferredVariants=new Set();')&&build.includes('completeBeforeMenu:true')&&build.includes('deferredMaterialVariants:deferredVariants.size')&&build.includes('pendingMaterialVariants:0')&&build.includes("scope:'all resident island, character, fauna, vegetation, water and world material vertex-feature variants'")&&build.includes('disabledMeshes')&&build.includes('startupCriticalMeshes.push(mesh)')&&!build.includes('startDeferredShaderWarmup')&&!build.includes('__ELSN_DEFERRED_WORLD_SHADER_WARMUP__'), 'Every resident world shader variant, including currently hidden meshes, must be compiled before the selector.');
assert.ok(build.includes('syncNordicWaterReflectionIsland();'), 'The active island reflection list must be prepared before the first rendered gameplay frame.');
assert.ok(build.includes('civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive'),'The mobile startup must not prefetch both NPC GLBs simultaneously on iOS/Adreno 650.');
assert.ok(build.includes('wildlifeBlobs.delete(kind)'),'Each wildlife GLB source must be released after all its actors are instantiated.');
assert.ok(build.includes('npcStartupPromise=startNpcHumanModels();'),'Protagonist and NPC GLB imports must be staged on memory-sensitive mobile devices.');
assert.ok(build.includes('async function prepareAmbientSmokePuffs()') && build.includes("await prepareAmbientSmokePuffs();"),'All existing ambient smoke pools must be prepared before releasing the loading screen.');
assert.ok(build.includes('function getAmbientSmokeMaterial(isFire)') && build.includes("M.smoke.clone('AmbientFireSmokeShared')") && build.includes("M.smoke.clone('AmbientChimneySmokeShared')") && build.includes('const material=getAmbientSmokeMaterial(source.fire===true);'),'Ambient smoke must reuse two appearance-matched materials instead of cloning one material per puff.');
assert.ok(build.includes('habitableAuditAccumulator=0') && build.includes('const initialHabitableAuditStartedAt=performance.now();'), 'The initial building integrity audit must run before the loading screen closes.');
assert.ok(build.includes("recordStartupTask('Auditoría inicial de asentamientos'"), 'The initial audit work must be included in startup timing and diagnostics.');
assert.ok(build.includes('if((index+1)%2===0&&index+1<smokeEmitters.length)await yieldStartupFrame();'),'Ambient smoke pool creation must yield between small batches with a bounded frame wait to avoid a long task.');
const npcWaitStart=build.indexOf('npc_serial_wait_replacement = """');
const npcWaitBodyStart=npcWaitStart>=0?build.indexOf('"""',npcWaitStart)+3:-1;
const npcWaitEnd=npcWaitBodyStart>=3?build.indexOf('"""',npcWaitBodyStart):-1;
const npcWaitSource=npcWaitBodyStart>=3&&npcWaitEnd>npcWaitBodyStart?build.slice(npcWaitBodyStart,npcWaitEnd):'';
const faunaWaitStart=build.indexOf('fauna_status_replacement = """');
const faunaWaitBodyStart=faunaWaitStart>=0?build.indexOf('"""',faunaWaitStart)+3:-1;
const faunaWaitEnd=faunaWaitBodyStart>=3?build.indexOf('"""',faunaWaitBodyStart):-1;
const faunaWaitSource=faunaWaitBodyStart>=3&&faunaWaitEnd>faunaWaitBodyStart?build.slice(faunaWaitBodyStart,faunaWaitEnd):'';
assert.ok(index.includes('function getInitialNpcVisualBudget()')&&
  index.includes('const initialNpcBudget=getInitialNpcVisualBudget();')&&
  npcWaitSource.includes('await Promise.all([playerHumanLoadPromise,npcStartupPromise]);')&&
  npcWaitSource.includes('npcVisuals.fallbackWarriors!==0')&&
  npcWaitSource.includes('npcVisuals.fallbackCivilians!==0')&&
  faunaWaitSource.includes("fauna:'loading-before-entry'")&&
  faunaWaitSource.includes('await loadRiggedCoastalGulls();')&&
  faunaWaitSource.includes('await loadWildlifeModels();')&&
  faunaWaitSource.includes("fauna='ready-before-entry'")&&
  build.includes('fauna:{required:!coastalReferenceMode,deferred:false')&&
  build.includes('startupResourceSnapshot.fauna.complete')&&
  build.includes('startupResourceSnapshot.npcVisuals.fallbackWarriors!==0')&&
  !build.includes('optional_npc_scheduler_code = r'),
  'The complete NPC roster and fauna must finish before entry; the final resource gate and strict 60 FPS check must reject incomplete scenes.'); 
assert.ok(index.includes('function scheduleNearbyNpcVisualUpgrades(delayMs=0)')&&
  index.includes('requestIdleCallback(dispatchRun,{timeout:8000})')&&
  index.includes('idleFallbackTimer=setTimeout(()=>dispatchRun({didTimeout:true,timeRemaining:()=>0}),9000)')&&
  index.includes('window.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot'),
  'Nearby procedural NPCs must be upgraded one at a time in bounded idle windows with a one-shot timeout fallback and expose visual-readiness telemetry.');
assert.ok(build.includes('idleFallbackTimer=setTimeout(dispatchRun,1500)')&&
  build.includes('spatialIndexBuilt=await buildSpatialSelectionOctree()')&&
  build.includes("state:'building-before-entry'")&&
  build.includes("['ready','failed','failed-before-entry','already-ready','unavailable'].includes(spatialState)")&&
  !build.includes('setTimeout(scheduleSpatialIndex,300)'),
  'Optional NPC imports retain their one-shot idle fallback, while the spatial index is fully prepared before gameplay rather than queued after entry.');

const beginSagaAt=index.indexOf('function beginSaga(){');
const beginSagaSource=beginSagaAt>=0?index.slice(beginSagaAt,beginSagaAt+900):'';
assert.ok(beginSagaSource.includes('gameStarted=true;')&&
  !beginSagaSource.includes('scheduleNearbyNpcVisualUpgrades(')&&
  !build.includes('scheduleOptionalNpcModels();')&&
  !build.includes('optional_npc_scheduler_code = r')&&
  build.includes("begin_saga_startup_replacement = \"GameplayMusic.start();startGameplayEntryWarmup();}\"")&&
  build.includes("npcVisuals.fallbackWarriors!==0")&&
  build.includes("fauna:'loading-before-entry'"),
  'The game handoff must not launch NPC or wildlife model loads; all of them must be ready before 60 FPS is tested.');
assert.ok(recorder.includes('modelLoading')&&recorder.includes('startupDiagnostics: report.startupDiagnostics || null')&&
  recorder.includes('npcVisuals:sample.modelLoading.npcVisuals||null'),
  'Emergency reports must keep model-load and real-versus-fallback actor evidence even when the page is closed early.');
assert.ok(build.includes('isMobilePeakMemorySensitive=!!(isIOSDevice'),'Memory-sensitive scheduling must be selected independently of the Quality/Performance profile.');
assert.ok(!build.includes('qualityDpr=isMobilePeakMemorySensitive'),'The memory policy must not lower the selected graphics profile or render scale.');

assert.ok(build.includes('loadEngineWithCache(url,30000,check,segmentStart,segmentEnd,label)'),
  'Local engine and GLTF script compilation must have a mobile-safe bounded timeout.');
assert.ok(build.includes('loadEngine(url,20000,check)'),
  'Embedded browser fallback must have a bounded but non-aggressive timeout.');
assert.ok(smoke.includes('PLAYER_TEST_MOBILE'));
assert.ok(smoke.includes('Xiaomi 12X emulation'));
assert.ok(smoke.includes("const DEVICE_SCALE_FACTOR = Number(process.env.PLAYER_TEST_DEVICE_SCALE_FACTOR || (MOBILE_PROFILE ? 2.75 : 1))") &&
  smoke.includes('deviceScaleFactor: Number.isFinite(DEVICE_SCALE_FACTOR) && DEVICE_SCALE_FACTOR > 0 ? DEVICE_SCALE_FACTOR : 1') &&
  smoke.includes('mobileCssViewport: MOBILE_PROFILE'),
  'Mobile startup must retain the Android CSS/touch viewport while allowing a CI-only backing-scale override.');
assert.ok(workflow.includes('Test Android-class mobile startup and first 20 seconds of gameplay'), 'The main startup workflow must run the Android-class mobile gameplay smoke.');
assert.ok(releaseWorkflow.includes("PLAYER_TEST_MOBILE: '1'")&&releaseWorkflow.includes("PLAYER_TEST_DEVICE_SCALE_FACTOR: '1'")&&
  smoke.includes('mobileCssViewport: MOBILE_PROFILE'),
  'The release smoke must preserve the Android CSS/touch viewport while capping only the CI SwiftShader backing surface at 1x; shipped graphics quality and adaptive resolution remain unchanged.');

const campaignUiStyle = index.includes('<style id="elsn-campaign-ui-polish">')
  ? index.slice(index.indexOf('<style id="elsn-campaign-ui-polish">'))
  : '';
assert.ok(campaignUiStyle.includes('env(safe-area-inset-top') &&
  campaignUiStyle.includes('env(safe-area-inset-bottom') &&
  campaignUiStyle.includes('max-height:min(92dvh,920px)'),
  'The campaign selector must fit notched phones and short viewports without clipping its controls.');
assert.ok(campaignUiStyle.includes('.campaignCard:focus-visible') &&
  campaignUiStyle.includes('outline:3px solid #f1d49a') &&
  campaignUiStyle.includes('touch-action:manipulation'),
  'Campaign actions must remain keyboard-visible and touch-responsive.');
assert.ok(campaignUiStyle.includes('@media(orientation:landscape) and (max-height:520px)') &&
  campaignUiStyle.includes('@media(prefers-reduced-motion:reduce)'),
  'The campaign selector must provide a compact landscape layout and respect reduced-motion preferences.');
assert.ok(campaignUiStyle.includes('.campaignNew{') &&
  campaignUiStyle.includes('.campaignLoad{'),
  'New campaign and saved campaign choices must have distinct, legible visual states.');

assert.ok(build.includes("@keyframes elsn-sp-atmosphere") &&
  build.includes("@keyframes elsn-sp-sweep") &&
  build.includes("elsnStartupProgressMetrics") &&
  build.includes("RENDIMIENTO REAL") &&
  build.includes("window.__ELSN_STARTUP_FPS_GATE__"),
  'The loading HUD must animate with low-cost compositor effects and expose measured FPS/P95 while the 60 FPS entry gate is still closed.');
assert.ok(build.includes("const targetFps=60;") &&
  build.includes("averageFps>=targetFps*.995") &&
  build.includes("const p95LimitMs=frameBudgetMs*1.10,p99LimitMs=frameBudgetMs*1.50,maximumLimitMs=frameBudgetMs*2;") &&
  build.includes("withinBudgetPct>=90"),
  'The 60 FPS gate must keep a near-60 average while tolerating minor VSync scheduling jitter rather than rejecting a stable 60 Hz device for sub-millisecond timing noise.');
assert.ok(index.includes('class="battleLongship"') &&
  index.includes('class="battleGulls"') &&
  index.includes('class="battleClouds"') &&
  index.includes('class="battleWaterline"') &&
  index.includes('@keyframes battle-ship-rock') &&
  index.includes('@keyframes battle-gull-cross') &&
  index.includes('@keyframes battle-water-glide') &&
  index.includes('battleLongshipPortrait') &&
  index.includes('battleMoonPortrait') &&
  index.includes('battleGullsPortrait') &&
  index.includes('battleMoonRune'),
  'The battlefield loading artwork must animate the longship, seabirds, clouds and sea without video or runtime particle systems.');
assert.ok(index.includes('@media(prefers-reduced-motion:reduce)') &&
  index.includes('battleLongship,#loading .loadBattlefield .battleSail') &&
  index.includes('animation:none!important'),
  'All battlefield motion must respect reduced-motion preferences.');
assert.ok(index.includes('class="battleAurora"') &&
  index.includes('@keyframes battle-aurora-drift') &&
  index.includes('stroke="#75a99a"') &&
  index.includes('#loading .loadBattlefield .battleAurora'),
  'The loading scene must have a subtle, lightweight animated northern aurora behind the longship, without video, filters or runtime particles.');
const globalMaterialWarmupMarker="if(typeof scene.compileMaterialsAsync==='function')sceneReadyTasks.push(scene.compileMaterialsAsync());";
assert.ok(index.includes(globalMaterialWarmupMarker) &&
  build.includes('const compileStartupViewMaterialVariants=async()=>') &&
  build.includes('Math.hypot(center.x-startupAnchor.x,center.z-startupAnchor.z)<=92') &&
  build.includes('return inFrustum||withinInitialPlayableRadius;') &&
  build.includes('startupPlayableRadiusMeters:92') &&
  build.includes('waitForInitialViewReadiness'),
  'The release builder must replace the global material barrier with validated shader preparation for the first camera view and a 92 m start zone; distant materials stay deferred without lowering scene quality.');

console.log('MOBILE STARTUP LOADING CONTRACT OK');
