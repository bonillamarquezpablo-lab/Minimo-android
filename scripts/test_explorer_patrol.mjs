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

assert.match(patrol, /\?test=1/);
assert.match(patrol,/PATROL_TEST_WORLD/,'The patrol must select the exact requested world profile.');
assert.match(patrol,/TEST_URL\.search/,'The report must preserve the world-profile query used by the patrol.');
assert.match(patrol,/world: \{ layout: null/,'The patrol report must reserve a field for the exact world-layout snapshot.');
assert.ok(patrol.includes('report.world.layout = await page.evaluate(() => window.__ELSN_WORLD_LAYOUT_SNAPSHOT__?.() || null)') &&
  patrol.includes("report.world.layout.profile!==PATROL_TEST_WORLD") &&
  patrol.includes("report.world.layout.islandCount!==13"),
  'The patrol must verify the live expanded profile and all 13 islands before starting route acceptance.');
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
  buildSite.includes('function repairBlockedIslandGarrisonStarts()') &&
  buildSite.includes('for(const village of villages){') &&
  buildSite.includes('function npcTestRouteStartCanMove(start,plan)') &&
  buildSite.includes('const radialFractions=[.18,.27,.36,.45];') &&
  buildSite.includes('const angleCount=24,angleSamplesPerRing=6,maxPlanCandidates=24;') &&
  buildSite.includes('const sector=(sample*Math.floor(angleCount/angleSamplesPerRing)+ringIndex*2)%angleCount;') &&
  buildSite.includes('sampledRings:radialFractions') &&
  buildSite.includes('tryLandMove(start.x,start.z,.42)') &&
  buildSite.includes('const probe=Math.min(.0525,distance)') &&
  buildSite.includes('npcTestRouteStartCanMove(start,planNpcTestLandLoop(start,islandIndex,.42))') &&
  buildSite.includes('if(!npcTestRouteStartCanMove(candidate,plan))continue;') &&
  buildSite.includes('const garrisonRouteStartRecovery=testModeEnabled?repairBlockedIslandGarrisonStarts():') &&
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
assert.match(patrol, /cancelNpcRoute/);
assert.ok(patrol.includes("actualIslandIndex: started?.actualIslandIndex") && patrol.includes("startOnLand: started?.startOnLand"),
  "Unavailable NPC routes must preserve start coordinates and island/land diagnostics.");
const physicalRouteLoop = patrol.slice(patrol.indexOf("if (global.movementSupported)"), patrol.indexOf("report.agents = classifyAgents"));
assert.match(physicalRouteLoop, /for \(let offset = 0; offset < islands\.length; offset \+= 3\)/);
assert.match(physicalRouteLoop, /Promise\.all\(batch\.map/);
assert.match(physicalRouteLoop, /Three defenders at a time/);
assert.match(patrol, /function physicalNpcRoutePassed\(route\)/);
assert.match(patrol, /Number\(route\.finalDisplacementMeters\) <= 0\.35/);
assert.match(patrol, /Number\(route\.traveledMeters\) >= 2\.0/);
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
assert.match(patrol, /report\.performance\.beforePatrol = performanceSnapshot\(global\)/);
assert.match(patrol, /report\.performance\.afterPatrol = performanceSnapshot\(await collectGlobalSensors\(page\)\)/);
assert.match(patrol, /window\.__ELSN_SPATIAL_SELECTION__/);
assert.match(patrol, /sensorSnapshot\?\.spatialSelection/);
assert.match(patrol, /selection\.dynamicFilterPasses/);
assert.match(patrol, /selection\.actorBoundsConservativeMeshes/);
assert.match(patrol, /meshSelectionActorBoundsConservativeMeshes/);
assert.match(patrol, /meshSelectionDynamicFilterUngroupedChecks/);
assert.match(patrol, /gpuTimerQueryStatus/);
assert.match(patrol, /SwiftShader data is CI-only/);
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
assert.match(workflow, /PATROL_TEST_URL: http:\/\/127\.0\.0\.1:4175\//);
assert.match(workflow, /node scripts\/explorer-patrol\.mjs/);
assert.match(workflow, /node scripts\/publish-explorer-patrol\.mjs/);
assert.match(workflow, /actions\/upload-artifact@v4/);

assert.match(publisher, /inspector\/data\/explorer-patrol\/latest\.json/);
assert.match(publisher, /inspector\/data\/explorer-patrol\/runs\//);
assert.match(publisher, /inspector-status/);

assert.match(inspectorHtml, /id="patrulla-exploradores"/);
assert.match(inspectorHtml, /id="patrolAgents"/);
assert.match(inspectorHtml, /explorer-patrol\.js/);
assert.match(dashboard, /REPORT_URL/);
assert.match(dashboard, /data-copy/);
assert.match(dashboard, /Copiar fallo/);
assert.match(dashboard, /navigator\.clipboard\.writeText/);

console.log('Level 1 explorer patrol contracts passed.');
