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
assert.ok(sw.includes('"./scripts/npc-village-brain-core.js?v=0.6.356-npcbrain7"') &&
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

// The generated game runtime is installed in SHELL_CACHE; its fetch route must win before generic /assets/ requests.
const runtimeCacheRoute = sw.indexOf('if (url.pathname.includes("/assets/runtime/"))');
const genericAssetCacheRoute = sw.indexOf('if (url.pathname.includes("/assets/"))');
assert.ok(runtimeCacheRoute >= 0 && genericAssetCacheRoute > runtimeCacheRoute &&
  sw.slice(runtimeCacheRoute, genericAssetCacheRoute).includes('cacheFirst(request, SHELL_CACHE)'),
  'The versioned main game runtime must be served from SHELL_CACHE before the generic ASSET_CACHE route, or offline HTML will load without game code.');

// The full world is hidden behind the loading panel until mandatory assets and scene readiness resolve.
// Keep the browser event loop available for sequential GLB imports and requestAnimationFrame yields;
// do not run the expensive 5k-mesh scene render while the player cannot see it.
const renderLoopStart=html.indexOf('engine.runRenderLoop(()=>{');
const renderLoopEnd=html.indexOf('function resizeGameViewport',renderLoopStart);
assert.ok(renderLoopStart>=0&&renderLoopEnd>renderLoopStart,'El bucle de renderizado principal debe ser identificable.');
const renderLoop=html.slice(renderLoopStart,renderLoopEnd);
const bootRenderGate=renderLoop.indexOf('if(!firstFrameRendered||startupAssetsReady||gameStarted){');
const sceneRender=renderLoop.indexOf('scene.render();');
const qualityAdaptation=renderLoop.indexOf('adaptRenderQuality(dt);');
assert.ok(bootRenderGate>=0&&sceneRender>bootRenderGate&&qualityAdaptation>bootRenderGate,
  'El motor debe permitir un único fotograma de inicialización y después suspender el render completo hasta liberar el arranque, sin reducir calidad.');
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
  'scene.compileMaterialsAsync()',
  'sceneReadyTimeout'
]) assert.ok(barrier.includes(marker),'Falta una dependencia de arranque obligatorio/medido: '+marker);

assert.match(html,/throw new Error\('RECURSO OBLIGATORIO: Vikingo protagonista/);
assert.match(html,/const warriorPartsToLoad=humanEnemyParts\.filter\(p=>\/\^VillageGuard0_\//);
assert.match(html,/function getInitialNpcVisualBudget\(\)/);
assert.match(html,/const initialNpcBudget=getInitialNpcVisualBudget\(\)/);
assert.match(html,/const civilianPartsToLoad=humanCivilianParts\.slice\(0,initialNpcBudget\)/);
assert.match(html,/function scheduleNearbyNpcVisualUpgrades\(delayMs=0\)/);
assert.match(html,/window\.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot/);
assert.match(html,/if\(!requiredReady\)throw new Error\('NPC obligatorios de la isla inicial incompletos/);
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
const readyFlag=html.indexOf('startupAssetsReady=true;');
const deferredFaunaSchedule=html.indexOf('scheduleOptionalFauna',readyFlag);
assert.ok(readyFlag>=0&&deferredFaunaSchedule>readyFlag&&
  html.includes("window.__elSinNombreBackgroundModelTasks.fauna='queued-after-entry';")&&
  html.includes("elapsedSinceEntry<1800")&&html.includes("optionalNpcState.state='loading-after-entry'")&&
  html.includes("await startNpcHumanModels();")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&
  html.includes("window.requestIdleCallback")&&!builder.includes("fauna_schedule_replacement ="),
  'La fauna debe quedar fuera del arranque y usar un scheduler post-entry acotado, sin bloqueo por umbrales de FPS.');

 
// 0.6.368: test build-time transformations because the generated HUD/scheduler are injected by build_site.py.
assert.ok(builder.includes('progress_replacement = progress_replacement.replace(') &&
  builder.includes("if(document.body.classList.contains('game-running')){") &&
  builder.includes("const panel=document.getElementById('elsnStartupProgressPanel');if(panel)panel.remove();"),
  'Late loader progress must be ignored after the game starts instead of recreating the startup HUD.');
const handoffStart=builder.indexOf('startup_handoff_replacement = "');
const handoffEnd=builder.indexOf('";',handoffStart);
const handoff=handoffStart>=0&&handoffEnd>handoffStart?builder.slice(handoffStart,handoffEnd):'';
assert.ok(handoff.includes("startupProgressPanel=document.getElementById('elsnStartupProgressPanel');if(startupProgressPanel)startupProgressPanel.remove();") &&
  handoff.includes("window.__ELSN_STARTUP_PROGRESS_TIMER__=null;") &&
  handoff.includes("scheduleNearbyNpcVisualUpgrades(1200);") &&
  handoff.includes("scheduleOptionalNpcModels();") &&
  handoff.includes("startupTaskCurrent='inicio de la partida';"),
  'The gameplay handoff must synchronously retire the startup HUD and start both deferred NPC visual/model queues.');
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
  !blockingGate.includes("await buildSpatialSelectionOctree()")&&!blockingGate.includes("await startupAudioPreload")&&
  !blockingGate.includes("await startupMusicPreload"),
  'La barrera de arranque solo debe esperar la primera vista; la fauna, audio y el índice espacial se difieren.');

 
// 0.6.369: heavy world construction must yield instead of monopolizing the main thread.
for(const marker of [
  'async function createIslandTerrain(is,index){',
  'if((i/3)%1024===0&&performance.now()-terrainSliceStartedAt>=5.5){await yieldStartupFrame();terrainSliceStartedAt=performance.now();}',
  'await createIslandTerrain(is,i);',
  'async function spawnNaturalVegetationAndFauna(){',
  'await spawnNaturalVegetationAndFauna();',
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
  html.includes("ready-after-entry")&&html.includes("elapsedSinceEntry<1800){")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&
  !html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("npcResolved"),
  'La fauna completa se conserva, comienza tras un margen acotado y se coloca cerca de la isla activa.');
assert.match(html,/No se pudo identificar un roster obligatorio de guardianes y aldeanos/);
assert.doesNotMatch(html,/cached=await readVikingFromBrowser\(\)/,'El GLB oficial del protagonista no debe duplicarse en IndexedDB.');
assert.match(html,/async function saveCivilianHumanCache\(blob\)[\s\S]*?caches\.open\(VIKING_WEB_CACHE\)/,'El GLB civil debe usar Cache API y no duplicarse en IndexedDB.');
assert.match(html,/RECURSO OBLIGATORIO: escena y shaders · agotado el plazo de 90 segundos/);
assert.match(html,/timer=setTimeout\(\(\)=>controller\.abort\(\),45000\)/);

// NPC remain mandatory before entry; only ambient fauna may load after the playable screen is released.
assert.doesNotMatch(html,/setTimeout\(startDeferredWorldModels/);
assert.doesNotMatch(html,/function startDeferredWorldModels\(\)/,'No debe existir una ruta de carga diferida de NPC obligatorios.');
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);

// Keep the constrained-device budgets and Quality grass behavior.
assert.match(html,/function getInitialNpcVisualBudget\(\)/);
assert.match(html,/return isTouchDevice\|\|lowMemory\?1:3/);
assert.match(html,/const civilianPartsToLoad=humanCivilianParts\.slice\(0,initialNpcBudget\)/);
assert.match(html,/await createRealGrass\(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ\)/);
assert.ok(builder.includes("await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ)") &&
  builder.includes("grassCoverageIslandCount:grassDebugIslandStats.filter(stat=>Number(stat.placed)>0).length") &&
  builder.includes("grassDebugIslandStats.some(stat=>Number(stat.islandIndex)===grassStreamActiveIslandIndex&&Number(stat.placed)>0)") &&
  builder.includes("qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)") &&
  builder.includes("streamActiveIslandGrass(currentIsland,focus.x,focus.z)") &&
  html.includes("elapsedSinceEntry<1800){") && !html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&
  !html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("npcResolved"),
  'El paquete debe preparar hierba local de calidad, mantener cobertura progresiva para las 13 islas y arrancar fauna sin bloquearse por FPS bajos.');
assert.match(html,/const animalCount=isPerformanceMode\?0:\(idx===0\?3:0\)/);
assert.ok(html.includes("elapsedSinceEntry<1800){")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&
  html.includes("window.requestIdleCallback")&&!builder.includes("fauna_schedule_replacement ="),
  'El builder no debe inutilizar el scheduler de fauna diferida ni exigir un umbral de FPS que impida cargarla.');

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
 assert.ok(sw.includes('./scripts/npc-village-brain-core.js?v=0.6.356-npcbrain7')&&sw.includes('url.pathname.endsWith("/scripts/npc-village-brain-core.js")')&&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue-core.js")')&&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue-runtime.js")')&&
  sw.includes('url.pathname.endsWith("/scripts/npc-dialogue.css")'),
  'Los módulos ligeros precargados deben servirse desde SHELL_CACHE, no solo figurar en la lista de instalación.');

const faunaQueueStart=html.indexOf("const startOptionalFauna=async()=>{");
const faunaQueue=faunaQueueStart>=0?html.slice(faunaQueueStart,html.indexOf("const state=failures.length",faunaQueueStart)):"";
assert.ok(faunaQueue.includes("optionalNpcState.state='loading-after-entry'") &&
 faunaQueue.includes("await startNpcHumanModels();") &&
 faunaQueue.indexOf("await startNpcHumanModels();")<faunaQueue.indexOf("const loaded=await loadWildlifeModels();") &&
 faunaQueue.indexOf("const loaded=await loadWildlifeModels();")<faunaQueue.indexOf("await loadRiggedCoastalGulls();") &&
 html.includes('scheduleNearbyNpcVisualUpgrades(1100);'),
 'Nearby NPC GLBs, terrestrial fauna and gulls must load serially in the single post-entry queue.');
assert.ok(html.includes('elapsedSinceEntry<1800') &&
 html.includes('window.requestIdleCallback(dispatchStart,{timeout:900})') &&
 html.includes('idleFallbackTimer=setTimeout(dispatchStart,1300)') &&
 !html.includes('elapsedSinceEntry<15000') && !html.includes('elapsedSinceEntry<26000'),
 'The serial fauna queue must start promptly, use a bounded idle fallback and never wait for the spatial index.');
const faunaQueueStart=html.indexOf("const startOptionalFauna=async()=>{");
const faunaQueue=faunaQueueStart>=0?html.slice(faunaQueueStart,html.indexOf("const state=failures.length",faunaQueueStart)):"";
assert.ok(faunaQueue.includes("optionalNpcState.state='loading-after-entry'") &&
 faunaQueue.includes("await startNpcHumanModels();") &&
 faunaQueue.indexOf("await startNpcHumanModels();")<faunaQueue.indexOf("const loaded=await loadWildlifeModels();") &&
 faunaQueue.indexOf("const loaded=await loadWildlifeModels();")<faunaQueue.indexOf("await loadRiggedCoastalGulls();") &&
 html.includes('scheduleNearbyNpcVisualUpgrades(1100);'),
 'Nearby NPC GLBs, terrestrial fauna and gulls must load serially in the single post-entry queue.');
assert.ok(html.includes('elapsedSinceEntry<1800') &&
 html.includes('window.requestIdleCallback(dispatchStart,{timeout:900})') &&
 html.includes('idleFallbackTimer=setTimeout(dispatchStart,1300)') &&
 !html.includes('elapsedSinceEntry<15000') && !html.includes('elapsedSinceEntry<26000'),
 'The serial fauna queue must start promptly, use a bounded idle fallback and never wait for the spatial index.');
console.log('OK: protagonist + initial-island NPC + scene/shaders block entry; complete fauna loads after worldReady without blocking campaign entry.');
