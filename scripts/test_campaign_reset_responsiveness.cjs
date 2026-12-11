'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const resetStart = html.indexOf('async function resetCampaignForNewGame(){');
const resetEnd = html.indexOf('} function beginSaga()', resetStart);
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
assert.ok(builder.includes('const isStartupCriticalMesh=mesh=>{') && builder.includes('reach=160+radius') && builder.includes('const queue=deferredVariants.slice();') && builder.includes('window.__ELSN_DEFERRED_WORLD_SHADER_WARMUP__=deferredState;') && builder.includes("requestIdleCallback(()=>resolve(),{timeout:1200})") && builder.includes('startupViewComplete:true'), 'The playable camera radius must be shader-ready before the menu; off-screen variants must be deferred to stable idle frames.');
const probeStart = gate.indexOf('const verifyStartupFramePacing=async()=>{');
const probeEnd = gate.indexOf("setLoadingProgress(97,", probeStart);
const probe = probeStart >= 0 && probeEnd > probeStart ? gate.slice(probeStart, probeEnd) : '';
const renderLoopMarker = 'perf_render_loop_replacement = "';
const renderLoopStart = builder.indexOf(renderLoopMarker);
const renderLoopEnd = builder.indexOf('\n', renderLoopStart);
const renderLoopReplacement = renderLoopStart >= 0 && renderLoopEnd > renderLoopStart ? builder.slice(renderLoopStart, renderLoopEnd) : '';
assert.ok(html.includes('startupProbeActive=window.__ELSN_STARTUP_PERFORMANCE_PROBE_ACTIVE__===true;') &&
  probe.includes('const targetFps=isUltraLowEndMobile?30:(isConstrainedMobile?45:60);') &&
  !probe.includes('adaptRenderQuality') &&
  renderLoopReplacement.includes('if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);'),
  'The startup probe must measure full update+render at the device target without changing render quality during the sample.');

assert.ok(smoke.includes('campaignStartAcknowledgement') && smoke.includes('clickResponseMs') && smoke.includes('campaignLoadingOverlayPresent') && smoke.includes('newCampaignPrepared'), 'The browser smoke must verify immediate entry into a preloaded campaign.');
console.log('PRE-MENU CAMPAIGN PREPARATION: PASS (reset, GLB roster, playable-area shaders and device frame gate before selector; distant shader warm-up is incremental after entry, with no post-tap loading).');
