'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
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
assert.ok(saga.includes('if(newSagaStarting||gameStarted)return;') &&
  saga.includes('button.disabled=true') &&
  saga.includes('PREPARANDO NUEVA SAGA…'),
  'The start button must prevent duplicate requests and acknowledge the tap.');
assert.ok(!saga.includes('await new Promise(resolve=>requestAnimationFrame('),
  'The initial paint wait must be bounded and must not hang on a throttled animation frame.');
assert.ok(smoke.includes('manifest.campaignTransitionAcknowledgement = await page.waitForFunction') &&
  smoke.includes('button.disabled && /PREPARANDO NUEVA SAGA|RESTAURANDO|PREPARANDO/.test') &&
  smoke.includes("gameRunningAlready: document.body.classList.contains('game-running')"),
  'The real-browser acceptance must observe visible acknowledgement before the async campaign reset completes.');

console.log('CAMPAIGN RESET RESPONSIVENESS: PASS (time-sliced reset, bounded frame yields, no synchronous world-wide reset callbacks).');
