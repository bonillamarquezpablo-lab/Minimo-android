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
assert.ok(html.includes("setWaterState:({time,tide,freeze=false})=>") &&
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
  startupGate.includes("npcVisuals:window.__ELSN_PREENTRY_NPC_VISUALS__?{...window.__ELSN_PREENTRY_NPC_VISUALS__}:null")&&
  startupGate.includes("startupResourceSnapshot.fauna.complete!==true")&&
  startupGate.includes("startupResourceSnapshot.npcRoster.gameplayReady!==true")&&
  startupGate.includes("startupResourceSnapshot.npcVisuals.gameplayActorsReady!==true")&&
  startupGate.includes("audioRequiredForEntry:false"),
  'La barrera debe esperar la costa, la primera vista, los cuerpos jugables de los NPC y la fauna inicial; la mejora de los modelos NPC puede continuar después de entrar.');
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
// The campaign is released with playable NPC bodies and AI. Their higher-detail GLB upgrades
// are queued after entry, while the five gulls and three land animals are completed before entry.
assert.ok(html.includes("window.__ELSN_PREENTRY_NPC_VISUALS__=Object.assign({state:'queued-after-entry',gameplayActorsReady,modelsReady:false},npcSnapshot)")&&
  html.includes("window.__ELSN_OPTIONAL_NPC_MODELS__={state:'queued-after-entry'")&&
  html.includes("gameplayReady:true")&&
  html.includes("fauna:'loading-before-entry'")&&
  html.includes("await loadRiggedCoastalGulls();")&&
  html.includes("await loadWildlifeModels();")&&
  html.includes("if(realGulls!==5)")&&
  html.includes("requestedWildlife!==3")&&
  html.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'"),
  'The loading screen must provide playable NPC bodies, five mounted gulls and all three land animals; detailed NPC GLB upgrades remain queued after entry.');
// The final gate checks completed resources; it does not run a second blocking import pass.
const blockingStartupGateEnd=startupGate.indexOf("recordStartupTask('Barrera inicial de recursos'");
const blockingStartupGate=blockingStartupGateEnd>=0?startupGate.slice(0,blockingStartupGateEnd):'';
assert.ok(!blockingStartupGate.includes("await loadWildlifeModels()")&&!blockingStartupGate.includes("await loadRiggedCoastalGulls()")&&
  blockingStartupGate.includes("await buildSpatialSelectionOctree()")&&!blockingStartupGate.includes("await startupAudioPreload")&&
  !blockingStartupGate.includes("await startupMusicPreload")&&!blockingStartupGate.includes("forceCompilationAsync")&&html.includes("compileStartupViewMaterialVariants")&&html.includes("forceCompilationAsync(item.mesh")&&html.includes("waitForInitialViewReadiness")&&html.includes("startupCriticalMeshes")&&html.includes("scope:'active island and initial camera frustum material vertex-feature variants'")&&html.includes("completeBeforeMenu:true")&&html.includes("deferredMaterialVariants:deferredVariants.size")&&!html.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__"),
  'The final loading gate builds the spatial index and validates active-island/initial-view mesh variants; distant-island variants are prepared when streamed in.');
assert.ok(html.includes("window.__ELSN_OPTIONAL_NPC_MODELS__={state:'queued-after-entry'")&&
  html.includes("scheduleOptionalNpcModels();")&&
  html.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry')"),
  'Detailed NPC GLB upgrades must be scheduled after entry, and the post-entry fauna recovery path must not reload fauna already completed before entry.');
assert.ok(html.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks && window.__elSinNombreBackgroundModelTasks.fauna!=='ready-before-entry')")&&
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
const wildlifeImporterStart=html.indexOf("const instantiateKind=async kind=>{");
const wildlifeImporterEnd=html.indexOf("\n  };",wildlifeImporterStart);
const wildlifeImportLoop=html.indexOf("for(const kind of kinds)await instantiateKind(kind);",wildlifeImporterEnd);
const wildlifeImporter=wildlifeImporterStart>=0&&wildlifeImporterEnd>wildlifeImporterStart?html.slice(wildlifeImporterStart,wildlifeImporterEnd):'';
const wildlifeDownloadPosition=wildlifeImporter.indexOf("const blob=await downloadWildlifeBlob(kind);");
const wildlifeStorePosition=wildlifeImporter.indexOf("wildlifeBlobs.set(kind,blob);");
const wildlifeImportPosition=wildlifeImporter.indexOf("instantiateWildlifeAnimal(");
assert.ok(html.includes("const startupCriticalModelPrefetchEntries=[") &&
  html.includes("...Object.entries(WILDLIFE_MODEL_DEFS).map(([kind,definition])=>[") &&
  html.includes("startupCriticalModelPrefetchEntries.forEach(([url,label])=>{void prefetchStartupCriticalModel(url,label);});") &&
  wildlifeDownloadPosition>=0 && wildlifeStorePosition>wildlifeDownloadPosition &&
  wildlifeImportPosition>wildlifeStorePosition &&
  wildlifeImporter.includes("finally{") && wildlifeImporter.includes("wildlifeBlobs.delete(kind);") &&
  wildlifeImportLoop>wildlifeImporterEnd,
  'All wildlife files must be prefetched during loading; then each species is consumed and imported in sequence, with its compressed Blob released before the next species.');
assert.ok(html.includes("let player=null;") &&
  html.includes("player=makeViking('PabloTheNameless',false)") &&
  html.includes("function getActorWorldFocusPosition(){") &&
  html.includes("function getWaterFocusPosition(){") &&
  html.includes("const focus=getActorWorldFocusPosition();"),
  'Water and coast render callbacks must safely wait for player initialization instead of throwing a temporal-dead-zone ReferenceError.');
assert.ok(html.includes("targetFps:60,minimumPlayableFps:50") &&
  html.includes("requiredStableFrames:120") &&
  html.includes("requiredTargetStableFrames:120") &&
  html.includes("maxTotalWaitMs:12000") &&
  html.includes("hardTimeoutMs:30000") &&
  html.includes("const minimumPlayableFps=Number(entryWarmup.minimumPlayableFps)||50,stabilityFrameBudgetMs=1000/minimumPlayableFps,targetFrameBudgetMs=1000/(Number(entryWarmup.targetFps)||60);") &&
  html.includes("const stableFrame=rawFrameMs<=stabilityFrameBudgetMs+.10&&lastRenderCpuMs<=stabilityFrameBudgetMs+.10;") &&
  html.includes("const targetStableFrame=rawFrameMs<=targetFrameBudgetMs+.10&&lastRenderCpuMs<=targetFrameBudgetMs+.10;") &&
  html.includes("entryWarmup.lastObservedFps>=minimumPlayableFps") &&
  html.includes("finishGameplayEntryWarmup('stable-playable-fps')") &&
  html.includes("finishGameplayEntryWarmup('stable-playable-floor')") &&
  html.includes("finishGameplayEntryWarmup('bounded-timeout-below-target')") &&
  html.includes("finishGameplayEntryWarmup('render-stalled-timeout')") &&
  !html.includes("(entryWarmup.waitingItems===null||entryWarmup.waitingItems===0)"),
  'The entry gate should require 120 consecutive frames at the 60 FPS target or 50 FPS playable floor; after 12 seconds it may open only if real frames were rendered, and a renderer with no frames must fail after 30 seconds.');
console.log('STARTUP RESOURCE GATE OK: full initial-island grass/coast, safe pre-player startup, sequential fauna imports, stable 50 FPS gameplay entry with a 60 FPS target.');
