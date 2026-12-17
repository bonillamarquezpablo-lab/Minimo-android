'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const indexPath = path.resolve('dist/index.html');
const manifestPath = path.resolve('dist/assets/asset-manifest.json');
const swPath = path.resolve('dist/sw.js');
assert.ok(fs.existsSync(indexPath), 'dist/index.html is missing');
assert.ok(fs.existsSync(manifestPath), 'dist/assets/asset-manifest.json is missing');
assert.ok(fs.existsSync(swPath), 'dist/sw.js is missing');

const indexDocument = fs.readFileSync(indexPath, 'utf8');
const sw = fs.readFileSync(swPath, 'utf8');
const startupSmoke = fs.readFileSync(path.resolve('scripts/player-startup-smoke.mjs'), 'utf8');
const faunaCapture = fs.readFileSync(path.resolve('scripts/fauna-visual-capture.mjs'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const assetPaths = new Set((manifest.assets || []).map(asset => asset.path));
const runtimeAsset = [...assetPaths].find(asset => /^assets\/runtime\/el-sin-nombre-runtime-0\.6\.\d+\.js$/.test(asset));
assert.ok(runtimeAsset, 'Asset manifest is missing the externalized main runtime.');
const runtimeSource = fs.readFileSync(path.resolve('dist', runtimeAsset), 'utf8');
assert.ok(indexDocument.includes('./' + runtimeAsset), 'index.html must reference the externalized runtime.');
const html = indexDocument + '\n' + runtimeSource;
assert.ok(html.includes("const yieldStartupFrame=()=>new Promise(resolve=>{") &&
  html.includes("timer=setTimeout(()=>{if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);finish();},50)") &&
  html.includes("requestAnimationFrame(finish)"),
  'Startup frame yields must prefer the next rendered frame but fall back after 50 ms, cancelling a delayed RAF callback.');
assert.ok(!html.includes("await new Promise(resolve=>requestAnimationFrame(") &&
  (html.match(/await yieldStartupFrame\(\)/g)||[]).length>=10,
  'Fauna, gull and scene startup must use bounded frame yields; no blocking RAF-only await may remain.');
const requiredWildlife = [
  'assets/models/Seagull.glb',
  'assets/models/wildlife/Deer.glb',
  'assets/models/wildlife/Stag.glb',
  'assets/models/wildlife/Wolf.glb'
];

const modelPrefetchStart=html.indexOf("const startupCriticalModelPrefetchEntries=[");
const npcLoaderStart=html.indexOf("async function loadEnemyHumanCharacters(");
assert.ok(modelPrefetchStart>=0&&npcLoaderStart>modelPrefetchStart&&
  html.includes("function prefetchStartupCriticalModel(url,label)")&&
  html.includes("function takePrefetchedStartupModel(url,label)")&&
  html.includes("ENEMY_HUMAN_GLB_URL,'caballero acorazado'")&&
  html.includes("CIVILIAN_HUMAN_GLB_URL,'aldeano riggeado'")&&html.includes('isUltraLowEndMobile||isGalaxyA12LowEndMobile||isGalaxyA12NachoPerformance')&&
  html.includes("Seagull.glb")&&html.includes("assets/models/wildlife/")&&
  html.includes("takePrefetchedStartupModel(resolvedUrl.href,label)")&&
  html.includes("takePrefetchedStartupModel(gullUrl,'Gaviotas')")&&
  html.includes("takePrefetchedStartupModel(localPrefetchUrl,'Fauna '+kind)")&&
  html.includes("window.__ELSN_STARTUP_MODEL_PREFETCH__"),
  'Los GLB obligatorios de protagonista secundario, gaviotas y fauna deben comenzar a descargarse en segundo plano antes de la fase de montaje NPC y reutilizar sus blobs sin repetir la descarga.');
assert.ok(html.split("Promise.race([readCivilianHumanCache(),").length>=3&&
  !html.includes("civilianBlob=await readCivilianHumanCache()"),
  'La lectura de caché de aldeanos debe estar limitada también en la ruta móvil secuencial; nunca puede bloquear indefinidamente la carga obligatoria.');
assert.ok(html.includes("setTimeout(()=>controller.abort(),120000)")&&
  html.includes("if(prefetchedBlob){setAssetLoadingProgress('enemy',100")&&
  html.includes("if(!blob){")&&html.includes("if(prefetchedWildlifeBlob){"),
  'La precarga debe tener un timeout finito y conservar la descarga normal de recuperación cuando un blob temprano no esté disponible.');

for (const asset of requiredWildlife) {
  assert.ok(assetPaths.has(asset), 'Asset manifest is missing ' + asset);
  const minimumBytes = asset.endsWith('/Seagull.glb') ? 50000 : 100000;
  assert.ok(fs.statSync(path.resolve('dist', asset)).size > minimumBytes, 'Bundled animal GLB is missing or too small: ' + asset);
}
assert.ok(html.includes("const WILDLIFE_ASSET_ROOT=new URL('./assets/models/wildlife/',document.baseURI).href;"),
  'Wildlife must be loaded from the same-origin package.');
assert.ok(!html.includes('https://raw.githubusercontent.com/nishit47/Blender-Pre-vis-Pipeline'),
  'The player must not fetch animal GLBs from GitHub Raw during startup.');
assert.ok(html.includes('const WILDLIFE_MODEL_CACHE=\'el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root\';'),
  'The wildlife GLBs need a persistent Cache API bucket.');
assert.ok(startupSmoke.includes("manifest.wildlifeCache={status:'preloaded-before-entry'};") &&
  startupSmoke.includes("preEntryCompletion") &&
  startupSmoke.includes("postEntryOptionalWork") &&
  startupSmoke.includes("tasks?.fauna,'ready-before-entry'") &&
  faunaCapture.includes("caches.open('el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root')") &&
  faunaCapture.includes("for(const species of ['Deer.glb','Stag.glb','Wolf.glb'])"),
  'Startup smoke must prove wildlife cache preloaded before entry, no post-entry GLB work, and all three species remain in the visual gate.');
assert.ok(html.includes("wildlifeCacheOperation") &&
  html.includes("Math.max(500,timeoutMs)") &&
  html.includes("Promise.race([pending,timeout])") &&
  html.includes("cache-open") &&
  html.includes("cache-match") &&
  html.includes("cache-write") &&
  html.includes("window.__ELSN_WILDLIFE_STARTUP_TRACE__"),
  'Persistent wildlife cache reads and writes must be bounded and expose their live stage, so a stalled Cache API cannot hold startup indefinitely.');
const wildlifeInstantiationStart=html.indexOf("async function instantiateWildlifeAnimal(");
const wildlifeInstantiationEnd=html.indexOf("function loadWildlifeModels(",wildlifeInstantiationStart);
assert.ok(wildlifeInstantiationStart>=0&&wildlifeInstantiationEnd>wildlifeInstantiationStart,
  'The wildlife importer must remain a separately inspectable startup stage.');
const wildlifeInstantiation=html.slice(wildlifeInstantiationStart,wildlifeInstantiationEnd);
assert.ok(!wildlifeInstantiation.slice(0,wildlifeInstantiation.indexOf("timedGlbStage(")).includes("await yieldStartupFrame(") &&
  wildlifeInstantiation.includes("babylon-import-start") &&
  wildlifeInstantiation.includes("timedGlbStage('Fauna '+kind,'importación Babylon'"),
  'Animal GLB import must not wait on a render-frame yield before starting the bounded Babylon import; its live stage must be observable.');
assert.ok(html.includes("glb-container-inspection") &&
  html.includes("babylon-import-ready") &&
  html.includes("texture-readiness") &&
  html.includes("rig-validation") &&
  html.includes("network-fetch-start") &&
  html.includes("glb-stream-read") &&
  html.includes("cache-persist"),
  'Wildlife startup evidence must identify the exact model stage that is waiting.');
assert.ok(html.includes('window.__ELSN_STARTUP_RESOURCE_GATE__') && html.includes('startupResourceFailures.length'),
  'The player must publish a final readiness gate based on actual resources.');
assert.ok(html.includes("startupResourceSnapshot.world.islands!==13"));

assert.ok(html.includes("coast:window.__ELSN_INITIAL_COAST_WARMUP__||null"),
  'The startup report must include measured initial beach, seabed, foam and reflection readiness.');

assert.ok(html.includes('const startupFpsGateMaxAttempts=4') &&
  html.includes('while(startupFpsGate.entryAllowed!==true&&startupFpsGateAttempts<startupFpsGateMaxAttempts)') &&
  !html.includes('while(startupFpsGate.entryAllowed!==true){') &&
  html.includes("status:'bounded-entry-below-50fps'") &&
  html.includes('performanceWithinTarget') && html.includes('performanceWithinPlayableFloor') &&
  html.includes('targetReached:false') &&
  html.includes('startupFpsGate.totalElapsedMs=') &&
  html.includes('startupFpsGateProbeHistory.push({...startupFpsGate})') &&
  html.includes('startupFpsGate.probeHistory=startupFpsGateProbeHistory'),
  'The pre-entry FPS measurement must stop after four real probes, record a below-target result honestly, and allow the prepared world to open instead of retrying forever.');
assert.ok(html.includes("!['ready','degraded','degraded-timeout'].includes(startupResourceSnapshot.coast.status)"),
  'The final gate must accept a diagnosed degraded coast after its fixed deadline.');
assert.ok(html.includes("budgetMs:coastBudgetMs")&&html.includes("degraded-timeout")&&
  html.includes("syncActiveBeachIsland")&&html.includes("syncActiveTidalFoamIsland")&&
  html.includes("syncNordicWaterReflectionIsland")&&html.includes("forceCompilationAsync(mesh)")&&
  html.includes("KHR_parallel_shader_compile")&&html.includes("long-animation-frame")&&
  html.includes("frameDiagnostics:window.__ELSN_FRAME_DIAGNOSTICS__"),
  'Coast diagnostics must measure the three stages, enforce 8 seconds, warm reflection shaders asynchronously and export Long Animation Frame evidence.');
assert.ok(html.includes("window.__ELSN_INITIAL_COAST_WARMUP__=coastReport")&&
  html.includes("runCoastStage('syncActiveBeachIsland',()=>syncActiveBeachIsland())")&&
  html.includes("runCoastStage('syncActiveTidalFoamIsland',()=>syncActiveTidalFoamIsland())")&&
  html.includes("runCoastStage('syncNordicWaterReflectionIsland',()=>syncNordicWaterReflectionIsland())"),
  'All three initial coastal preparation routines must run and be measured before world entry, with the coast-specific fallback handled separately.');

assert.ok(html.includes("coastCompileGeneration=0")&&
  html.includes("attempts:0,maxAttempts:2,timeoutMs:4000")&&
  html.includes("Promise.race([compileWork,timeoutWork])")&&
  html.includes("coastCompilePromise=null")&&
  html.includes("compileState.status='deferred'")&&
  html.includes("setCoastReflectionEnabled(true)"),
  'A stalled shader warm-up must time out, permit one fresh recovery attempt, and restore the mirror instead of retaining a pending promise forever.');
assert.ok(html.includes("coastCompilePromise===attemptPromise")&&
  html.includes("attempt!==coastCompileGeneration")&&
  html.includes("coastReport.shaderCompile.status!=='deferred'"),
  'Late shader attempts must not overwrite a newer recovery and a deferred mirror must not be disabled again by the startup gate.');

assert.ok(html.includes("glbTimings:glbTimingRecords.slice(-40)") &&
  html.includes("recordGlbTiming('Caballero ") &&
  html.includes("recordGlbTiming('Aldeano ") &&
  html.includes("instanciación y montaje"),
  'Startup diagnostics must expose bounded per-model humanoid import/rig timings without running the Inspector.');
assert.ok(html.includes("setWaterState:({time,tide})=>") &&
  html.includes("tidalFoamAccumulator=Math.max(tidalFoamAccumulator,TIDAL_FOAM_UPDATE_STEP)") &&
  html.includes("animateWater(0)"),
  'The island inspector must set the GPU water clock through the current shoreline update path.');
for (const legacyWaterSymbol of [
  'waterAccumulator','waterNormalAccumulator','waterFarAccumulator',
  'waterVertexStep','waterNormalStep','waterFarStep'
]) {
  assert.ok(!html.includes(legacyWaterSymbol),
    'The generated GPU runtime must not retain stale CPU water cadence variable: ' + legacyWaterSymbol);
}
assert.ok(html.includes("startupResourceSnapshot.world.grassClumps<=0"));
assert.ok(html.includes("startupResourceSnapshot.world.grassInitialIslandComplete!==true") &&
  html.includes("startupResourceSnapshot.world.grassCoverageMode!=='full-usable-island'") &&
  html.includes("const radius=safeLandRadius;") &&
  html.includes("const areaFraction=1;") &&
  html.includes("await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ)") &&
  html.includes("qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)"),
  'La isla inicial debe tener cobertura completa de hierba y las demás deben conservar el streaming progresivo por proximidad.');
// Terrain streaming is injected before makeViking(); its island selector must use the shared spawn coordinates, not player.root.
const initialSpawnDeclaration=html.indexOf("const NEW_CAMPAIGN_SPAWN={x:-47,z:8};");
const initialTerrainSelection=html.indexOf("const initialTerrainIslandIndex=landIslandIndex(NEW_CAMPAIGN_SPAWN.x,NEW_CAMPAIGN_SPAWN.z);");
const playerCreation=html.indexOf("player=makeViking('PabloTheNameless',false)");
assert.ok(initialSpawnDeclaration>=0&&initialTerrainSelection>initialSpawnDeclaration&&playerCreation>initialSpawnDeclaration&&
  !html.includes("const initialTerrainIslandIndex=landIslandIndex(player.root.position.x,player.root.position.z);"),
  'Initial terrain must use the canonical spawn coordinates before the player object is created.');
const startupGateStart=html.indexOf("const worldPreparationCoordinator=window.ELSNWorldStartupCoordinator;");
const startupGateEnd=html.indexOf("setLoadingProgress(98,'Comprobando que todo está listo…');",startupGateStart);
const startupGate=startupGateStart>=0&&startupGateEnd>startupGateStart?html.slice(startupGateStart,startupGateEnd):'';
assert.ok(startupGate.includes("id:'initial-coast'")&&startupGate.includes("id:'active-island-coast'")&&startupGate.includes("id:'initial-view'")&&
  startupGate.includes("coastalLoadMode:'active-island-plus-nearby-streaming'")&&
  startupGate.includes("fauna:{required:!coastalReferenceMode")&&
  startupGate.includes("npcVisuals:window.__ELSN_PREENTRY_NPC_VISUALS__||null")&&
  startupGate.includes("startupResourceSnapshot.fauna.complete!==true")&&
  startupGate.includes("startupResourceSnapshot.npcVisuals.nearbyFallbackCount!==0")&&
  startupGate.includes("audioRequiredForEntry:false"),
  'La barrera debe esperar la costa, la primera vista, los NPC y la fauna de la isla inicial sin precargar las otras doce islas.');
assert.ok(startupGate.includes("criticalReadiness=window.__ELSN_STARTUP_SCENE_READINESS__") &&
  startupGate.includes("criticalReadiness.checkedStartupMeshes") &&
  startupGate.includes("criticalReadiness.notReadyMeshCount") &&
  startupGate.includes("criticalReadiness.stableReadySamples") &&
  startupGate.includes("return {ready:true,initialViewReady:true,meshCount,waitingItems,criticalReadiness}") &&
  startupGate.includes("criticalMeshesReady:!!(viewResult.criticalReadiness") &&
  startupGate.includes("checkedMeshes:Number(viewResult.criticalReadiness"),
  'The gate and resource snapshot must agree on the measured critical mesh count and three stable ready samples.');
assert.ok(startupGate.includes("const missing=['seabed','beach','foam']")&&
  startupGate.includes("essentialCoastReady:true"),
  'The playable first island must retain its seabed, beach and foam even when reflection shader warm-up is deferred.');
assert.ok(html.includes("status:'queued-after-entry'")&&
  html.includes("heavyTasksFinished")&&html.includes("window.requestIdleCallback(run,{timeout:12000})")&&
  html.includes("await yieldMemorySlice()")&&!html.includes("const startupMemoryTextures=new Set()"),
  'The full-scene texture/geometry memory estimate must run in idle slices after mandatory entry resources and spatial work, not during startup.');
// The campaign screen is released only after the visible NPCs, gulls and three land animals
// have finished loading behind the loading screen.
assert.ok(html.includes("preloadNearbyNpcVisualUpgradesBeforeEntry(timeoutMs=120000)")&&
  html.includes("window.__ELSN_PREENTRY_NPC_VISUALS__")&&
  html.includes("nearbyFallbackCount===0")&&
  html.includes("fauna:'loading-before-entry'")&&
  html.includes("await loadRiggedCoastalGulls();")&&
  html.includes("await loadWildlifeModels();")&&
  html.includes("if(realGulls!==5)")&&
  html.includes("requestedWildlife!==3")&&
  html.includes("task.npc='ready-before-entry';task.fauna='ready-before-entry'"),
  'The loading screen must wait until nearby NPCs have real models, all five gulls are mounted and all three land animals are ready.');
// The final gate checks completed resources; it does not run a second blocking import pass.
const blockingStartupGateEnd=startupGate.indexOf("recordStartupTask('Barrera inicial de recursos'");
const blockingStartupGate=blockingStartupGateEnd>=0?startupGate.slice(0,blockingStartupGateEnd):'';
assert.ok(!blockingStartupGate.includes("await loadWildlifeModels()")&&!blockingStartupGate.includes("await loadRiggedCoastalGulls()")&&
  blockingStartupGate.includes("await buildSpatialSelectionOctree()")&&!blockingStartupGate.includes("await startupAudioPreload")&&
  !blockingStartupGate.includes("await startupMusicPreload")&&!blockingStartupGate.includes("forceCompilationAsync")&&html.includes("compileStartupViewMaterialVariants")&&html.includes("forceCompilationAsync(item.mesh")&&html.includes("waitForInitialViewReadiness")&&html.includes("startupCriticalMeshes")&&html.includes("scope:'active island and initial camera frustum material vertex-feature variants'")&&html.includes("completeBeforeMenu:true")&&html.includes("deferredMaterialVariants:deferredVariants.size")&&!html.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__"),
  'The final loading gate builds the spatial index and validates active-island/initial-view mesh variants; distant-island variants are prepared when streamed in.');
const shaderWarmupStart=html.indexOf("const startupCriticalMeshes=[];");
const shaderWarmupEnd=html.indexOf("const startupShaderWarmupStartedAt",shaderWarmupStart);
const shaderWarmupSource=shaderWarmupStart>=0&&shaderWarmupEnd>shaderWarmupStart?html.slice(shaderWarmupStart,shaderWarmupEnd):'';
const shaderMeshLoopStart=shaderWarmupSource.indexOf("for(let index=0;index<meshes.length;index++){");
const shaderMeshLoopEnd=shaderWarmupSource.indexOf("if(!startupCriticalMeshes.length)",shaderMeshLoopStart);
const shaderMeshLoop=shaderMeshLoopStart>=0&&shaderMeshLoopEnd>shaderMeshLoopStart?shaderWarmupSource.slice(shaderMeshLoopStart,shaderMeshLoopEnd):'';
const initialViewFilter=shaderMeshLoop.indexOf("if(!belongsToInitialView(mesh)){");
const materialSignature=shaderMeshLoop.indexOf("const signature=meshVariantSignature(mesh);");
assert.ok(shaderWarmupSource.includes("const knownMeshIslandIndex=mesh=>")&&
  shaderWarmupSource.includes("mesh?.metadata?.islandIndex")&&
  shaderWarmupSource.includes("NordicGroundCover|IslandHeightfield")&&
  shaderWarmupSource.includes("islandIndexHint===activeIslandIndex")&&
  shaderWarmupSource.includes("islandIndexHint!==null&&/^NordicGroundCover_/")&&
  shaderMeshLoop.includes("progress.processedSceneMeshes=index+1")&&
  shaderMeshLoop.includes("progress.currentMesh=String(mesh?.name||mesh?.id||'mesh').slice(0,100)")&&
  shaderMeshLoop.includes("await new Promise(resolve=>setTimeout(resolve,0))")&&
  initialViewFilter>=0&&materialSignature>initialViewFilter,
  'Shader warm-up must skip remote grass batches cheaply, expose collection progress, yield without waiting for a rendered frame, and calculate expensive vertex signatures only after filtering to the initial view.');
assert.ok(html.includes("window.__ELSN_OPTIONAL_NPC_MODELS__={state:'ready-before-entry'")&&
  html.includes("preloadNearbyNpcVisualUpgradesBeforeEntry")&&
  html.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry')"),
  'NPC models must be marked ready before entry; the old post-entry wildlife route may only act as a recovery when preloading did not complete.');
assert.ok(html.includes("if(window.__elSinNombreBackgroundModelTasks && window.__elSinNombreBackgroundModelTasks.fauna!=='ready-before-entry')")&&
  html.includes("faunaBackgroundLoad:window.__elSinNombreBackgroundModelTasks&&window.__elSinNombreBackgroundModelTasks.fauna||'not-started'"),
  'A successful pre-entry fauna load must never be reset to queued-after-entry, and diagnostics must report the actual state.');
assert.ok(html.includes("await loadWildlifeModels();")&&html.includes("await loadRiggedCoastalGulls();"),
  'The wildlife and gull importers must remain available to the mandatory pre-entry loader.');
assert.ok(html.includes("const animalCount=idx===0?3:0;"),
  'The runtime must spawn the same three terrestrial animal instances in both graphics profiles.');
assert.ok(html.includes('waitForPlayableAudio') &&
  html.includes('MenuMusic.preload()') && html.includes('GameplayMusic.preload()'),
  'Both native HTMLAudio soundtracks must remain scheduled for asynchronous preload.');
assert.ok(html.includes('publishStartupAudioReadiness') &&
  html.includes('audioRequiredForEntry:false') &&
  html.includes('startupAudioPreload.then(async result=>') &&
  html.includes('startupMusicPreload.then(outcome=>') &&
  !startupGate.includes("startupResourceFailures.push('efectos de sonido')") &&
  !startupGate.includes("startupResourceFailures.push('bandas sonoras')") &&
  html.includes('startupTimeline:getStartupTimelineSnapshot()'),
  'Audio readiness must be observable and streamed in the background without blocking the initial playable view.');
assert.ok(html.includes('decodedToAudioBuffer:false'),
  'Menu and gameplay music must remain streamed, not decoded into WebAudio AudioBuffers.');
assert.ok(sw.includes('const WILDLIFE_MODEL_CACHE = "el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root";'));
assert.ok(sw.includes('WILDLIFE_MODEL_CACHE].includes(key)'),
  'Service Worker activation must preserve the persistent wildlife model cache.');
assert.ok(startupGate.includes("id:'initial-coast'") &&
  startupGate.includes("id:'active-island-coast'") &&
  startupGate.includes("coastalLoadMode:'active-island-plus-nearby-streaming'") &&
  startupGate.includes("startupResourceSnapshot.world.islands!==13") &&
  startupGate.includes("startupResourceSnapshot.world.coastalReadyForActiveIsland!==true") &&
  startupGate.includes("startupResourceSnapshot.world.grassInitialIslandComplete!==true") &&
  startupGate.includes("startupResourceSnapshot.world.grassCoverageMode!=='full-usable-island'"),
  'Only the initial island must be fully resident before entry; all thirteen islands remain defined and distant islands stream on approach.');
assert.ok(html.includes("function setCoastalIslandSystemsVisible(index,visible)") &&
  html.includes("coastalSeabedMeshes[index]") &&
  html.includes("livingBeachLayers[index]") &&
  html.includes("foam.waveBodyMesh") &&
  html.includes("foam.washMesh") &&
  !html.includes("while(tidalFoamMeshes.length)"),
  'Coastal meshes must remain cached across island transitions instead of being disposed and rebuilt.');
assert.ok(html.includes("if(foam.index!==activeTidalFoamIslandIndex)continue;") &&
  html.includes("const activeFoam=tidalFoamMeshes.find(foam=>foam.index===activeTidalFoamIslandIndex)"),
  'Only the active island foam may be updated each water tick.');
assert.ok(html.includes("const wildlifeDownloads=await Promise.all(kinds.map(async kind=>") &&
  html.includes("const blob=await downloadWildlifeBlob(kind);") &&
  html.includes("for(const kind of kinds)await instantiateKind(kind);") &&
  html.includes("wildlifeBlobs.delete(kind);") &&
  html.includes("kindTrace.state='importing';"),
  'Wildlife GLB downloads may overlap, but rig imports and scene attachment must remain sequential and release each compressed blob.');
assert.ok(html.includes("let player=null;") &&
  html.includes("player=makeViking('PabloTheNameless',false)") &&
  html.includes("function getActorWorldFocusPosition(){") &&
  html.includes("function getWaterFocusPosition(){") &&
  html.includes("const focus=getActorWorldFocusPosition();"),
  'Water and coast render callbacks must safely wait for player initialization instead of throwing a temporal-dead-zone ReferenceError.');
assert.ok(html.includes("targetFps:60,minimumPlayableFps:50") &&
  html.includes("requiredStableFrames:120,targetStableFrames:0,requiredTargetStableFrames:120") &&
  html.includes("maxTotalWaitMs:12000") &&
  html.includes("hardTimeoutMs:30000") &&
  html.includes("const minimumPlayableFps=Number(entryWarmup.minimumPlayableFps)||50,stabilityFrameBudgetMs=1000/minimumPlayableFps,targetFrameBudgetMs=1000/(Number(entryWarmup.targetFps)||60);") &&
  html.includes("const stableFrame=rawFrameMs<=stabilityFrameBudgetMs+.10&&lastRenderCpuMs<=stabilityFrameBudgetMs+.10;") &&
  html.includes("entryWarmup.targetStableFrames>=entryWarmup.requiredTargetStableFrames") &&
  html.includes("entryWarmup.stableFrames>=entryWarmup.requiredStableFrames&&entryWarmup.lastObservedFps>=minimumPlayableFps") &&
  html.includes("finishGameplayEntryWarmup('stable-playable-fps')") &&
  html.includes("finishGameplayEntryWarmup('stable-playable-floor')") &&
  html.includes("finishGameplayEntryWarmup('bounded-timeout-below-target')") &&
  html.includes("finishGameplayEntryWarmup('render-stalled-timeout')") &&
  html.includes("state.boundedFallback=reason==='bounded-timeout-below-target'") &&
  html.includes("state.targetReached=reason==='stable-playable-fps'&&state.targetStableFrames>=state.requiredTargetStableFrames") &&
  html.includes("state.state=hasRenderedFrame?'waiting-for-stable-frame-pacing':'waiting-for-first-render'") &&
  html.includes('setTimeout(reportEntryWarmupWait,Math.min(state.maxDurationMs,remainingMs));') &&
  !html.includes("(entryWarmup.waitingItems===null||entryWarmup.waitingItems===0)"),
  'The gameplay barrier separately requires 120 strict target frames, marks the 50 FPS floor as degraded, and has bounded 12-second quality and 30-second render-stall exits.');
console.log('STARTUP RESOURCE GATE OK: required world resources, independent 60 FPS target and 50 FPS floor, measured diagnostics, and bounded gameplay recovery.');
