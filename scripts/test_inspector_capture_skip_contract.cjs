'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const runner=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
assert.match(runner,/INSPECTOR_SKIP_VISUAL_CAPTURES===['"]1['"]/);
assert.match(runner,/function phaseSkipReason\(name\)/);
assert.match(runner,/SKIP_VISUAL_CAPTURES&&phaseLevel\(name\)>1/);
assert.match(runner,/INSPECTOR_LEVEL==='deep'&&!SKIP_VISUAL_CAPTURES/);
assert.ok(workflow.includes("fetch-depth: ${{ (github.event_name == 'schedule' && github.event.schedule == '47 2 * * 0' || github.event_name == 'workflow_dispatch' && (inputs.inspection_level == 'deep' || inputs.capture_island_coast_closeup_24)) && '0' || '1' }}"),'Full Git history is required only for Sunday Deep or explicit before/after runs; Complete PR audits should use a shallow checkout.');
const triggers=workflow.slice(workflow.indexOf('on:\n'),workflow.indexOf('\npermissions:'));
assert.ok(triggers.includes('workflow_dispatch:'),'The full Inspector must have a manual trigger.');
const pushStart=triggers.indexOf('  push:')+'  push:'.length;
const pushEnd=triggers.indexOf('  # Runs the complete cloud lab');
const pushBlock=triggers.slice(pushStart,pushEnd);
assert.ok(pushBlock.includes('branches: [main]')&&pushBlock.includes('paths:'),'Automatic Inspector runs must be restricted to the fauna-capture implementation paths.');
for(const file of ['scripts/fauna-visual-capture.mjs','scripts/create_fauna_contact_sheet.py','scripts/run-unified-inspector.mjs','scripts/test_fauna_visual_capture_contract.cjs','.github/workflows/coastal-reference.yml']){
  assert.ok(pushBlock.includes(file),'Scoped fauna capture trigger is missing path: '+file);
}
const prStart=triggers.indexOf('  pull_request:');
assert.ok(prStart>=0,'Coastal repair pull requests must launch a full coast inspection.');
const prEnd=triggers.indexOf('  # Runs the complete cloud lab',prStart);
const prBlock=triggers.slice(prStart,prEnd);
assert.ok(prBlock.includes('branches: [main]')&&prBlock.includes('paths:'),'The coastal PR audit must be restricted to main-bound pull requests with relevant file changes.');
for(const file of ['index.html','scripts/coastal-reference.mjs','scripts/create_coastal_contact_sheet.py','scripts/test_coastal_geometry.cjs','scripts/test_coastal_reference_contract.cjs','scripts/test_inspector_workflows_contract.cjs','scripts/test_inspector_capture_skip_contract.cjs','.github/workflows/coastal-reference.yml']){
  assert.ok(prBlock.includes(file),'Missing scoped coastal PR path: '+file);
}
assert.ok(!['scripts/build_site.py','scripts/test_mobile_startup_loading.cjs','scripts/test_wildlife_runtime_contract.cjs'].some(file=>prBlock.includes(file)),'Unrelated runtime edits must not launch the full coastal audit.');
assert.doesNotMatch(workflow,/manual-game-test-no-inspector|Record temporary inspector bypass|pull_request\.number\s*[!=]=\s*121/);
for(const step of ['Install Playwright and Chromium','Start candidate game server (and baseline only for Deep)','Run the single unified inspector']){
  const p=workflow.indexOf('- name: '+step);
  assert.ok(p>=0,'Missing full inspector step: '+step);
  assert.doesNotMatch(workflow.slice(p,p+220),/if:.*pull_request\.number/);
}
console.log('FULL VISUAL INSPECTOR — manual/scheduled, coastal-path PR and scoped fauna-path push only; optional local skip mode retained.');
