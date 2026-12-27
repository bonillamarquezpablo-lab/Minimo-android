/* EL SIN NOMBRE — same-origin asset cache for GitHub Pages. */
const SHELL_CACHE = "el-sin-nombre-shell-__ELSN_GAME_VERSION__-telemetry1";
const ASSET_CACHE = "el-sin-nombre-assets-pending-build-__ELSN_GAME_VERSION__";
const WILDLIFE_MODEL_CACHE = "el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root";
const SHELL_FILES = ["./index.html", "./guest.html", "./guest/index.html", "./invitado/index.html", "./manifest.webmanifest", "./guest-manifest.webmanifest", "./invitado-manifest.webmanifest", "./guest-file-manifest.webmanifest", "./scripts/nordic/beach-state.js", "./scripts/nordic/coastal-interaction.js", "./scripts/nordic/navigation-suite.js", "./scripts/nordic/atmosphere-system.js", "./scripts/nordic/world-inspection.js", "./scripts/world-startup-coordinator.js", "./scripts/npc-agent-core.js", "./scripts/npc-agent-runtime.js", "./scripts/game-session-recorder.js?v=__ELSN_GAME_VERSION__-session-audit1", "./scripts/npc-village-brain-core.js?v=__ELSN_GAME_VERSION__", "./scripts/npc-village-brain-core.js", "./scripts/npc-dialogue-core.js", "./scripts/npc-dialogue-runtime.js", "./scripts/npc-dialogue.css", "./assets/runtime/el-sin-nombre-runtime-__ELSN_GAME_VERSION__.js", "./assets/asset-manifest.json",
  "./assets/cover/1797294211002.jpg", "./assets/audio/menu/winter_s_final_toll.mp3", "./assets/audio/gameplay/the_weight_of_empire.mp3", "./assets/textures/sand-color.jpg", "./assets/textures/sand-normal-gl.jpg", "./assets/textures/sand-roughness.jpg", "./assets/environmentSpecular.env", "./assets/vendor/babylon.js", "./assets/vendor/babylonjs.loaders.min.js", "./assets/vendor/meshopt_decoder.js", "./icon-192.png", "./icon-512.png", "./icon.svg"];

// A new worker must not replace a working offline shell until every game-critical
// resource is cached. Guest entry points are optional; one optional 404 must not
// cancel the cache of the rest of the shell.
const REQUIRED_SHELL_FILES = [
  "./index.html",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./scripts/nordic/beach-state.js",
  "./scripts/nordic/coastal-interaction.js",
  "./scripts/nordic/navigation-suite.js",
  "./scripts/nordic/atmosphere-system.js",
  "./scripts/nordic/world-inspection.js",
  "./scripts/world-startup-coordinator.js",
  "./scripts/npc-agent-core.js",
  "./scripts/npc-agent-runtime.js",
  "./scripts/game-session-recorder.js?v=__ELSN_GAME_VERSION__-session-audit1",
  "./scripts/npc-village-brain-core.js?v=__ELSN_GAME_VERSION__",
  "./scripts/npc-village-brain-core.js",
  "./scripts/npc-dialogue-core.js",
  "./scripts/npc-dialogue-runtime.js",
  "./scripts/npc-dialogue.css",
  "./assets/runtime/el-sin-nombre-runtime-__ELSN_GAME_VERSION__.js",
  "./assets/asset-manifest.json",
  "./assets/cover/1797294211002.jpg",
  "./assets/audio/menu/winter_s_final_toll.mp3",
  "./assets/audio/gameplay/the_weight_of_empire.mp3",
  "./assets/textures/sand-color.jpg",
  "./assets/textures/sand-normal-gl.jpg",
  "./assets/textures/sand-roughness.jpg",
  "./assets/environmentSpecular.env",
  "./assets/vendor/babylon.js",
  "./assets/vendor/babylonjs.loaders.min.js",
  "./assets/vendor/meshopt_decoder.js"
];
const OPTIONAL_SHELL_FILES = SHELL_FILES.filter(file => !REQUIRED_SHELL_FILES.includes(file));

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(async cache => {
      // Atomic core precache: if a required game asset is missing, installation fails
      // and the previous active worker remains in control instead of activating a
      // knowingly incomplete offline shell.
      await cache.addAll(REQUIRED_SHELL_FILES);

      // Optional entry points are isolated one by one. A missing guest page or icon
      // must not roll back the cache of the game, its runtime, audio or textures.
      await Promise.all(OPTIONAL_SHELL_FILES.map(async file => {
        try {
          await cache.add(file);
        } catch (error) {
          console.info("Optional shell resource deferred:", file, error);
        }
      }));

      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => ![SHELL_CACHE, ASSET_CACHE, WILDLIFE_MODEL_CACHE].includes(key))
        .filter(key => key.startsWith("el-sin-nombre-"))
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

function isInvalidVikingGlbResponse(response, request) {
  if (!response) return true;
  const requestedUrl = new URL(request.url);
  // Every GLB must remain a same-resource binary response: never cache HTML, redirects,
  // cross-origin SSO pages, or an unrelated URL under a model filename.
  if (!/\.glb$/i.test(requestedUrl.pathname)) return false;
  let responseUrl;
  try {
    responseUrl = new URL(response.url || request.url);
  } catch (_) {
    return true;
  }
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  // A CDN/SSO/proxy can return an HTML 200 or redirect at a GLB URL.
  // Never store or reuse that response as a model.
  const isBinaryGlb = contentType.includes("model/gltf-binary") ||
    contentType.includes("application/octet-stream") ||
    contentType.includes("binary/octet-stream");
  return response.type === "opaque" || response.redirected ||
    responseUrl.origin !== requestedUrl.origin ||
    responseUrl.pathname !== requestedUrl.pathname ||
    contentType.includes("text/html") || !isBinaryGlb;
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    // Keep a known-good cached copy when the server returns an HTTP error.
    if (response && (response.ok || response.type === "opaque")) {
      if (!isInvalidVikingGlbResponse(response, request)) {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    }
    const cached = await cache.match(request);
    return cached || response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached && !isInvalidVikingGlbResponse(cached, request)) return cached;
    throw error;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  let cached = await cache.match(request);
  // Elimina respuestas SSO/HTML antiguas que se guardaron por error como un GLB.
  if (cached && isInvalidVikingGlbResponse(cached, request)) {
    await cache.delete(request);
    cached = null;
  }
  // No volver a descargar modelos grandes cuando ya están guardados en esta versión.
  if (cached) return cached;
  return networkFirst(request, cacheName);
}

async function isValidGameNavigation(response) {
  if (!response || !response.ok) return false;
  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("text/html")) return false;
  try {
    const html = await response.clone().text();
    return /<meta\s+name=["']el-sin-nombre-build["']\s+content=["']\d+\.\d+\.\d+["']/i.test(html) &&
      /id=["']renderCanvas["']/i.test(html) &&
      /id=["']loading["']/i.test(html);
  } catch (_) {
    return false;
  }
}

async function getVerifiedCachedNavigation(cache, request, fallback) {
  const exact = await cache.match(request);
  if (exact && await isValidGameNavigation(exact)) return exact;
  if (exact) await cache.delete(request);
  const entry = await cache.match(fallback);
  if (entry && await isValidGameNavigation(entry)) return entry;
  if (entry) await cache.delete(fallback);
  return null;
}

const NAVIGATION_RECOVERY_HTML = `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>EL SIN NOMBRE · Recuperación</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#101b1d;color:#f2e7d1;font:16px system-ui;text-align:center">
<main style="max-width:34rem;padding:2rem"><h1 style="color:#e0bd78">No se pudo validar la copia local</h1>
<p>La versión guardada no parece una página de juego válida y tampoco se ha podido descargar una versión nueva.</p>
<p>Conéctate a Internet y vuelve a intentarlo. La partida guardada no se ha borrado.</p>
<button onclick="location.reload()" style="padding:.8rem 1.2rem;background:#94602e;color:white;border:1px solid #d8ad68;border-radius:8px;font-weight:800">VOLVER A INTENTAR</button></main></body></html>`;

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // The Inspector Center is a separate static site, not a game route.
  // Let GitHub Pages serve its own inspector/index.html instead of falling back
  // to the game shell when the game-specific navigation validator rejects it.
  const inspectorPath = new URL("./inspector/", self.registration.scope).pathname;
  const inspectorRoot = inspectorPath.replace(/\/+$/, "");
  if (url.pathname === inspectorRoot || url.pathname.startsWith(inspectorPath)) return;

  if (request.mode === "navigate") {
    const guestFilePath = url.pathname.endsWith("/guest.html");
    const guestPath = /\/(?:guest|invitado)(?:\/|\/index\.html)?$/.test(url.pathname);
    const invitePath = /\/invitado(?:\/|\/index\.html)?$/.test(url.pathname);
    const fallback = guestFilePath ? "./guest.html" : (guestPath ? (invitePath ? "./invitado/index.html" : "./guest/index.html") : "./index.html");
    // Network first: never launch a saved shell before checking for a fresh valid build.
    // A bounded timeout prevents a broken or unreachable network from blocking forever.
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const fresh = await fetch(request, { cache: "no-store", signal: controller.signal });
        if (!await isValidGameNavigation(fresh)) throw new Error("Fresh game shell failed structural validation");
        await cache.put(request, fresh.clone()).catch(error => console.info("Shell cache update deferred:", error));
        return fresh;
      } catch (error) {
        const cached = await getVerifiedCachedNavigation(cache, request, fallback);
        if (cached) {
          console.info("Network unavailable; using a structurally validated offline shell:", error);
          return cached;
        }
        return new Response(NAVIGATION_RECOVERY_HTML, {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
        });
      } finally {
        clearTimeout(timeout);
      }
    })());
    return;
  }

  // The Nordic simulation modules are part of the offline game shell, not generic media assets.
  // Serve them from the shell cache first so a cached game never boots without its runtime APIs.
  if (url.pathname.includes("/scripts/nordic/") || url.pathname.endsWith("/scripts/world-startup-coordinator.js") || url.pathname.endsWith("/scripts/npc-agent-core.js") || url.pathname.endsWith("/scripts/npc-agent-runtime.js") || url.pathname.endsWith("/scripts/game-session-recorder.js") || url.pathname.endsWith("/scripts/npc-village-brain-core.js") || url.pathname.endsWith("/scripts/npc-dialogue-core.js") || url.pathname.endsWith("/scripts/npc-dialogue-runtime.js") || url.pathname.endsWith("/scripts/npc-dialogue.css")) {
    event.respondWith(networkFirst(request, SHELL_CACHE).catch(() => Response.error()));
    return;
  }

  // Core Babylon runtime must be installed with the shell: the first page load is not yet SW-controlled,
  // so caching it only on fetch would leave an offline reload without the engine.
  if (url.pathname.endsWith("/assets/vendor/babylon.js") || url.pathname.endsWith("/assets/vendor/babylonjs.loaders.min.js") || url.pathname.endsWith("/assets/vendor/meshopt_decoder.js")) {
    event.respondWith(cacheFirst(request, SHELL_CACHE).catch(() => Response.error()));
    return;
  }

  // The build-generated main runtime is precached in SHELL_CACHE (not ASSET_CACHE).
  // Route it before the generic /assets/ handler so an offline shell can execute its game code.
  if (url.pathname.includes("/assets/runtime/")) {
    event.respondWith(cacheFirst(request, SHELL_CACHE).catch(() => Response.error()));
    return;
  }

  // Offline startup also needs the generated manifest and the two soundtrack files.
  // They are precached with the shell so a first offline launch does not depend on a prior audio play.
  // The cover is already part of REQUIRED_SHELL_FILES. Serve it from that same
  // cache explicitly; the generic /assets/ route below uses ASSET_CACHE instead.
  if (url.pathname.endsWith("/assets/cover/1797294211002.jpg")) {
    event.respondWith(cacheFirst(request, SHELL_CACHE).catch(() => Response.error()));
    return;
  }

  if (url.pathname.endsWith("/assets/asset-manifest.json") ||
      url.pathname.endsWith("/assets/audio/menu/winter_s_final_toll.mp3") ||
      url.pathname.endsWith("/assets/audio/gameplay/the_weight_of_empire.mp3") ||
      url.pathname.endsWith("/assets/textures/sand-color.jpg") ||
      url.pathname.endsWith("/assets/textures/sand-normal-gl.jpg") ||
      url.pathname.endsWith("/assets/textures/sand-roughness.jpg") ||
      url.pathname.endsWith("/assets/environmentSpecular.env")) {
    event.respondWith(cacheFirst(request, SHELL_CACHE).catch(() => Response.error()));
    return;
  }

  if (url.pathname.includes("/assets/")) {
    event.respondWith(cacheFirst(request, ASSET_CACHE).catch(() => Response.error()));
    return;
  }

  if (url.pathname.endsWith("/manifest.webmanifest") || url.pathname.endsWith("/guest-manifest.webmanifest") || url.pathname.endsWith("/invitado-manifest.webmanifest") || url.pathname.endsWith("/guest-file-manifest.webmanifest") || url.pathname.endsWith("/icon.svg") || url.pathname.endsWith("/icon-192.png") || url.pathname.endsWith("/icon-512.png")) {
    event.respondWith(cacheFirst(request, SHELL_CACHE).catch(() => Response.error()));
  }
});
