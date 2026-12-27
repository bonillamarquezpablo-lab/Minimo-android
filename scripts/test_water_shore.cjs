'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const buildSite=fs.readFileSync('scripts/build_site.py','utf8');
const atmosphere=fs.readFileSync('scripts/nordic/atmosphere-system.js','utf8');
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
assert.match(html,/function buildTidalFoam\(island,index\)/);
assert.match(html,/FOAM_TERRAIN_PROFILE_ROWS=41/,"The active coast must precompute a sub-metre terrain profile without reducing geometry density.");
assert.match(html,/function sampleTidalFoamTerrainProfile\(foam,col,radius\)/,"Animated coast layers must interpolate cached terrain heights.");
assert.match(html,/function cachedShorelineFoamRadius\(foam,col,t=oceanTime\)/,"The moving shoreline solver must reuse cached terrain heights.");
assert.match(html,/const waveBodyOffsets=\[-2\.65,-2\.05,-1\.48,-1\.02,-\.66,-\.34,-\.08,\.18,\.48,\.86,1\.34,1\.92,2\.55\]/,"The shoreline wave must have a multi-row 3D cross-section, not a single animated line.");
assert.match(html,/VolumetricShoreBreaker_/,"The coast must create a separate volumetric wave body.");
assert.match(html,/const lift=\(\.025\+\.22\*crest\+\.065\*rearShoulder\)/,"The wave body must retain a natural raised crest and rear shoulder with reduced artificial bulging.");
assert.match(html,/const breakerTravel=\.24\*Math\.sin\(oceanTime\*1\.08/,"The breaker remains inside the foam run-up corridor.");
assert.match(html,/retreatResidue=new Float32Array\(segments\+1\),backwashVelocity=new Float32Array\(segments\+1\)/,"Each shoreline segment must track its backwash velocity.");
assert.match(html,/const measuredBackwashVelocity=Number\.isFinite\(previousShore\)\?retreat\/Math\.max\(\.001,foamElapsed\):0/,"Backwash must be measured from seaward shoreline movement per second.");
assert.match(html,/const shorelineBandFade=radialOffsetFromShore>=\.80\|\|radialOffsetFromShore<=-1\.50\?0:smooth01\(\(radialOffsetFromShore\+1\.50\)\/\.18\)\*\(1-smooth01\(\(radialOffsetFromShore-\.54\)\/\.20\)\)/,"Visible foam must be fully hidden outside the 0.8 m offshore and 1.5 m landward corridor, with a soft transition inside it.");
assert.ok(html.includes('foam.foamCenter[col]=Math.max(shoreline-.35,Math.min(shoreline-.10,foam.foamCenter[col]));'),"The moving foam centre must be clamped to the current shoreline on both ebb and flood so stale vertices cannot drift offshore.");
assert.match(html,/const trailingFoam=residual\*washTrailingProfile\[vertex\]\*\(\.18\+\.30\*backwashStrength\)\*exposedSandContact/,"Backwash strength must control exposed-sand residual foam.");
assert.match(html,/physicalBackwashVelocity:\{implemented:true,unit:'m\/s'/,"The coast must report measured backwash speed in metres per second.");
assert.ok(html.includes("NorseBeachState.closePolarMeshSeam({positions:waveBodyPositions,normals:waveBodyNormals") &&
  html.includes("NorseBeachState.closePolarMeshSeam({positions:washPositions,normals:washNormals"),
  "Initial volumetric breaker and swash film must share the same polar seam repair.");
assert.ok(html.includes("waveBodyPositions[last3+axis]=waveBodyPositions[first3+axis]") &&
  html.includes("positions[last3+axis]=positions[first3+axis]") &&
  html.includes("foam.waveBodyNormalRefreshCounter>=(isTouchDevice?4:2)"),
  "Moving shoreline positions must close each angular seam before upload and preserve the existing throttled normal refresh.");
assert.match(html,/B\.VertexData\.ComputeNormals\(waveBodyPositions,waveBodyIndices,waveBodyNormals\)/,"The volumetric wave must receive a smooth initial normal field.");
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
assert.match(html,/waveBodyMaterial\.diffuseColor=new B\.Color3\(\.30,\.45,\.49\)/,"The breaker body should blend with the darker sea instead of reading as a turquoise gas band.");
assert.match(animateBody,/const foamWaterDepth=water-terrainY/,"Foam water depth must reuse its already sampled radial terrain and water heights.");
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
assert.match(html,/float humidity=clamp\(max\(wet\*\.58,wetEdge\*\.56\)\*wetSandStrength,0\.0,\.78\)/,"Wet sand should blend dynamically without a dark ring.");
assert.match(html,/color=mix\(color,wrackTint,wrackZone\*wrackFragments\*\.045\)/,"Wrack must remain sparse and fragmented.");
assert.match(html,/washMaterial\.emissiveColor=new B\.Color3\(0,0,0\)/,"The intertidal water film must not glow cyan or cast colored haze.");
assert.match(html,/M\.water\.needDepthPrePass=false;M\.water\.disableDepthWrite=true;/,"Transparent water must not write an opaque shoreline depth pre-pass.");
assert.match(html,/washData\.uvs=washUvs/,"The advancing water film must have world-aligned UVs for the shared ocean normal map.");
assert.match(html,/washUvs\[uv\]=x\/24\+\.5;washUvs\[uv\+1\]=z\/24\+\.5;/,"The swash normal map must be sampled at beach scale rather than stretched across the world.");
assert.doesNotMatch(html.slice(html.indexOf("function animateWater(dt)"),html.indexOf("function rand(a,b)")),/washMesh\.updateVerticesData\(B\.VertexBuffer\.UVKind,washUvs,false,false\)/,"Film UVs are static in the water-sheet coordinate frame and need no redundant upload.");
assert.match(html,/tidalFoamMeshes\.push\(\{mesh,positions,foamUvs,colors,foamPattern,foamAlphaMask,foamNormals:normals,lastShoreline[\s\S]*?washMesh,washPositions,washUvs,washColors,washPattern,washNormals,washLeadingCellular,washTrailingProfile,washFilmCoverage,washLipProfile,washFractions,washRows,washDiagnosticDepths\}\);/,"The active coast state must retain the foam and wash normal buffers as well as their static UV and simulation fields.");
assert.match(html,/washMesh,washPositions,washColors,washPattern,washLeadingCellular,washTrailingProfile,washFilmCoverage,washLipProfile,washFractions,washRows,washDiagnosticDepths\}=foam/,"The moving film update loop must unpack its optional diagnostic depth array.");
assert.match(html,/const shallowWashContact=smooth01\(\(waterDepth-\.008\)\/\.055\)\*\(1-smooth01\(\(waterDepth-\.24\)\/\.28\)\)/,"The advancing sheet must be visible through the shallow-water band.");
assert.match(html,/const exposedSandContact=1-smooth01\(\(waterDepth\+\.018\)\/\.12\)/,"Retreat foam must remain on exposed wet sand.");
assert.ok(html.includes("const trailingFoam=residual*washTrailingProfile[vertex]*(.18+.30*backwashStrength)*exposedSandContact"),"Retreat foam must follow the measured backwash while remaining on exposed wet sand.");
assert.ok(html.includes("const crossBreakerPhase=(foamWaveX*.31-foamWaveZ)*.041+oceanTime*.79+angle*1.2;"),"A smaller cross swell must break up the single-direction shoreline crest.");
assert.ok(html.includes("const foamWaveCrest=smooth01(primaryBreakerCrest*.78+crossBreakerCrest*.22);"),"The breaker must blend two travelling wave directions.");
assert.ok(html.includes("const whitewater=breakStrength*leadingCellular*.64*shallowWashContact;"),"Whitewater must retain a clear, broken white crest.");
assert.ok(html.includes("foam.lastShoreline[segments]=foam.lastShoreline[0];")&&html.includes("foam.retreatResidue[segments]=foam.retreatResidue[0];")&&html.includes("foam.backwashVelocity[segments]=foam.backwashVelocity[0];")&&html.includes("foam.foamCenter[segments]=foam.foamCenter[0];"),"The closed 360-degree foam seam must share the same shoreline and backwash state as its first column.");
assert.ok(html.includes("const washRadialOffsetFromShore=radius-shoreline;")&&html.includes("const washBandFade=washRadialOffsetFromShore>=.80||washRadialOffsetFromShore<=-1.50?0:smooth01((washRadialOffsetFromShore+1.50)/.18)*(1-smooth01((washRadialOffsetFromShore-.54)/.20));")&&html.includes("const alpha=Math.min(.80,(filmAlpha+whitewater*.76+trailingFoam*.70)*washBandFade);"),"The advancing film and whitewater must remain visible only inside the same physical shoreline corridor as the foam crest.");
assert.ok(html.includes("vec3 wetColor=dryColor*vec3(.84,.82,.76)+vec3(.010,.009,.006);"),"Wet sand must darken naturally when saturated.");
assert.ok(html.includes("roughness=mix(max(.78,sandRoughness),.44,humidity);"),"Wet sand must retain a broad, soft highlight lobe instead of plastic gloss.");
assert.ok(html.includes("vec3 noise21Grad(vec2 p)")&&html.includes("vec3 sandHeightGrad(vec2 p)"),"Sand relief must use an analytic multi-scale gradient.");
assert.ok(html.includes("vec3 reliefField=sandHeightGrad(worldXZ);"),"Sand relief must be sampled once per fragment rather than through repeated finite differences.");
assert.ok(html.includes("vec3 reliefGradient=vec3(slope.x,0.0,slope.y);")&&html.includes("dot(reliefGradient,tangent)")&&html.includes("dot(reliefGradient,bitangent)"),"Relief gradients must be projected into the local tangent frame to avoid directional artifacts around the coast.");
assert.ok(html.includes("float grazing=1.0-abs(dot(baseNormal,lightDir));"),"Directional self-shadow must use the actual solar grazing angle.");
assert.ok(html.includes("float contactOcclusion=cavity*(.20+.62*grazing);"),"Contact occlusion must preserve visible sand depth even under high sun.");
assert.ok(html.includes("float directionalOcclusion=clamp(max(0.0,dot(slope,lightDir.xz))*grazing*.34,0.0,.12);"),"Directional self-shadow must respond to the real solar direction.");
assert.ok(html.includes("float microShadow=clamp(contactOcclusion+directionalOcclusion,0.0,.22);"),"Combined micro-shadows must stay bounded to prevent black bands.");
assert.match(html,/if\(sun&&sun\.direction\)layer\.material\.setVector3\(\x27beachLightDir\x27,sun\.direction\.scale\(-1\)\)/,"The beach shader must refresh its solar direction as the sun moves.");
assert.ok(html.includes("uniform float beachSolarEnergy;") && html.includes("'beachSolarEnergy'"), "The beach shader must receive its daylight energy as a uniform.");
assert.ok(html.includes("float causticLattice=clamp(.5+.5*(causticA*causticB+.26*causticC),0.0,1.0);") && html.includes("float causticRidge=pow(causticLattice,7.0);"), "The shore must render animated, broken caustic ridges without a new texture or mesh.");
assert.ok(html.includes("float causticSun=clamp(beachSolarEnergy,0.0,1.0)*smoothstep(.07,.46,lightDir.y);") && html.includes("float causticWater=smoothstep(.055,.54,water)*(1.0-smoothstep(.68,.98,water));"), "Caustics must fade with low solar elevation and actual water coverage.");
assert.match(html,/const solarState=atmosphere&&typeof atmosphere\.getState==='function'\?atmosphere\.getState\(\):null/,"The shoreline must read the shared atmosphere clock rather than inventing a second sun cycle.");
assert.ok(html.includes("layer.material.setFloat('beachSolarEnergy',solarEnergy)"), "The active beach material must receive a coalesced solar-energy uniform.");
assert.ok(atmosphere.includes("const desktopGodRays = this.quality === 'high' && !this.isTouchDevice;") && atmosphere.includes("if (desktopGodRays && B.VolumetricLightScatteringPostProcess") && !atmosphere.includes("mobileHighGodRays"), "Mobile shoreline shading must not inherit a full-screen volumetric scattering post-process; desktop retains its original sun-ray effect.");
assert.ok(html.includes("new B.BackgroundMaterial('LivingBeachShadowOnly_'+index,scene)") &&
 html.includes("shadowMaterial.shadowOnly=true") &&
 html.includes("shadowMaterial.shadowLights=[sun]") &&
 html.includes("shadowMaterial.shadowLevel=.72") &&
 html.includes("shadowMaterial.alpha=.24") &&
 html.includes("shadowReceiver=mesh.clone('LivingBeachShadowReceiver_'+index,null,true)") &&
 html.includes("shadowReceiver.receiveShadows=true") &&
 html.includes("shadowMaterial.zOffset=0") &&
 html.includes("shadowMaterial.zOffsetUnits=-2") &&
 !html.includes("shadowReceiver.position.y+=.014") &&
 html.includes("if(layer.shadowReceiver)layer.shadowReceiver.dispose(false,false)") &&
 html.includes("if(layer.shadowMaterial)layer.shadowMaterial.dispose(false,false)"),
 "The active beach must receive real Babylon directional shadows through one shadow-only overlay using polygon depth bias rather than a detached world-space lift, and dispose it with the island.");
assert.ok(html.includes("coastalTrail:true") &&
 html.includes("const coastTrails=packedTrailMeshes.filter(mesh=>Number(mesh?.metadata?.islandIndex)===islandIndex)") &&
 html.includes("'no-trails'") &&
 html.includes("else if(mode==='no-trails'&&type==='trail')mesh.isVisible=false") &&
 html.includes("mesh?.metadata?.coastalTrail===true"),
 "Coastal diagnostics must be able to isolate packed trails from sand, terrain and shadows without permanently changing visibility.");
assert.ok(html.includes("const beachBandWidthMeters=Math.max(.1,island.r*(1.085-.755))") &&
 html.includes("const targetRadialStepMeters=isPerformanceMode ? .68 : (isTouchDevice ? .42 : .36)") &&
 html.includes("const indexSafeRows=Math.max(2,Math.floor(65535/cols))") &&
 html.includes("const rows=Math.min(63,indexSafeRows,Math.max(minimumRadialRows"),
 "The wet/dry beach overlay must sample the radial terrain at a controlled sub-metre interval while keeping the vertex count inside the 16-bit index budget.");
assert.ok(html.includes("const BEACH_NORMAL_REBUILD_THRESHOLD_METERS=.0025") &&
 html.includes("normalReferenceY:new Float32Array(baseY)") &&
 html.includes("const nextY=livingBeachSurfaceAt(layer.island,layer.index,x,z)") &&
 html.includes("if(Math.abs(nextY-layer.normalReferenceY[vertex])>=BEACH_NORMAL_REBUILD_THRESHOLD_METERS)layer.normalRefreshPending=true") &&
 html.includes("B.VertexData.ComputeNormals(layer.positions,layer.mesh.getIndices(),rebuiltNormals)") &&
 html.includes("window.NorseBeachState.closePolarMeshSeam({") &&
 html.includes("layer.mesh.updateVerticesData(B.VertexBuffer.NormalKind,layer.normals,false,false)") &&
 html.includes("if(layer.normalRefreshPending)refreshLivingBeachNormals(layer)"),
 "Dynamic beach deformation must refresh the lighting normals after meaningful cumulative movement and re-validate the circular seam.");
assert.ok(html.includes("coastalDynamicNormalRefreshes") &&
 html.includes("coastalDynamicNormalRefreshMaxMs") &&
 html.includes("coastalMeshRadialStepMeters"),
 "The active beach mesh must expose its radial tessellation and dynamic-normal costs to the Inspector.");
assert.ok(html.includes("material.zOffset=0;") &&
 html.includes("material.zOffsetUnits=-1;") &&
 html.includes("coastalSandDepthBiasUnits:-1") &&
 html.includes("sandDepthBias:{") &&
 html.includes("zOffsetUnits:Number(layer.material?.zOffsetUnits)||0") &&
 html.includes("worldSpaceLiftMeters:0"),
 "The visible ShaderMaterial beach surface must win the depth test against the coplanar heightfield through a controlled material bias, without lifting the shoreline geometry.");
assert.ok(html.includes("dynamicNormals:{") &&
 html.includes("refreshes:Number(layer.normalRefreshCount)||0") &&
 html.includes("lastRefreshMs:Number(layer.normalRefreshLastMs)||0") &&
 html.includes("normalRebuildThresholdMeters:.0025") &&
 html.includes("thresholdMeters:Number(layer.normalRebuildThresholdMeters)||.0025") &&
 html.includes("radialStepMeters:Number(layer.radialStepMeters)||null") &&
 html.includes("depthBiasUnits:Number(shadowMaterial?.zOffsetUnits)||0") &&
 html.includes("worldSpaceLiftMeters:0"),
 "Inspector audit must expose adaptive mesh spacing, live normal-refresh cost and shadow receiver depth bias.");
const treeShadowStart=html.indexOf('function createTree(');
const treeShadowEnd=html.indexOf('function isSafeShrubGroundPoint',treeShadowStart);
const treeShadowSource=html.slice(treeShadowStart,treeShadowEnd);
assert.ok(treeShadowStart>=0&&treeShadowEnd>treeShadowStart&&
 html.includes('casterFilter=null')&&
 html.includes("const candidates=typeof casterFilter==='function'?meshes.filter(casterFilter):meshes;")&&
 treeShadowSource.includes('addModelShadow(root,isPerformanceMode?1:2,mesh=>mesh.material===trunkMat)')&&
 !treeShadowSource.includes('addModelShadow(root,isPerformanceMode?1:2);'),
 "Tree trunks and branches must cast bounded real shadows; dense opaque foliage remains intact but cannot create a solid shadow band across the beach.");
assert.match(html,/mesh\.receiveShadows=false;mesh\.castShadows=false;mesh\.hasVertexAlpha=true/,"The auxiliary wet-sand layer must not introduce hard shadow bands.");
assert.match(html,/washMaterial\.bumpTexture=M\.water\.bumpTexture\|\|albedoNormalWater/,"The moving sheet must use animated ocean normals.");
assert.match(html,/washMaterial\.diffuseFresnelParameters/,"The water film must have a grazing-angle Fresnel response.");
assert.match(html,/washMaterial\.opacityFresnelParameters/,"The water film must keep a controlled transparent edge.");
assert.match(html,/const cellular=Math\.pow\(smooth01\(\(washPattern\[vertex\]-\.34\)\/\.54\),2\.0\)/,"Whitewater must break into irregular foam patches.");
assert.match(html,/const filmAlpha=filmCoverage\*\(\.20\+\.34\*breakStrength\)\*flowPulse\*filmStrength\*shallowWashContact/,"The advancing film must stay visible in the intertidal shallow-water band.");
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
assert.ok(html.includes("oceanWaveNormal.uScale=8.25;oceanWaveNormal.vScale=11.4;oceanWaveNormal.wAng=.4014257279586958;M.water.bumpTexture=oceanWaveNormal;M.water.bumpTexture.level=.43;"),"Quality water normals must retain fine ripples with non-commensurate world scales and rotation.");
assert.match(html,/const size=512,tau=Math\.PI\*2,tex=new B\.DynamicTexture\('LayeredOceanWaveNormal'/,"Quality ocean normals must use a power-of-two mipmapped texture.");
assert.match(html,/const bathymetry=nearestIsland\?Math\.max\(0,-terrainHeightOnIsland\(nearestIsland,x,z\)\):18/,"Nearshore water opacity must follow the irregular terrain/seabed profile.");
assert.match(html,/const farBlend=nearestIsland\?smooth01\(\(nearestRadialRatio-1\.46\)\/\.50\):1/,"Only the far-offshore continuation may use a broad radial depth blend.");
assert.ok(html.includes(".020*Math.sin(67*warpU+41*warpW)"),"Water normals must retain high-frequency cross-directional micro ripples.");
assert.match(html,/new B\.DynamicTexture\('LayeredOceanWaveNormal',\{width:size,height:size\},scene,true\)/,"Ocean normal mipmaps must be generated to prevent tiled high-frequency aliasing.");
assert.match(html,/rotatedU=2\*warpU\+warpW,rotatedW=-warpU\+2\*warpW/,"The ocean normal field must include a tileable second direction that breaks the repeating grid.");
assert.match(html,/tertiaryU=3\*warpU-2\*warpW,tertiaryW=2\*warpU\+3\*warpW/,"The ocean normal field must contain a third independent tileable wave direction.");
assert.match(html,/return primary\*\.66\+secondary\*\.22\+tertiary\*\.12/,"The three directional normal spectra must blend while retaining the main fine-wave field.");
assert.ok(html.includes("M.water.specularColor=reducedWaterProfile?new B.Color3(.24,.34,.38):new B.Color3(.70,.82,.88);M.water.specularPower=reducedWaterProfile?34:52;"),"Quality water must retain visible but restrained specular highlights.");
assert.ok(html.includes("M.water.diffuseFresnelParameters.power=2.3;"),"Grazing-angle water highlights must become more legible.");
assert.match(html,/const livingBeachLayers=new Array\(land.length\)/,"Beach shader/state arrays must be indexed by island and lazy.");
assert.doesNotMatch(html,/land\.forEach\(buildLivingBeachLayer\)/,"Do not allocate high-resolution beach materials and state textures for all thirteen islands at startup.");
assert.doesNotMatch(html,/buildCoastalSeabed\(is,i\);/,"Do not allocate thirteen high-resolution seabed meshes at startup.");
assert.match(html,/coastalSeabedMeshes\[index\]=mesh/,"Seabeds must be stored by island for lazy creation.");
assert.match(html,/livingBeachLayers\[index\]=\{mesh,material,shadowReceiver,shadowMaterial,island,index/,"Only the requested island receives a living beach layer.");
assert.match(html,/function ensureActiveCoastalIslandSystems\(index\)/,"The active island must construct its beach and seabed on demand.");
assert.match(html,/function disposeActiveCoastalIslandSystems\(index\)/,"Leaving an island must release its old beach and seabed resources.");
assert.match(html,/if\(previousIndex>=0&&previousIndex!==nextIndex\)disposeActiveCoastalIslandSystems\(previousIndex\)/,"Switching islands must dispose inactive coastal resources.");
assert.match(html,/if\(nextIndex>=0\)ensureActiveCoastalIslandSystems\(nextIndex\)/,"Only the current island should allocate coastal resources.");
assert.match(html,/const nextIndex=activeBeachIslandIndex;/,"The breaker must use the same single active-island selection as the beach.");
assert.match(html,/const waterDepth=water-terrainY,waterContact=smooth01\(\(waterDepth-\.015\)\/\.22\)/,"The wave body must reuse its sampled coastal water and terrain height.");
assert.match(html,/waveBodyPositions\[offset\+1\]=waterDepth>0\?water\+\.018\+lift:terrainY-\.045/,"Dry terrain must occlude the volumetric wave instead of lifting it above mountains.");
assert.match(html,/const foamTerrainContact=Math\.max\(foamSubmerged,dryFoamResidue\)/,"Foam residue must fade with actual terrain/water separation.");
assert.match(animateBody,/foam.waveBodyNormalRefreshCounter\+\+;/,"The moving wave must count its normal refresh cadence.");
assert.match(animateBody,/if\(foam.waveBodyNormalRefreshCounter>=\(isTouchDevice\?4:2\)\)/,"The wave normals must refresh at a throttled cadence on touch devices and desktop.");
assert.match(html,/if\(beachWorkLayer&&beachWorkLayer\.index!==activeBeachIslandIndex\)/,"Pending beach-state work must be cancelled when the player changes island.");
assert.match(html,/function coastalWaterHeight\(x,z,t=oceanTime\).*meanSeaLevel\+\.38/,"The shoreline water must stop at sea level plus a short physical run-up margin.");
assert.match(html,/return terrainY-coastalWaterHeight\(x,z,t\);/,"The shoreline intersection must use capped coastal water, not an offshore crest on a hill.");
assert.match(html,/waveBodyMesh\.renderingGroupId=0/,"The translucent breaker must share the terrain depth buffer.");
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
