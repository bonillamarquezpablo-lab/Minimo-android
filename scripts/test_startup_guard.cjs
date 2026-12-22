'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
const sw=fs.readFileSync('sw.js','utf8');
const qualityLab=fs.readFileSync('scripts/quality-render-lab.js','utf8');
const startupSmoke=fs.readFileSync('scripts/player-startup-smoke.mjs','utf8');
assert.ok(builder.includes("const yieldStartupFrame=()=>new Promise(resolve=>{") &&
  builder.includes("timer=setTimeout(()=>{if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);finish();},50);try{if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(finish);}catch(_){finish();}"),
  'Cada cesión del hilo durante el arranque debe resolver por RAF o por watchdog de 50 ms, incluso si programar RAF lanza una excepción.');

assert.ok(qualityLab.includes('const FRAME_WATCHDOG_MS=BENCHMARK_MS+2000') &&
  qualityLab.includes("finish('raf-timeout')") &&
  qualityLab.includes("finish('raf-unavailable')") &&
  qualityLab.includes("finish('raf-error')") &&
  qualityLab.includes("typeof cancelAnimationFrame==='function'") &&
  qualityLab.includes("frameWaitStatus==='completed'") &&
  qualityLab.includes("frameWaitStatus,frames:"),
  'El benchmark de render debe tener watchdog, cancelar el RAF pendiente y marcar como incompleta cualquier medición que no complete sus 15 segundos.');

assert.match(startupSmoke,/const STARTUP_RESTART_TIMEOUT_MS = 900000;/,
  'The startup smoke must allow the full scene/shader readiness window rather than timing out before the runtime gate.');
assert.match(startupSmoke,/worldStartupCoordinator:safe\(\(\)=>window\.ELSNWorldStartupCoordinator\?\.snapshot\?\.\(\),null\)/,
  'A startup timeout must include the coordinator step and its last diagnostic state.');

assert.ok(startupSmoke.includes('const scheduleNextFrame = label =>') &&
  startupSmoke.includes('const observeFrame = now =>') &&
  startupSmoke.includes('rafId = requestAnimationFrame(observeFrame)') &&
  startupSmoke.includes('const sampleTimer = setInterval(captureRuntime, 1000)') &&
  startupSmoke.includes('await new Promise(resolve => setTimeout(resolve, 20000))') &&
  startupSmoke.includes('window.getGamePerformanceSnapshot();') &&
  !startupSmoke.includes('waitForFrameWithTimeout') &&
  startupSmoke.includes('stopFrameObserver = true'),
  'El benchmark de arranque debe observar una cadena RAF continua durante 20 s, usar snapshots ligeros y detenerla solo al finalizar la ventana.');


const start=html.indexOf("setLoadingProgress(82,");
const ready=html.indexOf('startupAssetsReady=true;',start);
assert.ok(start>=0&&ready>start,'La barrera de carga debe preceder a startupAssetsReady.');
const barrier=html.slice(start,ready);

// Both the versioned HTML entry and the unversioned runtime request must survive an offline restart.
assert.ok(sw.includes('"./scripts/npc-village-brain-core.js?v=__ELSN_GAME_VERSION__"') &&
  sw.includes('"./scripts/npc-village-brain-core.js"'),
  'The NPC brain module must be cached under both observed request URLs for offline boot.');
assert.ok(sw.includes('"./scripts/npc-dialogue-core.js"') &&
  sw.includes('"./scripts/npc-dialogue-runtime.js"') &&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue-core.js")') &&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue-runtime.js")'),
  'NPC dialogue modules must be served from SHELL_CACHE after an offline restart.');
assert.ok(sw.includes('"./assets/asset-manifest.json"') &&
  sw.includes('"./assets/audio/menu/winter_s_final_toll.mp3"') &&
  sw.includes('"./assets/audio/gameplay/the_weight_of_empire.mp3"'),
  'The asset manifest and both soundtrack tracks must be precached for offline play.');
assert.ok(sw.includes('"./assets/textures/sand-color.jpg"') &&
  sw.includes('"./assets/textures/sand-normal-gl.jpg"') &&
  sw.includes('"./assets/textures/sand-roughness.jpg"') &&
  sw.includes('"./assets/environmentSpecular.env"'),
  'The terrain color, normal, roughness and environment textures must be precached for offline visual fidelity.');


const requiredShellTextureBlock=sw.slice(sw.indexOf('const REQUIRED_SHELL_FILES'),sw.indexOf('const OPTIONAL_SHELL_FILES'));
for(const file of ['sand-color.jpg','sand-normal-gl.jpg','sand-roughness.jpg']){
  assert.ok(requiredShellTextureBlock.includes('./assets/textures/'+file),
    'Every Arena V2 PBR map must be mandatory in the offline shell cache: '+file);
}

// The generated game runtime is installed in SHELL_CACHE; its fetch route must win before generic /assets/ requests.
const runtimeCacheRoute = sw.indexOf('if (url.pathname.includes("/assets/runtime/"))');
const genericAssetCacheRoute = sw.indexOf('if (url.pathname.includes("/assets/"))');
assert.ok(runtimeCacheRoute >= 0 && genericAssetCacheRoute > runtimeCacheRoute &&
  sw.slice(runtimeCacheRoute, genericAssetCacheRoute).includes('cacheFirst(request, SHELL_CACHE)'),
  'The versioned main game runtime must be served from SHELL_CACHE before the generic ASSET_CACHE route, or offline HTML will load without game code.');

// The full world stays behind the loading panel until mandatory assets and scene readiness resolve.
// Render the prepared scene at a bounded cadence while loading so newly imported meshes/textures
// are submitted before the 97% handoff; do not advance world simulation while the player cannot act.
const renderLoopStart=html.indexOf('engine.runRenderLoop(()=>{');
const renderLoopEnd=html.indexOf('function resizeGameViewport',renderLoopStart);
assert.ok(renderLoopStart>=0&&renderLoopEnd>renderLoopStart,'El bucle de renderizado principal debe ser identificable.');
const renderLoop=html.slice(renderLoopStart,renderLoopEnd);
const bootRenderGate=renderLoop.indexOf('if(!firstFrameRendered||startupAssetsReady||gameStarted||startupProbeActive||startupWarmupRenderDue){');
const sceneRender=renderLoop.indexOf('scene.render();');
assert.ok(bootRenderGate>=0&&sceneRender>bootRenderGate&&
  renderLoop.includes('startupProbeActive=window.__ELSN_STARTUP_PERFORMANCE_PROBE_ACTIVE__===true;')&&
  html.includes('const startupWarmupIntervalMs=400;')&&
  renderLoop.includes('const startupWarmupRenderDue=firstFrameRendered&&!startupAssetsReady&&!gameStarted&&!document.hidden&&now>=startupWarmupRenderNextAt;')&&
  renderLoop.includes('if(gameStarted){')&&
  !renderLoop.includes('if(gameStarted||startupProbeActive){')&&
  !renderLoop.includes('adaptRenderQuality(dt);')&&
  builder.includes('scene.render();lastRenderCpuMs=performance.now()-renderStarted;if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);'),
  'El render de preparación debe enviar recursos progresivamente al motor, mantener pausada la simulación y registrar FPS sin bajar resolución ni bloquear el selector.');
assert.ok(!renderLoop.slice(0,bootRenderGate).includes('scene.render();'),
  'No se debe dibujar la escena cubierta por la pantalla de carga.');

// Shared startup state must be initialized before diagnostic panels and GLB loaders can read it.
const startupStateDeclaration='let onShip=false,gameStarted=false,startupAssetsReady=false;';
const startupStatePosition=html.indexOf(startupStateDeclaration);
assert.ok(startupStatePosition>=0&&startupStatePosition<html.indexOf('function getWaterCoastDiagnostics()'),
  'onShip must be initialized before the first coast diagnostics refresh.');
assert.ok(startupStatePosition<html.indexOf('async function loadHumanViking(file=null)'),
  'gameStarted/startupAssetsReady must be initialized before the protagonist loader runs.');
assert.doesNotMatch(html,/let health=100,[^\\r\\n]*onShip=false/,
  'onShip must not be redeclared later in the game-state declaration.');
assert.doesNotMatch(html,/let gameStarted=false/,'gameStarted must have a single early initialization.');
assert.doesNotMatch(html,/firstFrameRendered=false,startupAssetsReady=false/,
  'startupAssetsReady must not be redeclared after the protagonist loader.');

for(const marker of [
  'const npcStartupPromise=coastalReferenceMode?Promise.resolve(0):startNpcHumanModels();',
  'await Promise.all([playerHumanLoadPromise,npcStartupPromise])',
  'scene.whenReadyAsync()',
  'sceneReadyTimeout'
]) assert.ok(barrier.includes(marker),'Falta una dependencia de arranque obligatorio/medido: '+marker);
assert.match(html,/function recordNpcStartupTrace\(stage,details=\{\}\)/);
assert.match(html,/window\.__ELSN_NPC_STARTUP_TRACE__/);
assert.match(html,/babylon-import:start/);
assert.match(html,/knight-instance:start/);
assert.match(html,/civilian-instance:start/);
assert.match(fs.readFileSync('scripts/player-startup-smoke.mjs','utf8'),/npcStartupTrace:window\.__ELSN_NPC_STARTUP_TRACE__/);

// The HTML marker is a build-time template anchor only. build_site.py must replace it
// with bounded material-variant compilation for the active island and initial camera view;
// the published runtime must never call Scene.compileMaterialsAsync() across all 13 islands.
assert.ok(barrier.includes("if(typeof scene.compileMaterialsAsync==='function')sceneReadyTasks.push(scene.compileMaterialsAsync());") &&
  builder.includes("full_scene_compile_replacement = \"sceneReadyTasks.push(compileStartupViewMaterialVariants()") &&
  builder.includes("const sceneReadyTasks=[waitForInitialViewReadiness()];") &&
  !builder.includes("full_scene_compile_replacement = \"sceneReadyTasks.push(scene.compileMaterialsAsync()"),
  'La marca de plantilla debe convertirse en compilación acotada de shaders de la isla inicial, nunca en compilación global de las 13 islas.');
assert.ok(builder.includes("alreadyReady=typeof item.material.isReady==='function'&&item.material.isReady(item.mesh,item.useInstances)") &&
  builder.includes("if(alreadyReady){skipped++;continue;}"),
  'Las variantes que Babylon ya declara listas no deben volver a compilarse.');

assert.match(html,/throw new Error\('RECURSO OBLIGATORIO: Vikingo protagonista/);
assert.match(html,/const warriorPartsToLoad=humanEnemyParts\.filter\(p=>p\.root&&landIslandIndex\(p\.root\.position\.x,p\.root\.position\.z\)===initialTerrainIslandIndex&&\/\^VillageGuard\/\.test\(String\(p\.name\|\|''\)\)\)\.slice\(0,initialNpcBudget\)/,'Only guards on the initial island are required before entry.');
assert.match(html,/function getInitialNpcVisualBudget\(\)/);
assert.match(html,/const initialNpcBudget=getInitialNpcVisualBudget\(\)/);
assert.match(html,/const civilianPartsToLoad=humanCivilianParts\.filter\(p=>p\.root&&landIslandIndex\(p\.root\.position\.x,p\.root\.position\.z\)===initialTerrainIslandIndex\)\.slice\(0,initialNpcBudget\)/,'Only civilians on the initial island are required before entry.');
assert.match(html,/const requiredWarriors=humanEnemyParts\.filter\(p=>p\.root&&landIslandIndex\(p\.root\.position\.x,p\.root\.position\.z\)===initialTerrainIslandIndex&&\/\^VillageGuard\/\.test\(String\(p\.name\|\|''\)\)\)\.slice\(0,initialNpcBudget\)/);
assert.match(html,/const requiredCivilians=humanCivilianParts\.filter\(p=>p\.root&&landIslandIndex\(p\.root\.position\.x,p\.root\.position\.z\)===initialTerrainIslandIndex\)\.slice\(0,initialNpcBudget\)/);
assert.match(html,/window\.__ELSN_DEFERRED_WARRIOR_PARTS__=deferredWarriors/);
assert.doesNotMatch(html,/for\(const parts of deferredWarriors\)await instantiateWarrior\(parts\)/);
assert.match(html,/function scheduleNearbyNpcVisualUpgrades\(delayMs=0\)/);
assert.match(html,/window\.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot/);
assert.match(html,/const requiredReady=loadedWarriors===warriorTotal&&loadedCivilians===civilianTotal&&warriorTotal>0&&civilianTotal>0/,'The pre-entry roster check must require every selected initial-island actor GLB.');
 assert.match(html,/if\(!requiredReady\)throw new Error\('NPC iniciales incompletos/);
assert.match(html,/if\(startupAssetsReady\|\|gameStarted\)throw new Error\('No se permiten importaciones GLB después de entrar en la partida\.'/);
assert.match(html,/estimatedWorkingSetBytes/);
assert.match(html,/const VIKING_WEB_CACHE='el-sin-nombre-models-'/);
assert.match(html,/async function readVikingFromWebCache\(\)[\s\S]*?caches\.open\(VIKING_WEB_CACHE\)[\s\S]*?cache\.match\(VIKING_GLB_URL\)/,
  'The official protagonist lookup must read only the exact build-versioned Cache API bucket.');
assert.doesNotMatch(html,/caches\.match\(VIKING_GLB_URL\)/,
  'A global cache search must not bypass the protagonist cache version.');
assert.match(html,/async function resolveVikingAssetUrls\(\)\s*\{[\s\S]*?return \[VIKING_GLB_URL\];/,
  'The protagonist must resolve from the bundled same-origin GLB.');
assert.doesNotMatch(html,/https?:\/\/(?:www\.)?grab3d\.com\/api\/v1\/models\/viking\.json/i,
  'The startup source must not call the remote, non-CORS Viking metadata endpoint.');
assert.ok(builder.includes('viking_resolver_pattern') &&
  builder.includes('viking_resolver_count != 1') &&
  builder.includes('El runtime del vikingo no puede consultar la API remota'),
  'The release builder must enforce the same-origin Viking resolver and fail closed if the source changes.');
assert.match(html,/function disposeLateGlbResult\(result,model,stage\)/);
assert.match(html,/pending\.then\(result=>\{if\(timedOut\)disposeLateGlbResult\(result,model,stage\);?\},\(\)=>\{\}\)/,
  'Timed-out SceneLoader imports must be disposed if Babylon resolves them late.');
const preEntryFaunaBarrier =
  builder.includes('fauna_status_replacement =') &&
  builder.includes("fauna:'loading-before-entry'") &&
  builder.includes('await loadRiggedCoastalGulls();') &&
  builder.includes('await loadWildlifeModels();') &&
  builder.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'") &&
  builder.includes("startupResourceSnapshot.fauna.complete!==true") &&
  builder.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry')");
assert.ok(preEntryFaunaBarrier,
  'La barrera de arranque debe terminar de montar gaviotas y fauna terrestre antes de mostrar el selector; la ruta diferida solo puede quedar como recuperación si la precarga previa no termina.');
assert.ok(builder.includes('fauna_ready_guard_marker = """ if(!coastalReferenceMode&&window.__elSinNombreBackgroundModelTasks){') &&
  builder.includes("fauna_ready_guard_replacement = \"\"\" if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks && window.__elSinNombreBackgroundModelTasks.fauna!=='ready-before-entry')"),
  'El builder debe preservar tanto el estado de referencia costera como la fauna ya preparada antes de la entrada.');

 
// 0.6.368: test build-time transformations because the generated HUD/scheduler are injected by build_site.py.
assert.ok(builder.includes('progress_replacement = progress_replacement.replace(') &&
  builder.includes("if(document.body.classList.contains('game-running')){") &&
  builder.includes("const panel=document.getElementById('elsnStartupProgressPanel');if(panel)panel.remove();"),
  'Late loader progress must be ignored after the game starts instead of recreating the startup HUD.');
const gameplayHandoffStart=builder.indexOf('startup_handoff_replacement = "');
const gameplayHandoffEnd=builder.indexOf('";',gameplayHandoffStart);
const gameplayHandoff=gameplayHandoffStart>=0&&gameplayHandoffEnd>gameplayHandoffStart?builder.slice(gameplayHandoffStart,gameplayHandoffEnd):'';
const worldReadyHandoffMarker='startup_handoff_replacement = """';
const worldReadyHandoffStart=builder.lastIndexOf(worldReadyHandoffMarker);
const worldReadyHandoffContentStart=worldReadyHandoffStart>=0?worldReadyHandoffStart+worldReadyHandoffMarker.length:-1;
const worldReadyHandoffEnd=worldReadyHandoffContentStart>=0?builder.indexOf('"""',worldReadyHandoffContentStart):-1;
const worldReadyHandoff=worldReadyHandoffContentStart>=0&&worldReadyHandoffEnd>worldReadyHandoffContentStart?builder.slice(worldReadyHandoffContentStart,worldReadyHandoffEnd):'';
assert.ok(gameplayHandoff.includes("startupProgressPanel=document.getElementById('elsnStartupProgressPanel');if(startupProgressPanel)startupProgressPanel.remove();") &&
  gameplayHandoff.includes("window.__ELSN_STARTUP_PROGRESS_TIMER__=null;") &&
  gameplayHandoff.includes("scheduleOptionalNpcModels();") &&
  gameplayHandoff.includes("startupTaskCurrent='inicio de la partida';") &&
  builder.includes("state:'queued-after-entry'") &&
  builder.includes("gameplayActorsReady") &&
  builder.includes("fauna:'loading-before-entry'") &&
  builder.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'") &&
  builder.includes('scheduleOptionalNpcModels();'),
  'The gameplay handoff must release the prepared world and start the serialized post-entry NPC GLB upgrade.');
const smokeWarmupStart=builder.indexOf('smoke_warmup_replacement = ');
const smokeWarmupEnd=builder.indexOf('if html.count(smoke_warmup_marker)',smokeWarmupStart);
const smokeWarmup=smokeWarmupStart>=0&&smokeWarmupEnd>smokeWarmupStart?builder.slice(smokeWarmupStart,smokeWarmupEnd):'';
assert.ok(smokeWarmup.includes("building-during-loading")&&
  smokeWarmup.includes("const smokeWarmupPromise=prepareAmbientSmokePuffs()")&&
  smokeWarmup.includes("Promise.resolve(smokeWarmupPromise).then(")&&
  !smokeWarmup.includes("await prepareAmbientSmokePuffs()")&&
  !smokeWarmup.includes("auditHabitableStructures(true)")&&
  smokeWarmup.includes("const reflectionWarmupPromise=syncNordicWaterReflectionIsland()")&&
  !smokeWarmup.includes("await reflectionWarmupPromise")&&
  worldReadyHandoff.includes("window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__")&&
  worldReadyHandoff.includes("deferredMaintenance.state='world-ready'"),
  'Smoke pools and water reflections must prewarm asynchronously during loading; the full structure audit remains on runtime cadence and none may block worldReady.');
const gameplayTransition = builder.slice(builder.indexOf('gameplay_transition_replacement = '), builder.indexOf('if html.count(gameplay_transition_marker)', builder.indexOf('gameplay_transition_replacement = ')));
assert.ok(gameplayTransition.includes("document.body.classList.remove('booting','boot-failed','intro-open')") &&
  gameplayTransition.includes("document.body.classList.add('game-running')") &&
  gameplayTransition.includes("introOverlay.classList.remove('open')") &&
  !gameplayTransition.includes("watchdog-3200ms") &&
  !gameplayTransition.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__") &&
  !gameplayTransition.includes("campaignTransition"),
  'The new-game handoff must enter immediately; warm-up and shader compilation must already be complete before the selector.');
assert.ok(builder.includes("body.game-running #elsnStartupProgressPanel{display:none!important;visibility:hidden!important;opacity:0!important}"),
  'The startup HUD must remain hidden throughout gameplay.');
const gateStart=builder.indexOf('startup_gate_code = """');
const gateEnd=builder.indexOf('\n"""',gateStart+'startup_gate_code = """'.length);
const gateBlock=gateStart>=0&&gateEnd>gateStart?builder.slice(gateStart,gateEnd):'';
const gateBarrierEnd=gateBlock.indexOf("window.__ELSN_STARTUP_RESOURCE_GATE__=");
const blockingGate=gateBarrierEnd>=0?gateBlock.slice(0,gateBarrierEnd):'';
assert.ok(gateBlock.includes("id:'initial-coast'")&&gateBlock.includes("id:'initial-view'")&&
  gateBlock.includes("audioRequiredForEntry:false")&&
  !blockingGate.includes("await loadWildlifeModels()")&&!blockingGate.includes("await loadRiggedCoastalGulls()")&&
  blockingGate.includes("await buildSpatialSelectionOctree()")&&!blockingGate.includes("await startupAudioPreload")&&
  !blockingGate.includes("await startupMusicPreload")&&
  blockingGate.includes("await resetCampaignForNewGame()")&&
  blockingGate.includes("verifyStartupFramePacing")&&
  blockingGate.includes("const minimumPlayableFps=50;") && blockingGate.includes("const targetFps=60;") && blockingGate.includes("const performanceWithinPlayableFloor=")&&
  blockingGate.includes("if(playerStartupTestEnabled||testModeEnabled||coastalReferenceMode)")&&
  gateBlock.includes("startupResourceSnapshot.shaderWarmup.completeBeforeMenu!==true")&&
  !gateBlock.includes("startupResourceSnapshot.shaderWarmup.deferredMaterialVariants!==0")&&
  gateBlock.includes("startupResourceSnapshot.shaderWarmup.pendingMaterialVariants!==0")&&
  gateBlock.includes("startupResourceSnapshot.shaderWarmup.failedMaterialVariants!==0")&&
  builder.includes("scope:'active island and initial camera frustum material vertex-feature variants'")&&
  builder.includes("if(islandIndexHint!==null)return islandIndexHint===activeIslandIndex;")&&
  builder.includes("if(islandIndexHint!==null&&islandIndexHint!==activeIslandIndex){deferMeshFromStartup(mesh);continue;}")&&
  builder.includes("if(typeof mesh.isEnabled==='function')enabled=mesh.isEnabled(false)!==false;"),
  'La barrera de arranque prepara campaña y shaders, permite 50 FPS estables como mínimo y conserva el objetivo de 60 FPS; el bypass sigue limitado a pruebas.');
assert.ok(blockingGate.includes("const startupFpsGateMaxAttempts=4;")&&
  blockingGate.includes("startupFpsGateAttempts<startupFpsGateMaxAttempts")&&
  blockingGate.includes("status:'bounded-entry-below-50fps'")&&
  blockingGate.includes("degradedEntry:true")&&
  blockingGate.includes("performanceStable:false"),
  'La comprobación de FPS no puede bloquear indefinidamente: tras cuatro intentos conserva el diagnóstico y permite entrar sin reducir la calidad.');

 
// 0.6.369: heavy world construction must yield instead of monopolizing the main thread.
for(const marker of [
  'async function createIslandTerrain(is,index,options={}){',
  'if((i/3)%1024===0&&performance.now()-terrainSliceStartedAt>=5.5){await yieldStartupFrame();terrainSliceStartedAt=performance.now();}',
  'await createIslandTerrain(island,index);',
  'async function spawnNaturalVegetationAndFauna(onlyIslandIndex=null){',
  'await spawnNaturalVegetationAndFauna(initialTerrainIslandIndex);',
  'forestPlantSliceStartedAt={value:performance.now()}',
  'if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}',
  'tree_push_replacement = "const plantedTree=createTree(x,z,rand(.78,1.12));if(plantedTree)trees.push(plantedTree);if(performance.now()-forestPlantSliceStartedAt.value>=5.5)',
  'if(performance.now()-forestPlantSliceStartedAt.value>=5.5){await yieldStartupFrame();forestPlantSliceStartedAt.value=performance.now();}',
]) assert.ok(builder.includes(marker),'Missing frame-budgeted world-generation transform: '+marker);
assert.ok(builder.includes('audio_gate_start = " startupAudioPreload.then(result=>{"') &&
  builder.includes("startupAudioPreload.then(async result=>{") &&
  builder.includes("startupMusicPreload.then(outcome=>{") &&
  builder.includes("publishStartupAudioReadiness();") &&
  builder.includes('startup_gate_code = """') &&
  builder.includes("audioRequiredForEntry:false") &&
  !builder.includes("audio_wait_start = ("),
  'La precarga de efectos y música debe permanecer observable en segundo plano y no bloquear la barrera inicial.');
assert.ok(html.includes("function loadWildlifeModels()")&&html.includes("function loadRiggedCoastalGulls()")&&
  html.includes("ready-after-entry")&&html.includes("if(elapsedSinceEntry<15000||(!spatialResolved&&elapsedSinceEntry<26000)){")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&
  !html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("npcResolved"),
  'La fauna completa se conserva, comienza tras un margen acotado y se coloca cerca de la isla activa.');
assert.match(html,/No se pudo identificar un roster obligatorio de guardianes y aldeanos/);
assert.doesNotMatch(html,/cached=await readVikingFromBrowser\(\)/,'El GLB oficial del protagonista no debe duplicarse en IndexedDB.');
assert.match(html,/async function saveCivilianHumanCache\(blob\)[\s\S]*?caches\.open\(VIKING_WEB_CACHE\)/,'El GLB civil debe usar Cache API y no duplicarse en IndexedDB.');
assert.match(html,/RECURSO OBLIGATORIO: escena y shaders · agotado el plazo de 10 minutos/);
const wildlifeDownloadStart=html.indexOf('async function downloadWildlifeBlob(kind){');
const wildlifeDownloadEnd=html.indexOf('\n function playWildlifeAnimation',wildlifeDownloadStart);
const wildlifeDownload=wildlifeDownloadStart>=0&&wildlifeDownloadEnd>wildlifeDownloadStart?html.slice(wildlifeDownloadStart,wildlifeDownloadEnd):'';
assert.ok(wildlifeDownload.includes('https://cdn.jsdelivr.net/gh/trebeljahr/quaternius-showcase@')&&
  wildlifeDownload.includes('WILDLIFE_ASSET_ROOT+file')&&
  wildlifeDownload.includes('Promise.race([request,timeout])')&&
  wildlifeDownload.includes('Promise.race([responseBlobWithProgress')&&
  wildlifeDownload.includes('controller.abort()')&&
  wildlifeDownload.includes('30000'),
  'Los GLB de fauna deben descargarse desde dos fuentes fijadas y tener un timeout efectivo durante la respuesta y la lectura del cuerpo.');
const reflectionStart=html.indexOf(' function syncNordicWaterReflectionIsland(){');
const reflectionEnd=html.indexOf('\n try{\n  if(B.MirrorTexture',reflectionStart);
const reflectionBuilder=reflectionStart>=0&&reflectionEnd>reflectionStart?html.slice(reflectionStart,reflectionEnd):'';
assert.ok(reflectionBuilder.includes("mesh.computeWorldMatrix(false)")&&
  !reflectionBuilder.includes("mesh.computeWorldMatrix(true)")&&
  reflectionBuilder.includes("await yieldWaterReflectionBuildFrame()")&&
  html.includes("return new Promise(resolve=>setTimeout(resolve,0))")&&
  !html.includes("try{requestAnimationFrame(finish);}catch(_){}"),
  'El barrido de reflejos debe recalcular solo matrices Babylon sucias y ceder el hilo entre lotes; forzar matrices completas en miles de mallas bloquea worldReady.');

// Gameplay actors remain mandatory before entry; their GLB visual upgrades are serialized after entry.
assert.doesNotMatch(html,/setTimeout\(startDeferredWorldModels/);
assert.doesNotMatch(html,/function startDeferredWorldModels\(\)/,'No debe existir una ruta de carga diferida de NPC obligatorios.');
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);
assert.ok(builder.includes("let npcStartupPromise=Promise.resolve(0);") && builder.includes("npc='queued-after-entry'") && builder.includes("gameplayActorsReady"), 'Generated startup must not await secondary NPC GLBs before worldReady.');

// Keep the constrained-device budgets and Quality grass behavior.
assert.match(html,/function getInitialNpcVisualBudget\(\)/);
assert.match(html,/return isTouchDevice\|\|isUltraLowEndMobile\|\|isGalaxyA12LowEndMobile\|\|isGalaxyA12NachoPerformance\?1:3/,'The startup actor budget must use declared device and GPU capability flags.');
assert.ok(!/\blowMemory\b/.test(html),'The startup budget must not reference the removed/undefined lowMemory variable.');
assert.match(html,/const civilianPartsToLoad=humanCivilianParts\.filter\(p=>p\.root&&landIslandIndex\(p\.root\.position\.x,p\.root\.position\.z\)===initialTerrainIslandIndex\)\.slice\(0,initialNpcBudget\)/);
assert.ok(builder.includes('await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);') &&
  builder.includes("terrainPreparedIslandCount:islandTerrainPrepared.size") && builder.includes("terrainReadyForInitialIsland:!!islandTerrainMeshes[initialTerrainIslandIndex]") && builder.includes("terrainFarLodsReady:islandFarTerrainMeshes.filter(Boolean).length+islandTerrainPrepared.size>=land.length") && builder.includes("terrainStreamingMode:'active-island-plus-nearby-streaming'") && builder.includes("await ensureIslandTerrain(initialTerrainIslandIndex)") && builder.includes("window.__ELSN_FAR_TERRAIN_WARMUP__=") && builder.includes("scheduleIslandContentStreaming(nextIndex)") && builder.includes("releaseDistantIslandTerrain(focus)") &&
  builder.includes("grassStreamingReady:grassInstanceCount>0&&grassBatchCount>0&&grassStreamActiveIslandIndex>=0&&qualityGrassBatchesByIsland.has(grassStreamActiveIslandIndex)") &&
  builder.includes("coastalLoadMode:'active-island-plus-nearby-streaming'") &&
  builder.includes("id:'active-island-coast'") &&
  builder.includes("prepareActiveCoastalIslandSystemsBeforeEntry") &&
  builder.includes('const animalCount=idx===0?3:0;') &&
  builder.includes('fauna_schedule_replacement =') &&
  builder.includes("fauna:{required:!coastalReferenceMode"),
  'The package must prepare only the active island at startup and keep full fauna available through nearby streaming.');
assert.match(html,/const animalCount=isPerformanceMode\?0:\(idx===0\?3:0\);/);
assert.ok(html.includes("if(elapsedSinceEntry<15000||(!spatialResolved&&elapsedSinceEntry<26000)){")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&
  html.includes("window.requestIdleCallback")&&builder.includes('fauna_schedule_replacement =')&&
  builder.includes("npcResolved=!npcModels||['ready-after-entry','optional-failed'].includes(npcState);")&&
  builder.includes("if(elapsedSinceEntry<1800||!npcResolved||(!spatialResolved&&elapsedSinceEntry<9000)){"),
  'El builder debe reemplazar la espera antigua por la cola de fauna posterior a los NPC iniciales, con espera acotada y sin umbral de FPS.');

// Music remains HTMLAudio; effects use the Web Audio context only after unlock.
assert.match(html,/new Audio\(\);audio\.preload='none';audio\.src=SOURCE/);
assert.match(html,/preflightMenuMusic\.preload='none'/);

assert.doesNotMatch(html,/rel="preload" as="audio"/,'Music must not be preloaded as a full audio resource.');
assert.match(html,/let startupAudioPreload=NorseAudio\.preloadAll\(new URLSearchParams\(window\.location\.search\)\.get\('test'\)==='1'\?30000:6500\)/);
assert.ok(builder.includes('publishStartupAudioReadiness()') &&
  builder.includes('startupAudioPreload.then(async result=>{') &&
  builder.includes('startupMusicPreload.then(outcome=>{') &&
  builder.includes('audioRequiredForEntry:false') &&
  !builder.includes("startupResourceFailures.push('efectos de sonido')") &&
  !builder.includes("startupResourceFailures.push('bandas sonoras')"),
  'La disponibilidad de efectos y música debe quedar medida en segundo plano, sin bloquear el handoff inicial.');
assert.match(html,/Math\.min\(30000,Number\(maxWaitMs\)\|\|6000\)/,
  'The patrol-only audio preload budget may increase, but normal gameplay must retain its 6500 ms argument.');
assert.doesNotMatch(html,/decodeAudioData\([^)]*menu|decodeAudioData\([^)]*gameplay/i);

// Cache must reject all GLB HTML/redirect substitutions, not only the protagonist asset.
assert.ok(sw.includes('if (!/\\.glb$/i.test(requestedUrl.pathname)) return false;'),'El service worker debe validar todos los GLB.');
assert.match(sw,/response\.redirected/);
assert.match(sw,/contentType\.includes\("text\/html"\)/);

 // The title screen quietly warms only small resources shared by both graphics profiles.
 const preloadStart=html.indexOf('const SHARED_STARTUP_ASSET_PATHS=Object.freeze([');
 const preloadEnd=html.indexOf(']);',preloadStart);
 assert.ok(preloadStart>=0&&preloadEnd>preloadStart,'La portada debe declarar una lista explícita de recursos ligeros compartidos.');
 const preloadListSource=html.slice(preloadStart,preloadEnd);
 const preloadPaths=Array.from(preloadListSource.matchAll(/'([^']+)'/g),match=>match[1]);
 assert.deepEqual(preloadPaths,[
  './manifest.webmanifest',
  './icon.svg',
  './assets/asset-manifest.json',
  './scripts/nordic/beach-state.js',
  './scripts/nordic/coastal-interaction.js',
  './scripts/nordic/navigation-suite.js',
  './scripts/npc-village-brain-core.js',
  './scripts/npc-dialogue.css'
 ],'La precarga inicial debe limitarse a recursos comunes y pequeños.');
 for(const forbidden of ['babylon.js','.glb','assets/models','assets/textures','assets/audio','environmentSpecular']){
  assert.ok(!preloadListSource.includes(forbidden),'La portada no debe precargar recursos pesados: '+forbidden);
 }
 const preloadFunctionStart=html.indexOf('function prepareMinorStartupAssets()',preloadStart);
 const preloadFunctionEnd=html.indexOf('function chooseGraphicsProfile(',preloadFunctionStart);
 assert.ok(preloadFunctionStart>preloadStart&&preloadFunctionEnd>preloadFunctionStart,
  'La función de precarga debe estar separada de la selección del perfil.');
 const preloadFunction=html.slice(preloadFunctionStart,preloadFunctionEnd);
 assert.ok(preloadFunction.includes('requestAnimationFrame'),'La precarga debe esperar al primer fotograma.');
 assert.ok(preloadFunction.includes('Math.min(3,queue.length)'),'La precarga debe limitar las peticiones paralelas.');
 assert.ok(preloadFunction.includes('Promise.all('),'La precarga debe ejecutarse en paralelo y en segundo plano.');
 assert.ok(preloadFunction.includes("cache:'force-cache'"),'Los recursos deben reutilizar la caché.');
 for(const forbidden of ['bootEngine(','startGame(','loadHumanViking','BABYLON','SceneLoader','.glb']){
  assert.ok(!preloadFunction.includes(forbidden),'La precarga no debe iniciar el motor ni importar recursos 3D: '+forbidden);
 }
 const preloadSchedule=html.indexOf('scheduleMinorStartupAssetPreload();');
 const modeChooser=html.indexOf("document.getElementById('chooseQuality').addEventListener");
 assert.ok(preloadSchedule>0&&modeChooser>preloadSchedule,
  'La precarga debe programarse al abrir la portada, antes de elegir Calidad o Rendimiento.');
 assert.ok(html.includes("startPreflightMenuMusic(); // En dispositivos con autoplay permitido, suena antes del primer toque.\nscheduleMinorStartupAssetPreload();"),
  'La precarga silenciosa debe arrancar en la primera apertura de la portada.');
 assert.ok(html.includes('prepareMinorStartupAssets();'),
  'La selección del perfil debe reutilizar la misma precarga, sin duplicarla.');
 assert.ok(!html.includes('await prepareMinorStartupAssets()'),
  'La precarga ligera no puede bloquear la pantalla de identidad ni la carga completa.');
 assert.ok(html.includes('La preparación del mundo comenzará al continuar.'),
  'La pantalla de nombre no debe mostrar una barra de carga para estos recursos invisibles.');
 assert.ok(!html.includes('id="identityPrepBar"'),
  'No debe mostrarse un progreso de precarga que haga parecer que el juego ya está cargando.');
 for(const path of preloadPaths.filter(path=>path!=='./assets/asset-manifest.json')){
  assert.ok(sw.includes(path),'El recurso ligero debe formar parte de la caché compartida offline: '+path);
 }
 const offlineShellAssetRoute=sw.indexOf('if (url.pathname.endsWith("/assets/asset-manifest.json")');
 const genericAssetsRoute=sw.indexOf('if (url.pathname.includes("/assets/"))');
 assert.ok(offlineShellAssetRoute>=0&&genericAssetsRoute>offlineShellAssetRoute&&
  sw.slice(offlineShellAssetRoute,genericAssetsRoute).includes('cacheFirst(request, SHELL_CACHE)') &&
  sw.slice(offlineShellAssetRoute,genericAssetsRoute).includes('url.pathname.endsWith("/assets/textures/sand-color.jpg")') &&
  sw.slice(offlineShellAssetRoute,genericAssetsRoute).includes('url.pathname.endsWith("/assets/textures/sand-normal-gl.jpg")') &&
  sw.slice(offlineShellAssetRoute,genericAssetsRoute).includes('url.pathname.endsWith("/assets/textures/sand-roughness.jpg")') &&
  sw.slice(offlineShellAssetRoute,genericAssetsRoute).includes('url.pathname.endsWith("/assets/environmentSpecular.env")'),
  'El manifiesto y las dos bandas sonoras deben servirse desde SHELL_CACHE antes de la ruta genérica de assets.');
 assert.ok(sw.includes('./scripts/npc-village-brain-core.js?v=__ELSN_GAME_VERSION__')&&sw.includes('url.pathname.endsWith("/scripts/npc-village-brain-core.js")')&&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue-core.js")')&&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue-runtime.js")')&&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue.css")'),
  'Los módulos ligeros precargados deben servirse desde SHELL_CACHE, no solo figurar en la lista de instalación.');

console.log('OK: protagonist + initial-island NPC + scene/shaders block entry; complete fauna loads after worldReady without blocking campaign entry.');
