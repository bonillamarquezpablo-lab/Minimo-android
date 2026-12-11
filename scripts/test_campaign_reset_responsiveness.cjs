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
assert.ok(builder.includes('const isStartupCriticalMesh=mesh=>!!mesh;') && builder.includes('if(queue.length)throw new Error') && builder.includes('deferredMaterialVariants:0') && builder.includes('complete:true'), 'All enabled world shader variants must be compiled before the selector.');
const probeRenderReplacement = builder.includes('perf_render_loop_replacement = "const performanceAuditActive=') &&
  builder.includes('if(!startupProbeActive)adaptRenderQuality(dt,rawFrameMs);') &&
  builder.includes('html = html.replace(perf_render_loop_marker, perf_render_loop_replacement, 1);');
assert.ok(html.includes('startupProbeActive=window.__ELSN_STARTUP_PERFORMANCE_PROBE_ACTIVE__===true;') &&
  !html.includes('if(!startupProbeActive)adaptRenderQuality(dt);') && probeRenderReplacement,
  'The 60 FPS probe must measure the full update+render loop without changing quality during the measurement.');

assert.ok(smoke.includes('campaignStartAcknowledgement') && smoke.includes('clickResponseMs') && smoke.includes('campaignLoadingOverlayPresent') && smoke.includes('newCampaignPrepared'), 'The browser smoke must verify immediate entry into a preloaded campaign.');
console.log('PRE-MENU CAMPAIGN PREPARATION: PASS (reset, GLB roster, all enabled shaders and 60 FPS gate before selector; no post-tap loading).');
