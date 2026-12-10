'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const resetStart = html.indexOf('async function resetCampaignForNewGame(){');
const resetEnd = html.indexOf('} function beginSaga()', resetStart);
const sagaStart = html.indexOf('async function beginNewSaga(){', resetEnd);
const sagaEnd = html.indexOf('if(newGameChoiceButton)newGameChoiceButton.addEventListener', sagaStart);
assert.ok(resetStart >= 0 && resetEnd > resetStart, 'The campaign reset must be an explicit async operation.');
const reset = html.slice(resetStart, resetEnd);
const saga = html.slice(sagaStart, sagaEnd);

assert.ok(reset.includes('const resetYield=async(label)=>'), 'The reset needs a bounded frame-yield helper.');
assert.ok(reset.includes('performance.now()-resetSliceStartedAt<5.5'), 'The reset must split work into short time-budgeted slices.');
assert.ok(reset.includes('timer=setTimeout(finish,100)'), 'The yield must have a timer fallback if requestAnimationFrame is paused.');
assert.ok(reset.includes('requestAnimationFrame(finish)'), 'The reset must yield on a real browser frame when available.');

for (const [label, marker] of [
  ['companions', 'for(const ally of companions)'],
  ['camp guards', 'for(const guard of campGuards)'],
  ['invasion crews', 'for(const crewman of vessel.crew)'],
  ['village guards', 'for(const guard of vl.guards)'],
  ['enemy roster', 'for(const guard of enemies)'],
  ['trees', 'for(const tree of trees)'],
  ['rocks', 'for(const rock of rocks)'],
  ['ships', 'for(const enemy of enemyShips)']
]) {
  assert.ok(reset.includes(marker), 'The reset must process ' + label + ' in explicit batches.');
}
assert.ok((reset.match(/await resetYield\(/g) || []).length >= 12,
  'The major world, crew, animation and mesh restoration loops must yield repeatedly.');
assert.ok(!/\b(?:companions|campGuards|villages|enemies|trees|rocks|enemyShips)\.forEach\(/.test(reset),
  'Large campaign collections must not be reset through synchronous forEach callbacks.');
assert.ok(saga.includes('await resetCampaignForNewGame();'),
  'The new-game transition must await completion of the staged campaign reset.');
assert.ok(reset.includes("document.getElementById('campaignTransitionStatus')") &&
  !reset.includes('button.textContent=label'),
  'Reset progress must update the dedicated loading screen, never replace the campaign button contents.');
assert.ok(html.includes('id="campaignTransition"') &&
  html.includes('id="campaignTransitionStatus"') &&
  html.includes('body.campaign-resetting #intro{display:none!important;visibility:hidden!important}') &&
  html.includes('body.campaign-resetting #campaignTransition{display:flex!important}'),
  'The campaign menu must be replaced by a visible full-screen preparation overlay during reset.');
assert.ok(saga.includes('if(newSagaStarting||gameStarted)return;') &&
  saga.includes('button.disabled=true') &&
  saga.includes("document.body.classList.add('campaign-resetting')") &&
  saga.includes("transition.setAttribute('aria-hidden','false')") &&
  saga.includes('await resetCampaignForNewGame();'),
  'The start action must prevent duplicates, show the transition screen and await the staged reset.');
assert.ok(!saga.includes('newGameChoiceButton.textContent=') &&
  saga.includes("document.body.classList.remove('campaign-resetting')"),
  'The campaign card content must remain intact and the transition must close on error/success.');
assert.ok(builder.includes("document.body.classList.remove('intro-open','campaign-resetting')") &&
  builder.includes("const campaignTransition=document.getElementById('campaignTransition')") &&
  builder.includes("campaignTransition.setAttribute('aria-hidden','true')"),
  'The campaign loading screen must remain visible through the gameplay warm-up and close on the real gameplay handoff.');
assert.ok(!saga.includes('await new Promise(resolve=>requestAnimationFrame('),
  'The initial paint wait must be bounded and must not hang on a throttled animation frame.');
assert.ok(smoke.includes('manifest.campaignTransitionAcknowledgement = await page.waitForFunction') &&
  smoke.includes("document.body.classList.contains('campaign-resetting')") &&
  smoke.includes("document.getElementById('campaignTransitionStatus')") &&
  smoke.includes('transitionVisible:') &&
  smoke.includes('buttonLabel'),
  'The real-browser acceptance must verify the separate loading screen and preserve the original new-game button.');

console.log('CAMPAIGN RESET RESPONSIVENESS: PASS (time-sliced reset, bounded frame yields, no synchronous world-wide reset callbacks).');
