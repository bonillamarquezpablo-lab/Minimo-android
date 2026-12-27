"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const serviceWorker = fs.readFileSync("sw.js", "utf8");
const shellMatch = serviceWorker.match(/const SHELL_FILES = \[([\s\S]*?)\];/);
const requiredMatch = serviceWorker.match(/const REQUIRED_SHELL_FILES = (\[[\s\S]*?\]);/);
assert.ok(shellMatch, "The Service Worker must declare its complete shell manifest.");
assert.ok(requiredMatch, "The Service Worker must distinguish required resources from optional entries.");

const shellFiles = JSON.parse("[" + shellMatch[1] + "]");
const requiredFiles = JSON.parse(requiredMatch[1]);
assert.ok(Array.isArray(requiredFiles) && requiredFiles.length > 0, "The required shell must not be empty.");
assert.equal(new Set(shellFiles).size, shellFiles.length, "The shell manifest must not contain duplicate requests.");
assert.equal(new Set(requiredFiles).size, requiredFiles.length, "The required shell must not contain duplicate requests.");
for (const file of requiredFiles) {
  assert.ok(shellFiles.includes(file), "Required resource is missing from SHELL_FILES: " + file);
}
const optionalFiles = shellFiles.filter(file => !requiredFiles.includes(file));
assert.ok(optionalFiles.includes("./guest.html") && optionalFiles.includes("./icon.svg"),
  "Guest entry points and the decorative icon must remain isolated as optional resources.");
for (const file of [
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./assets/runtime/el-sin-nombre-runtime-__ELSN_GAME_VERSION__.js",
  "./assets/vendor/babylon.js",
  "./assets/vendor/babylonjs.loaders.min.js",
  "./assets/vendor/meshopt_decoder.js",
  "./assets/asset-manifest.json",
  "./assets/audio/menu/winter_s_final_toll.mp3",
  "./assets/audio/gameplay/the_weight_of_empire.mp3",
  "./assets/textures/sand-color.jpg",
  "./assets/textures/sand-normal-gl.jpg",
  "./assets/textures/sand-roughness.jpg",
  "./assets/environmentSpecular.env"
]) {
  assert.ok(requiredFiles.includes(file), "A game-critical offline resource must be mandatory: " + file);
}
assert.match(serviceWorker, /await cache\.addAll\(REQUIRED_SHELL_FILES\)/,
  "All required assets must be cached atomically before a new worker can activate.");
assert.match(serviceWorker, /OPTIONAL_SHELL_FILES\.map\(async file => \{/,
  "Optional resources must be fetched independently rather than in one all-or-nothing batch.");
assert.match(serviceWorker, /await cache\.add\(file\)/);
assert.match(serviceWorker, /await self\.skipWaiting\(\)/,
  "The new worker may activate only after the required shell is cached and optional requests have settled.");

async function simulateInstall({ failRequired = false, failOptional = null } = {}) {
  const handlers = Object.create(null);
  let skipWaitingCalls = 0;
  let requiredAttempt = [];
  const optionalAttempts = [];
  const cache = {
    async addAll(files) {
      requiredAttempt = [...files];
      if (failRequired) throw new Error("simulated required-resource failure");
    },
    async add(file) {
      optionalAttempts.push(file);
      if (file === failOptional) throw new Error("simulated optional-resource failure");
    }
  };
  const sandbox = {
    self: {
      addEventListener(type, handler) { handlers[type] = handler; },
      async skipWaiting() { skipWaitingCalls += 1; }
    },
    caches: { async open() { return cache; } },
    URL,
    Response,
    fetch,
    setTimeout,
    clearTimeout,
    console: { info() {}, warn() {}, error() {} }
  };
  vm.runInNewContext(serviceWorker, sandbox, { filename: "sw.js" });
  assert.equal(typeof handlers.install, "function", "The install handler must be registered.");
  let installPromise = null;
  handlers.install({ waitUntil(promise) { installPromise = promise; } });
  assert.ok(installPromise && typeof installPromise.then === "function", "Install must bind its full cache operation to waitUntil.");
  let failure = null;
  try { await installPromise; } catch (error) { failure = error; }
  return { failure, skipWaitingCalls, requiredAttempt, optionalAttempts };
}

(async () => {
  const optionalFailure = "./guest.html";
  const resilient = await simulateInstall({ failOptional: optionalFailure });
  assert.equal(resilient.failure, null, "A failed optional guest page must not fail the game shell install.");
  assert.equal(resilient.skipWaitingCalls, 1, "The worker may activate after every required resource is cached.");
  assert.deepEqual(resilient.requiredAttempt, requiredFiles, "The atomic precache must contain only the required resource set.");
  assert.deepEqual([...resilient.optionalAttempts].sort(), [...optionalFiles].sort(),
    "Every optional resource must be attempted individually, even when one fails.");

  const requiredFailure = await simulateInstall({ failRequired: true });
  assert.ok(requiredFailure.failure, "A missing required resource must reject installation.");
  assert.equal(requiredFailure.skipWaitingCalls, 0,
    "A worker with an incomplete required shell must never call skipWaiting.");
  assert.equal(requiredFailure.optionalAttempts.length, 0,
    "Optional resources must not be cached after the required shell fails.");

  console.log("SERVICE WORKER INSTALL RESILIENCE: PASS (optional failures isolated; incomplete core cannot activate).");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
