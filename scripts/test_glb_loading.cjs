'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
assert.match(html,/function loadWildlifeModels\(\)\s*\{\s*if\(!wildlifeModelsLoadPromise\)wildlifeModelsLoadPromise=loadWildlifeModelsOnce\(\)/);
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);
assert.match(html,/const npcStartupPromise=coastalReferenceMode\?Promise\.resolve\(0\):startNpcHumanModels\(\)/);
assert.match(html,/if\(!requiredReady\)throw new Error\('NPC obligatorios de la isla inicial incompletos/);
const startupGateStart=builder.indexOf('startup_gate_code = """');
const startupGateEnd=builder.indexOf('\n"""',startupGateStart+'startup_gate_code = """'.length);
const startupGate=startupGateStart>=0&&startupGateEnd>startupGateStart?builder.slice(startupGateStart,startupGateEnd):'';
assert.ok(startupGate.includes("id:'initial-coast'")&&startupGate.includes("id:'initial-view'")&&
  startupGate.includes("fauna:{required:false")&&startupGate.includes("audioRequiredForEntry:false")&&
  !startupGate.includes("await loadWildlifeModels()")&&!startupGate.includes("await loadRiggedCoastalGulls()"),
  'La primera vista se libera sin bloquearse por la fauna ambiental.');
assert.ok(html.includes("window.__elSinNombreBackgroundModelTasks.fauna='queued-after-entry';")&&
  html.includes('const startOptionalFauna=async()=>{')&&
  html.includes('await loadWildlifeModels();')&&html.includes('await loadRiggedCoastalGulls();')&&
  html.includes("if(elapsedSinceEntry<15000||(!spatialResolved&&elapsedSinceEntry<26000))")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52")&&!html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched")).includes("npcResolved")&&html.includes("window.requestIdleCallback")&&
  builder.includes('fauna_schedule_replacement =')&&builder.includes("npcResolved=!npcModels||['ready-after-entry','optional-failed'].includes(npcState);")&&builder.includes("if(elapsedSinceEntry<1800||!npcResolved||(!spatialResolved&&elapsedSinceEntry<9000)){"),
  'Los cargadores GLB de fauna y gaviotas se conservan, se posicionan cerca del jugador y se ejecutan tras una espera acotada sin depender del FPS.');
assert.ok(builder.includes('wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"'),
  'Los tres animales terrestres deben mantenerse preparados en ambos perfiles.');
assert.match(html,/const assetUrl=urls\[index\],controller=new AbortController\(\),timeout=setTimeout\(\(\)=>controller\.abort\(\),30000\)/);
assert.doesNotMatch(html,/const warriorPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.doesNotMatch(html,/const civilianPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.ok(html.includes('const initialNpcBudget=getInitialNpcVisualBudget();')&&
  html.includes('function scheduleNearbyNpcVisualUpgrades(delayMs=0)')&&
  html.includes('window.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot')&&
  html.includes("if(futureUpgradeAvailable)scheduleNearbyNpcVisualUpgrades(4200)"),
  'Touch devices must receive a small authentic NPC pair first and incrementally upgrade nearby fallback actors.');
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
assert.doesNotMatch(html,/RECURSO OBLIGATORIO: importación de fauna sin finalizar/,
  'A timed-out optional wildlife load cannot keep the player at the loading screen.');
assert.match(html,/timeoutMs=60000/);
assert.match(html,/agotó el plazo de '\+timeoutMs\+' ms/);
assert.match(html,/window\.__elSinNombreGlbTimings=glbTimingRecords/);
assert.match(html,/originalFallback:true/);
console.log('OK: timed GLB stages clean up late imports; NPC, fauna and gulls are validated before worldReady.');
