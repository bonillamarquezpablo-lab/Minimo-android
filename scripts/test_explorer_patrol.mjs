import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const villageBrain = require('./npc-village-brain-core.js');

const patrol = fs.readFileSync('scripts/explorer-patrol.mjs', 'utf8');
const workflow = fs.readFileSync('.github/workflows/explorer-patrol.yml', 'utf8');
const publisher = fs.readFileSync('scripts/publish-explorer-patrol.mjs', 'utf8');
const dashboard = fs.readFileSync('inspector/explorer-patrol.js', 'utf8');
const inspectorHtml = fs.readFileSync('inspector/index.html', 'utf8');
const unifiedWorkbench = fs.readFileSync('inspector/unified-workbench.js', 'utf8');
const gameHtml = fs.readFileSync('index.html', 'utf8');
const buildSite = fs.readFileSync('scripts/build_site.py', 'utf8');
const startupGuard = fs.readFileSync('scripts/test_startup_guard.cjs', 'utf8');
const faunaCapture = fs.readFileSync('scripts/fauna-visual-capture.mjs', 'utf8');
assert.ok(gameHtml.includes("const enabled=typeof group.isEnabled==='function'?group.isEnabled():group.isVisible!==false") &&
  gameHtml.includes("footingPlacementValid:footingPlacement?footingPlacement.valid===true:null") &&
  gameHtml.includes("lastAction:group.__habitableStructureAudit?.lastAction||null"),
  'The hut audit must expose actual visibility and automatic-repair state so diagnostic-only disabled huts cannot be called player-visible defects.');
assert.ok(patrol.includes("const houseVisibilityNotConfirmed = group.id === 'houses' && row.enabled !== true;") &&
  patrol.includes("hidden-in-isolated-test-awaiting-runtime-repair-check") &&
  patrol.includes("if (houseVisibilityNotConfirmed)"),
  'Ulf must preserve support-gap measurements but withhold critical gameplay classification until a hut is confirmed visible in the real game.');

assert.ok(patrol.includes("footingPlacementValid: typeof row.footingPlacementValid === 'boolean' ? row.footingPlacementValid : null") &&
  patrol.includes('footingPlacementRequested: row.footingPlacementRequested') &&
  patrol.includes('footingPlacementActual: row.footingPlacementActual') &&
  patrol.includes("title: 'Cabaña sin emplazamiento seguro en prueba aislada'") &&
  patrol.includes('disabled-no-safe-footing-found-awaiting-runtime-repair-check') &&
  patrol.includes('La medición no demuestra que sea visible al jugador'),
  'Ulf must preserve failed safe-placement data and report it as an isolated-test warning, never as a confirmed visible gameplay defect.');

assert.match(patrol, /\?test=1/);
assert.match(patrol, /window\.__ELSN_TEST__/);
assert.match(patrol, /api\.setCamera\(camera\)/);
assert.doesNotMatch(patrol, /api\.render\(\)/, 'Camera-only observations must not force full-scene renders that distort frame telemetry.');
assert.match(patrol, /observedIslands/);
assert.match(patrol, /physicalRouteTested: false/);
assert.match(patrol, /async function runPhysicalNpcRoute/);
assert.match(patrol, /api\.walkRoute\(islandIndex\)/);
assert.match(patrol, /npcRouteStatus/);
assert.ok(buildSite.includes('village_guard_rescue_marker') &&
  buildSite.includes('for(const village of villages)for(const guard of village.guards||[])') &&
  buildSite.includes('!guard.recruited&&!guard.surrendered)rescueParts(guard.parts,.62)'),
  'Village and island-garrison defenders must receive bounded collision recovery like other live ground NPCs.');
assert.ok(buildSite.includes('garrison_route_relocation_marker') &&
  buildSite.includes('function repairBlockedIslandGarrisonStarts(targetIslandIndex=null)') &&
  buildSite.includes('for(const village of villages){') &&
  buildSite.includes('function npcTestRouteStartCanMove(start,plan)') &&
  buildSite.includes('tryLandMove(start.x,start.z,.42)') &&
  buildSite.includes('const probe=Math.min(.0525,distance)') &&
  buildSite.includes('npcTestRouteStartCanMove(start,planNpcTestLandLoop(start,islandIndex,.42))') &&
  buildSite.includes('if(!npcTestRouteStartCanMove(candidate,plan))continue;') &&
  buildSite.includes('const garrisonRouteStartRecovery=testModeEnabled?repairBlockedIslandGarrisonStarts():') &&
  buildSite.includes('repairBlockedIslandGarrisonStarts(index)') &&
  buildSite.includes('route_prepare_marker =') &&
  buildSite.includes('const routeStartRecovery=repairBlockedIslandGarrisonStarts(index)') &&
  buildSite.includes('startRecovery:routeStartRecovery') &&
  buildSite.includes('maxPlanCandidates=Number.isInteger(targetIslandIndex)?192:24') &&
  buildSite.includes('if(!npcTestRouteStartCanMove(start,plan)){') &&
  buildSite.includes('result.alreadyNavigable++') &&
  buildSite.includes('planNpcTestLandLoop(candidate,islandIndex,.42)') &&
  buildSite.includes('root.position.x=selected.x') &&
  buildSite.includes('guard.home.x=selected.x') &&
  buildSite.includes('window.__ELSN_GARRISON_ROUTE_RECOVERY__=garrisonRouteStartRecovery'),
  'All 13 settlements must be checked with the exact out-and-back planner; only a same-island spawn with a proven bidirectional path may be used for recovery.');
assert.ok(patrol.includes('boot.garrisonRouteRecovery.checked !== 13') &&
  patrol.includes("phase: 'guard-route-start-recovery'") &&
  patrol.includes('alreadyNavigable: boot.garrisonRouteRecovery?.alreadyNavigable ?? null'),
  'The patrol acceptance must fail closed unless guard-start recovery has checked all 13 settlements without unresolved candidates.');
assert.ok(patrol.includes('garrisonRouteRecovery: window.__ELSN_GARRISON_ROUTE_RECOVERY__ || null') &&
  patrol.includes('report.world.garrisonRouteRecovery = boot.garrisonRouteRecovery'),
  'The patrol report must retain the exact diagnostics from any repaired garrison start.');
assert.match(patrol, /timeout: 50000/);
assert.match(patrol, /startRecovery: started\?\.startRecovery \?\? null/);
assert.ok(faunaCapture.includes('waitForRenderFrames') &&
  faunaCapture.includes('timer-fallback') &&
  !/new Promise\(resolve=>requestAnimationFrame\(\(\)=>requestAnimationFrame\(resolve\)\)\)/.test(faunaCapture),
  'Every diagnostic render-frame wait must have a finite timer fallback; RAF throttling cannot stall fauna acceptance indefinitely.');
assert.ok(gameHtml.includes('animal.capturePinned===true') &&
  gameHtml.includes('geometryBoundsLocal') &&
  buildSite.includes('nine-frame-Fly-animation-envelope') &&
  buildSite.includes('window.__ELSN_GULL_GEOMETRY_BOUNDS__') &&
  gameHtml.includes('getBounds(actorId)') &&
  buildSite.includes('targetGullMaxExtentMeters=.55') &&
  buildSite.includes('sampleCount=9'),
  'Wildlife capture must freeze actor translation without stopping skeletal clips and all five gulls must use a stable, sampled animation envelope at biological scale.');
assert.match(patrol, /cancelNpcRoute/);
assert.ok(patrol.includes("actualIslandIndex: started?.actualIslandIndex") && patrol.includes("startOnLand: started?.startOnLand"),
  "Unavailable NPC routes must preserve start coordinates and island/land diagnostics.");
const physicalRouteLoop = patrol.slice(patrol.indexOf("if (global.movementSupported)"), patrol.indexOf("report.agents = classifyAgents"));
assert.match(physicalRouteLoop, /for \(let offset = 0; offset < islands\.length; offset \+= 3\)/);
assert.match(physicalRouteLoop, /Promise\.all\(batch\.map/);
assert.match(physicalRouteLoop, /Three defenders at a time/);
assert.match(patrol, /function physicalNpcRoutePassed\(route\)/);
assert.match(patrol, /Number\(route\.finalDisplacementMeters\) <= 0\.35/);
assert.match(patrol, /const minimumTravelMeters = finite\(route\?\.minimumTravelMeters\)/);
assert.match(patrol, /Number\(route\.traveledMeters\) \+ 0\.02 >= minimumTravelMeters/);
assert.match(patrol, /Number\(route\.maxDisplacementMeters\) >= 0\.9/);
assert.match(patrol, /Number\(route\.completedWaypoints\) >= 4/);
assert.match(patrol, /route\?\.accepted === true/);
assert.match(physicalRouteLoop, /await delay\(80\)/);
assert.ok(gameHtml.includes('blockedTicks:route.blockedTicks,enemyAiTicks:update.enemyAiTicks'));
assert.ok(gameHtml.includes("function finishNpcTestRoute(guard,route,status,reason=null)") &&
  gameHtml.includes("route.finalPosition={x:Number(finishPosition.x),z:Number(finishPosition.z)};") &&
  gameHtml.includes("route.finalDisplacementMeters=Number(Math.hypot(finishPosition.x-route.start.x,finishPosition.z-route.start.z).toFixed(3));") &&
  gameHtml.includes("finalDisplacementMeters:route.finalDisplacementMeters??Number(Math.hypot(finalPosition.x-route.start.x,finalPosition.z-route.start.z).toFixed(3))") &&
  gameHtml.includes("currentDisplacementMeters:Number(Math.hypot(p.x-route.start.x,p.z-route.start.z).toFixed(3))"),
  "Patrol acceptance must snapshot the endpoint before restoring normal NPC AI and report live post-finish drift separately.");
assert.ok(gameHtml.includes("function planNpcTestLandLoop(start,islandIndex,radius=.42)") &&
  gameHtml.includes("const cell=.42,maxRadius=2.94,maxNodes=260,minDistance=1.05;") &&
  gameHtml.includes("tryLandSegment(current.x,current.z,x,z,radius)") &&
  gameHtml.includes("tryLandSegment(x,z,current.x,current.z,radius)") &&
  gameHtml.includes("for(const guard of guards)") &&
  gameHtml.includes("minimumTravelMeters:Number(Math.max(1.5,plan.pathLengthMeters*2-plan.waypoints.length*.12).toFixed(3))") &&
  gameHtml.includes("const minimumTravelMeters=Number(route.minimumTravelMeters)||Math.max(1.5,route.plannedPathLengthMeters*2-route.waypoints.length*.12)") &&
  gameHtml.includes("minimumTravelMeters:route.minimumTravelMeters??Number(Math.max(1.5,route.plannedPathLengthMeters*2-route.waypoints.length*.12).toFixed(3))") &&
  gameHtml.includes("plannedPathLengthMeters:plan.pathLengthMeters") &&
  gameHtml.includes("route.timeDebt=Math.min(3") &&
  gameHtml.includes("while(route.status==='running'&&route.timeDebt>=.005&&substeps<60)") &&
  gameHtml.includes("route.simulationSubsteps+=substeps") &&
  gameHtml.includes("if(distance<.12){") && gameHtml.includes("Math.hypot(root.position.x-route.start.x,root.position.z-route.start.z)<=.12"),
  "Physical NPC routes must use bounded bidirectional terrain/collision pathfinding, try every live defender, and reconcile slow CI frames in bounded physics substeps.");
assert.ok(gameHtml.includes("const directClear=tryLandSegment(current.x,current.z,x,z,radius)&&") &&
  gameHtml.includes("resolveLandStep(current.x,current.z,direction[0]*cell,direction[1]*cell,radius)") &&
  gameHtml.includes("collisionAwareSliding:true"),
  "Patrol pathfinding must use the same collision-aware sliding resolver as live NPC movement when a straight edge is blocked.");
assert.match(patrol, /physicalRoutes\.every\(physicalNpcRoutePassed\)/);
assert.ok(patrol.includes("report.world.observedIslands !== 13") &&
  patrol.includes("report.world.physicalRouteComplete !== true") &&
  patrol.includes("report.world.physicalRoutes.length !== 13"),
  "A patrol without 13 verified observations and 13 completed physical routes must fail closed.");
assert.ok(patrol.includes("page.locator('#intro.open').waitFor("));
assert.match(patrol, /await newGame\.waitFor\(\{ state: 'visible'/);
assert.match(patrol, /sceneViewSnapshot/);
assert.match(patrol, /expectedIslands: 13/);
assert.match(patrol, /wetSteps/);
assert.match(patrol, /activeSplashParticles/);
assert.match(patrol, /wetParticlesAlive/);
 assert.doesNotMatch(patrol, /Math\.abs\(maxShoreStep\) > 0\.05/, 'Terrain-to-water separation at the foam radius is not proof of a mesh discontinuity.');
 assert.match(patrol, /const eiraNotes = wetSteps === 0/);
 assert.match(patrol, /const inventoryCount = findMetric\(global\.inventory/);
 assert.doesNotMatch(patrol, /activityCount: activities/);
assert.match(patrol, /grassInstances/);
assert.match(patrol, /drawCalls/);
assert.match(patrol, /worldUpdateMs/);
assert.match(patrol, /renderCpuMs/);
assert.match(patrol, /maxShoreStepMeters/);
assert.match(patrol, /if \(gap > 0\.02\)/, 'Only typed support measurements may trigger the 2 cm grounding threshold.');
assert.match(patrol, /const structureSources = \[/, 'Grounding measurements must be selected by their owning audit family.');
assert.match(patrol, /maximumFootingGapMeters/);
assert.match(patrol, /maximumSupportPointGapMeters/);
assert.match(patrol, /supportPoints\.map\(\(point, index\)/);
assert.doesNotMatch(patrol, /findMetric\(row, \['maximumBaseGapMeters'/, 'An arbitrary nested gapMeters value must never be promoted to a structural failure.');
assert.match(patrol, /SwiftShader p95 as labelled CI evidence/);
assert.doesNotMatch(patrol, /p95 !== null && p95 > \(1000 \/ 60\)/, 'SwiftShader timing must not be reported as physical mobile GPU performance.');

assert.match(patrol, /movementSupported/);
assert.ok(patrol.includes("title: 'Cimentación sin validar en prueba aislada'") &&
  patrol.includes('La patrulla lee la auditoría sin aplicar reparaciones') &&
  patrol.includes('evidence: issueEvidence') &&
  patrol.includes('footingMeshFootprintCorners'),
  'Ulf must distinguish test-only retained structures from confirmed player-visible defects and preserve the exact foundation evidence.');
assert.match(patrol, /const movementSupported = \['walkRoute','moveNpcAlongPath','moveAgentTo','navigateNpc'\]/);
assert.match(patrol, /global\.movementSupported === true/);
assert.doesNotMatch(patrol, /typeof window\.__ELSN_TEST__\?\.\[name\]/);
assert.match(patrol, /camera-observation/);
assert.match(inspectorHtml, /13 puntos de cámara/);
assert.match(dashboard, /agent\.notes/);
assert.match(inspectorHtml, /mueve un defensor real en cada isla/);
assert.match(dashboard, /puntos de cámara observados/);
assert.match(dashboard, /rutas físicas NPC/);
assert.match(dashboard, /Frame time p95 \(SwiftShader\)/);
assert.match(unifiedWorkbench, /puntos de cámara observados/);
assert.match(unifiedWorkbench, /rutas físicas NPC/);
assert.match(patrol, /grassByIsland/);
assert.match(patrol, /api\?\.streamGrassAcrossArchipelago/);
assert.match(patrol, /fillPct: finite\(entry\?\.fillPct\)/);
assert.match(patrol, /attemptBudgetExhausted: entry\?\.attemptBudgetExhausted === true/);
assert.match(patrol, /worldColliderClearance/);
assert.match(patrol, /rejectionReasons/);
assert.match(patrol, /attemptBudgetExhausted/);
assert.ok(patrol.includes("const underfilledGrass = perIslandGrass.filter(row => row.fillPct !== null && row.fillPct < 95)") &&
  patrol.includes("title: 'Densidad de hierba por debajo del objetivo'") &&
  patrol.includes("no se considera aprobada mientras falten matas"),
  "The 13-island observer patrol must fail closed when any island remains below 95% of its requested grass coverage.");
assert.ok(buildSite.includes('candidateGridFactor=hasCentralSettlement?2.40:2.50;') &&
  buildSite.includes('grass_min_spacing_replacement = ""') &&
  buildSite.includes('const spacingReferenceCellSize=(radius*2)/Math.ceil(Math.sqrt(want*1.60));') &&
  buildSite.includes('const minSpacing=hasCentralSettlement?spacingReferenceCellSize*.24:cellSize*.30;') &&
  buildSite.includes('const minSpacingSq=minSpacing*minSpacing;') &&
  buildSite.includes('attemptLimit=want*(hasCentralSettlement?16:8)') &&
  buildSite.includes('safeLandRadius=island.r*(hasCentralSettlement?.88:.70)') &&
  buildSite.includes('highHeadroomQualityMobile?22:48') &&
  buildSite.includes('highHeadroomQualityMobile?64:136') &&
  buildSite.includes('grass_force_stream_signature_replacement = "async function streamActiveIslandGrass(index,focusX,focusZ,force=false){"') &&
  buildSite.includes('grass_force_stream_probe_replacement = "if(islandIndex!==grassStreamActiveIslandIndex)await streamActiveIslandGrass(islandIndex,island.x,island.z);"'),
  "Settlement islands must retain their expanded safe sampling radius, prior physical spacing, bounded extra attempts and flagship LOD while the patrol reuses the prebuilt island grass cache.");
assert.match(patrol, /terrainOrSlope/);
assert.match(patrol, /worldColliderClearance/);
assert.match(patrol, /report\.world\.grassStreaming = grassStreaming/);
assert.match(patrol, /global\.grassStreaming\?\.supported === true/);
assert.match(patrol, /grassStreamingComplete/);
assert.ok(gameHtml.includes("streamGrassAcrossArchipelago:async()=>") &&
  gameHtml.includes("mode:'sequential-streaming-validation'") &&
  gameHtml.includes("residentIslandCount:typeof qualityGrassBatchesByIsland!=='undefined'?qualityGrassBatchesByIsland.size:0") &&
  gameHtml.includes("const previousIslandIndex=grassStreamActiveIslandIndex") &&
  gameHtml.includes("await streamActiveIslandGrass(previousIslandIndex,previousIsland.x,previousIsland.z)"),
  "The patrol must stream through all thirteen islands sequentially and restore the original visible island; full archipelago residency is not required at startup.");
assert.ok(gameHtml.includes("groundDynamics:GroundDynamics.counts()") &&
  gameHtml.includes("getMaxShoreStepMetrics()") &&
  gameHtml.includes("grassByIsland:land.map") &&
  gameHtml.includes("drawCalls:Number(engine&&engine._drawCalls&&engine._drawCalls.current)||0"),
  "Test-only diagnostics must expose read-only wet-footstep, shoreline-step, draw-call and per-island grass measurements without creating Inspector UI.");
assert.match(patrol, /La patrulla no mueve al jugador/);
assert.match(patrol, /const eiraNotes = wetSteps === 0/);
assert.match(patrol, /document\.body\.classList\.contains\('boot-failed'\)/);
assert.match(patrol, /audioNetwork/);
assert.match(patrol, /requestfailed/);
assert.match(patrol, /report\.startup/);
assert.match(gameHtml, /NorseAudio\.preloadAll\(new URLSearchParams\(window\.location\.search\)\.get\('test'\)==='1'\?30000:6500\)/);
assert.match(gameHtml, /npc-village-brain-core\.js/);
assert.match(gameHtml, /ELSN_NPC_VILLAGE_BRAIN\?\.createState/);
assert.match(gameHtml, /villageBrain\.chooseGoal/);
assert.match(gameHtml, /villageBrain\.computeLocomotion/);
assert.match(gameHtml, /function startNpcTestRoute\(islandIndex\)/);
assert.match(gameHtml, /walkRoute:\(islandIndex\)=>startNpcTestRoute\(islandIndex\)/);
assert.match(gameHtml, /npcRouteStatus:\(routeId\)=>getNpcTestRouteStatus\(routeId\)/);
assert.match(gameHtml, /__npcTestRouteActive===true/);
assert.match(gameHtml, /tryLandSegment\(oldX,oldZ,x,z,\.42\)/);
assert.equal(villageBrain.apiVersion, 2);
assert.equal(villageBrain.createState('ContractNPC', 1, 0).role, 'farmer');
assert.ok(villageBrain.chooseGoal({mode:'work',variant:0,x:0,z:0,homeX:0,homeZ:0,seed:1},()=>true));
assert.ok(villageBrain.chooseStep({x:0,z:0,targetX:2,targetZ:0,step:.1},()=>true));
assert.ok(villageBrain.computeLocomotion({dt:.05,mode:'work',distance:2,baseSpeed:.7,moving:true},{speed:0}).speed>0);
assert.match(gameHtml, /Math\.min\(30000,Number\(maxWaitMs\)\|\|6000\)/);
assert.match(startupGuard, /NorseAudio\\.preloadAll/);
assert.match(startupGuard, /6500 ms argument/);
assert.match(gameHtml, /perfAuditFrameCounter%15!==0/);
assert.doesNotMatch(gameHtml, /perfGpuFrameCounter/);
assert.doesNotMatch(patrol, /api\.openai\.com|LAB_AI_API_KEY|LAB_AI_MODEL|gemini|vision model/i);
assert.doesNotMatch(patrol, /window\.BABYLON.*new BABYLON|scene\.createPickingRay/);

assert.match(workflow, /schedule:/);
assert.match(workflow, /0 \*\/6 \* \* \*/);
assert.match(workflow, /workflow_dispatch:/);
assert.ok(!workflow.includes('feat/inspector-coastal-texture-ab-capture'), 'The 0.6.408 candidate patrol is owned by the sequential unified Inspector workflow; do not launch a duplicate runner.');
assert.ok(!workflow.includes('release/elsn-0.6.407-final'), 'The 0.6.408 candidate PR must not launch a second copy of the physical patrol.');
assert.match(workflow, /PATROL_TEST_URL: http:\/\/127\.0\.0\.1:4175\//);
assert.match(workflow, /node scripts\/explorer-patrol\.mjs/);
assert.ok(workflow.includes('node scripts/validate_explorer_patrol_report.mjs'), 'Patrol reports must pass the 13-island and four-specialist validator.');
assert.ok(workflow.includes('validation.json'), 'The report validator output must be archived with the patrol report.');
assert.match(workflow, /node scripts\/publish-explorer-patrol\.mjs/);
assert.match(workflow, /actions\/upload-artifact@v4/);

assert.match(publisher, /inspector\/data\/explorer-patrol\/latest\.json/);
assert.match(publisher, /inspector\/data\/explorer-patrol\/runs\//);
assert.ok(publisher.includes("validationPath = 'artifacts/explorer-patrol/validation.json'"), 'The publisher must require a successful validation report.');
assert.ok(publisher.includes("-validation.json"), 'The validated patrol gate must be archived per run.');
assert.match(publisher, /inspector-status/);

assert.match(inspectorHtml, /id="patrulla-exploradores"/);
assert.match(inspectorHtml, /id="patrolAgents"/);
assert.match(inspectorHtml, /explorer-patrol\.js/);
assert.match(dashboard, /REPORT_URL/);
assert.match(dashboard, /data-copy/);
assert.match(dashboard, /Copiar fallo/);
assert.match(dashboard, /navigator\.clipboard\.writeText/);

assert.ok(patrol.includes('centralSettlement: entry?.centralSettlement === true') &&
  patrol.includes('safeLandRadius: finite(entry?.safeLandRadius)') &&
  patrol.includes('candidateGridFactor: finite(entry?.candidateGridFactor)') &&
  patrol.includes('minSpacingMeters: finite(entry?.minSpacingMeters)') &&
  patrol.includes('attemptLimit: finite(entry?.attemptLimit)'),
  'The patrol must retain settlement-aware safe-land radius, unchanged physical spacing and the per-island attempt budget.');

console.log('Level 1 explorer patrol contracts passed.');
