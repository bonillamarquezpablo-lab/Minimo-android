'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

const game=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
const sandStart=game.indexOf('function makeLivingCoastalSandTexture(){');
const normalStart=game.indexOf('function makeCoastalSandNormalMap(source){',sandStart);
const roughStart=game.indexOf('function makeCoastalSandRoughnessMap(source){',normalStart);
const barkStart=game.indexOf("const texBark=makePatternTexture",roughStart);
assert.ok(sandStart>=0&&normalStart>sandStart&&roughStart>normalStart&&barkStart>roughStart,
  'The complete v2 albedo, normal and roughness builders must exist in the game source.');
const albedo=game.slice(sandStart,normalStart);
const maps=game.slice(normalStart,barkStart);

assert.match(albedo,/LivingCoastalSandAlbedoV2/);
assert.ok(albedo.includes('let seed=42671;') && albedo.includes('const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}'),'The sand texture must be deterministic across captures.');
assert.match(albedo,/ctx\.fillStyle='#a4927b';ctx\.fillRect\(0,0,size,size\)/,'The sand must start from a constant mineral base without a diagonal gradient.');
assert.match(albedo,/tileable:true/);
assert.match(albedo,/repeatMark/);
assert.match(albedo,/grainColors/);
assert.match(albedo,/scattered micro-pebbles/);
assert.doesNotMatch(albedo,/bezierCurveTo|createLinearGradient|wind-shaped|ripple bands/i,
  'The material must not reintroduce directional wave bands or non-periodic gradients.');

assert.match(maps,/CoastalSandNormalV2/);
assert.match(maps,/CoastalSandRoughnessV2/);
assert.match(maps,/makeCoastalSandNormalMap\(texCoastalSand\)/);
assert.match(maps,/makeCoastalSandRoughnessMap\(texCoastalSand\)/);
assert.match(maps,/wrapU=B\.Texture\.WRAP_ADDRESSMODE/);
assert.match(maps,/wrapV=B\.Texture\.WRAP_ADDRESSMODE/);
assert.match(game,/M\.sand\.bumpTexture=texCoastalSandNormalPbr;M\.sand\.bumpTexture\.level=\.42/);
assert.match(game,/M\.sand\.roughness=\.985/);
assert.match(game,/coastalSeabedMaterial\.albedoTexture=texCoastalSand/);
assert.match(game,/coastalSeabedMaterial\.bumpTexture=texCoastalSandNormalPbr/);
assert.match(game,/function setCoastalInspectionIsland\(index\)/,'Captures must explicitly activate the V2 beach layer on each requested island.');
assert.match(game,/captureCoastalIslandOverride=index/,'The requested coastal island must remain active while the capture camera moves independently.');
assert.match(game,/const coastalTextureBindings=Object\.freeze\(\{/,'The beach shader must retain its exact sampler-to-texture mapping for inspection.');
assert.match(game,/sandSampler:texCoastalSand/);
assert.match(game,/sandRoughSampler:texCoastalSandRoughnessPbr/);
assert.match(game,/sandNormalSampler:texCoastalSandNormalPbr/);
assert.match(game,/material\.__norseCoastalTextureBindings=coastalTextureBindings/);
assert.match(game,/typeof material\?\.hasTexture==='function'/,'Live ShaderMaterial bindings must be checked through Babylon public hasTexture().');
assert.match(game,/material\.hasTexture\(albedo\)&&material\.hasTexture\(normal\)&&material\.hasTexture\(roughness\)/,'All three V2 PBR textures must still be attached to the live shader material.');
assert.match(game,/albedo===texCoastalSand&&normal===texCoastalSandNormalPbr&&roughness===texCoastalSandRoughnessPbr/,'The beach shader must be bound to the exact V2 albedo, normal and roughness textures.');
assert.doesNotMatch(game,/material\?\.getTexture\?\.\('sandSampler'\)/,'ShaderMaterial validation must not call the unavailable getTexture(name) method.');
assert.match(game,/mesh\.metadata\?\.livingBeachSurface===true/,'The active beach mesh must be the real living beach surface.');
assert.match(game,/sandRoughSampler[\s\S]*sandNormalSampler/);
assert.doesNotMatch(game,/blendCc0CoastalSand|sand-color\.jpg|sand-normal-gl\.jpg|sand-roughness\.jpg/,
  'Runtime must use the generated v2 PBR maps, not the former unrelated AmbientCG material.');

assert.match(builder,/Ground060_2K-JPG\.zip/,'Build-time legacy package extraction may remain for compatibility.');
// Focused post-fix capture marker: keep the exact Island 1 close-up A/B rerun at 24 matched views.
console.log('COASTAL SAND V2 ALBEDO + GENERATED PBR CONTRACT OK');
