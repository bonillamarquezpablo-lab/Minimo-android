'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const resetStart = html.indexOf('async function resetCampaignForNewGame(){');
const resetEnd = html.indexOf('function beginSaga()', resetStart);
const sagaStart = html.indexOf('function beginNewSaga(){', resetEnd);
const sagaEnd = html.indexOf('function loadSavedSaga(){', sagaStart);
assert.ok(resetStart >= 0 && resetEnd > resetStart, 'The campaign reset must remain an explicit startup operation.');
assert.ok(sagaStart >= 0 && sagaEnd > sagaStart, 'The new-game action must remain a distinct handler.');
const reset = html.slice(resetStart, resetEnd);
const saga = html.slice(sagaStart, sagaEnd);

assert.ok(reset.includes('const resetYield=async(label)=>'), 'The initial campaign reset needs a bounded frame-yield helper.');
assert.ok(reset.includes('performance.now()-resetSliceStartedAt<5.5'), 'The initial reset must split work into short slices.');
assert.ok(reset.includes('timer=setTimeout(finish,100)'), 'The reset yield needs a timer fallback if RAF is paused.');
assert.ok(reset.includes("document.getElementById('elsnStartupProgressAction')"), 'Reset progress must stay on the original loading screen.');

for (const [label, marker] of [
  ['companions', 'for(const ally of companions)'],
  ['camp guards', 'for(const guard of campGuards)'],
  ['invasion crews', 'for(const crewman of vessel.crew)'],
  ['village guards', 'for(const guard of vl.guards)'],
  ['enemy roster', 'for(const guard of enemies)'],
  ['trees', 'for(const tree of trees)'],
  ['rocks', 'for(const rock of rocks)'],
  ['ships', 'for(const enemy of enemyShips)']
]) assert.ok(reset.includes(marker), 'The pre-menu reset must process ' + label + ' in batches.');
assert.ok((reset.match(/await resetYield/g) || []).length >= 12, 'Major world/crew/animation/mesh reset loops must yield repeatedly.');

assert.ok(!saga.includes('async function beginNewSaga'), 'New game must not be asynchronous after the selector appears.');
assert.ok(!saga.includes('await '), 'New game must not await any post-tap operation.');
assert.ok(!saga.includes('resetCampaignForNewGame'), 'New game must not reset the campaign after the tap.');
assert.ok(!saga.includes('campaignTransition'), 'New game must not show a second loading screen.');
assert.ok(saga.includes('window.__ELSN_NEW_CAMPAIGN_READY__!==true'), 'New game must require the pre-menu prepared state.');
assert.ok(saga.includes('activeSaveKey=chooseNewCampaignSaveKey();') && saga.includes('beginSaga();'), 'New game must only select its save slot and enter the ready world.');

const gateStart = builder.indexOf('startup_gate_code = """');
const gateEnd = builder.indexOf('\n"""', gateStart + 'startup_gate_code = """'.length);
const gate = gateStart >= 0 && gateEnd > gateStart ? builder.slice(gateStart, gateEnd) : '';
assert.ok(gate.includes('await resetCampaignForNewGame();') && gate.includes('window.__ELSN_NEW_CAMPAIGN_READY__=true;') && gate.includes('verifyStartupFramePacing') && gate.includes('startupResourceSnapshot.fpsGate=startupFpsGate;'), 'Campaign state and real frame pacing must be prepared before the selector.');
const referenceSkipStart=gate.indexOf("}else{",gate.indexOf('const startupCampaignPreparation='));
const referenceSkipEnd=gate.indexOf('startupResourceSnapshot.campaignReset',referenceSkipStart);
const referenceSkip=referenceSkipStart>=0&&referenceSkipEnd>referenceSkipStart?gate.slice(referenceSkipStart,referenceSkipEnd):'';
assert.ok(referenceSkip.includes('window.__ELSN_NEW_CAMPAIGN_READY__=true;'),'Coastal/reference mode skips the destructive save reset but must still satisfy the guarded new-game handoff used by capture and geometry inspections.');
assert.ok(builder.includes('const variants=[],seen=new Map(),deferredVariants=new Set();') &&
  builder.includes('forceCompilationAsync(item.mesh,{useInstances:item.useInstances})') &&
  builder.includes('completeBeforeMenu:true') &&
  builder.includes('deferredMaterialVariants:deferredVariants.size') &&
  builder.includes('pendingMaterialVariants:0') &&
  builder.includes('failedMaterialVariants:0') &&
  builder.includes("scope:'active island and initial camera frustum material vertex-feature variants'") &&
  builder.includes("scene.forceCompilationAsync(fullMesh,{useInstances:false})") &&
  builder.includes("scene.forceCompilationAsync(mesh,{useInstances:false})") &&
  builder.includes('fullMesh.setEnabled(false)') &&
  builder.includes('fullMesh.setEnabled(true)') &&
  !builder.includes("scope:'all registered world meshes and material vertex-feature variants'") &&
  !builder.includes('__ELSN_DEFERRED_WORLD_SHADER_WARMUP__') &&
  !builder.includes('startDeferredShaderWarmup'),
  'The active island and first camera view must be fully shader-ready before entry; streamed islands must precompile terrain shaders before revealing full-resolution meshes.');
const probeStart = gate.indexOf('const verifyStartupFramePacing=async()=>{');
const probeEnd = gate.indexOf("setLoadingProgress(97,", probeStart);
const probe = probeStart >= 0 && probeEnd > probeStart ? gate.slice(probeStart, probeEnd) : '';
const renderLoopMarker = 'perf_render_loop_replacement = "';
const renderLoopStart = builder.indexOf(renderLoopMarker);
const renderLoopEnd = builder.indexOf('\n', renderLoopStart);
const renderLoopReplacement = renderLoopStart >= 0 && renderLoopEnd > renderLoopStart ? builder.slice(renderLoopStart, renderLoopEnd) : '';
assert.ok(html.includes('startupProbeActive=window.__ELSN_STARTUP_PERFORMANCE_PROBE_ACTIVE__===true;') &&
  probe.includes('const targetFps=60;') &&
  gate.includes('const maxStartupFpsGateAttempts=4;') &&
  gate.includes('startupFpsGate.allowAfterTimeout=true') &&
  !probe.includes('adaptRenderQuality') &&
  renderLoopReplacement.includes('if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);'),
  'The startup probe must measure full update+render at the device target without changing render quality during the sample.');

assert.ok(smoke.includes('campaignStartAcknowledgement') &&
  smoke.includes('clickResponseMs') &&
  smoke.includes('campaignLoadingOverlayPresent') &&
  smoke.includes('newCampaignPrepared') &&
  smoke.includes('shaderWarmup?.completeBeforeMenu') &&
  smoke.includes('shaderWarmup?.deferredMaterialVariants') &&
  smoke.includes('shaderWarmup?.pendingMaterialVariants') &&
  smoke.includes('shaderWarmup?.failedMaterialVariants'),
  'The browser smoke must verify immediate entry only after all registered shader variants are complete.');
console.log('PRE-MENU CAMPAIGN PREPARATION: PASS (reset, GLB roster, all registered world shaders and device frame gate before selector; no post-entry shader queue or post-tap loading).');
