'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const runner=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const inspectorApp=fs.readFileSync('inspector/app.js','utf8');

assert.match(runner,/INSPECTOR_SKIP_VISUAL_CAPTURES===['"]1['"]/);
assert.match(runner,/function phaseSkipReason\(name\)/);
assert.match(runner,/SKIP_VISUAL_CAPTURES&&phaseLevel\(name\)>1/);
assert.match(runner,/INSPECTOR_LEVEL==='deep'&&!SKIP_VISUAL_CAPTURES/);

const triggers=workflow.slice(workflow.indexOf('on:\n'),workflow.indexOf('\npermissions:'));
assert.ok(triggers.includes('workflow_dispatch:'),'The full Inspector must have a manual trigger.');
const pushStart=triggers.indexOf('  push:')+'  push:'.length;
const pushEnd=triggers.indexOf('  # Runs the complete cloud lab');
const pushBlock=triggers.slice(pushStart,pushEnd);
const branchLine=pushBlock.match(/^\s*branches:\s*\[([^\]]+)\]/m)?.[1]||'';
const pushBranches=branchLine.split(',').map(x=>x.trim());
assert.deepEqual(pushBranches,['main','feat/inspector-coastal-texture-ab-capture','feat/sand-v3-microdetail-review','fix/main-sand-v4-06409','feat/arena-cinematic-06409','fix/isla1-shoreline-seam-r04','feat/r05-nordic-ocean-optics','fix/r07-shoreline-radial-density'],'Unexpected automatic audit branches: '+JSON.stringify(pushBranches));
assert.match(pushBlock,/^\s*paths:/m,'Automatic audits must remain path scoped.');

// Only actual game/asset/rendering changes should start the expensive full-world audit.
// Capture UI, capture orchestration and their contract-only edits use the dedicated quick path.
for(const file of [
  'index.html',
  'scripts/build_site.py',
  'scripts/validate_release.py',
  'scripts/player-startup-smoke.mjs',
  'scripts/startup-readiness-core.cjs',
  'scripts/fauna-visual-capture.mjs',
  'scripts/explorer-patrol.mjs',
  'scripts/texture-readiness-smoke.mjs',
  'scripts/coastal-reference.mjs',
  'scripts/coastal-structure-grounding-smoke.mjs',
  'scripts/nordic/atmosphere-system.js',
  'scripts/test_glb_loading.cjs',
  'scripts/test_release_contract.cjs',
  'scripts/test_texture_readiness_contract.cjs',
  'scripts/test_sand_material_v2_contract.cjs',
  'scripts/test_coastal_reference_contract.cjs',
  'scripts/test_coastal_structure_grounding_contract.cjs',
  'scripts/test_startup_guard.cjs',
  'scripts/test_fauna_visual_capture_contract.cjs',
  'scripts/test_explorer_patrol.mjs',
  'scripts/test_explorer_patrol_report.mjs',
  'scripts/validate_explorer_patrol_report.mjs',
  'scripts/publish-explorer-patrol.mjs'
]){
  assert.ok(pushBlock.includes(file),'A game-rendering audit path is missing: '+file);
}
for(const file of [
  'scripts/create_hrafn_ab_report.py',
  'scripts/test_capture_reliability_contract.cjs',
  'scripts/test_inspector_capture_skip_contract.cjs',
  'scripts/test_inspector_workflows_contract.cjs',
  'scripts/test_inspector_capture_gallery_contract.cjs',
  'scripts/test_capture_reliability_contract.cjs',
  'scripts/test_session_report_diagnostics.cjs',
  'scripts/test_inspector_status_publication_contract.cjs',
  'inspector/app.js',
  'inspector/index.html',
  'inspector/style.css',
  'inspector/unified-workbench.css'
]){
  assert.ok(!pushBlock.includes(file),'Capture-only implementation must not launch the full-world audit: '+file);
}
assert.ok(pushBlock.includes('scripts/test_inspector_dashboard_contract.cjs'),
  'The Inspector dashboard metrics and cache-key regression must run with focused capture validation.');
assert.ok(pushBlock.includes('scripts/hrafn-before-after.mjs')&&workflow.includes("contains(github.event.head_commit.message, '[coastal-smoke-4]')")&&workflow.includes("'island-coast-smoke-4'"),'The capture runner must use the dedicated four-pair smoke marker, not the full-world audit.');
assert.ok(!pushBlock.includes('.github/workflows/coastal-reference.yml'),'Workflow definition edits must not trigger their own full-world audit; capture-runner edits use the focused smoke path.');
assert.ok(pushBlock.includes('scripts/test_hrafn_before_after_contract.cjs'),'The dedicated fast batch entry point must remain in the focused capture workflow trigger.');
assert.ok(pushBlock.includes('scripts/test_hrafn_capture_integrity.py'),'The recovered capture-integrity test must run for the explicit fast batch without treating the report generator as a game-world trigger.');
assert.ok(workflow.includes("contains(github.event.head_commit.message, '[quick-16-captures]')")&&workflow.includes("&& 'capture-batch'"),'The A/B trigger must require the explicit quick-batch marker and route to capture-only mode.');
assert.ok(workflow.includes("HRAFN_CAPTURE_ISLANDS:")&&workflow.includes("&& '1,2'" )&&workflow.includes("HRAFN_CAPTURE_PROFILES:")&&workflow.includes("&& 'surf-foam,wet-dry-transition'"),'The quick batch must be limited to two islands and both coastal views.');
assert.ok(!/^  pull_request:/m.test(triggers),'Pull requests must not launch the full Inspector.');
assert.doesNotMatch(pushBlock,/scripts\/test_mobile_startup_loading\.cjs|scripts\/test_wildlife_runtime_contract\.cjs/);

assert.match(workflow,/Run physical specialist patrol across all 13 islands/);
assert.match(workflow,/Validate specialist patrol coverage and evidence/);
assert.ok(workflow.includes('node scripts/explorer-patrol.mjs'));
assert.ok(workflow.includes('artifacts/explorer-patrol/'));
assert.ok(workflow.includes('inputs.publish_inspector_artifacts == true'));
const deepRoutingLine=workflow.split('\n').find(line=>line.includes('INSPECTOR_LEVEL:')&&line.includes('feat/sand-v3-microdetail-review'))||'';
assert.ok(deepRoutingLine.includes("github.ref == 'refs/heads/feat/inspector-coastal-texture-ab-capture'")&&
  deepRoutingLine.includes("github.ref == 'refs/heads/feat/sand-v3-microdetail-review'")&&
  deepRoutingLine.includes("contains(github.event.head_commit.message, '[island-closeup-24-captures]')")&&
  deepRoutingLine.includes("contains(github.event.head_commit.message, '[coastal-smoke-4]')")&&
  deepRoutingLine.includes("&& 'deep'"),
  'The original texture branch and explicitly marked V3 smoke/24-pair pushes must use the deep A/B capture path.');
assert.ok(workflow.includes("inputs.capture_matched_original_16 == true)) && 'matched-original-16'"));
assert.ok(workflow.includes("inputs.capture_island_coast_40 == true)) && 'island-coast-40'") && workflow.includes("!contains(github.event.head_commit.message, '[island-40-captures]')"));
assert.ok(workflow.includes("&& 'capture-only') || ''") &&
  workflow.includes("&& 'coast-diagnostic') || (("),
  'The workflow must preserve the existing capture-only route and the new coast-only diagnostic route.');
assert.ok(
  workflow.includes("inputs.capture_island_coast_closeup_24 != true") &&
  workflow.includes("if: always() && !contains(github.event.head_commit.message, '[surf-single-frame-ab]') && inputs.capture_only != true && inputs.capture_matched_original_16 != true && inputs.capture_island_coast_40 != true && inputs.capture_island_coast_closeup_24 != true && !contains(github.event.head_commit.message, '[quick-16-captures]')") &&
  workflow.includes("!contains(github.event.head_commit.message, '[island-closeup-24-captures]') && !contains(github.event.head_commit.message, '[coastal-smoke-4]')") &&
  workflow.includes("steps.candidate_server.outcome == 'success' && steps.unified_inspector.outcome == 'success'"),
  'The 13-island patrol must be skipped by single-view, R10 single-frame and Island 1 24-pair captures but preserved for full audits.'
);
assert.match(
  workflow,
  /id: physical_patrol[\s\S]*?if: always\(\) && !contains\(github\.event\.head_commit\.message, '\[surf-single-frame-ab\]'\) && inputs\.capture_only != true && inputs\.capture_matched_original_16 != true && inputs\.capture_island_coast_40 != true && inputs\.capture_island_coast_closeup_24 != true && !contains\(github\.event\.head_commit\.message, '\[quick-16-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[matched-original-16\]'\) && !contains\(github\.event\.head_commit\.message, '\[island-40-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[island-closeup-24-captures\]'\) && !contains\(github\.event\.head_commit\.message, '\[coastal-smoke-4\]'\) && !contains\(github\.event\.head_commit\.message, '\[coast-diagnostic-only\]'\) && steps\.physical_patrol\.outcome == 'success'/,
  'Patrol validation must remain success-gated and skipped for manual single-view and R10 single-frame captures.'
);
assert.ok(workflow.includes("contains(github.event.head_commit.message, '[coast-diagnostic-only]') && 'coast-diagnostic'") &&
  runner.includes("INSPECTOR_CAPTURE_ONLY==='coast-diagnostic'") &&
  runner.includes("Referencias costeras, agua, visibilidad y capturas de entorno|Lámina de referencias costeras"),
  'The black-shoreline diagnostic mode must run only the coastal isolation captures and their contact sheet.');
assert.ok(pushBlock.includes('scripts/run-unified-inspector.mjs'),
  'The focused coast-diagnostic mode must be triggerable by changing its dedicated phase router.');
const patrolPublishStart=workflow.indexOf("name: Publish the physical patrol report to Inspector Center");
const patrolPublishEnd=workflow.indexOf("name: Run autonomous specialist NPCs",patrolPublishStart);
const patrolPublishBlock=workflow.slice(patrolPublishStart,patrolPublishEnd);
assert.ok(patrolPublishStart>=0&&patrolPublishEnd>patrolPublishStart&&
  patrolPublishBlock.includes("!contains(github.event.head_commit.message, '[coast-diagnostic-only]')"),
  'The coast-only diagnostic must not publish a missing 13-island patrol report.');
assert.match(workflow,/Run the single unified inspector/);
assert.match(runner,/function phaseDiagnostic\(script\)/);

assert.ok(workflow.includes("[coastal-smoke-4]") && workflow.includes("'island-coast-smoke-4'"), 'The four-frame close-up smoke must be routed through the capture-only workflow.');

assert.ok(inspectorApp.includes("const CAPTURE_BRANCH='fix/main-sand-v4-06409';"),
  'Inspector-launched captures must target the active V3 candidate branch, not the superseded capture branch.');

console.log('Full-world audits remain separate from the single-view capture path.');

assert.ok(workflow.includes("[island-closeup-24-captures]") && workflow.includes("&& !contains(github.event.head_commit.message, '[island-closeup-24-captures]') && !contains(github.event.head_commit.message, '[coastal-smoke-4]')"),
  'The close-up mode must skip the general patrol just like the existing capture-only modes.');
