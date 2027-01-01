'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const rs=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const coast=fs.readFileSync('scripts/coastal-reference.mjs','utf8');
const center=fs.readFileSync('.github/workflows/inspector-center-checks.yml','utf8');
const hrafn=fs.readFileSync('.github/workflows/hrafn-geometry-measurements.yml','utf8');
const validate=fs.readFileSync('.github/workflows/validate-pr.yml','utf8');
const deploy=fs.readFileSync('.github/workflows/deploy-pages.yml','utf8');
const unifiedJob=workflow.split('  unified-inspector:')[1].split('\n  publish-inspector-status:')[0];
const coastalIsolationStep=workflow.split('      - name: Run same-state coastal mesh and water-source isolation captures')[1]?.split('\\n\\n      - name: ')[0]||'';
assert.ok(coastalIsolationStep.includes("contains(github.event.head_commit.message, '[coast-diagnostic-only]')")&&
  coastalIsolationStep.includes('COASTAL_TEST_URL: http://127.0.0.1:4175/')&&
  coastalIsolationStep.includes('node scripts/coastal-reference.mjs')&&
  coastalIsolationStep.includes('40m'),
  'The candidate workflow must actually execute the isolated coastal diagnostic capture runner and upload its source-by-source images.');
assert.ok(coast.includes('manifest.diagnosticCaptures.length, 66')&&
  coast.includes('no-shore-foundation')&&coast.includes('no-island-heightfield')&&
  coast.includes('no-ocean-depth-alpha')&&coast.includes('no-ocean-vertex-alpha')&&
  coast.includes('no-ocean-reflection'),
  'The coastal diagnostic runner must preserve 66 same-state captures, including full ocean-surface isolation, water reflection, seabed, shore foundation, island heightfield and alpha sources.');
const abCaptureStart=rs.indexOf("await runNodePhase('Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS");
const abReportStart=rs.indexOf("await runPythonPhase('Informe visual ANTES/DESPUÉS");
const generalInspectionStart=rs.indexOf("await runNodePhase('Arranque del juego y modelo vikingo real");
assert.ok(abCaptureStart>=0&&abReportStart>abCaptureStart&&generalInspectionStart>abReportStart,
  'The full coastal A/B capture and its image-integrity report must run before secondary inspection phases, so hours of other diagnostics cannot block the requested evidence.');
assert.match(unifiedJob,/timeout-minutes:\s*360/,
  'The full hosted inspection needs a six-hour outer ceiling to cover the bounded baseline build and the serial phase budgets without cutting off evidence publication.');
assert.ok(rs.includes("captureScope==='island-coast-smoke-4'?25*60*1000")&&rs.includes("captureScope==='island-coast-closeup-24'?60*60*1000"),
  'Four-pair smoke and 24-pair close-up runs must have bounded, scope-specific deadlines.');
assert.doesNotMatch(workflow,/^concurrency:/m,'A concurrency queue can prevent the cleanup step from starting and cancelling stale candidate runs.');
assert.doesNotMatch(unifiedJob,/^\s+concurrency:/m,'The unified Inspector must start immediately and cancel stale runs itself; a per-job queue can leave the newest candidate pending forever.');
const focusedCaptureGuard=workflow.split('      - name: Protect focused Island 1 capture from superseded general pushes')[1]?.split('      - name: Set up Python')[0]||'';
assert.ok(focusedCaptureGuard.includes('CURRENT_RUN_IS_FOCUSED_CAPTURE')&&
  focusedCaptureGuard.includes('if [ "$CURRENT_RUN_IS_FOCUSED_CAPTURE" != "true" ]')&&
  focusedCaptureGuard.includes('preserving any active focused Island 1 capture')&&
  focusedCaptureGuard.includes('gh run list --workflow coastal-reference.yml')&&
  focusedCaptureGuard.includes('gh run cancel'),
  'General pushes must preserve the dedicated Island 1 A/B capture, while that capture can still clean up older runs.');
assert.ok(workflow.includes("timeout --signal=TERM --kill-after=20s 12m node scripts/explorer-patrol.mjs"),'The specialist patrol must have a hard runtime limit so a blocked browser evaluation cannot hold the branch inspection slot indefinitely.');
assert.match(workflow,/permissions:\n\s+actions: write\n\s+contents: write/);
assert.doesNotMatch(workflow,/group: scene-capture-s26-graphics-/,'The new-run cleanup is the only branch coordination mechanism; do not reintroduce a blocking concurrency queue.');
assert.match(workflow,/workflow_dispatch:/);
const mainTriggers=workflow.slice(workflow.indexOf('on:\n'),workflow.indexOf('\npermissions:'));
const pushStart=mainTriggers.indexOf('  push:')+'  push:'.length;
const pushEnd=mainTriggers.indexOf('  # Runs the complete cloud lab');
const scopedPush=mainTriggers.slice(pushStart,pushEnd);
const pushBranchNames = (scopedPush.match(/branches:\s*\[([^\]]+)\]/)?.[1] || '').split(',').map(value => value.trim());
const requiredPushBranches = ['main','feat/inspector-coastal-texture-ab-capture','feat/sand-v3-microdetail-review','fix/main-sand-v4-06409','feat/arena-cinematic-06409','fix/isla1-shoreline-seam-r04','feat/r05-nordic-ocean-optics','fix/r07-shoreline-radial-density'];
assert.deepEqual(pushBranchNames, requiredPushBranches, 'Push-triggered Inspector/capture audits must be limited to the approved branches: '+JSON.stringify(pushBranchNames));
assert.ok(scopedPush.includes('paths:'), 'Push-triggered Inspector/capture audits must remain path scoped.');
for(const file of ['scripts/fauna-visual-capture.mjs','scripts/explorer-patrol.mjs','scripts/validate_explorer_patrol_report.mjs','scripts/test_explorer_patrol.mjs','scripts/test_explorer_patrol_report.mjs','scripts/test_npc_agent_core.cjs','scripts/test_npc_agent_dashboard_contract.cjs','scripts/create_fauna_contact_sheet.py','scripts/player-startup-smoke.mjs','scripts/startup-readiness-core.cjs','scripts/test_fauna_visual_capture_contract.cjs','scripts/publish-inspector-status.mjs','scripts/build_site.py','scripts/validate_release.py','scripts/test_glb_loading.cjs','scripts/test_release_contract.cjs','scripts/test_texture_readiness_contract.cjs','scripts/test_sand_material_v2_contract.cjs','scripts/texture-readiness-smoke.mjs','scripts/coastal-reference.mjs','scripts/coastal-structure-grounding-smoke.mjs','scripts/nordic/atmosphere-system.js','scripts/test_coastal_reference_contract.cjs','scripts/test_coastal_structure_grounding_contract.cjs','scripts/test_startup_guard.cjs','index.html']){
  assert.ok(scopedPush.includes(file),'Missing game-rendering audit path: '+file);
}
for(const file of ['scripts/create_hrafn_ab_report.py','scripts/test_inspector_capture_skip_contract.cjs','scripts/test_inspector_workflows_contract.cjs','scripts/test_inspector_capture_gallery_contract.cjs','scripts/test_capture_reliability_contract.cjs','scripts/test_session_report_diagnostics.cjs','scripts/test_inspector_status_publication_contract.cjs','inspector/app.js','inspector/index.html','inspector/style.css','inspector/unified-workbench.css']){
  assert.ok(!scopedPush.includes(file),'Capture UI/orchestration changes must not launch the full-world audit: '+file);
}
assert.ok(scopedPush.includes('scripts/run-unified-inspector.mjs') &&
  workflow.includes("contains(github.event.head_commit.message, '[coast-diagnostic-only]') && 'coast-diagnostic'") &&
  rs.includes("INSPECTOR_CAPTURE_ONLY==='coast-diagnostic'"),
  'The Inspector runner may trigger only its separately gated coast-diagnostic mode, not the general all-island audit.');
assert.ok(scopedPush.includes('scripts/test_inspector_dashboard_contract.cjs'),
  'Dashboard cache-key validation must run as an Inspector test without triggering broad game audits.');
assert.ok(scopedPush.includes('scripts/test_hrafn_before_after_contract.cjs'),'The bounded A/B batch contract must trigger the candidate capture workflow.');
assert.ok(workflow.includes("contains(github.event.head_commit.message, '[quick-16-captures]')")&&workflow.includes("&& 'capture-batch'"),'The quick batch must require the explicit marker and use capture-batch scope.');
assert.ok(workflow.includes("HRAFN_CAPTURE_ISLANDS:")&&workflow.includes("&& '1,2'")&&workflow.includes("HRAFN_CAPTURE_PROFILES:")&&workflow.includes("&& 'surf-foam,wet-dry-transition'"),'The quick batch must select exactly two islands and both coastal views.');
assert.ok(!/^  pull_request:/m.test(mainTriggers),'Pull requests must not launch the full Inspector.');
// Generic game builds stay on the ordinary PR pipeline; only the Inspector's own code
// and capture implementation can trigger the expensive cloud lab.
assert.ok(!scopedPush.includes('scripts/test_mobile_startup_loading.cjs')&&!scopedPush.includes('scripts/test_wildlife_runtime_contract.cjs'),'Unrelated runtime and gameplay tests must not launch the full cloud lab.');
assert.ok(mainTriggers.includes("'scripts/hrafn-before-after.mjs'"),
  'Capture runner edits must launch the focused capture validation workflow; orchestration-only edits stay out of the full-world audit.');
const hrafnTriggers=hrafn.slice(hrafn.indexOf('on:\n'),hrafn.indexOf('\npermissions:'));
assert.ok(hrafnTriggers.includes('workflow_dispatch:')&&!/^  pull_request:/m.test(hrafnTriggers),'Hrafn measurements must also be manual-only.');
assert.match(validate,/pull_request:/,'Ordinary pull-request validation must remain enabled.');
assert.ok(workflow.includes('default: quick'),'Quick must be the default workflow level.');
assert.match(workflow,/CAPTURE_PLAN_INPUT/);
assert.match(workflow,/if \[ "\$GITHUB_EVENT_NAME" = "workflow_dispatch" \] && \[ "\$CAPTURE_CLOSEUP_ONLY" != "true" \] && \[ -n "\$CAPTURE_PLAN_INPUT" \]; then/);
assert.match(workflow,/cat scripts\/scene-capture-plan\.json/);
assert.match(workflow,/default: ''/);
assert.ok(workflow.includes("github.event_name == 'workflow_dispatch' && (inputs.inspection_level == 'deep' || (inputs.capture_only == true || inputs.capture_matched_original_16 == true || inputs.capture_island_coast_40 == true || inputs.capture_island_coast_closeup_24 == true))"),'Manual Deep audits and capture-only requests must resolve the exact baseline.');
assert.ok(workflow.includes("github.event_name == 'schedule' && github.event.schedule == '47 2 * * 0'"),'The scheduled Sunday Deep audit must resolve an A/B baseline.');
assert.match(mainTriggers,/schedule:/,'The Inspector must run on its unattended schedule.');
assert.match(workflow,/timezone: 'Europe\/Madrid'/,'Nightly runs must follow the Madrid time zone.');
const candidateDeepRouting=[...workflow.matchAll(/^.*INSPECTOR_LEVEL:.*$/gm)].map(match=>match[0]);
assert.ok(candidateDeepRouting.some(line=>line.includes("github.ref == 'refs/heads/feat/arena-cinematic-06409'")&&line.includes("contains(github.event.head_commit.message, '[island-closeup-24-captures]')")&&line.includes("&& 'deep'")),'The active 0.6.409 Arena V5 candidate uses Deep only for its explicit 24-pair capture marker.');
assert.ok(candidateDeepRouting.some(line=>line.includes("github.event_name == 'workflow_dispatch'")&&line.includes("&& 'deep'")),'Manual capture requests keep the minimum Deep A/B route while ordinary manual runs retain their selected level.');
assert.match(workflow,/git fetch --no-tags origin "\$BASE_REF"/);
assert.match(workflow,/git rev-parse "\$GITHUB_SHA\^"/);
assert.ok(workflow.includes('if [ "$GITHUB_REF" = "refs/heads/fix/main-sand-v4-06409" ]; then')&&
  workflow.includes('BASE_REF="main"')&&workflow.includes('BASE_SHA="$(git rev-parse FETCH_HEAD)"'),
  'The active candidate must resolve the currently installed main release to an immutable commit before capturing.');
assert.ok(workflow.includes('BASELINE_COMMIT_SHA="c6fc592095ffd453dfbf7830421a5d7087391fc5"') &&
  workflow.includes('BASE_REF="0.6.404@R06-$BASELINE_COMMIT_SHA"') &&
  workflow.includes("BASELINE_COMMIT_SHA=\"c6fc592095ffd453dfbf7830421a5d7087391fc5\""),
  'The active R06 close-up comparison must resolve the exact installed 0.6.404 commit instead of using the R04 0.6.409 candidate.');
assert.ok(workflow.includes('BASELINE_COMMIT_SHA="c6fc592095ffd453dfbf7830421a5d7087391fc5"')&&
  workflow.includes('BASE_REF="0.6.404@$BASELINE_COMMIT_SHA"'),
  'Legacy capture branches retain their pinned 0.6.404 baseline without changing the active main baseline.');
const v3DeepRouting=workflow.split('\n').find(line=>line.includes('INSPECTOR_LEVEL:')&&line.includes('feat/sand-v3-microdetail-review'));
assert.ok(v3DeepRouting&&v3DeepRouting.includes("contains(github.event.head_commit.message, '[island-closeup-24-captures]')")&&v3DeepRouting.includes("contains(github.event.head_commit.message, '[coastal-smoke-4]')")&&v3DeepRouting.includes("&& 'deep'"),
  'V3 smoke and 24-pair candidate captures must both select the Deep A/B workflow level.');
const v3BeforeUrl=workflow.split('\n').find(line=>line.includes('HRAFN_BEFORE_URL:'));
assert.ok(v3BeforeUrl&&v3BeforeUrl.includes("contains(github.event.head_commit.message, '[coastal-smoke-4]')")&&v3BeforeUrl.includes('127.0.0.1:4176/'),
  'The V3 smoke mode must start the exact ANTES server rather than silently capturing only DESPUÉS.');
assert.ok(workflow.includes("inputs.capture_island_coast_40 == true")&&workflow.includes("'[island-40-captures]'"),'The one-island request must resolve the baseline, use the Deep capture-only path and skip island patrol.');
assert.ok(workflow.split("refs/heads/feat/inspector-coastal-texture-ab-capture").length-1>=3,"The original texture candidate must retain its baseline resolution, build and server routes.");
assert.match(workflow,/inputs\.run_specialist_agents == true/,'Specialists require explicit opt-in.');
assert.match(workflow,/inputs\.publish_inspector_artifacts == true/,'Phase-6 artifact publication requires explicit opt-in.');
assert.match(workflow,/for attempt in 1; do/,'The exact pre-texture release must be built once, without silently substituting older releases.');
assert.ok(workflow.includes('download_deadline = time.monotonic() + 300'),'Baseline asset downloads must have a total deadline.');
assert.match(workflow,/timeout 45m/,'The complete baseline build must have a bounded runtime.');
assert.match(workflow,/CANDIDATE_VERSION=/);
assert.ok(workflow.includes('CANDIDATE_ASSET_CACHE_FINGERPRINT="$(python scripts/asset_cache_fingerprint.py)"'));
assert.ok(workflow.includes('BASELINE_ASSET_CACHE_FINGERPRINT="$(cd "$RUNNER_TEMP/hrafn-before-source" && python scripts/asset_cache_fingerprint.py)"'));
assert.ok(workflow.includes('if [ "$CANDIDATE_ASSET_CACHE_FINGERPRINT" = "$BASELINE_ASSET_CACHE_FINGERPRINT" ]; then'));
assert.ok(workflow.includes('ln -s "$GITHUB_WORKSPACE/.asset-cache" "$RUNNER_TEMP/hrafn-before-source/.asset-cache"'),'The baseline may share cached resources only when both asset-contract fingerprints match.');
assert.match(workflow,/BASELINE_VERSION=/);
assert.match(workflow,/Skipping baseline .*same game release/);
assert.match(workflow,/Exact pre-texture baseline could not be built within the 45-minute limit/);
assert.match(workflow,/node scripts\/test_graphics_quality_contract\.cjs/);
const specialistStep=workflow.split('      - name: Run autonomous specialist NPCs')[1].split('\n      - name:')[0];
const specialistTestStep=workflow.split('      - name: Validate autonomous specialist agent contracts')[1].split('\n      - name:')[0];
assert.match(specialistStep,/inputs\.run_specialist_agents == true \|\| github\.event_name != 'workflow_dispatch'/,'Specialist analysis must run on candidate pushes and scheduled inspections, while manual runs remain opt-in.');
assert.match(specialistTestStep,/inputs\.run_specialist_agents == true \|\| github\.event_name != 'workflow_dispatch'/,'Agent contract tests must run whenever the candidate/scheduled specialist analysis runs.');
assert.match(workflow,/Run physical specialist patrol across all 13 islands/);
const captureModeStart=workflow.indexOf('          INSPECTOR_CAPTURE_ONLY:');
const captureModeEnd=workflow.indexOf('\n          CAPTURE_PLAN_INPUT:',captureModeStart);
const captureMode=captureModeStart>=0&&captureModeEnd>captureModeStart?workflow.slice(captureModeStart,captureModeEnd):'';
assert.ok(workflow.includes("inputs.capture_only == true && 'single-view' || 'full'") &&
  captureMode.includes("contains(github.event.head_commit.message, '[coast-diagnostic-only]')") &&
  captureMode.includes("&& 'coast-diagnostic')") &&
  captureMode.includes("&& 'capture-only')") && captureMode.includes("|| ''"),
  'Manual single-view and marked quick batches must retain capture-only orchestration while the coast diagnostic has its separate capture-only mode.');
assert.ok(workflow.includes("if: always() && !contains(github.event.head_commit.message, '[surf-single-frame-ab]') && inputs.capture_only != true && inputs.capture_matched_original_16 != true && inputs.capture_island_coast_40 != true && inputs.capture_island_coast_closeup_24 != true && !contains(github.event.head_commit.message, '[quick-16-captures]') && !contains(github.event.head_commit.message, '[matched-original-16]') && !contains(github.event.head_commit.message, '[island-40-captures]') && !contains(github.event.head_commit.message, '[island-closeup-24-captures]') && !contains(github.event.head_commit.message, '[coastal-smoke-4]') && !contains(github.event.head_commit.message, '[coast-diagnostic-only]') && steps.candidate_server.outcome == 'success' && steps.unified_inspector.outcome == 'success'"),'The physical specialist patrol must run after full audits but not manual, marked quick capture or coast-diagnostic-only runs.');
assert.match(workflow,/Validate specialist patrol coverage and evidence/);
assert.match(workflow,/id: physical_patrol[\s\S]*?if: always\(\) && !contains\(github\.event\.head_commit\.message, '\[surf-single-frame-ab\]'\) && inputs\.capture_only != true && inputs\.capture_matched_original_16 != true && inputs\.capture_island_coast_40 != true && inputs\.capture_island_coast_closeup_24 != true && !contains\(github\.event\.head_commit\.message, '\[quick-16-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[matched-original-16\]'\) && !contains\(github\.event\.head_commit\.message, '\[island-40-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[island-closeup-24-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[coastal-smoke-4\]'\) && !contains\(github\.event\.head_commit\.message, '\[coast-diagnostic-only\]'\) && steps\.physical_patrol\.outcome == 'success'/,'Patrol report validation only runs after a successful patrol and is skipped in capture-only mode.');
assert.match(workflow,/id: unified_inspector[\s\S]*?node scripts\/run-unified-inspector\.mjs[\s\S]*?id: physical_patrol[\s\S]*?!contains\(github\.event\.head_commit\.message, '\[surf-single-frame-ab\]'\) && inputs\.capture_only != true && inputs\.capture_matched_original_16 != true && inputs\.capture_island_coast_40 != true && inputs\.capture_island_coast_closeup_24 != true && !contains\(github\.event\.head_commit\.message, '\[quick-16-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[matched-original-16\]'\) && !contains\(github\.event\.head_commit\.message, '\[island-40-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[island-closeup-24-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[coastal-smoke-4\]'\) && !contains\(github\.event\.head_commit\.message, '\[coast-diagnostic-only\]'\) && steps\.candidate_server\.outcome == 'success' && steps\.unified_inspector\.outcome == 'success'/,'Physical patrol must wait for the candidate server and successful full inspection, and must be omitted for capture-only runs.');
assert.ok(workflow.includes('node scripts/explorer-patrol.mjs'));
assert.ok(workflow.includes('node scripts/validate_explorer_patrol_report.mjs'));
assert.ok(workflow.includes('node scripts/test_npc_agent_core.cjs') && workflow.includes('node scripts/test_npc_agent_dashboard_contract.cjs'), 'All four specialist identities, task routing and runtime contracts must be validated.');
const statusPayloadStep=workflow.split('      - name: Package status manifest, original captures and previews for automatic publication')[1]?.split('\\n      - name:')[0]||'';
assert.ok(statusPayloadStep.includes('artifacts/explorer-patrol/'), 'The automatic publisher must receive the physical patrol report and its validation gate.');
assert.ok(statusPayloadStep.includes('artifacts/hrafn-before-after/before/'),'Partial recovery must receive the original BEFORE PNG files.');
assert.ok(statusPayloadStep.includes('artifacts/hrafn-before-after/after/'),'Partial recovery must receive the original AFTER PNG files.');
assert.ok(statusPayloadStep.includes('artifacts/hrafn-before-after/previews/'),'The slider gallery must receive the generated comparison previews.');
assert.doesNotMatch(workflow,/\n\s+env:\s*\n\s+run:/,'Workflow steps must not contain empty env mappings.');
assert.match(workflow,/Publish the physical patrol report to Inspector Center/);
const statusPublisher=workflow.split('  publish-inspector-status:')[1]||'';
assert.match(statusPublisher,/if: always\(\)/,'The protected publisher must still collect verified partial captures when a later inspection phase fails.');
assert.match(statusPublisher,/Publish final inspection manifest and verified capture gallery[\s\S]*?if: always\(\) && steps\.status_payload\.outcome == 'success'/,'The protected publisher must only publish a gallery after the status payload has been downloaded successfully.');
assert.match(statusPublisher,/needs\.unified-inspector\.result == 'success' && steps\.status_payload\.outcome == 'success'/,'Physical patrol publication and specialist agents must remain success-gated.');
assert.doesNotMatch(specialistStep,/continue-on-error: true/,'A specialist crash must fail the workflow rather than silently pass.');
assert.doesNotMatch(specialistTestStep,/continue-on-error: true/,'Agent contract tests must be a blocking gate.');
assert.match(workflow,/node scripts\/test_hrafn_before_after_contract\.cjs/);
assert.doesNotMatch(workflow,/feature\/unified-atmosphere-system|manual-game-test-no-inspector|pull_request\.number\s*[!=]=\s*121/);
assert.match(center,/branches: \[main\]/);
assert.doesNotMatch(center,/\.github\/workflows\/\*\*/, 'Unrelated workflow edits must not trigger Inspector dashboard checks.');
assert.ok(center.includes('.github/workflows/inspector-center-checks.yml') && center.includes('.github/workflows/coastal-reference.yml'),'Inspector checks must be scoped to Inspector workflow files.');
assert.match(deploy,/suite: \[core, wildlife, world, release\]/,'The normal release path must not run the Inspector contract shard on unrelated game changes.');
assert.match(deploy,/inputs\.run_gpu_diagnostics == true/,'GPU comparison must be opt-in.');
assert.doesNotMatch(center,/feature\/inspector-center-dashboard|feature\/tiered-inspector-levels/);
assert.ok(rs.includes("const INSPECTOR_LEVEL=process.env.INSPECTOR_LEVEL||'quick'"),'The runner must default to Quick.');
assert.ok(rs.includes("if(/Arranque del juego y modelo vikingo real/.test(name))return 1;"),'Quick must contain only the startup check.');
assert.ok(rs.includes("if(/Texturas, carga y preparación de cámara|Cimentación, estructuras|Referencias costeras|Inventario completo|Capturas visuales y diagnóstico de fauna|Lámina e informe visual de fauna|Informe visual unificado|Lámina de referencias/.test(name))return 2;"),'Complete must add the world, wildlife and graphics audit.');
assert.ok(rs.includes("return 3;")&&rs.includes("Informe visual ANTES"),'Deep must add the before/after and performance comparison.');
assert.ok(rs.includes("['ab-smoke','capture-only'].includes(INSPECTOR_CAPTURE_ONLY)")&&rs.includes('Captura puntual'),'Capture-only requests must bypass unrelated serial world inspections.');
assert.ok(rs.includes("const captureScope=process.env.HRAFN_CAPTURE_SCOPE||'full'")&&rs.includes("HRAFN_CAPTURE_SCOPE:captureScope"),'The unified inspector must resolve and pass bounded/full capture scope to the A/B worker.');
assert.ok(workflow.includes("(inputs.capture_only == true || inputs.capture_matched_original_16 == true || inputs.capture_island_coast_40 == true || inputs.capture_island_coast_closeup_24 == true) && 'deep'")&&workflow.includes('el-sin-nombre-baseline-dist-')&&workflow.includes('el-sin-nombre-candidate-dist-'),'Capture-only runs must restore cached exact baseline and candidate builds when available.');
const captureOnlyBinding=workflow.split('\\n').find(line=>line.includes('INSPECTOR_CAPTURE_ONLY:'))||'';
assert.ok(workflow.includes("inputs.capture_only == true && 'single-view' || 'full'") &&
  captureOnlyBinding.includes("&& 'capture-only') || ''") &&
  captureOnlyBinding.includes("[coast-diagnostic-only]") &&
  captureOnlyBinding.includes("[island-closeup-24-captures]"),
  'Manual single-view, focused close-up and coast-diagnostic runs must use the dedicated capture-only orchestration.');
assert.ok(workflow.includes("inputs.capture_only == true && 'single-view' || 'full'") && workflow.includes("inputs.capture_phase || 'dawn'"),'The visual A/B scope remains full by default, while the manual capture input defaults to a single dawn view.');
assert.ok(rs.includes("captureScope==='island-coast-smoke-4'?25*60*1000")&&rs.includes("captureScope==='island-coast-closeup-24'?60*60*1000")&&rs.includes(":90*60*1000"),
  'The four-pair smoke, 24-pair close-up and full 13-island capture must retain separate, bounded phase deadlines.');
assert.ok(rs.includes("phaseLevel(name)>LEVEL_RANK[INSPECTOR_LEVEL]"),'The selected inspection level must skip higher-cost phases.');
assert.ok(rs.includes("child.once('exit'"),'Inspector phases must settle on child exit rather than waiting for inherited stdio close.');
assert.ok(workflow.includes("fetch-depth: ${{ (github.ref == 'refs/heads/feat/inspector-coastal-texture-ab-capture' || github.ref == 'refs/heads/feat/sand-v3-microdetail-review' || github.ref == 'refs/heads/fix/main-sand-v4-06409' || (github.ref == 'refs/heads/feat/arena-cinematic-06409' || github.ref == 'refs/heads/fix/isla1-shoreline-seam-r04' || github.ref == 'refs/heads/feat/r05-nordic-ocean-optics' || github.ref == 'refs/heads/fix/r07-shoreline-radial-density')) && 1 || 0 }}") &&
  workflow.includes('git fetch --no-tags origin "$BASE_REF"'),
  'Both texture candidate branches use a shallow checkout and fetch the exact older release baseline explicitly; full main/scheduled audits retain complete history.');

console.log('Inspector workflow routing and baseline fallback contract: OK');

assert.doesNotMatch(workflow,/Run optional read-only multimodal visual review/,'The Inspector must not call an external vision API.');
assert.doesNotMatch(workflow,/LAB_AI_API_KEY|LAB_AI_MODEL|ai-visual-review/,'The inspection workflow must not require external AI credentials or run a paid vision service.');
console.log('Inspector workflow has no external visual AI dependency: OK');

assert.ok(workflow.includes("[coastal-smoke-4]") && workflow.includes("'island-coast-smoke-4'") && workflow.includes("HRAFN_CAPTURE_PROGRESS" )===false,
  'The four-frame smoke marker must use the dedicated close-up mode without starting the 13-island patrol.');
assert.ok(workflow.includes("[island-closeup-24-captures]") && workflow.includes("'island-coast-closeup-24'"),
  'The close-up 24-pair batch must be routed to its own capture-only scope.');
