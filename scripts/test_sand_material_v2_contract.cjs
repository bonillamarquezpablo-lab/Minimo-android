'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

const game=fs.readFileSync('index.html','utf8');
const build=fs.readFileSync('scripts/build_site.py','utf8');
const start=game.indexOf('function makeLivingCoastalSandTexture(){');
const end=game.indexOf('const texCoastalSandNormalPbr=',start);
assert.ok(start>=0&&end>start,'The coastal sand v2 material must be created before PBR maps.');
const sand=game.slice(start,end);

assert.match(sand,/LivingCoastalSandAlbedoV2/);
assert.match(sand,/size=isPerformanceMode\?\(isConstrainedMobile\?512:768\):1024/,'The existing per-device texture budget must be preserved.');
assert.match(sand,/ctx\.fillStyle='#a4927b'/,'The v2 sand base must retain its neutral mineral beige tone.');
assert.match(sand,/repeatMark/,'All procedural marks must wrap across tile edges.');
assert.match(sand,/grainColors/,'The surface must contain irregular fine mineral grains.');
assert.match(sand,/size\*size\/64/,'The fine-grain field must remain dense at the full texture resolution.');
assert.match(sand,/size\*\.085/,'Small scattered pebbles must remain in the material.');
assert.match(sand,/repeatingWaveBands:false/,'The material must record that repeated wave bands are removed.');
assert.doesNotMatch(sand,/bezierCurveTo|wind-shaped shallow|ripple crests/i,'The former repeated ripple bands must not return.');
assert.doesNotMatch(game,/blendCc0CoastalSand|sand-color\.jpg/,'The old AmbientCG colour overlay must not overwrite the v2 colour treatment.');

assert.match(game,/new B\.Texture\('\.\/assets\/textures\/sand-normal-gl\.jpg'/,'Keep the verified tangent-space sand normal map.');
assert.match(game,/new B\.Texture\('\.\/assets\/textures\/sand-roughness\.jpg'/,'Keep the verified measured roughness map.');
assert.match(game,/M\.sand\.roughness=\.985/,'Dry sand must remain matte.');
assert.match(game,/coastalSeabedMaterial\.albedoTexture=texCoastalSand/,'The seabed must use the same v2 albedo.');
assert.match(game,/coastalSeabedMaterial\.bumpTexture=texCoastalSandNormalPbr/);
assert.match(game,/sandSampler[\s\S]*sandRoughSampler[\s\S]*sandNormalSampler/,'The animated beach shader must receive albedo, roughness and normal maps.');

assert.match(build,/'Ground060_2K-JPG_NormalGL\.jpg': "assets\/textures\/sand-normal-gl\.jpg"/);
assert.match(build,/'Ground060_2K-JPG_Roughness\.jpg': "assets\/textures\/sand-roughness\.jpg"/);
console.log('COASTAL SAND V2 MATERIAL CONTRACT OK');
