'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');
const validator = fs.readFileSync('scripts/validate_release.py', 'utf8');
const dialogueRuntime = fs.readFileSync('scripts/npc-dialogue-runtime.js', 'utf8');
const source = fs.readFileSync('index.html', 'utf8');
const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const faunaCapture = fs.readFileSync('scripts/fauna-visual-capture.mjs', 'utf8');

for (const marker of [
  'const isLiveDynamicTexture=texture=>',
  'const dynamicTexturePrototype=B.DynamicTexture&&B.DynamicTexture.prototype;',
  '__elsnSafeOwnerEngine',
  '__elsnSafeUpdate',
  '__ELSN_DYNAMIC_TEXTURE_ENGINE_RECOVERIES',
  'textureEngine===engine',
  'updateDynamicTextureSafely(footprintTexture,footprintAtlas.textureData())',
  'updateDynamicTextureSafely(layer.coastalStateTexture,state.rgba)',
  'updateDynamicTextureSafely(skyTexture,false)',
  'layer.index!==activeBeachIslandIndex',
  'beachWorkScheduled=false;',
  'scene.onNewTransformNodeAddedObservable.add',
  'const pendingDiscovery=Array.from(discoveryQueue);discoveryQueue.clear();',
  'Array.from(discoveryQueue).filter',
  'const enemyAiInterval=isTouchDevice?(isConstrainedMobile?.05:(1/30)):(1/60);',
  'const companionAiInterval=isTouchDevice?(isConstrainedMobile?.0667:(1/30)):(1/60);',
  'lastObservedDrawCallsPerFrame',
  'currentDrawTotal-lastObservedDrawCallsTotal',
  'drawCallsCumulativeRaw',
  'diagnostic_ai_budget_marker',
  'diagnostic_ai_budget_replacement',
  'qualityDprCurrent=qualityDpr',
  'scene.createOrUpdateSelectionOctree(64,3)',
  'scene.onNewMeshAddedObservable.add',
  'scene.onMeshRemovedObservable.add',
  'function buildSpatialSelectionOctree()',
  'const installSpatialDynamicCandidateFilter=()=>{',
  'scene.getActiveMeshCandidates=()=>{',
  'spatialSelectionStats.dynamicFilterEnabled=installSpatialDynamicCandidateFilter();',
  'baseGetActiveMeshCandidates.call(scene)',
  'mesh.isInFrustum(frustumPlanes)',
  'scene.skipFrustumClipping',
  'await buildSpatialSelectionOctree()',
  'waitForInitialViewReadiness',
  'worldPreparationCoordinator.run([',
  "id:'initial-coast'",
  "id:'initial-view'",
  "coastalLoadMode:'active-island-plus-nearby-streaming'",
  "id:'active-island-coast'",
  'audioRequiredForEntry:false',
  'meshSelectionStaticIndexedMeshCount:spatialSelectionStats.staticIndexedMeshCount',
  'meshSelectionStaticWorldMatrixFreezeMs:spatialSelectionStats.staticWorldMatrixFreezeMs',
  'meshSelectionDynamicContentRatio:spatialSelectionStats.dynamicContentRatio',
  'meshSelectionDynamicSamplesByReason:spatialSelectionStats.dynamicSampleNamesByReason',
  'spatialVegetationMotionPattern=/^(?:mixedForestTree|treeCanopyWindPivot|fallingTree|fallingForestTree)/i',
  'created-after-octree',
  'octree-initial-dynamic',
  'meshSelectionOctreeEnabled:spatialSelectionStats.enabled',
  'let qualityLabAdaptiveActive=false;',
  'qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)',
  "const qualityLabEnabled=qualityLabParams.get('debug')==='1';"
]) {
  assert.ok(builder.includes(marker), 'Missing mobile stability guardrail: ' + marker);
}

assert.ok(builder.includes('audit_discovery_replacement = """'), 'The full scene scan must be replaced with queued root discovery.');
assert.ok(builder.includes('untracked_replacement = "const untrackedRoots=Array.from(discoveryQueue)'), 'The second full scene scan must be replaced with queue diagnostics.');
assert.ok(builder.includes('beach_cancel_api_marker = '), 'The build must expose coastal cancellation through GroundDynamics, which owns the private job state.');
assert.ok(builder.includes('GroundDynamics.cancelBeachWorkForIsland(previousIndex);'), 'Island switches must cancel coastal work through the owning subsystem API.');
assert.ok(!builder.includes('if(beachWorkLayer&&beachWorkLayer.index===previousIndex)'), 'The outer island switch must never access the IIFE-private beachWorkLayer variable.');
assert.ok(validator.includes('cancelBeachWorkForIsland:index=>'), 'Release validation must require the scoped coastal cancellation API.');
assert.ok(source.includes('function auditHabitableStructures(applyRepairs=true)'), 'Habitable structure integrity audit must remain present.');
assert.ok(source.includes('function processBeachWorkChunk()'), 'Incremental coastal simulation must remain present.');
assert.ok(source.includes('function animateWater(dt)'), 'Animated water system must remain present.');
assert.ok(source.includes('const groundRecoveryRetryState=new WeakMap()'), 'Failed ground recovery must be cached per actor to avoid repeating expensive shoreline searches every frame.');
assert.ok(source.includes('GROUND_RECOVERY_RETRY_MS=900'), 'Ground recovery retries must be time-bounded while preserving eventual recovery.');
assert.ok(source.includes('candidates.sort((a,b)=>a.score-b.score)'), 'Safe landing candidates must be tested nearest-first and stop at the first valid point.');
assert.ok(source.includes('if(!onShip&&!playerAirborne&&recoverGroundActor(player.root,realPlayerReady?REAL_PLAYER_ROOT_GROUND_OFFSET:.08,.70))'), 'The player update must use the throttled recovery path instead of repeating an exhaustive search every frame.');
assert.ok(source.includes('groundRecovery:{...groundRecoveryDiagnostics'), 'Ground recovery search cost and retry counters must be included in runtime diagnostics.');
assert.ok(source.includes('function updateWildlife(dt)'), 'Wildlife behavior must remain present.');
assert.ok(faunaCapture.includes('wildlifeSpawnPositionById') &&
  faunaCapture.includes('const bodyCenter=sampledBodyCenter;') &&
  faunaCapture.includes('const horizontalOffset=rawMeasuredOffset;') &&
  !faunaCapture.includes('sampledBodyCenter.x+actorDelta.x') &&
  faunaCapture.includes('initialPosition:animal.position') &&
  faunaCapture.includes('min.x+actorDelta.x'),
  'Fauna capture must anchor measured world-space bounds to the same live-position snapshot, then apply only movement since that sample; the original spawn position remains a separate pivot diagnostic.');
assert.ok(source.includes('function update(dt){'), 'The full game world update must remain present.');
assert.ok(source.includes('function updateGroundActorRescueSlices(dt)') &&
  source.includes('deferredUntilElapsedMs:8500') &&
  source.includes('const maxActorsPerFrame=isTouchDevice?2:4;') &&
  source.includes("worldUpdatePhase='NPC ground rescue (sliced)'") &&
  !source.includes('update.landRecoveryAccumulator>=.65'),
  'NPC and guard ground recovery must be delayed through the entry grace and processed in bounded per-frame slices, without removing any actor recovery.');
assert.ok(validator.includes('"const PLAYER_GROUND_NORMAL_REFRESH_INTERVAL_MS=75;"') &&
  validator.includes('"const PLAYER_GROUND_NORMAL_REFRESH_DISTANCE_SQ=.32*.32;"') &&
  validator.includes('"playerGroundNormalSampleFrame!==playerGroundNormalUpdateFrame"') &&
  validator.includes('"const normal=getPlayerGroundNormal(player.root.position.x,player.root.position.z);"') &&
  validator.includes('or "const normal=refreshPlayerGroundNormal(player.root.position.x,player.root.position.z);" in index_html'),
  'The release validator must accept the bounded player-ground sampling scheduler and reject the previous per-frame forced refresh.');
assert.ok(source.includes('const PLAYER_GROUND_NORMAL_REFRESH_INTERVAL_MS=75;') &&
  source.includes('const PLAYER_GROUND_NORMAL_REFRESH_DISTANCE_SQ=.32*.32;') &&
  source.includes('function getPlayerGroundNormal(x,z){') && source.includes('playerGroundNormalRequestCount++') && source.includes('reuseRequests:playerGroundNormalReuseCount') &&
  source.includes('else getPlayerGroundNormal(player.root.position.x,player.root.position.z);') &&
  source.includes('const normal=getPlayerGroundNormal(player.root.position.x,player.root.position.z);') &&
  source.includes('playerGroundNormalSampleFrame!==playerGroundNormalUpdateFrame'),
  'Player slope sampling must be time/distance bounded and reused between refreshes without changing per-frame grounding or collision.');
assert.ok(source.includes('if(!sameIsland&&!grassStreamPromise)') && source.includes('if(sameIsland&&!force){grassSameIslandSkipCount++;return;}') && source.includes('grassStreamBuildCount++'), 'Full-island Quality ground cover must only rebuild when the active island changes, not when the player walks across it.');
assert.ok(builder.includes("playerGroundNormalSampling:window.__ELSN_PLAYER_GROUND_NORMAL_DIAGNOSTICS__") &&
  validator.includes('"playerGroundNormalSampling:window.__ELSN_PLAYER_GROUND_NORMAL_DIAGNOSTICS__"'),
  'The runtime report must expose the bounded ground-normal sampler counters without running a diagnostic scan every frame.');
assert.ok(builder.includes('qualityGrassDensity'), 'The release must keep its full-density Quality grass field.');
assert.ok(builder.includes('grass_coverage_marker') && builder.includes('grass_coverage_replacement') && builder.includes('const centerX=Number.isFinite(focusX)?focusX:island.x') && builder.includes('const radius=Math.min(92,safeLandRadius);') && builder.includes('grassDistribution:grassDebugIslandStats.map'), 'The initial grass patch must remain bounded to a safe 92 m player-centered radius and expose per-island target/placed coverage for acceptance.');
assert.ok(builder.includes("const qualityRuntimeAdaptiveActive=!isPerformanceMode;") &&
  builder.includes("const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));") &&
  builder.includes("gpu-pressure-inferred") && builder.includes("cpu-bound-native-resolution-preserved") &&
  builder.includes("headroom-recovery") && builder.includes("window.__ELSN_ADAPTIVE_RESOLUTION_TEST__=()=>{"),
  'Quality mode must use the 72% bounded adaptive scale, distinguish GPU, render-submission and pure world-update pressure, and recover gradually.');
const optionalNpcStart=builder.indexOf('optional_npc_scheduler_code = r"""');
const optionalNpcEnd=builder.indexOf('\n"""',optionalNpcStart+'optional_npc_scheduler_code = r"""'.length);
const optionalNpcScheduler=optionalNpcStart>=0&&optionalNpcEnd>optionalNpcStart?builder.slice(optionalNpcStart,optionalNpcEnd):'';
assert.ok(optionalNpcScheduler.includes("const initialNpcBudget=typeof getInitialNpcVisualBudget==='function'?getInitialNpcVisualBudget():1;") &&
  optionalNpcScheduler.includes(".slice(0,initialNpcBudget)") &&
  optionalNpcScheduler.includes("const startupStable=samples.length>=12&&averageFps>=48&&Number.isFinite(p95)&&p95<=22;") &&
  optionalNpcScheduler.includes("const startupGraceMs=2500,spatialWaitMs=4500,startupFallbackMs=6500;") &&
  optionalNpcScheduler.includes("if(elapsedSinceEntry<startupGraceMs||(!spatialReady&&elapsedSinceEntry<spatialWaitMs)||(!startupStable&&elapsedSinceEntry<startupFallbackMs)){") &&
  optionalNpcScheduler.includes("policy:'2.5s grace; prefer 48 FPS and p95 <=22ms; spatial index gets 4.5s maximum; 6.5s hard fallback'") &&
  !optionalNpcScheduler.includes("faunaReady") && !optionalNpcScheduler.includes("averageFps<") &&
  builder.includes("scheduleNearbyNpcVisualUpgrades()"),
  'The mobile NPC scheduler must start promptly, validate the same one-warrior/one-civilian budget as the loader, and hand off to nearby visual upgrades without an FPS or fauna dependency.');
assert.ok(builder.includes('distance>115') &&
  builder.includes('nearbyNpcVisualSnapshot()') &&
  builder.includes("state:'queued-after-entry',gameplayReady:true,modelsReady:false") &&
  builder.includes("startupResourceSnapshot.npcVisuals") &&
  builder.includes("scheduleOptionalNpcModels();") &&
  !builder.includes("startupResourceSnapshot.npcVisuals.nearbyFallbackCount!==0"),
  'The selector may open with functional procedural NPC bodies; GLB upgrades are queued after entry and the resource gate checks gameplayActorsReady rather than requiring zero visual fallbacks.');
assert.ok(builder.includes('lastSliceCpuMs:Number(beachWorkLastSliceMs.toFixed(3))') && builder.includes('maxSliceCpuMs:Number(beachWorkMaxSliceMs.toFixed(3))') && builder.includes('progressPct:'), 'Coastal diagnostics must separate per-slice CPU cost from cumulative work and report progress.');
assert.ok(builder.includes('grassRandomState=0x6d2b79f5') &&
  builder.includes('const grassRandom=()=>{') &&
  builder.includes('const grassRand=(min,max)=>min+grassRandom()*(max-min);') &&
  builder.includes('grassIslandSeed=2166136261') &&
  builder.includes('grassRandomState=(grassIslandSeed^Math.imul(islandIndex+1,0x9e3779b1))>>>0;') &&
  builder.includes('grass_function.replace("Math.random()", "grassRandom()")') &&
  builder.includes('grass_function.replace("rand(", "grassRand(")'),
  'Vegetation placement must use a stable, versioned per-island PRNG so patrols and before/after captures are reproducible.');
assert.ok(builder.includes('phase_timing_helpers') && builder.includes('setWorldUpdatePhase(') && builder.includes('getWorldPhaseTimingSnapshot()'), 'The release must time each existing world-update phase.');
for(const phase of ['environment / island streaming','environment / grass streaming','environment / shadow caster maintenance','environment / settlement integrity','environment / atmosphere','environment / water simulation','environment / wildlife simulation']) assert.ok(builder.includes(phase),'Environment profiling must retain separate measurements: '+phase);
assert.ok(builder.includes('enemy_ai_lod_marker =') && builder.includes("if(isTouchDevice&&dist>18&&e.state!=='attack'&&e.stun<=0){") && builder.includes('const mobileAiInterval=dist>70?1.0:(dist>36?.45:.20);'), 'Distant touch-device enemies must use distance-based AI cadence while nearby combat remains full-rate.');
assert.ok(builder.includes("nativeFlightClip.goToFrame(nativeFlightClip.from+(nativeFlightClip.to-nativeFlightClip.from)*.5)") &&
  builder.includes("alignment:{source:'native-Fly-midpoint'") &&
  builder.includes("alignmentDot<.995"), 'Gull orientation must be corrected from the evaluated Fly pose and reject a tilted residual body axis.');
assert.ok(builder.includes('alignAxis=(from,to)') &&
  builder.includes("const groups=inst.animationGroups||[],nativeFlightClip=groups.find(group=>/fly/i.test(String(group.name||'')))||null,fly=nativeFlightClip;") &&
  builder.includes("rightHindLeg:{node:rightHindLeg},animationGroup:nativeFlightClip") &&
  builder.includes("nativeFlightClip.start(true,1,nativeFlightClip.from,nativeFlightClip.to)") &&
  !builder.includes("addFlightTrack(") && !builder.includes("Seagull_Flight_Loop_"),
  'Gulls must use the complete native GLB Fly clip with all anatomical pivots, without a redundant synthetic animation.');
assert.ok(!builder.includes('actor.computeWorldMatrix(true);const worldAxis=B.Vector3.TransformNormal(axis,actor.getWorldMatrix())'), 'Per-frame gull animation must not calculate/invert joint matrices.');
assert.ok(builder.includes('mapDrawMaxMs') && builder.includes('window.__elSinNombreWaterTelemetrySnapshot=()=>({'), 'The release must measure minimap cost and keep water telemetry lightweight.');
assert.ok(builder.includes('auditHabitableStructures.discoveryQueue') && builder.includes('evaluateHabitableStructureCached') && builder.includes('habitableAuditLastCacheHits'), 'The structure audit must discover new buildings incrementally and cache unchanged ground proofs.');
assert.ok(validator.includes('enemyAiRateCapHz:isConstrainedMobile?20:(isTouchDevice?30:60)'), 'Release validation must check the mobile AI budget.');
assert.ok(validator.includes('reportVersion:\'79\',build:\'{EXPECTED_VERSION}\''), 'Release must carry diagnostic report 79.');
assert.ok(validator.includes('VERSION_FILE = ROOT / "VERSION"') &&
  validator.includes('EXPECTED_VERSION = VERSION_FILE.read_text(encoding="utf-8").strip()'),
  'Release validator must target the version in the single canonical VERSION file.');
assert.ok(builder.includes("const useCpuSkinning=forceCpuSkinning||(!forceGpuSkinning&&softwareSkinningRenderer)") && builder.includes("skinningMode:useCpuSkinning?'cpu':'gpu'"),
  'Hardware mobile GPUs must use GPU skinning by default; CPU remains explicit diagnostics/software fallback, and the exact path is recorded per animal.');
assert.ok(builder.includes("forestPlantingStartedAt") && builder.includes("Plantación inicial de bosque") && builder.includes("plantForestForIsland(idx,isInitial=false)") && builder.includes("plantedForestIslands.add(idx)") && builder.includes("await yieldStartupFrame()") && builder.includes("tree_push_replacement"),
  'The initial forest must be planted in bounded frame slices and expose a startup timing task.');
assert.ok(builder.includes("timer=setTimeout(()=>{if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);finish();},50)"),
  'Startup work slices must fall back after 50 ms when requestAnimationFrame is throttled.');
assert.ok(builder.includes('mobile_memory_policy_marker') && builder.includes('isMobilePeakMemorySensitive'), 'Memory-sensitive scheduling must be independent from the selected graphics profile.');
assert.ok(builder.includes('GLB_IDENTITY_COMPARE_CHUNK_BYTES=256*1024'), 'GLB identity checks must compare bounded chunks instead of duplicating full files into ArrayBuffers.');
assert.ok(builder.includes('player_import_start_marker') && builder.includes('let playerHumanLoadPromise=Promise.resolve(null);'), 'The protagonist GLB import must be deferred until static world construction has finished.');
const activeIslandStreamingMarkers=['ensureIslandTerrain(index)','scheduleIslandContentStreaming(index)','islandTerrainMeshes[index]=mesh',"terrainStreamingMode:'active-island-plus-nearby-streaming'",'isFarLod?28:Math.min(360','ensureIslandFarTerrain(index)','syncActiveBeachIsland();','syncActiveTidalFoamIsland();'];
assert.ok(activeIslandStreamingMarkers.every(marker=>builder.includes(marker)), 'The active island streaming contract is incomplete. Missing: '+activeIslandStreamingMarkers.filter(marker=>!builder.includes(marker)).join(', '));
assert.ok(builder.includes('recordStartupTask(\'Geometría de costa de isla activa\''), 'Initial coastline construction must be measured as a loading task.');
assert.ok(html.includes('syncNordicWaterReflectionIsland();') && html.includes('await yieldWaterReflectionBuildFrame();') && html.includes('nordicWaterMirror.renderList=nextRenderList') && builder.includes("waterReflection:'render-loop'") && builder.includes("const reflectionWarmupPromise=syncNordicWaterReflectionIsland();") && builder.includes("Promise.resolve(reflectionWarmupPromise).then(") && builder.includes("recordStartupTask('Lista inicial de reflejos nórdicos'") && !builder.includes("await reflectionWarmupPromise"), 'Water reflections must start during loading but build progressively and asynchronously in the render loop, outside the blocking worldReady gate.');

assert.ok(builder.includes('identity_start_guard_marker') && builder.includes('identityStartupTriggered=false'), 'The preflight identity gate must be idempotent.');
assert.ok(builder.includes('fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;') && builder.includes('gameplayAgeSeconds:startupTimeline.gameStartedAt?') && builder.includes('gameplaySamples:fpsFrameSampleCount') && builder.includes('gameplaySampleWarmup:fpsFrameSampleCount<90'), 'Gameplay FPS diagnostics must discard startup frames and report gameplay sample readiness.');
const beginSagaStart=html.indexOf("} function beginSaga()");
const beginSagaEnd=html.indexOf("let newSagaStarting",beginSagaStart);
const beginSaga=beginSagaStart>=0&&beginSagaEnd>beginSagaStart?html.slice(beginSagaStart,beginSagaEnd):'';
assert.ok(html.includes('const startupWarmupIntervalMs=400;') &&
  html.includes('const startupWarmupRenderDue=firstFrameRendered&&!startupAssetsReady&&!gameStarted&&!document.hidden&&now>=startupWarmupRenderNextAt;') &&
  html.includes('if(!firstFrameRendered||startupAssetsReady||gameStarted||startupProbeActive||startupWarmupRenderDue){') &&
  html.includes("state:'complete-before-menu'") &&
  !html.includes('if(gameStarted||startupProbeActive){'),
  'The loading screen must progressively submit prepared world assets to the renderer without advancing gameplay simulation before the 50 FPS playable gate, while retaining a 60 FPS target.');
assert.ok(builder.includes("state:'building-before-entry'") &&
  builder.includes("spatialIndexBuilt=await buildSpatialSelectionOctree()") &&
  builder.includes("spatialIndexState.state='failed-before-entry'") &&
  builder.includes("spatialResult={ready:spatialIndexState.state==='ready',deferred:false") &&
  !builder.includes("setTimeout(scheduleSpatialIndex,300)") &&
  builder.includes("await resetCampaignForNewGame()") &&
  builder.includes("verifyStartupFramePacing") &&
  builder.includes("startupResourceSnapshot.fpsGate=startupFpsGate;") &&
  builder.includes("const targetFps=60;") &&
  builder.includes("const minimumPlayableFps=50;") &&
  builder.includes("sampleFloor=Math.max(100,Math.floor(minimumPlayableFps*probeDurationMs/1000*.9))") &&
  builder.includes("frameBudgetMs=1000/targetFps") &&
  builder.includes("framesWithinTargetBudgetPct:withinBudgetPct") &&
  builder.includes("probeDurationMs=2000") &&
  builder.includes("const performanceWithinTarget=samples.length>=sampleFloor&&averageFps>=targetFps*.995") &&
  builder.includes("const ready=firstFrameRendered===true&&!!scene&&Array.isArray(scene.meshes)&&scene.meshes.length>0;") &&
  builder.includes("const playableFrameBudgetMs=1000/minimumPlayableFps;") &&
  builder.includes("const performanceWithinPlayableFloor=samples.length>=sampleFloor&&averageFps>=minimumPlayableFps*.995") &&
  builder.includes("const performanceStable=performanceWithinPlayableFloor") &&
  builder.includes("const entryAllowed=ready&&performanceWithinPlayableFloor;") &&
  builder.includes("minimumPlayableFps=50") &&
  builder.includes("startupFpsGateAttempts") &&
  builder.includes("const startupFpsGateMaxAttempts=4;") &&
  builder.includes("while(startupFpsGate.entryAllowed!==true&&startupFpsGateAttempts<startupFpsGateMaxAttempts)") &&
  builder.includes("status:'bounded-entry-below-50fps'") &&
  builder.includes("degradedEntry:true") &&
  builder.includes("performanceStable:false") &&
  builder.includes("targetReached:false") &&
  builder.includes("maxProbeAttempts=startupFpsGateMaxAttempts") &&
  builder.includes("const startupFpsGateProbeHistory=[]") &&
  builder.includes("startupFpsGateProbeHistory.push({...startupFpsGate})") &&
  builder.includes("startupFpsGate.probeHistory=startupFpsGateProbeHistory") &&
  !builder.includes("while(startupFpsGate.entryAllowed!==true){") &&
  builder.includes("entryAllowed,performanceWithinTarget,performanceWithinPlayableFloor") &&
  builder.includes("startupResourceSnapshot.fpsGate.entryAllowed!==true") &&
  !builder.includes("startupResourceSnapshot.fpsGate.ready!==true") &&
  builder.includes("startupResourceSnapshot.shaderWarmup.completeBeforeMenu!==true") &&
  builder.includes("scope:'active island and initial camera frustum material vertex-feature variants'") &&
  builder.includes("completeBeforeMenu:true") &&
  builder.includes("deferredMaterialVariants:deferredVariants.size") &&
  builder.includes("pendingMaterialVariants:0") &&
  !builder.includes("const startDeferredShaderWarmup=()=>") &&
  !builder.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__") &&
  !beginSaga.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__"),
  'The campaign reset, active-island shader variants and device-specific frame gate must finish before the selector; distant-island shader variants remain deferred until streaming.');
const gameplayTransitionStart=builder.indexOf('gameplay_transition_replacement = ');
const gameplayTransitionEnd=builder.indexOf('if html.count(gameplay_transition_marker)',gameplayTransitionStart);
const gameplayTransition=gameplayTransitionStart>=0&&gameplayTransitionEnd>gameplayTransitionStart?builder.slice(gameplayTransitionStart,gameplayTransitionEnd):'';
assert.ok(gameplayTransition.includes("document.body.classList.add('game-running')") &&
  gameplayTransition.includes("introOverlay.classList.remove('open')") &&
  !gameplayTransition.includes("watchdog-3200ms") &&
  !gameplayTransition.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__") &&
  !gameplayTransition.includes("campaignTransition"),
  'The new-game handoff is synchronous; the playable area is prepared before the menu and distant shader variants remain a non-blocking idle task.');
const gateStart=builder.indexOf('startup_gate_code = """');
const gateEnd=builder.indexOf('\n"""',gateStart+'startup_gate_code = """'.length);
const gate=gateStart>=0&&gateEnd>gateStart?builder.slice(gateStart,gateEnd):'';
const startupGateBarrierEnd=gate.indexOf("window.__ELSN_STARTUP_RESOURCE_GATE__=");
const startupGateBarrier=startupGateBarrierEnd>=0?gate.slice(0,startupGateBarrierEnd):'';
assert.ok(builder.includes('startup_handoff_marker') &&
  builder.includes("if(!startScreenShown){") && builder.includes("scene.render();") &&
  builder.includes("window.__ELSN_STARTUP_RESOURCE_GATE__.ready!==true") &&
  builder.includes("window.__ELSN_WORLD_PREPARATION__.status!=='ready'") &&
  !builder.includes("window.__ELSN_SPATIAL_BUILD_PROMISE__=spatialBuildPromise") &&
  gate.includes("id:'initial-coast'")&&gate.includes("id:'initial-view'")&&
  startupGateBarrier.includes("await buildSpatialSelectionOctree()")&&!startupGateBarrier.includes("await scene.whenReadyAsync()")&&
  !startupGateBarrier.includes("await loadWildlifeModels()")&&!startupGateBarrier.includes("await startupAudioPreload")&&
  builder.includes("showStartScreen();") && builder.includes("window.__elSinNombreStartupSmoke.worldReady=true;"),
  'The startup handoff verifies all 13 islands, complete coast systems and full vegetation under the loading screen before opening gameplay.');
assert.ok(builder.includes("continueUnnamedButton.addEventListener('pointerup',startUnnamedIdentity,{once:true})"), 'The anonymous identity action must support touch pointer-up as well as click.');
assert.ok(builder.includes("continueWithNameButton.addEventListener('pointerup',startNamedIdentity,{once:true})"), 'The named identity action must support touch pointer-up as well as click.');
assert.ok(builder.includes('isMobilePeakMemorySensitive=!!(isIOSDevice||isTouchDevice)'), 'The memory policy must serialize large asset imports on every mobile device without switching the graphics profile.');
assert.ok(builder.includes('civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive'), 'iOS/Adreno 650 startup must not prefetch a second large NPC GLB concurrently.');
assert.ok(builder.includes('wildlifeBlobs.delete(kind)') && builder.includes('startupWildlifeCompressedBytes'), 'Wildlife source GLBs must be released after their complete species batch is imported.');
assert.ok(builder.includes('await playerHumanLoadPromise;') &&
  builder.includes('let npcStartupPromise=Promise.resolve(0);') &&
  builder.includes("state:'queued-after-entry',gameplayReady:true,modelsReady:false") &&
  builder.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'") &&
  builder.includes("scheduleOptionalNpcModels();") &&
  builder.includes("fauna:'loading-before-entry'") &&
  !builder.includes('await npcStartupPromise;') &&
  !builder.includes('await preloadNearbyNpcVisualUpgradesBeforeEntry('),
  'Mobile startup requires the protagonist and functional initial NPC actors before entry; secondary NPC GLBs upgrade after entry, while the fauna barrier remains complete before the menu.');
assert.ok(optionalNpcScheduler.includes("const initialNpcBudget=typeof getInitialNpcVisualBudget==='function'?getInitialNpcVisualBudget():1;") &&
  optionalNpcScheduler.includes("const startupStable=samples.length>=12&&averageFps>=48&&Number.isFinite(p95)&&p95<=22;") &&
  optionalNpcScheduler.includes("const startupGraceMs=2500,spatialWaitMs=4500,startupFallbackMs=6500;") &&
  optionalNpcScheduler.includes("if(elapsedSinceEntry<startupGraceMs||(!spatialReady&&elapsedSinceEntry<spatialWaitMs)||(!startupStable&&elapsedSinceEntry<startupFallbackMs)){") &&
  optionalNpcScheduler.includes("requestedWarriors=requiredWarriors.length") &&
  optionalNpcScheduler.includes("requestedCivilians=requiredCivilians.length") &&
  !optionalNpcScheduler.includes('faunaReady') && !optionalNpcScheduler.includes('averageFps<') &&
  builder.includes('scheduleNearbyNpcVisualUpgrades()'),
  'The post-entry NPC upgrade must use the loader-matched initial mobile roster and a bounded spatial-index handoff without waiting for fauna or an FPS threshold.');
assert.ok(html.includes('timer=setTimeout(()=>controller.abort(),120000)') && html.includes('Promise.race([readCivilianHumanCache(),new Promise(resolve=>setTimeout(()=>resolve(null),4000))])') && html.includes("LoadAssetContainerAsync('',objectUrl,scene,null,'.glb'),blob.size,120000)"), 'Deferred NPC downloads and imports must have bounded timeouts, and a slow Service Worker cache lookup must not stall civilian loading.');
assert.ok(builder.includes("state:'building-during-loading'") &&
  builder.includes('const smokeWarmupPromise=prepareAmbientSmokePuffs();') &&
  builder.includes('Promise.resolve(smokeWarmupPromise).then(') &&
  builder.includes("recordStartupTask('Piscinas de humo ambiental'") &&
  !builder.includes("await prepareAmbientSmokePuffs();"),
  'Smoke particle meshes and materials must prewarm during loading in a time-sliced background task that never blocks worldReady.');
assert.ok(builder.includes('habitableAuditAccumulator=0'), 'The periodic structure audit must not force a full repair scan on the first gameplay frame.');
assert.ok(html.includes('habitableAuditAccumulator>=habitableAuditInterval') &&
  html.includes('auditHabitableStructures(true)') &&
  builder.includes("structureAudit:'runtime-cadence'") &&
  !builder.includes("const initialHabitableAudit=auditHabitableStructures(true)"),
  'Habitable structures must remain audited and repaired on the existing runtime cadence without blocking worldReady during a full-scene startup scan.');
assert.ok(builder.includes("structureAudit:'runtime-cadence'") &&
  html.includes('habitableAuditAccumulator>=habitableAuditInterval') &&
  html.includes('auditHabitableStructures(true)') &&
  !builder.includes("const initialHabitableAudit=auditHabitableStructures(true)"),
  'The complete structure-integrity repair remains active on runtime cadence and is excluded from the blocking worldReady path.');
assert.ok(builder.includes('if(!source.puffs)createAmbientSmokePuffs(source,si);'), 'The ambient update may only create a late smoke pool as a fallback; prewarmed emitters must reuse it.');
const optionalFaunaStart=html.indexOf('const startOptionalFauna=async()=>{');
const gullImportPosition=html.indexOf('await loadRiggedCoastalGulls();',optionalFaunaStart);
const terrestrialImportPosition=html.indexOf('await loadWildlifeModels();',optionalFaunaStart);
assert.ok(optionalFaunaStart>=0&&gullImportPosition>optionalFaunaStart&&terrestrialImportPosition>gullImportPosition,
  'The post-entry wildlife loader must prioritize the five-gull flock before slow terrestrial imports so startup fauna acceptance is not starved.');
assert.ok(validator.includes('mobilePeakMemorySensitive:isMobilePeakMemorySensitive'), 'Packaged session reports must expose the memory scheduling policy.');
assert.ok(validator.includes('wildlifeCompressedBytesReleased:startupWildlifeCompressedBytes'), 'Packaged reports must retain measured wildlife source-byte totals after releasing blobs.');
assert.ok(!builder.includes('qualityDpr=isMobilePeakMemorySensitive'), 'Memory scheduling must never lower or replace the Quality render scale.');
assert.ok(builder.includes('beach_diagnostic_replacements'), 'Beach timing must distinguish actual sliced CPU from elapsed duration.');
assert.ok(builder.includes('beachWorkProgress:{active:!!beachWorkLayer'), 'Beach diagnostics must expose cell and vertex cursor progress.');
assert.ok(builder.includes('beachRenderDiagnostics'), 'Beach reports must inspect the active shader material and texture readiness.');
assert.ok(validator.includes('renderDiagnostics:beachRenderDiagnostics'), 'The packaged report must include beach render diagnostics.');
assert.ok(validator.includes('elapsedUpdateLastMs:Number(beachUpdateLastMs.toFixed(3))'), 'The packaged report must label wall-clock beach duration separately.');

assert.ok(builder.includes('const grassIslandLimitSquared=onShip?4:1.1881;') &&
  builder.includes('activeBeachIslandNearestRatioSquared<=grassIslandLimitSquared?activeBeachIslandNearestIndex:-1;') &&
  html.includes('activeBeachIslandNearestRatioSquared=bestRatioSquared;') &&
  !builder.includes('grass_stream_marker ='),
  'Destination-island grass prewarm must reuse the cached nearest island during a longer ship approach.');
assert.ok(builder.includes('const centerX=Number.isFinite(focusX)?focusX:island.x') &&
  builder.includes('const radius=Math.min(92,safeLandRadius);') &&
  builder.includes('const areaFraction=Math.min(1,(radius*radius)/(safeLandRadius*safeLandRadius));') &&
  builder.includes('await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);') &&
  builder.includes("grassCoverageIslandCount:grassDebugIslandStats.filter(stat=>Number(stat.placed)>0).length"),
  'Both mobile profiles must prepare only the initial island patch at full local density and stream other islands on approach.');
const grassReplacementStart=builder.indexOf('grass_recenter_replacement = """');
const grassReplacementEnd=builder.indexOf('"""',grassReplacementStart+'grass_recenter_replacement = """'.length);
const grassReplacementBody=grassReplacementStart>=0&&grassReplacementEnd>grassReplacementStart?builder.slice(grassReplacementStart,grassReplacementEnd):'';
assert.ok(html.includes('async function streamActiveIslandGrass(index,focusX,focusZ,force=false)') &&
  html.includes('if(!force&&qualityGrassBatchesByIsland.has(index))') &&
  html.includes('qualityGrassBatchesByIsland.has(index)') &&
  html.includes('grassStreamActiveIslandIndex=index;') &&
  grassReplacementBody.includes('if(!sameIsland&&!grassStreamPromise)') &&
  builder.includes('grass_visibility_cache_replacement = "const qualityGrassLodBatches=[];const qualityGrassBatchesByIsland=new Map();') &&
  builder.includes('qualityGrassBatchesByIsland.set(batch.islandIndex,islandBatches);') &&
  builder.includes('grass_force_stream_probe_replacement = "if(islandIndex!==grassStreamActiveIslandIndex)await streamActiveIslandGrass(islandIndex,island.x,island.z);"') &&
  builder.includes('grassPreloadedIslands:qualityGrassBatchesByIsland.size') &&
  builder.includes('grassCoverageIslandCount:grassDebugIslandStats.filter(stat=>Number(stat.placed)>0).length'),
  'The 13 island grass fields must remain cached and swap visibility without rebuilding on island changes.')
assert.ok(builder.includes('grass_density_marker = "const qualityGrassDensity=isTouchDevice?(islandIndex===0?8.8:5.8):(islandIndex===0?8.2:5.8);"') && builder.includes('grass_density_replacement = "const qualityGrassDensity=isTouchDevice?(isConstrainedMobile?(islandIndex===0?8.8:5.8):(islandIndex===0?10.4:7.0)):(islandIndex===0?8.8:6.2);"'), 'Flagship Quality must exceed the former grass population while constrained mobile devices retain their prior density.');
assert.ok(builder.includes('mineableRockPlacementStats') && builder.includes('window.__ELSN_ROCK_PLACEMENT__') && builder.includes('const acceptable=(px,pz)=>') && builder.includes('const placedRock=createRock(x,z);if(placedRock)rocks.push(placedRock);'), 'Mineable rocks must be placed only where trunk and rock clearance tests pass.');
assert.ok(builder.includes('MineableRockGeometryTemplate') && builder.includes('MineableRockCapGeometryTemplate') && builder.includes('mineableRockGeometryTemplate.createInstance(') && builder.includes('mineableRockCapGeometryTemplate.createInstance(') && builder.includes('window.__ELSN_ROCK_INSTANCING__'), 'Mineable rocks must share two immutable geometry templates and use per-rock instances rather than duplicate vertex buffers.');
assert.ok(!builder.includes("CreateIcoSphere('graniteBoulder'") && !builder.includes("CreateIcoSphere('rockFacet'"), 'No mineable rock may allocate a duplicate sphere geometry at runtime.');
assert.ok(builder.includes('for(const rock of rocks){') && builder.includes('const required=(Number(rock.radius)||.7)+.9+.45;') && builder.includes('rockOverlapPairs') && builder.includes('minRockTreeClearanceMeters'), 'Tree placement must also reject rocks that were spawned earlier in the incremental forest/resource loop, and expose a symmetric overlap audit.');
assert.ok(builder.includes("leaf_count_marker = \"const leavesPerClump=isPerformanceMode?8:10;\"") && builder.includes("leavesPerClump=isPerformanceMode?8:12;") && builder.includes("leaf_geometry_marker") && builder.includes("tipTint=tip.tint*1.06"), 'Grass tufts must have 12 tapered blades on Quality with a more efficient 5-vertex profile.');
assert.ok(builder.includes("class NordicGrassWindPlugin extends B.MaterialPluginBase") && builder.includes("CUSTOM_VERTEX_UPDATE_POSITION") && builder.includes("hardBindForSubMesh(uniformBuffer)") && builder.includes("gpu-vertex-displacement"), 'Grass wind must be animated in the shared GPU vertex shader, not by CPU vertex uploads.');
assert.ok(builder.includes("const want=Math.max(1,Math.round(baseWant*(isPerformanceMode?performanceDensity:qualityGrassDensity)*areaFraction));") && builder.includes("grass_density_replacement = \"const qualityGrassDensity=isTouchDevice?(isConstrainedMobile?(islandIndex===0?8.8:5.8):(islandIndex===0?10.4:7.0)):(islandIndex===0?8.8:6.2);\""), 'Both graphics profiles must retain grass, with a larger Quality population and a constrained Performance budget.');
assert.ok(builder.includes('#elsnStartupProgressPanel{position:fixed;inset:0;z-index:2147482000') && builder.includes('document.body.appendChild(panel)') && builder.includes('panel.remove();'), 'The cinematic startup HUD must cover the viewport and be removed once gameplay starts.');
assert.ok(builder.includes("#loading .loadBottom{display:none!important}") && builder.includes("elsn-sp-segments") && builder.includes("elsn-sp-track"), 'The obsolete loading footer must be hidden and replaced by one integrated progress rail, without stacked panels.');
assert.ok(builder.includes('grass_chunk_marker = "const chunkSize=56,grassBatches=new Map();"') && builder.includes('grass_chunk_replacement = "const chunkSize=32,grassBatches=new Map();"'), 'Quality grass keeps the same instance population but splits oversized tiles for precise per-tile frustum and LOD selection.');
assert.ok(html.includes('grassLodDistribution:(()=>{') && html.includes('nearInstances:0,midInstances:0,farInstances:0'), 'Runtime health reports the active island grass LOD distribution and retained instance counts.');
assert.ok(builder.includes('grassLodLeafCounts') &&
  builder.includes('selectGrassLod') &&
  builder.includes('batch.selectLod(batch.x,batch.z,viewFocus.x,viewFocus.z,batch.lod)') &&
  builder.includes('batch.lodVertexData[nextLod].applyToMesh(batch.mesh)'),
  'Grass must use near/mid/far geometry LOD on the same instance buffers, without removing grass positions.');
assert.ok(builder.includes("const freezeSpatialStaticWorldMatrices=async()=>") &&
  builder.includes("mesh.computeWorldMatrix(true);") &&
  builder.includes("mesh.freezeWorldMatrix(worldMatrix);") &&
  builder.includes("const staticWorldMatricesFrozen=await freezeSpatialStaticWorldMatrices();"),
  "The Quality scene must freeze only static transforms after dynamic classification, retaining animated systems.");
assert.ok(builder.includes("mesh.__elsnSpatialDynamic||isSpatialDynamicMesh(mesh)") &&
  builder.includes("mesh.skeleton||mesh.morphTargetManager||Number(mesh.billboardMode)>0"),
  "Static transform freezing must exclude dynamic, skinned, morphed and billboard meshes.");
assert.ok(builder.includes('npcBrainRuntime.fallbackComputeLocomotion') &&
  builder.includes('if(npcBrainMissingMethods.length===0)ambientPeople.forEach'),
  "Missing NPC locomotion must use an NPC-only fallback, while an incompatible brain cannot abort the rest of the world update.");
assert.ok(builder.includes('npcBrainDiagnostics.lastProblemKey'),
  "NPC compatibility failures must be logged once per distinct API mismatch, not once per rendered frame.");
assert.ok(builder.includes('const match=/^Villager_') && dialogueRuntime.includes('function dialogueEligibleNpc(npc)') && dialogueRuntime.includes('parts.faction==="enemy"') && dialogueRuntime.includes('role==="warrior"'), 'Ambient villager cards must never attach to VillageGuard combatants or hostile entities.');
assert.ok(builder.includes('visualBodyLocalPosition:visualBody.position.clone()') && builder.includes('modelRootLocalPosition:modelRoot.position.clone()') && builder.includes('visualBody.parent!==root') && builder.includes('modelRoot.parent!==visualBody') && builder.includes('importedRoot.parent!==modelRoot') && builder.includes('worldMatrix.decompose(worldScale,worldRotation,worldPosition)'), 'Enemy GLB bodies must reattach to the exact combat root using calibrated local transforms.');
assert.ok(builder.includes('rootDetachRepairs') && builder.includes('visualParentRepairs') && builder.includes('importedRootRepairs') && builder.includes('combat_damage_replacement') && builder.includes('enemy_ai_alive_replacement'), 'Enemy diagnostics count broken hierarchy repairs and dead logical entities lose damage authority.');
const gameplayEntryWarmupStart=html.indexOf('function startGameplayEntryWarmup()');
const gameplayEntryWarmupEnd=html.indexOf('function beginSaga()',gameplayEntryWarmupStart);
const gameplayEntryWarmupSource=gameplayEntryWarmupStart>=0&&gameplayEntryWarmupEnd>gameplayEntryWarmupStart?html.slice(gameplayEntryWarmupStart,gameplayEntryWarmupEnd):'';
assert.ok(html.includes("updateHUD();updateWeaponPanel();updateProgressPanel();updateChapterTracker();drawMap();\n }\n function finishGameplayEntryWarmup(reason){"),
  'resetWorldForNewGame must close before declaring the gameplay-entry warmup helpers so beginSaga can call them.');
assert.ok(gameplayEntryWarmupEnd>gameplayEntryWarmupStart && !/}\s*}\s*$/.test(gameplayEntryWarmupSource),
  'The gameplay-entry warmup helper must close exactly once before beginSaga; it must not remain nested in resetWorldForNewGame.');
assert.ok(gameplayEntryWarmupSource.includes("state:'warming-gameplay-camera'") &&
  gameplayEntryWarmupSource.includes('maxDurationMs:12000') &&
  gameplayEntryWarmupSource.includes('targetFps:60') &&
  gameplayEntryWarmupSource.includes('minimumPlayableFps:50')&&gameplayEntryWarmupSource.includes('minimumPlayableFrameBudgetMs:1000/50')&&gameplayEntryWarmupSource.includes('requiredStableFrames:120,targetStableFrames:0,requiredTargetStableFrames:120') &&
  gameplayEntryWarmupSource.includes('maxTotalWaitMs:12000')&&gameplayEntryWarmupSource.includes('hardTimeoutMs:30000') &&
  gameplayEntryWarmupSource.includes("if(window.__ELSN_STARTUP_FPS_GATE__?.status==='bypassed-test-renderer'){") &&
  gameplayEntryWarmupSource.includes("finishGameplayEntryWarmup('bypassed-test-renderer')") &&
  gameplayEntryWarmupSource.includes("finishGameplayEntryWarmup('bounded-timeout-below-target')") &&
  html.includes("state.targetReached=reason==='stable-playable-fps'&&state.targetStableFrames>=state.requiredTargetStableFrames") &&
  html.includes('state.boundedFallback=reason===\'bounded-timeout-below-target\'') &&
  gameplayEntryWarmupSource.includes("state.state='opening-after-bounded-wait';") &&
  gameplayEntryWarmupSource.includes("shaderCompileStatus:'precompiled-before-selector'") &&
  !gameplayEntryWarmupSource.includes('scene.compileMaterialsAsync()') &&
  html.includes("finishGameplayEntryWarmup('stable-playable-fps')") &&
  html.includes("finishGameplayEntryWarmup('stable-playable-floor')") &&
  html.includes("finishGameplayEntryWarmup('bounded-timeout-below-target')") &&
  html.includes("finishGameplayEntryWarmup('render-stalled-timeout')") &&
  html.includes("const reportEntryWarmupWait=()=>{") &&
  html.includes("state.state=hasRenderedFrame?'waiting-for-stable-frame-pacing':'waiting-for-first-render';") &&
  html.includes('setTimeout(reportEntryWarmupWait,Math.min(state.maxDurationMs,remainingMs));') &&
  html.includes('clearTimeout(state.timeoutHandle);state.timeoutHandle=null;') &&
  html.includes('startGameplayEntryWarmup();'),
  'The gameplay cover proves 120 consecutive target frames before claiming 60 FPS, marks a stable 50 FPS floor as degraded, and bounds both slow-render and no-render exits.');
assert.ok(smoke.includes("const coveredWarmup = warmup?.active === true") &&
  smoke.includes("coverStyle?.display !== 'none'") &&
  smoke.includes("coverRect?.width > 0 && coverRect?.height > 0") &&
  smoke.includes('gameplayWarmupCoverVisible') &&
  smoke.includes('campaignMenuHidden') &&
  smoke.includes("{ timeout: 20000, polling: 10 }") &&
  smoke.includes("window.__ELSN_GAMEPLAY_ENTRY_WARMUP__?.active !== true"),
  'The gameplay smoke must verify that the stabilizing cover has a rendered visible box, allow its full 12-second bound plus scheduling margin, keep menu actions hidden and wait for the cover to clear before inspecting gameplay.');
assert.ok(html.includes('body.game-entry-stabilizing #intro') &&
  html.includes('body.game-entry-stabilizing #hud') &&
  html.includes('if(gameStarted){') &&
  html.includes('const minimumPlayableFps=Number(entryWarmup.minimumPlayableFps)||50,stabilityFrameBudgetMs=1000/minimumPlayableFps,targetFrameBudgetMs=1000/(Number(entryWarmup.targetFps)||60);') &&
  html.includes('const stableFrame=rawFrameMs<=stabilityFrameBudgetMs+.10&&lastRenderCpuMs<=stabilityFrameBudgetMs+.10;') &&
  html.includes('const targetStableFrame=rawFrameMs<=targetFrameBudgetMs+.10&&lastRenderCpuMs<=targetFrameBudgetMs+.10;') &&
  html.includes('entryWarmup.targetStableFrames=targetStableFrame?entryWarmup.targetStableFrames+1:0;') &&
  !html.includes('(entryWarmup.waitingItems===null||entryWarmup.waitingItems===0)') &&
  html.includes('requiredStableFrames:120,targetStableFrames:0,requiredTargetStableFrames:120') &&
  html.includes('entryWarmup.stableFrames>=entryWarmup.requiredStableFrames'),
  'The first gameplay camera warms behind a cover; 120 consecutive 50 FPS-floor frames or 120 strict target frames may finish it, and only the strict target path reports 60 FPS achieved.');
const npcVisibilityCullStart=html.indexOf('function updateNpcShadowLod(dt)');
const npcVisibilityCullEnd=html.indexOf('function worldEntityVisualDue(',npcVisibilityCullStart);
const npcVisibilityCullSource=npcVisibilityCullStart>=0&&npcVisibilityCullEnd>npcVisibilityCullStart
  ?html.slice(npcVisibilityCullStart,npcVisibilityCullEnd):'';
assert.ok(npcVisibilityCullSource.includes("showRadius=civilian?78:112,hideRadius=civilian?90:126") &&
  smoke.includes("actor.distanceToPlayer<=90"),
  'Civilian visual acceptance must use the runtime 90 m hide radius, not the wider 115 m warrior range; nearby civilians must still be visible while intentionally culled distant civilians are excluded.');
console.log('OK mobile runtime stability: stale texture protection, incremental structure discovery, mobile AI cadence, per-frame draw-call telemetry, all visual systems and Quality profile retained.');
assert.ok(builder.includes('gull_scale_marker =') && builder.includes('targetGullMaxExtentMeters=.55') &&
  builder.includes('const sampleCount=9') &&
  builder.includes('sourceMaxExtent=Math.max(envelopeWidth,envelopeHeight,envelopeDepth)') &&
  builder.includes('let flightEnvelope=null') &&
  builder.includes('visualRoot.position.copyFrom(sourceCenter.scale(-1))') &&
  builder.includes('geometryBoundsLocal') &&
  builder.includes('fittedMaxExtent>.57'),
  'Gulls must share a deterministic nine-frame Fly envelope, be centered and normalized by all three measured axes, then be checked after scaling.');
assert.ok(builder.includes('smith_hammer_marker') && builder.includes('SmithHammer_') &&
  builder.includes('Keep the smith\'s hands clear'),
  'Rigid civilian hammer geometry must be removed from animated hand/forearm bones.');
assert.ok(builder.includes('tree_rebuild_start =') &&
  builder.includes('mature-scots-pine-tree.glb') &&
  builder.includes('mature-norway-spruce-tree.glb') &&
  builder.includes('oak-textured.glb') &&
  builder.includes("mergeStaticDecorByMaterial(templateRoot,'NorseForestTemplate_'") &&
  builder.includes('await loadForestTreeTemplates()') &&
  builder.includes('container.addAllToScene()') &&
  builder.includes('sourceMesh.createInstance(') &&
  !builder.includes("spec.container.instantiateModelsToScene(name=>name+'_Forest_'+serial,false)") &&
  builder.includes('requiresTexture:true'),
  'The procedural triangle foliage must be replaced by three required, locally packaged CC0 tree models with texture maps.');
assert.ok(builder.includes('gull_material_registry_replacement = "    const realBirds=[];const gullGeometryBounds=[];"') &&
  builder.includes('gull_material_style_start = "const subduedMaterials=new Set();"') &&
  builder.includes('gull_material_style_end = gull_scale_marker') &&
  builder.includes('html = html[:style_start] + html[style_end:]'),
  'The five gull instances must retain the native source material and colour while preserving the deterministic Fly-pose reset and shared geometry registry.');
assert.ok(source.includes('const startupCriticalModelPrefetchEntries=[') &&
  source.includes('...Object.entries(WILDLIFE_MODEL_DEFS).map(([kind,definition])=>[') &&
  source.includes('startupCriticalModelPrefetchEntries.forEach(([url,label])=>{void prefetchStartupCriticalModel(url,label);});') &&
  builder.includes('await downloadWildlifeBlob(kind)') &&
  builder.includes('for(const kind of kinds)await instantiateKind(kind);') &&
  builder.includes('wildlifeBlobs.delete(kind);'),
  'Terrestrial wildlife files must be prefetched concurrently during loading, then imported one species at a time with each compressed Blob released before the next species.');
assert.ok(builder.includes('const referenceFlightRig=realBirds.length?realBirds[0].flightRig:null;') &&
  builder.includes('visualRoot.rotationQuaternion=referenceQuaternion.clone();') &&
  builder.includes('bodyAxis=referenceFlightRig.bodyAxis.clone();'),
  'Only the first gull performs the expensive native-Fly skeleton preparation and anatomical alignment; subsequent gulls reuse that validated alignment.');
assert.ok(builder.includes('wildlife_update_marker = "function updateWildlife(dt){"') &&
  builder.includes('_wildlifeNextDecisionAt') && builder.includes('_wildlifeVelocityX'),
  'Wildlife pathfinding/collision decisions must be throttled while root motion remains frame-integrated.');
assert.ok(builder.includes('rows=isPerformanceMode?10:(isTouchDevice?32:48)') &&
  builder.includes('rows=isPerformanceMode?13:(isTouchDevice?32:48)'),
  'Quality coast meshes must avoid the fourfold radial oversampling previously applied to touch devices.');


assert.ok(!source.includes('worldColliders.push({'), 'Structures must not bypass the live spatial-hash collider registrar.');
assert.ok(source.includes('habitableColliderBackfillCount'), 'Unregistered habitable roots must receive a conservative collision footprint.');
assert.ok(source.includes('fallbackShorelineRadius(island)'), 'The foam solver must retain a valid shoreline anchor when a numerical bracket disappears.');
assert.ok(validator.includes('"bootstrapAttempts++<80" in dialogue_runtime_source') &&
  validator.includes('Math.min(1000,125+bootstrapAttempts*25)'),
  'Dialogue startup must retry with a low-frequency bounded poll until the game bridge is ready.');

assert.ok(builder.includes('const targetFrameRate=isPerformanceMode?30:60;'), 'The Quality diagnostics must target 60 FPS stability target.');
assert.ok(builder.includes('GULL_HIERARCHY_REPAIR_INTERVAL_SECONDS=3') && builder.includes('GULL_VISUAL_SAMPLE_INTERVAL_SECONDS=.25') && builder.includes('b.__elsnGullHierarchyCache') && builder.includes('visualSampleDue'), 'Gull hierarchy recovery and visible-mesh diagnostics must be cached and sampled at bounded intervals.');
assert.ok(builder.includes('const vxAngle=-major*sinA-major*.15*sin2') && builder.includes('const axAngle=-major*cosA-major*.3*cos2'), 'Gull flight must use analytic route derivatives rather than allocate finite-difference point objects each frame.');
assert.ok(builder.includes('frame_loop_replacement = frame_loop_marker') && builder.includes('frame_clock_replacement = frame_clock_marker') &&
  dialogueRuntime.includes('renderingGroupId=2') && dialogueRuntime.includes('function positionBubbleAtLiveAnchor(slot,npc,scene)') &&
  dialogueRuntime.includes('slot.mesh.parent=null') && dialogueRuntime.includes('liveAttachmentFrames') &&
  dialogueRuntime.includes('scene.onBeforeRenderObservable.add'),
  'NPC dialogue cards must follow the live actor head/root in world space without changing their visual style.');
assert.ok(smoke.includes('npcDialogueAttachmentMotion') && smoke.includes('displacementMeters >= 1.35') && smoke.includes('__ELSN_DIALOGUE_SMOKE_MOVE__'), 'The player startup smoke test must move an NPC and assert that its dialogue card follows in world space.');
assert.ok(smoke.includes('pointerTargetInsideButton') && smoke.includes('const pointerX = rect.left + rect.width * .82') &&
  smoke.includes('await page.mouse.move(point.x, point.y)') && smoke.includes('await page.mouse.down()') &&
  smoke.includes('await page.mouse.up()') && !smoke.includes('campaignButton.click('),
  'The campaign smoke test must perform a real mouse down/up at a verified hit point without locator stability waits or forced DOM clicks.');
assert.ok(smoke.includes("startupHandoff:window.__ELSN_STARTUP_HANDOFF__") &&
  smoke.includes("spatialBuild:window.__ELSN_SPATIAL_BUILD_PROGRESS__"),
  "A startup timeout must preserve the exact handoff phase and spatial work cursor.");

assert.ok(dialogueRuntime.includes('ctx.font="650 46px system-ui, sans-serif"') &&
  dialogueRuntime.includes('{width:2.12,height:1.06,sideOrientation:BABYLON.Mesh.DOUBLESIDE}'),
  'NPC world dialogues must remain readable at mobile camera distance.');

const weaponAnchorStart=source.indexOf('function syncRealWeaponAnchor(');
const weaponAnchorEnd=source.indexOf('function updateRealWeaponPose(',weaponAnchorStart);
const weaponAnchorSource=source.slice(weaponAnchorStart,weaponAnchorEnd);
assert.ok(weaponAnchorStart>=0&&weaponAnchorEnd>weaponAnchorStart,'The real weapon anchor implementation must remain present.');
assert.ok(builder.includes('weapon_parent_marker')&&builder.includes('realWeaponHolder.parent=socket||realPlayerModelPivot;')&&builder.includes('weapon_sync_parent_marker')&&builder.includes('const holderParent=socket||realPlayerModelPivot;')&&builder.includes('if(realWeaponHolder.parent!==holderParent)realWeaponHolder.parent=holderParent;'),'The weapon must use the animated hand socket for both its actual parent and local-space grip calculations, with the player pivot only as fallback.');
assert.ok(builder.includes('weapon_grip_guard_marker')&&builder.includes('B.Vector3.Distance(gripWorld,pivotPosition)>2.25')&&builder.includes('if(realWeaponHolder.parent!==holderParent)realWeaponHolder.parent=holderParent;'),'The grip must be range-checked and recalibrated if the skeleton socket produces a bad world-space position.');
assert.ok(source.includes("e.parts.alive=false;")&&source.includes("guard.parts.alive=true;"),'Dead and reset guards must synchronize their renderable actor lifecycle state.');
assert.ok(source.includes("setFactionBadge(guard.parts,'friendly');"),'A recruited guard must switch its faction indicator to friendly.');
assert.ok(source.includes('hideFactionBadge(parts);crewman.landed=false;crewman.invaderRef=null;parts.faction=\'enemy\';'),'Crew returned to a ship must not retain a detached enemy marker.');

assert.ok(builder.includes('warrior_mesh_visibility_marker') && builder.includes('meshes.forEach(mesh=>{try{mesh.setEnabled(true);}catch(_){}mesh.isVisible=true;mesh.visibility=1;});'), 'The real warrior GLB must explicitly enable its filtered body meshes instead of leaving invisible imported parts.');
assert.ok(builder.includes('warrior_attach_replacement') && builder.includes('visualBody.setEnabled(true);modelRoot.setEnabled(true);parts.root.setEnabled(true);'), 'The real warrior attachment must restore the actor root, body pivot and model root after mounting.');
assert.ok(builder.includes('npc_visual_lod_replacement') && builder.includes('(wantVisible&&!rootEnabled)'), 'NPC distance visibility must recover an accidentally disabled nearby root without reducing mesh detail.');
assert.ok(builder.includes('club_shaft_replacement') && builder.includes('RealCastawayStickBranch') && builder.includes('1.34,.078,M.woodLight'), 'The starting club must keep a clearly readable full-length wooden shaft and forked branch.');
assert.ok(builder.includes('const forwardCarryAxis=modelForward.clone().scale(.62).add(worldUp.scale(.78)).normalize();') && builder.includes('gripWorld.addInPlace(modelRight.scale(.055));') && builder.includes('club.position.y=0;') && builder.includes("RealCastawayStickShaft',club,[0,.68,0]"), 'The staff master pose is gripped in the palm and raised forward/up.');
assert.ok(builder.includes('function ensureNpcOverlayAnchor(parts,force=false){') && builder.includes('badge.parent=overlayAnchor') && builder.includes('back.parent=overlayAnchor') && builder.includes('maintainNpcOverlayAnchors(now);'), 'NPC badges and health bars share a measured/repaired head anchor.');
assert.ok(dialogueRuntime.includes('slot.mesh.parent=null') && dialogueRuntime.includes('positionBubbleAtLiveAnchor(slot,npc,s.scene)') && dialogueRuntime.includes('scene.onBeforeRenderObservable.add') && dialogueRuntime.includes('restoreNearbyNpcVisibility'), 'Dialogue cards follow live world coordinates each frame and restore nearby LOD-hidden NPCs.');
assert.ok(builder.includes("function updateAmbientGullFlight(nowSeconds,updateSource='scene-observer'){") && builder.includes("updateAmbientGullFlight(now,'scene-observer');") && builder.includes('scene.onBeforeRenderObservable.add') && !builder.includes('updateAmbientGullFlight(now*.001);') && builder.includes('function evaluateCoastalGullFlightPoint(angle,phase,radius,altitude,centerX,centerZ){') && builder.includes('b.root.position.set(currentX,currentY,currentZ);') && builder.includes('b.root.rotation.set(pitch,heading,bank);') && builder.includes('recoverGullWorldHierarchy(b)') && builder.includes('flightLastVisualStepMeters') && builder.includes('b.flightUpdateTicks=(Number(b.flightUpdateTicks)||0)+1;') && builder.includes('if(!Number.isFinite(b.flightClockOrigin))b.flightClockOrigin=nowSeconds;') && builder.includes('flightElapsed=Math.max(0,nowSeconds-b.flightClockOrigin)') && builder.includes('flightDistanceMeters') && builder.includes('flightVisualStallSeconds'), 'The five gulls must fly a smooth coastal route, steer from its tangent, repair the imported hierarchy and measure visible-mesh displacement.');
assert.ok(builder.includes('window.getGameVisualActorDiagnostics') && builder.includes('visibleMeshCount') && builder.includes('flightPlaying') && builder.includes('leftWingPose') && builder.includes('hostiles') && builder.includes('flightController:{') && builder.includes('renderLoopFallbackTicks:Number(gullFlightRenderState.renderLoopFallbackTicks)||0') && builder.includes('wingUpdateErrors:Number(gullFlightRenderState.wingUpdateErrors)||0'), 'The on-demand actor inspector must include the same controller-level render, fallback and wing-error telemetry as the flight watchdog.');
assert.ok(builder.includes('function maintainActiveEnemyVisuals(nowMs){')&&builder.includes('maintainActiveEnemyVisuals(now);')&&builder.includes('proceduralFallbackBody')&&builder.includes('nearbyHostiles'), 'Every active hostile near the player must recover its visible 3D body independently of health bars, emblems and AI.');
assert.ok(builder.includes('gullWingFlapObserver=scene.onBeforeRenderObservable.add')&&builder.includes('lastMotionAt')&&builder.includes('state.fallback=true'), 'A stalled native gull wing track must trigger articulated fallback flap motion without replacing the native clip.');
assert.ok(builder.includes("node.unfreezeWorldMatrix()") && builder.includes("mesh.computeWorldMatrix(true)") && builder.includes("b.root.computeWorldMatrix(true)") && builder.includes("flightLastVisualStepMeters"), 'The complete gull rig hierarchy and rendered mesh transforms must be actively refreshed and measured.');
assert.ok(smoke.includes("/^Fly(?:_|$)/i.test(bird.flightName||'')"), 'The startup acceptance must accept the native Fly clip even when the GLB adds a per-bird suffix such as Fly_Gull_0.');
assert.ok(smoke.includes('Number(render.registeredBirds)!==5') &&
  smoke.includes('Number(render.updatedBirds)!==5') &&
  smoke.includes('Number(render.updateErrors)!==0') &&
  smoke.includes('Number(render.wingUpdateErrors)!==0'),
  'The real-play startup smoke must reject partial flocks and either root-flight or wing-controller errors.');

assert.ok(builder.includes("calibrated:String(realWeaponAnchorType||'')==='club-local-player-anchor'"), 'Visual diagnostics must report club calibration using the existing live weapon-anchor state.');
const textureInventoryPauseBlock = `if(testModeEnabled&&renderLoopCountBeforeSnapshot>0){
    engine.stopRenderLoop();
    scene.render();
    renderLoopPausedForInventory=true;
   }`;
assert.ok(!source.includes(textureInventoryPauseBlock) &&
  source.includes('const renderLoopPausedForInventory=false;'),
  'Texture inventory must never stop the live render loop; gameplay animation and actor motion must continue during and after the snapshot.');


assert.ok(builder.includes('const spatialWorkSliceBudgetMs=isTouchDevice?3.25:5.25;') &&
  builder.includes('const yieldSpatialWorkFrame=()=>new Promise(resolve=>') &&
  builder.includes('await yieldSpatialWorkFrame();') &&
  builder.includes('const initialDynamicCount=octree.dynamicContent.length') &&
  !builder.includes('Array.from(octree.dynamicContent)') &&
  !builder.includes('scene.meshes.slice()'),
  'Spatial classification and static-matrix freezing must be frame-budgeted without large temporary scene-array copies.');
assert.ok(builder.includes('meshSelectionBabylonOctreeBuildMs:spatialSelectionStats.babylonOctreeBuildMs') &&
  builder.includes('meshSelectionDynamicClassificationMs:spatialSelectionStats.dynamicClassificationMs'),
  'The report must separate native octree creation time from mesh classification time.');
assert.ok(builder.includes("renderLoopFallbackTicks:0") &&
  builder.includes("lastUpdateSource:null") &&
  builder.includes("registeredBirds:0") &&
  builder.includes("observerTicks:0"),
  'Mobile telemetry must expose native scene observer activity, engine-loop fallback activity and live gull roster independently.');
assert.ok(builder.includes("gull_render_fallback_marker") &&
  builder.includes("lastUpdateRenderLoopTick!==flightAfterRender.renderLoopTicks") &&
  builder.includes("engine-render-loop-fallback") &&
  builder.includes("updateGullWingFlapPoseSafe(fallbackAt,'engine-render-loop-fallback')") &&
  builder.includes("try{scene.render();}finally{") &&
  builder.includes("wingUpdateErrors:0"),
  'A missing pre-render observer callback must not silently freeze flight when the engine still renders; the same controller must recover once per frame.');
assert.ok(builder.includes("rejectionCounts={terrainOrSlope:0,occupiedGridCell:0,minimumSpacing:0,treeClearance:0,rockClearance:0,trailClearance:0,settlementClearance:0,worldColliderClearance:0}") &&
  builder.includes("activeGrassPlacementRejects.treeClearance++") &&
  builder.includes("activeGrassPlacementRejects.rockClearance++") &&
  builder.includes("rejectionCounts.terrainOrSlope++") &&
  builder.includes("rejectionCounts.minimumSpacing++") &&
  builder.includes("const attemptLimit=want*(hasCentralSettlement?16:8)") &&
  builder.includes("attemptBudgetExhausted:placed<want&&tries>=attemptLimit") &&
  builder.includes("attemptsExhausted:tries>=attemptLimit&&placed<want") &&
  builder.includes("grass_stream_stats_replacement"),
  "Grass telemetry must explain per-island target shortfalls without changing placement density or clearance rules.");
