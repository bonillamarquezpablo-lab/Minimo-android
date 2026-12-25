'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function main() {
  const html = fs.readFileSync('index.html', 'utf8');
  const runner = fs.readFileSync('scripts/custom-scene-capture.mjs', 'utf8');
  const plannerSource = fs.readFileSync('scripts/scene-capture-inspection.mjs', 'utf8');
  const workflow = fs.readFileSync('.github/workflows/coastal-reference.yml', 'utf8');
  const capturePlan = JSON.parse(fs.readFileSync('scripts/scene-capture-plan.json', 'utf8'));
  const textureSmoke = fs.readFileSync('scripts/texture-readiness-smoke.mjs', 'utf8');
  const coastalReference = fs.readFileSync('scripts/coastal-reference.mjs', 'utf8');
  const hrafnCapture = fs.readFileSync('scripts/hrafn-before-after.mjs', 'utf8');
  const unifiedRunner = fs.readFileSync('scripts/run-unified-inspector.mjs', 'utf8');
  const planner = await import('./scene-capture-inspection.mjs');

  assert.doesNotMatch(workflow,/^  pull_request:/m,'The full Inspector must not run on pull requests.');
  assert.match(workflow,/^  workflow_dispatch:/m);
  assert.match(workflow,/^  unified-inspector:/m);
  assert.doesNotMatch(workflow,/^  (texture-smoke|character-startup|custom-capture):/m,
    'All checks must be invoked from one workflow job.');
  const pushBranches = workflow.match(/^  push:\n    branches: \[([^\]]+)\]/m);
  assert.match(workflow,/^    paths:\n/m,'The automatic push trigger must be path-scoped, not run for every main commit.');
  for (const file of ['scripts/fauna-visual-capture.mjs','scripts/create_fauna_contact_sheet.py','scripts/run-unified-inspector.mjs','scripts/test_fauna_visual_capture_contract.cjs','scripts/test_capture_reliability_contract.cjs']) assert.ok(workflow.includes(file),'Missing fauna Inspector path filter: '+file);
  assert.ok(pushBranches, 'The inspector workflow must keep an explicit push trigger.');
  const pushBranchNames = pushBranches[1].split(',').map(branch => branch.trim());
  assert.ok(pushBranchNames.includes('main'), 'Production changes must continue to be validated on main.');
  const unifiedJob=workflow.split('  unified-inspector:')[1]?.split('\n  publish-inspector-status:')[0]||'';
  const publisherJob=workflow.split('  publish-inspector-status:')[1]||'';
  assert.ok(publisherJob.includes("github.ref_name == 'feat/arena-cinematic-06409'"), 'The cinematic candidate branch must be trusted to publish verified captures to the Inspector gallery.');
  assert.doesNotMatch(workflow,/^concurrency:/m,
    'The full inspection must not wait behind a workflow-wide concurrency queue before it can clean up stale runs.');
  assert.doesNotMatch(unifiedJob,/^\s+concurrency:/m,
    'The unified Inspector must start immediately and cancel stale runs itself.');
  assert.ok(!publisherJob.includes('    concurrency:'),'The history publisher must not queue behind a branch lock; bounded retries recover concurrent writes.');
  const publisherSource=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
  assert.match(publisherSource,/const maxAttempts=8/,'Concurrent status-branch updates must be recovered by bounded retries.');
  assert.match(publisherSource,/INSPECTOR_STATUS_WRITE_RETRY/,'The publisher must retry GitHub HTTP 409 branch-tip conflicts.');
  const focusedCaptureGuard=workflow.split('      - name: Protect focused Island 1 capture from superseded general pushes')[1]?.split('      - name: Set up Python')[0]||'';
  assert.ok(focusedCaptureGuard.includes('CURRENT_RUN_IS_FOCUSED_CAPTURE')&&
    focusedCaptureGuard.includes('if [ "$CURRENT_RUN_IS_FOCUSED_CAPTURE" != "true" ]')&&
    focusedCaptureGuard.includes('preserving any active focused Island 1 capture')&&
    focusedCaptureGuard.includes('gh run list --workflow coastal-reference.yml')&&
    focusedCaptureGuard.includes('gh run cancel'),
    'General pushes must preserve the focused Island 1 capture, while a focused run can still clean up older runs.');
  assert.ok(!workflow.includes('group: scene-capture-s26-graphics-${{ github.event.pull_request.number || github.ref_name || github.ref }}-${{ github.sha }}'),'Inspector concurrency groups must not be unique per commit.');
  assert.match(workflow,/GITHUB_EVENT_NAME/);
  assert.match(workflow,/workflow_dispatch/);
  assert.doesNotMatch(workflow,/if: false # Phase 1/);

  assert.match(runner,/page\.addInitScript/);
  assert.match(runner,/Math\.imul\(1664525,state\)\+1013904223/);
  assert.match(runner,/prepareCaptureFrame\(\{timeoutMs:120000\}\)/);
  assert.match(html,/waitForRenderFrame:async/,'Repeated visual captures must wait for a single render-loop frame without rescanning all scene materials and textures.');
  assert.match(runner,/createHash\('sha256'\)/);
  assert.match(runner,/pixelComparison='not-applicable-animated-scene'/);
  assert.match(runner,/const framePng=await page\.evaluate/);
  assert.doesNotMatch(runner,/assert\.equal\(secondHash,firstHash/,'Animated water and vegetation must not be rejected by exact pixel hashes.');
  assert.match(runner,/function writeManifest\(\)/);
  assert.match(runner,/manifest\.lastUpdatedAt/);
  assert.match(runner,/capture-index\.json/);
  assert.match(runner,/cameraReadback/);
  assert.match(html,/cameraMode:testModeEnabled&&captureCameraOverride\?'free':cameraMode/,'The test-only camera override must be reported as free because it bypasses follow/orbit updates.');
  assert.match(workflow,/cameraMode:testModeEnabled&&captureCameraOverride\?'free':cameraMode/,'The isolated baseline must report the same effective free-camera mode.');
  assert.match(runner,/if\(!cameraVerified\)/,'A capture must fail unless the live camera reaches its requested position and target.');
  assert.match(runner,/cameraVerified:prepared\.cameraVerified/,'The camera verification must be saved in the capture manifest.');
  const staticFrameCapture=html.match(/renderStaticCaptureFrame:async\(\)=>\{[\s\S]*?\n   \},\n   render:/);
  assert.ok(staticFrameCapture,'The game must expose its single-frame capture barrier.');
  assert.equal((staticFrameCapture[0].match(/const cameraBeforeFrame=/g)||[]).length,1,'The static frame must use exactly one pre-render camera snapshot.');
  assert.match(staticFrameCapture[0],/cameraReadbackMatchesRequest/,'The static frame must validate the exact requested camera before and after rendering.');
  assert.match(staticFrameCapture[0],/const cameraAfterFrame=readCaptureCameraState\(\)/,'The post-render readback must observe the camera before any correction.');
  assert.match(staticFrameCapture[0],/La cámara se movió más de un centímetro durante scene\.render/,'A camera drift during the actual render must reject the frame.');
  assert.match(staticFrameCapture[0],/restoreCaptureCameraState\(\)/,'A rejected frame must restore the requested camera before retry.');
  assert.doesNotMatch(staticFrameCapture[0],/const cameraAfterFrame=restoreCaptureCameraState\(\)/,'The final readback must never be overwritten by a corrective restore.');
  assert.match(runner,/createZoneInspectionShots/);
  assert.match(runner,/__ELSN_TEST__\.inspectScene\(\{inventoryLimit:5000,offshoreLimit:500\}\)/);
  assert.match(runner,/supervisorVisibility=await page\.evaluate/,'The unified scene capture must verify supervisor UI invisibility.');
  assert.match(runner,/visibleDiagnosticElements/,'Visible debug/inspector overlays must be rejected.');
  assert.match(runner,/initialAudit\.errors&&Object\.keys\(initialAudit\.errors\)\.length/,'Any failed scene-inspection section must fail the global capture gate.');
  assert.match(runner,/completeInventory\.returnedCount\)!==Number\(completeInventory\.candidateCount\)/,'The full scene inventory must be untruncated.');
  assert.match(runner,/completeOffshore\.returnedCount\)!==Number\(completeOffshore\.candidateCount\)/,'The offshore structural inventory must be untruncated.');

  assert.match(runner,/assert\.deepEqual\(supervisorVisibility\.visibleDiagnosticElements,\[\]/,'No debug or inspector panel may appear during automated inspection.');
  assert.match(runner,/debugFlagsEnabled/,'The supervisor test must prove debug-only UI flags remain disabled.');

  assert.match(runner,/const rawStructuralCandidates=initialAudit\.structuralCandidates;/,'A missing structural inventory must not be silently converted into an empty list.');
  assert.match(runner,/Array\.isArray\(rawStructuralCandidates\)/,'The read-only scene capture must validate the structural inventory type.');
  assert.match(runner,/completeInventory\.omittedCount\|\|0\)!==0/,'A truncated scene inventory must fail instead of appearing complete.');
  assert.match(runner,/completeOffshore\.omittedCount\|\|0\)!==0/,'A truncated offshore structural inventory must fail instead of appearing complete.');
  assert.match(unifiedRunner,/timedOut=false/,'Timed-out child processes must be tracked separately from ordinary failures.');
  assert.match(unifiedRunner,/detached:process\.platform!==\'win32\'/,'Inspection child processes must have an isolated process group on Unix runners.');
  assert.match(unifiedRunner,/process\.kill\(-child\.pid,signal\)/,'Timeouts must signal the complete child process group, including Chromium.');
  assert.match(unifiedRunner,/signalChildProcessTree\(child,\'SIGKILL\'\)/,'The unified runner must force-stop a child tree that ignores SIGTERM.');
  assert.match(unifiedRunner,/child\.once\('exit'/,'Python report phases must settle on direct child exit instead of waiting for inherited stdio close.');

  assert.match(unifiedRunner,/scripts\/player-startup-smoke\.mjs/);
  assert.match(unifiedRunner,/scripts\/texture-readiness-smoke\.mjs/);
  assert.match(unifiedRunner,/scripts\/coastal-structure-grounding-smoke\.mjs/);
  assert.match(unifiedRunner,/scripts\/coastal-reference\.mjs/);
  assert.match(unifiedRunner,/scripts\/custom-scene-capture\.mjs/);
  assert.match(unifiedRunner,/Lista de estructuras detectadas/);
  assert.match(textureSmoke,/if\(original\.zone\)/);
  assert.match(textureSmoke,/visualCaptureDeferred===true/);
  assert.match(unifiedRunner,/CAPTURE_SKIP_TEXTURE_SCREENSHOT:'1'/);
  assert.match(textureSmoke,/zone\.observationPoint/);
  assert.doesNotMatch(textureSmoke,/\['coastalGeometry','auditIslandGeometry'/,
    'Texture readiness must not repeat the expensive geometry audit owned by coastal-reference.');
  assert.match(coastalReference,/auditIslandGeometry\(\)/,
    'The dedicated coastal-reference phase must retain the full 13-island geometry audit.');
  assert.match(html,/if\(!coastalReferenceMode&&window\.__elSinNombreBackgroundModelTasks\)/,
    'The coast-only fauna state must not be overwritten by the normal gameplay queue.');
  assert.match(hrafnCapture,/expanded\.zones\.map\(zone=>zone\.islandIndex\)/,
    'The A/B capture must read islandIndex from normalized zone records.');
  assert.doesNotMatch(runner,/api\.(?:auditIslandGeometry|habitableStructureAudit|auditOffshoreStructures|coastalSceneInventory|settlementGrounding)\(/,
    'The runner must call the one unified inspector, not hidden individual audit functions.');
  assert.match(html,/auditOffshoreStructuralRoots\(offshoreLimit\)/);
  assert.match(html,/getCoastalSceneInventory\(inventoryLimit\)/);
  assert.match(unifiedRunner,/create_scene_capture_contact_sheet\.py/,'The single inspector must generate the structure contact sheet.');
  assert.match(fs.readFileSync('scripts/create_scene_capture_contact_sheet.py','utf8'),/inspection-report\.md/);
  assert.match(fs.readFileSync('scripts/create_scene_capture_contact_sheet.py','utf8'),/sceneInspection/);
  assert.match(workflow,/name: 'Inspector único: todas las pruebas, diagnósticos y capturas'/);
  assert.match(workflow,/node scripts\/run-unified-inspector\.mjs/);
  assert.match(workflow,/timeout-minutes: 360/);
  assert.match(workflow,/id: asset_cache_fingerprint/,'The nightly Inspector must calculate the same stable asset-cache fingerprint as release builds.');
  assert.match(workflow,/actions\/cache@v4[\s\S]*?path: \.asset-cache\/[\s\S]*?restore-keys:/,'The nightly Inspector must restore verified game assets before trying external downloads.');
  assert.match(workflow,/el-sin-nombre-assets-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-\$\{\{ steps\.asset_cache_fingerprint\.outputs\.fingerprint \}\}-\$\{\{ github\.run_id \}\}/,'The nightly Inspector must use the same fingerprinted cache namespace as release builds.');
  assert.match(workflow,/Build the complete game and packaged assets[\s\S]*?Save downloaded assets even when another resource fails[\s\S]*?if: always\(\)/,'The nightly Inspector must save successfully downloaded assets even if a different external asset fails.');
  assert.match(workflow,/cat scripts\/scene-capture-plan\.json/,
    'The workflow must use the shared capture plan instead of duplicating the default plan in YAML.');
  assert.equal(capturePlan.length,13,'The shared capture plan must contain one zone for every island.');
  assert.deepEqual(capturePlan.map(item=>item.zone.islandIndex).sort((a,b)=>a-b),Array.from({length:13},(_,index)=>index),
    'The shared capture plan must cover island indices 0 through 12 exactly once.');
  const hrafnPlan=capturePlan.find(item=>item.zone.islandIndex===3)?.zone;
  assert.ok(hrafnPlan?.observationPoint,'Hrafn must retain its fixed offshore observation point.');
  assert.equal(hrafnPlan.observationPoint.x,28);
  assert.equal(hrafnPlan.observationPoint.z,236.3);
  assert.match(plannerSource,/capturePrefix/);
  assert.doesNotMatch(runner,/repairAndAuditHabitableStructures/,
    'The camera inspection run must not repair or move objects before capturing the original scene.');

  assert.match(plannerSource,/MAX_CAPTURE_SHOTS = 120/);
  assert.match(plannerSource,/Math\.min\(12, Number\(zone\.maxTargets\) \|\| 12\)/);
  assert.match(plannerSource,/structure-low-oblique/);
  assert.match(plannerSource,/structure-high-oblique/);
  assert.match(plannerSource,/structure-top-down/);
  assert.match(plannerSource,/water-surface-angle/);
  assert.match(plannerSource,/coastline-angle/);

  const planned = planner.expandCapturePlan([{
    id:'hrafn-structures',
    zone:{
      islandIndex:0,center:{x:0,y:0,z:0},radiusMeters:25,
      focus:'structures',maxTargets:2,cameraDistanceMeters:9,
      observationPoint:{x:20,y:6,z:50},observationHeightOffsets:[0,2]
    }
  }]);
  assert.equal(planned.shots.length,0,'Zone requests should be expanded after the live world inventory is collected.');
  assert.equal(planned.zones.length,1);
  const candidates = [
    {name:'Hut_A',kind:'WeatheredNorseHut',island:'Hrafn',islandIndex:0,
      position:{x:101,y:1,z:204},bounds:{bottomY:1,topY:5,width:4,depth:4},meshCount:12,vertexCount:900},
    {name:'Camp_B',kind:'IslandOutpost',island:'Hrafn',islandIndex:0,
      position:{x:110,y:1,z:200},bounds:{bottomY:1,topY:4,width:3,depth:3},meshCount:8,vertexCount:500},
    {name:'Far_Hut',kind:'WeatheredNorseHut',island:'Hrafn',islandIndex:0,
      position:{x:150,y:1,z:200},bounds:{bottomY:1,topY:5,width:4,depth:4}}
  ];
  const stableCode=planner.makeStableObjectCode(candidates[0]);
  assert.match(stableCode,/^OBJ-[A-F0-9]{12}$/);
  assert.equal(planner.makeStableObjectCode(candidates[0]),stableCode,'Stable object codes must be repeatable.');
  const resolved = planner.createZoneInspectionShots(planned.zones[0],[{x:100,z:200}],candidates);
  assert.equal(resolved.report.candidateCount,2,'Only structural roots inside the requested zone should be selected.');
  assert.equal(resolved.report.selectedTargetCount,2);
  assert.equal(resolved.report.omittedTargetCount,0);
  assert.equal(resolved.shots.length,18,'Two structures should receive four area views, two offshore overviews, two water views, and bounded local angles.');
  assert.equal(resolved.shots.filter(shot=>shot.inspectionPurpose==='zone-overview').length,4);
  assert.equal(resolved.shots.filter(shot=>shot.inspectionPurpose==='structure-low-oblique').length,4);
  assert.equal(resolved.shots.filter(shot=>shot.inspectionPurpose==='structure-high-oblique').length,4);
  assert.equal(resolved.shots.filter(shot=>shot.inspectionPurpose==='structure-top-down').length,2);
  const waterOverview=resolved.shots.filter(shot=>shot.inspectionPurpose==='zone-water-overview');
  assert.equal(waterOverview.length,2,'The full bay must also be captured from the fixed offshore viewpoint.');
  const waterShots=resolved.shots.filter(shot=>shot.inspectionPurpose==='structure-water-observation');
  assert.equal(waterShots.length,2,'Every structure should receive one clear observation from the fixed offshore viewpoint.');
  assert.ok(waterShots.every(shot=>shot.camera.x===120&&shot.camera.y===6));
  assert.ok(waterShots.every(shot=>shot.camera.z===250&&shot.subject?.code));
  assert.equal(resolved.report.observationPoint.x,120);
  assert.equal(resolved.report.observationPoint.z,250);
  assert.ok(resolved.shots.every(shot=>shot.camera&&shot.worldTarget&&(['zone-overview','zone-water-overview'].includes(shot.inspectionPurpose)||shot.subject?.code)));
  assert.ok(new Set(resolved.shots.map(shot=>shot.id)).size===resolved.shots.length,'Generated camera IDs must be unique.');
  assert.equal(resolved.report.selectedTargets[0].name,'Hut_A');

  const widePlan=planner.expandCapturePlan([{
    id:'all-structures',
    zone:{islandIndex:0,center:{x:0,y:0,z:0},radiusMeters:30,focus:'structures',maxTargets:12,includeTopDown:false,
      observationPoint:{x:0,y:6,z:80},observationHeightOffsets:[0,2.5]}
  }]);
  const wideCandidates=Array.from({length:13},(_,index)=>({
    name:'Structure_'+index,kind:'NorseHut',island:'Hrafn',islandIndex:0,
    position:{x:100+index,y:1,z:200},bounds:{bottomY:1,topY:5,width:4,depth:4},meshCount:10,vertexCount:600
  }));
  const wide=planner.createZoneInspectionShots(widePlan.zones[0],[{x:100,z:200}],wideCandidates);
  assert.equal(wide.report.selectedTargetCount,12,'The unified inspector should include up to twelve nearby structures.');
  assert.equal(wide.report.omittedTargetCount,1,'Any structure outside the one-run camera budget must be reported explicitly.');
  assert.equal(wide.shots.length,30,'Twelve structures should receive one close view and one water view each, plus four overviews and two water heights.');
  assert.ok(wide.shots.length<=planner.MAX_CAPTURE_SHOTS);
  assert.equal(wide.shots.filter(shot=>shot.inspectionPurpose==='zone-overview').length,4);
  assert.equal(wide.shots.filter(shot=>shot.inspectionPurpose==='structure-low-oblique').length,12);
  assert.equal(wide.shots.filter(shot=>shot.inspectionPurpose==='structure-high-oblique').length,0);
  assert.equal(wide.shots.filter(shot=>shot.inspectionPurpose==='structure-top-down').length,0);
  assert.equal(wide.shots.filter(shot=>shot.inspectionPurpose==='structure-water-observation').length,12);
  assert.equal(wide.shots.filter(shot=>shot.inspectionPurpose==='zone-water-overview').length,2);

  const waterPlan = planner.expandCapturePlan([{
    id:'shore-water',
    zone:{center:{x:28,y:0,z:143},radiusMeters:18,focus:'water',times:[0,37],tides:['natural','high']}
  }]);
  const water = planner.createZoneInspectionShots(waterPlan.zones[0],[],[]);
  assert.equal(water.report.stateVariantCount,4);
  assert.ok(water.shots.some(shot=>shot.inspectionPurpose==='water-surface-angle'));
  assert.ok(water.shots.some(shot=>shot.inspectionPurpose==='zone-top-down'));
  assert.ok(water.shots.length<=planner.MAX_CAPTURE_SHOTS);

  const orbit = planner.expandCapturePlan([{
    id:'legacy-orbit',
    camera:{x:0,y:8,z:20,targetX:0,targetY:2,targetZ:0},
    orbit:{count:8,radius:20,elevation:8,targetX:0,targetY:2,targetZ:0}
  }]);
  assert.equal(orbit.shots.length,8,'Existing hand-authored orbit plans must keep working.');

  assert.match(html,/inspectScene:async\(\{inventoryLimit=5000,offshoreLimit=500\}=\{\}\)=>/);
  assert.match(html,/run\('textureReadiness',\(\)=>window\.__ELSN_TEST__\.getTextureReadinessForCamera\(\)\)/);
  assert.match(html,/run\('rockGrounding'/);
  assert.match(html,/run\('outerLandmarkGrounding'/);
  assert.match(html,/run\('sheetOpacityDepth'/);
  assert.match(html,/uniqueId:Number\.isInteger\(node\.uniqueId\)/);
  assert.match(html,/single-unified-scene-inspection/);
  for (const requiredInspectorSection of [
    'auditIslandGeometry()',
    'auditHabitableStructures(false)',
    'auditOffshoreStructuralRoots(offshoreLimit)',
    'getCoastalSceneInventory(inventoryLimit)',
    'settlementGrounding()',
    'settlementCampGrounding()',
    'garrisonGrounding()',
    'getWaterCoastDiagnostics()',
    'window.__elSinNombreWaterDebugSnapshot',
    'diagnostics()'
  ]) {
    assert.ok(html.includes(requiredInspectorSection),'The unified inspector is missing: '+requiredInspectorSection);
  }
  assert.match(html,/unsafeVisibleBeforeRepair/);
  assert.match(html,/visibleInvalidAfterRepair/);
  assert.match(html,/tide==='high'\?\.28:\(tide==='low'\?-.28/);
  assert.match(html,/prepareCaptureFrame:async/);
  assert.match(html,/frameCountNow=renderedFrames/,'Capture convergence must read the live game render-loop frame counter.');
  assert.match(html,/sceneReady=readyFrameStreak>=1/,'Capture must wait for a real post-camera game frame, not freeze the render loop.');
  assert.match(html,/barrierMethod:'render-loop-frame-counter-one-post-camera-frame'/,'The readiness report must identify the actual render-frame barrier.');

  console.log('CAPTURE RELIABILITY + ZONE INSPECTION CONTRACT OK');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
