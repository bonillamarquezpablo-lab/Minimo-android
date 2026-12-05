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
assert.ok(startupSmoke.includes("const name = 'el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root';") &&
  startupSmoke.includes("for (const species of ['Deer.glb', 'Stag.glb', 'Wolf.glb'])"),
  'The startup acceptance smoke must inspect the same repaired wildlife cache used by the runtime.');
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
assert.ok(html.includes("startupResourceSnapshot.world.grassCoverageIslandCount!==13") &&
  html.includes("startupResourceSnapshot.world.grassStreamingReady!==true") &&
  html.includes("await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ)") &&
  html.includes("qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)") &&
  html.includes("GRASS_STREAM_RECENTER_DISTANCE=isTouchDevice?58:46;"),
  'La barrera debe comprobar cobertura de streaming para las 13 islas y un parche local de hierba listo antes de entrar.');
assert.ok(html.includes("const scheduleOptionalFauna=()=>{};")&&
  html.includes("await loadWildlifeModels();")&&
  html.includes("await loadRiggedCoastalGulls();"),
  'The packaged runtime must not launch fauna imports after worldReady; it must await both loaders during startup.');
assert.ok(html.includes("fauna:{required:true")&&
  html.includes("startupResourceSnapshot.fauna.complete")&&
  html.includes("fauna y gaviotas incompletas antes de entrar")&&
  html.includes("if(!isPerformanceMode)await loadRiggedCoastalGulls();"),
  'The startup resource gate must require the complete terrestrial fauna roster in both profiles and the five rigged gulls in Quality before exposing the campaign selector.');
assert.ok(html.includes("await buildSpatialSelectionOctree()")&&html.includes("await scene.whenReadyAsync()")&&
  html.includes("worldPreparationCoordinator.run(["),
  'The startup gate must complete spatial selection and full-scene material readiness before entry.');
assert.ok(html.includes("const animalCount=idx===0?3:0;"),
  'The runtime must spawn the same three terrestrial animal instances in both profiles.');
assert.ok(html.includes('waitForPlayableAudio') &&
  html.includes('MenuMusic.preload()') && html.includes('GameplayMusic.preload()'),
  'Both native HTMLAudio soundtracks must remain scheduled for asynchronous preload.');
assert.ok(html.includes('publishStartupAudioReadiness') &&
  html.includes('audioRequiredForEntry:true') &&
  html.includes('await startupAudioPreload') &&
  html.includes('await startupMusicPreload') &&
  html.includes("startupResourceFailures.push('efectos de sonido')") &&
  html.includes("startupResourceFailures.push('bandas sonoras')") &&
  html.includes('startupTimeline:getStartupTimelineSnapshot()'),
  'Both streamed soundtracks and required sound effects must be fully ready before entry.');
assert.ok(html.includes('decodedToAudioBuffer:false'),
  'Menu and gameplay music must remain streamed, not decoded into WebAudio AudioBuffers.');
assert.ok(html.indexOf('await loadWildlifeModels();') < html.indexOf('startupAssetsReady=true;') &&
  html.indexOf('await loadRiggedCoastalGulls();') < html.indexOf('startupAssetsReady=true;'),
  'All wildlife imports must finish before the world-ready flag is set.');
assert.ok(sw.includes('const WILDLIFE_MODEL_CACHE = "el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root";'));
assert.ok(sw.includes('WILDLIFE_MODEL_CACHE].includes(key)'),
  'Service Worker activation must preserve the persistent wildlife model cache.');
assert.ok(html.includes("id:'thirteen-island-coasts'") &&
  html.includes("coastalReadyForAllIslands") &&
  html.includes("coastalLoadConcurrency!==1") &&
  html.includes("concurrency:1") &&
  html.includes("for(let islandIndex=0;islandIndex<land.length;islandIndex++)") &&
  html.includes("await yieldSpatialWorkFrame();"),
  'The startup gate must prepare all 13 island coasts sequentially before entry and report its concurrency.');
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
assert.ok(html.includes("const instantiateKind=async kind=>{") &&
  html.includes("const blob=await downloadWildlifeBlob(kind);") &&
  html.includes("for(const kind of kinds)await instantiateKind(kind);") &&
  html.includes("wildlifeBlobs.delete(kind);") &&
  !html.includes("await Promise.all(kinds.map(async kind=>"),
  'Wildlife GLBs must download, import, and release one species at a time in both graphics profiles.');
console.log('STARTUP RESOURCE GATE OK: same-origin fauna, persistent cache, HTMLAudio streaming and bounded coastal readiness fallback.');
