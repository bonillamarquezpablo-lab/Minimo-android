'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');

const game=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
// R04: a hard radial switch can form a vertical face between adjacent ground vertices.
assert.doesNotMatch(game,/const underwaterSkirt=coastDistance>is\.r\*1\.085/,'The coastal skirt must not switch heights abruptly.');
assert.match(game,/const skirtBlend=smooth01\(\(coastDistance\/is\.r-1\.04\)\/\.045\)/,'R04 must retain a smooth submerged-skirt transition.');
assert.match(game,/analyticalHeight\+\(submergedTarget-analyticalHeight\)\*skirtBlend/,'The terrain must interpolate continuously toward the seabed.');
assert.doesNotMatch(game,/Pebbled sand albedo|const texSand=makePatternTexture/,'The unused legacy pebble-sand texture must not be generated alongside Arena V2.');
assert.match(game,/M\.sand\.diffuseTexture=texCoastalSand/,'The shared shoreline material must use the V2 albedo instead of the legacy sand texture.');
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
assert.match(maps,/makeCoastalSandNormalMap\(texCoastalSandFallback\)/);
assert.match(maps,/makeCoastalSandRoughnessMap\(texCoastalSandFallback\)/,
  'Procedural maps must remain as a safe gameplay fallback while the shipped PBR files load.');
assert.match(maps,/wrapU=B\.Texture\.WRAP_ADDRESSMODE/);
assert.match(maps,/wrapV=B\.Texture\.WRAP_ADDRESSMODE/);
assert.match(game,/M\.sand\.bumpTexture=texCoastalSandNormalPbr/);
assert.match(game,/M\.sand\.invertNormalMapY=true/);
assert.match(game,/M\.sand\.bumpTexture\.level=\.42/);
assert.match(game,/M\.sand\.roughness=\.985/);
assert.match(game,/coastalSeabedMaterial\.albedoTexture=texCoastalSand/);
assert.match(game,/coastalSeabedMaterial\.bumpTexture=texCoastalSandNormalPbr/);
assert.match(game,/coastalSeabedMaterial\.invertNormalMapY=true/);
assert.match(game,/function setCoastalInspectionIsland\(index\)/,'Captures must explicitly activate the V2 beach layer on each requested island.');
assert.match(game,/captureCoastalIslandOverride=index/,'The requested coastal island must remain active while the capture camera moves independently.');
assert.match(game,/function bindCoastalPbrShaderTextures\(material\)/,'Every shoreline shader must use the shared sampler binding helper.');
assert.match(game,/sandSampler:texCoastalSand/);
assert.match(game,/sandRoughSampler:texCoastalSandRoughnessPbr/);
assert.match(game,/sandNormalSampler:texCoastalSandNormalPbr/);
assert.match(game,/material\.__norseCoastalTextureBindings=bindings/);
assert.match(game,/material\.setTexture\('sandSampler',bindings\.sandSampler\)/);
assert.match(game,/material\.setTexture\('sandRoughSampler',bindings\.sandRoughSampler\)/);
assert.match(game,/material\.setTexture\('sandNormalSampler',bindings\.sandNormalSampler\)/);
assert.match(game,/typeof material\?\.hasTexture==='function'/,'Live ShaderMaterial bindings must be checked through Babylon public hasTexture().');
assert.match(game,/material\.hasTexture\(albedo\)&&material\.hasTexture\(normal\)&&material\.hasTexture\(roughness\)&&material\.hasTexture\(detail\)/,'The V2 PBR maps and generated V4 detail map must all be attached to the live shader material.');
assert.match(game,/roughness===texCoastalSandRoughnessPbr&&detailMapReady/,'The beach shader must validate the exact V2 PBR maps and generated V4 detail map.');
assert.match(game,/detailMapReady=detail===texCoastalSandDetail&&detail\?\.name==='CoastalSandMicroDetailV4'/,'The live V4 microdetail sampler must be the exact generated texture.');
assert.doesNotMatch(game,/material\?\.getTexture\?\.\('sandSampler'\)/,'ShaderMaterial validation must not call the unavailable getTexture(name) method.');
assert.match(game,/mesh\.metadata\?\.livingBeachSurface===true/,'The active beach mesh must be the real living beach surface.');
assert.match(game,/sandRoughSampler[\s\S]*sandNormalSampler/);
assert.match(game,/function loadCoastalPbrTexture\(url,name,gammaSpace\)/,
  'The candidate must load the shipped 2K PBR textures instead of relying on the procedural fallback.');
assert.match(game,/source:'ambientCG Ground 060 2K JPG'/);
for(const file of ['sand-color.jpg','sand-normal-gl.jpg','sand-roughness.jpg']){
  assert.ok(game.includes('./assets/textures/'+file),'Arena V2 is missing a shipped PBR map: '+file);
}
assert.match(game,/new B\.Texture\(url,scene,false,true,B\.Texture\.TRILINEAR_SAMPLINGMODE/,
  'The shipped PBR maps must be real mipmapped Babylon textures.');
assert.match(game,/texture\.gammaSpace=gammaSpace/);
assert.match(game,/size\.width<1024\|\|size\.height<1024/,
  'Low-resolution or placeholder PBR files must not be accepted.');
assert.match(game,/const coastalPbrTexturesPromise=Promise\.allSettled/);
assert.match(game,/coastalPbrTextureState\.status='ready'/);
assert.match(game,/coastalPbrTextureState\.status='error'/);
assert.match(game,/function applyCoastalPbrTexturesToScene\(\)/);
assert.match(game,/M\.sand\.diffuseTexture=texCoastalSand/);
assert.match(game,/coastalSeabedMaterial\.albedoTexture=texCoastalSand/);
assert.match(game,/bindCoastalPbrShaderTextures\(layer\.material\)/,
  'PBR maps loaded after mesh creation must also rebind already-created shoreline shaders.');
assert.match(game,/coastalPbrTextureState\.status==='ready'/);
assert.match(game,/textureMapsReady&&typeof material\?\.hasTexture==='function'/,
  'A/B capture readiness must reject fallback-only materials and verify all live PBR bindings.');
assert.match(game,/prepareCoastalPbrTextures:\(options\)=>prepareCoastalPbrTextures\(options\)/,
  'The capture runner must be able to await real PBR map readiness.');


const microDetailStart=game.indexOf('function makeCoastalSandDetailMap(){');
const microDetailEnd=game.indexOf('const coastalPbrRuntimeTargets=',microDetailStart);
assert.ok(microDetailStart>=0&&microDetailEnd>microDetailStart,
  'Arena V4 must generate a separate, inspectable microdetail map.');
const microDetail=game.slice(microDetailStart,microDetailEnd);
assert.match(microDetail,/CoastalSandMicroDetailV4/);
assert.match(microDetail,/makeGrid\(16\),makeGrid\(48\),makeGrid\(144\),makeGrid\(320\),makeGrid\(512\)/,
  'Microdetail must combine several deterministic, tileable grain scales.');
assert.match(microDetail,/broad\*\.16\+medium\*\.34\+fine\*\.28\+grit\*\.14\+grain\*\.08/,
  'The close-up sand map must prioritize visible centimetre-scale mineral grains over sub-pixel grit.');
assert.match(microDetail,/height-\.5\)\*176/);
assert.match(microDetail,/dx\*7\.8/);
assert.match(game,/detailUvA=rotateUv\(warpedXZ\*\.82/);
assert.match(game,/detailUvB=rotateUv\(warpedXZ\*\.61/);
assert.match(microDetail,/tex\.gammaSpace=false/);
assert.match(microDetail,/tex\.wrapU=B\.Texture\.WRAP_ADDRESSMODE/);
assert.match(microDetail,/tex\.wrapV=B\.Texture\.WRAP_ADDRESSMODE/);
assert.doesNotMatch(game,/M\.sand\.detailMap\.texture=texCoastalSandDetail/,
  'The buried shore foundation must not pay for a second PBR detail-map pass.');
assert.doesNotMatch(game,/coastalSeabedMaterial\.detailMap\.texture=texCoastalSandDetail/,
  'The submerged seabed must not pay for a duplicate PBR detail-map pass.');
assert.match(game,/sandDetailSampler:texCoastalSandDetail/);
assert.match(game,/material\.setTexture\('sandDetailSampler',bindings\.sandDetailSampler\)/);
assert.match(game,/samplers:\['sandSampler','sandRoughSampler','sandNormalSampler','sandDetailSampler','beachStateSampler'\]/);
const guardedDetail=game.match(/if\(detailDistance<54\.0\)\{([\s\S]*?)\n \}/);
assert.ok(guardedDetail,'The V4 shader must skip microdetail sampling outside the 54 m camera range.');
assert.match(guardedDetail[1],/texture2D\(sandDetailSampler,detailUvA\)/);
assert.match(guardedDetail[1],/texture2D\(sandDetailSampler,detailUvB\)/);
assert.match(game,/float detailDistance=length\(cameraPos-vWorldPos\),sandDetailFade=1\.0-smoothstep\(16\.0,54\.0,detailDistance\)/);
assert.match(game,/float sandDetailAlbedo=\.5,sandDetailRoughness=\.78/);
assert.match(game,/uniform sampler2D sandDetailSampler;/,'The V4 detail sampler must be declared in GLSL as well as registered with Babylon ShaderMaterial.');
assert.match(game,/dryColor\*=1\.0\+\(sandDetailAlbedo-\.5\)\*1.16\*dryDetailFade/);
assert.match(game,/sandRoughness=mix\(sandRoughness,sandDetailRoughness,\.38\*sandDetailFade\)/);
assert.match(game,/tangentNormal\.xy\+=sandDetailNormal\*1\.18\*dryDetailFade/,'The close-up sand keeps stronger visible microrelief without adding geometry or frame work.');
assert.match(game,/float humidity=clamp\(max\(wet\*\.82,wetEdge\*\.86\)\*wetSandStrength,0\.0,\.90\)/,'Wet and dry sand must have enough contrast to read clearly in gameplay.');
assert.match(game,/vec3 wetColor=dryColor\*vec3\(\.76,\.78,\.79\)\+vec3\(\.006,\.010,\.013\)/,'Wet sand must darken and cool naturally instead of barely changing tone.');
assert.match(game,/dryColor\*=1\.0\+\(sandDetailAlbedo-\.5\)\*1.16\*dryDetailFade/,'The multi-scale grain must remain visible at the close inspection distance.');
assert.match(game,/material\.setFloat\('shoreFoamStrength',\.95\)/,'Shore foam on the sand must not be excessively faint.');
assert.match(game,/normalA\.y=-normalA\.y[\s\S]*normalB\.y=-normalB\.y[\s\S]*normalC\.y=-normalC\.y/);
assert.match(game,/forceIrradianceInFragment=true/);
assert.match(game,/sandDetailFade=1\.0-smoothstep\(16\.0,54\.0,detailDistance\)/);
assert.match(game,/vec3 n=normalize\(mix\(baseNormal,mappedNormal,mix\(\.84,\.58,humidity\)\)\)/);
assert.match(game,/color\*=\.62\+\.38\*ndl/);
assert.match(game,/unrotateSandNormal\(normalA\.xy,\.31\)/,'Normal A must follow its rotated UV frame.');
assert.match(game,/unrotateSandNormal\(normalB\.xy,-\.57\)/,'Normal B must follow its rotated UV frame.');
assert.match(game,/unrotateSandNormal\(normalC\.xy,\.83\)/,'Normal C must follow its rotated UV frame.');
assert.match(game,/unrotateSandNormal\(detailNormalA,\.37\)/,'Detail normals must follow their rotated UV frames.');
assert.doesNotMatch(game,/mappedNormal,mix\(\.80,\.54,humidity\)\*sandDetailFade/,'Distance must not erase the base PBR relief.');

assert.match(builder,/Ground060_2K-JPG\.zip/,'Build-time legacy package extraction may remain for compatibility.');
assert.doesNotMatch(builder,/sand albedo|\x27sand\x27,isPerformanceMode\?\(isConstrainedMobile\?256:512\):1024,true/,
  'The build must not try to resize the deleted legacy texSand material.');
assert.match(builder,/const size=isPerformanceMode\?\(isConstrainedMobile\?512:768\):1024;/,
  'The build must retain the active V2 procedural fallback size rule.');
// Focused post-fix capture marker: keep the exact Island 1 close-up A/B rerun at 24 matched views.
console.log('COASTAL SAND V4 MULTI-SCALE GRAIN + PBR LIVE-BINDING CONTRACT OK');
