'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
assert.match(html,/function loadWildlifeModels\(\)\s*\{\s*if\(!wildlifeModelsLoadPromise\)wildlifeModelsLoadPromise=loadWildlifeModelsOnce\(\)/);
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);
assert.match(html,/const npcStartupPromise=coastalReferenceMode\?Promise\.resolve\(0\):startNpcHumanModels\(\)/);
assert.match(html,/if\(!requiredReady\)throw new Error\('NPC obligatorios de la isla inicial incompletos/);
assert.ok(builder.includes('fauna_schedule_replacement = """  const scheduleOptionalFauna=()=>{};"""') &&
  builder.includes("id:'fauna',label:'Fauna terrestre y gaviotas',enabled:true") &&
  builder.includes('await loadWildlifeModels();') &&
  builder.includes('if(!isPerformanceMode)await loadRiggedCoastalGulls();') &&
  builder.indexOf('await loadWildlifeModels();')<builder.indexOf('await loadRiggedCoastalGulls();') &&
  builder.indexOf('await loadRiggedCoastalGulls();')<builder.indexOf('startupAssetsReady=true;'),
  'La carga de fauna debe acabar bajo la pantalla de carga y nunca después de worldReady.');
assert.ok(builder.includes('wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"'),
  'Los tres animales terrestres deben mantenerse preparados en ambos perfiles.');
assert.match(html,/const assetUrl=urls\[index\],controller=new AbortController\(\),timeout=setTimeout\(\(\)=>controller\.abort\(\),30000\)/);
assert.doesNotMatch(html,/const warriorPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.doesNotMatch(html,/const civilianPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.ok(html.includes('const animalCount=isPerformanceMode?0:(idx===0?3:0);') &&
  builder.includes('wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"'),
  'El builder conserva los tres animales terrestres y promueve la preparación al arranque en ambos perfiles.');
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
