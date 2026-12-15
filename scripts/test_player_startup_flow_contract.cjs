'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');

const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const indexHtml = fs.readFileSync('index.html', 'utf8');

const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
assert.ok(builder.includes('offline_audio_gate_marker =') &&
  builder.includes('offline_audio_gate_replacement =') &&
  builder.includes("runtime_source.count(offline_audio_gate_marker) != 1") &&
  builder.includes('runtime_source = runtime_source.replace(offline_audio_gate_marker, offline_audio_gate_replacement, 1)'),
  'The built game must release the audio entry gate immediately; offline media playback must not block profile selection.');
const audioReplacementStart = builder.indexOf('offline_audio_gate_replacement = """');
const audioReplacementBodyStart = audioReplacementStart < 0 ? -1 : audioReplacementStart + 'offline_audio_gate_replacement = """'.length;
const audioReplacementEnd = audioReplacementBodyStart < 0 ? -1 : builder.indexOf('"""', audioReplacementBodyStart);
const audioReplacement = audioReplacementBodyStart >= 0 && audioReplacementEnd > audioReplacementBodyStart
  ? builder.slice(audioReplacementBodyStart, audioReplacementEnd)
  : '';
assert.ok(audioReplacement.includes('startPreflightMenuMusic();') &&
  audioReplacement.includes("document.body.classList.remove('audio-gate');") &&
  !audioReplacement.includes('.finally('),
  'The audio gesture may start playback but cannot await an audio promise before revealing the game UI.');
assert.ok(audioReplacement.includes("const firstProfileChoice=document.getElementById('chooseQuality')") &&
  audioReplacement.includes("firstProfileChoice.focus({preventScroll:true})"),
  'The first visible profile choice must receive focus when the audio gate releases.');
assert.ok(builder.includes("screen_flow_style =") &&
  builder.includes("@keyframes elsn-screen-enter") &&
  builder.includes("@media(prefers-reduced-motion:reduce)") &&
  builder.includes("#audioGate .audioGateCard") &&
  builder.includes("#intro.open .introCard"),
  'All preflight, loading and campaign cards must use brief compositor-friendly transitions and respect reduced-motion preferences.');
assert.ok(builder.includes("startup_campaign_focus_marker") &&
  builder.includes("campaignFocusTarget.focus({preventScroll:true})") &&
  builder.includes("loadingOverlay.setAttribute('aria-busy','false')"),
  'The campaign selector must receive keyboard focus only after the load handoff and clear the busy state.');
assert.ok(builder.includes("document.getElementById('loading')?.setAttribute('aria-busy','true')"),
  'Loading must announce its active state to assistive technology.');
assert.ok(indexHtml.includes('class="audioGatePoster"') &&
  indexHtml.includes('class="audioGateArtwork" src="./assets/cover/1797294211002.jpg"') &&
  indexHtml.includes('id="audioGateStart" type="button" aria-label="Entrar al mundo"') &&
  indexHtml.indexOf('id="audioGateStart"') > indexHtml.indexOf('class="audioGatePoster"'),
  'The launch cover must use the supplied artwork and retain an accessible, functional start button.');
assert.ok(builder.includes('cover_asset_relative = "assets/cover/1797294211002.jpg"') &&
  builder.includes('cover_bytes.startswith(b"\\\\xff\\\\xd8\\\\xff")') &&
  builder.includes('hashlib.sha256(cover_bytes).hexdigest()'),
  'The supplied cover must be copied into the release package and included in its asset fingerprint.');
assert.ok((serviceWorker.match(/".\/assets\/cover\/el-sin-nombre-cover\.webp"/g) || []).length >= 2,
  'The launch cover must be cached as a required resource for offline startup.');
for (const id of ['audioGate','modeSelect','identitySetup','loading','intro']) {
  assert.ok(indexHtml.includes('id="' + id + '"'), 'The established startup screen must remain present: ' + id);
}
assert.ok(builder.includes("window.__ELSN_STARTUP_SCENE_READINESS__") &&
  builder.includes("criticalMeshesReady") &&
  builder.includes("notReadyCriticalMeshes"),
  'The startup handoff must be backed by measured readiness of critical visible meshes.');

assert.match(smoke, /identityVisible \|\| booting \|\| document\.body\.classList\.contains\('boot-failed'\)/,
  'The startup smoke must detect both the first-run identity screen and returning-player boot path.');
assert.match(smoke, /identityFlow = 'first-run-anonymous'/,
  'The first-run path must explicitly continue without a name.');
assert.match(smoke, /identityFlow = 'returning-player-auto-boot'/,
  'A saved identity must be allowed to proceed directly into boot.');
assert.match(smoke, /preflightState: preflightState|manifest\.preflightState = preflightState/,
  'The startup manifest must preserve the observed preflight state.');
assert.ok(smoke.includes("page.locator('#intro.open')"),
  'The smoke must wait for the first rendered campaign selector after the resource barrier.');
assert.ok(smoke.includes('const STARTUP_PRESENTATION_TIMEOUT_MS = 60000'),
  'The startup smoke must allow the software renderer a bounded first-frame presentation window without weakening the mandatory resource barrier.');
assert.ok(smoke.includes('manifest.campaignSelector = introReady'),
  'The smoke must record whether the campaign selector became visible.');
assert.match(smoke, /preflight-dom\.html/,
  'Unexpected preflight states must retain the DOM for diagnosis.');
assert.match(smoke, /El selector de perfil no pasó a identidad ni al arranque/,
  'A blocked preflight must fail with actionable state instead of timing out on a hidden button.');
assert.match(smoke, /manifest\.cachedPreflightState = cachedPreflightState/,
  'The warm-cache launch must record its own observed preflight state.'); 
assert.match(smoke, /cachedIdentityFlow = 'returning-player-auto-boot'/,
  'A cached launch with a saved identity must use the returning-player path.'); 
assert.match(smoke, /cachedIdentityFlow = 'first-run-anonymous'/,
  'A cached launch without a saved identity must still support first-run setup.'); 
assert.match(smoke, /cachedPreflightState\.bootFailed/,
  'A cached launch must surface boot-failed rather than timing out opaquely.'); 
assert.match(smoke, /manifest\.cachedPlayerState = cachedPlayerState/,
  'The warm-cache launch must verify the real protagonist readiness again.');
assert.match(smoke, /cachedPlayerState\.player\?\.modelReady, true/,
  'The protagonist model must remain ready after a cached reload.');
assert.match(smoke, /cachedPlayerState\.player\?\.fallbackVisible, false/,
  'The provisional player body must not reappear after a cached reload.');
assert.match(smoke, /cachedPlayerState\.recorder\?\.worldReady, true/,
  'The full startup barrier must be ready after a cached reload.');
const offlineStart = smoke.indexOf("manifest.offlineReload = { enabled: true");
assert.ok(offlineStart >= 0, 'The HTTPS acceptance path must test an offline restart.');
const offlineBlock = smoke.slice(offlineStart);
assert.match(offlineBlock, /await page\.close\(\{ runBeforeUnload: false \}\)/,
  'The offline restart must dispose the busy gameplay renderer before navigating.');
assert.match(offlineBlock, /page = await context\.newPage\(\)/,
  'The offline restart must use a fresh page in the same browser context.');
assert.match(offlineBlock, /offlineNavigationResponse\.fromServiceWorker\(\)/,
  'The offline navigation must prove that the Service Worker served the cached shell.');
assert.match(offlineBlock, /offlineNavigationResponse\.status\(\), 200/,
  'The offline cached shell must return HTTP 200.');
const warmLaunch = smoke.slice(smoke.indexOf('// Repeat in the same browser profile'));
assert.match(warmLaunch, /await page\.close\(\{ runBeforeUnload: false \}\)/,
  'The warm launch must dispose of the previous gameplay renderer.');
assert.match(warmLaunch, /warmNavigationResponse\.status\(\) === 200/,
  'The warm launch must verify the new page navigation response.');
assert.ok(smoke.includes("const pendingOptionalModelSources = [];") &&
  smoke.includes("const blobSourceByUrl = new Map();") &&
  smoke.includes("URL.createObjectURL = function (blob, ...args)") &&
  smoke.includes("audit.blobSources[objectUrl] = source") &&
  smoke.includes("normalizeBlobSource(value)"),
  'Post-entry GLB auditing must resolve Blob URLs to their original fauna asset URLs, so legitimate deferred animal imports are not misclassified as unknown loaders.');
const liveCapture = smoke.slice(smoke.indexOf('async function captureGameCameraEvidence'), smoke.indexOf('async function readStartupSnapshot'));
assert.ok(liveCapture.includes('return api.captureCanvas();') && !liveCapture.includes('api.render();'),
  'Gameplay evidence must read the preserved current frame; it must not trigger a second expensive full-scene render.');
assert.match(smoke, /PLAYER_TEST_SKIP_WARM_RESTART === '1'/,
  'The main startup workflow may delegate duplicated warm/offline validation to the dedicated HTTPS runtime suite.');
assert.match(smoke, /delegatedTo: 'Game runtime acceptance — EL SIN NOMBRE'/,
  'A delegated warm/offline check must be named explicitly in the evidence manifest.');


const locomotionContractStart = indexHtml.indexOf("function applyRealPlayerClubGripPose(){");
const locomotionContractEnd = indexHtml.indexOf("function restoreRealPlayerArmBindPose", locomotionContractStart);
const locomotionContract = locomotionContractStart >= 0 && locomotionContractEnd > locomotionContractStart
  ? indexHtml.slice(locomotionContractStart, locomotionContractEnd)
  : "";
assert.ok(indexHtml.includes("document.getElementById('runBtn').addEventListener('click',()=>{running=!running;") &&
  indexHtml.includes("const sprinting=running&&stamina>1;") &&
  indexHtml.includes("const baseSpeed=sprinting?7.7:3.55"),
  "The run control must toggle the actual movement state and retain a distinct sprint speed.");
assert.ok(indexHtml.includes("const masterOrNativeOwnsFingers=(realPlayerMode==='idle'&&!onShip&&playerAction==='idle');") &&
  indexHtml.includes("if(!masterOrNativeOwnsFingers)applyRealPlayerClubGripPose();"),
  "Native locomotion clips must not bypass the post-animation finger grip controller.");
assert.ok(locomotionContract.includes("const locomoting=(realPlayerMode==='walk'||realPlayerMode==='run')&&playerAction==='idle'&&!onShip;") &&
  locomotionContract.includes("Math.sin(fingerPhase+digitPhase+(joint-1)*.34)") &&
  locomotionContract.includes("getRealPlayerFingerCurl(entry,arm)+fingerPulse") &&
  locomotionContract.includes("setRigDelta(node,fingerPose(entry,holding?'weapon':'free'),0,0,true)"),
  "Player fingers must keep their weapon/free-hand pose while receiving a small gait-synchronised flex in Walk and Run.");

console.log('PLAYER STARTUP FLOW CONTRACT OK: first-run and returning-player paths are both explicit.');
