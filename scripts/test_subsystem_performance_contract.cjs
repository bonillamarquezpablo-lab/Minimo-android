'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const builder=fs.readFileSync('scripts/build_site.py','utf8');
const atmosphere=fs.readFileSync('scripts/nordic/atmosphere-system.js','utf8');
const dialogue=fs.readFileSync('scripts/npc-dialogue-runtime.js','utf8');
const recorder=fs.readFileSync('scripts/game-session-recorder.js','utf8');
const validator=fs.readFileSync('scripts/validate_release.py','utf8');
const gameHtml=fs.readFileSync('index.html','utf8');
const diagnosticsCore=fs.readFileSync('scripts/phase1-diagnostics-core.mjs','utf8');

assert.ok(builder.includes('map_clock_pattern = r"let last=performance\\.now\\(\\),mapClock=0,progressClock=0,fpsHudTime=0,fpsHudFrames=0;"') &&
  builder.includes('map_clock_replacement = "let last=performance.now(),mapClock=0,progressClock=0,fpsHudTime=0,fpsHudFrames=0;') &&
  builder.includes('lastMapDrawMs=0,mapDrawMaxMs=0,mapDrawSampleCount=0'),
  'Minimap profiling must initialize its timing telemetry without inserting a frame limiter.');
assert.match(gameHtml,/const mapRefreshInterval=document\.body\.classList\.contains\('map-open'\)\s*\?\s*\.42\s*:\s*\(isTouchDevice\s*\?\s*\.10\s*:\s*\.066\);/,
  'Collapsed minimap redraw must run at 10 Hz on touch and 15 Hz on desktop rather than rebuilding the canvas at 20 Hz.');
const nearestResourceStart=gameHtml.indexOf('function nearestResource(){');
const nearestResourceEnd=gameHtml.indexOf('\n function nearEnemies()',nearestResourceStart);
const nearestResourceSource=nearestResourceStart>=0&&nearestResourceEnd>nearestResourceStart?gameHtml.slice(nearestResourceStart,nearestResourceEnd):'';
assert.ok(nearestResourceSource.includes("if(collisionGrid&&typeof collisionCellKey==='function'") &&
  nearestResourceSource.includes('const stamp=++collisionQueryStamp;') &&
  nearestResourceSource.includes("if(entry.kind!=='tree'&&entry.kind!=='rock')continue;") &&
  nearestResourceSource.includes('const x0=Math.floor((px-5)/COLLISION_CELL_SIZE)') &&
  nearestResourceSource.includes('distanceSquared<bestDistanceSquared'),
  'Resource interaction must query only nearby spatial-hash cells, preserve the 5 m radius and use squared distances.');
const grassPlacementStart=gameHtml.indexOf('function grassPlacementBlocked(x,z){');
const grassPlacementEnd=gameHtml.indexOf('for(let islandIndex=0;islandIndex<land.length;islandIndex++){',grassPlacementStart);
const grassPlacementSource=grassPlacementStart>=0&&grassPlacementEnd>grassPlacementStart?gameHtml.slice(grassPlacementStart,grassPlacementEnd):'';
assert.ok(gameHtml.includes("addGrassPlacement('trail',segment,") &&
  gameHtml.includes("addGrassPlacement('settlement',point,") &&
  grassPlacementSource.includes("entry.kind==='trail'") &&
  grassPlacementSource.includes("entry.kind==='settlement'") &&
  !grassPlacementSource.includes('isVegetationTrailClearance(x,z,1.35)') &&
  !grassPlacementSource.includes('settlements.some('),
  'Grass placement must use the existing spatial grid for trail and settlement clearances without rescanning every path or settlement for each candidate.');
const grassGroundStart=gameHtml.indexOf('const grassGroundSample=(x,z)=>{');
const grassGroundEnd=gameHtml.indexOf('const tryPlaceGrass=',grassGroundStart);
const grassGroundSource=grassGroundStart>=0&&grassGroundEnd>grassGroundStart?gameHtml.slice(grassGroundStart,grassGroundEnd):'';
assert.ok(grassGroundSource.includes('slopeX*slopeX+slopeZ*slopeZ>.82*.82') &&
  grassGroundSource.includes('surfaceSlopeX*surfaceSlopeX+surfaceSlopeZ*surfaceSlopeZ>.82*.82') &&
  !grassGroundSource.includes('Math.hypot(') &&
  !grassPlacementSource.includes('Math.hypot('),
  'Grass candidate validation must use squared distances for slope and obstacle radii instead of repeated square roots.');

assert.ok(gameHtml.includes('activeBeachIslandScanAt=-Infinity') &&
  gameHtml.includes('now-activeBeachIslandScanAt<100&&moveX*moveX+moveZ*moveZ<4') &&
  gameHtml.includes('bestRatioSquared>boundary*boundary'),
  'Active coast selection must reuse its spatial result between nearby frames and still rescan on movement, time or ship/land transitions.');
assert.ok(gameHtml.includes('activeBeachIslandNearestIndex=-1,activeBeachIslandNearestRatioSquared=Infinity') &&
  gameHtml.includes('activeBeachIslandNearestIndex=nextIndex;') &&
  builder.includes('grass_current_island_marker') &&
  builder.includes('syncActiveBeachIsland();') &&
  builder.includes('const grassIslandLimitSquared=onShip?4:1.1881;') &&
  builder.includes('activeBeachIslandNearestRatioSquared<=grassIslandLimitSquared?activeBeachIslandNearestIndex:-1') &&
  !builder.includes('grass_stream_marker ='),
  'Grass visibility must reuse the cached nearest island while preserving the 2-radius ship approach preload without a second full island scan.');

for(const marker of [
  'worldPhaseTimingStats=Object.create(null)',
  'samplesMs:new Float32Array(120)',
  'p50Ms:at(.50)',
  'p95Ms:at(.95)',
  'p99Ms:at(.99)',
  'worldPhases:getWorldPhaseTimingSnapshot()',
  "forestInstancing:typeof window.__ELSN_FOREST_INSTANCING_STATS__==='function'?window.__ELSN_FOREST_INSTANCING_STATS__():null",
  "rockInstancing:typeof window.__ELSN_ROCK_INSTANCING__==='function'?window.__ELSN_ROCK_INSTANCING__():null",
  'getPerformanceSnapshot()',
  'gpuContextLifecycle',
  'perf_gpu_query_marker',
  'perf_audit_record_marker',
  'perf_render_loop_marker',
  'performanceAuditActive=perfAuditScenario',
  "perfGpuPending.length=0;perfGpuActiveQuery=null;perfGpuExtension=null;perfGpuMode='unavailable';perfGpuDisjoint=false;",
  'window.__ELSN_WILDLIFE_DIAGNOSTICS__',
  'wildlifeUpdatePerfSamples=new Float32Array(120)',
  'npcDialogue:window.__ELSN_NPC_DIALOGUES__',
  'atmosphere:window.__ELSN_ATMOSPHERE'
]) assert.ok(builder.includes(marker),'Subsystem performance report is missing: '+marker);

for(const marker of [
  'visualUpdate: summarize',
  'hearthSelection: summarize',
  'hearthMeshesLastRefresh',
  'this._recordPerformanceSample(\'visual\'',
  'this._recordPerformanceSample(\'fire\''
]) assert.ok(atmosphere.includes(marker),'Atmosphere profiler is missing: '+marker);

for(const marker of [
  'maxPositioningMs',
  'lastProjection',
  'positioningSamples',
  'positioningP50Ms:at(.50)',
  'positioningP95Ms:at(.95)',
  'positioningP99Ms:at(.99)'
]) assert.ok(dialogue.includes(marker),'Dialogue profiler/anchor diagnostics are missing: '+marker);

const anchorBuilder=builder.slice(builder.indexOf('npc_overlay_anchor_code = r"""'),builder.indexOf('if (scene_profile_code.count(npc_overlay_anchor_marker)'));
assert.ok(anchorBuilder.includes('boundingBox') && anchorBuilder.includes('for(let corner=0;corner<8;corner++)') && anchorBuilder.includes('TransformCoordinates(worldPoint,inverse)') && anchorBuilder.includes('inverse.invert()'),
  'NPC overlay height must use all eight mesh-bound corners transformed through complete mesh and root world matrices, including inherited rotation and scale.');
assert.ok(anchorBuilder.includes('function recoverNpcActorVisuals(parts,nowMs)') && anchorBuilder.includes('lastVisualRecoveryMeshes') && anchorBuilder.includes('proceduralFallbackBody'),
  'Nearby NPCs with zero renderable imported meshes must recover their visual hierarchy or use the existing fallback until the rig is visible.');
assert.ok(anchorBuilder.includes('parts.factionBadge.position.set(0,.34,0)') && anchorBuilder.includes('m.position.set(0,Number.isFinite(Number(e.y))'),
  'Faction emblems and health bars must have their local offsets reasserted on every anchor maintenance pass.');
assert.ok(anchorBuilder.includes('transformFallbacks') && anchorBuilder.includes('healthReattachments'),
  'NPC overlay anchor recovery must expose transform fallback and health-bar reattachment diagnostics.');


assert.ok(anchorBuilder.includes("now-parts.__elsnVisualAuditAt<1200") &&
  anchorBuilder.includes("visualAuditCacheHits++") &&
  anchorBuilder.includes("visualAuditRuns++") &&
  anchorBuilder.includes("recordFrameMaintenanceTiming('npcVisualRecoveryAudit',auditStarted)") &&
  anchorBuilder.includes("recoverNpcActorVisuals(p,now)"),
  'NPC mesh-visibility recovery must retain its automatic repair path while reusing a short-lived visibility audit between sweeps.');
assert.ok(builder.includes("nowMs-(parts.__elsnEnemyMeshAuditAt||0)>=1200") &&
  builder.includes("recordFrameMaintenanceTiming('enemyMeshVisibilityAudit',meshAuditStarted)") &&
  builder.includes("recordFrameMaintenanceTiming('enemyFallbackMeshAudit',meshAuditStarted)") &&
  builder.includes("nowMs-enemyVisualRecoveryAt<350") &&
  anchorBuilder.includes("now-(npcOverlayAnchorStats.lastSweepAt||0)<500"),
  'Enemy/NPC hierarchy repair cadence must remain active while expensive full mesh visibility scans are throttled and separately measured.');
assert.ok(dialogue.includes('lastPositioningMs') &&
  dialogue.includes('maxPositioningMs') &&
  dialogue.includes('lastProjection'),
  'NPC dialogue must expose positioning cost and current screen/world anchor telemetry.');

assert.ok(recorder.includes('liveAtmosphere.getPerformanceSnapshot()') &&
  recorder.includes('atmosphereVisualUpdateCpu') &&
  recorder.includes('atmosphereHearthSelectionCpu') &&
  recorder.includes('npcDialoguePositioningCpu') &&
  recorder.includes('wildlifeUpdateCpu') &&
  recorder.includes('positioningP99Ms') &&
  recorder.includes('readiness: Array.isArray(state.readiness)'),
  'Session reports must carry per-subsystem p50/p95/p99 CPU timings and per-animal readiness evidence.');
assert.ok(gameHtml.includes('EXT_disjoint_timer_query_webgl2')&&gameHtml.includes('EXT_disjoint_timer_query'),
  'The GPU timer-query path must remain available when supported.');
assert.ok(builder.includes('gpuTimerQueryExtensionName') && builder.includes('gpuDeviceTelemetry') &&
  builder.includes('gpuTimerQueryStatus') && builder.includes('maxRenderbufferSize') &&
  builder.includes('maxViewportDims'),
  'GPU telemetry must identify timer-query availability, adapter identity when exposed, and hardware limits.');
assert.ok(recorder.includes('contextLifecycle: runtime.gpuContextLifecycle') && recorder.includes('contextLifecycle: latestGpuSample'), 'Session reports must persist WebGL context loss and restoration events.');
assert.ok(recorder.includes('renderPipeline: runtime.renderPipelineDiagnostics') && recorder.includes('renderPipeline: latestGpuSample'), 'Session reports must persist the effective MSAA, post-processing, shadow-map, caster and render-target configuration.');
assert.ok(builder.includes('msaaSamples:pipeline&&Number.isFinite(Number(pipeline.samples))') && builder.includes('shadowCasterCount:map&&Array.isArray(map.renderList)?map.renderList.length:null'), 'The render pipeline snapshot must expose effective MSAA and the real shadow caster list without mutating rendering state.');
assert.ok(builder.includes('window.__ELSN_GPU_CONTEXT_LIFECYCLE=gpuContextLifecycle;') && builder.includes("gpuContextCanvas.addEventListener('webglcontextlost'") && builder.includes("gpuContextCanvas.addEventListener('webglcontextrestored'"), 'The runtime must observe WebGL context loss, creation failure and restoration without taking over Babylon recovery.');
assert.ok(builder.includes("if(perfAuditScenario==='sin seleccionar')return null;") && builder.includes("if(perfAuditScenario==='sin seleccionar')return;"), 'The always-running game loop must bypass GPU timer queries and audit writes when no audit scenario is selected.');
assert.ok(builder.includes('perf_render_loop_marker') && builder.includes("performanceAuditActive=perfAuditScenario!=='sin seleccionar'") && builder.includes('if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}'), 'The idle frame path must skip audit helper calls entirely.');
assert.ok(builder.includes("perfGpuPending.length=0;perfGpuActiveQuery=null;perfGpuExtension=null;perfGpuMode='unavailable';perfGpuDisjoint=false;"), 'GPU timer-query handles must be invalidated across WebGL context loss/restoration and lazily recreated by the next explicit audit.');
assert.ok(recorder.includes('frameP95Ms') && recorder.includes('frameP99Ms') &&
  recorder.includes('frameMaximumMs') && recorder.includes('measurementNote') &&
  recorder.includes('timerQueryStatus'),
  'Session reports must summarize GPU timer-query percentiles and distinguish unavailable measurements from zero.');
assert.ok(recorder.includes('cpuGpuDiagnosis') && recorder.includes('cpuWorldP95Ms') && recorder.includes('cpuRenderP95Ms') && recorder.includes('gpuP95Ms') && recorder.includes('cpuGpuVerdict'),
  'Session reports must classify likely CPU, GPU, mixed or inconclusive bottlenecks using independent P95 measurements.');
assert.ok(gameHtml.includes('gpuTimerQuery:\'not measured; scene.render duration is CPU wall-clock only\''),
  'Unavailable GPU timing must not be misreported as zero.');
const adaptiveQualityCode=builder.split('quality_adaptive_code = r"""')[1]?.split('"""')[0]||'';
assert.ok(builder.includes('qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)') && builder.includes('qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)') && builder.includes('physicalPixelCoveragePct') && adaptiveQualityCode.includes('qualityRuntimeAdaptiveActive=!isPerformanceMode;') && adaptiveQualityCode.includes('const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));') && adaptiveQualityCode.includes('gpu-pressure-inferred') && adaptiveQualityCode.includes('renderP95Ms') && adaptiveQualityCode.includes('renderBound') && adaptiveQualityCode.includes('render-submission-pressure-inferred') && adaptiveQualityCode.includes('cpu-bound-native-resolution-preserved') && adaptiveQualityCode.includes('headroom-recovery'), 'Quality must adapt internal DPR under GPU pressure while preserving separate CPU/GPU classification and a bounded resolution floor.');
assert.ok(builder.includes('const targetFrameRate=isPerformanceMode?30:60;'), 'The game must use realistic 60 FPS Quality and 30 FPS Performance targets.');
assert.ok(builder.includes("Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65)"), 'Mobile Quality must retain its original full-resolution scale.');
assert.ok(builder.includes("const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024") && builder.includes("nordicWaterMirror.refreshRate=isTouchDevice?12:8"), 'The water reflection resolution and refresh cadence must remain at their original full-quality settings.');
const reflectionStart=gameHtml.indexOf('let nordicWaterReflectionBuildPromise=null,requestedWaterReflectionIslandIndex=-2,waterReflectionBuildGeneration=0;');
const reflectionEnd=gameHtml.indexOf("\n try{\n  if(B.MirrorTexture",reflectionStart);
assert.ok(reflectionStart>=0&&reflectionEnd>reflectionStart,'The full-detail time-sliced water reflection builder must be present in game source.');
const reflectionBuilder=gameHtml.slice(reflectionStart,reflectionEnd);
for(const marker of ['const meshSnapshot=scene.meshes.slice();','const batchSize=isTouchDevice?24:40;','await yieldWaterReflectionBuildFrame();',"mode:'time-sliced-no-quality-reduction'","nordicWaterMirror.renderList=nextRenderList"])
 assert.ok(reflectionBuilder.includes(marker),'Missing full-quality reflection scheduling: '+marker);
for(const forbidden of ['foliageMesh','thinInstanceBatch','tinyReflectionDetail','list.length<180','reflectionFilteredMeshCount'])
 assert.ok(!reflectionBuilder.includes(forbidden),'Water reflections must keep all eligible scene detail; found content filter: '+forbidden);
assert.ok(builder.includes("highHeadroomQualityMobile?10:4"), 'Flagship mobile shadow refresh cadence must retain its original setting.');
assert.ok(atmosphere.includes("const poolSize = this.quality === 'low' ? 1 : 2") && atmosphere.includes("this._hearthMeshCache.set(hearth, included)"), 'Both mobile Quality hearth lights must remain active while their static mesh influence sets are cached.');
assert.ok(atmosphere.includes('this._hearthMeshPendingJobs = []') && atmosphere.includes('_processHearthMeshCacheWork()') && atmosphere.includes('this._hearthMeshScanBudget = this.isTouchDevice ? 384 : 768') && atmosphere.includes('const timeBudgetMs = this.isTouchDevice ? 2.0 : 3.5') && atmosphere.includes('performance.now() - started < timeBudgetMs') && atmosphere.includes('if (performance.now() - started >= timeBudgetMs) break;') && !atmosphere.includes('(end & 15)') && atmosphere.includes('this._hearthMeshPendingJobs.push(job)') && atmosphere.includes('job.cursor + budget'), 'Fireplace influence meshes must be discovered in bounded per-frame slices, not by synchronous scans across the full scene.');
assert.ok(atmosphere.includes("mobileHigh ? 24") && atmosphere.includes("mobileHigh ? 0.24"), 'Flagship mobile bloom quality must remain unchanged.');
assert.ok(builder.includes("f.light&&typeof f.light.isEnabled==='function'&&!f.light.isEnabled()"),
  'Disabled legacy hearth lights must not be animated every frame.');
assert.ok(builder.includes('sparkDx*sparkDx+sparkDz*sparkDz>140*140') &&
  builder.includes('smokeDx*smokeDx+smokeDz*smokeDz>180*180'),
  'Distant embers and smoke must be culled outside the local visual field while nearby effects remain intact.');

for(const phase of [
  'environment / island streaming',
  'environment / grass streaming',
  'environment / shadow caster maintenance',
  'environment / settlement integrity',
  'environment / atmosphere',
  'environment / water simulation',
  'environment / wildlife simulation'
]) assert.ok(builder.includes(phase), 'Environment profiling must split the measured water/world hotspot: '+phase);


assert.ok(validator.includes('"if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}"') &&
  !validator.includes('"perf_render_loop_marker"'),
  'Release validation must check the actual idle-frame guard emitted into the visual package, not a build-script variable name.');

assert.ok(validator.includes('worldPhaseTimings:getWorldPhaseTimingSnapshot()'),
  'Release validation must require the per-phase timing telemetry.');

for(const marker of ['optimizerPerformance:', 'spatialSelection:', 'waterAndReflections:', 'vegetationBatching:', 'shadowCasterManagement:', 'atmosphere:', 'wildlife:', 'npcDialogue:', 'minimap:', 'structureAuditCache:', 'worldPhases: phaseCosts']) {
  assert.ok(recorder.includes(marker),'Session report must expose measured optimizer performance: '+marker);
}

const atmosphereUpdate=atmosphere.slice(atmosphere.indexOf('    update(dt, force) {'),atmosphere.indexOf('    dispose() {'));
assert.doesNotMatch(atmosphereUpdate,/imageProcessing\\.(?:exposure|contrast)\\s*=\\s*lighting\\./,
  'Atmospheric frame updates must not mutate shared image-processing settings.');
assert.ok(atmosphere.includes('const imageConfigs = new Set(') && atmosphere.includes('imageConfig.exposure = 1.035') && atmosphere.includes('imageConfig.contrast = 1.10'),
  'Image-processing settings must be applied once at setup, not rewritten every dusk frame.');

assert.ok(builder.includes('distanceSquared=dx*dx+dz*dz;') &&
  builder.includes('animal.flee=distanceSquared<196?') &&
  builder.includes('if(animal.flee>0&&distanceSquared>.0001)') &&
  builder.includes('if(distanceSquared>(isTouchDevice?13225:27225)){') &&
  !builder.includes('dist=Math.sqrt(distanceSquared)'),
  'Wildlife decision cadence must use squared-distance thresholds and avoid a per-decision square root without changing flee or far-distance ranges.');

for(const marker of ['frameMaintenanceTimingStats=Object.create(null)','getFrameMaintenanceTimingSnapshot()', "recordFrameMaintenanceTiming('gullFlight'", "recordFrameMaintenanceTiming('enemyVisualRecovery'", "recordFrameMaintenanceTiming('npcOverlayMaintenance'", 'preWorldMaintenanceTimings:getFrameMaintenanceTimingSnapshot()']) assert.ok(builder.includes(marker),'Missing pre-world frame timing marker: '+marker);
assert.ok(recorder.includes('preWorldMaintenanceMs') && recorder.includes('cpuPreWorldP95Ms'),'Session recorder must include pre-world CPU in its bottleneck diagnosis.');

const gullFlightStart=builder.indexOf(' function updateAmbientGullFlight(');
const gullWingStart=builder.indexOf(' function updateGullWingFlapPose(now){',gullFlightStart);
const gullWingEnd=builder.indexOf(' function updateGullWingFlapPoseSafe',gullWingStart);
const gullFlightCode=builder.slice(gullFlightStart,gullWingStart);
const gullWingCode=builder.slice(gullWingStart,gullWingEnd);
assert.ok(gullFlightCode.includes('for(let birdIndex=0;birdIndex<birds.length;birdIndex++)') &&
  gullFlightCode.includes('__elsnGullNextHierarchyRepairAt') &&
  gullFlightCode.includes('hierarchyRepairOffset') &&
  gullFlightCode.includes('__elsnGullVisualSampleBucket') &&
  gullFlightCode.includes('visualSampleBucket'),
  'Gull hierarchy repairs and visual-bounds samples must be staggered across frames, while every bird keeps the same flight and repair checks.');
assert.ok(builder.includes('const gullWingNativeTargetCache=new WeakMap()') &&
  builder.includes('function getGullWingNativeTargets(flight)') &&
  gullWingCode.includes('getGullWingNativeTargets(flight)') &&
  gullWingCode.includes('nativeTargets.has(node)') &&
  !gullWingCode.includes('targets.some('),
  'Gull wing animation must cache the native animation-target membership instead of scanning every animation track for each wing on every frame.');

const grassWindClassStart=builder.indexOf('class NordicGrassWindPlugin');
const grassWindClassEnd=builder.indexOf('const grassWindPlugin=new NordicGrassWindPlugin(gm);',grassWindClassStart);
const grassWindBindingBlock=builder.slice(grassWindClassStart,grassWindClassEnd);
assert.ok(builder.includes('let grassWindCachedFrameId=-1,grassWindCachedTime=0;') &&
  builder.includes("const frameId=typeof scene.getFrameId==='function'?scene.getFrameId():NaN;") &&
  builder.includes("uniformBuffer.updateFloat('grassWindTime',grassWindTimeForCurrentFrame());") &&
  grassWindClassStart>=0 && grassWindClassEnd>grassWindClassStart &&
  !grassWindBindingBlock.includes('performance.now()'),
  'GPU grass wind time must be sampled once per Babylon scene frame, not once for each material/submesh bind.');

assert.ok(grassWindBindingBlock.includes('prepareDefines(defines,_scene,mesh){') &&
  grassWindBindingBlock.includes('if(mesh&&mesh.hasThinInstances===true)defines.INSTANCES=true;'),
  'Thin-instanced grass must declare Babylon INSTANCES before instanceColor and world-matrix attributes are compiled.');
const waterAnimatorStart=builder.indexOf('water_animation_replacement = r"""');
const waterAnimatorEnd=builder.indexOf('water_gpu_required_markers',waterAnimatorStart);
assert.ok(builder.includes('water_gpu_required_markers') &&
  builder.includes('cpuMeshVertexEvaluations:0') &&
  builder.includes('dynamicPositionUploads:0') &&
  builder.includes('dynamicNormalUploads:0'),
  'The water pipeline must expose zero CPU mesh deformation and zero ocean position/normal uploads.');
assert.ok(waterAnimatorStart>=0 && waterAnimatorEnd>waterAnimatorStart &&
  !builder.slice(waterAnimatorStart,waterAnimatorEnd).includes('updateVerticesData(B.VertexBuffer.PositionKind'),
  'The main ocean animation must not update mesh positions from JavaScript; foam meshes keep their independent updater.');
assert.ok(builder.includes('syncNordicWaterReflectionIsland()') &&
  builder.includes('if(foamWorkDue){') &&
  builder.includes("analyticGameplaySampler:'waterHeight'"),
  'GPU water deformation must preserve mirror scheduling, coastal foam and analytic gameplay sampling.');
const waterGpuStart=builder.indexOf('class NordicWaterGpuPlugin extends B.MaterialPluginBase');
const waterGpuEnd=builder.indexOf('const waterGpuPlugin=new NordicWaterGpuPlugin(M.water);',waterGpuStart);
const waterGpuShaderBlock=builder.slice(waterGpuStart,waterGpuEnd);
assert.ok(waterGpuStart>=0&&waterGpuEnd>waterGpuStart&&
  waterGpuShaderBlock.includes('norseWaterDetailRadiusSq')&&
  !waterGpuShaderBlock.includes('norseWaterDetailRadius*norseWaterDetailRadius')&&
  !/norseWaterDetailRadius(?!Sq)/.test(waterGpuShaderBlock)&&
  !waterGpuShaderBlock.includes('nwRadiusSq'),
  'The water vertex shader must receive the squared detail radius once instead of multiplying it per vertex.');
assert.ok(waterGpuShaderBlock.includes('this._lastUniformBuffer===uniformBuffer')&&
  waterGpuShaderBlock.includes('this._lastUniformFrame===frameId')&&
  waterGpuShaderBlock.includes('this._lastUniformBuffer=uniformBuffer'),
  'Water material uniforms must be bound at most once per scene frame for the same material UBO.');
assert.ok(waterGpuShaderBlock.includes('nwS3Squared')&&waterGpuShaderBlock.includes('nwS4Squared')&&
  waterGpuShaderBlock.includes('nwS3Cubed')&&waterGpuShaderBlock.includes('nwS4Cubed')&&
  !/pow\\(max\\(0\\.0,nwS[34]\\),3\\.0\\)/.test(waterGpuShaderBlock),
  'Water crest powers must be reused for height, normal derivatives and vertex-color crest highlights.');


assert.ok(diagnosticsCore.includes('preWorldMaintenanceMs'),'Phase 1 diagnostics must retain pre-world maintenance CPU cost.');
console.log('SUBSYSTEM PERFORMANCE CONTRACT: PASS (world phases, pre-world maintenance, atmosphere, hearths, wildlife, NPC dialogue, CPU and GPU timing).');
