'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const smoke=fs.readFileSync('scripts/player-startup-smoke.mjs','utf8');
assert.match(html,/installStartupSmokeRecorder/);
assert.match(html,/console\.error=function\(\.\.\.args\)/);
assert.match(html,/addEventListener\('error'/);
assert.match(html,/addEventListener\('unhandledrejection'/);
assert.match(html,/Object\.defineProperty\(player,'modelReady'/);
assert.match(html,/window\.__elSinNombreStartupSmoke\.result=/);
assert.match(html,/playerModelReady:\!\!player\.modelReady/);
assert.doesNotMatch(html,/resourceResults/, 'The removed blocking NPC load result must not be referenced.');
assert.match(smoke,/document\.body\.classList\.contains\('boot-failed'\)/,
  'The browser smoke must stop waiting when the game presents a startup error.');
assert.match(smoke,/querySelector\('#loadHelp'\)\?\.textContent/,
  'The browser smoke must expose the resource/phase error shown to the player.');
assert.match(smoke,/timeout: 180000/,
  'The startup wait must have a bounded, explicit deadline.');
assert.ok(smoke.includes('runnerWebglPreflight') &&
  smoke.includes("'--use-angle=swiftshader-webgl'") &&
  smoke.includes('preserveDrawingBuffer=0') &&
  smoke.includes("new URLSearchParams(location.search).get('preserveDrawingBuffer')!=='0'") &&
  smoke.includes('startupPresentationDiagnostic') &&
  smoke.includes('runnerContextLost:gl?.isContextLost?.()??null') &&
  smoke.includes('window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__?.getContextAttributes?.()?.preserveDrawingBuffer === true') &&
  smoke.includes('use compositor capture') &&
  smoke.includes('Fallo del runner: Chromium no pudo crear WebGL') &&
  smoke.includes('window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__=context') &&
  smoke.includes('reusedRunnerContext:!!engine&&!!runnerContext&&engine._gl===runnerContext') &&
  smoke.includes('Babylon no inició sobre el contexto WebGL que el runner preinicializó') &&
  smoke.includes('manifest.runnerWebglPreflight?.renderer || manifest.renderer') &&
  smoke.includes("rendererSource:manifest.runnerWebglPreflight?.renderer?'runner-webgl-preflight'") &&
  smoke.includes('window.__ELSN_SMOKE_WEBGL_CONTEXT_EVENTS__=contextEvents') &&
  smoke.includes('drawingBufferWidth:gl.drawingBufferWidth??null') &&
  smoke.includes('contextEvents:window.__ELSN_SMOKE_WEBGL_CONTEXT_EVENTS__||null') &&
  smoke.includes('framebufferDimensions:engine._framebufferDimensionsObject||null') &&
  smoke.includes('Babylon no dimensionó el framebuffer por encima de 1×1 tras la espera acotada de resize') &&
  smoke.includes('{timeout:3000,polling:50}'),
  'The browser smoke must separate runner WebGL capability from Babylon startup and verify that Babylon reuses the actual canvas context.');

assert.match(smoke,/coastWarmup:window\.__ELSN_INITIAL_COAST_WARMUP__/,'Startup failure snapshots must preserve coast and reflection diagnostics.');
assert.match(smoke,/activeCoastReady:window\.__ELSN_ACTIVE_COASTAL_ISLAND_READY__/,'Startup smoke must report the pre-entry coast readiness result.');
console.log('OK: startup error recorder and player.modelReady check are installed.');
