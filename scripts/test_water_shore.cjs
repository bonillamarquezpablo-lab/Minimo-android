'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const buildSite=fs.readFileSync('scripts/build_site.py','utf8');

const coastalOptics=fs.readFileSync('scripts/nordic/coastal-interaction.js','utf8');
assert.match(coastalOptics,/function waterDepth\(waterlineY, seabedY\)/,
  'Optical depth must be sampled from vertical waterline-to-seabed separation, not island radius.');
assert.match(coastalOptics,/Math\.max\(0, Math\.min\(18, waterline - seabed\)\)/,
  'Physical water depth must stay clamped to the supported 18 m range.');
const opticalTintStart=coastalOptics.indexOf('function writeWaterOpticalTint(');
const opticalTintEnd=coastalOptics.indexOf('\n  function waterOpacity(',opticalTintStart);
assert.ok(opticalTintStart>=0&&opticalTintEnd>opticalTintStart,
  'The optical tint function must remain a bounded, independently auditable helper.');
const opticalTintSource=coastalOptics.slice(opticalTintStart,opticalTintEnd);
assert.match(coastalOptics,/absorptionPerMeter:Object\.freeze\(\[0\.09,0\.045,0\.02\]\)/,
  'Red absorption must remain stronger than green and blue for a naturally blue-green deep ocean.');
assert.match(coastalOptics,/volumeScatteringColor:Object\.freeze\(\[0\.52,0\.68,0\.78\]\)/,
assert.match(coastalOptics,/maxDepthMeters:18/,
  'Optical absorption must use the measured 18 m bathymetric depth limit.');
  'The volumetric scattering floor must remain non-zero in every channel so deep water cannot collapse to black.');
assert.match(opticalTintSource,/target\[offset\]\s*=/);
assert.match(opticalTintSource,/target\[offset\s*\+\s*1\]\s*=/);
assert.match(opticalTintSource,/target\[offset\s*\+\s*2\]\s*=/);
assert.doesNotMatch(opticalTintSource,/target\[offset\s*\+\s*3\]\s*=/,
  'Optical absorption must never overwrite the independent shoreline alpha channel.');
assert.match(html,/let lo=island\.r\*\.70,hi=island\.r\*1\.085,loDelta=sample\(lo\),hiDelta=sample\(hi\)/,
  'The shoreline secant must end inside the rendered terrain transition, not on the strict 1.09r boundary.');
assert.match(html,/const fallbackShorelineRadius=\(island,sample\)=>\{/,
  'A failed shoreline bracket must scan for the actual terrain/water intersection rather than return a fixed radius.');
assert.match(html,/for\(let step=1;step<=48;step\+\+\)/,
  'The fallback shoreline scan must search the full beach transition before giving up.');
assert.doesNotMatch(html,/const fallbackShorelineRadius=island=>island\.r\*1\.085/,
  'A fixed offshore foam radius must never replace a failed physical shoreline solve.');
assert.match(html,/const shallowAlpha=window\.NorseCoastalInteraction\.waterOpacity\(physicalDepth\)/,
  'Shoreline transparency must continue to come from the separate depth-opacity curve.');


const beachShaderStart=html.indexOf("B.Effect.ShadersStore.norseLivingBeachPixelShader=`");
const beachMaterialStart=html.indexOf("const material=new B.ShaderMaterial('LivingBeachSandMaterial_'",beachShaderStart);
assert.ok(beachShaderStart>=0&&beachMaterialStart>beachShaderStart,
  "The living beach fragment shader must remain a bounded, auditable source block.");
const beachShaderSource=html.slice(beachShaderStart,beachMaterialStart);
assert.doesNotMatch(beachShaderSource,/\\n/,
  "The GLSL beach shader must not contain literal escaped newline sequences; they break shader compilation.");
assert.ok(beachShaderSource.includes("separation.\n vec3 dryColor"),
  "The V5 dry sand declaration must start on its own actual GLSL line.");
assert.ok(beachShaderSource.includes("dryDetailFade;\n  color*="),
  "The final sand lighting expression must start on its own actual GLSL line.");

// Coastal reference acceptance: dark wind-driven Atlantic water and natural sand relief.
// These are material-only changes; geometry, foam simulation and quality tiers stay intact.
// The V2 sand albedo uses deterministic wrapped multiscale noise, fine grain and scattered micro-pebbles.
const sandTextureBlock=html.match(/function makeLivingCoastalSandTexture\(\)\{[\s\S]*?return tex;\n \}/);
assert.ok(sandTextureBlock,"The living coastal sand texture builder must remain a single auditable block.");
assert.match(sandTextureBlock[0],/ctx\.fillStyle='#a4927b';ctx\.fillRect\(0,0,size,size\)/,
  "The V2 sand must start from a uniform mineral base instead of a directional colour gradient.");
assert.doesNotMatch(sandTextureBlock[0],/createLinearGradient/,
  "A diagonal background gradient creates a visible repeat seam.");
assert.match(sandTextureBlock[0],/repeatMark/,
  "Every fine grain, pebble and fiber must wrap safely across all four texture edges.");
assert.match(sandTextureBlock[0],/fine mineral grains/);
assert.match(sandTextureBlock[0],/sparse pebbles/);
assert.match(sandTextureBlock[0],/repeatingWaveBands:false/);
assert.doesNotMatch(sandTextureBlock[0],/bezierCurveTo|createLinearGradient/,
  "V2 sand must not introduce directional ripple bands or non-periodic gradients.");
assert.match(sandTextureBlock[0],/tileable:true/,
  "The runtime material must report that its wrapped texture builder is active.");
assert.ok(buildSite.includes("const size=isPerformanceMode?(isConstrainedMobile?512:768):1024;"),
  "The site builder must recognize the canonical seamless sand texture source marker.");
assert.ok(buildSite.includes("const size=isPerformanceMode?(isConstrainedMobile?512:768):(highHeadroomQualityMobile?2048:1024);"),
  "The build-time high-headroom selector must promote capable phones to 2K.");
assert.match(sandTextureBlock[0],/const size=isPerformanceMode\?\(isConstrainedMobile\?512:768\):1024;/,
  "The source must retain the canonical marker for the high-headroom 2K sand tier.");

assert.ok(html.includes('const texCoastalSandFallback=makeLivingCoastalSandTexture();') &&
  html.includes('let texCoastalSand=texCoastalSandFallback;'),
  'The seamless procedural texture must remain available as a safe fallback until the shipped 2K PBR maps load.');
assert.match(html,/const coastalPbrTexturesPromise=Promise\.allSettled/);
assert.match(html,/source:'ambientCG Ground 060 2K JPG'/);
for(const file of ['sand-color.jpg','sand-normal-gl.jpg','sand-roughness.jpg']){
  assert.ok(html.includes('./assets/textures/'+file),'The live beach must load the shipped PBR map '+file);
}
assert.match(html,/seaGradient\.addColorStop\(0,'#24515a'\)/,
  'Open water must use the deep blue-green tone from the supplied reference.');
assert.match(html,/seaGradient\.addColorStop\(\.34,'#1a3e49'\)/,
  'The ocean body must retain the darker blue-green trough colour.');
assert.match(html,/seaGradient\.addColorStop\(\.72,'#163741'\)/,
  'Deep troughs must remain blue-green without collapsing to a near-black albedo.');
assert.match(html,/const OCEAN_WATER_REFRACTIVE_INDEX=1\.333,OCEAN_WATER_F0=Math\.pow\(\(OCEAN_WATER_REFRACTIVE_INDEX-1\)\/\(OCEAN_WATER_REFRACTIVE_INDEX\+1\),2\)/,
  'The water Fresnel baseline must use the 1.333 refractive index and its normal-incidence reflectance.');
assert.match(html,/M\.water\.reflectionFresnelParameters\.leftColor=new B\.Color3\(\.92,\.97,\.99\)/,
  'Reflection should approach a bright sky colour at grazing angles.');
assert.match(html,/M\.water\.reflectionFresnelParameters\.rightColor=new B\.Color3\(OCEAN_WATER_F0,OCEAN_WATER_F0,OCEAN_WATER_F0\)/,
  'Normal-incidence reflection should use the measured dielectric F0.');
assert.match(html,/M\.water\.reflectionFresnelParameters\.bias=0;M\.water\.reflectionFresnelParameters\.power=4\.4/);
assert.match(html,/if\(B\.FresnelParameters\)\{M\.water\.reflectionFresnelParameters=/,
  'Fresnel must be active in all graphics profiles.');
assert.match(html,/if\(B\.MirrorTexture&&B\.Plane&&\(!isPerformanceMode\|\|\(isTouchDevice&&!isConstrainedMobile\)\)\)\{/,
  'High-headroom mobile devices must keep filtered sky reflections in Performance without enabling the pass on constrained mobiles.');
  'The low-cost reflection Fresnel term must stay enabled in mobile performance profiles too.');
assert.doesNotMatch(html,/if\(B\.FresnelParameters&&!isPerformanceMode\)\{M\.water\.reflectionFresnelParameters=/,
  'Water reflections must not be disabled solely because the device uses the mobile performance profile.');
assert.match(html,/M\.water\.diffuseFresnelParameters\.bias=\.075/,
  'Diffuse colour shaping must not misuse the dielectric F0 parameter.');
assert.match(html,/M\.water\.emissiveColor=new B\.Color3\(\.038,\.073,\.086\)/,
  'The deep-water body must retain a small cool radiance floor.');
assert.match(html,/window\.NorseCoastalInteraction\.writeWaterOpticalTint\(physicalDepth,oceanDepthVertexColors,index,transition\)/,
  'The existing vertex-colour path must apply per-channel depth absorption without altering alpha.');
assert.match(html,/oceanOptics:\{[\s\S]{0,500}?normalIncidenceReflectance:[\s\S]{0,100}?samples:/,
  'Water diagnostics must expose the optical model, Fresnel baseline and depth samples.');
assert.match(html,/len=18\+Math\.random\(\)\*76/,
  'Water albedo must include broader irregular wind-shaped wave shoulders.');
assert.match(html,/len=24\+Math\.random\(\)\*112/,
  'Water albedo must include sparse long capillary reflections.');
assert.match(html,/windRillCrest=smoothstep\(\.57,\.91,windRill\)/,
  'Dry beach relief must preserve broken wind-ripple crests.');
assert.match(html,/windRillTrough=1\.0-smoothstep\(\.08,\.43,windRill\)/,
  'Dry beach relief must preserve soft ripple troughs.');
assert.match(html,/vec3 wetColor=dryColor\*vec3\(\.76,\.78,\.79\)/,
  'The wet sand must remain naturally darker than dry sand.');
assert.match(html,/function makeCoastalSandNormalMap\(source\)/,
  'V2 sand must generate a matching normal map from its own albedo.');
assert.match(html,/const texCoastalSandNormalFallback=makeCoastalSandNormalMap\(texCoastalSandFallback\)/,
  'The procedural fallback must retain a matching generated normal map.');
assert.match(html,/let texCoastalSandNormalPbr=texCoastalSandNormalFallback/);
assert.match(html,/function makeCoastalSandRoughnessMap\(source\)/,
  'V2 sand must generate its own matte roughness map.');
assert.match(html,/const texCoastalSandRoughnessFallback=makeCoastalSandRoughnessMap\(texCoastalSandFallback\)/,
  'The procedural fallback must retain a matching generated roughness map.');
assert.match(html,/let texCoastalSandRoughnessPbr=texCoastalSandRoughnessFallback/);
assert.match(html,/function applyCoastalPbrTexturesToScene\(\)/);
assert.match(html,/bindCoastalPbrShaderTextures\(layer\.material\)/,
  'The downloaded PBR maps must replace the fallback on existing beach shaders.');
assert.match(html,/washMaterial\.bumpTexture=M\.water\.bumpTexture\|\|albedoNormalWater/,
  'The existing animated water-film normal detail must remain enabled.');
assert.match(html,/updateOceanDepthGradient\(\)/);
assert.match(html,/const physicalDepth=window\.NorseCoastalInteraction\.waterDepth\(waterlineY,seabedY\)/,
  "Ocean vertex alpha must be derived from the vertical gap between sea level and the rendered seabed, not a radial island-distance mask.");
assert.doesNotMatch(html,/Math\.max\(depth,bathymetry\)/,
  "Do not rebuild the old radial alpha oval from a distance proxy.");
assert.match(html,/secondAbsDistance=Infinity,secondIsland=null,secondRadialDistance=0/,
  "Ocean depth must retain the second-nearest shoreline for a continuous offshore transition.");
assert.match(html,/else if\(shoreDistance<secondAbsDistance\)/,
  "The depth sampler must identify both closest island coastlines.");
assert.match(html,/nearestRadialDistance>nearestIsland\.r\*1\.085&&secondRadialDistance>secondIsland\.r\*1\.085/,
  "Shoreline blending must remain offshore and must not tint land as water.");
assert.match(html,/const secondaryWeight=\.5\*\(1-smooth01\(coastDistanceGap\/24\)\)/,
  "The two offshore depth profiles must blend smoothly over their 24 m nearest-coast transition.");
assert.match(html,/profileDepth=profileDepth\*\(1-secondaryWeight\)\+secondaryProfileDepth\*secondaryWeight/,
  "The water tint and alpha must share the blended depth profile.");
assert.match(html,/oceanDepthSettings\.transitionMeters/);
assert.match(html,/uniform float beachTime/);
assert.match(html,/shoreFoamStrength/);
assert.doesNotMatch(html,/shoreSheetStrength/);
assert.doesNotMatch(html,/float sheetFront=/);
assert.match(html,/float wrackZone=/);
assert.match(html,/float wrackFragments=/);
assert.match(html,/function createWaterShoreDebugPanel\(\)/);
assert.match(html,/MODO EXAGERADO/);
assert.match(html,/window\.__elSinNombreWaterDebug=/);
assert.match(html,/oceanDepthVertexColors\[index\+3\]=Math\.max\(0,Math\.min\(1,shallowAlpha\*shoreOpacity\)\)/);
assert.match(html,/function tideOffsetAt/);
assert.match(html,/tideButton\('MAREA ALTA',\.28\)/);
assert.match(html,/tideButton\('MAREA BAJA',-\.28\)/);
assert.match(html,/function getWaterCoastDiagnostics\(\)/);
for(const metric of ["foamActiveSegments","foamSegmentCapacity","foamValidIntersections","foamMaxOffshoreDistanceMeters","foamVerticesOutsideBand","foamUpdateLastMs","foamBackwashActiveColumns","foamBackwashPeakVelocityMetersPerSecond"]) {
 assert.ok(html.includes(metric), `Missing coastal resaca diagnostic: ${metric}`);
}
assert.ok(html.includes('tidalFoamLastUpdateMs=performance.now()-foamWorkStarted'));
assert.match(html,/Resaca: .*foamActiveSegments/);
assert.match(html,/async function buildTidalFoam\(island,index,generation=tidalFoamBuildGeneration\)/,"The full-density shore breaker must be built cooperatively without changing its mesh budget.");
assert.match(html,/async function computeTidalFoamNormals\(positions,indices,generation\)/,"The coast normal field must be built in cancellable frame-sized slices.");
assert.match(html,/await yieldTidalFoamBuildFrame\(\)/,"Coastal mesh generation must yield to the render loop.");
assert.match(html,/let tidalFoamBuildGeneration=0,tidalFoamBuildPromise=null/,"A single generation-aware coastal build must prevent stale or duplicate foam meshes.");
assert.match(buildSite,/await runCoastStage\('syncActiveTidalFoamIsland'/,"Startup must await the cooperative coastal mesh before publishing worldReady.");
assert.match(html,/FOAM_TERRAIN_PROFILE_ROWS=41/,"The active coast must precompute a sub-metre terrain profile without reducing geometry density.");
assert.match(html,/function sampleTidalFoamTerrainProfile\(foam,col,radius\)/,"Animated coast layers must interpolate cached terrain heights.");
assert.match(html,/function cachedShorelineFoamRadius\(foam,col,t=oceanTime\)/,"The moving shoreline solver must reuse cached terrain heights.");
assert.match(html,/const terrainY=renderedTerrainSurfaceAt\(x,z\);\s*return terrainY-coastalWaterHeight\(x,z,t\);/,
  "The initial foam shoreline must intersect the actual rendered GroundMesh with the coastal water surface.");
assert.match(html,/terrainProfile\[col\*FOAM_TERRAIN_PROFILE_ROWS\+profileRow\]=renderedTerrainSurfaceAt\(profileX,profileZ\)-terrainDeformationAt\(index,profileX,profileZ\)/,
  "Cached animated shoreline heights must be sampled from the rendered terrain, excluding transient deformation.");
assert.match(html,/return renderedTerrainSurfaceAt\(x,z\)-terrainDeformationAt\(foam\.index,x,z\)/,
  "Out-of-cache shoreline samples must fall back to the same rendered terrain profile.");
assert.match(html,/const waterY=coastalWaterHeight\(x,z,oceanTime\)/,
  "The seam diagnostic must compare against the same capped coastal water surface used by the shoreline solver.");
assert.match(html,/const waveBodyOffsets=\[-2\.65,-2\.05,-1\.48,-1\.02,-\.66,-\.34,-\.08,\.18,\.48,\.86,1\.34,1\.92,2\.55\]/,"The shoreline wave must have a multi-row 3D cross-section, not a single animated line.");
assert.match(html,/VolumetricShoreBreaker_/,"The coast must create a separate volumetric wave body.");
assert.match(html,/const lift=\(\.025\+\.22\*crest\+\.065\*rearShoulder\)/,"The wave body must retain a natural raised crest and rear shoulder with reduced artificial bulging.");
assert.match(html,/const breakerTravel=\.24\*Math\.sin\(oceanTime\*1\.08/,"The breaker remains inside the foam run-up corridor.");
assert.match(html,/retreatResidue=new Float32Array\(segments\+1\),backwashVelocity=new Float32Array\(segments\+1\)/,"Each shoreline segment must track its backwash velocity.");
assert.match(html,/const measuredBackwashVelocity=Number\.isFinite\(previousShore\)\?retreat\/Math\.max\(\.001,foamElapsed\):0/,"Backwash must be measured from seaward shoreline movement per second.");
assert.match(html,/const shorelineBandFade=smooth01\(\(radialOffsetFromShore\+1\.50\)\/\.18\)\*\(1-smooth01\(\(radialOffsetFromShore-\.58\)\/\.22\)\)/,"Visible foam must fade at the shoreline-band edge.");
assert.match(html,/const trailingFoam=residual\*washTrailingProfile\[vertex\]\*\(\.18\+\.30\*backwashStrength\)\*exposedSandContact/,"Backwash strength must control exposed-sand residual foam.");
assert.match(html,/physicalBackwashVelocity:\{implemented:true,unit:'m\/s'/,"The coast must report measured backwash speed in metres per second.");
assert.match(html,/await computeTidalFoamNormals\(waveBodyPositions,waveBodyIndices,generation\)/,"The volumetric wave must receive a smooth, incrementally computed initial normal field.");
const tidalFoamStart=html.indexOf("async function buildTidalFoam(island,index,generation=tidalFoamBuildGeneration)");
const tidalFoamEnd=html.indexOf("let activeTidalFoamIslandIndex=-2;",tidalFoamStart);
assert.ok(tidalFoamStart>=0&&tidalFoamEnd>tidalFoamStart,"The asynchronous coastal builder must have an explicit, auditable scope.");
assert.doesNotMatch(html.slice(tidalFoamStart,tidalFoamEnd),/B\.VertexData\.ComputeNormals\(/,"Startup geometry must not invoke unbounded synchronous Babylon normal calculation.");
assert.match(html,/B\.VertexData\.ComputeNormals\(waveBodyPositions,waveBodyIndices,waveBodyNormals\)/,"The existing throttled runtime normal refresh must remain enabled after startup.");
assert.match(html,/foam.waveBodyNormalRefreshCounter>=\(isTouchDevice\?4:2\)/,"Moving breaker normals are refreshed at a throttled cadence instead of remaining frozen.");
assert.match(html,/for\(const foam of tidalFoamMeshes\)/);
const animateStart=html.indexOf("function animateWater(dt)");
const animateEnd=html.indexOf("function rand(a,b)",animateStart);
const animateBody=html.slice(animateStart,animateEnd);
assert.match(animateBody,/foamDue=!tidalFoamWorkPending&&tidalFoamAccumulator>=TIDAL_FOAM_UPDATE_STEP/);
assert.match(animateBody,/const foamWorkDue=tidalFoamWorkPending,foamElapsed=foamWorkDue\?tidalFoamWorkElapsed:0/);
assert.match(animateBody,/foam._norseUpdateColumn/);
assert.match(animateBody,/performance\.now\(\)-foamWorkStarted>=TIDAL_FOAM_WORK_SLICE_MS/);
assert.match(animateBody,/if\(foamWorkComplete\)\{tidalFoamWorkPending=false;tidalFoamWorkElapsed=0;\}/);
assert.match(animateBody,/const terrainY=sampleTidalFoamTerrainProfile\(foam,col,radius\)\+terrainDeformationAt\(index,x,z\),water=Math\.min\(waterCap,shoreWater\+waterSlope\*radial\)/,"Animated breaker vertices must reuse precomputed terrain, not recalculate the full island heightfield.");
assert.match(animateBody,/const terrainY=sampleRadialProfile\(waveBodyOffsets,waveBodyTerrainSamples,profileOffset\),water=sampleRadialProfile\(waveBodyOffsets,waveBodyWaterSamples,profileOffset\)/,"Foam and wash must reuse the sampled radial terrain/water profile instead of resampling the heightfield for every vertex.");
assert.match(animateBody,/const dryFoamResidue=terrainY<=\(Number\(ground\.position\.y\)\|\|0\)\+\.42/,"Dry foam residue must compare the numeric terrain height against sea level.");
assert.match(animateBody,/waveBodyTerrainSamples\[waveRow\]=terrainY;waveBodyWaterSamples\[waveRow\]=water;/,"The volumetric wave must provide its radial samples to the foam and wash layers.");
assert.match(html,/function sampleRadialProfile\(offsets,values,target\)/,"The coastline must interpolate a shared radial profile without lowering mesh density.");
assert.match(animateBody,/const shoreWater=coastalWaterHeight\(shoreX,shoreZ,oceanTime\),waterSlope=/,"The breaker should derive a directional water-height gradient once per angular column.");
assert.doesNotMatch(animateBody,/foamPattern\[vertex\]=/,"Foam breakup noise must be baked once and reused during animation.");
assert.doesNotMatch(animateBody,/updateVerticesData\(B\.VertexBuffer\.UVKind/,"World-aligned UVs should travel with the moving water sheets without redundant per-update GPU uploads.");
assert.match(animateBody,/const lift=\(\.025\+\.22\*crest\+\.065\*rearShoulder\)/,"The breaker should form a lower, less balloon-like lip while retaining its full geometry.");
assert.match(html,/waveBodyMaterial\.diffuseColor=new B\.Color3\(\.48,\.68,\.72\)/,"The breaker body should read as a translucent teal ridge against the darker sea.");
assert.match(animateBody,/const foamWaterDepth=water-terrainY,foamSubmerged=smooth01\(\(foamWaterDepth-.004\)\/\.065\),foamShoreContact=smooth01\(\(foamWaterDepth\+\.18\)\/\.12\)\*\(1-smooth01\(\(foamWaterDepth-.18\)\/\.18\)\)/,"Foam contact must respond across the shallow signed water/wet-sand band.");
assert.match(animateBody,/if\(detailDue\)refreshWaterDetailRegion\(\)/);
assert.match(animateBody,/Math\.exp\(-foamElapsed\/3\.4\)/);
assert.doesNotMatch(animateBody,/Math\.exp\(-dt\/3\.4\)/);
assert.match(animateBody,/if\(!farDue&&!detailDue&&!foamWorkDue\)return;[\s\S]*?if\(foamWorkDue\)\{[\s\S]*?for\(const foam of tidalFoamMeshes\)/);
assert.match(html,/BEACH_WORK_BUDGET_MS=isTouchDevice\?1\.5:2\.0/);
assert.ok(buildSite.includes('coast_budget_marker = "BEACH_WORK_BUDGET_MS=isTouchDevice?1.5:2.0"') &&
  buildSite.includes('coast_budget_replacement = "BEACH_WORK_BUDGET_MS=isTouchDevice?0.75:1.4"'),
  "The release builder must lower mobile coast CPU slice time without changing source geometry.");
assert.match(html,/BEACH_CELL_BUDGET_MS=BEACH_WORK_BUDGET_MS\*\.68/);
assert.match(html,/TIDAL_FOAM_UPDATE_STEP=isTouchDevice\?\(isPerformanceMode\?1\/18:1\/15\):1\/30/);
assert.match(html,/for\(let step=0;step<5;step\+\+\)/);
assert.match(html,/const span=hi-lo,secant=lo\+span\*loDelta\/\(loDelta-hiDelta\),guard=span\*\.04/);
assert.doesNotMatch(html,/performance\.now\(\)-sliceStarted<2\.65|performance\.now\(\)-sliceStarted<3\.55/);
assert.match(html,/function scheduleBeachWorkChunk\(\)\{if\(beachWorkScheduled\|\|!beachWorkLayer\)return;beachWorkScheduled=true;\}/);
assert.match(html,/if\(beachWorkScheduled\)processBeachWorkChunk\(\)/);
assert.match(html,/startupTimeline:getStartupTimelineSnapshot\(\)/);
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/);

assert.doesNotMatch(html,/vec3 n=normalize\(vNormalW\).*\n float wetHighlight[\s\S]*\n color\+=vec3\([^\n]+\);\n vec3 n=normalize\(vNormalW\)/);
assert.ok(html.includes("const segments=isPerformanceMode?(isConstrainedMobile?112:160):Math.max(512,Math.min(2048,Math.ceil(Math.PI*2*island.r/.30)));"),"Quality shore breaker must use approximately 30 cm coastal segments");
assert.ok(html.includes("const subdivisions=Math.min(360,Math.max(112,Math.ceil(is.r*2/(isTouchDevice?.42:.36))));"),"All island coasts must keep sub-0.42 m heightfield sampling");
assert.ok(html.includes("(terrainValueNoise(x*.12+17.2,z*.12-8.4)-.5)*.008+Math.sin(x*.17+z*.11)*.0018+(terrainValueNoise(x*.44+3.7,z*.44-8.1)-.5)*.002"),"Coast noise must be softened and contain no large radial teeth");
assert.match(html,/float humidity=clamp\(max\(wet\*\.82,wetEdge\*\.86\)\*wetSandStrength,0\.0,\.90\)/,"Wet sand should blend dynamically without a dark ring.");
assert.match(html,/color=mix\(color,wrackTint,wrackZone\*wrackFragments\*\.045\)/,"Wrack must remain sparse and fragmented.");
assert.match(html,/washMaterial\.emissiveColor=new B\.Color3\(0,0,0\)/,"The intertidal water film must not glow cyan or cast colored haze.");
assert.match(html,/M\.water\.needDepthPrePass=false;M\.water\.disableDepthWrite=true;/,"Transparent water must not write an opaque shoreline depth pre-pass.");
assert.match(html,/washData\.uvs=washUvs/,"The advancing water film must have world-aligned UVs for the shared ocean normal map.");
assert.match(html,/washUvs\[uv\]=x\/24\+\.5;washUvs\[uv\+1\]=z\/24\+\.5;/,"The swash normal map must be sampled at beach scale rather than stretched across the world.");
assert.doesNotMatch(html.slice(html.indexOf("function animateWater(dt)"),html.indexOf("function rand(a,b)")),/washMesh\.updateVerticesData\(B\.VertexBuffer\.UVKind,washUvs,false,false\)/,"Film UVs are static in the water-sheet coordinate frame and need no redundant upload.");
assert.match(html,/washMesh,washPositions,washUvs,washColors,washPattern,washLeadingCellular,washTrailingProfile,washFilmCoverage,washLipProfile,washFractions,washRows,washDiagnosticDepths\}\);/,"The moving film UV buffer and its cached static fields must be retained in the active coast state.");
assert.match(html,/washMesh,washPositions,washColors,washPattern,washLeadingCellular,washTrailingProfile,washFilmCoverage,washLipProfile,washFractions,washRows,washDiagnosticDepths\}=foam/,"The moving film update loop must unpack its optional diagnostic depth array.");
assert.match(html,/const shallowWashContact=smooth01\(\(waterDepth\+\.12\)\/\.12\)\*\(1-smooth01\(\(waterDepth-\.24\)\/\.28\)\)/,"The advancing sheet must be visible through the shallow-water band.");
assert.match(html,/const exposedSandContact=1-smooth01\(\(waterDepth\+\.018\)\/\.12\)/,"Retreat foam must remain on exposed wet sand.");
assert.ok(html.includes("const trailingFoam=residual*washTrailingProfile[vertex]*(.18+.30*backwashStrength)*exposedSandContact"),"Retreat foam must follow the measured backwash while remaining on exposed wet sand.");
assert.ok(html.includes("const crossBreakerPhase=(foamWaveX*.31-foamWaveZ)*.041+oceanTime*.79+angle*1.2;"),"A smaller cross swell must break up the single-direction shoreline crest.");
assert.ok(html.includes("const foamWaveCrest=smooth01(primaryBreakerCrest*.78+crossBreakerCrest*.22);"),"The breaker must blend two travelling wave directions.");
assert.match(html,/const lace=\.18\+\.82\*smooth01\(\(foamPattern\[vertex\]-\.20\)\/\.40\)/,"The shoreline foam must retain a small visible base even when the cellular noise falls below its threshold.");
assert.ok(html.includes("const whitewater=breakStrength*leadingCellular*.92*shallowWashContact;"),"Whitewater must retain a clear, broken white crest.");
assert.ok(html.includes("washLeadingCellular[vertex]=Math.exp(-Math.pow((washFractions[row]-.16)/.14,2))*(.22+.78*cellular);"),"The breaking crest must be placed at the shoreline edge, not far inland where the water-depth mask suppresses it.");
assert.ok(html.includes("const foamWaterDepth=water-terrainY,foamSubmerged=smooth01((foamWaterDepth-.004)/.065),foamShoreContact=smooth01((foamWaterDepth+.18)/.12)*(1-smooth01((foamWaterDepth-.18)/.18));"),"Foam must be visible across the signed water-to-wet-sand contact band.");
assert.ok(html.includes("const shallowWashContact=smooth01((waterDepth+.12)/.12)*(1-smooth01((waterDepth-.24)/.28));"),"The moving whitewater crest must remain visible as it reaches the landward edge.");
assert.ok(html.includes("const alpha=Math.min(.80,filmAlpha+whitewater*.76+trailingFoam*.70);"),"Foam must remain readable over the water film.");
assert.ok(html.includes("vec3 wetColor=dryColor*vec3(.76,.78,.79)+vec3(.006,.010,.013);"),"Wet sand must darken naturally when saturated.");
assert.ok(html.includes("roughness=mix(max(.72,sandRoughness),.25,humidity);"),"Wet sand must retain broad, soft highlights instead of plastic gloss.");
assert.match(html,/mesh\.receiveShadows=false;mesh\.castShadows=false;mesh\.hasVertexAlpha=true/,"The auxiliary wet-sand layer must not introduce hard shadow bands.");
assert.match(html,/washMaterial\.bumpTexture=M\.water\.bumpTexture\|\|albedoNormalWater/,"The moving sheet must use animated ocean normals.");
assert.match(html,/washMaterial\.diffuseFresnelParameters/,"The water film must have a grazing-angle Fresnel response.");
assert.match(html,/washMaterial\.opacityFresnelParameters/,"The water film must keep a controlled transparent edge.");
assert.match(html,/const cellular=Math\.pow\(smooth01\(\(washPattern\[vertex\]-\.34\)\/\.54\),2\.0\)/,"Whitewater must break into irregular foam patches.");
assert.match(html,/const filmAlpha=filmCoverage\*\(\.22\+\.40\*breakStrength\)\*flowPulse\*filmStrength\*shallowWashContact/,"The advancing film must stay visible in the intertidal shallow-water band.");
assert.match(html,/const lace=smooth01\(\(foamPattern\[vertex\]-.20\)\/\.40\)/,"The white crest must break into visible foam cells.");
assert.match(html,/angleValues=new Float32Array\(cols\),angleCos=new Float32Array\(cols\),angleSin=new Float32Array\(cols\)/);
assert.match(html,/angle=angleValues\[col\],cs=angleCos\[col\],sn=angleSin\[col\]/);
assert.match(html,/foamUvs=new Float32Array/);
assert.match(html,/data\.uvs=foamUvs/);
assert.match(html,/material\.bumpTexture=M\.water\.bumpTexture\|\|albedoNormalWater/);
assert.doesNotMatch(html.slice(html.indexOf("function animateWater(dt)"),html.indexOf("function rand(a,b)")),/foam\.mesh\.updateVerticesData\(B\.VertexBuffer\.UVKind,foamUvs,false,false\)/,"Foam UVs are baked and move with the animated sheet.");
assert.match(html,/colors,foamPattern,angleValues,angleCos,angleSin,index,waveBodyMesh/,"Cached shoreline directions and volumetric wave storage must be retained in the active coast state.");
assert.match(html,/tidalFoamMeshes\.push\(\{mesh,positions,foamUvs,colors,foamPattern/,"Breaker UVs must be retained by the active coast mesh.");
assert.match(html,/foamBreakStrength\*\.82/);
assert.match(html,/const radialOffsets=isPerformanceMode\?\[-\.62,-\.30,0,\.30,\.62\]:\[-1\.05,-\.82,-\.59,-\.36,-\.13,\.10,\.22,\.34,\.45,\.53,\.60\]/);
assert.match(html,/washColors\[color\]=\.72\*\(1-whiteMix\)\+\.97\*whiteMix/,"The intertidal film must remain neutral and foam must fade toward white.");

assert.match(html,/window\.NorseCoastalInteraction\.filmSurfaceHeight\(terrainY,water,filmWave\)/,"The advancing film must sit above the sand/water interface using the shared terrain sample.");
assert.match(html,/washFilmCoverage\[vertex\]=window\.NorseCoastalInteraction\.filmCoverage\(washFractions\[row\],washPattern\[vertex\]\)/,"The advancing film must preserve its edge breakup while caching its static coverage once.");
assert.match(html,/const underwaterSkirtClearanceMeters=\.035/,"The non-walkable island terrain skirt must sit below the sandy seabed.");
assert.match(html,/underwaterSkirt\?Math\.min\(analyticalHeight,seabedY-underwaterSkirtClearanceMeters\):analyticalHeight/,"Only submerged vertices beyond the shoreline may be lowered below the separate seabed mesh.");
assert.match(html,/norseUnderwaterSkirtBelowSeabed:true/,"Runtime island metadata must identify the buried terrain skirt.");
assert.match(html,/function buildCoastalSeabed\(island,index\)/,"Each island must have an independent sandy seabed mesh.");
assert.match(html,/coastalSeabedMaterial\.bumpTexture=texCoastalSandNormalPbr/,"The seabed must have its own normal-mapped sand material.");
assert.match(html,/norseSubmergedSandyBottom:true/,"The seabed must be identifiable in scene metadata.");
assert.match(html,/const innerRatio=1\.075,outerRatio=1\.92/,"The seabed must extend beyond the old abrupt 1.46-radius edge.");
assert.match(html,/const deepFade=smooth01\(\(t-\.38\)\/\.62\)/,"The exposed seabed must fade into a deep-water tone before its outer edge.");
assert.match(html,/window\.NorseCoastalInteraction\.waterOpacity\(physicalDepth\)/,"Shallow water must reveal the separate sand bottom without disappearing.");
assert.match(html,/return window\.NorseCoastalInteraction\.seabedHeight\(d,is\.r,-2\.9\)/,"The old island heightfield must follow the same underwater depth profile.");
assert.doesNotMatch(html,/const shallowAlpha=\(bathymetry<=0&&depth<=0\)/,"The old near-transparent water rule must be removed.");
assert.doesNotMatch(html,/color=mix\(color,whitewater,swashMask\*\.56\)/,"Moving waves must not be painted onto the sand shader.");
assert.match(html,/const runup=\.28\+\.82\*Math\.pow\(waveCrest,1\.15\)/,"The foam run-up width must remain physically contained.");
assert.match(html,/function clamp01\(value\)\{return Math\.max\(0,Math\.min\(1,Number\(value\)\|\|0\)\);\}/,"Ground deformation must have an in-scope clamp helper.");
assert.match(html,/function createWaterShoreDebugPanel\(\)/);
for(const label of ['Arena seca · grano','Arena húmeda · intensidad','Orilla · suavizado','Lámina de agua · avance','Agua poco profunda · opacidad','Olas · cresta y luz','Espuma · rotura','Huellas · profundidad']) assert.ok(html.includes(label),`Missing beach debug slider: ${label}`);
assert.ok(html.includes('./scripts/nordic/coastal-interaction.js'),"The coastal physics helper must load before the game.");
assert.ok(html.indexOf('updateOceanDepthGradient();',html.indexOf('function smooth01'))>html.indexOf('const terrainHashCache='),'Bathymetry must initialize after terrain noise dependencies.');
assert.ok(html.includes("applyTexture(M.water,texWater,17.5);"),"Water albedo must show readable smaller-scale surface detail.");
assert.ok(html.includes("oceanWaveNormal.uScale=8.25;oceanWaveNormal.vScale=11.4;oceanWaveNormal.wAng=.4014257279586958;M.water.bumpTexture=oceanWaveNormal;M.water.bumpTexture.level=.48;"),"Quality water normals must retain fine ripples with non-commensurate world scales and rotation.");
assert.match(html,/const size=512,tau=Math\.PI\*2,tex=new B\.DynamicTexture\('LayeredOceanWaveNormal'/,"Quality ocean normals must use a power-of-two mipmapped texture.");
assert.match(html,/const bathymetry=nearestIsland\?Math\.max\(0,-terrainHeightOnIsland\(nearestIsland,x,z\)\):18/,"Nearshore water opacity must follow the irregular terrain/seabed profile.");
assert.match(html,/const farBlend=nearestIsland\?smooth01\(\(nearestRadialRatio-1\.46\)\/\.50\):1/,"Only the far-offshore continuation may use a broad radial depth blend.");
assert.ok(html.includes(".020*Math.sin(67*warpU+41*warpW)"),"Water normals must retain high-frequency cross-directional micro ripples.");
assert.match(html,/new B\.DynamicTexture\('LayeredOceanWaveNormal',\{width:size,height:size\},scene,true\)/,"Ocean normal mipmaps must be generated to prevent tiled high-frequency aliasing.");
assert.match(html,/rotatedU=2\*warpU\+warpW,rotatedW=-warpU\+2\*warpW/,"The ocean normal field must include a tileable second direction that breaks the repeating grid.");
assert.match(html,/tertiaryU=3\*warpU-2\*warpW,tertiaryW=2\*warpU\+3\*warpW/,"The ocean normal field must contain a third independent tileable wave direction.");
assert.match(html,/return primary\*\.66\+secondary\*\.22\+tertiary\*\.12/,"The three directional normal spectra must blend while retaining the main fine-wave field.");
assert.match(html,/Object\.freeze\(\{x:-\.044,z:\.081,frequency:\.54,amplitude:\.085\}\)/,"The open ocean must carry a medium-scale travelling swell between long swell and fine detail.");
assert.match(html,/Object\.freeze\(\{x:\.088,z:\.052,frequency:-\.93,amplitude:\.052\}\)/,"A second cross-directional medium swell must break up parallel bands.");
assert.match(html,/function waterWaveCompressionJacobianAtVertex\(vertex,w3,w4\)/,"Open-sea whitecaps must respond to a Gerstner-style compression estimate.");
assert.match(html,/const oceanWhitecapCoverage=new Float32Array\(waterBase\.length\/3\),oceanWhitecapLastUpdate=new Float32Array\(waterBase\.length\/3\)\.fill\(-1\)/,"Whitecap persistence must be stored per world-anchored ocean vertex.");
assert.match(html,/const whitecapRetention=Math\.exp\(-Math\.min\(8,whitecapAge\)\/1\.85\)/,"Whitecaps must erode gradually instead of flashing on and off.");
assert.match(html,/const foamTarget=compressionMask\*crestMask\*breakup\*offshoreFade/,"Whitecaps must depend on compression, crest energy, breakup and offshore fade.");
assert.match(html,/oceanDepthVertexColors\[colorOffset\+2\]=baseBlue\+\(1-baseBlue\)\*whitecapMix/,"Whitecaps must lighten existing water RGB instead of adding another mesh.");
assert.match(html,/Alpha at colorOffset\+3 remains exclusively controlled by bathymetric depth/,"Whitecaps must not overwrite water depth transparency.");
assert.match(html,/oceanWhitecaps:\{algorithm:'gerstner-compression-jacobian-with-erosion'/,"The Inspector must expose active whitecap coverage and compression diagnostics.");
assert.ok(html.includes("M.water.specularColor=reducedWaterProfile?new B.Color3(.24,.34,.38):new B.Color3(.70,.82,.88);M.water.specularPower=reducedWaterProfile?34:52;"),"Quality water must retain visible but restrained specular highlights.");
assert.ok(html.includes("M.water.diffuseFresnelParameters.power=2.3;"),"Grazing-angle water highlights must become more legible.");
assert.match(html,/const livingBeachLayers=new Array\(land.length\)/,"Beach shader/state arrays must be indexed by island and lazy.");
assert.doesNotMatch(html,/land\.forEach\(buildLivingBeachLayer\)/,"Do not allocate high-resolution beach materials and state textures for all thirteen islands at startup.");
assert.doesNotMatch(html,/buildCoastalSeabed\(is,i\);/,"Do not allocate thirteen high-resolution seabed meshes at startup.");
assert.match(html,/coastalSeabedMeshes\[index\]=mesh/,"Seabeds must be stored by island for lazy creation.");
assert.match(html,/livingBeachLayers\[index\]=\{mesh,material,island,index/,"Only the requested island receives a living beach layer.");
assert.match(html,/function ensureActiveCoastalIslandSystems\(index\)/,"The active island must construct its beach and seabed on demand.");
assert.match(html,/function disposeActiveCoastalIslandSystems\(index\)/,"Leaving an island must release its old beach and seabed resources.");
assert.match(html,/if\(previousIndex>=0&&previousIndex!==nextIndex\)disposeActiveCoastalIslandSystems\(previousIndex\)/,"Switching islands must dispose inactive coastal resources.");
assert.match(html,/if\(nextIndex>=0\)ensureActiveCoastalIslandSystems\(nextIndex\)/,"Only the current island should allocate coastal resources.");
assert.match(html,/const nextIndex=activeBeachIslandIndex;/,"The breaker must use the same single active-island selection as the beach.");
assert.match(html,/const waterDepth=water-terrainY,waterContact=smooth01\(\(waterDepth-\.002\)\/\.08\)/,"The wave body must reuse its sampled coastal water and terrain height.");
assert.match(html,/waveBodyPositions\[offset\+1\]=waterDepth>0\?water\+\.018\+lift:terrainY-\.045/,"Dry terrain must occlude the volumetric wave instead of lifting it above mountains.");
assert.match(html,/const foamTerrainContact=Math\.max\(foamSubmerged,foamShoreContact,dryFoamResidue\)/,"Foam residue must fade with actual terrain/water separation.");
assert.match(animateBody,/foam.waveBodyNormalRefreshCounter\+\+;/,"The moving wave must count its normal refresh cadence.");
assert.match(animateBody,/if\(foam.waveBodyNormalRefreshCounter>=\(isTouchDevice\?4:2\)\)/,"The wave normals must refresh at a throttled cadence on touch devices and desktop.");
assert.match(html,/if\(beachWorkLayer&&beachWorkLayer\.index!==activeBeachIslandIndex\)/,"Pending beach-state work must be cancelled when the player changes island.");
assert.match(html,/function coastalWaterHeight\(x,z,t=oceanTime\).*meanSeaLevel\+\.38/,"The shoreline water must stop at sea level plus a short physical run-up margin.");
assert.match(html,/return terrainY-coastalWaterHeight\(x,z,t\);/,"The shoreline intersection must use capped coastal water, not an offshore crest on a hill.");
assert.match(html,/waveBodyMesh\.renderingGroupId=0/,"The translucent breaker must share the terrain depth buffer.");
assert.match(html,/material\.useVertexColors=true;material\.useVertexAlpha=true;material\.backFaceCulling=true;/,"Shore foam must cull back faces to avoid alpha-blended front/back interference.");
assert.match(html,/waveBodyMaterial\.useVertexColors=true;waveBodyMaterial\.useVertexAlpha=true;waveBodyMaterial\.backFaceCulling=true;/,"The volumetric breaker must cull back faces.");
assert.match(html,/washMaterial\.useVertexColors=true;washMaterial\.useVertexAlpha=true;washMaterial\.backFaceCulling=true;/,"The advancing water film must cull back faces.");
assert.match(html,/waveBodyMesh\.alphaIndex=10/,"The translucent breaker body must render before the advancing sheet.");
assert.match(html,/washMesh\.alphaIndex=20/,"The advancing sheet must render before the white foam.");
assert.match(html,/mesh\.alphaIndex=30/,"The white foam must render above the water film.");
assert.match(animateBody,/foamCrestSurge=\.035\*Math\.sin/,"The foam front must advance with a small world-space travelling displacement.");
assert.match(animateBody,/foamDrift=\.68\+\.20/,"The foam lace must advect over time instead of remaining a static shoreline texture.");
assert.match(animateBody,/shoreSwell=Math\.sin\(flowAxis\*\.56-oceanTime\*\.92\)/,"The shallow water film must carry a broad travelling swell.");
assert.match(html,/washMesh\.hasVertexAlpha=true;washMesh\.renderingGroupId=0/,"The advancing water film must share the terrain depth buffer too.");
assert.match(html,/WATER_DETAIL_RADIUS[^;]*isTouchDevice\?90:300/,"High-frequency water displacement must stay local to the active island on touch devices without reducing mesh resolution.");
assert.match(html,/disableNearWaterDetail:false/,"Test-only LOD isolation must default to normal near-water detail.");
assert.match(html,/if\(coastalDiagnosticOverrides\.disableNearWaterDetail\)return 0/,"Near/far LOD A/B must force one shared far-wave endpoint without changing normal gameplay.");
assert.match(html,/diagnosticOceanDepthTintColors=oceanDepthVertexColors\.slice\(\)/,"Ocean depth tint diagnostics must preserve and restore the original RGB buffer independently from alpha.");
assert.match(html,/const waterFarStep=isPerformanceMode\?[^;]*isTouchDevice\?\.22/,"Far-ocean geometry updates should be throttled on touch devices while local waves retain detail.");
assert.match(html,/async function createRealGrass\(onlyIslandIndex=null,focusX=null,focusZ=null,staging=false\)/,"The deterministic grass generator must remain shared by all island builds.");
assert.ok(buildSite.includes('const radius=Math.min(92,safeLandRadius);'),'The initial grass build and later staged island patches must remain bounded to a 92 m radius.');
assert.ok(buildSite.includes('const centerX=Number.isFinite(focusX)?focusX:island.x'),'Grass placement must center on the active player focus, with stable island-center fallback.');
assert.match(html,/const grassStartupSliceBudgetMs=isConstrainedMobile\?8:12/,"The loading screen must yield grass generation to the browser's frame scheduler.");
assert.match(html,/if\(isPerformanceMode\)return;/,"Performance must retain its existing grass-generation policy.");
assert.match(html,/function updateActiveIslandGrass\(dt\)/,"Active-island grass visibility and LOD control must remain available.");
assert.match(html,/const show=batch\.islandIndex===visibleGrassIslandIndex/,"Only the occupied island's prebuilt batches may be visible.");
assert.match(html,/grassStream:\{activeIslandIndex:grassStreamActiveIslandIndex,pending:!!grassStreamPromise,builds:grassStreamBuildCount,sameIslandSkips:grassSameIslandSkipCount\}/,"Grass diagnostics must continue to report the prebuilt island index.");
assert.ok(buildSite.includes("await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ)") &&
  buildSite.includes("grassPreloadedIslands:qualityGrassBatchesByIsland.size") &&
  buildSite.includes("grassCoverageIslandCount:grassDebugIslandStats.filter(stat=>Number(stat.placed)>0).length") &&
  html.includes("async function streamActiveIslandGrass(index,focusX,focusZ,force=false)") &&
  html.includes("qualityGrassBatchesByIsland.has(index)") &&
  html.includes("if(!force&&qualityGrassBatchesByIsland.has(index))") &&
  buildSite.includes('grass_visibility_cache_replacement = "const qualityGrassLodBatches=[];const qualityGrassBatchesByIsland=new Map();') &&
  buildSite.includes('qualityGrassBatchesByIsland.set(batch.islandIndex,islandBatches);'),
  "The generated release must prepare only the initial island patch and stream other island patches when needed.");
assert.ok(buildSite.includes('grass_recenter_replacement = """  const sameIsland=currentIsland===grassStreamActiveIslandIndex;') &&
  buildSite.includes('streamActiveIslandGrass(currentIsland,focus.x,focus.z)') &&
  buildSite.includes('if(!sameIsland&&!grassStreamPromise)') &&
  html.includes('if(!force&&qualityGrassBatchesByIsland.has(index))') &&
  buildSite.includes('qualityGrassBatchesByIsland.set(batch.islandIndex,islandBatches);'),
  "The gameplay loop must switch to an already-resident island grass field without post-entry regeneration.");
assert.match(html,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/,"Protagonist and initial-island NPC GLBs must block entry.");
const startupGateStart=buildSite.indexOf('startup_gate_code = """');
const startupGateEnd=buildSite.indexOf('\n"""',startupGateStart+'startup_gate_code = """'.length);
const startupGate=startupGateStart>=0&&startupGateEnd>startupGateStart?buildSite.slice(startupGateStart,startupGateEnd):'';
assert.ok(startupGate.includes("id:'initial-coast'")&&startupGate.includes("id:'active-island-coast'")&&startupGate.includes("id:'initial-view'")&&
  !startupGate.includes("await loadWildlifeModels()")&&!startupGate.includes("await loadRiggedCoastalGulls()")&&
  !startupGate.includes("await startupAudioPreload")&&!startupGate.includes("await startupMusicPreload"),
  "The initial handoff must not wait for fauna or audio.");
assert.ok(startupGate.includes("audioRequiredForEntry:false")&&
  html.includes("await loadWildlifeModels();")&&html.includes("await loadRiggedCoastalGulls();"),
  "Sound and fauna continue in the background without blocking entry.");
assert.match(html,/startupAudioPreload\.then\(/,"Audio preload progress must continue to be observable.");
assert.ok(buildSite.includes("recordStartupTask('Hierba 3D de isla inicial'"),"The full initial-island grass coverage must be included in startup timing.");
assert.match(html,/grassMesh\.setEnabled\(!staging\)/,"Staging batches must remain disabled until a complete set is prepared.");
assert.match(html,/grassBuildSliceBudgetMs=staging\?\(isTouchDevice\?3\.5:6\)/,"Staging CPU work must remain bounded.");
console.log('OK: separate seabed, translucent moving water film, white foam, wet sand and detailed multi-scale ocean surface.');

assert.match(html,/function footstepShorelineRadius\(island,angle,t=oceanTime\)/,"Footstep splashes must use the legacy uncapped ocean-line solver independently of the rendered foam solver.");
assert.match(html,/return ground-waterHeight\(x,z,t\)/,"Footstep contact must intersect the actual wave height, not the shoreline visual cap.");
assert.match(html,/for\(let step=0;step<13;step\+\+\)/,"The footstep contact solver must preserve the robust 13-step bisection.");
assert.match(html,/waterParticlesEmitted\+=count/,"Runtime metrics must count actual water particle emissions.");
assert.match(html,/TIDAL_FOAM_WORK_SLICE_MS=isTouchDevice\?1\.35:2\.0/,"The existing full-resolution coast must use a bounded per-frame work slice.");

assert.match(html,/function footstepIslandIndex\(x,z\)/,"Footstep routing must include the intertidal profile beyond the land-only collision boundary.");
assert.match(html,/const islandIndex=footstepIslandIndex\(x,z\)/,"Footsteps must use the coast-aware island lookup.");
assert.match(html,/ratio<=1\.09&&ratio<nearestRatio/,"The coast-aware lookup must stop at the end of the terrain/water profile.");
assert.match(html,/const ratio=d\/island\.r,beach=ratio>\.748&&ratio<1\.09/,"The beach interaction band must include the shallow-water margin.");
assert.match(html,/if\(ratio<=\.975\)\{pressGround/,"Water-side particle effects must not stamp the underwater terrain deformation grid.");
assert.match(html,/footstepOutsideLand,beachSteps,footstepsWaterSide,wetSteps/,"Runtime telemetry must reveal whether feet are discarded at the shoreline boundary.");
assert.match(html,/groundDynamics:GroundDynamics\.counts\(\)/,"The live debug snapshot must expose footstep and particle counters.");
assert.match(html,/setInterval\(refreshDiagnostics,1000\)/,"The water debug panel must refresh live measurements during device testing.");

assert.match(html,/grainMaterial\.diffuseTexture=null/,"Water droplets must not inherit the brown sand albedo.");
assert.match(html,/particle\.size=wet\?rand\(\.068,\.104\)/,"Wet particles must be large enough to read as visible water droplets.");
assert.match(html,/particle\.life=particle\.maxLife=wet\?rand\(\.55,\.82\)/,"Water droplets must persist long enough to be seen at mobile frame rates.");
const builder=fs.readFileSync("scripts/build_site.py","utf8");
assert.ok(builder.includes('"particle.size=wet?rand(.068,.104)", "particle.size=wet?rand(.12,.18)"'),"The release must increase water droplet size while preserving the existing instanced pool.");
assert.ok(builder.includes('"particle.life=particle.maxLife=wet?rand(.55,.82)", "particle.life=particle.maxLife=wet?rand(.72,1.02)"'),"Water droplets must last long enough to read on mobile.");
assert.ok(builder.includes("GroundSplashParticleBatch")&&builder.includes("mesh.alwaysSelectAsActiveMesh=true"),"The splash thin-instance batch must be retained as a dynamic effect.");
assert.match(html,/Number\.isFinite\(shoreRadius\)&&shoreDistance<2\.6/,"Wet contact must cover the near-shore damp-sand band.");
assert.match(html,/waterHeight\(x,z,oceanTime\)>groundY-\.48/,"Wet contact must include the actual shallow-water height gap.");
assert.match(html,/wetness>\.035/,"The wetness atlas must trigger footstep splashes on damp sand.");
assert.match(html,/RENDIMIENTO: .*assessment\.bottleneckHint/,"The live panel must identify CPU versus GPU/driver bottlenecks.");
assert.match(html,/runtime\.gpuRenderer/,"The live panel must expose the actual mobile GPU renderer.");
assert.match(html,/reportVersion:'12',build:'__ELSN_GAME_VERSION__'/,"The source health report must use the canonical version token before build_site.py injects VERSION.");
assert.ok(builder.includes('diagnostic_build_replacement = f"reportVersion:\'79\',build:\'{game_version}\'"'),"The generated health report must be normalized to the exact canonical release version.");

assert.match(html,/function getGroundDebugDrawer\(\)/,"All debug sections must share one drawer instead of overlapping independent windows.");
assert.match(html,/id='groundDebugDrawer'/,"The diagnostics must render inside one compact drawer.");
assert.match(html,/max-height:min\(34dvh,360px\)/,"The diagnostics drawer must be bounded on mobile screens.");
assert.match(html,/overflow-y:auto/,"Long diagnostics must scroll inside the drawer rather than cover the entire game.");
assert.match(html,/if\(panel.id==='grassDebugPanel'\)/,"The secondary vegetation report must be folded into an expandable section.");
assert.match(html,/section\.appendChild\(summary\);section\.appendChild\(panel\)/,"The vegetation detail must not open over the game by default.");
assert.match(html,/getGroundDebugDrawer\(\)\.style\.display=open\?'block':'none'/,"The diagnostic toggle must show and hide one drawer without reloading the game.");
assert.match(html,/aria-expanded/,"The diagnostic toggle must expose its expanded state accessibly.");


// Phase 1 performance audit: observational only; no render-quality/gameplay mutation.
for (const marker of [
 'PERF_AUDIT_CAPACITY=120',
 'perfAuditSamples={frame:new Float32Array',
 'function getPerformanceAuditReport()',
 'window.__elSinNombrePerformanceAudit=',
 "addScenario('A · CAMPAMENTO','campamento')",
 "addScenario('B · VEGETACIÓN','vegetacion')",
 "addScenario('C · COSTA','costa')",
 'EXPORTAR INFORME JSON',
 'beginPerfGpuQuery()',
 'perfAuditFrameCounter%15!==0',
 'endPerfGpuQuery(perfGpuQuery)',
 'recordPerformanceAuditFrame(rawFrameMs)',
 'EXT_disjoint_timer_query_webgl2',
 'EXT_disjoint_timer_query',
 "measurement:'EXT_disjoint_timer_query; asynchronous sampled every 15 frames; unavailable is not zero'",
 'worldMs:world',
 'renderSubmissionMs:render',
 'drawCalls:{source:',
 'activeTriangles:Math.round'
]) assert.ok(html.includes(marker), 'Missing Phase 1 performance audit contract: '+marker);
assert.ok(!html.includes('perfGpuFrameCounter'),'GPU timer sampling must use the initialized performance audit frame counter.');
assert.match(html,/max-height:min\(34dvh,360px\)/,'Performance controls must stay inside the existing compact diagnostic drawer.');
assert.match(html,/No modifica calidad ni sistemas del juego/,'Phase 1 instrumentation must remain observational.');

// Targeted smoke captures must be run at deep inspection level on the arena candidate branch.
