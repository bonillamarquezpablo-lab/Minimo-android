'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
const rs=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const hrafnCapture=fs.readFileSync('scripts/hrafn-before-after.mjs','utf8');
const center=fs.readFileSync('.github/workflows/inspector-center-checks.yml','utf8');
const hrafn=fs.readFileSync('.github/workflows/hrafn-geometry-measurements.yml','utf8');
const validate=fs.readFileSync('.github/workflows/validate-pr.yml','utf8');
const deploy=fs.readFileSync('.github/workflows/deploy-pages.yml','utf8');
const statusPublisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
assert.match(workflow,/cancel-in-progress: false/);
  assert.ok(workflow.includes('-coast-final'),'The final coastal A/B capture must use its isolated concurrency group.');
assert.match(workflow,/group: scene-capture-s26-graphics-.*github\.event\.pull_request\.number \|\| github\.ref/);
assert.match(workflow,/workflow_dispatch:/);
assert.ok(workflow.includes("CAPTURE_AB_ONLY: \${{ ((github.event_name == 'push' && github.ref == 'refs/heads/fix/beach-depth-shadows-0410') || (github.event_name == 'pull_request' && github.event.pull_request.head.ref == 'fix/beach-depth-shadows-0410')) && '1' || '0' }}"),'Only the isolated coast candidate may skip general Inspector phases.');
assert.ok(workflow.includes("HRAFN_CAPTURE_ISLANDS: \${{ ((github.event_name == 'push' && github.ref == 'refs/heads/fix/beach-depth-shadows-0410') || (github.event_name == 'pull_request' && github.event.pull_request.head.ref == 'fix/beach-depth-shadows-0410')) && '1' || '' }}"),'The candidate A/B run must be scoped to Island 1.');
assert.ok(rs.includes("const CAPTURE_AB_ONLY=process.env.CAPTURE_AB_ONLY==='1'")&&rs.includes("Referencias costeras, agua, visibilidad y capturas de entorno")&&rs.includes("Ejecución aislada: comparación A/B más aislamiento individual de las capas de costa"),'The special candidate run must retain A/B and exact coastal-layer isolation while omitting unrelated general Inspector phases.');
assert.ok(hrafnCapture.includes("process.env.HRAFN_CAPTURE_ISLANDS||''")&&hrafnCapture.includes('const selectedZones=requestedIslands.size'),'The coastal A/B script must be able to restrict shots to selected islands.');
assert.ok(hrafnCapture.includes('expanded.zones.filter(zone=>zone.absolute!==true&&Number.isInteger(zone.islandIndex)&&requestedIslands.has(zone.islandIndex))')&&!hrafnCapture.includes('request.zone?.islandIndex'),'The normalized capture planner exposes islandIndex at the top level; Island 1 maps to zero-based index 0.');
const unifiedInspectorStep=workflow.indexOf('node scripts/run-unified-inspector.mjs');
const statusPublisherStep=workflow.indexOf('node scripts/publish-inspector-status.mjs');
assert.ok(unifiedInspectorStep>=0&&statusPublisherStep>unifiedInspectorStep,'The complete A/B publisher must run after the unified Inspector has written its comparison manifest.');
const publisherBlock=workflow.slice(statusPublisherStep-320,statusPublisherStep+120);
assert.match(publisherBlock,/INSPECTOR_GITHUB_TOKEN: \$\{\{ github\.token \}\}/,'The automatic Inspector publisher needs the workflow write token.');
assert.match(publisherBlock,/INSPECTOR_STATUS_BRANCH: inspector-status/,'The comparison must be published to the branch consumed by the Inspector Center.');
assert.match(publisherBlock,/if: success\(\) && hashFiles\('artifacts\/unified-inspector\/manifest\.json'\) != ''/,'Cancelled or failed capture runs must not publish incomplete comparison galleries.');
for(const token of ['publishComparisonPreviews','buildPublishedComparisonIndex','comparison-catalog.json','phasePreviews','cameraVerified']) {
  assert.ok(statusPublisher.includes(token),'The status publisher must publish verified per-phase A/B imagery and the catalog: '+token);
}
assert.ok(rs.includes('async function putInspectorPreviewFile(endpoint,relative,bytes,message,headers)') &&
  rs.includes('const maxAttempts=10,content=bytes.toString(\'base64\')') &&
  rs.includes("console.warn('[INSPECTOR_PREVIEW_WRITE_RETRY] '") &&
  rs.includes('latestSha=previous.sha||null') &&
  rs.includes("if([409,502,503,504].includes(response.status)&&attempt<maxAttempts)") &&
  rs.includes("if([409,502,503,504].includes(existing.status)&&attempt<maxAttempts)"),
  'Inspector preview uploads must refresh the current file SHA and retry conflicts when concurrent status-branch writes race the image publisher.');
const mainTriggers=workflow.slice(workflow.indexOf('on:\n'),workflow.indexOf('\npermissions:'));
const pushStart=mainTriggers.indexOf('  push:')+'  push:'.length;
const pushEnd=mainTriggers.indexOf('  # Runs the complete cloud lab');
const scopedPush=mainTriggers.slice(pushStart,pushEnd);
assert.ok(scopedPush.includes('branches: [main, fix/beach-depth-shadows-0410]')&&scopedPush.includes('paths:'),'Push-triggered Inspector runs must remain scoped to main and the exact coast candidate branch.');
for(const file of ['scripts/fauna-visual-capture.mjs','scripts/create_fauna_contact_sheet.py','scripts/run-unified-inspector.mjs','scripts/publish-inspector-status.mjs','scripts/test_fauna_visual_capture_contract.cjs','scripts/test_capture_reliability_contract.cjs','scripts/test_inspector_capture_skip_contract.cjs','scripts/test_inspector_workflows_contract.cjs','.github/workflows/coastal-reference.yml']){
  assert.ok(scopedPush.includes(file),'Missing scoped fauna path: '+file);
}
assert.match(scopedPush,/^\s+- 'scripts\/publish-inspector-status\.mjs'$/m,'The automatic Inspector must rerun when its verified-image publisher changes.');
assert.ok(!/^  pull_request:/m.test(mainTriggers),'Pull requests must not launch the full Inspector.');
assert.doesNotMatch(scopedPush,/scripts\/build_site\.py|scripts\/test_mobile_startup_loading\.cjs|scripts\/test_wildlife_runtime_contract\.cjs/,'General build and runtime changes must not launch the full cloud lab.');
const hrafnTriggers=hrafn.slice(hrafn.indexOf('on:\n'),hrafn.indexOf('\npermissions:'));
assert.ok(hrafnTriggers.includes('workflow_dispatch:')&&!/^  pull_request:/m.test(hrafnTriggers),'Hrafn measurements must also be manual-only.');
assert.match(validate,/pull_request:/,'Ordinary pull-request validation must remain enabled.');
assert.ok(workflow.includes('default: quick'),'Quick must be the default workflow level.');
assert.match(workflow,/CAPTURE_PLAN_INPUT/);
assert.match(workflow,/if \[ "\$GITHUB_EVENT_NAME" = "workflow_dispatch" \] && \[ -n "\$CAPTURE_PLAN_INPUT" \]; then/);
assert.match(workflow,/cat scripts\/scene-capture-plan\.json/);
assert.match(workflow,/default: ''/);
assert.ok(workflow.includes("github.event_name == 'workflow_dispatch' && inputs.inspection_level == 'deep'"),'Manual Deep audits must retain the before/after baseline comparison.');
assert.ok(workflow.includes("github.event_name == 'push' && github.ref == 'refs/heads/fix/beach-depth-shadows-0410'") && workflow.includes("'main') }}"), 'The isolated coast candidate run must compare against an explicit main baseline, including same-release source changes.');
assert.match(workflow,/BASELINE_VERSION.*CANDIDATE_VERSION.*DISPATCH_BASE_REF/, 'An explicitly selected baseline must not be discarded just because both source revisions share a release version.');
assert.ok(workflow.includes("github.event_name == 'schedule' && github.event.schedule == '47 2 * * 0'"),'The scheduled Sunday Deep audit must resolve an A/B baseline.');
assert.match(mainTriggers,/schedule:/,'The Inspector must run on its unattended schedule.');
assert.match(workflow,/timezone: 'Europe\/Madrid'/,'Nightly runs must follow the Madrid time zone.');
assert.ok(workflow.includes("INSPECTOR_LEVEL: ${{ inputs.inspection_level || ((github.event_name == 'schedule' && github.event.schedule == '47 2 * * 0') && 'deep') || ((github.event_name == 'push' && github.ref == 'refs/heads/fix/beach-depth-shadows-0410') && 'deep') || (github.event_name == 'schedule' && 'complete') || (github.event_name == 'push' && 'complete') || 'quick' }}"),'Manual runs default to Quick, nightly and ordinary scoped pushes to Complete, the coast candidate to Deep and Sunday runs to Deep.');
assert.match(workflow,/git fetch --no-tags origin "\$BASE_REF"/);
assert.ok(workflow.includes('ln -s "$GITHUB_WORKSPACE/.asset-cache" "$RUNNER_TEMP/hrafn-before-source/.asset-cache"'),'The baseline build must reuse the verified asset cache.');
assert.match(workflow,/git rev-parse "\$GITHUB_SHA\^"/);
assert.match(workflow,/for attempt in \$\(seq 1 32\); do/);
assert.match(workflow,/CANDIDATE_VERSION=/);
assert.match(workflow,/BASELINE_VERSION=/);
assert.match(workflow,/Skipping automatically discovered baseline .*same game release/);
assert.match(workflow,/No distinct buildable baseline found in the 32-commit recovery window/);
assert.match(workflow,/node scripts\/test_graphics_quality_contract\.cjs/);
const specialistStep=workflow.split('      - name: Run autonomous specialist NPCs')[1].split('\n      - name:')[0];
const specialistTestStep=workflow.split('      - name: Validate autonomous specialist agent contracts')[1].split('\n      - name:')[0];
assert.match(specialistStep,/if: always\(\)/,'Specialists must still produce partial evidence after an Inspector failure.');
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
assert.ok(rs.includes("phaseLevel(name)>LEVEL_RANK[INSPECTOR_LEVEL]"),'The selected inspection level must skip higher-cost phases.');
assert.ok(rs.includes("child.once('exit'"),'Inspector phases must settle on child exit rather than waiting for inherited stdio close.');
console.log('Inspector workflow routing and baseline fallback contract: OK');

assert.doesNotMatch(workflow,/Run optional read-only multimodal visual review/,'The Inspector must not call an external vision API.');
assert.doesNotMatch(workflow,/LAB_AI_API_KEY|LAB_AI_MODEL|ai-visual-review/,'The inspection workflow must not require external AI credentials or run a paid vision service.');
console.log('Inspector workflow has no external visual AI dependency: OK');
