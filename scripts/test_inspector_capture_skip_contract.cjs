'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const runner=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
assert.match(runner,/INSPECTOR_SKIP_VISUAL_CAPTURES===['"]1['"]/);
assert.match(runner,/function phaseSkipReason\(name\)/);
assert.match(runner,/SKIP_VISUAL_CAPTURES&&phaseLevel\(name\)>1/);
assert.match(runner,/INSPECTOR_LEVEL==='deep'&&!SKIP_VISUAL_CAPTURES/);
const triggers=workflow.slice(workflow.indexOf('on:\n'),workflow.indexOf('\npermissions:'));
assert.ok(triggers.includes('workflow_dispatch:'),'The full Inspector must have a manual trigger.');
const pushStart=triggers.indexOf('  push:')+'  push:'.length;
const pushEnd=triggers.indexOf('  # Runs the complete cloud lab');
const pushBlock=triggers.slice(pushStart,pushEnd);
// The full cloud lab is intentionally limited to main plus the named coastal A/B
// candidate branch, and remains filtered to explicit Inspector/capture paths.
assert.ok(pushBlock.includes('branches: [main, feat/inspector-coastal-texture-ab-capture]')&&pushBlock.includes('paths:'),'Automatic Inspector runs must be restricted to main and the explicit coastal A/B candidate branch plus Inspector implementation paths.');
for(const file of [
  'scripts/fauna-visual-capture.mjs',
  'scripts/create_fauna_contact_sheet.py',
  'scripts/run-unified-inspector.mjs',
  'scripts/build_site.py',
  'scripts/validate_release.py',
  'scripts/player-startup-smoke.mjs',
  'scripts/startup-readiness-core.cjs',
  'scripts/hrafn-before-after.mjs',
  'scripts/create_hrafn_ab_report.py',
  'scripts/scene-capture-inspection.mjs',
  'scripts/scene-capture-plan.json',
  'scripts/test_hrafn_before_after_contract.cjs',
  'scripts/test_fauna_visual_capture_contract.cjs',
  'scripts/test_capture_reliability_contract.cjs',
  'scripts/test_inspector_capture_skip_contract.cjs',
  'scripts/test_inspector_workflows_contract.cjs',
  '.github/workflows/explorer-patrol.yml',
  'scripts/test_explorer_patrol_report.mjs',
  'scripts/test_explorer_patrol.mjs',
  'scripts/validate_explorer_patrol_report.mjs',
  'scripts/publish-explorer-patrol.mjs',
  'scripts/explorer-patrol.mjs',
  '.github/workflows/coastal-reference.yml'
]){
  assert.ok(pushBlock.includes(file),'Scoped Inspector/capture trigger is missing path: '+file);
}
assert.ok(pushBlock.includes('scripts/build_site.py'),'Changes to the generated-game builder must launch the candidate Inspector so startup and render regressions are exercised.');
assert.doesNotMatch(pushBlock,/scripts\/test_mobile_startup_loading\.cjs|scripts\/test_wildlife_runtime_contract\.cjs/,'Unrelated runtime and gameplay tests must not launch the full cloud lab.');
assert.ok(!/^  pull_request:/m.test(triggers),'Pull requests must not launch the full Inspector.');
assert.doesNotMatch(workflow,/manual-game-test-no-inspector|Record temporary inspector bypass|pull_request\.number\s*[!=]=\s*121/);
for(const step of ['Install Playwright and Chromium','Start candidate game server (and baseline only for Deep)','Run the single unified inspector']){
  const p=workflow.indexOf('- name: '+step);
  assert.ok(p>=0,'Missing full inspector step: '+step);
  assert.doesNotMatch(workflow.slice(p,p+220),/if:.*pull_request\.number/);
}
assert.match(workflow,/inputs\.run_specialist_agents == true/,'Manual specialist runs must remain explicitly selectable.');
assert.match(workflow,/Run physical specialist patrol across all 13 islands/,'The 0.6.408 candidate must run the physical specialist patrol after the unified Inspector.');
assert.match(workflow,/Validate specialist patrol coverage and evidence/,'The patrol report must be validated before publication.');
assert.ok(workflow.includes('node scripts/explorer-patrol.mjs'),'The physical patrol runner must be executed in the candidate workflow.');
assert.ok(workflow.includes('artifacts/explorer-patrol/'),'The patrol report must be included in the published evidence package.');
assert.match(workflow,/github\.event_name != 'workflow_dispatch'/,'Specialist analysis must run automatically on candidate pushes and scheduled inspections.');
assert.match(workflow,/inputs\.publish_inspector_artifacts == true/,'Phase-6 artifact publication must be explicitly opt-in.');
assert.ok(workflow.includes("github.event_name == 'push' && github.ref == 'refs/heads/feat/inspector-coastal-texture-ab-capture' && 'deep'"),'The texture candidate push must run the Deep before/after inspection.');
assert.ok(workflow.includes("HRAFN_CAPTURE_SCOPE: ${{ github.event_name == 'push' && github.ref == 'refs/heads/feat/inspector-coastal-texture-ab-capture' && 'single-coast-zone' || 'full' }}"),'Candidate pushes must capture the real wet/dry sand zone; scheduled and manual inspections must retain the full 13-island, two-profile scope.');
assert.ok(workflow.includes("INSPECTOR_CAPTURE_ONLY: ''"),'Candidate pushes must run the full unified inspection phases, not only A/B smoke.');
assert.match(runner,/function phaseDiagnostic\(script\)/,'Failed child phases must expose their own diagnostic manifest.');
console.log('Candidate Deep wet/dry sand A/B capture and specialist patrol are enabled on every texture-candidate push; full-scope remains available.');
