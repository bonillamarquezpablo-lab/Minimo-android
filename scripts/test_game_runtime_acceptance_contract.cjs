'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

const workflow = fs.readFileSync('.github/workflows/game-runtime-acceptance.yml', 'utf8');
const game = fs.readFileSync('index.html', 'utf8');
const smoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const faunaCapture = fs.readFileSync('scripts/fauna-visual-capture.mjs', 'utf8');
assert.ok(smoke.includes('window.getGameHealthDebug?.()?.startupTimeline?.gameStartedAt') &&
  smoke.includes('Date.parse(gameStartedAt)') &&
  smoke.includes('gameStartedEpoch - performance.timeOrigin'),
  'The first-30-second fauna audit must use the exact runtime game-start timestamp, not delayed MutationObserver delivery.');
const dialogueRuntime = fs.readFileSync('scripts/npc-dialogue-runtime.js', 'utf8');
const startupReadiness = fs.readFileSync('scripts/startup-readiness-core.cjs', 'utf8');
const release = fs.readFileSync('.github/workflows/deploy-pages.yml', 'utf8');
const serviceWorker = fs.readFileSync('sw.js', 'utf8');
const httpsServer = fs.readFileSync('scripts/start_https_static_server.py', 'utf8');
assert.ok(serviceWorker.includes("const REQUIRED_SHELL_FILES = [") &&
  serviceWorker.includes("const OPTIONAL_SHELL_FILES = SHELL_FILES.filter(file => !REQUIRED_SHELL_FILES.includes(file))") &&
  serviceWorker.includes("await cache.addAll(REQUIRED_SHELL_FILES)") &&
  serviceWorker.includes("await cache.add(file)") &&
  serviceWorker.includes("await self.skipWaiting()"),
  'The Service Worker must precache the required game core atomically, isolate optional entries, and activate only after required cache success.');



assert.ok(serviceWorker.includes('"./assets/vendor/babylon.js"') &&
  serviceWorker.includes('"./assets/vendor/babylonjs.loaders.min.js"') &&
  serviceWorker.includes('"./assets/vendor/meshopt_decoder.js"'),
  'The offline shell must precache Babylon core, glTF loader and meshopt.');
assert.ok(serviceWorker.includes('"./scripts/npc-dialogue-core.js"') &&
  serviceWorker.includes('"./scripts/npc-dialogue-runtime.js"') &&
  serviceWorker.includes('url.pathname.endsWith("/scripts/npc-dialogue-core.js")') &&
  serviceWorker.includes('url.pathname.endsWith("/scripts/npc-dialogue-runtime.js")'),
  'The offline shell must precache and serve both NPC dialogue modules.');
assert.ok(serviceWorker.includes('"./assets/asset-manifest.json"') &&
  serviceWorker.includes('"./assets/audio/menu/winter_s_final_toll.mp3"') &&
  serviceWorker.includes('"./assets/audio/gameplay/the_weight_of_empire.mp3"'),
  'The asset manifest and both soundtrack tracks must be available from the offline shell cache.');
const soundtrackShellRoute=serviceWorker.indexOf('if (url.pathname.endsWith("/assets/asset-manifest.json")');
const genericAssetsRoute=serviceWorker.indexOf('if (url.pathname.includes("/assets/"))');
assert.ok(soundtrackShellRoute>=0&&genericAssetsRoute>soundtrackShellRoute&&
  serviceWorker.slice(soundtrackShellRoute,genericAssetsRoute).includes('cacheFirst(request, SHELL_CACHE)'),
  'The offline manifest and soundtrack route must use SHELL_CACHE before generic assets.');
assert.ok(serviceWorker.includes('url.pathname.endsWith("/assets/vendor/babylon.js")') &&
  serviceWorker.includes('cacheFirst(request, SHELL_CACHE)'),
  'Offline startup must resolve the engine from the service worker shell cache.');
const runtimeShellRoute = serviceWorker.indexOf('if (url.pathname.includes("/assets/runtime/"))');
const genericAssetRoute = serviceWorker.indexOf('if (url.pathname.includes("/assets/"))');
assert.ok(runtimeShellRoute >= 0 && genericAssetRoute > runtimeShellRoute &&
  serviceWorker.slice(runtimeShellRoute, genericAssetRoute).includes('cacheFirst(request, SHELL_CACHE)'),
  'The generated main runtime is precached in SHELL_CACHE and must be served from there before generic /assets/ requests are routed to ASSET_CACHE.');
assert.match(release, /Test runtime and offline Service Worker publication gate/);
assert.match(release, /node scripts\/test_game_runtime_acceptance_contract\.cjs/);
assert.match(release, /Validate the local HTTPS acceptance server/);
assert.match(release, /py_compile scripts\/start_https_static_server\.py/);
assert.match(release, /Prepare shared Playwright and Chromium cache for parallel browser gates/);
assert.match(release, /Install the exact cached Playwright version/);
assert.match(release, /el-sin-nombre-playwright-.*needs\.build\.outputs\.playwright-version/);
assert.match(release, /Start the built release on local HTTPS for Service Worker acceptance/);
assert.match(release, /Verify startup, required NPCs, gameplay and offline Service Worker restart before publish/);
assert.match(release, /node scripts\/player-startup-smoke\.mjs/);
const gameplayCapture = smoke.slice(smoke.indexOf('async function captureGameCameraEvidence'), smoke.indexOf('async function readStartupSnapshot'));
assert.ok(gameplayCapture.includes('return api.captureCanvas();') &&
  !gameplayCapture.includes('api.render();') &&
  smoke.includes("Page.captureScreenshot") && smoke.includes('withCaptureTimeout'),
  'Gameplay visual evidence must read the preserved Babylon frame with bounded canvas readback first and an independent CDP screenshot fallback, without forcing a second full-scene render.');
assert.ok(smoke.includes('async function captureEntryTransitionFrames(page)') &&
  smoke.includes('manifest.entryTransitionFrames=await captureEntryTransitionFrames(page);') &&
  ['0,120,300,600,1000'].some(value=>smoke.includes(value)) &&
  smoke.includes("entry-transition-") &&
  smoke.includes("format:'png',fromSurface:true,captureBeyondViewport:false,optimizeForSpeed:true"),
  'The first gameplay second must retain real compositor frames at bounded offsets so startup flashes can be inspected without forcing another Babylon render.');

const preEntrySnapshotPosition=smoke.indexOf('manifest.preEntryFauna = await page.evaluate');
const campaignClickPosition=smoke.indexOf('await page.mouse.down();');
assert.ok(preEntrySnapshotPosition>=0&&campaignClickPosition>preEntrySnapshotPosition,
  'The empty-fauna snapshot must be taken before the campaign button is clicked; post-entry loads are validated separately.');

assert.ok(smoke.includes("'wildlife-world-capture.png'") &&
  smoke.includes("'warrior-game-camera-live.png'") &&
  smoke.includes('npcVisualDiagnosticsAfterDeferred') &&
  smoke.includes('deferredWarriors.every(actor=>actor.visualPresent===true)') &&
  smoke.includes('deferredCivilians.every(actor=>actor.visualPresent===true)'),
  'Required fauna and human-actor evidence must include real gameplay-camera PNGs and a fresh NPC body-visibility inventory after deferred GLB loading.');
assert.ok(smoke.includes("manifest.wildlifeCache={status:'deferred-until-post-entry-serial-queue'};") &&
  serviceWorker.includes('const WILDLIFE_MODEL_CACHE = "el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root";') &&
  faunaCapture.includes("caches.open('el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root')") &&
  faunaCapture.includes("for(const species of ['Deer.glb','Stag.glb','Wolf.glb'])"),
  'Offline acceptance must preserve the wildlife model cache across reloads while the post-entry serial queue imports all three terrestrial species.');
assert.match(release, /Verify mobile fauna rigs on CPU skinning, animations, textures and four-view visuals before publish/);
assert.match(release, /FAUNA_TEST_URL: https:\/\/localhost:4175\//);
assert.match(release, /FAUNA_SKINNING_MODE: cpu/, 'Required mobile fauna acceptance must use the stable CPU skinning path.');
assert.match(release, /Validate GPU-skinned fauna rendering before publication/, 'The required GPU skinning gate must render the terrestrial fauna before publication.');
assert.match(release, /node scripts\/fauna-visual-capture\.mjs/);
assert.match(release, /Preserve fauna visual acceptance evidence/);
assert.match(release, /artifacts\/fauna-visual-captures\//);
assert.match(release, /  changes:\n[\s\S]*?outputs:\n[\s\S]*?site: \$\{\{ steps\.scope\.outputs\.site \}\}[\s\S]*?game: \$\{\{ steps\.scope\.outputs\.game \}\}[\s\S]*?fauna: \$\{\{ steps\.scope\.outputs\.fauna \}\}/, 'The pipeline must classify site, game and fauna changes.');
const faunaScope = release.split('fauna_runtime_change=false')[1]?.split('elif grep')[0] || '';
assert.ok(faunaScope.includes('scripts/(player-startup-smoke\\.mjs|fauna-visual-capture'),
  'Changes to the runtime acceptance harness must rerun the full fauna visual gate.');
const performanceBuilder = require('node:fs').readFileSync('scripts/build_site.py', 'utf8');
assert.ok(performanceBuilder.includes('window.getGamePerformanceSnapshot=(options={})=>{') &&
  performanceBuilder.includes('options.resetFrameSamples===true') &&
  performanceBuilder.includes('fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;') &&
  smoke.includes('window.getGamePerformanceSnapshot({ resetFrameSamples: true });'),
  'The 20-second gameplay benchmark must reset the 120-frame startup history before collecting P95/P99.');
assert.ok(smoke.includes('window.getGamePerformanceSnapshot !== "function"') &&
  smoke.includes('window.getGamePerformanceSnapshot();') &&
  smoke.includes('sampleSource: "getGamePerformanceSnapshot"'),
  'The performance loop must read the lightweight performance snapshot, not the full game-health/scene scan.');
assert.ok(smoke.includes('const observeFrame = now =>') &&
  smoke.includes('rafId = requestAnimationFrame(observeFrame)') &&
  smoke.includes('await new Promise(resolve => setTimeout(resolve, 20000))') &&
  !smoke.includes('waitForFrameWithTimeout'),
  'The test must keep one continuous RAF observer alive and must not cancel frames on an arbitrary 250 ms timeout.');
assert.ok(smoke.includes('rafScheduled') && smoke.includes('const rafAttempts = perf20s.rafScheduled + perf20s.rafErrors;'),
  'RAF coverage must be based on actually scheduled callbacks, not synthetic timeout polling.');
assert.ok(smoke.includes("?playertest=1&debug=1&profile=1"),
  'The runtime acceptance browser must explicitly enable Babylon GPU/profile diagnostics.');
assert.ok(smoke.includes('timerQueryStatus: runtime.gpuTimerQueryStatus ?? null') &&
  smoke.includes('timerQueryExtension: runtime.gpuTimerQueryExtension ?? null') &&
  smoke.includes('device: runtime.gpuDeviceTelemetry ?? null'),
  'Performance evidence must preserve GPU timer support and graphics adapter telemetry.');
assert.ok(smoke.includes("'non-representative-software-renderer'") &&
  smoke.includes('hardwarePerformanceAcceptance: false') &&
  smoke.includes('rafCoveragePct'),
  'Software-renderer and RAF-starved runs must be labelled diagnostic-only, never handset performance acceptance.');
assert.match(release, /force_workflow_release=false/);
assert.match(release, /if grep -Fxq '\.github\/workflows\/deploy-pages\.yml'[\s\S]*?force_workflow_release=true[\s\S]*?if \[\[ "\$force_workflow_release" == "true" \]\][\s\S]*?echo "site=true"[\s\S]*?echo "game=true"[\s\S]*?echo "fauna=true"[\s\S]*?echo "offline=true"/,
  'A production workflow change must still force the full build, gameplay and fauna acceptance.');
const forcedOfflineGate = '          if [[ "$force_workflow_release" == "true" ]]; then\n            offline_runtime_change=true\n          fi\n          echo "offline=$offline_runtime_change"';
assert.ok(release.indexOf(forcedOfflineGate) > release.indexOf('          offline_runtime_change=false'),
  'Changing the release workflow must force the full cold-tab offline restart after the offline scope calculation.');
assert.ok(!release.includes('echo "offline=false"'), 'The workflow must not hard-code the offline gate off.');
assert.match(release, /  build:\n[\s\S]*?if: needs\.changes\.outputs\.site == 'true'[\s\S]*?needs: \[changes\]/, 'The complete build is required only when published site files change.');
assert.match(release, /Resolve the exact Playwright version for browser-cache compatibility\n        if: needs\.changes\.outputs\.game == 'true' \|\| needs\.changes\.outputs\.fauna == 'true'/, 'Browser dependencies must not be installed for documentation or Inspector-only updates.');
assert.match(release, /  startup:\n[\s\S]*?if: needs\.changes\.outputs\.game == 'true'[\s\S]*?needs: \[build, changes\]/, 'The gameplay/offline smoke must run whenever game runtime files change.');
assert.match(release, /  fauna:\n[\s\S]*?if: needs\.changes\.outputs\.fauna == 'true'[\s\S]*?needs: \[build, changes\]/, 'The full CPU fauna visual acceptance must run whenever fauna or packaged assets change.');
assert.match(release, /  fauna-gpu-diagnostic:\n[\s\S]*?name: Required GPU skinning visual acceptance[\s\S]*?needs: \[build, changes\]/,
  'The GPU skinning visual gate must run on every fauna-changing PR or main push.');
const gpuAcceptanceBlock=release.slice(release.indexOf('  fauna-gpu-diagnostic:'),release.indexOf('  deploy:',release.indexOf('  fauna-gpu-diagnostic:')));
assert.ok(gpuAcceptanceBlock.includes("needs.changes.outputs.fauna == 'true'") &&
  gpuAcceptanceBlock.includes('FAUNA_SKINNING_MODE: gpu') &&
  !gpuAcceptanceBlock.includes('continue-on-error: true'),
  'The actual GPU skinning run must fail the acceptance job on invalid fauna rendering.');
assert.match(release, /needs: \[build, contracts, startup, fauna, fauna-gpu-diagnostic, changes\]/);
assert.match(release, /needs\.fauna-gpu-diagnostic\.result == 'success' \|\| needs\.fauna-gpu-diagnostic\.result == 'skipped'/);

assert.match(release, /PLAYER_TEST_URL: https:\/\/localhost:4175\//);
assert.match(release, /PLAYER_TEST_SKIP_WARM_ONLINE_RESTART: '1'/,
  'Release may skip the duplicate online warm boot, but must keep the offline Service Worker restart.');
assert.match(release, /offline: \$\{\{ steps\.scope\.outputs\.offline \}\}/,
  'The release classifier must expose the deep offline acceptance scope.');
assert.match(release, /PLAYER_TEST_SKIP_OFFLINE_FULL_RESTART: \$\{\{ needs\.changes\.outputs\.offline != 'true' \}\}/,
  'Routine gameplay updates should use the fast offline cache smoke; SW/boot changes keep the full offline restart.');
assert.ok(smoke.includes('manifest.instancingDiagnostics=instancingDiagnostics') &&
  smoke.includes('visibleTreeInstances===instancingDiagnostics.forest.instanceMeshes') &&
  smoke.includes('parkedForestTemplateSources===instancingDiagnostics.forest.templateMeshes') &&
  smoke.includes("sourceVisibilityStrategy==='offscreen-template-roots'") &&
  smoke.includes("sourceVisibilityStrategy==='offscreen-source-geometry'") &&
  smoke.includes('visibleRockInstances===instancingDiagnostics.rocks.instanceMeshes') &&
  smoke.includes('perTreeGlbClones===0'),
  'Real gameplay acceptance must verify visible shared tree/rock instances and parked immutable source templates with source-owned visibility preserved.');
assert.ok(smoke.includes('manifest.requestFailures.push') &&
  smoke.includes('const offlineFailureStart = manifest.requestFailures.length') &&
  smoke.slice(smoke.indexOf("} else if (secureOrigin) {")).includes("const offlineFailureStart = manifest.requestFailures.length") &&
  smoke.includes('manifest.offlineReload.offlineFailedRequests = manifest.requestFailures.slice(offlineFailureStart)'),
  'Offline acceptance must preserve exact failed resource URLs and failure reasons, not only generic console messages.');
assert.ok(smoke.includes("'./scripts/npc-dialogue-core.js'") &&
  smoke.includes("'./scripts/npc-dialogue-runtime.js'") &&
  smoke.includes("'./assets/asset-manifest.json'") &&
  smoke.includes("'./assets/audio/menu/winter_s_final_toll.mp3'") &&
  smoke.includes("'./assets/audio/gameplay/the_weight_of_empire.mp3'") &&
  smoke.includes("'./assets/textures/sand-color.jpg'") &&
  smoke.includes("'./assets/textures/sand-normal-gl.jpg'") &&
  smoke.includes("'./assets/textures/sand-roughness.jpg'") &&
  smoke.includes("'./assets/environmentSpecular.env'") &&
  smoke.includes('manifest.offlineReload.requiredResources = offlineRequiredResources') &&
  smoke.includes('offlineRequiredResources.every(item => item.ok && item.status === 200)'),
  'The full offline restart must prove the dialogue modules, generated manifest and both soundtrack files are served successfully.');
assert.ok(smoke.includes("manifest.wildlifeCache={status:'deferred-until-post-entry-serial-queue'};") &&
  faunaCapture.includes("caches.open('el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root')"),
  'The startup smoke must defer wildlife cache creation until stable gameplay, and the post-entry visual gate must inspect the new repaired cache.');
assert.ok(smoke.includes("coldTabRestart: true") &&
  smoke.includes("mode: 'offline-cold-tab-restart'") &&
  smoke.includes("await page.close({ runBeforeUnload: false });") &&
  smoke.includes("page = await context.newPage();"),
  'The full offline path must close the original client and start a cold page while offline.');
assert.ok(smoke.includes("process.env.PLAYER_TEST_SKIP_OFFLINE_FULL_RESTART === 'true'") &&
  smoke.includes("mode: 'offline-service-worker-cache-smoke'") &&
  smoke.includes('const assetProbe = assetKeys.find') &&
  smoke.includes('else if (secureOrigin)'),
  'The routine path must verify real SW-backed cached resources while the full offline reload remains available.');
assert.ok(release.includes('fauna_diff="$(git diff --unified=0 "$base" "$HEAD_SHA" -- scripts/build_site.py)"'),
  'The monolithic builder must be scoped by its changed lines before running the expensive fauna visual gate.');
assert.ok(release.includes('updateAmbientGullFlight|gull|wildlife|fauna|deer|stag|wolf|bird'),
  'Gull, wildlife, rig and animation changes must continue to trigger full fauna visual acceptance.');
assert.match(release, /openssl req -x509/);
assert.match(release, /needs: \[build, contracts, startup, fauna, fauna-gpu-diagnostic, changes\]/, 'Pages must wait for the build, source contracts, scope detection, CPU fauna acceptance and GPU skinning acceptance.');
assert.match(release, /needs\.startup\.result == 'success' \|\| needs\.startup\.result == 'skipped'/, 'A skipped startup gate is accepted only when no game runtime files changed.');
assert.match(release, /needs\.fauna\.result == 'success' \|\| needs\.fauna\.result == 'skipped'/, 'A skipped fauna gate is accepted only when no fauna or packaged asset files changed.');
assert.match(release, /github\.event_name != 'pull_request' &&\s+github\.ref == 'refs\/heads\/main' &&\s+needs\.changes\.outputs\.site == 'true'/, 'Production Pages can deploy only from main when published site files changed.');
assert.ok(release.includes('needs: [build, contracts, startup, fauna, fauna-gpu-diagnostic, changes]'), 'Public Pages deployment must be gated by the build, all source contracts, scope detection, CPU fauna and GPU skinning acceptance.');
assert.match(release, /group: github-pages-\$\{\{ github\.ref \}\}-\$\{\{ github\.event_name == 'pull_request' && 'pr-validation-v2' \|\| 'production' \}\}/, 'Pull-request validations must use a separate concurrency group from production releases.');
assert.match(release, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/, 'Only superseded pull-request validations may be cancelled; production main releases must never be cancelled.');
assert.match(release, /Preserve runtime acceptance evidence/);
assert.doesNotMatch(release, /force: true|git push origin main/i);

assert.doesNotMatch(workflow, /^  pull_request:/m, 'The standalone duplicate build must not run automatically; deploy-pages owns required PR runtime acceptance.');
assert.match(workflow, /^  workflow_dispatch:/m, 'Keep independent runtime acceptance available for manual regression investigations.');
assert.doesNotMatch(workflow, /^  push:/m, 'Avoid duplicate automatic runs on branch pushes; the main publication workflow owns required acceptance.');
assert.doesNotMatch(workflow, /phase2\/autonomous-repair-safety|test_autonomous_lab_agents|test_ai_visual_review|test_autonomous_repair/,
  'The acceptance workflow cannot depend on unmerged autonomous-lab files.');
assert.match(workflow, /python scripts\/build_site\.py/);
assert.match(workflow, /npm install --no-save --no-package-lock playwright/);
assert.match(workflow, /playwright install --with-deps chromium/);
assert.match(workflow, /scripts\/start_https_static_server\.py/);
assert.match(workflow, /PLAYER_TEST_URL: https:\/\/localhost:4175\//);
assert.match(workflow, /node scripts\/player-startup-smoke\.mjs/);
assert.match(workflow, /actions\/upload-artifact@v4/);
assert.doesNotMatch(workflow, /deploy-pages|gh pr merge|merge_pull_request/i);

assert.match(httpsServer, /ThreadingHTTPServer/);
assert.match(httpsServer, /ssl\.SSLContext\(ssl\.PROTOCOL_TLS_SERVER\)/);
assert.match(httpsServer, /load_cert_chain/);

for (const marker of [
  "#newGameChoice",
  "worldReady === true",
  "npcRoster.ready === true",
  "npcRoster.deferred === true",
  "optionalNpcModels",
  "assert.equal(startupResources.worldPreparation?.status, 'ready'",
  "assert.equal(startupResources.spatialIndex?.deferred, true",
  "assert.equal(startupResources.scene?.initialViewReady, true",
  "assert.equal(startupResources.audioRequiredForEntry, false",
  "startupResources.fauna?.required, false",
  "manifest.preEntryFauna.state",
  "manifest.preEntryFauna.terrestrial",
  "manifest.preEntryFauna.realGulls",
  "performanceFirst20s",
  "unexpectedPostEntry.calls.length",
  "unexpectedPostEntry.network.length",
  "unexpectedPostEntry.resources.length",
  "manifest.preEntryFauna.state",
  "manifest.preEntryFauna.terrestrial",
  "manifest.preEntryFauna.realGulls",
  "worldUpdateWaitDiagnostic",
  "npcDialogueSmoke",
  "window.__ELSN_GAME_DIALOGUE_BRIDGE__",
  "window.__ELSN_NPC_DIALOGUES__",
  "bubblesStarted",
  "identityPreferencePersisted",
  "cachedIdentityPreferencePersisted",
  "navigator.serviceWorker.controller",
  "serviceWorkerBeforeOfflineReload",
  "serviceWorkerAfterOfflineReload",
  "el-sin-nombre-shell-",
  "el-sin-nombre-assets-",
  "context.setOffline(true)",
  "manifest.offlineReload.worldReady = true",
  "modelReady",
  "fallbackVisible",
  "window.__ELSN_WATER_GPU__",
  "gpu-vertex-displacement",
  "water.materialReady()",
  "cpuMeshVertexEvaluations",
  "dynamicPositionUploads",
  "dynamicNormalUploads",
  "dynamicColorUploads",
  "analyticGameplaySampler",
  "shorelineSolver",
  "vesselFloat",
  "tidalFoam",
  "mirrorReflection"
]) {
  assert.ok(smoke.includes(marker), 'Runtime smoke is missing acceptance check: ' + marker);
}
assert.ok(dialogueRuntime.includes('projectionAttempts') &&
  smoke.includes('getSnapshot()') &&
  smoke.includes('visualEvidence.state') &&
  smoke.includes('captureVisualProof(true)') &&
  smoke.includes('proof?.texture?.vScale === 1') &&
  smoke.includes('proof?.texture?.vOffset === 0') &&
  smoke.includes('proof?.uploadInvertY === true') &&
  smoke.includes('renderedBubbleVerified: false'),
  'The runtime must expose positioning attempts and the browser smoke must persist its complete snapshot with the NPC texture proof.');
assert.match(smoke, /document\.elementsFromPoint\(centerX, centerY\)/,
  'Campaign entry must record the real hit-test stack and reject overlays before interaction.');
assert.match(smoke, /pointerTargetInsideButton/);
assert.match(smoke, /page\.mouse\.move\(point\.x, point\.y\)/);
assert.match(smoke, /page\.mouse\.down\(\)[\s\S]{0,100}page\.mouse\.up\(\)/);
assert.doesNotMatch(smoke, /campaignButton\.click\(/,
  'Campaign entry must use a real pointer sequence at a verified hit point, without waiting for slow-renderer locator stability.');
assert.doesNotMatch(smoke, /campaignButton\.evaluate\(button => button\.click\(\)\)|force:\s*true/,
  'Do not bypass the browser hit-test with a programmatic or forced click.');
assert.match(smoke, /SKIP_WARM_ONLINE_RESTART/);
assert.match(smoke, /context\.setOffline\(true\)/,
  'Skipping the redundant online warm boot must not skip the offline Service Worker restart.');
assert.match(smoke, /STARTUP_RESTART_TIMEOUT_MS = 240000/);
assert.match(smoke, /function waitForWorldReadyWithRecovery/);
assert.match(smoke, /cachedStartupWaitRecoveredAfterRendererStall/);
assert.match(smoke, /offlineReload\.startupWaitRecoveredAfterRendererStall/);
assert.match(smoke, /cachedStartupWaitDiagnostic/);
assert.match(smoke, /offlineReload\.startupWaitDiagnostic/);
assert.ok(gameplayCapture.includes('return api.captureCanvas();') &&
  !gameplayCapture.includes('api.render();') &&
  smoke.includes("Page.captureScreenshot") && smoke.includes('withCaptureTimeout'),
  'Gameplay visual evidence must use bounded preserved-frame Babylon readback and an independent CDP screenshot fallback without forcing a second full-scene render.');
assert.ok(smoke.includes("'wildlife-world-capture.png'") &&
  smoke.includes("'warrior-game-camera-live.png'") &&
  smoke.includes('npcVisualDiagnosticsAfterDeferred') &&
  smoke.includes('deferredWarriors.every(actor=>actor.visualPresent===true)') &&
  smoke.includes('deferredCivilians.every(actor=>actor.visualPresent===true)'),
  'Required wildlife and human NPC visual evidence must be saved from the actual game camera after deferred GLB loading.');
assert.ok(game.includes("const lowMemoryNpcBudget=!!(isUltraLowEndMobile||isGalaxyA12LowEndMobile||isGalaxyA12NachoPerformance);"), 'The deferred NPC readiness callback must define its low-memory budget in the callback scope.');
const warriorMountStart=game.indexOf("const instantiateWarrior=async(parts)=>{");
const warriorMountEnd=game.indexOf("// Calidad precarga el GLB civil",warriorMountStart);
const warriorMountBlock=warriorMountStart>=0&&warriorMountEnd>warriorMountStart?game.slice(warriorMountStart,warriorMountEnd):'';
assert.ok(warriorMountBlock.indexOf("mountStartedAt=performance.now();")>=0&&
  warriorMountBlock.indexOf("mountStartedAt=performance.now();")<warriorMountBlock.indexOf("try{")&&
  warriorMountBlock.includes("performance.now()-mountStartedAt"),
  'The warrior mount timer must remain in scope inside catch so GLB attachment failures preserve their original diagnostic instead of throwing ReferenceError.');

assert.match(startupReadiness, /recorder\.playerModelReady === true/);
assert.match(startupReadiness, /player\.fallbackVisible === false/);
assert.match(startupReadiness, /resourceGate\.ready === true/);
assert.ok(game.includes("window.__elSinNombreBackgroundModelTasks.fauna='queued-after-entry';") &&
  game.includes("window.__elSinNombreStartupSmoke.worldReady=true") &&
  game.includes("optionalFaunaScheduleFallback=setTimeout(dispatchOptionalFaunaSchedule,250)") &&
  game.includes("requestAnimationFrame(()=>requestAnimationFrame(dispatchOptionalFaunaSchedule))") &&
  game.includes("if(optionalFaunaStarted)return;") &&
  game.includes("loading-after-entry") &&
  game.includes("elapsedSinceEntry<1800") &&
  !game.slice(game.indexOf("const scheduleOptionalFauna=()=>{"),game.indexOf("let optionalFaunaScheduleDispatched")).includes("averageFps<52") &&
  !game.slice(game.indexOf("const scheduleOptionalFauna=()=>{"),game.indexOf("let optionalFaunaScheduleDispatched")).includes("npcResolved") &&
  game.includes("window.requestIdleCallback") && game.includes("elapsedSinceEntry<1800") &&
  game.includes("const loaded=await loadWildlifeModels();") &&
  game.includes("if(!loaded||ambientFauna.length===0)throw new Error('El cargador terminó sin un animal GLB visible.');") &&
  game.includes("optionalNpcState.state='loading-after-entry'") &&
  game.includes("await startNpcHumanModels();") &&
  game.includes("await loadRiggedCoastalGulls();") &&
  game.indexOf("await startNpcHumanModels();")<game.indexOf("await loadRiggedCoastalGulls();") &&
  game.indexOf("await loadRiggedCoastalGulls();")<game.indexOf("const loaded=await loadWildlifeModels();"),
  'Optional wildlife and gull GLBs must be scheduled after worldReady, loaded sequentially, and never awaited by the campaign-startup gate.');
assert.match(smoke, /automatedVisualAcceptance: false/,
  'Visible NPC dialogue acceptance must remain with the player.'); 
assert.doesNotMatch(smoke, /npcDialogueApproach|npcDialogueVisibilityWait|__ELSN_NPC_DIALOGUE_SMOKE_RESTORE__/,
  'Startup CI must not teleport the player or approve NPC dialogue visibility.');

assert.ok(release.includes("PLAYER_TEST_DEVICE_SCALE_FACTOR: '1'") &&
  !release.includes("PLAYER_TEST_DEVICE_SCALE_FACTOR: '2.75'") &&
  smoke.includes('deviceScaleFactor: Number.isFinite(DEVICE_SCALE_FACTOR) && DEVICE_SCALE_FACTOR > 0 ? DEVICE_SCALE_FACTOR : 1') &&
  smoke.includes('mobileCssViewport: MOBILE_PROFILE'),
  'The software-renderer gameplay acceptance must cap only the CI backing surface at 1x while preserving the mobile CSS viewport and touch/Android emulation.');

assert.ok(smoke.includes('const hasSubNativeHeadroom=adaptiveBaseDpr>1.05;') &&
  smoke.includes('adaptiveMinimumDpr<=adaptiveBaseDpr+.01') &&
  smoke.includes('adaptiveMinimumDpr<adaptiveBaseDpr'),
  'Native 1x software-renderer acceptance may use a 1x adaptive floor, while higher-DPR devices must retain a real lower adaptive floor.');

console.log('Game runtime and offline Service Worker acceptance contract: PASS');
