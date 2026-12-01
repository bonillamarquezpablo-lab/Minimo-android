'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
assert.match(html,/function loadWildlifeModels\(\)\s*\{\s*if\(!wildlifeModelsLoadPromise\)wildlifeModelsLoadPromise=loadWildlifeModelsOnce\(\)/);
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);
assert.match(html,/const npcStartupPromise=coastalReferenceMode\?Promise\.resolve\(0\):startNpcHumanModels\(\)/);
assert.match(html,/if\(!requiredReady\)throw new Error\('NPC obligatorios de la isla inicial incompletos/);
const readyFlag=html.indexOf('startupAssetsReady=true;');
const faunaInjection=builder.indexOf('html = html.replace(fauna_scene_marker, startup_coast_warmup_code');
assert.ok(readyFlag>=0&&faunaInjection>=0&&
  builder.includes('startup_fauna_code =')&&
  builder.includes('await loadWildlifeModels();')&&
  builder.includes('await loadRiggedCoastalGulls();')&&
  builder.includes('loadedAnimals!==3')&&builder.includes('loadedGulls!==5')&&
  builder.includes('deferred_fauna_start_at')&&builder.includes('html = html[:deferred_fauna_start_at]'),
  'The release builder must import all three terrestrial species and five gulls before the scene-ready barrier and strip the deferred importer.');
assert.match(html,/const assetUrl=urls\[index\],controller=new AbortController\(\),timeout=setTimeout\(\(\)=>controller\.abort\(\),30000\)/);
assert.doesNotMatch(html,/const warriorPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.doesNotMatch(html,/const civilianPartsToLoad=isPerformanceMode\s*\?\s*\[\]/);
assert.ok(html.includes('const animalCount=isPerformanceMode?0:(idx===0?3:0);'),'Both profiles keep the complete terrestrial fauna roster.');
assert.match(html,/function timedGlbStage\(/);
assert.match(html,/function disposeLateGlbResult\(result,model,stage\)/);
assert.match(html,/pending\.then\(result=>\{if\(timedOut\)disposeLateGlbResult\(result,model,stage\);?\},\(\)=>\{\}\)/,
  'A GLB import that resolves after its timeout must be cleaned up.');
assert.doesNotMatch(html,/RECURSO OBLIGATORIO: importación de fauna sin finalizar/,
  'A failed required wildlife load must prevent exposing a partially populated world.');
assert.match(html,/timeoutMs=60000/);
assert.match(html,/agotó el plazo de '\+timeoutMs\+' ms/);
assert.match(html,/window\.__elSinNombreGlbTimings=glbTimingRecords/);
assert.match(html,/originalFallback:true/);
console.log('OK: timed GLB stages clean up late imports; required NPC and complete fauna loads block entry.');
