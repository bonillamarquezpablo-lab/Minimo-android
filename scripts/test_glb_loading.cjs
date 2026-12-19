'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
assert.match(html,/function loadWildlifeModels\(\)\s*\{\s*if\(!wildlifeModelsLoadPromise\)wildlifeModelsLoadPromise=loadWildlifeModelsOnce\(\)/);
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);
assert.match(html,/const npcStartupPromise=coastalReferenceMode\?Promise\.resolve\(0\):startNpcHumanModels\(\)/);

const protagonistCacheStart=html.indexOf('async function saveVikingToBrowser(blob,originLabel){');
const protagonistCacheEnd=html.indexOf('\n const VIKING_WEB_CACHE=',protagonistCacheStart);
const protagonistCache=protagonistCacheStart>=0&&protagonistCacheEnd>protagonistCacheStart
  ?html.slice(protagonistCacheStart,protagonistCacheEnd):'';
assert.ok(protagonistCache.includes("if(source==='paquete local'||source.includes('descarga automática'))return true;")&&
  protagonistCache.indexOf("if(source==='paquete local'")<protagonistCache.indexOf('return saveVikingToWebCache(blob);'),
  'El GLB oficial del protagonista ya está en la caché versionada del Service Worker: no se debe bloquear el arranque escribiéndolo otra vez en Cache API; los archivos elegidos manualmente conservan su caché propia.');
const wildlifeDownloadStart=html.indexOf('async function downloadWildlifeBlob(kind){');
const wildlifeDownloadEnd=html.indexOf('\n function playWildlifeAnimation',wildlifeDownloadStart);
const wildlifeDownload=wildlifeDownloadStart>=0&&wildlifeDownloadEnd>wildlifeDownloadStart?html.slice(wildlifeDownloadStart,wildlifeDownloadEnd):'';
assert.ok(wildlifeDownload.includes('https://cdn.jsdelivr.net/gh/trebeljahr/quaternius-showcase@')&&
  wildlifeDownload.includes('WILDLIFE_ASSET_ROOT+file')&&
  wildlifeDownload.includes('Promise.race([request,timeout])')&&
  wildlifeDownload.includes('Promise.race([responseBlobWithProgress')&&
  wildlifeDownload.includes('controller.abort()')&&
  wildlifeDownload.includes('30000'),
  'La descarga de cada GLB de fauna debe tener dos fuentes fijadas, timeout real también durante la lectura del cuerpo y cancelación antes de bloquear el arranque.');
assert.match(html,/if\(!requiredReady\)throw new Error\('NPC iniciales incompletos tras el montaje GLB/);
const startupGateStart=builder.indexOf('startup_gate_code = """');
const startupGateEnd=builder.indexOf('\n"""',startupGateStart+'startup_gate_code = """'.length);
const startupGate=startupGateStart>=0&&startupGateEnd>startupGateStart?builder.slice(startupGateStart,startupGateEnd):'';
assert.ok(startupGate.includes("id:'initial-coast'")&&startupGate.includes("id:'initial-view'")&&
  startupGate.includes("fauna:{required:!coastalReferenceMode")&&startupGate.includes("startupResourceSnapshot.fauna.complete!==true")&&
  startupGate.includes("audioRequiredForEntry:false")&&
  !startupGate.includes("await loadWildlifeModels()")&&!startupGate.includes("await loadRiggedCoastalGulls()")&&
  builder.includes("fauna:'loading-before-entry'")&&builder.includes("await loadWildlifeModels();")&&builder.includes("await loadRiggedCoastalGulls();"),
  'La fauna debe terminar de cargarse antes de abrir el selector; solo el audio y el índice espacial siguen fuera de la barrera.');
assert.ok(builder.includes('fauna_status_replacement =')&&
  builder.includes("fauna:'loading-before-entry'")&&
  builder.includes('await loadWildlifeModels();')&&builder.includes('await loadRiggedCoastalGulls();')&&
  builder.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'")&&
  builder.includes("state:'queued-after-entry',gameplayReady:true,modelsReady:false")&&
  builder.includes("await playerHumanLoadPromise;")&&
  builder.includes("let npcStartupPromise=Promise.resolve(0);")&&
  builder.includes("scheduleOptionalNpcModels();")&&
  !builder.includes("await preloadNearbyNpcVisualUpgradesBeforeEntry(")&&
  builder.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry')"),
  'El protagonista y los actores procedurales funcionales deben estar listos antes de entrar; los GLB visuales secundarios se mejoran en segundo plano, mientras las cinco gaviotas y los tres animales completan la barrera previa.');
assert.ok(builder.includes('wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"'),
  'Los tres animales terrestres deben mantenerse preparados en ambos perfiles.');
assert.match(html,/const assetUrl=urls\[index\],controller=new AbortController\(\),timeout=setTimeout\(\(\)=>controller\.abort\(\),30000\)/);
assert.doesNotMatch(html,/const warriorPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.doesNotMatch(html,/const civilianPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
const npcLoaderStart=html.indexOf('async function loadEnemyHumanCharacters(){');
const npcLoaderEnd=html.indexOf(' let nearbyNpcVisualUpgradeTimer',npcLoaderStart);
const npcLoaderSource=npcLoaderStart>=0&&npcLoaderEnd>npcLoaderStart?html.slice(npcLoaderStart,npcLoaderEnd):'';
assert.ok(npcLoaderSource.length>0&&
  !npcLoaderSource.includes('await purgeLegacyVikingWarriorCache();')&&
  /Promise\.race\(\[readEnemyHumanCache\(\),new Promise\(resolve=>setTimeout\(\(\)=>resolve\(null\),1800\)\)\]\)/.test(npcLoaderSource)&&
  !npcLoaderSource.includes('await saveEnemyHumanCache(knightBlob)')&&
  !npcLoaderSource.includes('await saveCivilianHumanCache(blob)')&&
  !npcLoaderSource.includes('await saveCivilianHumanCache(civilianBlob)'),
  'Legacy cache cleanup and optional NPC cache reads/writes must not block required GLB mounting or world entry.');
assert.ok(html.includes('const initialNpcBudget=getInitialNpcVisualBudget();')&&
  html.includes("const warriorPartsToLoad=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);")&&
  html.includes('const civilianPartsToLoad=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);')&&
  html.includes("const requiredWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);")&&
  html.includes('const requiredCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);')&&
  html.includes('const requiredReady=loadedWarriors===warriorTotal&&loadedCivilians===civilianTotal')&&
  html.includes('window.__ELSN_DEFERRED_WARRIOR_PARTS__=deferredWarriors;')&&
  !html.includes('for(const parts of deferredWarriors)await instantiateWarrior(parts);')&&
  html.includes('function scheduleNearbyNpcVisualUpgrades(delayMs=0)')&&
  html.includes('window.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot')&&
  html.includes("if(futureUpgradeAvailable)scheduleNearbyNpcVisualUpgrades(4200)"),
  'Only the initial-island guard group and civilians must be ready before entry; the remaining warrior GLBs are queued for proximity streaming.');
assert.ok(html.includes('centerX:initialGullFocus.x')&&html.includes('b.root.position.x=b.centerX+Math.cos(a)*b.radius')&&
  html.includes('b.root.position.z=b.centerZ+Math.sin(a)*b.radius'),
  'The five-gull flock must orbit the active player area instead of a fixed world coordinate.');
assert.ok(html.includes('const animalCount=isPerformanceMode?0:(idx===0?3:0);') &&
  builder.includes('wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"'),
  'El builder conserva los tres animales terrestres en ambos perfiles y su carga queda diferida hasta que el juego tenga margen de fotogramas.');
assert.match(html,/function timedGlbStage\(/);
assert.match(html,/function disposeLateGlbResult\(result,model,stage\)/);
assert.match(html,/pending\.then\(result=>\{if\(timedOut\)disposeLateGlbResult\(result,model,stage\);?\},\(\)=>\{\}\)/,
  'A GLB import that resolves after its timeout must be cleaned up.');
const failedCleanupStart=html.indexOf('const failedInstanceCleanup=new WeakSet();');
const failedCleanupEnd=html.indexOf('async function loadEnemyHumanCharacters(){',failedCleanupStart);
assert.ok(failedCleanupStart>=0&&failedCleanupEnd>failedCleanupStart,
  'Failed NPC GLB instances must have one shared cleanup helper before the async character loader.');
const failedCleanupSource=html.slice(failedCleanupStart,failedCleanupEnd);
assert.match(failedCleanupSource,/group\.stop\(\)[\s\S]*?group\.dispose\(\)/,
  'Failed NPC instances must stop and dispose cloned animation groups.');
assert.match(failedCleanupSource,/skeletons\.forEach\(skeleton=>[\s\S]*?skeleton\.dispose\(\)/,
  'Failed NPC instances must dispose cloned skeletons.');
assert.match(failedCleanupSource,/nodes\.forEach\(node=>[\s\S]*?node\.dispose\(false,true\)/,
  'Failed NPC instances must dispose attach pivots and imported roots safely.');
const nearbyUpgradeCatch=html.slice(html.indexOf('function scheduleNearbyNpcVisualUpgrades('),html.indexOf('async function importEnemyHumanFile('));
assert.match(nearbyUpgradeCatch,/catch\(error\)\{[\s\S]*?disposeFailedInstance\(instance\)/,
  'The nearby NPC visual-upgrade failure path must use the shared idempotent cleanup helper.');
const cleanupSandbox={WeakSet,Set};
vm.runInNewContext(failedCleanupSource+'\nthis.disposeFailedInstance=disposeFailedInstance;',cleanupSandbox);
const cleanupCounts={groupStopped:0,groupDisposed:0,skeletonDisposed:0,attachDisposed:0,rootDisposed:0,fallbackDisposed:0};
const animationGroup={stop(){cleanupCounts.groupStopped++;},dispose(){cleanupCounts.groupDisposed++;}};
let skeletonDisposed=false;
const skeleton={isDisposed(){return skeletonDisposed;},dispose(){cleanupCounts.skeletonDisposed++;skeletonDisposed=true;}};
function nodeSpy(key){let disposed=false;return {isDisposed(){return disposed;},dispose(){cleanupCounts[key]++;disposed=true;}};}
const attachNode=nodeSpy('attachDisposed'),rootNode=nodeSpy('rootDisposed');
const failedInstance={animationGroups:[animationGroup,animationGroup],skeletons:[skeleton,skeleton],__norseAttachNodes:[attachNode],rootNodes:[attachNode,rootNode]};
const fallbackBody={enabled:true,dispose(){cleanupCounts.fallbackDisposed++;this.enabled=false;}};
cleanupSandbox.disposeFailedInstance(failedInstance);
cleanupSandbox.disposeFailedInstance(failedInstance);
assert.deepEqual(cleanupCounts,{groupStopped:1,groupDisposed:1,skeletonDisposed:1,attachDisposed:1,rootDisposed:1,fallbackDisposed:0},
  'Failed-instance cleanup must be idempotent, dispose each cloned resource once, and leave the procedural fallback untouched.');
assert.equal(fallbackBody.enabled,true,'Failed GLB cleanup must not remove or hide the original NPC fallback.');
assert.match(html,/disposeFailedInstance\(instance\)/,'Nearby failed GLB upgrades must dispose cloned animation groups, skeletons and attachment roots through the shared idempotent cleanup helper.');
assert.doesNotMatch(html,/RECURSO OBLIGATORIO: importación de fauna sin finalizar/,
  'A timed-out optional wildlife load cannot keep the player at the loading screen.');
assert.match(html,/timeoutMs=60000/);
assert.match(html,/agotó el plazo de '\+timeoutMs\+' ms/);
assert.match(html,/window\.__elSinNombreGlbTimings=glbTimingRecords/);
assert.match(html,/originalFallback:true/);
console.log('OK: protagonist and gameplay-ready NPC fallbacks gate entry; secondary NPC GLBs upgrade after entry; all five gulls and three terrestrial animals are checked before the selector.');
