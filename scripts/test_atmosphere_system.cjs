'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.window = global;
require(path.join(__dirname, 'nordic', 'atmosphere-system.js'));
const Atmosphere = global.NorseAtmosphereSystem;
assert.equal(typeof Atmosphere, 'function', 'NorseAtmosphereSystem must export a constructor');

const near = (a, b, epsilon = 1e-6) => Math.abs(a - b) <= epsilon;
assert.equal(Atmosphere.normalizeTime(25), 1, 'Hours above 24 must wrap to the next day');
assert.equal(Atmosphere.normalizeTime(-1), 23, 'Negative hours must wrap to the previous day');
assert.equal(Atmosphere.normalizeTime(48), 0, 'Two full days must wrap to midnight');

const dawn = Atmosphere.computeSolarState(6);
const noon = Atmosphere.computeSolarState(12);
const dusk = Atmosphere.computeSolarState(18);
const midnight = Atmosphere.computeSolarState(0);
const duskLighting = Atmosphere.computeLightingProfile(18);
const deepNightLighting = Atmosphere.computeLightingProfile(0);
const reusableState = { sunDirection: { x: 0, y: 0, z: 0 } };
assert.equal(Atmosphere.computeSolarState(12, reusableState), reusableState, 'Solar state must support allocation-free updates.');
assert.ok(duskLighting.hemisphereIntensity >= 0.56 && duskLighting.hemisphereIntensity <= 0.70 &&
  near(duskLighting.exposure, 1.035) && near(deepNightLighting.exposure, 1.035) &&
  near(duskLighting.contrast, 1.14) && near(deepNightLighting.contrast, 1.14),
  'Atmosphere lighting may change through sun/moon/ambient values, while shared image-processing settings stay stable to avoid scene-wide material invalidation.');
assert.ok(deepNightLighting.hemisphereIntensity >= 0.26 && deepNightLighting.hemisphereIntensity <= 0.30,
  'Night ambient fill must remain low enough for silhouettes and moonlight to read naturally.');
assert.ok(deepNightLighting.moonIntensity >= 0.33 && deepNightLighting.environmentIntensity >= 0.25 &&
  deepNightLighting.environmentIntensity <= 0.31 && deepNightLighting.exposure >= 1.00 &&
  deepNightLighting.exposure <= 1.04,
  'Night must be lit by the moon and a restrained environment, not broad high-exposure ambient light.');

assert.ok(Math.abs(dawn.altitude) < 1e-6, 'Sunrise must occur at the horizon');
assert.ok(noon.altitude > 0.99, 'The sun must reach a high noon position');
assert.ok(Math.abs(dusk.altitude) < 1e-6, 'Sunset must occur at the horizon');
assert.ok(midnight.altitude < -0.99, 'The sun must be below the horizon at midnight');
assert.ok(noon.daylight > 0.99 && noon.night < 0.01, 'Noon must be full daylight');
assert.ok(midnight.night > 0.99 && midnight.daylight < 0.01, 'Midnight must be full night');
assert.ok(dawn.twilight > 0.8 && dusk.twilight > 0.8, 'Dawn and dusk must contain twilight');
assert.ok(dawn.sunDirection.y > -0.01 && noon.sunDirection.y > 0.99);
assert.ok(dusk.sunDirection.y > -0.01 && midnight.sunDirection.y < -0.99);

assert.ok(near(Atmosphere.advanceTime(10, 150, 300, 1), 22), '150 seconds must advance half of a five-minute game day');
assert.ok(near(Atmosphere.advanceTime(22, 150, 300, 1), 10), 'The day clock must wrap after midnight');
assert.ok(near(Atmosphere.advanceTime(10, 150, 300, 2), 10), 'Double speed must advance a full 24-hour cycle');
assert.ok(near(Atmosphere.advanceTime(10, 0, 300, 1), 10), 'A paused/zero-delta update must preserve time');
assert.ok(near(Atmosphere.advanceElapsed(10, 1, 2), 12), 'Clouds, aurora and hearth flicker must follow doubled simulation speed');
assert.ok(near(Atmosphere.advanceElapsed(10, 1, 1), 11), 'Atmospheric animation time must follow the normal simulation clock');
assert.ok(near(Atmosphere.advanceElapsed(10, 1, 0), 10), 'Atmospheric animations must freeze when day speed is zero');

const source = fs.readFileSync(path.join(__dirname, 'nordic', 'atmosphere-system.js'), 'utf8');
const starSource = source.slice(source.indexOf('  function createStarTexture('), source.indexOf('  class AtmosphereSystem'));
assert.ok(starSource.includes("const width = Number.isFinite(size) && size >= 2048 ? 2048 : 1024;") &&
  starSource.includes("const count = width >= 2048 ? 1880 : 520;"),
  'Flagship sky must use the sharper 2K star map while lower graphics tiers retain the 1K texture budget.');
assert.ok(starSource.includes("0.22 + random() * 0.30") &&
  starSource.includes("0.42 + random() * 0.25") &&
  starSource.includes("0.72 + random() * 0.16"),
  'Stars must remain small pinpoints with only a tiny minority of brighter points.');
assert.ok(starSource.includes("bandCenter") &&
  starSource.includes("rgba(154,177,218,0.030)") &&
  starSource.includes("rgba(174,190,224,0.026)"),
  'The night sky must retain a very subtle irregular Milky Way haze.');
assert.doesNotMatch(starSource, /i\s*%\s*37|x\s*[-+]\s*3\.5|y\s*[-+]\s*3\.5/,
  'Stars must not use oversized cross-shaped diffraction spikes.');
assert.ok(source.includes("const starMapSize = this.quality === 'high' || this.quality === 'mobile-high' ? 2048 : 1024;") &&
  source.includes("starSample.a * nightFactor * (1.0 - stormFactor * 0.72) * 1.08"),
  'The high-detail map must be enabled only on high-headroom tiers and retain restrained star brightness.');
 // A slow mobile mesh-scoping pass must stop at the time budget instead of
 // overshooting it by scanning a fixed batch of 16 meshes.
 const performanceDescriptor = Object.getOwnPropertyDescriptor(global, 'performance');
 let syntheticClock = 0;
 try {
   Object.defineProperty(global, 'performance', {
     configurable: true,
     value: { now: () => syntheticClock }
   });
   const sliceHarness = Object.create(Atmosphere.prototype);
   const syntheticMeshes = Array.from({ length: 64 }, (_, index) => ({ index }));
   sliceHarness.scene = { meshes: syntheticMeshes };
   sliceHarness.isTouchDevice = true;
   sliceHarness._hearthMeshScanBudget = 384;
   sliceHarness._hearthMeshPendingJobs = [{
     hearth: {}, meshes: syntheticMeshes, cursor: 0, limit: syntheticMeshes.length,
     included: [], hasMatches: false, queued: true
   }];
   sliceHarness._hearthMeshScanStats = {
     pendingJobs: 1, pendingMeshes: syntheticMeshes.length, lastSliceMs: 0,
     maxSliceMs: 0, processedMeshes: 0, timeBudgetMs: 2
   };
   sliceHarness._enqueueNewHearthMeshes = () => {};
   sliceHarness._isHearthInfluenceMesh = () => {
     syntheticClock += 0.45;
     return false;
   };
   sliceHarness._processHearthMeshCacheWork();
   assert.ok(sliceHarness._hearthMeshScanStats.processedMeshes <= 6,
     'A mobile cache slice may overshoot the 2 ms budget by at most one mesh test.');
   assert.equal(sliceHarness._hearthMeshScanStats.pendingMeshes,
     syntheticMeshes.length - sliceHarness._hearthMeshScanStats.processedMeshes,
     'The bounded scan must preserve every unprocessed mesh for a later frame.');
   assert.ok(sliceHarness._hearthMeshScanStats.lastSliceMs <= 2.5,
     'A slow mesh-scoping test must not make the cache slice scan another 16-mesh batch.');
 } finally {
   if (performanceDescriptor) Object.defineProperty(global, 'performance', performanceDescriptor);
   else delete global.performance;
 }

for (const marker of [
  'VolumetricLightScatteringPostProcess',
  'CascadedShadowGenerator',
  'bloomEnabled = enabled',
  'NorseNightHearthPool_',
  'cloudLayerA',
  'cloudLayerB',
  'starsMap',
  'norseSunSurfaceVertexShader',
  'norseSunSurfaceFragmentShader',
  'NorseSunSurfaceMaterial',
  'sunAirMass',
  'rayleighBeta',
  'sunTransmittance',
  'limbDarkening',
  'granulationA',
  'this._moonDirectColor',
  'this._moonDirectSpecularColor',
  'setWeather(value)',
  'setClimate(value)'
]) {
  assert.ok(source.includes(marker), 'Atmosphere module is missing: ' + marker);
}
assert.ok(source.includes('const lunarBlend = smooth(0.18, 0.82, state.night)') &&
  source.includes('this.sunLight.direction.x = directX') &&
  source.includes('this.sunLight.intensity = mix(sunIntensity, moonIntensity, lunarBlend)') &&
  !source.includes("new B.DirectionalLight('NorseMoonDirectionalLight'"),
  'Sun and moon must share one continuously enabled directional slot with a smooth twilight hand-off.');

const sunSurfaceBody=source.slice(source.indexOf('    _createSunSurfaceMaterial() {'),source.indexOf('    _createMoonAndLights() {'));
assert.ok(sunSurfaceBody.includes("this.sunDisc.material = material")&&sunSurfaceBody.includes("attributes: ['position', 'normal']"),"The sun must reuse its existing disc and compute a procedural photosphere from its surface normals.");
assert.doesNotMatch(sunSurfaceBody,/MeshBuilder|new B\.(?:PointLight|DirectionalLight)/,"The realistic sun must not add meshes or lights.");
assert.equal((sunSurfaceBody.match(/\.join\('\\n'\);/g)||[]).length,2,"Both GLSL shader sources must use real newline separators.");
assert.doesNotMatch(sunSurfaceBody,/\.join\('\\\\n'\);/,"GLSL shader sources must not contain literal backslash-n sequences.");
assert.ok(source.includes("material.setColor3('sunColor', sunColor)")&&source.includes("material.setFloat('uTime', this.elapsedSeconds)"),"Solar colour and surface evolution must use the existing coalesced atmosphere update.");
assert.ok(source.includes("0.73 + 0.27 * pow(mu, 0.58)")&&source.includes("warmLimb"),"The solar disc must use limb darkening and warm edge response.");

assert.ok(source.includes('this._lightPosition.x = focus.x - directX * 180') && !source.includes('focus.add(sunVector.scale(180))'), 'Light positioning must not mutate the player or camera target.');
const firePoolBody = source.slice(source.indexOf('    _updateFirePool(state, focus) {'), source.indexOf('    update(dt, force) {'));
assert.ok(source.includes('this._fireCandidates = this.firePool.map(() => ({ h: null, d2: Infinity }))'), 'Night-fire selection must allocate its candidate slots once.');
assert.ok(firePoolBody.includes('const candidates = this._fireCandidates'), 'Night-fire selection must reuse its fixed candidate slots.');
assert.doesNotMatch(firePoolBody, /fireHearths\.filter|\.sort\(/, 'Night-fire updates must not allocate filter/map/sort chains.');
const localFireBody=source.slice(source.indexOf('    _enqueueNewHearthMeshes(source) {'),source.indexOf('    update(dt, force) {'));
assert.ok(localFireBody.includes('light.includedOnlyMeshes = nextMeshes') &&
  localFireBody.includes('const source = Array.isArray(scene.meshes) ? scene.meshes : []'),
  'Each hearth light must use a stable local mesh set rather than the camera-culled list.');
assert.ok(localFireBody.includes('now - this.lastFirePoolUpdate >= 0.75'),
  'Hearth selection and local-light membership must use a bounded cadence.');
assert.ok(source.includes('this._realElapsedSeconds += delta') && localFireBody.includes('const now = this._realElapsedSeconds'),
  'Local hearth selection and flicker must keep running when the solar clock is paused.');
assert.ok(localFireBody.includes('Select nearby hearths in daylight') &&
  localFireBody.includes('const activeNight = state.night > 0.18') &&
  source.includes('light.includedOnlyMeshes = this._fireFallbackMeshes') &&
  source.includes('this._fireFallbackMeshes = this.skyDome ? [this.skyDome] : []'),
  'Hearth light slots must stay permanently registered and use a harmless fallback target outside their range.');
assert.ok(!localFireBody.includes('.setEnabled('), 'The hearth pool must never toggle point-light shader slots at dusk.');
assert.ok(source.includes('const lunarBlend = smooth(0.18, 0.82, state.night)') &&
  source.includes('handoffAngle = Math.PI * lunarBlend') &&
  !source.includes('const useMoonDirectLight = state.night > state.daylight'),
  'The directional light must hand off smoothly between sun and moon without an abrupt 180-degree flip.');
assert.ok(!source.slice(source.indexOf('        this.moonDisc.visibility = visible;'),source.indexOf('      if (this.skyMaterial) {')).includes('.setEnabled('),
  'Moon visibility must fade through alpha instead of toggling mesh/light slots.');
assert.ok(source.includes('rayleighPhase') && source.includes('miePhase') &&
  source.includes('rayleighTransmittance') && source.includes('airMass') &&
  source.includes('aerosolPath') && source.includes('sunsetAlignment') &&
  !source.includes('vec3 duskZenith') && !source.includes('vec3 duskHorizon') &&
  !source.includes('sky += vec3(0.98, 0.39, 0.16) * horizonGlow'),
  'The sky must use solar-elevation and view-angle-driven Rayleigh/Mie scattering instead of a fixed dusk gradient.');
assert.ok(source.includes('getPerformanceSnapshot()') && source.includes('visualUpdate: summarize') &&
  source.includes('hearthSelection: summarize') && source.includes('directLighting: summarize') &&
  source.includes('skyAndCloudUniforms: summarize') && source.includes('waterMaterial: summarize') &&
  source.includes('postProcessing: summarize') && source.includes('p99Ms: percentile(.99)') &&
  source.includes("this._recordPerformanceSample('directLight'") &&
  source.includes("this._recordPerformanceSample('sky'") &&
  source.includes("this._recordPerformanceSample('water'") &&
  source.includes("this._recordPerformanceSample('post'"),
  'Atmosphere profiling must expose p50/p95/p99 for direct lighting, sky/cloud uniforms, water material, post-processing and hearth selection.');
assert.ok(!localFireBody.includes('computeWorldMatrix(true)'),
  'Hearth scoping must not force world-matrix rebuilds across the scene.');
assert.ok(source.includes('this.sunLight.setEnabled(true)'), 'The one directional light must remain enabled across day/night transitions.');

const updateBody = source.slice(source.indexOf('    update(dt, force) {'), source.indexOf('    dispose() {'));
assert.doesNotMatch(updateBody, /imageProcessing\.(?:exposure|contrast)\s*=\s*lighting\./,
  'The frame update must not mutate shared image-processing configuration.');
assert.ok(source.includes('const imageConfigs = new Set(') && source.includes('imageConfig.exposure = 1.035') && source.includes('imageConfig.contrast = 1.14'),
  'Image-processing values must be applied once to unique configuration objects during setup.');
assert.doesNotMatch(updateBody, /new B\.(?:Vector3|Color3|Color4)|B\.Color3\.Lerp/, 'Atmosphere updates must reuse frame-hot vectors and colours.');
assert.ok(source.includes("this._visualUpdateInterval = this.isTouchDevice"), "Mobile atmosphere visual updates must be paced to avoid redundant work.");
assert.ok(source.includes("this._visualUpdateAccumulator += delta") && source.includes("this._visualUpdateAccumulator < this._visualUpdateInterval"), "Atmosphere must preserve the solar clock while coalescing visual updates.");
assert.ok(source.includes("force !== true && this._visualUpdateAccumulator"), "Forced time/weather changes must still update the atmosphere immediately.");
assert.ok(source.includes('advanceElapsed(this.elapsedSeconds, delta, this.speed)'), 'Clouds, aurora and hearth animation must share the day clock speed.');
assert.ok(source.includes('TONEMAPPING_ACES') && source.includes('imageConfig.toneMappingEnabled = true'), 'The unified post-process must enable ACES tone mapping.');
assert.ok(source.includes("pipeline.bloomThreshold = this.quality === 'low' ? 0.99 : 0.96;") && source.includes("this._horizonDuskColor = new this.B.Color3(0.48, 0.22, 0.29)") && source.includes("this._dayAmbientColor = new this.B.Color3(0.70, 0.80, 0.94)"), 'Cinematic Nordic grading must preserve highlight detail and warm/cool separation.');
assert.ok(source.includes('B.ShadowGenerator.QUALITY_LOW') && source.includes('previous.usePercentageCloserFiltering = true'), 'Low graphics mode must retain shadows with reduced PCF cost.');
assert.ok(source.includes('never hardware ray tracing'), 'The WebGL runtime must explicitly describe its lighting effects as approximations.');
assert.ok(source.includes("this.highHeadroomQualityMobile = !!o.highHeadroomQualityMobile;") && source.includes("this.quality === 'mobile-high'"), 'Flagship touch devices must use the dedicated mobile-high tier.');
assert.ok(source.includes("const enabled = this.quality !== 'low';") && source.includes('pipeline.bloomEnabled = enabled;'), 'Bloom must remain active in Quality and be omitted only from the Performance profile.');
assert.ok(source.includes('pipeline.fxaaEnabled = !mobileHigh;'), 'Mobile-high must use native MSAA without an extra FXAA pass.');
assert.ok(source.includes("this.quality === 'high' && !this.isTouchDevice"), 'God rays and SSAO must remain desktop-only.');
assert.ok(source.includes("this.quality === 'low' || this.isTouchDevice"), 'Touch devices must not create the cascaded-shadow multipass.');
assert.ok(source.includes("const poolSize = this.quality === 'low' ? 1 : 2"), 'Mobile Quality must keep both local hearth lights enabled.');
assert.ok(source.includes("this._hearthMeshCache = new WeakMap()") &&
  source.includes("this._hearthMeshCacheEntries = new Map()") &&
  source.includes("this._hearthMeshPendingJobs = []") &&
  source.includes("this._hearthMeshScanBudget = this.isTouchDevice ? 384 : 768") &&
  source.includes("const timeBudgetMs = this.isTouchDevice ? 2.0 : 3.5") &&
  source.includes("performance.now() - started < timeBudgetMs") &&
  source.includes("if (performance.now() - started >= timeBudgetMs) break;") &&
  !source.includes("(end & 15)") &&
  source.includes("this._hearthMeshCacheDirty = false") &&
  localFireBody.includes("const firstNewMeshIndex = Math.min(this._hearthMeshCacheMeshCount, source.length)") &&
  localFireBody.includes("for (const [hearth, included] of this._hearthMeshCacheEntries)") &&
  source.includes("this._isHearthInfluenceMesh(mesh, job.hearth)") &&
  source.includes("this._processHearthMeshCacheWork()") &&
  source.includes("onMeshRemovedObservable") &&
  source.includes("this._hearthMeshCache.set(hearth, included)"),
  'Hearth influence lists absorb additions through a bounded per-frame queue and invalidate safely after removals.');
assert.ok(source.includes("mobileHigh ? 24") && source.includes("mobileHigh ? 0.24"), 'The flagship mobile profile must preserve the original bloom quality.');

const buildSource = fs.readFileSync(path.join(__dirname, 'build_site.py'), 'utf8');
const sourceHtml = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
assert.ok(sourceHtml.includes('B.DefaultRenderingPipeline'), 'The game must provide the existing default rendering pipeline to the atmosphere system.');
assert.ok(buildSource.includes('scripts/nordic/atmosphere-system.js'), 'The atmosphere runtime must be packaged.');
assert.ok(buildSource.includes('atmosphere_tag = \'<script src="./scripts/nordic/atmosphere-system.js"></script>\''), 'The atmosphere runtime must load synchronously before the main game script.');
assert.ok(buildSource.includes('html.index(atmosphere_tag) > html.index(game_runtime_marker)'), 'The atmosphere module must precede the monolithic game runtime.');
assert.ok(buildSource.includes('highHeadroomQualityMobile,reportedMemory'), 'The builder must pass GPU capability into the atmosphere quality selector.');
assert.ok(buildSource.includes('if(atmosphereSystem)atmosphereSystem.update(dt);'),
  'The single atmosphere clock must update from the world loop');
assert.ok(buildSource.includes('setTime:value=>atmosphereSystem.setTime(value)') &&
  buildSource.includes('setDayDuration:value=>atmosphereSystem.setDayDuration(value)') &&
  buildSource.includes('setWeather:value=>atmosphereSystem.setWeather(value)'),
  'Time, duration and weather controls must be exposed to diagnostics');

assert.ok(source.includes("if (visible > 0.001)") &&
  source.includes("if (this.sunDisc.visibility !== 0) this.sunDisc.visibility = 0;") &&
  source.includes("if (this.moonDisc.visibility !== 0) this.moonDisc.visibility = 0;") &&
  source.includes("material.setFloat('uTime', this.elapsedSeconds);"),
  'Hidden solar/lunar meshes must stop receiving per-tick transforms and shader writes, while visible bodies keep the original full update path.');

const coastalRunner = fs.readFileSync(path.join(__dirname, 'coastal-reference.mjs'), 'utf8');
const validatesMoonDisc =
  coastalRunner.includes('const moonDiscVisible = !!a.moonDisc && Number(a.moonDisc.visibility) > 0.001;') ||
  coastalRunner.includes('moonEnabled: Number(a.moonDisc?.visibility || 0) > 0.001,');
const validatesSharedLight =
  coastalRunner.includes('sharedDirectionalLight: !!directLight && !a.moonLight,') ||
  coastalRunner.includes('directionalLightEnabled: !!a.sunLight.isEnabled(),');
const validatesLunarEnergy =
  coastalRunner.includes('directLightIntensity: Number(directLight?.intensity || 0),') ||
  coastalRunner.includes('directLightIntensity: Number(a.sunLight.intensity || 0),');
assert.ok(validatesMoonDisc && validatesSharedLight && validatesLunarEnergy,
  'The coastal capture harness must validate the lunar disc and the single shared solar-lunar directional light.');
assert.ok(!coastalRunner.includes('moonEnabled: !!a.moonLight?.isEnabled()'),
  'The harness must not expect a separate moonLight object; the runtime reuses the sun light slot.');

console.log('OK unified atmosphere: 24-hour solar arc, twilight, moon/night state, configurable 300-second clock, layered clouds, stars, optional god rays, bloom, adaptive shadows and pooled hearth lighting.');
