'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');

const validator=fs.readFileSync('scripts/validate_release.py','utf8');
const indexHtml=fs.readFileSync('index.html','utf8');
const inspectorApp=fs.readFileSync('inspector/app.js','utf8');
const buildSite=fs.readFileSync('scripts/build_site.py','utf8');
const serviceWorker=fs.readFileSync('sw.js','utf8');
const atmosphereSource=fs.readFileSync('scripts/nordic/atmosphere-system.js','utf8');
const npcCore=fs.readFileSync('scripts/npc-agent-core.js','utf8');
const npcRuntime=fs.readFileSync('scripts/npc-agent-runtime.js','utf8');
const dialogueRuntime=fs.readFileSync('scripts/npc-dialogue-runtime.js','utf8');
const deployWorkflow=fs.readFileSync('.github/workflows/deploy-pages.yml','utf8');
const startupSmoke=fs.readFileSync('scripts/player-startup-smoke.mjs','utf8');

assert.ok(inspectorApp.includes("RAW+'/comparison-catalog.json?cache='+Date.now()") &&
  inspectorApp.includes("Number(catalog?.original?.pairCount)!==104") &&
  inspectorApp.includes("Number(catalog?.focused?.pairCount)!==16") &&
  inspectorApp.includes("countVerifiedComparisonPairs(original)!==104") &&
  inspectorApp.includes("countVerifiedComparisonPairs(focused)!==16") &&
  inspectorApp.includes("Todo listo; no hace falta importar ningún ZIP."),
  "The published Inspector must auto-load the immutable 104-pair archive and 16 exact-camera close-ups without a manual ZIP import.");

const expectedVersion=fs.readFileSync('VERSION','utf8').trim();
assert.ok(!indexHtml.includes('Pebbled sand albedo')&&!indexHtml.includes('const texSand=makePatternTexture'),
  'The release must not create the unused legacy pebble-sand texture alongside the V2 coastal PBR maps.');
assert.ok(indexHtml.includes('M.sand.diffuseTexture=texCoastalSand'),
  'The release must bind the active shoreline material to the new V2 sand albedo.');
assert.ok(buildSite.includes("window.getGamePerformanceSnapshot=(options={})=>{") &&
  buildSite.includes("preWorldMaintenanceTimings:typeof getFrameMaintenanceTimingSnapshot") &&
  buildSite.includes("worldPhaseTimings:typeof getWorldPhaseTimingSnapshot") &&
  buildSite.includes("options.resetFrameSamples===true") &&
  buildSite.includes("fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;") &&
  !buildSite.slice(buildSite.indexOf("window.getGamePerformanceSnapshot=(options={})=>{"),buildSite.indexOf("window.getGamePerformanceSnapshot=(options={})=>{")+10000).includes("scene.getTotalVertices"),
  "The performance snapshot must expose bounded CPU/GPU timings without invoking expensive full-scene health scans.");
assert.ok(buildSite.includes('scene.createOrUpdateSelectionOctree(64,3)'),"The Quality build must use Babylon spatial selection for the high-mesh-count scene.");
assert.ok(buildSite.includes('scene.onNewMeshAddedObservable.add') && buildSite.includes('scene.onMeshRemovedObservable.add'),"Meshes created or disposed after the octree build must stay correctly tracked.");
assert.ok(buildSite.includes("GroundSplashParticleBatch")&&buildSite.includes("mesh.alwaysSelectAsActiveMesh=true"),"The thin-instance splash pool must be classified as a dynamic effect and retained in the render list.");
assert.ok(buildSite.includes("particle.size=wet?rand(.12,.18)")&&buildSite.includes("particle.life=particle.maxLife=wet?rand(.72,1.02)"),"The existing splash particles must become visible without increasing their count.");
assert.ok(atmosphereSource.includes("norseSunSurfaceVertexShader")&&atmosphereSource.includes("NorseSunSurfaceMaterial"),"The release must ship the lightweight procedural photosphere on the existing sun disc.");
assert.ok(buildSite.includes('spatialDynamicReasonForMesh') && buildSite.includes('mesh.__elsnSpatialDynamic'),"Only classified dynamic actors, animated geometry and effects must enter the dynamic selection list.");
assert.ok(buildSite.includes('meshSelectionDynamicContentRatio:spatialSelectionStats.dynamicContentRatio'),"The release must report the static/dynamic selection ratio.");
assert.ok(buildSite.includes("spatialVegetationMotionPattern=/^(?:mixedForestTree|treeCanopyWindPivot|fallingTree|fallingForestTree)/i"),"The complete wind-animated forest root, canopy and felled trees must remain dynamic; static foliage and scenery remain spatially indexed.");
assert.ok(buildSite.includes("created-after-octree") && buildSite.includes("octree-initial-dynamic"),"New meshes and Babylon initial dynamic entries must be tracked.");
assert.ok(indexHtml.includes("addSpatialDynamicMesh(mesh,'falling-tree',true)"),"Felled trees must be transferred to dynamic octree selection before falling.");
const startupGateStart=buildSite.indexOf('startup_gate_code = """');
const startupGateEnd=buildSite.indexOf('\n"""',startupGateStart+'startup_gate_code = """'.length);
const startupGate=startupGateStart>=0&&startupGateEnd>startupGateStart?buildSite.slice(startupGateStart,startupGateEnd):'';
const startupGateBarrierEnd=startupGate.indexOf("window.__ELSN_STARTUP_RESOURCE_GATE__=");
const startupGateBarrier=startupGateBarrierEnd>=0?startupGate.slice(0,startupGateBarrierEnd):'';
assert.ok(buildSite.includes("worldPreparationCoordinator.run([") &&
  startupGate.includes("id:'initial-coast'")&&startupGate.includes("id:'initial-view'")&&
  startupGate.includes("fauna:{required:!coastalReferenceMode")&&startupGate.includes("complete:coastalReferenceMode===true||(window.__elSinNombreBackgroundModelTasks?.fauna==='ready-before-entry'")&&startupGate.includes("audioRequiredForEntry:false")&&
  !startupGate.includes("id:'fauna'")&&!startupGate.includes("id:'spatial-index'")&&
  !startupGate.includes("id:'all-scene-readiness'")&&
  !startupGateBarrier.includes("await loadWildlifeModels()")&&!startupGateBarrier.includes("await loadRiggedCoastalGulls()")&&
  startupGateBarrier.includes("await buildSpatialSelectionOctree()")&&
  !startupGate.includes("await startupAudioPreload")&&!startupGate.includes("await startupMusicPreload")&&
  !buildSite.includes("Promise.resolve().then(()=>buildSpatialSelectionOctree())")&&
  !buildSite.includes("window.__ELSN_SPATIAL_BUILD_PROMISE__=spatialBuildPromise"),
  "La barrera de entrada exige fauna completa y prepara el índice espacial bajo la pantalla de carga; el audio sigue siendo asíncrono y las costas remotas siguen bajo demanda.");
assert.ok(buildSite.includes("window.__ELSN_STARTUP_HANDOFF__={phase:'entered'") &&
  buildSite.includes("phase='reveal-selector'") && buildSite.includes("phase='world-ready'") &&
  buildSite.includes("window.__ELSN_STARTUP_RESOURCE_GATE__.ready!==true") &&
  buildSite.includes("window.__ELSN_WORLD_PREPARATION__.status!=='ready'") &&
  buildSite.includes("window.__ELSN_SPATIAL_BUILD_PROGRESS__"),
  "Startup diagnostics and the handoff must be guarded by completed world preparation.");

const startupCoastWarmupStart=buildSite.indexOf('startup_coast_warmup_code = """');
const startupCoastWarmupEnd=buildSite.indexOf('if html.count(fauna_scene_marker)',startupCoastWarmupStart);
assert.ok(startupCoastWarmupStart>=0&&startupCoastWarmupEnd>startupCoastWarmupStart,
  "The full initial coastline must be prepared during the blocking startup stage.");
const startupCoastWarmup=buildSite.slice(startupCoastWarmupStart,startupCoastWarmupEnd);
const startupCoastStages=[
  "runCoastStage('syncActiveBeachIsland'",
  "runCoastStage('syncActiveTidalFoamIsland'",
  "runCoastStage('syncNordicWaterReflectionIsland'"
].map(stage=>startupCoastWarmup.indexOf(stage));
assert.ok(startupCoastWarmup.includes("if(!coastalReferenceMode)")&&
  startupCoastStages.every(index=>index>=0)&&
  startupCoastStages[0]<startupCoastStages[1]&&startupCoastStages[1]<startupCoastStages[2]&&
  startupCoastWarmup.includes("budgetMs:coastBudgetMs")&&startupCoastWarmup.includes("coastBudgetMs=8000")&&
  startupCoastWarmup.includes("runCoastStage")&&startupCoastWarmup.includes("yieldStartupCoastFrame('después de syncActiveBeachIsland')")&&
  startupCoastWarmup.includes("yieldStartupCoastFrame('después de syncActiveTidalFoamIsland')")&&
  startupCoastWarmup.includes("yieldStartupCoastFrame('después de syncNordicWaterReflectionIsland')")&&
  startupCoastWarmup.includes("coastReport.checks={seabed:")&&startupCoastWarmup.includes("coastReport.checks={seabed:")&&
  startupCoastWarmup.includes("degraded-timeout")&&
  startupCoastWarmup.includes("coastReport.shaderCompile.status==='deferred'")&&
  startupCoastWarmup.includes("!coastReport.reflectionTemporarilyDisabled")&&
  startupCoastWarmup.includes("shaderWarmupComplete:false")&&
  startupCoastWarmup.includes("runtimeFallback:'Babylon native compilation'")&&
  startupCoastWarmup.includes("recordStartupTask('Costa, rompiente y reflejos de la isla inicial'"),
  "Initial coastal stages and waits must be individually timed and diagnosed, with a bounded 8-second deadline and a fail-open recovery path.");
assert.ok(buildSite.includes('html = html.replace(fauna_scene_marker, startup_coast_warmup_code + "\\n" + fauna_scene_marker, 1)'),
  "Initial coastal warm-up must be inserted before the complete scene/shader readiness barrier.");
const coastInsertionAt=buildSite.indexOf("html = html.replace(fauna_scene_marker, startup_coast_warmup_code");
assert.ok(coastInsertionAt>=0&&buildSite.includes("fauna_status_replacement =")&&
  buildSite.includes("fauna:'loading-before-entry'")&&
  buildSite.includes("await loadRiggedCoastalGulls();")&&
  buildSite.includes("await loadWildlifeModels();")&&
  buildSite.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'")&&
  buildSite.includes("state:'queued-after-entry',gameplayReady:true,modelsReady:false")&&
  buildSite.includes("if(!gameplayReady)throw new Error('El roster de juego inicial no tiene cuerpos, IA y colisiones disponibles:")&&
  buildSite.includes("await playerHumanLoadPromise;")&&
  buildSite.includes("let npcStartupPromise=Promise.resolve(0);")&&
  buildSite.includes("scheduleOptionalNpcModels();")&&
  !buildSite.includes("await preloadNearbyNpcVisualUpgradesBeforeEntry(")&&
  buildSite.includes("post_entry_fauna_replacement =")&&
  buildSite.includes("window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry'"),
  "The protagonist and gameplay-ready NPC actors must gate entry; secondary NPC GLBs upgrade after entry, while five gulls and three terrestrial animals complete the pre-entry fauna gate.");
assert.ok(buildSite.includes("coast:window.__ELSN_INITIAL_COAST_WARMUP__||null")&&
  buildSite.includes("!['ready','degraded','degraded-timeout'].includes(startupResourceSnapshot.coast.status)"),
  "The startup gate must accept a reported degraded coast after the 8-second recovery deadline.");


const wildlifeDefinitionsAt=indexHtml.indexOf('const WILDLIFE_MODEL_DEFS=');
const wildlifePrefetchAt=indexHtml.indexOf('const startupCriticalModelPrefetch=new Map();');
const wildlifePrefetchEndMarker="startupModelPrefetchReport.status='fetching-in-background';";
const wildlifePrefetchEndAt=indexHtml.indexOf(wildlifePrefetchEndMarker,wildlifePrefetchAt)+wildlifePrefetchEndMarker.length;
const wildlifeDownloadAt=indexHtml.indexOf('async function downloadWildlifeBlob(kind){');
const wildlifePrefetchBlock=wildlifePrefetchAt>=0&&wildlifePrefetchEndAt>wildlifePrefetchAt?indexHtml.slice(wildlifePrefetchAt,wildlifePrefetchEndAt):'';
assert.ok(wildlifeDefinitionsAt>=0&&wildlifePrefetchAt>wildlifeDefinitionsAt&&wildlifePrefetchAt<wildlifeDownloadAt&&
  wildlifePrefetchAt<indexHtml.indexOf('const ambientFauna=')&&
  wildlifePrefetchBlock.includes('Object.entries(WILDLIFE_MODEL_DEFS)')&&
  wildlifePrefetchBlock.includes("ENEMY_HUMAN_GLB_URL,'caballero acorazado'")&&
  indexHtml.includes("CIVILIAN_HUMAN_GLB_URL,'aldeano riggeado'")&&indexHtml.indexOf("prefetchStartupCriticalModel(CIVILIAN_HUMAN_GLB_URL,'aldeano riggeado')")>indexHtml.indexOf('const isGalaxyA12NachoPerformance=')&&
  wildlifePrefetchBlock.includes('Seagull.glb')&&
  'Los GLB del caballero, aldeano, gaviotas y las tres especies terrestres deben precargarse al principio y sus cargadores deben consumir el blob anticipado sin duplicar la descarga.');
assert.ok(startupSmoke.includes('modelPrefetch:window.__ELSN_STARTUP_MODEL_PREFETCH__||null'),
  'El smoke de arranque debe conservar el estado de cada precarga temprana para diagnosticar descargas pendientes.');
assert.ok(startupSmoke.includes("manifest.wildlifeCache={status:'preloaded-before-entry'};")&&
  startupSmoke.includes("const preEntryCompletion=await page.evaluate")&&
  startupSmoke.includes("tasks?.fauna,'ready-before-entry'")&&
  startupSmoke.includes("requiredWildlifeCacheModels=['Deer.glb','Stag.glb','Wolf.glb']")&&
  startupSmoke.includes("assert.deepEqual(postEntryFaunaWork,{calls:[],network:[],resources:[]}")&&
  startupSmoke.includes("postEntryNpcVisualUpgradeWork=postEntryOptionalWork")&&
  startupSmoke.includes("postEntryOptionalWork.calls.length>=2")&&
  startupSmoke.includes("assert.equal(npcUpgradeState,'ready-after-entry'")&&
  startupSmoke.includes("assert.equal(unexpectedPostEntry.resources.length,0"),
  "The startup smoke must prove cached fauna before entry, no post-entry fauna work, playable NPC actors at entry, and two asynchronous NPC GLB upgrades after entry.");
assert.ok(validator.includes('"Promise.resolve(reflectionWarmupPromise).then("'),
  "The release gate must keep the asynchronous reflection warmup check as an independent marker, not concatenate it with the next startup assertion.");
assert.ok(validator.includes("tasks?.fauna,'ready-before-entry'")&&
  validator.includes("assert.deepEqual(postEntryFaunaWork,{calls:[],network:[],resources:[]}")&&
  validator.includes("postEntryNpcMountTimings.length>=2"),
  "The Python release gate must agree with the real startup smoke policy instead of forbidding intentional asynchronous NPC visual upgrades.");
assert.ok(validator.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks && window.__elSinNombreBackgroundModelTasks.fauna!=='ready-before-entry')")&&
   validator.includes("faunaBackgroundLoad:window.__elSinNombreBackgroundModelTasks&&window.__elSinNombreBackgroundModelTasks.fauna||'not-started'"),
   "The release gate must preserve coastal-reference fauna isolation and accept the ready-before-entry guard emitted by the builder.");
assert.ok(validator.includes("startupResourceSnapshot.npcRoster.gameplayReady!==true")&&
  validator.includes("startupResourceSnapshot.npcVisuals.gameplayActorsReady!==true")&&
  validator.includes("window.__elSinNombreStartupNpcRoster={state:'queued-after-entry',gameplayReady:true")&&
  validator.includes("task.npc='queued-after-entry';task.fauna='ready-before-entry'")&&
  !validator.includes('"startupResourceSnapshot.npcVisuals.nearbyFallbackCount!==0"')&&
  !validator.includes('"await preloadNearbyNpcVisualUpgradesBeforeEntry()"'),
  "The release gate must accept gameplay-ready NPC actors with optional GLB visual upgrades queued after entry, while still requiring complete pre-entry fauna.");
assert.ok(validator.includes('pre_entry_fauna_start = index_html.find("const preEntryContentStartedAt=performance.now();")')&&
  validator.includes('pre_entry_fauna_end = index_html.find("setLoadingProgress(97,coastalReferenceMode?", pre_entry_fauna_start)'),
  "The pre-entry validation slice must start before the NPC readiness snapshot so it includes both NPC and fauna checks.");
assert.ok(validator.includes('"window.__ELSN_OPTIONAL_NPC_MODELS__={state:\'queued-after-entry\'"')&&
  validator.includes('"const civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive?"')&&
  validator.includes("if(window.__ELSN_OPTIONAL_NPC_MODELS__?.state==='queued-after-entry'&&typeof scheduleOptionalNpcModels==='function')scheduleOptionalNpcModels();")&&
  !validator.includes('"if(isMobilePeakMemorySensitive){"'),
  "Mobile NPC release checks must validate the current deferred-upgrade scheduler and memory-aware load path, not a retired conditional.");

const sourceVersionToken="__ELSN_GAME_VERSION__";
const htmlVersion=indexHtml.split('name="el-sin-nombre-build" content="')[1]?.split('"')[0];
const titleVersion=indexHtml.split('Capítulo I: Un hombre sin tierra · ')[1]?.split('<')[0];

assert.match(expectedVersion,/^\d+\.\d+\.\d+$/,"VERSION must be a semantic game release number.");
assert.equal(htmlVersion,sourceVersionToken,"Source HTML must defer its build number to VERSION.");
assert.equal(titleVersion,sourceVersionToken,"The title must use the same generated version token.");
assert.ok(buildSite.includes('VERSION_FILE = ROOT / "VERSION"') &&
  buildSite.includes('VERSION_TOKEN = "__ELSN_GAME_VERSION__"') &&
  buildSite.includes('html = html.replace(VERSION_TOKEN, GAME_VERSION)'),
  "The builder must inject the canonical VERSION into the page instead of carrying a second release number.");
assert.ok(serviceWorker.includes('el-sin-nombre-shell-__ELSN_GAME_VERSION__-telemetry1') &&
  serviceWorker.includes('./assets/runtime/el-sin-nombre-runtime-__ELSN_GAME_VERSION__.js') &&
  serviceWorker.includes('./scripts/game-session-recorder.js?v=__ELSN_GAME_VERSION__-session-audit1'),
  "The Service Worker must derive its shell, runtime and session cache URLs from the canonical version token.");
assert.ok(!/name="el-sin-nombre-build"\s+content="0\.6\.\d+"/.test(indexHtml) &&
  !/Capítulo I: Un hombre sin tierra · 0\.6\.\d+/.test(indexHtml),
  "The source page must use the canonical VERSION token instead of embedding any fixed game release number.");
assert.ok(buildSite.includes('sw_version_token_count = sw_source.count(VERSION_TOKEN)') &&
  buildSite.includes('sw_source = sw_source.replace(VERSION_TOKEN, game_version)'),
  "The generated Service Worker must receive the exact same version as the page.");
assert.ok(startupSmoke.includes('meta[name="el-sin-nombre-build"]') &&
  startupSmoke.includes('session-audit1'),
  "The offline smoke must probe the session recorder URL from the version actually served by the page.");
assert.ok(deployWorkflow.includes("^(VERSION|index\\.html|sw\\.js|assets/") &&
  deployWorkflow.includes("^(VERSION|sw\\.js|index\\.html|scripts/"),
  "Changing VERSION alone must trigger the site, game and offline release gates.");
assert.equal(deployWorkflow.split("el-sin-nombre-bandas-sonoras\\.zip").length - 1, 2,
  "Changing the soundtrack archive must trigger both the site build and gameplay acceptance gates.");
assert.ok(indexHtml.includes("mesh.alwaysSelectAsActiveMesh=!!(mesh.skeleton||Number(mesh.numBoneInfluencers)>0);") &&
  indexHtml.includes("mesh.refreshBoundingInfo()"),
  "The published HTML must refresh fauna bounds and preserve animated skinned-mesh visibility protection.");
assert.ok(buildSite.includes("mature-scots-pine-tree.glb") &&
  buildSite.includes("mature-norway-spruce-tree.glb") &&
  buildSite.includes("oak-textured.glb") &&
  buildSite.includes("mergeStaticDecorByMaterial") &&
  buildSite.includes("await loadForestTreeTemplates()"),
  "The release must package and block on all three complete forest models.");
assert.ok(buildSite.includes("targetGullMaxExtentMeters=.55") &&
  buildSite.includes("fittedMaxExtent>.57") &&
  buildSite.includes("visualRoot.position.copyFrom(sourceCenter.scale(-1))"),
  "The release must center the gull hierarchy and enforce the measured 0.55 m biological size.");
assert.ok(buildSite.includes("const requiredFlightParts=[leftWing,rightWing,tail,head,neck,leftHindUpLeg,rightHindUpLeg,leftHindLeg,rightHindLeg]") &&
  buildSite.includes("flightRig,animation:nativeFlightClip,phase:i*1.25") &&
  buildSite.includes("alignAxis=(from,to)") &&
  buildSite.includes("visualRoot.rotationQuaternion=alignAxis(bodyAxis,new B.Vector3(0,0,1))") &&
  buildSite.includes("const groups=inst.animationGroups||[],nativeFlightClip=groups.find(group=>/fly/i.test(String(group.name||'')))||null,fly=nativeFlightClip;") &&
  buildSite.includes("rightHindLeg:{node:rightHindLeg},animationGroup:nativeFlightClip") &&
  buildSite.includes("nativeFlightClip.start(true,1,nativeFlightClip.from,nativeFlightClip.to)") &&
  buildSite.includes("nativeFlightClip.goToFrame(nativeFlightClip.from+(nativeFlightClip.to-nativeFlightClip.from)*.5)") &&
  buildSite.includes("alignment:{source:'native-Fly-midpoint'") &&
  buildSite.includes("alignmentDot<.995") &&
  buildSite.includes("function updateAmbientGullFlight(nowSeconds,updateSource='scene-observer'){") && buildSite.includes("window.__ELSN_GULL_FLIGHT_RENDER__={active:true,frameTicks:0,updatedBirds:0,updateErrors:0,worldMatrixRecoveries:0,stalledBirds:0,lastTimestamp:null,lastError:null};") &&
  buildSite.includes("function evaluateCoastalGullFlightPoint(angle,phase,radius,altitude,centerX,centerZ){") && buildSite.includes("recoverGullWorldHierarchy(b)") && buildSite.includes("flightLastVisualStepMeters") &&
  buildSite.includes("flight.speedRatio=.96+.08*Math.sin(flightElapsed*.7+phase);") &&
  buildSite.includes("if(!flight.isPlaying)flight.start(true,1,flight.from,flight.to);") &&
  !buildSite.includes("addFlightTrack(") &&
  !buildSite.includes("Seagull_Flight_Loop_") &&
  !buildSite.includes("El GLB de gaviota no contiene el clip Fly obligatorio"),
  "The gull must be aligned horizontally and play the complete native GLB flight clip without constructing a redundant animation.");
assert.ok(buildSite.includes("gullWingFlapObserver=scene.onBeforeRenderObservable.add") && buildSite.includes("function maintainActiveEnemyVisuals(nowMs){") && buildSite.includes("maintainActiveEnemyVisuals(now);") && buildSite.includes("const holderParent=socket||realPlayerModelPivot;") && buildSite.includes("if(realWeaponHolder.parent!==holderParent)realWeaponHolder.parent=holderParent;"), "The build must recover invisible hostiles, restart stalled gull wing motion and anchor weapons to player space.");
assert.ok(buildSite.includes("scene.setRenderingAutoClearDepthStencil(1,false,false,false)"),
  "Transparent ground effects in rendering group 1 must preserve opaque-world depth.");
assert.ok(buildSite.includes("minGapMeters:6.5") && buildSite.includes("(canopyRadius+otherRadius)*1.12") &&
  buildSite.includes("ring<=16") && buildSite.includes("overlapPairs"),
  "Conifers must use measured canopy clearances, a wider in-island relocation search and an overlap audit.");
assert.ok(atmosphereSource.includes("profile.exposure = 1.035") && atmosphereSource.includes("imageConfig.contrast = 1.10") &&
  !atmosphereSource.includes("this.scene.imageProcessingConfiguration.exposure = lighting.exposure"),
  "Dusk must not rewrite shared image-processing settings on every visual update.");
assert.ok(buildSite.includes('weapon_parent_marker') && buildSite.includes('realWeaponHolder.parent=socket||realPlayerModelPivot;') && buildSite.includes('weapon_sync_parent_marker') && buildSite.includes('const holderParent=socket||realPlayerModelPivot;') && indexHtml.includes('holderParent.getWorldMatrix().clone()') && indexHtml.includes('realWeaponAnchorType=\'club-local-player-anchor\'') && indexHtml.includes('TransformCoordinates(gripWorld,inverseParent)'),
  'The equipped club must stay under the moving player model hierarchy rather than a detached world-space anchor.');
assert.ok(indexHtml.includes('function hideFactionBadge(parts)') && indexHtml.includes('hideFactionBadge(e.parts)') && indexHtml.includes('hideFactionBadge(fallen.parts)'),
  'Faction markers and health overlays must be cleaned when a guard dies or its corpse is retired.');
assert.ok(indexHtml.includes('if(!sameIsland&&!grassStreamPromise)') && indexHtml.includes('if(sameIsland&&!force){grassSameIslandSkipCount++;return;}') && indexHtml.includes('grassStreamBuildCount++'),
  'Full-island Quality grass must not rebuild on same-island player movement.');
const npcDialogueRuntime=fs.readFileSync('scripts/npc-dialogue-runtime.js','utf8');
assert.ok(buildSite.includes('occluders:trees,naturalOccluders:naturalShrubs'),"The dialogue bridge must supply tree and shrub occluders.");
assert.ok(npcDialogueRuntime.includes('BABYLON.MeshBuilder.CreatePlane') &&
  npcDialogueRuntime.includes('new BABYLON.DynamicTexture') &&
  npcDialogueRuntime.includes('function liveHeadNode(parts,scene)') &&
  npcDialogueRuntime.includes('function positionBubbleAtLiveAnchor(slot,npc,scene)') &&
  npcDialogueRuntime.includes('slot.mesh.parent=null') &&
  npcDialogueRuntime.includes('positionBubbleAtLiveAnchor(slot,npc,s.scene)') &&
  npcDialogueRuntime.includes('scene.onBeforeRenderObservable.add') &&
  npcDialogueRuntime.includes('slot.mesh.billboardMode=BABYLON.Mesh.BILLBOARDMODE_ALL') &&
  npcDialogueRuntime.includes('liveAttachmentFrames') &&
  !npcDialogueRuntime.includes('Core.isSegmentOccluded'),
  "NPC dialogue must follow the live head/root world transform on every render frame.");
assert.ok(npcDialogueRuntime.includes('function positionTick()') &&
  npcDialogueRuntime.includes('POSITION_UPDATE_MS') &&
  npcDialogueRuntime.includes('if(!lastActive||!slots.some(slot=>slot.current)'),
  "Dialogue maintenance must run on a bounded timer only while a conversation is active.");

assert.ok(buildSite.includes('USER_AGENT = f"EL-SIN-NOMBRE-WebBuild/{GAME_VERSION}') &&
  buildSite.includes('if game_version != GAME_VERSION:'),
  "The build User-Agent and extracted HTML build must follow VERSION.");
assert.ok(validator.includes('VERSION_FILE = ROOT / "VERSION"') &&
  validator.includes('EXPECTED_VERSION = VERSION_FILE.read_text(encoding="utf-8").strip()'),
  "Release validation must derive the expected version from VERSION.");
const npcBrainVersionedUrl = './scripts/npc-village-brain-core.js?v=' + sourceVersionToken;
assert.ok(serviceWorker.includes('"' + npcBrainVersionedUrl + '"') &&
  buildSite.includes('npc-village-brain-core.js?v={game_version}'),
  "The NPC brain cache URL must derive from the same canonical VERSION token as the page and service worker.");
assert.ok(indexHtml.includes('<script src="' + npcBrainVersionedUrl + '"></script>'),
  "The village brain must load synchronously before the inline game bootstrap and use the service-worker cache URL.");
assert.ok(indexHtml.includes("brainState:window.ELSN_NPC_VILLAGE_BRAIN?.createState(parts.name,n,0)||null") &&
  !indexHtml.includes("createState(parts.name,n,elapsed)"),
  "Civilian brain state must initialize without reading the game clock before its lexical initialization.");
assert.ok(validator.includes("brain_script_tags") && validator.includes("cargar una sola copia versionada del cerebro NPC"),
  "Release validation must accept the early synchronous brain script without requiring a duplicate deferred tag.");
assert.ok(buildSite.includes("gameStarted=true;fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;") && buildSite.includes("gameplayAgeSeconds:startupTimeline.gameStartedAt?") && buildSite.includes("gameplaySamples:fpsFrameSampleCount") && buildSite.includes("gameplaySampleWarmup:fpsFrameSampleCount<90"),"Performance sampling must reset at gameplay handoff and expose gameplay sample readiness.");
assert.ok(buildSite.includes('html = html.replace(VERSION_TOKEN, GAME_VERSION)') &&
  buildSite.includes('diagnostic_build_replacement = f"reportVersion:\'79\',build:\'{game_version}\'"'),
  "The build must replace all visible build tokens and diagnostic build identifiers from the canonical version.");
assert.ok(buildSite.includes("qualityDprCurrent=qualityDpr") && buildSite.includes("qualityRuntimeAdaptiveActive=!isPerformanceMode;") && buildSite.includes("const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));") && buildSite.includes("qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)") && buildSite.includes("qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)") && buildSite.includes("physicalPixelCoveragePct") && buildSite.includes("window.__ELSN_RENDER_RESOLUTION=()=>{"),"Quality must use adaptive internal render resolution with a bounded floor and report physical-panel coverage.");
const qualityAdaptiveCode=buildSite.split('quality_adaptive_code = r"""')[1]?.split('"""')[0]||"";
assert.ok(qualityAdaptiveCode.includes("qualityRuntimeAdaptiveActive=!isPerformanceMode;") && qualityAdaptiveCode.includes("const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));" ) && qualityAdaptiveCode.includes("gpu-pressure-inferred") && qualityAdaptiveCode.includes("renderP95Ms") && qualityAdaptiveCode.includes("renderBound") && qualityAdaptiveCode.includes("render-submission-pressure-inferred") && qualityAdaptiveCode.includes("cpu-bound-native-resolution-preserved") && qualityAdaptiveCode.includes("headroom-recovery") && qualityAdaptiveCode.includes("window.__ELSN_ADAPTIVE_RESOLUTION_TEST__=()=>{"),"Normal gameplay must adapt internal resolution to GPU pressure while retaining a bounded high-quality floor and gradual recovery.");
assert.ok(!qualityAdaptiveCode.includes("qualityDprSlowSamples") && !qualityAdaptiveCode.includes("qualityDprStableSamples"),"The adaptive controller must use bounded rolling frame and CPU windows.");
assert.ok(buildSite.includes("Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65)"),"The high-headroom mobile Quality startup scale must preserve its original full-resolution setting.");
assert.ok(buildSite.includes("const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024"),"The original mobile water-reflection resolution must be preserved.");
assert.ok(buildSite.includes("highHeadroomQualityMobile?10:4"),"The original flagship mobile shadow-refresh cadence must be preserved.");
assert.ok(buildSite.includes("qualityLabFsr1Requested") && buildSite.includes("const fsr1InputScale=.87;") && buildSite.includes("if(fsr1Candidate){"),"FSR1 must be gated behind the debug opt-in and reuse the original EASU+RCAS path.");
const labSource=fs.readFileSync("scripts/quality-render-lab.js","utf8");
assert.ok(labSource.includes("BENCHMARK_MS=15000") && labSource.includes("PRESETS=[1.8,2.1,2.5,3.0,3.75]") && labSource.includes("CROP_ZOOM=2"),"The quality lab must benchmark for 15 s and export a 2x crop.");
assert.ok(buildSite.includes('legacy_fsr_guard = "if(" + "fsr1" + "Candidate){"') && buildSite.includes('html.replace(legacy_fsr_guard, "if(!fsr1Candidate)'),"The legacy FSR branch must be guarded before scene startup.");
assert.ok(buildSite.includes('"loaderVersion": BABYLON_VERSION') && buildSite.includes('"defaultBackend": "WebGL2-preferred"'),"The asset manifest must record the exact Babylon/glTF loader pair and validated backend.");
assert.ok(buildSite.includes("new B.EngineInstrumentation(engine)") && buildSite.includes("new B.SceneInstrumentation(scene)"),"The build must expose Babylon-native profiling only to diagnostics.");
assert.ok(buildSite.includes("qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)") && buildSite.includes("qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)") && buildSite.includes("window.__ELSN_RENDER_RESOLUTION=()=>{") && buildSite.includes("physicalPixelCoveragePct") && buildSite.includes("window.__ELSN_ADAPTIVE_RESOLUTION__"),"The Quality profile must expose fixed native render scale and physical-pixel coverage.");
assert.match(buildSite,/BABYLON_VERSION = "9\.35\.0"/,"The packaged engine must include the DynamicTexture null-update fix.");
assert.ok(buildSite.includes('f"https://cdn.babylonjs.com/v{BABYLON_VERSION}/babylon.js"'),"The engine URL must use the pinned Babylon version.");
assert.ok(buildSite.includes('f"https://cdn.babylonjs.com/v{BABYLON_VERSION}/loaders/babylonjs.loaders.min.js"'),"The glTF loader must match the engine version.");
assert.ok(buildSite.includes('legacy_fallback_count = html.count("7.54.3")') && buildSite.includes('fallback_version_count = html.count(BABYLON_VERSION)') && buildSite.includes('if fallback_version_count < 4:'), "The build must accept already-synchronized Babylon fallback versions and remain idempotent.");
const riggedModelDownloads = {
  viking: "https://grab3d.com/dl/viking-rigged/viking-rigged.glb",
  armoredKnight: "https://grab3d.com/dl/armored-knight-rigged/armored-knight-rigged.glb",
  manBase: "https://grab3d.com/dl/man-base-character-rigged/man-base-character-rigged.glb",
};
for (const [model, url] of Object.entries(riggedModelDownloads)) {
  assert.ok(buildSite.includes(url), `The ${model} model must use the rigged-package URL returned by Grab3D.`);
}
assert.ok(buildSite.includes('if url.startswith("https://grab3d.com/")'),
  "Large rigged packages from Grab3D must be removed from the concurrent download pool.");
assert.ok(buildSite.includes("for relative, (url, minimum, kind) in grab3d_downloads.items():"),
  "Grab3D model downloads must be serialized while preserving all validation.");
assert.ok(buildSite.includes("const targetFrameRate=isPerformanceMode?30:60;") && buildSite.includes("renderedFps=measured") && buildSite.includes("fpsHudTime+=rawFrameMs/1000;fpsHudFrames++"),"The Quality runtime must report rendered FPS against a 60 FPS Quality / 30 FPS Performance target without imposing a lower render cadence.");
assert.ok(buildSite.includes("frame_loop_replacement = frame_loop_marker") && buildSite.includes("frame_clock_replacement = frame_clock_marker"),"The Babylon loop must remain uncapped and render at the available device refresh rate.");
assert.ok(buildSite.includes("highHeadroomQualityMobile?2048:1024"),"High-headroom phones must get higher-resolution sand textures.");
assert.ok(indexHtml.includes("const meshSnapshot=scene.meshes.slice();") && indexHtml.includes("const batchSize=isTouchDevice?24:40;") && indexHtml.includes("await yieldWaterReflectionBuildFrame();") && indexHtml.includes("mode:'time-sliced-no-quality-reduction'"),"Water reflection lists must be built in batches across frames without deleting reflected scene content or reducing reflection quality.");
assert.ok(buildSite.includes("renderPipeline.sharpen.edgeAmount=.34") && buildSite.includes("renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples))"),"Mobile quality uses native 2x MSAA and restrained sharpening.");
assert.ok(buildSite.includes("nordicWaterMirror.refreshRate=isTouchDevice?12:8"),"Mobile water reflections must be throttled to protect frame time.");
assert.ok(buildSite.includes("highHeadroomQualityMobile,reportedMemory"),"The atmosphere system must receive the detected flagship GPU tier.");
assert.ok(buildSite.includes('game_version = version_match.group(1).strip()') &&
  buildSite.includes('game_version != GAME_VERSION') &&
  buildSite.includes('VERSION_TOKEN, GAME_VERSION'),
  "After resolving the source build marker, the builder must verify and package the canonical release version.");
assert.match(deployWorkflow,/group: github-pages-\$\{\{ github\.ref \}\}/,"Pages deployments must be serialized per branch.");
assert.match(deployWorkflow,/uses: actions\/deploy-pages@v5/,"The release must publish through native GitHub Pages.");
assert.match(validator,/La defensa naval debe estar conectada al bucle/);
assert.doesNotMatch(validator,/STARTUP_SCENE_WARMUP_TIMEOUT_MS=2200/,"The release validator must not retain the obsolete 2.2-second camera-only warm-up policy.");
assert.ok(indexHtml.includes("audioPreloadResult=await NorseAudio.preloadAll(30000)"),"The required audio barrier must retry a still-pending first preload without skipping any sound effect.");
assert.match(validator,/await playerHumanLoadPromise;/);
assert.match(validator,/let npcStartupPromise=Promise\.resolve\(0\);/);
assert.match(validator,/scheduleOptionalNpcModels\(\);/);
assert.match(validator,/task\.npc='queued-after-entry';task\.fauna='ready-before-entry'/);
assert.doesNotMatch(validator,/await Promise\.all\(\[playerHumanLoadPromise,npcStartupPromise\]\)/,
  "The release validator must never require secondary NPC GLB imports to block player entry.");
assert.match(validator,/if\(!gameplayReady\)throw new Error\('El roster de juego inicial no tiene cuerpos, IA y colisiones disponibles:/);
assert.doesNotMatch(validator,/if\(!requiredReady\)/,
  "The release validator must follow the generated procedural-roster guard, not a removed GLB readiness variable.");
assert.match(validator,/sceneReadyTasks=\[waitForInitialViewReadiness\(\)\]/);
assert.ok(validator.includes('"sceneReadyTasks=[scene.whenReadyAsync(true)" in runtime_source'),'The release validator must reject a whole-scene readiness wait in the generated runtime.');
assert.ok(buildSite.includes("initial_view_marker") &&
  buildSite.includes("stableReadySamples") &&
  buildSite.includes("readinessSampleIntervalMs:500") &&
  buildSite.includes("startupCriticalMeshes") &&
  buildSite.includes("checkedStartupMeshes:checkedMeshes") &&
  buildSite.includes("mesh.isReady(true)") &&
  buildSite.includes("scope:'active island and initial camera frustum material vertex-feature variants'"),
  "The startup barrier must sample readiness for enabled meshes in the active island and initial camera view before exposing the campaign selector.");
assert.ok(buildSite.includes("window.__ELSN_STARTUP_SCENE_READINESS__={...lastDiagnostic,status:'ready'") &&
  buildSite.includes("criticalReadiness.checkedStartupMeshes") &&
  buildSite.includes("criticalReadiness.notReadyMeshCount") &&
  buildSite.includes("criticalReadiness.stableReadySamples") &&
  buildSite.includes("criticalMeshesReady:!!(viewResult.criticalReadiness") &&
  buildSite.includes("notReadyCriticalMeshes:Number(viewResult.criticalReadiness"),
  "The startup resource gate must carry the measured critical-mesh readiness snapshot, not hard-code an empty mesh check.");
assert.ok(buildSite.includes("screen_flow_style") &&
  buildSite.includes("prefers-reduced-motion:reduce") &&
  buildSite.includes("firstProfileChoice.focus({preventScroll:true})") &&
  buildSite.includes("campaignFocusTarget.focus({preventScroll:true})") &&
  buildSite.includes("aria-busy','true'") &&
  buildSite.includes("aria-busy','false'"),
  "The loading and menu handoffs must have short reduced-motion-aware transitions, accessible focus and truthful busy state.");
assert.ok(buildSite.includes("full_scene_compile_marker") &&
  buildSite.includes("compileStartupViewMaterialVariants") &&
  buildSite.includes("forceCompilationAsync(item.mesh,{useInstances:item.useInstances})") &&
  buildSite.includes("batchSize=1") &&
  buildSite.includes("completeBeforeMenu:true") &&
  buildSite.includes("deferredMaterialVariants:deferredVariants.size") &&
  buildSite.includes("pendingMaterialVariants:0") &&
  buildSite.includes("scope:'active island and initial camera view'") &&
  !buildSite.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__") &&
  !indexHtml.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__"),
  "Every active-island shader variant must be completed before the selector; distant-island variants are compiled when those islands stream into range.");
assert.ok(indexHtml.includes("gameStarted=true;startupTaskCurrent='inicio de la partida';") &&
  !indexHtml.includes("__ELSN_DEFERRED_WORLD_SHADER_WARMUP__"),
  "The campaign handoff must be synchronous and must not start any deferred shader queue.");
assert.ok(buildSite.includes("const mineableGraniteMaterial=M.stone;") && buildSite.includes("mineableRockGeometryTemplate.material=mineableGraniteMaterial;mineableRockCapGeometryTemplate.material=M.stoneLight;") && !buildSite.includes("M.stone.clone('MineableGraniteMaterial')"),"Mineable granite instances must reuse the preloaded scene materials from their shared source geometries.");
assert.ok(buildSite.includes("const sx=rand(1.0,1.8),sy=rand(1.0,1.6),sz=rand(1.0,1.7),radius=Math.max(sx,sz)*.48;") && buildSite.includes("r.position=v(x,gy+sy*.49,z);") && buildSite.includes("cap.position=v(x-.18,gy+sy*.72,z-.10);cap.scaling=v(sx*.62,sy*.36,sz*.62);"),"Shared rock geometry must preserve the original resource scale, silhouette proportions and vertical placement.");
assert.match(validator,/rows=isPerformanceMode\?13/);
assert.doesNotMatch(validator,/resourceResults=await Promise\.allSettled\(\[playerHumanLoadPromise,startNpcHumanModels\(\)\]\)/);
assert.ok(buildSite.includes('scripts/nordic/atmosphere-system.js'),"The release builder must package the unified atmosphere runtime.");
assert.ok(buildSite.includes("atmosphereSystem.update(dt)"),"The single atmosphere clock must drive gameplay updates.");
assert.ok(serviceWorker.includes("./scripts/nordic/atmosphere-system.js"),"The installed app must cache the atmosphere module offline.");
assert.ok(buildSite.includes('atmosphere_tag = \'<script src="./scripts/nordic/atmosphere-system.js"></script>\''),"Atmosphere must load synchronously.");
assert.ok(buildSite.includes("html.index(atmosphere_tag) > html.index(game_runtime_marker)"),"Atmosphere must load before the game runtime.");
assert.ok(!indexHtml.includes("window.__ELSN_NPC_AGENT_CONTEXT__") && !indexHtml.includes("getCivilianRoster:()=>ambientPeople.slice()"),"The game runtime must not create or assign inspector specialists.");
assert.ok(!indexHtml.includes('<script src="./scripts/npc-agent-core.js" defer></script>') && !indexHtml.includes('<script src="./scripts/npc-agent-runtime.js" defer></script>'),"Specialist modules must not be loaded by the player-facing game entry point.");
assert.ok(buildSite.includes('for script_name in ("npc-agent-core.js", "npc-agent-runtime.js")'),"The release builder must syntax-check and package both NPC specialist modules.");
assert.ok(serviceWorker.includes("./scripts/npc-agent-core.js") && serviceWorker.includes("./scripts/npc-agent-runtime.js"),"The offline shell must cache both NPC specialist modules.");
assert.ok(npcCore.includes("function isEligibleCivilian(npc)") && npcCore.includes('parts.role !== "civilian"'),"Only existing civilian NPCs may receive specialist metadata.");
assert.ok(npcRuntime.includes("BroadcastChannel") && npcRuntime.includes("elsn-npc-shared-memory"),"Shared NPC memory must retain the existing cross-tab IndexedDB contract.");
assert.ok(!npcRuntime.includes("eval(") && !npcRuntime.includes("new Function("),"Remote specialist responses must remain data-only.");

const sessionRecorder=fs.readFileSync('scripts/game-session-recorder.js','utf8');
assert.ok(buildSite.includes('meshSelectionDynamicFrustumEnabled:spatialSelectionStats.dynamicFilterEnabled') && sessionRecorder.includes('meshSelectionDynamicFrustumEnabled: runtime.meshSelectionDynamicFrustumEnabled === true'),"The published match report must state whether dynamic frustum filtering is genuinely enabled.");
assert.ok(buildSite.includes('meshSelectionDynamicSamplesByReason:spatialSelectionStats.dynamicSampleNamesByReason') && sessionRecorder.includes('meshSelectionDynamicSamplesByReason: runtime.meshSelectionDynamicSamplesByReason || null'),"Reports must preserve the reason and parent-chain evidence for dynamic selection.");
assert.ok(buildSite.includes('meshSelectionDynamicFrustumEnabled:spatialSelectionStats.dynamicFilterEnabled') && buildSite.includes('scene.getActiveMeshCandidates=()=>{') && buildSite.includes('spatialSelectionStats.dynamicFilterEnabled=installSpatialDynamicCandidateFilter();'),"The release must publish the supported scene candidate-provider integration and its live status.");
assert.ok(buildSite.includes('mesh.computeWorldMatrix()') && buildSite.includes('mesh.isInFrustum(frustumPlanes)') && buildSite.includes('mesh.alwaysSelectAsActiveMesh'),"Dynamic culling must update world bounds, honor forced-active meshes and retain fail-open safeguards.");
assert.ok(sessionRecorder.includes('meshSelectionDynamicFilterCulledPeak: number(runtime.meshSelectionDynamicFilterCulledPeak)') && sessionRecorder.includes('meshSelectionDynamicFilterMaxMs: number(runtime.meshSelectionDynamicFilterMaxMs)'),"Saved match reports must expose filter effectiveness and CPU cost.");
const sessionIdleTest=fs.readFileSync('scripts/test_session_recorder_idle_contract.cjs','utf8');
assert.ok(sessionRecorder.includes('elsn-game-session-recovery-v1') && sessionRecorder.includes('writeRecoverySnapshot(current)'),"Mobile sessions must have a synchronous emergency report before asynchronous pagehide persistence.");
assert.ok(buildSite.includes('scripts/game-session-recorder.js') && buildSite.includes('session_recorder_tag'),"The release builder must package and inject the local session recorder.");
assert.ok(serviceWorker.includes("./scripts/game-session-recorder.js"),"The installed game must cache the session recorder offline.");
assert.ok(npcRuntime.includes("function isInspectorCenterPath()") && npcRuntime.includes("Core.SPECIALISTS.map"),"The specialist runtime must execute only in Inspector Center with virtual specialist identities.");
assert.ok(!npcRuntime.includes("context.getCivilianRoster") && !npcRuntime.includes("npc.aiAgent"),"The game runtime must not attach specialist metadata to civilian actors.");
assert.ok(sessionRecorder.includes("elsn-game-session-reports") && sessionRecorder.includes("MAX_SAMPLES_PER_SESSION = 1440"),"Session reports must be stored locally with bounded samples.");
assert.ok(buildSite.includes("phase_timing_helpers") && buildSite.includes("phase_assignment_count != 21") && buildSite.includes("finishWorldPhaseTiming();") && buildSite.includes("worldPhaseTimings:getWorldPhaseTimingSnapshot()"), "The game must report the cost of each existing world-update phase.");
for(const phase of ["environment / island streaming","environment / grass streaming","environment / shadow caster maintenance","environment / settlement integrity","environment / atmosphere","environment / water simulation","environment / wildlife simulation"]) assert.ok(buildSite.includes(phase), "The build must keep a separate timer for "+phase+".");
assert.ok(buildSite.includes("window.__elSinNombreWaterTelemetrySnapshot=()=>({") && sessionRecorder.includes("readWaterDiagnostics(health)") && sessionRecorder.includes("window.__elSinNombreWaterTelemetrySnapshot()"), "Session telemetry must use lightweight water timings and reuse its single health snapshot.");
assert.ok(buildSite.includes("auditHabitableStructures.discoveryQueue") && buildSite.includes("evaluateHabitableStructureCached") && buildSite.includes("habitableAuditLastMs") && sessionRecorder.includes("habitableStructureAudit"), "Structural audits must retain coverage while caching unchanged ground checks and reporting their CPU cost.");
assert.ok(sessionRecorder.includes("worldPhaseHotspots") && sessionRecorder.includes("projectionAttemptsDelta") && !sessionRecorder.includes("projectionAttempts: dialogueSamples.reduce"), "Reports must rank world phase costs and must not sum cumulative dialogue counters repeatedly.");
assert.ok(sessionRecorder.includes("window.top !== window.self"),"Embedded Inspector test runs must not pollute player session history.");
assert.ok(sessionRecorder.includes("buildSessionSummary") && sessionRecorder.includes("probableBottleneck"),"Completed match reports must summarize FPS, frame-time and CPU/GPU bottleneck evidence.");
assert.ok(sessionRecorder.includes("queueIdleSample") && sessionRecorder.includes("requestIdleCallback") && sessionRecorder.includes("longtask"),"Telemetry must defer heavy reads until idle and capture browser long tasks.");
assert.ok(sessionRecorder.includes("drawCallsObservedDelta") && sessionRecorder.includes("semantics-unverified") && sessionRecorder.includes("diagnosticsReadMs") && sessionRecorder.includes("longTaskObserverSupported") && sessionRecorder.includes("recordPerformanceAnomaly") && sessionRecorder.includes("runtimeErrors") && sessionIdleTest.includes("session recorder idle-performance contract"),"Reports must capture anomaly windows and runtime/resource failures while preserving telemetry safeguards.");
assert.ok(sessionRecorder.includes("captureFinalWorldInspection") && sessionRecorder.includes("terrainObjects") && sessionRecorder.includes("__ELSN_CAPTURE_SESSION_WORLD_INSPECTION__"),"The detailed terrain-object audit and coordinates must remain available through an explicit Inspector action.");
assert.ok(sessionRecorder.includes("Math.min(6000") && sessionRecorder.includes("Math.min(250") &&
  sessionRecorder.includes("mode: \"on-demand-only\"") &&
  sessionRecorder.includes("captureFinalWorldInspection({ maxMeshes: 6000, maxActors: 80 })") &&
  sessionRecorder.includes("mode: \"automatic-post-session-idle\"") &&
  sessionRecorder.includes("pagehide"),"Inspector manual capture and automatic post-session world audit must both remain bounded; the unload path stays compact.");
assert.ok(sessionRecorder.includes("reportingImpact") && sessionRecorder.includes("framePacing") && sessionRecorder.includes("perFrameHooks: 0"),"The saved report must describe frame-budget compliance and prove that the recorder has no per-frame sampling hook.");
const inspectorReports=fs.readFileSync('inspector/npc-agents.js','utf8');
assert.ok(inspectorReports.includes("Ver informe técnico y coordenadas"),"Inspector Center must expose the saved report and terrain-coordinate evidence.");
assert.ok(inspectorReports.includes("incidentList") && inspectorReports.includes("worstSamples") && inspectorReports.includes("anomalyEvents"),"Inspector Center must expose grouped performance incidents, worst windows and diagnostic context.");



const unifiedRecorder=fs.readFileSync('scripts/game-session-recorder.js','utf8');
const unifiedInspector=fs.readFileSync('inspector/unified-workbench.js','utf8');
const unifiedInspectorHtml=fs.readFileSync('inspector/index.html','utf8');
const unifiedInspectorCss=fs.readFileSync('inspector/unified-workbench.css','utf8');
assert.ok(unifiedRecorder.includes('largestVisibleMeshes') && unifiedRecorder.includes('invalidTransformCount') && unifiedRecorder.includes('collisionEnabledMeshCount'),"Completed match reports must retain bounded mesh, transform and collider evidence for deeper inspection.");
assert.ok(unifiedRecorder.includes('compactActors') && unifiedRecorder.includes('pendingCount: number(textures.pendingCount)'),"Completed match reports must retain compact NPC, animation and texture-readiness evidence.");
assert.ok(unifiedInspector.includes('function renderWorldEvidence(world)') && unifiedInspector.includes('function renderCorrelations(report, values)'),"The unified report must explain world geometry and cross-correlate performance evidence.");
assert.ok(unifiedInspector.includes('function reportComparison(current, previous)') && unifiedInspector.includes('reports[1]||null'),"The unified report must compare the latest session with the previous saved session.");
assert.ok(unifiedInspectorHtml.includes('unified-workbench.css?v=34') && unifiedInspectorHtml.includes('unified-workbench.js?v=28'),"The Inspector Center must load the updated integrated workbench assets.");
assert.ok(unifiedInspector.includes('move(sections.get("comparativa"),"wbCaptureComparisonSlot")') && unifiedInspectorHtml.includes("<h3>Visor de comparación: antes / después</h3>") && unifiedInspectorHtml.includes('id="compareDownloadBefore"'),"The Capturas tab must host its single before/after laboratory rather than the live-game launcher.");
assert.ok(!unifiedInspector.includes("data-wb-go-partida") && !unifiedInspector.includes("wbCaptureGallerySlot"),"Capturas must not offer a game launcher or manual gameplay screenshot gallery.");
assert.ok(unifiedInspector.includes("elsn-inspector-session-report") && unifiedInspector.includes("elsn-inspector-live-reports") && unifiedInspector.includes("wbLiveSessionReport"),"The main session report must be generated and saved directly from a measured Inspector gameplay session.");
assert.ok(unifiedInspectorCss.includes('.wb-evidence-list') && unifiedInspectorCss.includes('.wb-evidence-row'),"World evidence and session comparisons must use readable compact layouts.");
assert.ok(unifiedInspectorHtml.includes('id="compareZone"') && unifiedInspectorHtml.includes('id="compareRange"') && unifiedInspectorHtml.includes('id="beforeImage"') && unifiedInspectorHtml.includes('id="afterImage"'),"The visual comparison view must let the user choose a zone and scrub before/after.");
const expectedInspectorCacheKey='app.js?v=20261223.11';
assert.ok(unifiedInspectorHtml.includes('phase1-live.js?v=12') && unifiedInspectorHtml.includes(expectedInspectorCacheKey),"Live telemetry and zone comparison scripts must use fresh cache keys.");

const npcCoreWithIntelligence=fs.readFileSync('scripts/npc-agent-core.js','utf8');
assert.ok(npcCoreWithIntelligence.includes('function analyzeSessionIntelligence(report, events, historicalReports)'),"Specialists must analyze the current session using real recorded evidence.");
assert.ok(npcCoreWithIntelligence.includes('function analyzeObserverPatrol(report, currentBuild)'),"The independent 13-island patrol must be analyzed separately.");
assert.ok(npcCoreWithIntelligence.includes("historicalSessionsAnalyzed") && unifiedInspector.includes("historicalReports"),"Specialists must use the saved session history to identify recurring issues.");
assert.ok(npcCoreWithIntelligence.includes("nextStep: bounded(nextStep") && unifiedInspector.includes("wb-patrol-next-step"),"Patrol findings must carry safe and understandable next-check guidance.");
assert.ok(unifiedInspector.includes('PATROL_REPORT_URL') && unifiedInspector.includes('observerPatrol: latestPatrolIntelligence'),"The latest independent patrol must be attached to the exported report without merging it into gameplay-session measurements.");
assert.ok(unifiedInspector.includes('La patrulla utilizó') || npcCoreWithIntelligence.includes('GPU Adreno'),"Software-rendered patrol results must never be presented as physical mobile GPU measurements.");

assert.ok(unifiedInspector.includes('function buildSpecialistIntelligence(report, rememberResults, historicalReports)') && unifiedInspector.includes('api.remember'),"Session diagnoses must be connected to persistent specialist memory.");
assert.ok(unifiedInspector.includes('renderSpecialistIntelligence(intelligence)') && unifiedInspector.includes('wbSpecialistCards'),"The unified session report must show the four specialists in a plain-language panel.");
assert.ok(npcCoreWithIntelligence.includes('automaticWorldChanges: false') && npcCoreWithIntelligence.includes('automaticCodeChanges: false'),"Local autonomy must remain read-only until a repair is explicitly approved.");
assert.ok(unifiedInspectorHtml.includes('unified-workbench.css?v=34') && unifiedInspectorHtml.includes('unified-workbench.js?v=28'),"The specialist report must load the current uncached workbench assets.");
assert.ok(unifiedInspectorCss.includes('.wb-specialist-grid') && unifiedInspectorCss.includes('.wb-specialist-location'),"Specialist findings and measured world coordinates must be readable on mobile.");

new (require('node:vm').Script)(unifiedInspector,{filename:'inspector/unified-workbench.js'});
new (require('node:vm').Script)(unifiedRecorder,{filename:'scripts/game-session-recorder.js'});

assert.ok(dialogueRuntime.includes('function dialogueEligibleNpc(npc)') && dialogueRuntime.includes('role==="warrior"') && dialogueRuntime.includes('parts.faction==="enemy"'), 'Dialogue runtime rejects hostile and warrior identities before rendering or queuing cards.');
assert.ok(buildSite.includes('const match=/^Villager_'), 'Generated bridge enumerates civilian villagers only and never VillageGuard combat actors.');
assert.ok(buildSite.includes('visualBodyLocalPosition:visualBody.position.clone()') && buildSite.includes('modelRootLocalPosition:modelRoot.position.clone()') && buildSite.includes('rootDetachRepairs') && buildSite.includes('visualParentRepairs') && buildSite.includes('importedRootRepairs'), 'Generated runtime restores combat root, visual pivot, GLB model root and imported roots as one entity.');
assert.ok(buildSite.includes('combat_damage_replacement') && buildSite.includes('enemy_ai_alive_replacement'), 'Dead logical combat entities cannot retain damage authority.');
console.log('OK: release validator, HUD, service worker, build and deployment use one synchronized version.');

assert.ok(/^\d+\.\d+\.\d+$/.test(expectedVersion) &&
  buildSite.includes('VERSION_FILE = ROOT / "VERSION"') &&
  validator.includes('EXPECTED_VERSION = VERSION_FILE.read_text(encoding="utf-8").strip()'),
  "The correction package must use the single canonical version file.");
assert.ok(buildSite.includes("updateAmbientGullFlight(now,'scene-observer');") &&
  buildSite.includes('scene.onBeforeRenderObservable.add') &&
  buildSite.includes("gull_render_fallback_marker = \"const performanceAuditActive=perfAuditScenario!=='sin seleccionar'") &&
  buildSite.includes("updateAmbientGullFlight(fallbackAt,'engine-render-loop-fallback')") &&
  buildSite.includes("updateGullWingFlapPoseSafe(fallbackAt,'engine-render-loop-fallback')") &&
  buildSite.includes('flightController:{') &&
  buildSite.includes('wingUpdateErrors:Number(gullFlightRenderState.wingUpdateErrors)||0'),
  "The flock must update after Babylon animation evaluation and recover through the transformed engine render loop if the observer is skipped.");
assert.ok(buildSite.includes('warrior_attach_replacement') && buildSite.includes('RealCastawayStickBranch') && buildSite.includes("function updateAmbientGullFlight(nowSeconds,updateSource='scene-observer'){") && buildSite.includes('window.__ELSN_GULL_FLIGHT_RENDER__') && buildSite.includes("recoverGullWorldHierarchy(b)") && buildSite.includes("if(typeof node.setEnabled==='function'&&!node.isEnabled())node.setEnabled(true);") && buildSite.includes('b.flightUpdateTicks=(Number(b.flightUpdateTicks)||0)+1;') && buildSite.includes('window.getGameVisualActorDiagnostics'), "The release must include the club, warrior and gull fixes, continuous gull visibility recovery, and read-only acceptance diagnostics.");
assert.ok(serviceWorker.includes("el-sin-nombre-shell-__ELSN_GAME_VERSION__-telemetry1") &&
  serviceWorker.includes('"./scripts/npc-village-brain-core.js?v=__ELSN_GAME_VERSION__"'),
  "The new shell cache and NPC brain URL must both derive from the canonical VERSION token.");
assert.ok(buildSite.includes('runtime_asset_relative = f"assets/runtime/el-sin-nombre-runtime-{game_version}.js"') &&
  buildSite.includes('<script defer src="./{runtime_asset_relative}" fetchpriority="high"></script>') &&
  buildSite.includes('<link rel="preload" as="script" href="./{runtime_asset_relative}" fetchpriority="high">'),
  "The main game runtime must be externalized as a preloaded deferred script, not left as a parser-blocking inline megascript.");
assert.ok(serviceWorker.includes("./assets/runtime/el-sin-nombre-runtime-__ELSN_GAME_VERSION__.js"),
  "The offline shell must cache the separately versioned main game runtime.");

assert.ok(serviceWorker.includes('"./assets/vendor/babylon.js"') && serviceWorker.includes('"./assets/vendor/babylonjs.loaders.min.js"') && serviceWorker.includes('"./assets/vendor/meshopt_decoder.js"'),
  "The shell install must pre-cache Babylon, the glTF loader and meshopt so offline reload can boot.");
assert.ok(serviceWorker.includes('url.pathname.endsWith("/assets/vendor/babylon.js")') && serviceWorker.includes('cacheFirst(request, SHELL_CACHE)'),
  "Core Babylon assets must be served from the shell cache on offline reload.");

const coverRouteStart=serviceWorker.indexOf('url.pathname.endsWith("/assets/cover/1797294211002.jpg")');
const coverRouteEnd=serviceWorker.indexOf('if (url.pathname.includes("/assets/"))',coverRouteStart);
const coverRoute=coverRouteStart>=0&&coverRouteEnd>coverRouteStart?serviceWorker.slice(coverRouteStart,coverRouteEnd):"";
assert.ok(serviceWorker.includes('"./assets/cover/1797294211002.jpg"') && coverRoute.includes("cacheFirst(request, SHELL_CACHE)"),
  "The original cover must be precached and served from SHELL_CACHE when the game is reopened offline.");
assert.ok(serviceWorker.includes('url.pathname.endsWith("/scripts/world-startup-coordinator.js")') && serviceWorker.includes('cacheFirst(request, SHELL_CACHE)'),
  "The world startup coordinator must be served from the shell cache so offline reload can pass the required resource gate.");

const coverBackdropStart=indexHtml.indexOf('#audioGate .audioGateBackdrop{');
const coverBackdropEnd=indexHtml.indexOf('}',coverBackdropStart);
const coverBackdropCss=coverBackdropStart>=0&&coverBackdropEnd>coverBackdropStart
  ?indexHtml.slice(coverBackdropStart,coverBackdropEnd+1):"";
assert.ok(coverBackdropCss.includes('url("./assets/cover/1797294211002.jpg")') &&
  coverBackdropCss.includes('center/cover no-repeat') &&
  coverBackdropCss.includes('filter:blur('),
  "The intro must fill unused screen edges with a softened copy of the original artwork.");
assert.ok(indexHtml.includes('object-fit:contain;object-position:center') &&
  indexHtml.includes('left:19.5%!important;top:90%!important') &&
  indexHtml.includes('width:61%!important;height:8%!important'),
  "The original cover must remain sharp, undistorted and keep its integrated entry button aligned.");



assert.ok(buildSite.includes('async function buildSpatialSelectionOctree()') &&
  buildSite.includes('spatialIndexBuilt=await buildSpatialSelectionOctree()') &&
  buildSite.includes('await freezeSpatialStaticWorldMatrices()') &&
  buildSite.includes('meshSelectionBabylonOctreeBuildMs:spatialSelectionStats.babylonOctreeBuildMs') &&
  buildSite.includes('meshSelectionDynamicClassificationMs:spatialSelectionStats.dynamicClassificationMs') &&
  buildSite.includes("state:'building-before-entry'") &&
  buildSite.includes("spatialIndexState.state='failed-before-entry'") &&
  startupGateBarrier.includes('await buildSpatialSelectionOctree()') &&
  !buildSite.includes('setTimeout(scheduleSpatialIndex,300)') &&
  !buildSite.includes('Promise.resolve().then(()=>buildSpatialSelectionOctree())'),
  "The full time-sliced spatial index is completed and validated behind the loading screen, with a safe fallback.");
assert.ok(indexHtml.includes("function getInitialNpcVisualBudget()") &&
  indexHtml.includes("function scheduleNearbyNpcVisualUpgrades(delayMs=0)") &&
  buildSite.includes("scheduleNearbyNpcVisualUpgrades()"),
  "Touch NPC GLBs must begin with a small required set and then upgrade nearby fallback actors incrementally.");
assert.ok(startupGate.includes("id:'initial-view'")&&
  buildSite.includes("waitForInitialViewReadiness")&&
  buildSite.includes("compileStartupViewMaterialVariants")&&
  buildSite.includes("forceCompilationAsync(item.mesh")&&
  buildSite.includes("checkedStartupMeshes:checkedMeshes")&&
  startupGateBarrier.includes("await buildSpatialSelectionOctree()"),
  "The initial handoff warms and validates the local playable view, then retains the validated spatial index before revealing the game.");


assert.ok(unifiedInspectorHtml.includes('diagnostic-triage-core.js?v=1') &&
  unifiedInspectorHtml.indexOf('diagnostic-triage-core.js?v=1') < unifiedInspectorHtml.indexOf('../scripts/npc-agent-core.js') &&
  unifiedInspectorHtml.includes('npc-agents.js?v=4') &&
  unifiedInspectorHtml.includes('unified-workbench.css?v=34') &&
  unifiedInspectorHtml.includes('unified-workbench.js?v=28'),
  "The Inspector must load the shared triage core before its agents and use current versioned assets.");
