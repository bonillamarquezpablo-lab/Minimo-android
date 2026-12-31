'use strict';
const assert = require('node:assert/strict');
// [coastal-smoke-4] Revalidate the focused smoke path and superseded-run protection.
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
assert.match(builder,/await ensureIslandTerrain\(index\);[\s\S]{0,240}Full rendered IslandHeightfield unavailable for continuity audit/,'Coastal continuity must explicitly load the full streamed heightfield before measuring mesh seams.');
const captureRunner = fs.readFileSync('scripts/coastal-reference.mjs', 'utf8');
const contactSheet = fs.readFileSync('scripts/create_coastal_contact_sheet.py', 'utf8');
const workflow = fs.readFileSync('.github/workflows/coastal-reference.yml', 'utf8');
const unifiedRunner = fs.readFileSync('scripts/run-unified-inspector.mjs', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const validator = fs.readFileSync('scripts/validate_release.py', 'utf8');

assert.match(html, /const testModeEnabled=new URLSearchParams\(window\.location\.search\)\.get\('test'\)==='1'/);
assert.match(html, /const coastalReferenceMode=new URLSearchParams\(window\.location\.search\)\.get\('coastref'\)==='1'/,
  'Coastal screenshots must use an isolated coast-only startup mode');
assert.match(html, /const playerStartupTestEnabled=new URLSearchParams\(window\.location\.search\)\.get\('playertest'\)==='1'/,
  'Real player GLB verification must have a separate startup-test flag');
assert.match(html, /coastalReferenceMode\?Promise\.resolve\(null\):loadHumanViking\(\)/,
  'Coastal-only runs must not wait for the protagonist GLB');
assert.match(html, /npc:'skipped-coastal-reference'/);
assert.match(html, /fauna:'skipped-coastal-reference'/);
assert.match(html, /window\.__ELSN_PLAYER_STARTUP_SMOKE__/,
  'The independent player startup job needs its own in-page diagnostics');
assert.match(html, /const groundDebugEnabled=new URLSearchParams\(window\.location\.search\)\.get\('grounddebug'\)==='1'/,
  'Terrain and coastal tuning panels must require explicit ?grounddebug=1, not ordinary performance diagnostics');
assert.match(html, /const coastalDiagnosticsEnabled=groundDebugEnabled\|\|testModeEnabled\|\|coastalReferenceMode/,
  'The test-only coastal metrics must use an independent flag');
assert.doesNotMatch(html, /const groundDebugEnabled=testModeEnabled/,
  'Do not couple the ground and test switches');
assert.match(html, /if\(testModeEnabled\)\{[\s\S]*?window\.__ELSN_TEST__=/,
  'The test hooks must only be created when ?test=1 is present');
assert.match(html, /preserveDrawingBuffer:testModeEnabled/, 'Only test mode may preserve the WebGL drawing buffer for PNG readback');
assert.match(html,/captureCanvasBlob:\(\)=>new Promise/,'Test-mode WebGL capture must expose a non-blocking Blob readback without replacing the legacy capture API.');
assert.match(html,/targetCanvas\.toBlob\(/);
for (const api of ['setCamera:', 'setIslandShadowReceiving:', 'setWaterState:', 'diagnostics:', 'snapshot:', 'stop:', 'render:', 'captureCanvas:']) {
  assert.ok(html.includes(api), `Missing deterministic test hook: ${api}`);
}

assert.ok(html.indexOf('<script src="./scripts/nordic/coastal-interaction.js"></script>') < html.indexOf("root.__ELSN_COASTAL_RUNTIME_MODE__='module'"),
  'The coastal module must be loaded before the recovery guard and before the game scene script.');
for (const method of ['seabedHeight','waterDepth','waterOpacity','filmSurfaceHeight','filmCoverage']) {
  assert.ok(html.includes("typeof loaded[name]==='function'") && html.includes(method),
    `The startup guard must validate the complete coastal API, including ${method}.`);
}
assert.match(html, /root\.NorseCoastalInteraction=fallback/);
assert.match(html, /root\.__ELSN_COASTAL_RUNTIME_MODE__='inline-fallback'/,
  'A missing module must be recoverable instead of aborting the world constructor.');
assert.match(serviceWorker, /url\.pathname\.includes\("\/scripts\/nordic\/"\)/,
  'The service worker must intercept same-origin Nordic runtime modules.');
assert.match(serviceWorker, /cacheFirst\(request, SHELL_CACHE\)/,
  'Nordic runtime modules must be restored from the versioned shell cache.');

assert.match(html, /window\.__ELSN_TEST__=\{/);
assert.match(html, /setDiagnosticVariant:\(kind,enabled\)=>/,
  'Twelve independent material/geometry diagnostic switches must be test-only.');
assert.match(html, /diagnosticWashVisibility=new WeakMap\(\)/);
assert.match(html, /diagnosticWaveBodyVisibility=new WeakMap\(\)/);
assert.match(html, /diagnosticMeshVisibility=new WeakMap\(\)/);
assert.match(html, /setDiagnosticMeshVisible=\(mesh,disabled\)=>/);
for (const kind of ['living-beach-layer','submerged-sand','continuous-shore-foam','island-heightfield']) {
  assert.ok(html.includes(`kind==='${kind}'`), `Missing isolated coastal mesh switch: ${kind}`);
}
assert.match(html, /kind==='ocean-surface'/,
  'The full ocean sheet must be independently hideable to determine whether it causes the black shoreline band.');
assert.match(html, /resolveCoastalCameraAnchor:\(\{islandIndex,angle,time=37/);
assert.match(html, /cameraSurfaceClearanceMeters:Number\(measuredClearance\.toFixed\(4\)\)/);
assert.match(html,/const island=land\[index\],dx=Math\.sin\(heading\),dz=Math\.cos\(heading\)/,'The measured camera anchor must use the exact camera azimuth convention from the A/B plan.');
assert.match(html,/const scanStart=island\.r\*\.55,scanEnd=island\.r\*1\.50/,'The macro camera must scan the full radial shoreline band rather than rely on the narrow foam-animation bracket.');
assert.match(html,/previous\.delta>0&&current\.delta<=0/,'The macro camera must select a measured land-to-sea crossing from rendered ground and water heights.');
assert.match(html,/cameraGroundY<=cameraWaterY/,'The camera must remain on the landward sand side of the waterline.');
assert.match(html,/Math\.abs\(shorelineResidualMeters\)>.05/,'The camera target must be within 5 cm of the measured water/terrain intersection.');
assert.match(captureRunner,/id: 'shoreline-macro'[\s\S]{0,180}cameraAngleRadians: 23\*Math\.PI\/180/,'The layer-isolation camera must use the exact R03/R04 first surf-foam view on Island 1.');
assert.match(captureRunner,/islandIndex:0,angle:cameraCase\.cameraAngleRadians,time:37/,'The macro isolation must replay the same 23-degree sector as the close-up A/B comparison.');
assert.match(captureRunner,/cameraId==='shoreline-macro'/);
assert.match(captureRunner,/api\.resolveCoastalCameraAnchor\(\{[\s\S]{0,300}eyeHeightMeters:cameraCase\.heightAboveGroundMeters/);
assert.match(captureRunner,/const cameraPose = macroAnchor \? macroAnchor\.camera/);
assert.match(captureRunner,/cameraAnchor:macroAnchor/);
assert.match(captureRunner,/readback\.camera\?\.x[\s\S]{0,600}readback\.target\?\.x/,
  'The 55 cm macro isolation must verify the live camera readback against its resolved ground-relative pose.');
assert.match(captureRunner,/cameraSurfaceClearanceMeters\)-\.55\)<=\.001/);
assert.match(captureRunner,/shorelineResidualMeters\)\)<=\.05/);
assert.match(captureRunner,/no-ocean-surface/);
assert.match(captureRunner,/no-shorebreaker-fresnel/);
assert.match(captureRunner,/shorebreaker-depth-write/);
assert.match(captureRunner,/no-shorebreaker-fresnel/);
assert.match(captureRunner,/shorebreaker-depth-write/);
assert.match(captureRunner,/diagnosticCaptures\.length, 66/);
assert.match(contactSheet,/no-ocean-surface/);
assert.match(html, /kind==='volumetric-shore-breaker'/,
  'The translucent VolumetricShoreBreaker mesh must have its own test-only isolation switch.');
assert.match(html, /diagnosticWashNormalMaps=new WeakMap\(\)/);
assert.match(html, /diagnosticWashMaterialState=new WeakMap\(\)/);
assert.match(html, /kind==='no-shorebreaker-fresnel'/);
assert.match(html, /kind==='shorebreaker-depth-write'/);
assert.match(html, /shoreBreakerWashFresnelEnabled:/);
assert.match(html, /shoreBreakerWashDepthWriteEnabled:/);
assert.match(html, /diagnosticWashSpeculars=new WeakMap\(\)/);
assert.match(html, /rememberDiagnosticWashMesh\(foam\)/,
  'Lazily-created shoreline meshes must be saved by identity before isolation.');
assert.match(html, /disableShortVertexWaves\?0:1/,
  'Short vertex waves must be independently suppressible in the diagnostic render.');
assert.match(html, /washDiagnosticDepths=coastalDiagnosticsEnabled\?new Float32Array/,
  'Sheet depth probes must only allocate in diagnostic/test mode.');
assert.match(html, /const threshold=\.03,depths=\[\],alphas=\[\]/,
  'The isolated film diagnostic must inspect vertices submerged by more than 3 cm.');
assert.match(html, /getSheetOpacityDepthDiagnostics/,
  'The A/B manifest must report opacity for vertices submerged by more than 3 cm.');
assert.match(html, /if\(washDiagnosticDepths\)washDiagnosticDepths\[vertex\]=waterDepth/,
  'Per-vertex film depth must be recorded through the active foam update scope.');
assert.match(html, /const tideOffset=tide==='natural'\?null:\(tide==='high'\?\.28:\(tide==='low'\?-.28:Number\(tide\)\)\)/, 'Test captures must map high/low tide labels to numeric offsets.');
assert.match(html, /debugForcedTideOffset=tideOffset/);
assert.match(html,/function terrainDeformationAt\(islandIndex,x,z\)\{\s*const field=terrainDeformationFields\[islandIndex\];if\(!field\|\|!field\.active\.size\)return 0;/, 'Unchanged islands must skip bilinear foot-deformation sampling in the per-vertex coastal update.');
assert.match(html,/const crossSegments=Math\.max\(4,Math\.ceil\(width\/\.20\)\),crossRowWidth=crossSegments\+1;/, 'Packed earth ribbons must be subdivided across their full width.');
assert.match(html,/positions\.push\(x,renderedTerrainSurfaceAt\(x,z\)\+\.055,z\)/, 'Every across-width trail vertex must follow the rendered terrain mesh.');
assert.match(html,/function renderedTerrainSurfaceAt\(x,z\)\{[\s\S]*?terrain\.getHeightAtCoordinates\(x,z\)[\s\S]*?return renderedHeight/, 'Packed trails must sample Babylon GroundMesh height in world coordinates.');
assert.doesNotMatch(html,/terrain\.getHeightAtCoordinates\(dx,dz\)[\s\S]{0,100}terrain\.position\.y\+renderedHeight/, 'Do not offset a world-space GroundMesh height a second time.');
assert.match(html,/for\(let cross=0;cross<crossSegments;cross\+\+\)/, 'Trail indices must cover each across-width terrain-following segment.');
assert.match(html,/for\(let cross=0;cross<=crossSegments;cross\+\+\)\{\s*const across=cross\/crossSegments,side=across\*2-1;/, 'Each cross-section must sample the actual terrain height instead of only the edges.');
assert.match(html,/const foamAlphaMask=new Float32Array\(cols\*rows\)/, 'Foam row/noise opacity factors must be precomputed without dropping samples.');
assert.match(html,/retreatResidue=new Float32Array\(segments\+1\),backwashVelocity=new Float32Array\(segments\+1\)/,'Backwash must be tracked independently for every shoreline column.');
assert.match(html,/const shorelineBandFade=smooth01\(\(radialOffsetFromShore\+1\.50\)\/\.18\)\*\(1-smooth01\(\(radialOffsetFromShore-\.58\)\/\.22\)\)/,'Visible foam must fade out beyond the measured coastal band.');
assert.match(html,/positions\[offset\]=x;\s*positions\[offset\+1\]=foamWaterDepth>0\?water\+/,'Animated foam vertices must update world-space X and water height in their correct XYZ components.');
assert.match(html,/physicalBackwashVelocity:\{implemented:true,unit:'m\/s'/,'The diagnostics must expose physical backwash speed in metres per second.');
assert.match(html,/foamAlphaMask\[vertex\]=whiteFoamProfile\*innerFade\*outerFade\*lace/, 'The shoreline foam must reuse its static breakup mask on every update.');
assert.match(html,/waveBodyCrestProfile=new Float32Array\(waveBodyRows\)/, 'Volumetric wave row profiles must be cached once at construction.');
assert.match(html,/washLeadingCellular=new Float32Array\(cols\*washRows\)/, 'Wash breakup factors must be cached per full-resolution vertex.');
assert.match(html,/washFilmCoverage\[vertex\]=window\.NorseCoastalInteraction\.filmCoverage\(washFractions\[row\],washPattern\[vertex\]\)/, 'The water-film coverage function must be evaluated once per static sample.');
assert.match(html,/for\(let step=0;step<5;step\+\+\)\{\s*const delta=sample\(radius\)/, 'The cached shore solver must use a safeguarded secant rather than seven fixed bisections.');
assert.match(html,/const packedTrailTexture=makePatternTexture\('Packed Norse trail earth','#a18a63'/,"Packed earth trails must use a readable warm-earth albedo rather than a near-black base.");
assert.match(html,/packedTrailMaterial\.emissiveColor=new B\.Color3\(\.22,\.15,\.07\)/,"Packed earth trails must retain a subtle brown ambient floor on shaded ridges.");
assert.match(html,/positions\.push\(x,renderedTerrainSurfaceAt\(x,z\)\+\.055,z\)/,"Packed earth trails must remain conformed to the rendered island surface.");
assert.match(workflow,/^  unified-inspector:/m,'All inspection phases must run under the single unified inspector job.');
assert.match(unifiedRunner,/scripts\/player-startup-smoke\.mjs/,'The unified inspector must retain the independent real Viking GLB startup regression.');

assert.match(html,/function loadCoastalPbrTexture\(url,name,gammaSpace\)/,
  'Arena V2 must load the shipped ambientCG colour, GL normal and roughness JPGs.');
assert.match(html,/new B\.Texture\(url,scene,false,true,B\.Texture\.TRILINEAR_SAMPLINGMODE/,
  'Coastal PBR files must be real mipmapped Babylon textures, not unused extracted assets.');
for(const file of ['sand-color.jpg','sand-normal-gl.jpg','sand-roughness.jpg']){
  assert.ok(html.includes('./assets/textures/'+file),'The live coastal material is missing its PBR map URL: '+file);
}
assert.match(html,/texture\.gammaSpace=gammaSpace/);
assert.match(html,/const coastalPbrRuntimeTargets=\{seabedMaterial:null,beachLayers:null\}/,
  'PBR texture callbacks must use pre-initialized targets and avoid temporal-dead-zone access.');
assert.match(html,/coastalPbrRuntimeTargets\.seabedMaterial=coastalSeabedMaterial/);
assert.match(html,/coastalPbrRuntimeTargets\.beachLayers=livingBeachLayers/);
const pbrApplyStart=html.indexOf('function applyCoastalPbrTexturesToScene()');
const pbrApplyEnd=html.indexOf('\n}\n',pbrApplyStart)+3;
const pbrApplySource=html.slice(pbrApplyStart,pbrApplyEnd);
assert.ok(pbrApplyStart>=0&&pbrApplyEnd>pbrApplyStart);
assert.ok(pbrApplySource.includes('coastalPbrRuntimeTargets.seabedMaterial')&&
  pbrApplySource.includes('coastalPbrRuntimeTargets.beachLayers'));
assert.doesNotMatch(pbrApplySource,/coastalSeabedMaterial|livingBeachLayers/,
  'The async PBR load callback must never read later lexical declarations directly.');
assert.match(html,/applyCoastalPbrTexturesToScene\(\)/,
  'The downloaded maps must replace fallback maps on the live scene materials.');
assert.match(html,/M\.sand\.diffuseTexture=texCoastalSand/);
assert.match(html,/coastalSeabedMaterial\.albedoTexture=texCoastalSand/);
assert.match(html,/bindCoastalPbrShaderTextures\(layer\.material\)/,
  'A map loaded after beach construction must update already-created shoreline shader materials.');
const sandMicroStart=html.indexOf('function makeCoastalSandDetailMap()');
const sandMicroEnd=html.indexOf('\n}',sandMicroStart)+2;
const sandMicroSource=html.slice(sandMicroStart,sandMicroEnd);
assert.ok(sandMicroStart>=0&&sandMicroEnd>sandMicroStart);
assert.match(sandMicroSource,/const size=512/,'The grain improvement must keep the same compact packed texture size.');
assert.match(sandMicroSource,/broad\*\.16\+medium\*\.34\+fine\*\.28\+grit\*\.14\+grain\*\.08/,
  'Visible 2.5–7.6 cm mineral grain bands must dominate instead of sub-pixel grain noise.');
assert.match(sandMicroSource,/height-\.5\)\*176/,'The mineral albedo must retain enough contrast to read in close-up captures.');
assert.match(sandMicroSource,/dx\*7\.8/,'The packed tangent normal must preserve visible grain relief.');
assert.match(html,/detailUvA=rotateUv\(warpedXZ\*\.82/);
assert.match(html,/detailUvB=rotateUv\(warpedXZ\*\.61/);
assert.match(html,/sandDetailAlbedo-\.5\)\*1\.16\*dryDetailFade/,
  'The close-up beach shader must expose the mineral albedo variation.');
assert.match(html,/sandDetailRoughness,\.38\*sandDetailFade/,
  'The mineral grains must modulate the visible roughness.');
assert.match(html,/sandDetailNormal\*1\.18\*dryDetailFade/,
  'The close-up beach shader must retain a visible micro-normal contribution.');
assert.match(html,/quartzGlint=smoothstep\(\.72,\.93,sandDetailAlbedo\)/,'Close sand must preserve subtle mineral glints.');
assert.match(html,/vec3 wetColor=dryColor\*vec3\(\.76,\.78,\.79\)/,'Wet sand must remain darker and cooler than dry sand.');
assert.match(html,/if\(detailDistance<54\.0\)/,
  'The higher-detail effect must stay distance-gated rather than adding global shader cost.');

assert.match(html,/textureMapsReady&&typeof material\?\.hasTexture==='function'/,
  'The live island gate must reject procedural fallback textures and check all three live shader bindings.');
assert.match(html,/prepareCoastalPbrTextures:\(options\)=>prepareCoastalPbrTextures\(options\)/,
  'The capture runner must be able to await real PBR map readiness.');

assert.match(html,/coastalWorkState=\(\)=>\(\{pending:!!beachWorkLayer/,
  'GroundDynamics must expose the private beach work state through its closure API.');
assert.match(html,/processCoastalWorkChunkForInspection\(\)/);
assert.match(html,/workState=GroundDynamics\.coastalWorkState\(\)/,
   'The inspection must obtain queue state through the GroundDynamics closure API.');
 assert.match(html,/while\(workState\.pending&&workState\.islandIndex===islandIndex/,
   'The inspection must process only pending work for the selected island.');
assert.match(html,/GroundDynamics\.processCoastalWorkChunkForInspection\(\)/);
assert.match(html,/return \{update,reset,cancelBeachWorkForIsland:index=>/);
assert.match(html,/GroundDynamics\.cancelBeachWorkForIsland\(previousIndex\)/);
console.log('COASTAL REFERENCE CONTRACT OK');

assert.ok(captureRunner.includes('api.captureCanvas()'),
  'Coastal reference images must be read directly from the WebGL canvas, not the HTML page');
assert.match(captureRunner, /const dataUrl = await withCaptureTimeout\(page\.evaluate\(\(\) => \{/,
  'Atmosphere phase captures must use a bounded WebGL canvas readback.');
assert.match(captureRunner, /api\.render\(\);\s*return api\.captureCanvas\(\);/,
  'Atmosphere captures must render and read the animated WebGL canvas directly.');
assert.match(captureRunner, /session\.send\('Page\.captureScreenshot'/,
  'A compositor PNG fallback must remain available when WebGL readback is unavailable.');
assert.ok(!captureRunner.includes("page.locator('#renderCanvas').screenshot"),
  'Do not wait for an animated canvas element to become visually stable before atmosphere captures.');
assert.ok(!captureRunner.includes('page.screenshot('),
  'Full-page screenshots can include menus/HUD and add unnecessary SwiftShader compositor cost');
assert.match(captureRunner, /assert\.equal\(boot\.build, EXPECTED_BUILD,/,
  'The coast capture must validate against the release validator instead of a hard-coded historical version.');
assert.match(captureRunner, /const EXPECTED_BUILD = process\.env\.EXPECTED_GAME_VERSION \|\| fs\.readFileSync\('VERSION', 'utf8'\)\.trim\(\)/,
  'The visual audit must derive its expected release from the canonical VERSION file.');
assert.match(validator, /VERSION_FILE = ROOT \/ "VERSION"/,
  'The release validator must load the canonical VERSION file.');
assert.match(html,/name="el-sin-nombre-build" content="__ELSN_GAME_VERSION__"/,
  'The source HTML must use the central version token, not an independently maintained number.');
assert.ok(builder.includes('VERSION_TOKEN = "__ELSN_GAME_VERSION__"') &&
  builder.includes('html = html.replace(VERSION_TOKEN, GAME_VERSION)'),
  'The release builder must replace HTML version markers from VERSION.');
assert.ok(builder.includes('atmosphere-system.js'),'The release builder must package the atmospheric shader module.');
assert.ok(builder.includes('window.__ELSN_ATMOSPHERE_CONTROLS'),'The atmospheric controls must be installed in the game runtime.');
assert.ok(builder.includes('atmosphereSystem.update(dt)'),'The atmosphere clock must be updated once per game frame.');
assert.ok(captureRunner.includes("id: 'dawn'"),'The scene inspector must capture dawn.');
assert.ok(captureRunner.includes("id: 'noon'"),'The scene inspector must capture noon.');
assert.ok(captureRunner.includes("id: 'dusk'"),'The scene inspector must capture dusk.');
assert.ok(captureRunner.includes("id: 'midnight'"),'The scene inspector must capture midnight.');
assert.ok(captureRunner.includes('state.sharedDirectionalLight'),'The night audit must respect the single shared directional-light slot.');
assert.ok(captureRunner.includes('state.sunDiscVisible') && captureRunner.includes('state.moonDiscVisible'),'The night audit must inspect the visible sun and moon discs, not a nonexistent second directional light.');
assert.ok(captureRunner.includes('state.directLightColor?.b > state.directLightColor?.r'),'The midnight audit must verify cool lunar direct-light colour.');
assert.match(html,/const vegetationTrailPaths=\[\],packedTrailMeshes=\[\]/, 'The game must keep direct references to its packed-trail meshes for deterministic test isolation.');
assert.match(html,/packedTrailMeshes\.push\(mesh\)/, 'Every generated packed trail must be registered for the test-only A/B capture.');
assert.match(html,/setPackedTrailVisible:\(enabled\)=>\{const trails=packedTrailMeshes/, 'The test-only API must isolate the packed-earth ribbon without changing normal gameplay.');
assert.match(captureRunner,/setPackedTrailVisible\(false\)/, 'The coast capture must produce an A/B frame with packed trails hidden.');
assert.match(captureRunner,/no-packed-trails\.png/, 'The no-trail comparison image must be included in the reference artifact.');
assert.match(captureRunner, /expectedCaptureCount: 36/,
  'The coastal reference must include 27 coast states plus nine mountain-occlusion states.');

assert.match(html,/await layer\.material\.forceCompilationAsync\(layer\.mesh,\{useInstances:false\}\)/,
  'The exact live beach material must compile on its island mesh before inspection.');
assert.doesNotMatch(html,/scene\.forceCompilationAsync\(layer\.mesh/,
  'The beach shader compile operation belongs to the material, not the scene.');
assert.match(html,/shader:\{ready:beachShaderReady,materialName:layer\.material\?\.name\|\|null,compileMs:beachShaderCompileMs\}/,
  'The prepared beach report must expose real shader readiness and compile time.');
assert.match(captureRunner,/manifest\.beachPreparation = \[\]/,
  'The coastal capture manifest must retain the per-time/tide sand preflight evidence.');
assert.match(captureRunner,/api\.prepareCoastalBeachState\(\{ islandIndex, timeoutMs: 120000 \}\)/,
  'The capture runner must explicitly prepare and validate the photographed island beach.');
assert.match(captureRunner,/assert\.equal\(beachPreparation\.ready, true/,
  'A coastal screenshot must be rejected when the visible beach, wet/dry state or foam is not ready.');
assert.match(captureRunner,/assert\.equal\(beachPreparation\.shader\?\.ready, true/,
  'A coastal screenshot must be rejected when the actual sand shader has not compiled.');
assert.match(captureRunner,/requestAnimationFrame\(\(\) => requestAnimationFrame\(resolve\)\)/,
  'The candidate beach must render two real frames after shader and PBR readiness before any screenshot is accepted.');

assert.match(captureRunner,/for \(const time of TIMES\)[\s\S]*?for \(const tide of TIDES\)[\s\S]*?for \(const cameraCase of CAMERAS\)/,
  'Four synchronized camera views must reuse one fully prepared beach state per unique time and tide.');

assert.match(captureRunner, /id: 'surf-20m', distance: 20, height: 5\.5, side: 'sea', targetOffset: -2\.5, targetY: 0\.1/,
  'The 20 m surf view must aim just landward of the true 1.085R waterline.');
assert.match(captureRunner, /const shorelineRadius = island\.r \* 1\.085/);
assert.match(captureRunner, /cameraCase\.side === 'sea' \? shorelineRadius \+ cameraCase\.distance/);
assert.match(captureRunner, /cameraCase\.side === 'sea' \? shorelineRadius \+ cameraCase\.targetOffset/);
assert.match(captureRunner, /id: 'ridge-occlusion'/,
  'The camera matrix must include a direct view across the main island ridge.');
assert.match(captureRunner, /36\/36 complete/,
  'The runner must assert and report all 36 captured views.');
assert.match(captureRunner, /no-shorebreaker-wash/);
assert.match(captureRunner, /no-ocean-normal-map/);
assert.match(captureRunner, /previous-ocean-normal/);
assert.match(captureRunner, /no-ocean-depth-alpha/);
assert.match(captureRunner, /no-ocean-vertex-alpha/);
assert.match(captureRunner, /no-ground-vertex-alpha/);
assert.match(captureRunner, /no-volumetric-shore-breaker/);
assert.match(captureRunner, /no-living-beach-layer/);
assert.match(captureRunner, /no-submerged-sand/);
assert.match(captureRunner, /no-continuous-shore-foam/);
assert.match(captureRunner, /'no-volumetric-shore-breaker': \['volumetricShoreBreakerVisible', 'VolumetricShoreBreaker'\]/,
  'The translucent breaker visibility must be checked in its isolated frame.');
assert.match(captureRunner, /assert.equal\(diagnostic.variantState\?\.\[field\], 0/);
assert.match(captureRunner, /assert.ok\(diagnostic.restoredVariantState\?\.\[field\] >= 1/);
assert.match(captureRunner, /oceanVertexAlphaEnabled/);
assert.match(captureRunner, /no-ocean-specular/);
assert.match(captureRunner, /no-ocean-reflection/);
assert.match(captureRunner, /oceanReflectionEnabled/);
assert.ok(builder.includes('const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc,window.__ELSN_ATMOSPHERE?.moonDisc,window.__ELSN_ATMOSPHERE?.moonHalo].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);'),'The packaged mirror must reserve the night-time moon disc and halo without reverting to the old append-first list.');
assert.match(html, /kind==='ocean-reflection'/);
assert.match(html,/oceanWhitecaps:\{algorithm:'gerstner-compression-jacobian-with-erosion'/,'The matched coast captures must expose open-sea whitecap diagnostics alongside the reflection diagnostics.');
assert.match(captureRunner, /no-short-vertex-waves/);
assert.match(captureRunner, /no-ocean-depth-tint/);
assert.match(captureRunner, /no-near-water-detail/);
assert.match(captureRunner, /no-shore-foundation/);
assert.match(captureRunner, /no-village-buildings/);
assert.match(html, /shoreFoundationMeshes\[i\]=shore/);
assert.match(html, /settlementGrounding:/);
assert.match(html, /coastalDiagnosticOverrides=\{disableShortVertexWaves:false,disableNearWaterDetail:false\}/);
assert.match(html, /if\(coastalDiagnosticOverrides.disableNearWaterDetail\)return 0/);
assert.match(html, /diagnosticOceanDepthTintColors=oceanDepthVertexColors.slice\(\)/);
assert.match(captureRunner, /Ensure lazily-created coast meshes exist before snapshotting their original state/);
assert.match(captureRunner, /const waterReflection = await api\.waitForWaterReflectionReady/);
assert.match(captureRunner, /api\.setWaterState\(\{ time: 37, tide: 'natural' \}\);[\s\S]{0,600}?const variantState = variant\.kind \? api\.setDiagnosticVariant\(variant\.kind, true\) : null;\s*\/\/ Recompute vertex waves after the source toggle/);
assert.match(captureRunner, /const restoredVariantState = variant\.kind \? api\.setDiagnosticVariant\(variant\.kind, false\) : null;/,
  'Diagnostic variants must be restored after the isolated frame.');
assert.match(captureRunner, /diagnosticCaptures\.length, 66/,
  'Three cameras must capture the baseline and eighteen independent A/B variants, including water reflection.');
assert.match(captureRunner, /no-island-heightfield/);
assert.match(captureRunner, /auditIslandGeometry/);
assert.match(captureRunner, /geometry-audit\.json/);
assert.match(contactSheet, /DIAGNOSTIC_VARIANTS/);
assert.ok(contactSheet.includes('36 CAPTURES + 66 DIAGNOSTIC A/B'),
  'The contact sheet must label all 36 baseline frames and 66 diagnostic A/B captures.');
assert.match(contactSheet, /ridge-occlusion/, 'The contact sheet must include the direct mountain-occlusion views.');
assert.match(contactSheet, /36 CAPTURES/, 'The contact sheet must label all 36 frames.');
assert.match(contactSheet, /no-ocean-reflection/, 'The contact sheet must include water reflection isolation.');
assert.match(contactSheet, /no-volumetric-shore-breaker/,
  'The contact sheet must include the isolated translucent breaker sheet.');
assert.match(contactSheet, /no-living-beach-layer/);
assert.match(contactSheet, /no-submerged-sand/);
assert.match(contactSheet, /no-continuous-shore-foam/);
assert.match(contactSheet, /ridge-occlusion__t037__natural__no-island-shadows\.png/, 'The contact sheet must include a shadow-isolation A/B panel.');
assert.match(captureRunner, /setIslandShadowReceiving\(false\)/, 'The ridge A/B frame must isolate the main-island shadow receiver.');
assert.match(html, /setIslandShadowReceiving:\(enabled\)=>/, 'Shadow isolation must remain available only through the test-mode hook.');
assert.match(workflow,/pull_request:[\\s\\S]*?feat\\/r05-nordic-ocean-optics/);
assert.match(workflow,/github.event.pull_request.head.ref == 'feat\\/r05-nordic-ocean-optics'/);
assert.match(workflow,/INSPECTOR_CAPTURE_REVIEW_ID: ELSN-ISLA1-06409-06410-R05/);
assert.match(workflow,/feat\\/r05-nordic-ocean-optics/);
assert.match(workflow,/BASELINE_COMMIT_SHA="7044b3dd85557ae8b88551ba92e1217061257d02"/,
  'R05 visual comparisons must use the exact R04 parent as ANTES.');
assert.match(workflow,/ELSN-ISLA1-06409-06410-R05/);
assert.match(workflow,/0\.6\.409 → 0\.6\.410 · R05/);
assert.doesNotMatch(workflow,/^concurrency:|^\s+concurrency:/m,
  'The Inspector must not wait behind a branch concurrency queue before it can clean up stale runs.');
assert.match(workflow,/name: Protect focused Island 1 capture from superseded general pushes[\s\S]*?CURRENT_RUN_IS_FOCUSED_CAPTURE:[\s\S]*?\[island-closeup-24-captures\][\s\S]*?\[coastal-smoke-4\][\s\S]*?gh run list --workflow coastal-reference\.yml[\s\S]*?gh run cancel/,
  'A focused close-up or four-frame smoke run must cancel older queued or running pushes before expensive work begins.');

// The coast solver and static foam profile caches are guarded by the assertions above.

// A/B road isolation is exercised by the 37th diagnostic image.

assert.ok(builder.includes('water_gpu_required_markers') && builder.includes('class NordicWaterGpuPlugin'),
  'The release build must install and validate the GPU ocean path.');
assert.match(captureRunner, /waterGpu\?\.materialReady/);
assert.match(captureRunner,/agreement\?\.mode,'gpu-vertex-displacement'/,
  'Coastal visual tests must validate the production GPU vertex-displacement renderer.');
assert.match(captureRunner,/agreement\?\.gpuReadback,false[\s\S]*?agreement\?\.requested,0[\s\S]*?agreement\?\.sampled,0/,
  'GPU-only validation must explicitly avoid synchronous CPU readback instead of expecting CPU vertex samples.');
assert.match(captureRunner,/agreement\?\.meshVertexCount[\s\S]*?agreement\?\.dynamicPositionUploads,0[\s\S]*?agreement\?\.dynamicNormalUploads,0/,
  'GPU ocean checks must preserve the complete mesh while requiring zero CPU position/normal uploads.');
assert.doesNotMatch(captureRunner,/assert\.equal\(agreement\?\.requested,\s*100/,
  'Do not reintroduce a CPU readback assertion after moving ocean displacement to the GPU vertex shader.');
assert.match(html,/const workComplete=!!activeFoam&&columnIndex===0&&!tidalFoamWorkPending/,
  'The sheet alpha probe must expose when every progressive angular slice has finished.');
assert.match(html,/const totalColumns=activeFoam\?activeFoam\.segments\+1:0/,
  'The progress counter must include the duplicated 2π column that closes the polar foam seam.');
assert.match(html,/const updatedColumns=activeFoam&&columnIndex!==null\?\(workComplete\?totalColumns:Math\.max\(0,Math\.min\(columnIndex,totalColumns\)\)\):0/,
  'Completed foam work must report all segments plus the duplicated seam column.');
assert.match(captureRunner,/diagnostics\.workComplete !== true[\s\S]*?requestAnimationFrame/,
  'The coastal probe must yield frames until the sheet update is complete before evaluating submerged alpha.');
assert.match(captureRunner,/assert\.equal\(beachWarmup\.updatedColumns, beachWarmup\.totalColumns/,
  'The coastal probe must verify every angular column, including the duplicated polar seam column.');
assert.match(captureRunner, /dynamicPositionUploads/);
assert.match(html,/function copyTidalPolarColumn\(values,rows,cols,components=1\)/,
  'Every polar coastal mesh must have an explicit final-column seam copier.');
assert.match(html,/angleValues\[segments\]=Math\.PI\*2;angleCos\[segments\]=angleCos\[0\];angleSin\[segments\]=angleSin\[0\]/,
  'The duplicated 360-degree column must use the exact first-column direction.');
assert.match(html,/function closeTidalFoamPolarSeam\(foam\)[\s\S]*?foam\.waveBodyPositions,waveBodyRows,cols,3[\s\S]*?foam\.washPositions,washRows,cols,3[\s\S]*?foam\.lastShoreline,foam\.retreatResidue,foam\.backwashVelocity,foam\.foamCenter/,
  'Foam, breaker, wash geometry and shoreline simulation state must share one closed seam.');
assert.match(html,/closeTidalFoamPolarSeam\(completedFoam\)/,
  'New coastal meshes must be closed before their initial upload.');
assert.match(html,/closeTidalFoamPolarSeam\(foam\)/,
  'Every completed coastal update must close the seam before uploading the three meshes.');
