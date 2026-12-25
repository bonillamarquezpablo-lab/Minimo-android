import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium } from 'playwright';
import startupReadiness from './startup-readiness-core.cjs';

const { isCompletedStartupSnapshot } = startupReadiness;

const BASE_URL = process.env.PLAYER_TEST_URL || 'http://127.0.0.1:4174/';
const MOBILE_PROFILE = process.env.PLAYER_TEST_MOBILE === '1';
// Preserve the Android CSS viewport/touch profile while bounding only CI SwiftShader's
// backing surface. This override never changes the shipped game's graphics settings.
const DEVICE_SCALE_FACTOR = Number(process.env.PLAYER_TEST_DEVICE_SCALE_FACTOR || (MOBILE_PROFILE ? 2.75 : 1));
const SKIP_WARM_ONLINE_RESTART = process.env.PLAYER_TEST_SKIP_WARM_ONLINE_RESTART === '1';
const OUT = path.resolve(process.env.PLAYER_TEST_ARTIFACT_DIR || 'artifacts/player-startup');
const startedAt = performance.now();
// On mobile the real game can occupy the main thread for several seconds while bootEngine builds the first scene.
// The input handler may already have fired; give Chromium time to resume and evaluate the queued assertion.
const IDENTITY_START_WAIT_MS = 45000;
// The game may spend several minutes constructing the first world before its separate 10-minute shader/readiness gate begins.
// Keep the smoke bounded, but do not abort at 4 minutes while the supported scene-warmup barrier is still running.
const STARTUP_RESTART_TIMEOUT_MS = 900000;
// SwiftShader may take longer than a physical GPU to compile and draw the first complete world frame.
const STARTUP_PRESENTATION_TIMEOUT_MS = 60000;
const manifest = {
  schema: 1,
  capturedAt: new Date().toISOString(),
  url: BASE_URL + '?playertest=1&debug=1&test=1&preserveDrawingBuffer=0',
  renderer: null,
  runnerWebglPreflight: null,
  engineWebglContextReuse: null,
  mobileCssViewport: MOBILE_PROFILE,
  deviceScaleFactor: Number.isFinite(DEVICE_SCALE_FACTOR) ? DEVICE_SCALE_FACTOR : 1,
  navigationMs: null,
  helperReadyMs: null,
  firstAttemptMs: null,
  retryMs: null,
  identityPreferencePersisted: null,
  cachedIdentityPreferencePersisted: null,
  cachedStartupWaitDiagnostic: null,
  serviceWorkerBeforeOfflineReload: null,
  serviceWorkerAfterOfflineReload: null,
  offlineReload: null,
  worldUpdateWaitMs: null,
  worldUpdateWaitDiagnostic: null,
  startupPresentationDiagnostic: null,
  totalMs: null,
  initialState: null,
  finalState: null,
  glbResponses: [],
  glbFailures: [],
  requestFailures: [],
  consoleErrors: [],
  pageErrors: [],
  failure: null
};

async function withCaptureTimeout(promise, timeoutMs, label) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + ' exceeded ' + timeoutMs + ' ms')), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function captureGameCameraEvidence(page, file, label) {
  const attempts = [];
  const isValidPng = bytes => Buffer.isBuffer(bytes) && bytes.length > 1000 &&
    bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
    bytes.length >= 24 && bytes.readUInt32BE(16) >= 320 && bytes.readUInt32BE(20) >= 480;
  const save = async (bytes, method) => {
    if (!isValidPng(bytes)) return null;
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    const output = path.join(OUT, file);
    await fs.promises.writeFile(output, bytes);
    return { file, captured: true, method, bytes: bytes.length, width, height, attempts };
  };

  const canvasReadbackAvailable = await page.evaluate(() =>
    window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__?.getContextAttributes?.()?.preserveDrawingBuffer === true);
  if (!canvasReadbackAvailable) {
    attempts.push({ method: 'babylon-game-canvas-readback', skipped: true,
      reason: 'runner context does not preserve the drawing buffer; use compositor capture' });
  }

  // Prefer Babylon's own test-only readback. It captures the current gameplay
  // camera without Playwright's font/compositor wait and does not change the scene.
  for (let attempt = 1; attempt <= 3 && canvasReadbackAvailable; attempt++) {
    try {
      const dataUrl = await withCaptureTimeout(page.evaluate(() => {
        const api = window.__ELSN_TEST__;
        if (!api || typeof api.render !== 'function' || typeof api.captureCanvas !== 'function') {
          throw new Error('El juego no expuso el canal de captura del canvas en modo test.');
        }
        // Read the most recently presented gameplay frame. Forcing scene.render()
        // here duplicates the full world render on an already busy headless renderer
        // and can block the main thread long enough to stall every screenshot channel.
        // The test-only engine preserves the drawing buffer for this exact readback.
        return api.captureCanvas();
      }), 15000, label + ' Babylon canvas readback');
      const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl || '');
      if (match) {
        const bytes = Buffer.from(match[1], 'base64');
        const result = await save(bytes, 'babylon-game-canvas-readback');
        if (result) return result;
        attempts.push({ attempt, method: 'babylon-game-canvas-readback', success: false, bytes: bytes.length });
      } else {
        attempts.push({ attempt, method: 'babylon-game-canvas-readback', success: false, reason: 'invalid-data-url' });
      }
    } catch (error) {
      attempts.push({ attempt, method: 'babylon-game-canvas-readback', success: false, error: String(error?.message || error).slice(0, 240) });
    }
    await page.waitForTimeout(100 * attempt).catch(() => {});
  }

  // Independent Chromium compositor fallback. Unlike page.screenshot(), CDP does
  // not wait for document fonts and has its own bounded timeout.
  let session = null;
  try {
    session = await page.context().newCDPSession(page);
    const shot = await withCaptureTimeout(session.send('Page.captureScreenshot', {
      format: 'png', fromSurface: true, captureBeyondViewport: false, optimizeForSpeed: true
    }), 15000, label + ' CDP screenshot');
    const result = await save(Buffer.from(shot.data || '', 'base64'), 'chromium-cdp-composited-frame');
    if (result) return result;
    attempts.push({ method: 'chromium-cdp-composited-frame', success: false, reason: 'invalid-png' });
  } catch (error) {
    attempts.push({ method: 'chromium-cdp-composited-frame', success: false, error: String(error?.message || error).slice(0, 240) });
  } finally {
    if (session) {
      try { await session.detach(); } catch (_) {}
    }
  }

  // Last resort: a canvas-only Playwright capture, not a full-page screenshot.
  try {
    const bytes = await page.locator('#renderCanvas').screenshot({ timeout: 15000, animations: 'disabled' });
    const result = await save(bytes, 'playwright-render-canvas');
    if (result) return result;
    attempts.push({ method: 'playwright-render-canvas', success: false, reason: 'invalid-png' });
  } catch (error) {
    attempts.push({ method: 'playwright-render-canvas', success: false, error: String(error?.message || error).slice(0, 240) });
  }

  throw new Error('No se pudo conservar una captura PNG de la cámara real del juego (' + label + '): ' + JSON.stringify(attempts));
}


async function readStartupSnapshot(page) {
  return page.evaluate(() => {
    const safe=(fn,fallback=null)=>{try{return fn();}catch(_){return fallback;}};
    const babylon=window.BABYLON||null;
    const scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||babylon?.EngineStore?.LastCreatedScene||null;
    const roots=scene?(scene.transformNodes||[]).filter(node=>
      /^(?:WildlifeActor_(?:deer|stag|wolf)_\d+|RealSeagullActor_\d+)$/.test(String(node?.name||''))&&!node.isDisposed?.()
    ):[];
    const world=typeof window.getGameWorldInspectionSnapshot==='function'
      ?safe(()=>window.getGameWorldInspectionSnapshot({includeMeshes:false,maxActors:100}),null):null;
    const visualActors=typeof window.getGameVisualActorDiagnostics==='function'?safe(()=>window.getGameVisualActorDiagnostics(),null):null;
    const progress={
      percent:document.getElementById('elsnStartupProgressPercent')?.textContent||
        document.getElementById('loadProgressLabel')?.textContent||null,
      stage:document.getElementById('elsnStartupProgressStage')?.textContent||null,
      action:document.getElementById('elsnStartupProgressAction')?.textContent||
        document.getElementById('loadText')?.textContent||null,
      elapsed:document.getElementById('elsnStartupProgressElapsed')?.textContent||null,
      trackWidth:document.getElementById('loadProgressBar')?.style.width||
        document.getElementById('loadingProgress')?.style.width||null,
      help:document.getElementById('loadHelp')?.textContent||null
    };
    const summarizeActors=inventory=>({
      count:Number(inventory?.count)||0,
      returned:(inventory?.returned||[]).map(actor=>({
        name:actor?.name||null,kind:actor?.kind||null,meshCount:actor?.meshCount??null,
        visibleMeshCount:actor?.visibleMeshCount??null,
        boneCount:actor?.totalBones??actor?.skeletons?.reduce?.((sum,item)=>sum+(Number(item?.boneCount)||0),0)??null,
        animationGroups:actor?.animationGroups?.map(group=>({name:group.name,playing:group.playing,targetedAnimations:group.targetedAnimations}))||[],
        textures:actor?.textureReadiness||null,flightRig:actor?.flightRig||null
      }))
    });
    return {
      bodyClass:document.body.className,
      bootFailed:document.body.classList.contains('boot-failed'),
      booting:document.body.classList.contains('booting'),
      introOpen:document.body.classList.contains('intro-open'),
      introVisible:!!document.getElementById('intro')&&document.getElementById('intro').classList.contains('open')&&document.getElementById('intro').getAttribute('aria-hidden')!=='true',
      gameRunning:document.body.classList.contains('game-running'),
      loadingVisible:!!document.getElementById('loading')&&getComputedStyle(document.getElementById('loading')).display!=='none',
      loadingText:document.getElementById('loadText')?.textContent||document.querySelector('#loading')?.textContent||null,
      loadingHelp:progress.help,progress,
      recorder:window.__elSinNombreStartupSmoke||null,
        modelPrefetch:window.__ELSN_STARTUP_MODEL_PREFETCH__||null,
      npcStartupTrace:window.__ELSN_NPC_STARTUP_TRACE__||null,
      startupHandoff:window.__ELSN_STARTUP_HANDOFF__||null,
      worldStartupCoordinator:safe(()=>window.ELSNWorldStartupCoordinator?.snapshot?.(),null),
      spatialBuild:window.__ELSN_SPATIAL_BUILD_PROGRESS__||null,
      spatialSelection:window.__ELSN_SPATIAL_SELECTION__||null,
      visualActors,
      player:window.__ELSN_PLAYER_STARTUP_SMOKE__?.state?.()||null,
      resourceGate:window.__ELSN_STARTUP_RESOURCE_GATE__||null,
      scene:scene?{
        available:true,meshCount:scene.meshes?.length||0,transformNodeCount:scene.transformNodes?.length||0,
        materialCount:scene.materials?.length||0,textureCount:scene.textures?.length||0,
        pendingTextures:(scene.textures||[]).filter(texture=>safe(()=>texture.isReady?.(),false)===false).length,
        animationGroupCount:scene.animationGroups?.length||0,
        playingAnimationGroups:(scene.animationGroups||[]).filter(group=>group?.isPlaying).length,
        waitingItems:safe(()=>scene.getWaitingItemsCount?.(),null),
        fps:safe(()=>scene.getEngine?.().getFps?.(),null)
      }:{available:false},
      fauna:{
        readiness:safe(()=>window.__ELSN_WILDLIFE_DIAGNOSTICS__?.getSnapshot?.(),null),
        actorRoots:roots.map(root=>({
          name:String(root.name||''),enabled:safe(()=>root.isEnabled?.(),null),
          position:root.position?{x:root.position.x,y:root.position.y,z:root.position.z}:null,
          meshCount:safe(()=>root.getChildMeshes?.(false)?.length,0)
        })),
        landInventory:summarizeActors(world?.actors?.wildlife),
        birdInventory:summarizeActors(world?.actors?.ambientBirds)
      },
      wildlifeStartupTrace:safe(()=>window.__ELSN_WILDLIFE_STARTUP_TRACE__||null),
      glbTimings:safe(()=>window.__elSinNombreGlbTimings||null),
      sceneWarmup:window.__elSinNombreStartupSceneWarmup||null,
      startupSceneReadiness:window.__ELSN_STARTUP_SCENE_READINESS__||null,
      startupShaderReadiness:window.__ELSN_STARTUP_SHADER_READINESS__||null,
      startupShaderCompilation:window.__ELSN_STARTUP_SHADER_COMPILATION_PROGRESS__||null,
      coastWarmup:window.__ELSN_INITIAL_COAST_WARMUP__||null,
      activeCoastReady:window.__ELSN_ACTIVE_COASTAL_ISLAND_READY__||null,
      backgroundModels:window.__elSinNombreBackgroundModelTasks||null,
      optionalNpcModels:window.__ELSN_OPTIONAL_NPC_MODELS__||null,
      newCampaignPrepared:window.__ELSN_NEW_CAMPAIGN_READY__===true,
      startupFpsGate:window.__ELSN_STARTUP_FPS_GATE__||null,
      shaderWarmup:window.__ELSN_STARTUP_SHADER_READINESS__||null,
      serviceWorker:{
        controlled:!!navigator.serviceWorker?.controller,
        state:navigator.serviceWorker?.controller?.state||null
      }
    };
  });
}

async function waitForWorldReadyWithRecovery(page, phase) {
  const startedAt = performance.now();
  try {
    await page.waitForFunction(() =>
      window.__elSinNombreStartupSmoke?.worldReady === true ||
      document.body.classList.contains('boot-failed'),
    undefined, { timeout: STARTUP_RESTART_TIMEOUT_MS, polling: 250 });
    const bootFailed = await page.evaluate(() => document.body.classList.contains('boot-failed')).catch(() => false);
    if (bootFailed) {
      const snapshot = await readStartupSnapshot(page);
      return { recoveredAfterWaitTimeout: false, bootFailed: true, waitTimeoutMs: STARTUP_RESTART_TIMEOUT_MS,
        elapsedMs: Number((performance.now() - startedAt).toFixed(1)), snapshot };
    }
    return { recoveredAfterWaitTimeout: false, bootFailed: false, waitTimeoutMs: STARTUP_RESTART_TIMEOUT_MS,
      elapsedMs: Number((performance.now() - startedAt).toFixed(1)), snapshot: null };
  } catch (error) {
    const snapshot = await readStartupSnapshot(page);
    if (isCompletedStartupSnapshot(snapshot)) {
      return { recoveredAfterWaitTimeout: true, waitTimeoutMs: STARTUP_RESTART_TIMEOUT_MS,
        elapsedMs: Number((performance.now() - startedAt).toFixed(1)),
        waitError: String(error?.message || error), snapshot };
    }
    throw new Error(phase + ' no alcanzó un estado de arranque completo dentro de ' +
      STARTUP_RESTART_TIMEOUT_MS + ' ms. Estado: ' + JSON.stringify(snapshot) +
      ' · ' + String(error?.message || error));
  }
}

async function waitForStartupPresentation(page, phase) {
  const startedAt=performance.now();
  await page.waitForFunction(()=>{
    const intro=document.getElementById('intro');
    const loading=document.getElementById('loading');
    return document.body.classList.contains('intro-open') &&
      !document.body.classList.contains('booting') &&
      !document.body.classList.contains('boot-failed') &&
      !!intro && intro.classList.contains('open') &&
      intro.getAttribute('aria-hidden')==='false' &&
      (!loading || getComputedStyle(loading).display==='none');
  },undefined,{timeout:STARTUP_PRESENTATION_TIMEOUT_MS,polling:100});
  const state=await page.evaluate(()=>({
    bodyClass:document.body.className,
    introOpen:document.body.classList.contains('intro-open'),
    introVisible:!!document.getElementById('intro')&&document.getElementById('intro').classList.contains('open')&&document.getElementById('intro').getAttribute('aria-hidden')==='false',
    loadingVisible:!!document.getElementById('loading')&&getComputedStyle(document.getElementById('loading')).display!=='none',
    booting:document.body.classList.contains('booting'),
    bootFailed:document.body.classList.contains('boot-failed')
  }));
  assert.equal(state.booting,false,phase+' dejó el body en booting después de la barrera de recursos: '+JSON.stringify(state));
  assert.equal(state.bootFailed,false,phase+' terminó en boot-failed: '+JSON.stringify(state));
  assert.equal(state.introOpen,true,phase+' no mostró el selector real de campaña: '+JSON.stringify(state));
  assert.equal(state.introVisible,true,phase+' mantiene oculto el selector de campaña: '+JSON.stringify(state));
  assert.equal(state.loadingVisible,false,phase+' conserva la pantalla de carga después de iniciar: '+JSON.stringify(state));
  return {elapsedMs:Number((performance.now()-startedAt).toFixed(1)),...state};
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let browser = null;
  try {
    browser = await chromium.launch({
      headless: true,
      timeout: 60000,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader-webgl',
        '--enable-unsafe-swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--ignore-certificate-errors',
        '--allow-insecure-localhost',
        '--disable-dev-shm-usage'
      ]
    });
    const context = await browser.newContext({
      viewport: MOBILE_PROFILE ? { width: 393, height: 873 } : { width: 960, height: 540 },
      deviceScaleFactor: Number.isFinite(DEVICE_SCALE_FACTOR) && DEVICE_SCALE_FACTOR > 0 ? DEVICE_SCALE_FACTOR : 1,
      ...(MOBILE_PROFILE ? {
        isMobile: true,
        hasTouch: true,
        userAgent: 'Mozilla/5.0 (Linux; Android 12; 2201123G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
      } : {}),
      ignoreHTTPSErrors: true
    });
    await context.addInitScript(() => {
      const navigatorPrototype=Object.getPrototypeOf(navigator);
      Object.defineProperty(navigatorPrototype,'deviceMemory',{configurable:true,get:()=>12});
      Object.defineProperty(navigatorPrototype,'hardwareConcurrency',{configurable:true,get:()=>8});
    });
    manifest.deviceProfile = MOBILE_PROFILE
      ? { name: 'Xiaomi 12X emulation', viewport: '393x873 CSS px', deviceScaleFactor: 2.75, userAgent: 'Android 12 / 2201123G' }
      : { name: 'Desktop Chromium', viewport: '960x540 CSS px', deviceScaleFactor: 1 };
    let page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.setDefaultNavigationTimeout(90000);
    const requests = new Map();
    const attachPageDiagnostics = target => {
      target.on('request', request => {
        if (/\.glb(?:$|[?#])/i.test(request.url())) requests.set(request, performance.now());
      });
      target.on('response', response => {
        if (/\.glb(?:$|[?#])/i.test(response.url())) {
          const request = response.request();
          const begin = requests.get(request);
          manifest.glbResponses.push({
            url: response.url(),
            status: response.status(),
            durationMs: begin === undefined ? null : Number((performance.now() - begin).toFixed(1))
          });
        }
      });
      target.on('requestfailed', request => {
        manifest.requestFailures.push({url:request.url(),failure:request.failure()?.errorText||'unknown request failure',at:Number(performance.now().toFixed(1))});
        if (/\.glb(?:$|[?#])/i.test(request.url())) {
          manifest.glbFailures.push({
            url: request.url(),
            failure: request.failure()?.errorText || 'unknown request failure'
          });
        }
      });
      target.on('pageerror', error => manifest.pageErrors.push(String(error && error.stack || error)));
      target.on('console', message => {
        if (message.type() === 'error') manifest.consoleErrors.push(message.text());
      });
    };
    attachPageDiagnostics(page);

    let stepStartedAt = performance.now();
    await page.goto(BASE_URL + '?playertest=1&debug=1&profile=1&test=1&preserveDrawingBuffer=0', {
      waitUntil: 'domcontentloaded',
      timeout: 90000
    });
    manifest.navigationMs = Number((performance.now() - stepStartedAt).toFixed(1));
    manifest.runnerWebglPreflight = await page.evaluate(() => {
      const canvas=document.getElementById('renderCanvas');
      if(!canvas)return{available:false,reason:'renderCanvas missing before startup'};
      const options={alpha:true,antialias:true,depth:true,stencil:true,preserveDrawingBuffer:new URLSearchParams(location.search).get('preserveDrawingBuffer')!=='0',powerPreference:'high-performance',failIfMajorPerformanceCaveat:false};
      let context=null,kind=null;
      try{context=canvas.getContext('webgl2',options);if(context)kind='webgl2';}catch(error){return{available:false,reason:'webgl2 context creation threw: '+String(error?.message||error)};}
      if(!context){try{context=canvas.getContext('webgl',options);if(context)kind='webgl';}catch(error){return{available:false,reason:'webgl context creation threw: '+String(error?.message||error)};}}
      if(!context)return{available:false,reason:'Chromium returned null for WebGL2 and WebGL on renderCanvas'};
      window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__=context;
      const contextEvents={lost:0,restored:0,lastLostAtMs:null,lastRestoredAtMs:null};
      canvas.addEventListener('webglcontextlost',()=>{contextEvents.lost++;contextEvents.lastLostAtMs=Number(performance.now().toFixed(1));},false);
      canvas.addEventListener('webglcontextrestored',()=>{contextEvents.restored++;contextEvents.lastRestoredAtMs=Number(performance.now().toFixed(1));},false);
      window.__ELSN_SMOKE_WEBGL_CONTEXT_EVENTS__=contextEvents;
      const extension=context.getExtension('WEBGL_debug_renderer_info');
      return{available:true,kind,attributes:context.getContextAttributes(),renderer:extension?String(context.getParameter(extension.UNMASKED_RENDERER_WEBGL)):String(context.getParameter(context.RENDERER)),version:String(context.getParameter(context.VERSION))};
    });
    assert.ok(manifest.runnerWebglPreflight.available,
      'Fallo del runner: Chromium no pudo crear WebGL en renderCanvas antes de iniciar el juego: '+JSON.stringify(manifest.runnerWebglPreflight));

    // Follow the real first-run/returning-player flow. Returning players already have
    // an identity and the game moves directly from the profile selector into booting;
    // first-run players see the identity dialog and must explicitly continue without a name.
    stepStartedAt = performance.now();
    const audioGate = page.locator('#audioGateStart');
    if (await audioGate.isVisible().catch(() => false)) await audioGate.click({ timeout: 30000 });
    await page.locator('#chooseQuality').waitFor({ state: 'visible', timeout: 60000 });
    await page.locator('#chooseQuality').click();

    const readPreflightState = () => page.evaluate(() => {
      const identity = document.getElementById('identitySetup');
      const mode = document.getElementById('modeSelect');
      const loading = document.getElementById('loading');
      const continueButton = document.getElementById('continueUnnamed');
      const visible = element => !!element &&
        getComputedStyle(element).display !== 'none' &&
        getComputedStyle(element).visibility !== 'hidden';
      return {
        bodyClass: document.body.className,
        identityAriaHidden: identity?.getAttribute('aria-hidden') ?? null,
        identityVisible: visible(identity) && identity?.getAttribute('aria-hidden') !== 'true',
        continueUnnamedVisible: visible(continueButton),
        modeAriaHidden: mode?.getAttribute('aria-hidden') ?? null,
        booting: document.body.classList.contains('booting'),
        bootFailed: document.body.classList.contains('boot-failed'),
        loadingVisible: visible(loading),
        identityStored: localStorage.getItem('el-sin-nombre-identity-main-v1') !== null,
        legacyCampaignStored: localStorage.getItem('el-sin-nombre-campaign-v1') !== null
      };
    });

    try {
      await page.waitForFunction(() => {
        const identity = document.getElementById('identitySetup');
        const loading = document.getElementById('loading');
        const identityVisible = !!identity &&
          identity.getAttribute('aria-hidden') !== 'true' &&
          getComputedStyle(identity).display !== 'none';
        const booting = document.body.classList.contains('booting') ||
          (!!loading && getComputedStyle(loading).display !== 'none');
        return identityVisible || booting || document.body.classList.contains('boot-failed');
      }, undefined, { timeout: 15000, polling: 50 });
    } catch (error) {
      const diagnostics = await readPreflightState();
      await fs.promises.writeFile(path.join(OUT, 'preflight-dom.html'), await page.content());
      await page.screenshot({ path: path.join(OUT, 'preflight-failure.png'), fullPage: true }).catch(() => {});
      throw new Error('El selector de perfil no pasó a identidad ni al arranque. Estado: ' +
        JSON.stringify(diagnostics) + ' · ' + String(error?.message || error));
    }

    const preflightState = await readPreflightState();
    manifest.preflightState = preflightState;
    if (preflightState.bootFailed) {
      throw new Error('El juego marcó boot-failed antes de iniciar el motor: ' +
        JSON.stringify(preflightState));
    }
    if (preflightState.identityVisible && preflightState.continueUnnamedVisible) {
      await page.locator('#continueUnnamed').click({ timeout: 15000 });
      manifest.identityFlow = 'first-run-anonymous';
      try {
        await page.waitForFunction(() => Number(window.__ELSN_IDENTITY_START_COUNT || 0) > 0 ||
          document.body.classList.contains('booting') || document.body.classList.contains('boot-failed'),
          undefined, { timeout: IDENTITY_START_WAIT_MS, polling: 25 });
      } catch (error) {
        const clickDiagnostics = await page.evaluate(() => {
          const button = document.getElementById('continueUnnamed');
          const style = button ? getComputedStyle(button) : null;
          return {
            bodyClass: document.body.className,
            identityStartCount: window.__ELSN_IDENTITY_START_COUNT || 0,
            identityStartAt: window.__ELSN_IDENTITY_START_AT || null,
            buttonExists: !!button,
            buttonDisabled: button ? !!button.disabled : null,
            buttonHtml: button ? button.outerHTML : null,
            pointerEvents: style ? style.pointerEvents : null,
            visibility: style ? style.visibility : null,
            display: style ? style.display : null,
            activeElement: document.activeElement ? document.activeElement.id : null,
            duplicateContinueIds: document.querySelectorAll('#continueUnnamed').length
          };
        });
        manifest.identityClickDiagnostics = clickDiagnostics;
        await fs.promises.writeFile(path.join(OUT, 'preflight-dom.html'), await page.content());
        await page.screenshot({ path: path.join(OUT, 'identity-click-failure.png'), fullPage: true }).catch(() => {});
        throw new Error('El botón de inicio no ejecutó beginLoadingWithIdentity. Diagnóstico: ' +
          JSON.stringify(clickDiagnostics) + ' · ' + String(error?.message || error));
      }
      manifest.identityStartCount = await page.evaluate(() => window.__ELSN_IDENTITY_START_COUNT || 0);
    } else if (preflightState.booting) {
      manifest.identityFlow = 'returning-player-auto-boot';
    } else {
      await fs.promises.writeFile(path.join(OUT, 'preflight-dom.html'), await page.content());
      throw new Error('El estado del preflight no coincide con primera partida ni retorno: ' +
        JSON.stringify(preflightState));
    }

    // Do not wait for a CSS class here: the game intentionally performs blocking scene setup
    // after bootEngine() and may occupy the main thread while creating the first world frame.
    // The identity-start counter proves the input handler ran; the next wait observes the actual
    // startup recorder or an explicit boot-failed state, including browser-side long stalls.
    manifest.identityStartCount = await page.evaluate(() => window.__ELSN_IDENTITY_START_COUNT || 0);
    // Preserve a real viewport capture of the redesigned loading HUD for CI review.
    // Screenshot failure is diagnostic-only: it must never block the gameplay acceptance gate.
    try {
      await page.locator('#elsnStartupProgressPanel .elsn-sp-content').waitFor({ state: 'visible', timeout: 8000 });
      await page.screenshot({
        path: path.join(OUT, 'loading-screen-layout.png'),
        fullPage: false,
        timeout: 4000,
        animations: 'disabled'
      });
      manifest.loadingScreenLayoutCapture = 'captured';
    } catch (captureError) {
      manifest.loadingScreenLayoutCaptureWarning = String(captureError?.message || captureError);
    }
    manifest.menuFlowMs = Number((performance.now() - stepStartedAt).toFixed(1));

    stepStartedAt = performance.now();
    // No convertir un fallo de arranque en una espera opaca de 90 s.
    // El boot-failed y el recorder global contienen el recurso/etapa que detuvo el juego.
    await page.waitForFunction(() => !!window.__ELSN_PLAYER_STARTUP_SMOKE__ ||
      document.body.classList.contains('boot-failed'), undefined, {
      timeout: 180000,
      polling: 250
    }).catch(async error => {
      const diagnostics = await page.evaluate(() => ({
        bodyClass: document.body.className,
        progress: document.querySelector('#loadingProgress')?.style.width || null,
        loadText: document.querySelector('#loadText')?.textContent || null,
        loadHelp: document.querySelector('#loadHelp')?.textContent || null,
        recorder: window.__elSinNombreStartupSmoke || null
      }));
      throw new Error('El arranque no registró el helper ni mostró el panel de error: ' +
        JSON.stringify(diagnostics) + ' · ' + String(error?.message || error));
    });
    const bootstrap = await page.evaluate(() => ({
      helperReady: !!window.__ELSN_PLAYER_STARTUP_SMOKE__,
      bootFailed: document.body.classList.contains('boot-failed'),
      loadHelp: document.querySelector('#loadHelp')?.textContent || null,
      recorder: window.__elSinNombreStartupSmoke || null
    }));
    manifest.bootstrap = bootstrap;
    manifest.engineWebglContextReuse = await page.evaluate(() => {
      const scene=window.BABYLON?.EngineStore?.LastCreatedScene||window.__ELSN_FAUNA_CAPTURE_SCENE__||null;
      const engine=scene&&typeof scene.getEngine==='function'?scene.getEngine():null;
      const runnerContext=window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__||null;
      return{engineCreated:!!engine,runnerContextCreated:!!runnerContext,reusedRunnerContext:!!engine&&!!runnerContext&&engine._gl===runnerContext,engineVersion:engine?._gl?.getParameter?.(engine._gl.VERSION)||null};
    });
    assert.ok(manifest.engineWebglContextReuse.engineCreated&&manifest.engineWebglContextReuse.reusedRunnerContext,
      'Babylon no inició sobre el contexto WebGL que el runner preinicializó: '+JSON.stringify(manifest.engineWebglContextReuse)+' · '+JSON.stringify(bootstrap));
    assert.ok(bootstrap.helperReady,
      'El juego mostró un fallo antes de preparar el modelo protagonista: ' +
      JSON.stringify(bootstrap));
    manifest.helperReadyMs = Number((performance.now() - stepStartedAt).toFixed(1));

    manifest.renderer = await page.evaluate(() => {
      const canvas = document.getElementById('renderCanvas');
      const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
      if (!gl) return 'WebGL context unavailable';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'renderer extension unavailable';
    });

    stepStartedAt = performance.now();
    await page.waitForFunction(() => {
      const helper = window.__ELSN_PLAYER_STARTUP_SMOKE__;
      if (!helper) return false;
      const state = helper.state();
      return state.modelReady === true || state.loading === false;
    }, undefined, { timeout: 180000, polling: 250 }).catch(() => null);
    manifest.firstAttemptMs = Number((performance.now() - stepStartedAt).toFixed(1));
    manifest.initialState = await page.evaluate(() => window.__ELSN_PLAYER_STARTUP_SMOKE__.state());

    if (manifest.initialState.modelReady !== true) {
      stepStartedAt = performance.now();
      await page.evaluate(() => window.__ELSN_PLAYER_STARTUP_SMOKE__.retry());
      await page.waitForFunction(() => {
        const helper = window.__ELSN_PLAYER_STARTUP_SMOKE__;
        if (!helper) return false;
        const state = helper.state();
        return state.modelReady === true || state.loading === false;
      }, undefined, { timeout: 180000, polling: 250 }).catch(() => null);
      manifest.retryMs = Number((performance.now() - stepStartedAt).toFixed(1));
    }

    manifest.finalState = await page.evaluate(() => window.__ELSN_PLAYER_STARTUP_SMOKE__.state());
    assert.equal(manifest.finalState.modelReady, true,
      'El GLB real del vikingo no quedó listo después de un reintento. Estado: ' +
      JSON.stringify(manifest.finalState));
    assert.ok(manifest.finalState.realPlayerMeshCount > 0,
      'El GLB del vikingo no contiene mallas visibles');
    assert.equal(manifest.finalState.fallbackVisible, false,
      'El personaje de reserva sigue visible aunque el GLB figura como listo');
    assert.equal(manifest.consoleErrors.length, 0,
      'Errores de consola: ' + manifest.consoleErrors.join(' | '));
    assert.equal(manifest.pageErrors.length, 0,
      'Errores JavaScript: ' + manifest.pageErrors.join(' | '));

    // Wait for the complete blocking startup barrier, then audit every import/network
    // entry point across the first 20 seconds of actual gameplay.
    const blockingBarrierStartedAt = performance.now();
    try {
      manifest.startupWait = await waitForWorldReadyWithRecovery(page,'El arranque');
      if(manifest.startupWait.bootFailed){
        manifest.startupTimeoutDiagnostics=manifest.startupWait.snapshot;
        throw new Error('El arranque activó boot-failed antes de worldReady: '+JSON.stringify(manifest.startupWait.snapshot));
      }
      if(manifest.startupWait.recoveredAfterWaitTimeout){
        manifest.startupRecoveredFromDelayedEvaluation = true;
      }
    } catch (error) {
      manifest.blockingStartupMs = Number((performance.now() - blockingBarrierStartedAt).toFixed(1));
      manifest.startupTimeoutDiagnostics = await readStartupSnapshot(page);
      manifest.startupTimeoutDiagnostics.failure = String(error?.message||error);
      await fs.promises.writeFile(path.join(OUT,'startup-timeout-diagnostics.json'),
        JSON.stringify(manifest.startupTimeoutDiagnostics,null,2));
      await page.screenshot({path:path.join(OUT,'startup-timeout-screen.png'),fullPage:true}).catch(()=>{});
      throw new Error('El arranque no alcanzó worldReady. Diagnóstico de etapa, escena y fauna: '+
        JSON.stringify(manifest.startupTimeoutDiagnostics)+' · '+String(error?.message||error));
    }
    try {
      manifest.startupPresentation=await waitForStartupPresentation(page,'Primer arranque');
    } catch (error) {
      manifest.startupPresentationDiagnostic=await page.evaluate(()=>{
        const canvas=document.getElementById('renderCanvas');
        const gl=window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__||null;
        const scene=window.BABYLON?.EngineStore?.LastCreatedScene||window.__ELSN_FAUNA_CAPTURE_SCENE__||null;
        const engine=scene&&typeof scene.getEngine==='function'?scene.getEngine():null;
        return {
          bodyClass:document.body.className,
          loadingHelp:document.querySelector('#loadHelp')?.textContent||null,
          booting:document.body.classList.contains('booting'),
          bootFailed:document.body.classList.contains('boot-failed'),
          runnerContextLost:gl?.isContextLost?.()??null,
          contextEvents:window.__ELSN_SMOKE_WEBGL_CONTEXT_EVENTS__||null,
          contextAttributes:gl?.getContextAttributes?.()||null,
          drawingBuffer:gl?{width:gl.drawingBufferWidth??null,height:gl.drawingBufferHeight??null}:null,
          engineUsesRunnerContext:!!engine&&engine._gl===gl,
          engineContextLost:engine?engine._gl?.isContextLost?.()??null:null,
          canvas:canvas?{width:canvas.width,height:canvas.height}:null,
          player:window.__ELSN_PLAYER_STARTUP_SMOKE__?.state?.()||null,
          worldUpdateCount:window.getGameHealthDebug?.()?.worldUpdateCount??null
        };
      });
      throw new Error('El mundo cargó pero la pantalla de arranque no se presentó. Diagnóstico de Chromium/WebGL: '+JSON.stringify(manifest.startupPresentationDiagnostic)+' · '+String(error?.message||error));
    }
    manifest.blockingStartupMs = Number((performance.now() - blockingBarrierStartedAt).toFixed(1));
    manifest.startupBarrierState = await page.evaluate(() => ({
      bootFailed: document.body.classList.contains('boot-failed'),
      bodyClass: document.body.className,
      loadingText: document.querySelector('#loadText')?.textContent || null,
      loadingHelp: document.querySelector('#loadHelp')?.textContent || null,
      resourceGate: window.__ELSN_STARTUP_RESOURCE_GATE__ || null,
      startupRecorder: window.__elSinNombreStartupSmoke || null
    }));
    assert.equal(manifest.startupBarrierState.bootFailed, false,
      'La pantalla de carga bloqueó la entrada por un recurso obligatorio: ' + JSON.stringify(manifest.startupBarrierState));
    assert.equal(manifest.startupBarrierState.startupRecorder?.worldReady, true,
      'El arranque no liberó el mundo después de preparar sus recursos: ' + JSON.stringify(manifest.startupBarrierState));
    manifest.startupResourceGate = await page.evaluate(() => window.__ELSN_STARTUP_RESOURCE_GATE__ || null);
    assert.ok(manifest.startupResourceGate && manifest.startupResourceGate.ready === true,
      'La barrera final no confirmó todos los recursos obligatorios: ' + JSON.stringify(manifest.startupResourceGate));
    const startupResources = manifest.startupResourceGate.resources || {};
    assert.equal(startupResources.engineReady, true, 'El motor Babylon no figura como listo.');
    assert.equal(startupResources.gltfImporterReady, true, 'El importador GLB no figura como listo.');
    assert.equal(startupResources.protagonistReady, true, 'El protagonista GLB no figura como listo.');
    assert.equal(startupResources.npcRoster?.gameplayReady,true,'Los actores NPC deben existir y poder jugar antes de abrir el selector: '+JSON.stringify(startupResources.npcRoster));
    assert.equal(startupResources.npcRoster?.modelsReady,false,'Los GLB secundarios no deben bloquear la entrada: '+JSON.stringify(startupResources.npcRoster));
    assert.equal(startupResources.npcVisuals?.gameplayActorsReady,true,'Los actores NPC deben conservar cuerpos jugables en la zona inicial: '+JSON.stringify(startupResources.npcVisuals));
    assert.equal(startupResources.npcVisuals?.modelsReady,false,'La mejora GLB se difiere sin perder los actores provisionales: '+JSON.stringify(startupResources.npcVisuals));
    assert.equal(startupResources.audioRequiredForEntry, false,
      'Los efectos y las dos pistas de audio no deben bloquear la primera entrada.');
    assert.equal(startupResources.music?.decodedToAudioBuffer, false,
      'La música debe conservar el streaming HTMLAudio, sin decodificarse a AudioBuffer.');
    manifest.startupTimeline = manifest.startupResourceGate.startupTimeline || null;
    manifest.glbStageTimings = await page.evaluate(() => (window.__elSinNombreGlbTimings || []).slice(-40));
    assert.ok(manifest.glbStageTimings.length > 0, 'GLB stage timing evidence is missing.');
    assert.ok(manifest.glbStageTimings.some(item => item.model === 'Vikingo' && item.stage === 'montaje y rig' && item.ok), 'The protagonist rig-attachment timing was not recorded.');
    const preEntryNpcMountTimings = manifest.glbStageTimings.filter(item => /^(Caballero|Aldeano) /.test(item.model) && item.stage === 'instanciación y montaje' && item.ok);
    manifest.preEntryNpcGlbMountTimings = preEntryNpcMountTimings;
    assert.equal(preEntryNpcMountTimings.length, 0,
      'Los GLB secundarios no deben importarse ni montarse antes de entrar; los cuerpos procedurales conservan el roster jugable: ' + JSON.stringify(preEntryNpcMountTimings));
    await page.waitForFunction(() => {
      const readiness=window.__ELSN_AUDIO_READINESS__;
      return readiness?.soundEffects?.status !== 'loading' &&
        readiness?.soundEffects?.status !== undefined &&
        readiness?.music?.status !== 'loading' &&
        readiness?.music?.status !== undefined;
    }, undefined, { timeout: 60000, polling: 250 });
    manifest.audioReadiness = await page.evaluate(() => window.__ELSN_AUDIO_READINESS__ || null);
    assert.equal(manifest.audioReadiness?.soundEffects?.status, 'ready',
      'La precarga en segundo plano no terminó todos los efectos de sonido: '+JSON.stringify(manifest.audioReadiness?.soundEffects));
    assert.equal(manifest.audioReadiness?.soundEffects?.pending, 0,
      'La precarga en segundo plano dejó efectos de sonido pendientes.');
    assert.equal(manifest.audioReadiness?.soundEffects?.failed, 0,
      'La precarga en segundo plano registró efectos de sonido fallidos.');
    assert.equal(manifest.audioReadiness?.music?.menuReady, true,
      'La música de menú no alcanzó estado reproducible en segundo plano.');
    assert.equal(manifest.audioReadiness?.music?.gameplayReady, true,
      'La música de partida no alcanzó estado reproducible en segundo plano.');
    manifest.startupResourceGate = await page.evaluate(() => window.__ELSN_STARTUP_RESOURCE_GATE__ || null);
    manifest.startupTimeline = manifest.startupResourceGate?.startupTimeline || manifest.startupTimeline;
    assert.equal(startupResources.scene?.status, 'ready', 'La vista inicial y sus shaders no están listos.');

    manifest.waterGpu = await page.evaluate(() => {
      const water = window.__ELSN_WATER_GPU__ || null;
      if (!water) return null;
      return {
        enabled: water.enabled === true,
        mode: water.mode || null,
        shader: water.shader || null,
        meshVertexCount: Number(water.meshVertexCount) || 0,
        cpuMeshVertexEvaluations: Number(water.cpuMeshVertexEvaluations),
        dynamicPositionUploads: Number(water.dynamicPositionUploads),
        dynamicNormalUploads: Number(water.dynamicNormalUploads),
        dynamicColorUploads: Number(water.dynamicColorUploads),
        analyticGameplaySampler: water.analyticGameplaySampler || null,
        shorelineSolver: water.shorelineSolver || null,
        vesselFloat: water.vesselFloat || null,
        tidalFoam: water.tidalFoam || null,
        mirrorReflection: water.mirrorReflection || null,
        gpuReadback: water.gpuReadback === true,
        materialReady: typeof water.materialReady === 'function' && water.materialReady() === true
      };
    });
    assert.ok(manifest.waterGpu, 'El renderizador GPU del agua no se registró en la escena.');
    assert.equal(manifest.waterGpu.enabled, true, 'La deformación GPU del agua está desactivada.');
    assert.equal(manifest.waterGpu.mode, 'gpu-vertex-displacement');
    assert.equal(manifest.waterGpu.materialReady, true,
      'Babylon no terminó de compilar y preparar el material GPU del agua: ' + JSON.stringify(manifest.waterGpu));
    assert.ok(manifest.waterGpu.meshVertexCount > 1000,
      'La malla de agua perdió resolución: ' + JSON.stringify(manifest.waterGpu));
    assert.equal(manifest.waterGpu.cpuMeshVertexEvaluations, 0);
    assert.equal(manifest.waterGpu.dynamicPositionUploads, 0);
    assert.equal(manifest.waterGpu.dynamicNormalUploads, 0);
    assert.equal(manifest.waterGpu.dynamicColorUploads, 0);
    assert.equal(manifest.waterGpu.analyticGameplaySampler, 'waterHeight');
    assert.equal(manifest.waterGpu.shorelineSolver, 'preserved');
    assert.equal(manifest.waterGpu.vesselFloat, 'preserved');
    assert.equal(manifest.waterGpu.tidalFoam, 'preserved');
    assert.equal(manifest.waterGpu.mirrorReflection, 'preserved');
    assert.equal(manifest.waterGpu.gpuReadback, false,
      'No se debe introducir una lectura GPU-CPU síncrona en el bucle del agua.');

    assert.equal(startupResources.world?.islands, 13, 'El mundo no expone las 13 islas.');
    assert.equal(startupResources.world?.profile, 'quality', 'El smoke debe verificar el perfil Calidad sin degradaciones.');
    assert.equal(startupResources.fauna?.required, true,
      'La fauna inicial debe ser un recurso obligatorio antes de mostrar el selector.');
    assert.equal(startupResources.fauna?.state, 'ready-before-entry',
      'La fauna y las gaviotas deben estar listas antes de liberar la vista inicial.');
    assert.equal(startupResources.fauna?.complete, true, 'La barrera no confirmó la fauna completa: '+JSON.stringify(startupResources.fauna));
    assert.equal(startupResources.fauna?.loaded, startupResources.fauna?.requested, 'Faltan animales terrestres: '+JSON.stringify(startupResources.fauna));
    assert.equal(startupResources.fauna?.loadedGulls, 5, 'Calidad debe tener sus cinco gaviotas GLB antes de entrar: '+JSON.stringify(startupResources.fauna));
    assert.equal(startupResources.audioRequiredForEntry, false,
      'Los efectos y bandas sonoras se preparan en paralelo y no bloquean la entrada.');
    assert.ok(['loading','ready','partial','fallback'].includes(startupResources.soundEffects?.status),
      'La precarga de efectos debe publicar un estado observable sin bloquear worldReady.');
    assert.ok(['loading','ready','incomplete'].includes(startupResources.music?.status),
      'La precarga de música debe publicar un estado observable sin bloquear worldReady.');
    assert.equal(startupResources.worldPreparation?.status, 'ready',
      'El coordinador secuencial del mundo no terminó.');
    assert.equal(startupResources.spatialIndex?.deferred, false,
      'El índice espacial debe estar terminado antes de mostrar la primera vista jugable.');
    assert.equal(startupResources.spatialIndex?.state, 'ready',
      'El índice espacial debe quedar validado y listo durante la pantalla de carga: '+JSON.stringify(startupResources.spatialIndex));
    assert.equal(startupResources.scene?.initialViewReady, true,
      'La vista inicial debe estar realmente lista antes de mostrar el selector.');
    // waitingItemsAfter is scene-global telemetry and may count assets for off-screen islands.
    assert.ok(startupResources.world?.grassClumps > 0 && startupResources.world?.grassBatches > 0,
      'La hierba 3D no se preparó antes de entrar.');
    assert.ok(startupResources.world?.grassIslandCount>=1,
      'La hierba de la isla inicial debe estar generada antes de declarar worldReady: '+JSON.stringify(startupResources.world));
    assert.ok(startupResources.world?.grassCoverageIslandCount>=1,
      'La isla inicial debe tener cobertura real de hierba antes de entrar: '+JSON.stringify(startupResources.world));
    assert.ok(startupResources.world?.grassPreloadedIslands>=1,
      'La malla de hierba de la isla inicial debe estar residente: '+JSON.stringify(startupResources.world));
    assert.ok(startupResources.world?.coastalIslandCount>=1,
      'La costa de la isla inicial debe estar montada: '+JSON.stringify(startupResources.world));
    assert.equal(startupResources.world?.coastalReadyForActiveIsland,true,
      'La costa de la isla activa debe estar lista antes de worldReady: '+JSON.stringify(startupResources.world));
    assert.equal(startupResources.world?.coastalLoadMode,'active-island-plus-nearby-streaming');
    assert.ok(Number.isInteger(startupResources.world?.grassActiveIslandIndex) &&
      startupResources.world.grassActiveIslandIndex >= 0 &&
      startupResources.world.grassActiveIslandIndex < startupResources.world.islands,
      'El parche de hierba debe pertenecer a la isla activa: '+JSON.stringify(startupResources.world));
    assert.equal(startupResources.world?.grassStreamingReady, true,
      'El sistema de streaming de hierba no está listo al declarar worldReady.');
    const activeGrassDistribution=startupResources.world?.grassDistribution?.find(item=>Number(item.islandIndex)===Number(startupResources.world?.grassActiveIslandIndex));
    assert.ok(activeGrassDistribution&&activeGrassDistribution.target>0&&activeGrassDistribution.placed/activeGrassDistribution.target>=.75,
      'La isla activa no alcanza el 75% de su objetivo de hierba real: '+JSON.stringify(activeGrassDistribution));
    manifest.activeGrassDistribution=activeGrassDistribution;
    assert.ok(startupResources.world?.grassActiveIslandIndex >= 0,
      'No se ha identificado la isla activa que recibe el parche de hierba.');
    manifest.memoryEstimate = await page.evaluate(() => window.__elSinNombreStartupMemoryEstimate || null);
    const npcRoster = await page.evaluate(() => window.__elSinNombreStartupNpcRoster || null);
    assert.ok(npcRoster && npcRoster.gameplayReady === true && npcRoster.modelsReady === false,
      'Los actores NPC deben mantener su cuerpo de juego y dejar los GLB para después de entrar: ' + JSON.stringify(npcRoster));

    const secureOrigin = new URL(BASE_URL).protocol === 'https:';
    manifest.identityPreferencePersisted = await page.evaluate(() => {
      const key = document.documentElement.dataset.guestMode === 'true'
        ? 'el-sin-nombre-identity-guest-v8'
        : 'el-sin-nombre-identity-main-v1';
      return localStorage.getItem(key) !== null;
    });
    if (secureOrigin) {
      assert.equal(manifest.identityPreferencePersisted, true,
        'La selección de identidad no se guardó antes del reinicio.');

      await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, {
        timeout: 60000, polling: 250
      });
      manifest.serviceWorkerBeforeOfflineReload = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const cacheNames = await caches.keys();
        const cacheStats = await Promise.all(cacheNames.map(async name => ({
          name, entries: (await (await caches.open(name)).keys()).length
        })));
        // Inspect the exact versioned wildlife cache used by the runtime.
        const wildlifeCacheName = 'el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root';
        const wildlifeCache = await caches.open(wildlifeCacheName);
        const wildlifeCacheEntries = (await wildlifeCache.keys()).map(request => new URL(request.url).pathname);
        return {
          supported: 'serviceWorker' in navigator,
          wildlifeCache: { name: wildlifeCacheName, entries: wildlifeCacheEntries },
          controlled: !!navigator.serviceWorker.controller,
          controllerScript: navigator.serviceWorker.controller?.scriptURL || null,
          controllerState: navigator.serviceWorker.controller?.state || null,
          registrationState: registration?.active?.state || null,
          cacheNames, cacheStats
        };
      });
      assert.equal(manifest.serviceWorkerBeforeOfflineReload.supported, true,
        'Service Worker API no disponible en HTTPS.');
      assert.equal(manifest.serviceWorkerBeforeOfflineReload.controlled, true,
        'El juego no está controlado por su Service Worker.');
      assert.equal(manifest.serviceWorkerBeforeOfflineReload.registrationState, 'activated',
        'El Service Worker no está activado antes del reinicio offline.');
      assert.ok(manifest.serviceWorkerBeforeOfflineReload.cacheNames.some(name =>
        name.startsWith('el-sin-nombre-shell-')),
        'No se instaló la caché del shell: ' + JSON.stringify(manifest.serviceWorkerBeforeOfflineReload));
      assert.ok(manifest.serviceWorkerBeforeOfflineReload.cacheNames.some(name =>
        name.startsWith('el-sin-nombre-assets-')),
        'No se creó la caché de recursos del juego: ' + JSON.stringify(manifest.serviceWorkerBeforeOfflineReload));
      const shellCache = manifest.serviceWorkerBeforeOfflineReload.cacheStats.find(entry =>
        entry.name.startsWith('el-sin-nombre-shell-'));
      const assetCache = manifest.serviceWorkerBeforeOfflineReload.cacheStats.find(entry =>
        entry.name.startsWith('el-sin-nombre-assets-'));
      assert.ok(shellCache && shellCache.entries > 0, 'La caché del shell está vacía.');
      assert.ok(assetCache && assetCache.entries > 0, 'La caché de recursos está vacía.');
    }

    await page.evaluate(() => {
      const audit = window.__startupPostEntryAudit = { calls: [], network: [], resources: [], blobSources: {}, entryAt: null };
      const isAudioStream = value => /\.(?:mp3|ogg|wav|m4a)(?:$|[?#])/i.test(String(value || ''));
      const isPlannedFaunaGlb = value => /(?:Deer|Wolf|Stag|Seagull)\.glb(?:$|[?#])/i.test(String(value || ''));
      const isPlannedNpcGlb = value => /(?:armored-knight-rigged|man-base-character-rigged)\.glb(?:$|[?#])/i.test(String(value || ''));
      const isPlannedOptionalModelGlb = value => isPlannedFaunaGlb(value) || isPlannedNpcGlb(value);
      const pendingOptionalModelSources = [];
      const blobSourceByUrl = new Map();
      const normalizeBlobSource = value => {
        const text = String(value || '');
        return text.replace(/blob:https?:\/\/[^\s]+/g, blobUrl => blobSourceByUrl.get(blobUrl) || blobUrl);
      };
      const originalCreateObjectURL = URL.createObjectURL.bind(URL);
      URL.createObjectURL = function (blob, ...args) {
        const objectUrl = originalCreateObjectURL(blob, ...args);
        if (blob instanceof Blob && blob.size > 100000 && pendingOptionalModelSources.length) {
          const source = pendingOptionalModelSources.shift();
          blobSourceByUrl.set(objectUrl, source);
          audit.blobSources[objectUrl] = source;
        }
        return objectUrl;
      };
      const entryObserver = new MutationObserver(() => {
        if (!audit.entryAt && document.body.classList.contains('game-running')) {
          // Use the exact same monotonic start timestamp as the runtime's 30 s
          // fauna deferral. The game adds game-running before its synchronous
          // first-view setup finishes, so MutationObserver delivery can lag it.
          const gameStartedAt = window.getGameHealthDebug?.()?.startupTimeline?.gameStartedAt;
          const gameStartedEpoch = gameStartedAt ? Date.parse(gameStartedAt) : NaN;
          const gameStartedPerf = gameStartedEpoch - performance.timeOrigin;
          audit.entryAt = Number.isFinite(gameStartedPerf) && gameStartedPerf > 0
            ? gameStartedPerf : performance.now();
        }
      });
      entryObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      const resourceObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (audit.entryAt !== null && entry.startTime >= audit.entryAt && !isAudioStream(entry.name)) {
            audit.resources.push({ name: entry.name.slice(0, 500), initiatorType: entry.initiatorType, startTime: entry.startTime });
          }
        }
      });
      resourceObserver.observe({ type: 'resource', buffered: true });
      const recordImport = (kind, value) => {
        if (document.body.classList.contains('game-running')) {
          audit.calls.push({ kind, value: normalizeBlobSource(value).slice(0, 500), rawValue: String(value).slice(0, 500), at: performance.now() });
        }
      };
      const recordNetwork = (kind, value) => {
        if (document.body.classList.contains('game-running') && !isAudioStream(value)) {
          audit.network.push({ kind, value: normalizeBlobSource(value).slice(0, 500), rawValue: String(value).slice(0, 500), at: performance.now() });
        }
      };
      const loader = window.BABYLON && window.BABYLON.SceneLoader;
      if (loader) {
        for (const name of ['ImportMeshAsync', 'LoadAssetContainerAsync', 'AppendAsync']) {
          if (typeof loader[name] !== 'function') continue;
          const original = loader[name];
          loader[name] = function (...args) {
            recordImport('SceneLoader.' + name, args.map(String).join(' '));
            return original.apply(this, args);
          };
        }
      }
      const originalFetch = window.fetch.bind(window);
      window.fetch = function (input, ...args) {
        const url = typeof input === 'string' ? input : input && input.url;
        recordNetwork('fetch', url);
        if (isPlannedOptionalModelGlb(url)) pendingOptionalModelSources.push(new URL(String(url), location.href).href);
        return originalFetch(input, ...args);
      };
      const originalOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (method, url, ...args) {
        recordNetwork('XMLHttpRequest', url);
        return originalOpen.call(this, method, url, ...args);
      };
    });

    // worldReady means resources are prepared; wait for the real rendered intro before selecting a campaign.
    await page.locator('#intro.open').waitFor({ state: 'visible', timeout: 60000 });
    const campaignButton = page.locator('#newGameChoice');
    await campaignButton.waitFor({ state: 'visible', timeout: 30000 });

    // Diagnose the actual hit target before interaction. Never bypass hit-testing or click through overlays.
    const introReady = await page.evaluate(() => {
      const intro = document.getElementById('intro');
      const button = document.getElementById('newGameChoice');
      if (!button) return { bodyClass: document.body.className, open: false, missingButton: true };
      const style = getComputedStyle(button);
      const rect = button.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      // In software WebGL runners requestAnimationFrame may be extremely slow.
      // Use a separate safe point on the unobscured action area for a real mouse
      // input, after verifying its exact hit target; do not rely on locator stability.
      const pointerX = rect.left + rect.width * .82;
      const pointerY = rect.top + rect.height * .80;
      const hit = document.elementFromPoint(centerX, centerY);
      const pointerHit = document.elementFromPoint(pointerX, pointerY);
      const describeHitNode = node => {
        if (!node) return null;
        const hitStyle = getComputedStyle(node), hitRect = node.getBoundingClientRect();
        return {
          tag: node.tagName, id: node.id || null,
          className: typeof node.className === 'string' ? node.className : null,
          text: String(node.textContent || '').trim().slice(0, 100),
          rect: { x: hitRect.x, y: hitRect.y, width: hitRect.width, height: hitRect.height },
          position: hitStyle.position, zIndex: hitStyle.zIndex,
          pointerEvents: hitStyle.pointerEvents, display: hitStyle.display,
          visibility: hitStyle.visibility, opacity: hitStyle.opacity,
          outerHTML: String(node.outerHTML || '').slice(0, 500)
        };
      };
      const hitStack = document.elementsFromPoint(centerX, centerY).slice(0, 8).map(describeHitNode);
      const qualityLabPanel = describeHitNode(document.getElementById('elsnQualityLab'));
      const ancestors = [];
      for (let node = button; node && node !== document.documentElement; node = node.parentElement) {
        const computed = getComputedStyle(node);
        if (computed.animationName !== 'none' || computed.transitionDuration !== '0s') {
          ancestors.push({
            tag: node.tagName,
            id: node.id || null,
            className: typeof node.className === 'string' ? node.className : null,
            animationName: computed.animationName,
            animationDuration: computed.animationDuration,
            animationIterationCount: computed.animationIterationCount,
            transitionProperty: computed.transitionProperty,
            transitionDuration: computed.transitionDuration,
            transform: computed.transform
          });
        }
      }
      const animations = document.getAnimations().filter(animation => {
        const target = animation.effect?.target;
        return target && (target === button || button.contains(target) || target.contains?.(button));
      }).map(animation => ({
        playState: animation.playState,
        currentTime: animation.currentTime,
        target: animation.effect?.target?.id || animation.effect?.target?.tagName || null
      }));
      const visible = style.display !== 'none' && style.visibility !== 'hidden' &&
        Number(style.opacity || 1) > 0.01 && rect.width > 2 && rect.height > 2;
      const enabled = !button.disabled && button.getAttribute('aria-disabled') !== 'true';
      const receivesPointer = style.pointerEvents !== 'none' && !!hit && (hit === button || button.contains(hit));
      return {
        bodyClass: document.body.className,
        ariaHidden: intro?.getAttribute('aria-hidden') ?? null,
        open: !!intro?.classList.contains('open'),
        newGameVisible: visible,
        enabled,
        receivesPointer,
        pointerEvents: style.pointerEvents,
        opacity: style.opacity,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        pointerPoint: { x: Number(pointerX.toFixed(1)), y: Number(pointerY.toFixed(1)) },
        pointerTarget: describeHitNode(pointerHit),
        pointerTargetInsideButton: !!pointerHit && (pointerHit === button || button.contains(pointerHit)),
        hitTarget: describeHitNode(hit),
        hitStack,
        qualityLabPanel,
        loadingOverlay: describeHitNode(document.getElementById('loading')),
        animatedAncestors: ancestors,
        activeAnimations: animations
      };
    });
    manifest.campaignSelector = introReady;
    if (!introReady.open || introReady.ariaHidden === 'true' || !introReady.newGameVisible ||
        !introReady.enabled || !introReady.receivesPointer || !introReady.pointerTargetInsideButton) {
      throw new Error('El selector de campaña no es realmente pulsable; no se forzará el clic: ' +
        JSON.stringify(introReady));
    }
    // Measure the first and only real tap. Capture runs immediately before the
    // application's target handler; the bubbling listener runs after it. Installing
    // these probes after a preliminary click would start the campaign too early and
    // leave the second click measuring an already-running game.
    await page.evaluate(() => {
      const button = document.getElementById('newGameChoice');
      if (!button) throw new Error('No existe el botón NUEVA PARTIDA.');
      window.__ELSN_TEST_NEW_GAME_TAP_STARTED_AT__ = null;
      window.__ELSN_TEST_NEW_GAME_TAP_FINISHED_AT__ = null;
      window.__ELSN_TEST_NEW_GAME_TAP_TRACE__ = [];
      for (const eventName of ['pointerdown','mousedown','pointerup','mouseup','click']) {
        button.addEventListener(eventName, event => {
          window.__ELSN_TEST_NEW_GAME_TAP_TRACE__.push({
            type:eventName,time:performance.now(),trusted:event.isTrusted,
            target:event.target?.tagName||null,targetId:event.target?.id||null,
            buttonDisabled:button.disabled,
            bodyClass:document.body.className
          });
        }, true);
      }
      button.addEventListener('click', () => { window.__ELSN_TEST_NEW_GAME_TAP_STARTED_AT__ = performance.now(); }, { capture: true, once: true });
      button.addEventListener('click', () => { window.__ELSN_TEST_NEW_GAME_TAP_FINISHED_AT__ = performance.now(); }, { once: true });
    });
    try {
      // Use a real browser mouse sequence at the independently hit-tested action area.
      // locator.click() waits for two stable rAF samples; the CI software renderer can
      // run below 1 FPS, so that stability heuristic times out despite a valid target.
      // page.mouse.click sends genuine pointer/mouse input and does not bypass hit-testing.
      const point = introReady.pointerPoint;
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
      await page.mouse.up();
    } catch (error) {
      await page.screenshot({ path: path.join(OUT, 'campaign-selector-click-failure.png'), fullPage: true }).catch(() => {});
      throw new Error('El botón de nueva partida superó las comprobaciones de visibilidad y hit-test, ' +
        'pero no inició la campaña: ' + JSON.stringify(introReady) + ' · ' + String(error?.message || error));
    }
    try {
      await page.waitForFunction(() => {
        const intro = document.querySelector('#intro');
        const warmup = window.__ELSN_GAMEPLAY_ENTRY_WARMUP__;
        const coverStyle = intro ? getComputedStyle(intro) : null;
        const coverRect = intro?.getBoundingClientRect();
        // The stabilizing body class forces the cover to display; check its rendered box
        // rather than depending on the cosmetic "open" class during beginSaga hand-off.
        const coveredWarmup = warmup?.active === true &&
          document.body.classList.contains('game-entry-stabilizing') &&
          intro?.getAttribute('aria-hidden') === 'false' &&
          coverStyle?.display !== 'none' &&
          coverRect?.width > 0 && coverRect?.height > 0;
        return document.body.classList.contains('game-running') &&
          (intro?.getAttribute('aria-hidden') === 'true' || coveredWarmup);
      }, undefined, { timeout: 20000, polling: 10 });
    } catch (error) {
      const tapDiagnostic = await page.evaluate(() => ({
        trace:window.__ELSN_TEST_NEW_GAME_TAP_TRACE__||[],
        startedAt:window.__ELSN_TEST_NEW_GAME_TAP_STARTED_AT__??null,
        finishedAt:window.__ELSN_TEST_NEW_GAME_TAP_FINISHED_AT__??null,
        bodyClass:document.body.className,
        introAriaHidden:document.querySelector('#intro')?.getAttribute('aria-hidden')??null,
        introClass:document.querySelector('#intro')?.className??null,
        introDisplay:document.querySelector('#intro')?getComputedStyle(document.querySelector('#intro')).display:null,
        introVisibility:document.querySelector('#intro')?getComputedStyle(document.querySelector('#intro')).visibility:null,
        introRect:(()=>{const r=document.querySelector('#intro')?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;})(),
        gameplayWarmup:(()=>{const w=window.__ELSN_GAMEPLAY_ENTRY_WARMUP__;return w?{active:w.active,state:w.state,maxDurationMs:w.maxDurationMs,renderedFrames:w.renderedFrames,stableFrames:w.stableFrames,lastFrameMs:w.lastFrameMs,lastRenderCpuMs:w.lastRenderCpuMs,waitingItems:w.waitingItems}:null;})(),
        gameRunning:document.body.classList.contains('game-running'),
        campaignReady:window.__ELSN_NEW_CAMPAIGN_READY__??null,
        resourceGate:window.__ELSN_STARTUP_RESOURCE_GATE__?{
          ready:window.__ELSN_STARTUP_RESOURCE_GATE__.ready,
          failures:window.__ELSN_STARTUP_RESOURCE_GATE__.failures
        }:null,
        gameStarted:typeof gameStarted==='undefined'?null:gameStarted,
        newGameButtonDisabled:document.getElementById('newGameChoice')?.disabled??null,
        activeElement:document.activeElement?.id||document.activeElement?.tagName||null,
        message:document.getElementById('message')?.textContent||null
      })).catch(diagnosticError=>({diagnosticError:String(diagnosticError?.message||diagnosticError)}));
      manifest.campaignStartFailureDiagnostic=tapDiagnostic;
      await page.screenshot({path:path.join(OUT,'campaign-selector-click-failure.png'),fullPage:true}).catch(()=>{});
      throw new Error('Nueva partida no inició tras el clic. Estado de eventos y barreras: '+JSON.stringify(tapDiagnostic)+' · '+String(error?.message||error));
    }
    manifest.campaignStartAcknowledgement = await page.evaluate(() => {
      const started = window.__ELSN_TEST_NEW_GAME_TAP_STARTED_AT__;
      const finished = window.__ELSN_TEST_NEW_GAME_TAP_FINISHED_AT__;
      const shader = window.__ELSN_STARTUP_SHADER_READINESS__ || null;
      const fpsGate = window.__ELSN_STARTUP_FPS_GATE__ || null;
      const intro = document.querySelector('#intro');
      const introHidden = intro?.getAttribute('aria-hidden') === 'true';
      const warmup = window.__ELSN_GAMEPLAY_ENTRY_WARMUP__ || null;
      const campaignActionsHidden = ['.campaignPrompt', '#campaignOptions', '.campaignFooter'].every(selector => {
        const node = intro?.querySelector(selector);
        return !node || getComputedStyle(node).display === 'none';
      });
      return {
        gameRunning: document.body.classList.contains('game-running'),
        introHidden: !!introHidden,
        campaignMenuHidden: !!introHidden || campaignActionsHidden,
        gameplayWarmupActive: warmup?.active === true,
        gameplayWarmupCoverVisible: warmup?.active === true &&
          document.body.classList.contains('game-entry-stabilizing') &&
          intro?.getAttribute('aria-hidden') === 'false' &&
          getComputedStyle(intro).display !== 'none' &&
          intro.getBoundingClientRect().width > 0 &&
          intro.getBoundingClientRect().height > 0,
        gameplayWarmupState: warmup?.state || null,
        clickResponseMs: Number.isFinite(started) && Number.isFinite(finished) ? Number((finished-started).toFixed(2)) : null,
        buttonLabel: String(document.getElementById('newGameChoice')?.textContent || '').trim(),
        campaignLoadingOverlayPresent: !!document.getElementById('campaignTransition'),
        newCampaignPrepared: window.__ELSN_NEW_CAMPAIGN_READY__ === true,
        shaderWarmup: shader,
        startupFpsGate: fpsGate,
        faunaState: window.__elSinNombreBackgroundModelTasks?.fauna || null,
        npcState: window.__elSinNombreBackgroundModelTasks?.npc || null
      };
    });
    assert.equal(manifest.campaignStartAcknowledgement.gameRunning, true, 'El clic debe entrar en el mundo sin una segunda pantalla de carga.');
    assert.equal(manifest.campaignStartAcknowledgement.campaignMenuHidden, true, 'Las acciones del menú deben ocultarse al entrar, aunque se mantenga una portada mientras se estabiliza la cámara.');
    assert.equal(manifest.campaignStartAcknowledgement.campaignLoadingOverlayPresent, false, 'No debe existir una pantalla de carga posterior distinta al selector/portada de estabilización.');
    assert.ok(manifest.campaignStartAcknowledgement.gameplayWarmupActive
      ? manifest.campaignStartAcknowledgement.gameplayWarmupCoverVisible
      : manifest.campaignStartAcknowledgement.introHidden,
      'La entrada no puede dejar la partida visible sin una portada de estabilización ni mantener la portada después de terminar el calentamiento.');
    assert.equal(manifest.campaignStartAcknowledgement.newCampaignPrepared, true, 'La nueva partida debe estar preparada antes del menú.');
    assert.ok(manifest.campaignStartAcknowledgement.clickResponseMs !== null && manifest.campaignStartAcknowledgement.clickResponseMs < 100, 'El cambio de estado debe reaccionar en menos de 100 ms: ' + JSON.stringify(manifest.campaignStartAcknowledgement));
    assert.equal(manifest.campaignStartAcknowledgement.shaderWarmup?.completeBeforeMenu, true, 'Los shaders de la isla inicial y de la primera vista deben estar compilados antes de mostrar el menú.');
    assert.match(String(manifest.campaignStartAcknowledgement.shaderWarmup?.scope || ''), /active island and initial camera frustum/, 'La aceptación debe limitar la compilación inicial a la isla activa y la vista de cámara; las islas lejanas se preparan al acercarse.');
    assert.ok(Number.isInteger(manifest.campaignStartAcknowledgement.shaderWarmup?.deferredMaterialVariants) && manifest.campaignStartAcknowledgement.shaderWarmup.deferredMaterialVariants >= 0, 'Las variantes lejanas diferidas deben quedar contabilizadas, no confundirse con compilaciones pendientes.');
    assert.equal(manifest.campaignStartAcknowledgement.shaderWarmup?.pendingMaterialVariants, 0, 'No debe quedar ninguna compilación de shader pendiente en la vista inicial.');
    assert.equal(manifest.campaignStartAcknowledgement.shaderWarmup?.failedMaterialVariants, 0, 'No puede quedar ninguna variante de shader fallida.');
    assert.equal(manifest.campaignStartAcknowledgement.faunaState, 'ready-before-entry', 'La fauna debe estar lista antes del clic.');
    assert.equal(manifest.campaignStartAcknowledgement.npcState, 'queued-after-entry', 'Los GLB secundarios deben quedar en cola para después del clic.');
    assert.equal(manifest.campaignStartAcknowledgement.startupFpsGate?.status, 'bypassed-test-renderer', 'CI/SwiftShader debe declarar que no certifica los 60 FPS del dispositivo físico.');
    // Wait until the stabilization cover has been removed; only then should the intro be hidden.
    await page.waitForFunction(() => document.body.classList.contains('game-running') &&
      window.__ELSN_GAMEPLAY_ENTRY_WARMUP__?.active !== true &&
      document.querySelector('#intro')?.getAttribute('aria-hidden') === 'true',
      undefined, { timeout: 18000, polling: 50 });
    // The full initial fauna roster must already exist when the player starts the campaign.
    manifest.preEntryFauna = await page.evaluate(()=>{
      const state=window.__elSinNombreBackgroundModelTasks?.fauna||null;
      const B=window.BABYLON||null;
      const scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      const roots=scene?.transformNodes||[];
      const alive=root=>root&&!root.isDisposed?.();
      return {
        state,
        terrestrial:roots.filter(root=>alive(root)&&/^WildlifeActor_(?:deer|stag|wolf)_\d+$/i.test(String(root.name||''))).length,
        realGulls:roots.filter(root=>alive(root)&&/^RealSeagullActor_\d+$/.test(String(root.name||''))).length,
        resourceGate:window.__ELSN_STARTUP_RESOURCE_GATE__?.resources?.fauna||null,
        pendingTasks:window.__ELSN_WORLD_PREPARATION__?.status||null
      };
    });
    assert.equal(manifest.preEntryFauna.state,'ready-before-entry', 'La fauna debe estar lista antes de pulsar Nueva partida: '+JSON.stringify(manifest.preEntryFauna));
    assert.equal(manifest.preEntryFauna.terrestrial,3, 'Deben estar montados ciervo, venado y lobo antes de entrar: '+JSON.stringify(manifest.preEntryFauna));
    assert.equal(manifest.preEntryFauna.realGulls,5, 'Las cinco gaviotas GLB deben estar montadas antes de entrar: '+JSON.stringify(manifest.preEntryFauna));
    assert.equal(manifest.preEntryFauna.resourceGate?.required,true);
    assert.equal(manifest.preEntryFauna.resourceGate?.complete,true);
    assert.equal(manifest.preEntryFauna.pendingTasks,'ready', 'La preparación de la vista inicial no terminó: '+JSON.stringify(manifest.preEntryFauna));
    const wildlifeCacheSnapshot=await page.evaluate(async()=>{
      const name='el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root';
      if(!('caches' in window)||typeof caches.open!=='function')throw new Error('Cache Storage no está disponible en este origen.');
      const cache=await caches.open(name);
      return {name,entries:(await cache.keys()).map(request=>new URL(request.url).pathname)};
    });
    const wildlifeCacheEntries=Array.isArray(wildlifeCacheSnapshot.entries)?wildlifeCacheSnapshot.entries:[];
    const requiredWildlifeCacheModels=['Deer.glb','Stag.glb','Wolf.glb'];
    const missingWildlifeCacheModels=requiredWildlifeCacheModels.filter(species=>
      !wildlifeCacheEntries.some(entry=>String(entry).endsWith('/'+species)));
    assert.equal(wildlifeCacheSnapshot.name,'el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root',
      'La fauna debe usar la caché persistente v4: '+JSON.stringify(wildlifeCacheSnapshot));
    assert.deepEqual(missingWildlifeCacheModels,[],
      'Faltan modelos terrestres en la caché persistente antes de aceptar el arranque: '+JSON.stringify({wildlifeCacheEntries,missingWildlifeCacheModels}));
    manifest.wildlifeCache={status:'preloaded-before-entry'};
    manifest.wildlifeCache.cacheName=wildlifeCacheSnapshot.name;
    manifest.wildlifeCache.entries=wildlifeCacheEntries;
    // Snapshot only after an actual campaign has started and the world update loop has run.
    // game-running is set synchronously by beginSaga(); wait for at least one real update tick
    // so the capture cannot race the first render-loop callback.
    manifest.worldInspectionCapturedAfterEntry = true;
    const worldUpdateWaitStartedAt = performance.now();
    try {
      await page.waitForFunction(() => {
        if (!document.body.classList.contains('game-running') ||
            typeof window.getGameHealthDebug !== 'function') return false;
        const health = window.getGameHealthDebug();
        return Number(health?.worldUpdateCount) > 0;
      }, undefined, { timeout: 60000, polling: 100 });
    } catch (error) {
      const diagnostics = await page.evaluate(() => {
        const health = typeof window.getGameHealthDebug === 'function'
          ? window.getGameHealthDebug() : null;
        const runtime = health?.runtime || {};
        const canvas = document.getElementById('renderCanvas');
        return {
          bodyClass: document.body.className,
          introAriaHidden: document.getElementById('intro')?.getAttribute('aria-hidden') ?? null,
          gameStarted: health?.gameStarted ?? null,
          worldUpdateCount: health?.worldUpdateCount ?? null,
          worldUpdatePhase: health?.worldUpdatePhase ?? null,
          lastWorldUpdateFailure: health?.lastWorldUpdateFailure ?? null,
          fps: health?.fps ?? runtime.fps ?? null,
          worldUpdateMs: runtime.worldUpdateMs ?? null,
          renderCpuMs: runtime.renderCpuMs ?? null,
          canvas: canvas ? { width: canvas.width, height: canvas.height } : null,
          recorder: window.__elSinNombreStartupSmoke || null
        };
      });
      manifest.worldUpdateWaitDiagnostic = diagnostics;
      await page.screenshot({ path: path.join(OUT, 'world-update-stall.png'), fullPage: true }).catch(() => {});
      throw new Error('El mundo no registró un tick de actualización en 60 s después de entrar. Diagnóstico: ' +
        JSON.stringify(diagnostics) + ' · ' + String(error?.message || error));
    }
    manifest.worldUpdateWaitMs = Number((performance.now() - worldUpdateWaitStartedAt).toFixed(1));
    manifest.worldUpdateCountAtCapture = await page.evaluate(() =>
      window.getGameHealthDebug()?.worldUpdateCount ?? null);
    try {
      await page.waitForFunction(() => {
        const resolution=window.__ELSN_RENDER_RESOLUTION?.();
        return Number(resolution?.renderWidth)>1&&Number(resolution?.renderHeight)>1;
      // SwiftShader can stall Chromium's main thread while the first world frame is submitted.
      // Keep the actual >1x1 framebuffer assertion, but allow a bounded 15 s observation window.
      }, undefined, {timeout:15000,polling:50});
    } catch (error) {
      const state=await page.evaluate(()=>{
        const canvas=document.getElementById('renderCanvas'),gl=window.__ELSN_SMOKE_RUNNER_WEBGL_CONTEXT__||null;
        const scene=window.BABYLON?.EngineStore?.LastCreatedScene||window.__ELSN_FAUNA_CAPTURE_SCENE__||null;
        const engine=scene&&typeof scene.getEngine==='function'?scene.getEngine():null;
        let version=null,renderer=null;
        try{if(gl)version=gl.getParameter(gl.VERSION);}catch(_){}
        try{const ext=gl?.getExtension?.('WEBGL_debug_renderer_info');if(ext)renderer=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);}catch(_){}
        return{resolution:window.__ELSN_RENDER_RESOLUTION?.()||null,canvas:canvas?{width:canvas.width,height:canvas.height,clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight}:null,runnerContext:gl?{lost:gl.isContextLost?.()??null,drawingBufferWidth:gl.drawingBufferWidth??null,drawingBufferHeight:gl.drawingBufferHeight??null,version,renderer}:null,contextEvents:window.__ELSN_SMOKE_WEBGL_CONTEXT_EVENTS__||null,engine:engine?{usesRunnerContext:engine._gl===gl,screenWidth:engine.getRenderWidth(true),screenHeight:engine.getRenderHeight(true),framebufferDimensions:engine._framebufferDimensionsObject||null,currentRenderTarget:engine._currentRenderTarget?.name||null,hardwareScalingLevel:engine.getHardwareScalingLevel?.()??null}:null,worldUpdateCount:window.getGameHealthDebug?.()?.worldUpdateCount??null};
      });
      throw new Error('Babylon no dimensionó el framebuffer por encima de 1×1 tras la espera acotada de resize: '+JSON.stringify(state)+' · '+String(error?.message||error));
    }
    const renderResolution=await page.evaluate(()=>window.__ELSN_RENDER_RESOLUTION?.()||null);
    assert.ok(renderResolution,'Falta la telemetría del framebuffer de Babylon.');
    assert.ok(Number.isFinite(renderResolution.renderWidth)&&Number.isFinite(renderResolution.renderHeight)&&renderResolution.renderWidth>0&&renderResolution.renderHeight>0,
      'La resolución real del framebuffer no es válida: '+JSON.stringify(renderResolution));
    assert.ok(renderResolution.renderWidth<=renderResolution.physicalPixelWidth&&renderResolution.renderHeight<=renderResolution.physicalPixelHeight,
      'El framebuffer adaptativo no debe superar la resolución física del dispositivo: '+JSON.stringify(renderResolution));
    assert.ok(Number(renderResolution.physicalPixelCoveragePct)>=95&&Number(renderResolution.physicalPixelCoveragePct)<=100.1,
      'La resolución inicial debe conservar una cobertura física alta antes de que el controlador tenga muestras suficientes: '+JSON.stringify(renderResolution));
    assert.equal(renderResolution.qualityScaleAdaptive,true,
      'El perfil Calidad debe tener activo el escalado interno adaptativo: '+JSON.stringify(renderResolution));
    const adaptiveBaseDpr=Number(renderResolution.adaptiveResolution?.baseRenderDpr??renderResolution.qualityDprDefault);
    const adaptiveMinimumDpr=Number(renderResolution.minimumRenderDpr);
    // A native 1x CI backing surface there is no sub-native pixel budget to test:
    // the correct floor is 1x. Real handset DPRs above 1x must still expose a
    // strictly lower adaptive floor. The shipped renderer policy is unchanged.
    const hasSubNativeHeadroom=adaptiveBaseDpr>1.05;
    assert.ok(adaptiveMinimumDpr>0&&(hasSubNativeHeadroom
      ?adaptiveMinimumDpr<adaptiveBaseDpr
      :adaptiveMinimumDpr<=adaptiveBaseDpr+.01),
      'El suelo adaptativo debe ser inferior al DPR nativo cuando existe margen físico; a 1x nativo en CI puede coincidir con 1x: '+JSON.stringify(renderResolution));
    assert.ok(Number(renderResolution.renderDpr)<=adaptiveBaseDpr+.01&&Number(renderResolution.renderDpr)>=Number(renderResolution.minimumRenderDpr)-.01,
      'El DPR actual debe permanecer dentro del rango adaptativo permitido: '+JSON.stringify(renderResolution));
    manifest.renderResolution=renderResolution;
    const instancingDiagnostics=await page.evaluate(()=>{
      const scene=window.BABYLON?.EngineStore?.LastCreatedScene||null;
      const forest=typeof window.__ELSN_FOREST_INSTANCING_STATS__==='function'?window.__ELSN_FOREST_INSTANCING_STATS__():null;
      const rocks=typeof window.__ELSN_ROCK_INSTANCING__==='function'?window.__ELSN_ROCK_INSTANCING__():null;
      const meshes=scene?.meshes||[];
      return {
        forest,rocks,
        visibleTreeInstances:meshes.filter(mesh=>/^NorseForestTree_/.test(String(mesh?.name||''))&&mesh.isVisible!==false&&Number(mesh.visibility??1)>.01).length,
        parkedForestTemplateSources:meshes.filter(mesh=>mesh?.__elsnForestTemplateSource&&mesh.isVisible===true&&Number(mesh.visibility)>.99&&Number(mesh.getAbsolutePosition?.().y)<-1000).length,
        forestInstanceVisibilitySamples:meshes.filter(mesh=>/^NorseForestTree_/.test(String(mesh?.name||''))).slice(0,4).map(mesh=>({name:mesh.name,isVisible:mesh.isVisible,visibility:Number(mesh.visibility??1),enabled:mesh.isEnabled?.(),absoluteY:Number(mesh.getAbsolutePosition?.().y)})),
        visibleRockInstances:meshes.filter(mesh=>/^(?:graniteBoulder|rockFacet)_/.test(String(mesh?.name||''))&&mesh.isVisible!==false&&Number(mesh.visibility??1)>.01).length,
        rockInstanceVisibilitySamples:meshes.filter(mesh=>/^(?:graniteBoulder|rockFacet)_/.test(String(mesh?.name||''))).slice(0,4).map(mesh=>({name:mesh.name,isVisible:mesh.isVisible,visibility:Number(mesh.visibility??1),enabled:mesh.isEnabled?.(),absoluteY:Number(mesh.getAbsolutePosition?.().y)}))
      };
    });
    manifest.instancingDiagnostics=instancingDiagnostics;
    assert.ok(instancingDiagnostics.forest&&instancingDiagnostics.forest.templates===3&&instancingDiagnostics.forest.treeInstances>0&&instancingDiagnostics.forest.instanceMeshes>0&&instancingDiagnostics.forest.sourceMeshes>0&&instancingDiagnostics.forest.templateMeshes>0&&instancingDiagnostics.forest.perTreeGlbClones===0,
      'El bosque debe usar tres plantillas compartidas y árboles instanciados, sin clonar GLB por árbol: '+JSON.stringify(instancingDiagnostics));
    assert.ok(instancingDiagnostics.parkedForestTemplateSources===instancingDiagnostics.forest.templateMeshes&&instancingDiagnostics.visibleTreeInstances===instancingDiagnostics.forest.instanceMeshes&&instancingDiagnostics.forest.sourceVisibilityStrategy==='offscreen-template-roots',
      'Las fuentes deben conservar el batch activo con visibilidad propia cero y todas las instancias deben estar visibles: '+JSON.stringify(instancingDiagnostics));
    assert.ok(instancingDiagnostics.rocks&&instancingDiagnostics.rocks.instances>0&&instancingDiagnostics.rocks.instanceMeshes===instancingDiagnostics.rocks.instances*2&&instancingDiagnostics.rocks.sourceGeometryMeshes===2&&instancingDiagnostics.visibleRockInstances===instancingDiagnostics.rocks.instanceMeshes&&instancingDiagnostics.rocks.sourceVisibilityStrategy==='offscreen-source-geometry',
      'Las rocas minables deben compartir dos geometrías fuente y conservar visibles sus dos instancias por depósito: '+JSON.stringify(instancingDiagnostics));
    const npcUpgradeStartedAt=performance.now();
    try{
      await page.waitForFunction(()=>{
        const state=window.__ELSN_OPTIONAL_NPC_MODELS__;
        return state&&['ready-after-entry','optional-failed'].includes(state.state);
      },undefined,{timeout:150000,polling:250});
    }catch(error){
      const state=await page.evaluate(()=>window.__ELSN_OPTIONAL_NPC_MODELS__||null);
      manifest.npcUpgradeCompletion={state,elapsedMs:Number((performance.now()-npcUpgradeStartedAt).toFixed(1)),timedOut:true};
      throw new Error('La mejora visual de los guardianes no terminó después de entrar en la partida. Estado: '+JSON.stringify(state)+' · '+String(error?.message||error));
    }
    manifest.npcUpgradeCompletion=await page.evaluate(()=>window.__ELSN_OPTIONAL_NPC_MODELS__||null);
    manifest.npcUpgradeWaitMs=Number((performance.now()-npcUpgradeStartedAt).toFixed(1));
    const visualActorsBefore=await page.evaluate(()=>window.getGameVisualActorDiagnostics?.()||null);
    assert.ok(visualActorsBefore&&visualActorsBefore.gulls?.length===5,'Las cinco gaviotas deben estar presentes desde el primer fotograma de campaña: '+JSON.stringify(visualActorsBefore?.gulls));
    const npcVisualDiagnostics=await page.evaluate(()=>window.getGameNpcVisualDiagnostics?.()||null);
    manifest.npcVisualDiagnostics=npcVisualDiagnostics;
    if(npcVisualDiagnostics)await fs.promises.writeFile(path.join(OUT,'npc-visual-diagnostics.json'),JSON.stringify(npcVisualDiagnostics,null,2));
    assert.ok(visualActorsBefore,'Falta el diagnóstico visual del palo, los guerreros y las gaviotas.');
    assert.ok(npcVisualDiagnostics,'No se pudo obtener el diagnóstico visual bajo demanda de guerreros y aldeanos.');
    assert.equal(visualActorsBefore.playerClub.equipped,'club','El arsenal no conserva el palo inicial equipado.');
    assert.equal(visualActorsBefore.playerClub.holderEnabled,true,'El anclaje del palo no está activo.');
    assert.ok(visualActorsBefore.playerClub.visibleMeshCount>=3,'El palo inicial no tiene sus piezas visibles: '+JSON.stringify(visualActorsBefore.playerClub));
    assert.ok(visualActorsBefore.homeWarriors.length>=1,'No se registró ningún guardián humano en la escena: '+JSON.stringify(visualActorsBefore.homeWarriors));
    assert.ok(visualActorsBefore.homeWarriors.every(actor=>actor.rootEnabled&&(!actor.realHuman||(actor.bodyEnabled&&actor.modelRootEnabled&&actor.visibleMeshCount>0))),'Hay guardianes con raíz apagada o GLB montado incompleto; los cuerpos provisionales visibles se admiten mientras se actualiza el resto del grupo: '+JSON.stringify(visualActorsBefore.homeWarriors));
    const allWarriors=Array.isArray(npcVisualDiagnostics.warriors)?npcVisualDiagnostics.warriors:[];
    const allCivilians=Array.isArray(npcVisualDiagnostics.civilians)?npcVisualDiagnostics.civilians:[];
    const allHostileWarriors=Array.isArray(npcVisualDiagnostics.hostileEntities)?npcVisualDiagnostics.hostileEntities:[];
    const unrenderableWarriors=allWarriors.filter(actor=>actor.renderable!==true);
    const unrenderableCivilians=allCivilians.filter(actor=>actor.renderable!==true);
    const unrenderableHostileWarriors=allHostileWarriors.filter(actor=>actor.renderable!==true);
    assert.ok(allWarriors.length>0,'El inventario completo no contiene ningún guerrero: '+JSON.stringify(npcVisualDiagnostics));
    assert.equal(unrenderableWarriors.length,0,'Hay guerreros del roster completo sin modelo GLB listo ni cuerpo provisional renderizable: '+JSON.stringify(unrenderableWarriors));
    assert.equal(unrenderableCivilians.length,0,'Hay aldeanos del roster completo sin modelo GLB ni cuerpo provisional renderizable: '+JSON.stringify(unrenderableCivilians));
    assert.equal(unrenderableHostileWarriors.length,0,'Hay guerreros hostiles vivos sin modelo GLB ni cuerpo provisional renderizable: '+JSON.stringify(unrenderableHostileWarriors));
    const nearbyWarriors=allWarriors.filter(actor=>Number.isFinite(actor.distanceToPlayer)&&actor.distanceToPlayer<=115);
    // Match the civilian visibility hysteresis in updateNpcShadowLod: civilians
    // are fully drawn while visible until 90 m; warriors use the wider 126 m leave radius.
    const nearbyCivilians=allCivilians.filter(actor=>Number.isFinite(actor.distanceToPlayer)&&actor.distanceToPlayer<=90);
    assert.ok(nearbyWarriors.length>0,'El Inspector no encontró ningún guerrero en el área activa del jugador: '+JSON.stringify(npcVisualDiagnostics));
    const invisibleWarriors=nearbyWarriors.filter(actor=>actor.visualPresent!==true);
    assert.equal(invisibleWarriors.length,0,'Hay guerreros cercanos con jerarquía o malla visual ausente: '+JSON.stringify(invisibleWarriors));
    const invisibleCivilians=nearbyCivilians.filter(actor=>actor.visualPresent!==true);
    assert.equal(invisibleCivilians.length,0,'Hay aldeanos cercanos con cuerpo visual ausente: '+JSON.stringify(invisibleCivilians));
    assert.ok(nearbyWarriors.some(actor=>actor.realModelVisible===true),
      'No se ha demostrado ningún guerrero GLB visible cerca del jugador: '+JSON.stringify(nearbyWarriors));
    const closeHostiles=(visualActorsBefore.hostiles||[]).filter(actor=>actor.position&&Math.hypot(actor.position.x-(visualActorsBefore.playerPosition?.x||0),actor.position.z-(visualActorsBefore.playerPosition?.z||0))<20);
    assert.ok(closeHostiles.every(actor=>actor.rootEnabled&&actor.bodyEnabled&&actor.visibleMeshCount>0),'Hay un enemigo cercano con HUD/IA pero sin cuerpo 3D visible: '+JSON.stringify(closeHostiles));
    assert.equal(visualActorsBefore.gulls.length,5,'Calidad debe cargar las cinco gaviotas 3D: '+JSON.stringify(visualActorsBefore.gulls));
    assert.ok(visualActorsBefore.gulls.every(bird=>bird.rootEnabled&&bird.hasFlightRig&&bird.flightPlaying&&/^Fly(?:_|$)/i.test(bird.flightName||'')),'Hay una gaviota sin su rig o clip nativo Fly activo: '+JSON.stringify(visualActorsBefore.gulls));
    assert.ok(visualActorsBefore.playerClub.holderParentIsModelPivot,'El palo debe anclarse al pivote del modelo y seguir la mano mediante una pose recalculada.');
    assert.ok(Number.isFinite(visualActorsBefore.playerClub.holderHandDistance)&&visualActorsBefore.playerClub.holderHandDistance<1.5,'El anclaje del palo se ha separado de la mano: '+JSON.stringify(visualActorsBefore.playerClub));
    assert.ok(visualActorsBefore.gulls.every(bird=>bird.meshCount>0&&bird.visibleMeshCount>0&&bird.renderedMeshPosition&&bird.visualParentIsActor),'Hay una gaviota con jerarquía importada incompleta o sin malla visible: '+JSON.stringify(visualActorsBefore.gulls));
    const gullPositions=new Set(visualActorsBefore.gulls.map(bird=>bird.renderedMeshPosition?Math.round(bird.renderedMeshPosition.x*10)+':'+Math.round(bird.renderedMeshPosition.z*10):'missing'));
    assert.equal(gullPositions.size,5,'Las cinco gaviotas arrancaron superpuestas: '+JSON.stringify(visualActorsBefore.gulls));
    const gullRenderTicksBefore=await page.evaluate(()=>Number(window.__ELSN_GULL_FLIGHT_RENDER__?.frameTicks)||0);
    const gullFlightWaitStartedAt=performance.now();
    try{
      await page.waitForFunction(({beforeTicks,birds})=>{
        const render=window.__ELSN_GULL_FLIGHT_RENDER__,after=window.getGameVisualActorDiagnostics?.()?.gulls||[];
        if(!render||Number(render.frameTicks)<=beforeTicks||
          Number(render.registeredBirds)!==5||Number(render.updatedBirds)!==5||
          Number(render.updateErrors)!==0||Number(render.wingUpdateErrors)!==0||after.length!==5)return false;
        const poseDelta=(a,b)=>{
          if(!a||!b||a.kind!==b.kind)return 0;
          if(a.kind==='q')return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+Math.abs(a.z-b.z)+Math.abs(a.w-b.w);
          if(a.kind==='m'){
            const before=Array.isArray(a.values)?a.values:[],after=Array.isArray(b.values)?b.values:[];
            if(before.length!==after.length||!before.length)return 0;
            return before.reduce((sum,value,index)=>sum+Math.abs(Number(value)-Number(after[index])),0);
          }
          return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)+Math.abs(a.z-b.z);
        };
        return after.every((bird,index)=>{
          const before=birds[index],rootA=before?.actorWorldPosition,rootB=bird?.actorWorldPosition,meshA=before?.renderedMeshPosition,meshB=bird?.renderedMeshPosition;
          const actorDisplacement=rootA&&rootB?Math.hypot(rootB.x-rootA.x,rootB.z-rootA.z):0;
          const meshDisplacement=meshA&&meshB?Math.hypot(meshB.x-meshA.x,meshB.z-meshA.z):0;
          const leftMotion=poseDelta(before?.leftWingPose,bird?.leftWingPose);
          const rightMotion=poseDelta(before?.rightWingPose,bird?.rightWingPose);
          return Number(bird?.flightUpdateTicks)>Number(before?.flightUpdateTicks)&&actorDisplacement>1.0&&meshDisplacement>1.0&&Number(bird?.visibleMeshCount)>0&&bird?.visualParentIsActor===true&&leftMotion>.025&&rightMotion>.025;
        });
      },{beforeTicks:gullRenderTicksBefore,birds:visualActorsBefore.gulls},{timeout:60000,polling:250});
    }catch(error){
      const gullFlightWaitDiagnostic=await page.evaluate(({beforeTicks,birds})=>{
        const render=window.__ELSN_GULL_FLIGHT_RENDER__||null;
        const after=window.getGameVisualActorDiagnostics?.()?.gulls||[];
        return {
          beforeTicks,render,
          birds:after.map((bird,index)=>{
            const before=birds[index],actorA=before?.actorWorldPosition,actorB=bird?.actorWorldPosition,meshA=before?.renderedMeshPosition,meshB=bird?.renderedMeshPosition;
            return {
              name:bird?.name||bird?.rootName||bird?.flightName||String(index),
              beforeActorPosition:actorA||null,afterActorPosition:actorB||null,
              beforeRenderedMeshPosition:meshA||null,afterRenderedMeshPosition:meshB||null,
              visibleMeshCount:Number(bird?.visibleMeshCount)||0,visualParentIsActor:bird?.visualParentIsActor===true,
              beforeFlightTicks:Number(before?.flightUpdateTicks)||0,
              afterFlightTicks:Number(bird?.flightUpdateTicks)||0,
              beforeFlightElapsed:Number(before?.flightElapsed)||0,
              afterFlightElapsed:Number(bird?.flightElapsed)||0,
              beforeFlightCurrentFrame:Number(before?.flightCurrentFrame)||0,
              afterFlightCurrentFrame:Number(bird?.flightCurrentFrame)||0,
              beforeLeftWingPose:before?.leftWingPose||null,afterLeftWingPose:bird?.leftWingPose||null,
              beforeRightWingPose:before?.rightWingPose||null,afterRightWingPose:bird?.rightWingPose||null,
              actorDisplacement:actorA&&actorB?Math.hypot(actorB.x-actorA.x,actorB.z-actorA.z):0,
              renderedMeshDisplacement:meshA&&meshB?Math.hypot(meshB.x-meshA.x,meshB.z-meshA.z):0
            };
          })
        };
      },{beforeTicks:gullRenderTicksBefore,birds:visualActorsBefore.gulls});
      manifest.gullFlightWaitDiagnostic=gullFlightWaitDiagnostic;
      manifest.gullFlightWaitMs=Number((performance.now()-gullFlightWaitStartedAt).toFixed(1));
      await page.screenshot({path:path.join(OUT,'gull-flight-stall.png'),fullPage:true}).catch(()=>{});
      throw new Error('La prueba esperó 60 s y no confirmó desplazamiento de las cinco gaviotas desde el bucle real. Diagnóstico: '+
        JSON.stringify(gullFlightWaitDiagnostic)+' · '+String(error?.message||error));
    }
    manifest.gullFlightWaitMs=Number((performance.now()-gullFlightWaitStartedAt).toFixed(1));
    const gullRenderStateAfter=await page.evaluate(()=>window.__ELSN_GULL_FLIGHT_RENDER__||null);
    assert.ok(gullRenderStateAfter&&gullRenderStateAfter.active===true&&Number(gullRenderStateAfter.frameTicks)>gullRenderTicksBefore&&Number(gullRenderStateAfter.updateErrors)===0,'El callback real del motor no está actualizando la bandada sin errores: '+JSON.stringify(gullRenderStateAfter));
    const visualActorsAfter=await page.evaluate(()=>window.getGameVisualActorDiagnostics?.()||null);
    assert.ok(visualActorsAfter&&visualActorsAfter.gulls.length===5,'Se perdió la bandada tras el primer segundo.');
    for(let index=0;index<5;index++){
      const before=visualActorsBefore.gulls[index],after=visualActorsAfter.gulls[index],beforePosition=before?.actorWorldPosition,afterPosition=after?.actorWorldPosition;
      const meshBefore=before?.renderedMeshPosition,meshAfter=after?.renderedMeshPosition;
      const actorDisplacement=beforePosition&&afterPosition?Math.hypot(afterPosition.x-beforePosition.x,afterPosition.z-beforePosition.z):0;
      const meshDisplacement=meshBefore&&meshAfter?Math.hypot(meshAfter.x-meshBefore.x,meshAfter.z-meshBefore.z):0;
      assert.ok(Number(after?.flightUpdateTicks)>Number(before?.flightUpdateTicks),'La actualización de vuelo no avanzó para la gaviota '+index+': '+JSON.stringify({before,after}));
      assert.ok(actorDisplacement>.15&&meshDisplacement>.15,'La gaviota '+index+' no desplaza su malla GLB visible junto con el actor: '+JSON.stringify({before,after,actorDisplacement,meshDisplacement}));
    }
    manifest.visualActorAcceptance={before:visualActorsBefore,after:visualActorsAfter,npcVisualDiagnostics,gullRenderState:gullRenderStateAfter,gullRenderTicksBefore,allThreeSystemsVisible:true,gullsMoved:true,allWarriorsRenderizable:unrenderableWarriors.length===0,allCiviliansRenderizable:unrenderableCivilians.length===0,allHostileWarriorsRenderizable:unrenderableHostileWarriors.length===0,warriorsVisible:invisibleWarriors.length===0,civiliansVisible:invisibleCivilians.length===0,warriorGameCameraCapture:'warrior-game-camera-live.png'};
    // Move one real NPC into range only in this isolated browser test, then restore it.
    // Validate the billboard's live mesh and DynamicTexture directly. A compositor screenshot
    // is deliberately non-blocking: SwiftShader can stall Chromium's screenshot compositor
    // even while Babylon reports a live, rendered dialogue mesh.
    const npcDialogueVisualProbe = await page.evaluate(() => {
      const bridge = window.__ELSN_GAME_DIALOGUE_BRIDGE__;
      const snapshot = bridge?.getSnapshot?.();
      const npc = snapshot?.people?.find(person => person?.root &&
        typeof person.root.getAbsolutePosition === 'function' &&
        typeof person.root.setAbsolutePosition === 'function');
      if (!npc) return { ready: false, reason: 'no-movable-npc-root' };
      const root = npc.root;
      const original = root.getAbsolutePosition().clone();
      const player = snapshot.playerPosition;
      const BABYLON = window.BABYLON;
      const camera = snapshot.camera;
      let forward = new BABYLON.Vector3(0, 0, 1);
      try {
        if (camera && typeof camera.getDirection === 'function')
          forward = camera.getDirection(BABYLON.Axis.Z).normalize();
      } catch (_) {}
      const probePosition = new BABYLON.Vector3(
        Number(player.x) + forward.x * 3.6,
        Number(player.y) || original.y,
        Number(player.z) + forward.z * 3.6
      );
      window.__ELSN_DIALOGUE_SMOKE_RESTORE__ = () => {
        try { root.setAbsolutePosition(original); root.computeWorldMatrix(true); } catch (_) {}
        delete window.__ELSN_DIALOGUE_SMOKE_MOVE__;
        delete window.__ELSN_DIALOGUE_SMOKE_RESTORE__;
      };
      window.__ELSN_DIALOGUE_SMOKE_MOVE__ = (dx, dz) => {
        try {
          const current = root.getAbsolutePosition().clone();
          current.x += Number(dx) || 0;
          current.z += Number(dz) || 0;
          root.setAbsolutePosition(current);
          root.computeWorldMatrix(true);
          return { x: current.x, y: current.y, z: current.z };
        } catch (error) {
          return { error: String(error?.message || error) };
        }
      };
      root.setAbsolutePosition(probePosition);
      root.computeWorldMatrix(true);
      return {
        ready: true,
        npc: String(npc.name || root.name || 'NPC'),
        original: { x: original.x, y: original.y, z: original.z },
        probe: { x: probePosition.x, y: probePosition.y, z: probePosition.z },
        player: { x: player.x, y: player.y, z: player.z }
      };
    });
    manifest.npcDialogueVisualProbe = npcDialogueVisualProbe;
    assert.ok(npcDialogueVisualProbe.ready,
      'No se pudo preparar un NPC real para probar la burbuja: ' + JSON.stringify(npcDialogueVisualProbe));

    await page.waitForFunction(() => {
      const state = window.__ELSN_NPC_DIALOGUES__?.getSnapshot?.();
      return !!state && state.active === true && Number(state.nearbyCount) > 0;
    }, undefined, { timeout: 30000, polling: 100 }).catch(async error => {
      const diagnostics = await page.evaluate(() => {
        let bridge = null, bridgeError = '';
        try { bridge = window.__ELSN_GAME_DIALOGUE_BRIDGE__?.getSnapshot?.() ?? null; }
        catch (failure) { bridgeError = String(failure?.stack || failure); }
        return {
          bodyClass: document.body.className,
          introAriaHidden: document.getElementById('intro')?.getAttribute('aria-hidden') ?? null,
          bridgeError,
          bridgeActive: bridge?.active ?? null,
          peopleInWorld: bridge?.people?.length ?? null,
          playerPosition: bridge?.playerPosition ?? null,
          gameHealth: (() => {
            try {
              const health = window.getGameHealthDebug?.();
              return { gameStarted: health?.gameStarted ?? null, worldUpdateCount: health?.worldUpdateCount ?? null };
            } catch (failure) { return { error: String(failure) }; }
          })(),
          runtime: window.__ELSN_NPC_DIALOGUES__?.getSnapshot?.() ?? null
        };
      });
      manifest.npcDialogueWaitDiagnostic = diagnostics;
      await fs.promises.writeFile(path.join(OUT, 'npc-dialogue-wait-diagnostic.json'), JSON.stringify(diagnostics, null, 2));
      await page.screenshot({ path: path.join(OUT, 'npc-dialogue-wait-failure.png'), fullPage: true }).catch(() => {});
      throw new Error('El runtime de diálogos no detectó un NPC dentro del radio de proximidad: ' +
        JSON.stringify(diagnostics) + ' · ' + String(error?.message || error));
    });

    const smokeBubbleTriggered=await page.evaluate(id=>
      window.__ELSN_NPC_DIALOGUES__?.triggerSmokeBubble?.(id)===true,
      npcDialogueVisualProbe.npc
    );
    assert.ok(smokeBubbleTriggered,
      'El modo de prueba no pudo solicitar un diálogo inmediato para el NPC seleccionado: ' +
      JSON.stringify({npc:npcDialogueVisualProbe.npc,dialogue:await page.evaluate(()=>window.__ELSN_NPC_DIALOGUES__?.getSnapshot?.()||null)}));
    try {
      let dialogueVisualPollTimedOut=false;
      try {
        await page.waitForFunction(() => {
        const api = window.__ELSN_NPC_DIALOGUES__;
        const state = api?.getSnapshot?.();
        const proof = api?.captureVisualProof?.();
        return Number(state?.bubblesStarted) > 0 &&
          Number(state?.renderedBubbleCount) > 0 &&
          Array.isArray(state?.activeBubbleTexts) &&
          state.activeBubbleTexts.some(item => typeof item?.text === 'string' && item.text.trim().length > 0) &&
          proof?.ready === true &&
          proof?.meshEnabled === true &&
          proof?.meshVisible === true &&
          proof?.meshReady === true &&
          proof?.screenInViewport === true &&
          proof?.messagePainted === true &&
          proof?.texture?.width === 768 &&
          proof?.texture?.height === 384 &&
          proof?.texture?.vScale === 1 &&
          proof?.texture?.vOffset === 0 &&
          proof?.uploadInvertY === true;
        }, undefined, { timeout: 15000, polling: 100 });
      } catch(pollError) {
        // SwiftShader can starve Playwright's polling loop while a complete frame is
        // being composited. Re-read the real Babylon billboard below and accept only
        // if the final mesh, text, texture and viewport checks all pass synchronously.
        dialogueVisualPollTimedOut=true;
        manifest.npcDialogueVisualPollWarning=String(pollError?.message||pollError);
      }
      const visualEvidence = await page.evaluate(() => {
        const state = window.__ELSN_NPC_DIALOGUES__.getSnapshot();
        const proof = window.__ELSN_NPC_DIALOGUES__.captureVisualProof(true);
        const { dataUrl, ...metadata } = proof;
        return { state, proof: metadata, dataUrl };
      });
      assert.ok(visualEvidence.proof?.ready && visualEvidence.proof?.meshEnabled === true &&
        visualEvidence.proof?.meshVisible === true && visualEvidence.proof?.meshReady === true &&
        visualEvidence.proof?.screenInViewport === true && visualEvidence.proof?.messagePainted === true &&
        visualEvidence.proof?.texture?.width === 768 && visualEvidence.proof?.texture?.height === 384 &&
        visualEvidence.proof?.texture?.vScale === 1 && visualEvidence.proof?.texture?.vOffset === 0 &&
        visualEvidence.proof?.uploadInvertY === true && visualEvidence.proof?.screenPosition &&
        visualEvidence.dataUrl?.startsWith('data:image/png;base64,'),
        'La burbuja NPC no está realmente visible y renderizable dentro del viewport: ' +
        JSON.stringify({pollTimedOut:dialogueVisualPollTimedOut,state:visualEvidence.state,proof:visualEvidence.proof}));
      assert.ok(visualEvidence.proof?.worldPosition,
        'La prueba de diálogo no capturó la posición mundial de la tarjeta.');
      const dialogueMove = await page.evaluate(() =>
        window.__ELSN_DIALOGUE_SMOKE_MOVE__?.(1.65, 0.85) || null);
      assert.ok(dialogueMove && !dialogueMove.error,
        'No se pudo desplazar el NPC de prueba: ' + JSON.stringify(dialogueMove));
      await page.waitForFunction(({ before }) => {
        const proof = window.__ELSN_NPC_DIALOGUES__?.captureVisualProof?.();
        if (!proof?.worldPosition) return false;
        const dx = proof.worldPosition.x - before.x;
        const dz = proof.worldPosition.z - before.z;
        return Math.hypot(dx, dz) >= 1.35;
      }, { before: visualEvidence.proof.worldPosition }, { timeout: 5000, polling: 50 });
      const dialogueAttachmentMotion = await page.evaluate(before => {
        const proof = window.__ELSN_NPC_DIALOGUES__?.captureVisualProof?.();
        if (!proof?.worldPosition) return null;
        const dx = proof.worldPosition.x - before.x;
        const dy = proof.worldPosition.y - before.y;
        const dz = proof.worldPosition.z - before.z;
        return {
          before,
          after: proof.worldPosition,
          displacementMeters: Number(Math.hypot(dx, dz).toFixed(3)),
          verticalDeltaMeters: Number(dy.toFixed(3)),
          anchorMode: proof.anchorMode,
          parentName: proof.parentName
        };
      }, visualEvidence.proof.worldPosition);
      assert.ok(dialogueAttachmentMotion && dialogueAttachmentMotion.displacementMeters >= 1.35,
        'La tarjeta de diálogo no acompañó el desplazamiento real del NPC: ' +
        JSON.stringify(dialogueAttachmentMotion));
      manifest.npcDialogueAttachmentMotion = dialogueAttachmentMotion;
      // Chromium's full-page compositor screenshot can stall for 20s under SwiftShader,
      // even after Babylon confirms the billboard is enabled, ready and inside the viewport.
      // Keep that optional evidence separate from the deterministic live-render proof.
      let dialogueScreenshotCaptured=false;
      try{
        const dialogueScreen=await page.screenshot({path:path.join(OUT,'npc-dialogue-screen.png'),timeout:3000,animations:'disabled'});
        dialogueScreenshotCaptured=dialogueScreen.length>5000;
      }catch(screenshotError){
        manifest.npcDialogueScreenshotWarning=String(screenshotError?.message||screenshotError);
      }
      manifest.npcDialogueSmoke = {
        ...visualEvidence.state,
        billboardTextureReady: true,
        textureUploadOrientationVerified: true,
        renderedBubbleVerified: visualEvidence.proof.ready===true && visualEvidence.proof.meshEnabled===true && visualEvidence.proof.meshVisible===true && visualEvidence.proof.meshReady===true && visualEvidence.proof.screenInViewport===true && visualEvidence.proof.messagePainted===true,
        visualScreenshotCaptured: dialogueScreenshotCaptured,
        visualEvidenceFile: 'npc-dialogue-texture.png',
        visualScreenshotFile: dialogueScreenshotCaptured?'npc-dialogue-screen.png':null,
        visualScreenshotIsOptionalUnderSoftwareRenderer:true,
        visualPollingRecoveredAfterTimeout:dialogueVisualPollTimedOut,
        visualProof: visualEvidence.proof,
        visualProbe: 'temporary-npc-near-player'
      };
      await fs.promises.writeFile(
        path.join(OUT, 'npc-dialogue-texture.png'),
        Buffer.from(visualEvidence.dataUrl.slice('data:image/png;base64,'.length), 'base64')
      );
      await fs.promises.writeFile(
        path.join(OUT, 'npc-dialogue-render-state.json'),
        JSON.stringify(manifest.npcDialogueSmoke, null, 2)
      );
    } catch (error) {
      manifest.npcDialogueSmoke = await page.evaluate(() => ({
        ...window.__ELSN_NPC_DIALOGUES__?.getSnapshot?.(),
        billboardTextureReady: false,
        textureUploadOrientationVerified: false,
        renderedBubbleVerified: false,
        visualProof: window.__ELSN_NPC_DIALOGUES__?.captureVisualProof?.() || null
      }));
      await fs.promises.writeFile(path.join(OUT, 'npc-dialogue-render-state-failure.json'),
        JSON.stringify(manifest.npcDialogueSmoke, null, 2));
      throw new Error('La burbuja NPC no superó la comprobación de malla y textura: ' +
        JSON.stringify(manifest.npcDialogueSmoke) + ' · ' + String(error?.message || error));
    } finally {
      await page.evaluate(() => {
        try { window.__ELSN_DIALOGUE_SMOKE_RESTORE__?.(); } catch (_) {}
      });
    }
    // Wait for the real campaign world to finish its first selection/update cycles.
    const spatialFilterWaitStartedAt = performance.now();
    await page.waitForFunction(() => {
      const background = window.__ELSN_SPATIAL_INDEX_BACKGROUND__ || null;
      const state = window.__ELSN_SPATIAL_SELECTION__ || null;
      if (background?.state === 'failed' || background?.state === 'failed-before-entry') return true;
      return background?.state === 'ready' &&
        state?.enabled === true &&
        Number(state.sceneMeshCount) >= 512 &&
        Number(state.staticIndexedMeshCount) >= 512 &&
        state.dynamicFilterEnabled === true &&
        Number(state.dynamicFilterPasses) > 0 &&
        Number(state.dynamicFilterLastCandidates) > 0;
    }, undefined, { timeout: 90000, polling: 150 });
    manifest.spatialSelectionWaitMs = Number((performance.now() - spatialFilterWaitStartedAt).toFixed(1));
    const spatialAcceptance = await page.evaluate(() => ({
      background: window.__ELSN_SPATIAL_INDEX_BACKGROUND__ || null,
      selection: window.__ELSN_SPATIAL_SELECTION__ || null
    }));
    manifest.spatialIndexBackground = spatialAcceptance.background;
    manifest.spatialSelection = spatialAcceptance.selection;
    assert.equal(manifest.spatialIndexBackground?.state, 'ready',
      'El índice espacial de la partida no llegó a estado ready: ' +
      JSON.stringify(spatialAcceptance));
    assert.ok(manifest.spatialSelection?.enabled === true,
      'La compilación no activó la selección espacial Babylon en la escena principal: ' +
      JSON.stringify(manifest.spatialSelection));
    assert.ok(Number(manifest.spatialSelection.sceneMeshCount) >= 512,
      'La selección espacial se construyó antes de terminar el montaje de la escena.');
    assert.ok(Number(manifest.spatialSelection.dynamicMeshCount) > 0,
      'No se registraron meshes dinámicos; los actores y efectos podrían quedar fuera de la selección.');
    assert.ok(Number(manifest.spatialSelection.staticIndexedMeshCount) >= Number(manifest.spatialSelection.sceneMeshCount) * 0.20,
      'El octree no está indexando una base suficiente de geometría estática: ' +
      JSON.stringify(manifest.spatialSelection));
    assert.ok(Number(manifest.spatialSelection.dynamicContentRatio) < 0.80,
      'La lista dinámica supera el presupuesto validado para la escena: ' +
      JSON.stringify(manifest.spatialSelection));
    assert.equal(manifest.spatialSelection.dynamicFilterEnabled, true,
      'La integración con getActiveMeshCandidates debe estar activa en la escena real.');
    assert.equal(manifest.spatialSelection.dynamicProviderSuppressed, true,
      'Babylon debe consultar el octree estático sin concatenar automáticamente toda la lista dinámica.');
    assert.ok(Number(manifest.spatialSelection.actorBoundsGroupCount) > 0 &&
      Number(manifest.spatialSelection.actorBoundsGroupedMeshCount) >= 2,
      'La escena real debe agrupar al menos un actor rígido y sus mallas bajo una sola prueba de límites.');
    assert.ok(Number(manifest.spatialSelection.actorBoundsGroupsChecked) > 0,
      'La selección real debe evaluar grupos de actores mediante sus límites conservadores.');
    assert.ok(Number(manifest.spatialSelection.dynamicFilterLastUngroupedChecks) >= 0,
      'La ruta de fallback debe contabilizar rigs, partículas y objetos dinámicos no agrupables.');
    assert.ok(Number(manifest.spatialSelection.dynamicFilterPasses) > 0 && Number(manifest.spatialSelection.dynamicFilterLastCandidates) > 0,
      'El filtro de candidatos dinámicos debe haberse ejecutado en el juego real.');
    assert.ok(Number(manifest.spatialSelection.dynamicFilterLastSelected) > 0,
      'El filtro debe conservar candidatos dinámicos visibles.');
    assert.ok(Number(manifest.spatialSelection.dynamicFilterLastCulled) >= 0 && Number(manifest.spatialSelection.dynamicFilterErrors) === 0,
      'El filtro debe registrar su trabajo sin errores; los objetos dudosos deben permanecer visibles.');
    // Verify the built scene is actually using shared GPU geometry instances,
    // not merely passing source-code checks while retaining per-object GLB clones.
    const instancingState = await page.evaluate(() => ({
      forest: typeof window.__ELSN_FOREST_INSTANCING_STATS__ === 'function'
        ? window.__ELSN_FOREST_INSTANCING_STATS__() : null,
      forestModels: window.__ELSN_FOREST_TREES__ || null,
      rocks: typeof window.__ELSN_ROCK_INSTANCING__ === 'function'
        ? window.__ELSN_ROCK_INSTANCING__() : null
    }));
    manifest.forestInstancing = instancingState.forest;
    manifest.forestModels = instancingState.forestModels;
    manifest.rockInstancing = instancingState.rocks;
    assert.equal(instancingState.forestModels?.ready, true,
      'Los tres modelos de bosque deben estar cargados antes de validar las instancias.');
    assert.equal(Number(instancingState.forest?.templates), 3,
      'Cada especie forestal debe tener una única plantilla fuente compartida.');
    assert.ok(Number(instancingState.forest?.treeInstances) > 0 &&
      Number(instancingState.forest?.instanceMeshes) > 0 &&
      instancingState.forest?.sharedGeometry === true &&
      Number(instancingState.forest?.perTreeGlbClones) === 0,
      'La escena real debe representar árboles con InstancedMesh y geometría compartida, sin clonar GLB por ejemplar.');
    assert.equal(Number(instancingState.rocks?.sourceGeometryMeshes), 2,
      'Las rocas deben reutilizar exactamente dos geometrías fuente (cuerpo y faceta).');
    assert.ok(Number(instancingState.rocks?.instanceMeshes) === Number(instancingState.rocks?.instances) * 2 &&
      instancingState.rocks?.sharedGeometry === true,
      'Cada depósito de roca debe usar dos instancias de las geometrías compartidas.');
    // Verify the inspector is connected to the real Babylon scene, not a mocked snapshot.
    manifest.worldInspection = await page.evaluate(() => {
      if (typeof window.getGameWorldInspectionSnapshot !== 'function') {
        return { available: false, reason: 'getGameWorldInspectionSnapshot is not exposed by the built game.' };
      }
      const snapshot = window.getGameWorldInspectionSnapshot({
        includeMeshes: true, maxMeshes: 10000, maxActors: 180
      });
      const actorCounts = Object.fromEntries(
        ['hostileVillageGuards','campGuards','companions','enemyShipCrew','wildlife','ambientPeople','ambientBirds']
          .map(key => [key, snapshot.actors?.[key]?.count ?? null])
      );
      return {
        available: true,
        kind: snapshot.kind,
        schemaVersion: snapshot.schemaVersion,
        gameStarted: snapshot.runtime?.gameStarted ?? null,
        worldUpdateCount: snapshot.runtime?.worldUpdateCount ?? null,
        fps: snapshot.runtime?.fps ?? null,
        scene: {
          meshCount: snapshot.scene?.meshCount ?? null,
          transformNodeCount: snapshot.scene?.transformNodeCount ?? null,
          textureCount: snapshot.scene?.textureCount ?? null,
          animationGroupCount: snapshot.scene?.animationGroupCount ?? null
        },
        islands: {
          count: snapshot.islands?.count ?? null,
          complete: snapshot.islands?.complete ?? false
        },
        terrain: snapshot.terrain,
        terrainObjects: snapshot.terrainObjects ? {
          checkedCount: snapshot.terrainObjects.checkedCount,
          candidateCount: snapshot.terrainObjects.candidateCount,
          fullyBuriedCount: snapshot.terrainObjects.fullyBuriedCount,
          penetratingCount: snapshot.terrainObjects.penetratingCount,
          unmeasurableCount: snapshot.terrainObjects.unmeasurableCount,
          complete: snapshot.terrainObjects.complete,
          truncated: snapshot.terrainObjects.truncated,
          terrainHeightSource: snapshot.terrainObjects.terrainHeightSource,
          items: snapshot.terrainObjects.items
        } : null,
        collisions: {
          sceneCollisionsEnabled: snapshot.collisions?.sceneCollisionsEnabled ?? null,
          collisionEnabledMeshCount: snapshot.collisions?.collisionEnabledMeshCount ?? null,
          customColliderCount: snapshot.collisions?.customColliderCount ?? null,
          invalidPositionCount: snapshot.collisions?.invalidPositionCount ?? null
        },
        meshInventory: {
          count: snapshot.meshes?.count ?? null,
          returned: snapshot.meshes?.returned ?? null,
          truncated: snapshot.meshes?.truncated ?? null,
          invalidTransformCount: snapshot.meshes?.invalidTransformCount ?? null
        },
        structures: {
          registeredCount: snapshot.structures?.registeredCount ?? null,
          auditAvailable: snapshot.structures?.auditAvailable ?? false,
          auditTotal: snapshot.structures?.audit?.total ?? null
        },
        player: snapshot.actors?.player ?? null,
        wildlife: snapshot.actors?.wildlife ?? null,
        ambientBirds: snapshot.actors?.ambientBirds ?? null,
        actorCounts
      };
    });
    assert.equal(manifest.worldInspection.available, true,
      'La página construida no expone la API de inspección de Babylon.js: ' +
      JSON.stringify(manifest.worldInspection));
    assert.equal(manifest.worldInspection.kind, 'babylon-world-inspection');
    assert.equal(manifest.worldInspection.gameStarted, true,
      'La captura Babylon debe tomarse después de iniciar la campaña real.');
    assert.ok(manifest.worldInspection.worldUpdateCount > 0,
      'La captura Babylon debe observar al menos un tick real del bucle de actualización.');
    assert.equal(manifest.worldInspection.actorCounts.wildlife, 3,
      'La captura de arranque debe contener los tres animales terrestres obligatorios.');
    assert.equal(manifest.worldInspection.wildlife?.returned?.length, 3,
      'La captura debe incluir el inventario individual de los tres animales.');
    assert.deepEqual([...new Set(manifest.worldInspection.wildlife.returned.map(animal => animal.kind))].sort(),
      ['deer','stag','wolf'], 'La isla inicial debe contener ciervo, ciervo macho y lobo.');
    for (const animal of manifest.worldInspection.wildlife.returned) {
      assert.ok(animal.visualIntegrity?.hasMeshes && animal.visualIntegrity?.hasSkinnedMesh &&
        animal.visualIntegrity?.hasSkeleton && animal.visualIntegrity?.hasSkinnedMeshFrustumProtection && animal.visualIntegrity?.hasFinitePosition &&
        animal.visualIntegrity?.hasVisibleGeometry && animal.visualIntegrity?.hasFiniteBounds &&
        animal.visualIntegrity?.plausibleBounds,
        'Fauna con rig, geometría, límites o escala incorrectos: ' + JSON.stringify(animal));
      assert.ok(animal.skeletons?.some(skeleton => Number(skeleton.boneCount) >= 12),
        'Fauna sin esqueleto suficiente: ' + JSON.stringify(animal));
      assert.ok(Array.isArray(animal.animationGroups) && animal.animationGroups.length > 0 &&
        animal.animationGroups.some(group => Number(group.targetedAnimations) > 0),
        'Fauna sin clips dirigidos al esqueleto: ' + JSON.stringify(animal));
      const textureState=animal.textureReadiness||{};
      assert.equal(textureState.complete,true,
        'La comprobación de carga de texturas no se completó: ' + JSON.stringify(animal));
      // Some GLBs are intentionally material-coloured and contain no image textures.
      // Null counters mean "no active texture objects", not pending/unknown textures.
      assert.equal(Number(textureState.pending??0),0,
        'La fauna no puede entrar con texturas pendientes: ' + JSON.stringify(animal));
      assert.equal(Number(textureState.unknown??0),0,
        'La disponibilidad de texturas debe ser verificable: ' + JSON.stringify(animal));
      if(Number(textureState.count)>0)assert.equal(Number(textureState.ready),Number(textureState.count),
        'Hay texturas activas que no terminaron de prepararse: ' + JSON.stringify(animal));
      const drawableMeshes=(animal.meshes||[]).filter(mesh=>Number(mesh.vertices)>0);
      assert.ok(drawableMeshes.length>0&&drawableMeshes.every(mesh=>!!mesh.material),
        'La fauna tiene geometría sin material asignado: ' + JSON.stringify(animal));
    }
    assert.equal(manifest.worldInspection.actorCounts.ambientBirds,5,
      'La captura debe contener las cinco gaviotas reales del perfil Calidad.');
    assert.equal(manifest.worldInspection.ambientBirds?.returned?.length,5,
      'La captura debe conservar la ficha individual de cada gaviota.');
    for(const bird of manifest.worldInspection.ambientBirds.returned){
      assert.ok(bird.visualIntegrity?.hasMeshes&&bird.visualIntegrity?.hasFinitePosition&&
        bird.visualIntegrity?.hasVisibleGeometry&&bird.visualIntegrity?.hasFiniteBounds&&
        bird.visualIntegrity?.plausibleBounds,
        'Gaviota con geometría, posición o límites inválidos: '+JSON.stringify(bird));
      assert.equal(bird.flightRig?.complete,true,
        'La gaviota no tiene sus nueve articulaciones de vuelo: '+JSON.stringify(bird));
      assert.equal(bird.flightRig?.partCount,9,
        'El rig de vuelo debe contener nueve pivotes: '+JSON.stringify(bird.flightRig));
      assert.equal(bird.flightRig?.animationPlaying,true,
        'La animación de vuelo de una gaviota está detenida: '+JSON.stringify(bird.flightRig));
      assert.ok(Number(bird.flightRig?.targetedAnimations)>=100,
        'La animación de vuelo no tiene pistas dirigidas: '+JSON.stringify(bird.flightRig));
      assert.match(String(bird.flightRig?.animationGroupName||''),/fly/i,
        'La gaviota no está reproduciendo el clip Fly nativo del GLB: '+JSON.stringify(bird.flightRig));
      const textureState=bird.textureReadiness||{};
      assert.equal(Number(textureState.pending??0),0,
        'La gaviota tiene texturas pendientes: '+JSON.stringify(bird));
      assert.equal(Number(textureState.unknown??0),0,
        'La disponibilidad de texturas de la gaviota no se puede verificar: '+JSON.stringify(bird));
    }
    manifest.wildlifeVisualCapture = {
      ...(await captureGameCameraEvidence(page, 'wildlife-world-capture.png', 'fauna dentro de la partida')),
      capturedAt: new Date().toISOString(),
      viewport: await page.evaluate(() => ({ width: innerWidth, height: innerHeight, devicePixelRatio }))
    };
    assert.equal(manifest.worldInspection.islands.count, 13,
      'La captura del mundo no contiene las 13 islas.');
    assert.equal(manifest.worldInspection.islands.complete, true);
    assert.equal(manifest.worldInspection.terrain.islandsSampled, 13,
      'No se pudieron muestrear las alturas de las 13 islas.');
    assert.ok(manifest.worldInspection.terrainObjects,
      'No se obtuvo la auditoría de objetos frente al terreno.');
    assert.equal(manifest.worldInspection.terrainObjects.complete, true,
      'La auditoría no cubrió todo el inventario de mallas.');
    assert.ok(manifest.worldInspection.terrainObjects.items.every(item =>
      Number.isFinite(item.worldPosition?.x) &&
      Number.isFinite(item.worldPosition?.y) &&
      Number.isFinite(item.worldPosition?.z) &&
      Number.isFinite(item.bounds?.min?.y) &&
      Number.isFinite(item.bounds?.max?.y) &&
      Number.isFinite(item.terrain?.centerGroundY)),
      'Un candidato del terreno no tiene coordenadas y alturas mundiales verificables.');

    assert.ok(manifest.worldInspection.scene.meshCount > 0,
      'La escena de Babylon no contiene mallas en el snapshot.');
    assert.ok(manifest.worldInspection.meshInventory.returned > 0,
      'No se devolvió el inventario de mallas.');
    assert.ok(manifest.worldInspection.player,
      'El jugador no aparece en el snapshot del mundo.');

    const perf20s = await page.evaluate(async () => {
      const start = performance.now();
      let frames = 0, frameIntervals = 0, totalFrameMs = 0, maxFrameMs = 0, lastFrameAt = null;
      let rafErrors = 0, rafId = 0, rafScheduled = 0, stopFrameObserver = false;
      const runtimeSamples = [];
      const sampleErrors = [];
      if (typeof window.getGamePerformanceSnapshot !== "function") {
        throw new Error("Falta getGamePerformanceSnapshot(); no se usará el diagnóstico completo dentro de la medición.");
      }
      const captureRuntime = () => {
        try {
          const health = window.getGamePerformanceSnapshot();
          const runtime = health?.runtime || {};
          const frame = runtime.frameTimingMs || {};
          runtimeSamples.push({
            capturedAt: new Date().toISOString(),
            sampleSource: "getGamePerformanceSnapshot",
            fps: runtime.fps ?? health?.fps ?? null,
            targetFps: runtime.performanceAssessment?.targetFps ?? null,
            frameTiming: {
              p50Ms: frame.p50 ?? null, p95Ms: frame.p95 ?? null,
              p99Ms: frame.p99 ?? null, maxMs: frame.max ?? null
            },
            cpu: {
              worldUpdateMs: runtime.worldUpdateMs ?? null,
              renderCpuMs: runtime.renderCpuMs ?? null,
              preWorldMaintenanceMs: runtime.preWorldMaintenanceMs ?? null,
              preWorldMaintenanceTimings: runtime.preWorldMaintenanceTimings ?? null,
              worldPhaseTimings: runtime.worldPhaseTimings ?? null
            },
            sceneTimings: {
              frameMs: runtime.sceneFrameMs ?? null,
              activeMeshesEvaluationMs: runtime.activeMeshesEvaluationMs ?? null,
              renderTargetsMs: runtime.renderTargetsMs ?? null,
              cameraRenderMs: runtime.cameraRenderMs ?? null,
              shaderCompilationMs: runtime.shaderCompilationMs ?? null
            },
            gpu: {
              frameMs: runtime.engineGpuFrameMs ?? null,
              sceneRenderMs: runtime.sceneRenderMs ?? null,
              timerQueryStatus: runtime.gpuTimerQueryStatus ?? null,
              timerQueryExtension: runtime.gpuTimerQueryExtension ?? null,
              device: runtime.gpuDeviceTelemetry ?? null
            },
            scene: {
              drawCalls: runtime.drawCalls ?? runtime.sceneDrawCalls ?? null,
              activeMeshes: runtime.activeMeshes ?? null,
              meshCount: runtime.meshCount ?? null,
              totalVertices: runtime.totalVertices ?? null,
              graphicsProfile: runtime.graphicsProfile ?? null,
              profileDiagnosticsEnabled: runtime.profileDiagnosticsEnabled ?? false,
              engineBackend: runtime.engineBackend ?? null,
              gpuRenderer: runtime.gpuRenderer ?? null,
              renderWidth: runtime.renderWidth ?? null,
              renderHeight: runtime.renderHeight ?? null,
              renderDpr: runtime.renderDpr ?? null,
              waterUpdateMs: runtime.waterUpdateMs ?? null,
              waterNormalMs: runtime.waterNormalMs ?? null,
              waterReflectionMeshes: runtime.waterReflectionMeshes ?? null,
              grassInstances: runtime.grassInstances ?? null,
              grassBatches: runtime.grassBatches ?? null,
              activeWorldShadowCasters: runtime.activeWorldShadowCasters ?? null,
              mapDrawMs: runtime.mapDrawMs ?? null,
              mapDrawMaxMs: runtime.mapDrawMaxMs ?? null,
              habitableAuditMs: runtime.habitableAuditMs ?? null,
              habitableAuditMaxMs: runtime.habitableAuditMaxMs ?? null
            }
          });
        } catch (error) {
          sampleErrors.push(String(error?.stack || error).slice(0, 1200));
        }
      };
      const scheduleNextFrame = label => {
        try {
          rafId = requestAnimationFrame(observeFrame);
          rafScheduled++;
        } catch (error) {
          rafErrors++;
          sampleErrors.push(label + ": " + String(error?.message || error));
          stopFrameObserver = true;
        }
      };
      const observeFrame = now => {
        if (stopFrameObserver) return;
        if (lastFrameAt !== null) {
          const frameMs = now - lastFrameAt;
          if (Number.isFinite(frameMs) && frameMs > 0) {
            frameIntervals++;
            totalFrameMs += frameMs;
            maxFrameMs = Math.max(maxFrameMs, frameMs);
          }
        }
        lastFrameAt = now;
        frames++;
        scheduleNextFrame("requestAnimationFrame");
      };
      const rafSupported = typeof requestAnimationFrame === "function";
      if (rafSupported) scheduleNextFrame("requestAnimationFrame inicial");
      else {
        rafErrors++;
        sampleErrors.push("requestAnimationFrame no está disponible.");
      }
      // Drop loading-screen history so old startup stalls cannot pollute the
      // measured in-game P95/P99 window.
      window.getGamePerformanceSnapshot({ resetFrameSamples: true });
      captureRuntime();
      const sampleTimer = setInterval(captureRuntime, 1000);
      // Keep exactly one RAF chain alive for the entire observation window. Never
      // cancel a pending frame just because the renderer needs more than 250 ms.
      await new Promise(resolve => setTimeout(resolve, 20000));
      clearInterval(sampleTimer);
      stopFrameObserver = true;
      if (rafId && typeof cancelAnimationFrame === "function") {
        try { cancelAnimationFrame(rafId); } catch (_) {}
      }
      captureRuntime();
      const memory = performance.memory ? {
        usedJSHeapSize: performance.memory.usedJSHeapSize,
        totalJSHeapSize: performance.memory.totalJSHeapSize,
        jsHeapLimit: performance.memory.jsHeapSizeLimit
      } : null;
      const median = getter => {
        const values = runtimeSamples.map(getter).filter(value => typeof value === "number" && Number.isFinite(value)).sort((a,b)=>a-b);
        if (!values.length) return null;
        const mid = Math.floor(values.length / 2);
        return Number((values.length % 2 ? values[mid] : (values[mid-1]+values[mid])/2).toFixed(3));
      };
      let adaptiveResolutionAcceptance = { available: false, passed: false, reason: 'adaptive-test-hook-unavailable' };
      try {
        if (typeof window.__ELSN_ADAPTIVE_RESOLUTION_TEST__ === 'function') {
          adaptiveResolutionAcceptance = window.__ELSN_ADAPTIVE_RESOLUTION_TEST__();
        }
      } catch (error) {
        adaptiveResolutionAcceptance = { available: true, passed: false, error: String(error?.stack || error) };
      }
      const durationMs = performance.now() - start;
      return {
        durationMs: Number(durationMs.toFixed(1)),
        frames,
        frameIntervals,
        rafWaitTimeouts: 0,
        rafErrors,
        rafSupported,
        rafScheduled,
        frameWaitTimeoutMs: null,
        averageFps: Number((frames / (durationMs / 1000)).toFixed(1)),
        averageFrameMs: frameIntervals ? Number((totalFrameMs / frameIntervals).toFixed(2)) : null,
        maxFrameMs: Number(maxFrameMs.toFixed(2)),
        runtimeSampleCount: runtimeSamples.length,
        runtimeSamples,
        adaptiveResolutionAcceptance,
        sampleErrors,
        runtimeStageMedians: {
          worldUpdateMs: median(sample => sample.cpu.worldUpdateMs),
          renderCpuMs: median(sample => sample.cpu.renderCpuMs),
          preWorldMaintenanceMs: median(sample => sample.cpu.preWorldMaintenanceMs),
          sceneFrameMs: median(sample => sample.sceneTimings.frameMs),
          activeMeshesEvaluationMs: median(sample => sample.sceneTimings.activeMeshesEvaluationMs),
          renderTargetsMs: median(sample => sample.sceneTimings.renderTargetsMs),
          cameraRenderMs: median(sample => sample.sceneTimings.cameraRenderMs),
          shaderCompilationMs: median(sample => sample.sceneTimings.shaderCompilationMs),
          gpuFrameMs: median(sample => sample.gpu.frameMs),
          sceneRenderMs: median(sample => sample.gpu.sceneRenderMs),
          p95Ms: median(sample => sample.frameTiming.p95Ms),
          p99Ms: median(sample => sample.frameTiming.p99Ms)
        },
        jsHeap: memory
      };
    });
    manifest.performanceFirst20s = perf20s;
    assert.equal(perf20s.adaptiveResolutionAcceptance?.available, true,
      'El perfil Calidad no expuso la prueba de resolución interna adaptativa.');
    assert.equal(perf20s.adaptiveResolutionAcceptance?.passed, true,
      'La resolución adaptativa no conservó la escala bajo presión CPU, no bajó escala ante presión GPU, no recuperó margen o alteró recursos gráficos: ' + JSON.stringify(perf20s.adaptiveResolutionAcceptance));
    assert.equal(perf20s.adaptiveResolutionAcceptance?.restored, true,
      'La prueba sintética no restauró la resolución original al terminar.');
    // Software rendering is useful for functional regression, but it is not a valid
    // proxy for Adreno/desktop GPU performance. Preserve raw timings without reporting
    // them as handset FPS acceptance.
    const performanceRuntimeSample = perf20s.runtimeSamples[perf20s.runtimeSamples.length - 1] || null;
    const performanceRenderer = String(manifest.runnerWebglPreflight?.renderer || manifest.renderer || performanceRuntimeSample?.scene?.gpuRenderer || '');
    const softwarePerformanceRenderer = /SwiftShader|llvmpipe|software renderer|software raster/i.test(performanceRenderer);
    const performanceProfileEnabled = perf20s.runtimeSamples.some(sample => sample.scene?.profileDiagnosticsEnabled === true);
    const rafAttempts = perf20s.rafScheduled + perf20s.rafErrors;
    const rafCoveragePct = rafAttempts > 0 ? Number((perf20s.frames / rafAttempts * 100).toFixed(1)) : 0;
    const hardwarePerformanceEvidenceValid = !softwarePerformanceRenderer && perf20s.frames >= 60 && perf20s.averageFps >= 20 && rafCoveragePct >= 80;
    perf20s.performanceEvidence = {
      status: softwarePerformanceRenderer ? 'non-representative-software-renderer'
        : (hardwarePerformanceEvidenceValid ? 'hardware-renderer-observed' : 'inconclusive-frame-capture'),
      renderer: performanceRenderer || null,
      rendererSource:manifest.runnerWebglPreflight?.renderer?'runner-webgl-preflight':(manifest.renderer?'Babylon renderer extension':'runtime snapshot'),
      profileDiagnosticsEnabled: performanceProfileEnabled,
      gpuTimerQueryStatus: performanceRuntimeSample?.gpu?.timerQueryStatus ?? null,
      gpuTimerQueryExtension: performanceRuntimeSample?.gpu?.timerQueryExtension ?? null,
      rafFramesObserved: perf20s.frames,
      rafWaitTimeouts: perf20s.rafWaitTimeouts,
      rafErrors: perf20s.rafErrors,
      rafCoveragePct,
      hardwarePerformanceAcceptance: false,
      interpretation: softwarePerformanceRenderer
        ? 'Los FPS y tiempos de este navegador software no representan el rendimiento de una GPU Adreno; se conservan como diagnóstico funcional.'
        : (hardwarePerformanceEvidenceValid
          ? 'Se observó un renderizador hardware; estas métricas son evidencia de diagnóstico y no sustituyen una prueba sostenida en el dispositivo objetivo.'
          : 'La captura de fotogramas sufrió demasiadas esperas RAF; no se deben usar estos FPS como aceptación de rendimiento.')
    };
    assert.ok(performanceProfileEnabled, 'La prueba de rendimiento debe iniciar el perfil Babylon explícito y registrar la telemetría GPU.');
    assert.ok(performanceRuntimeSample?.gpu?.timerQueryStatus, 'La telemetría debe indicar explícitamente si el temporizador GPU está soportado, desactivado o no disponible.');
    // NPC dialogue visibility is deliberately not a CI acceptance criterion:
    // do not teleport the player or steer the camera to force a bubble. The player checks this in-game.
    manifest.npcDialoguePlayerValidation = {
      owner: 'manual-player',
      automatedVisualAcceptance: false,
      diagnostics: await page.evaluate(() => ({
        runtime: window.__ELSN_NPC_DIALOGUES__?.getSnapshot?.() ?? null,
        nearbyNPCs: window.__ELSN_GAME_DIALOGUE_BRIDGE__?.getSnapshot?.()?.people?.length ?? null
      }))
    };
    manifest.postEntryAudit = await page.evaluate(() => window.__startupPostEntryAudit);
    const isPlannedFaunaGlb=value=>{
      const text=String(value||'').toLowerCase();
      return ['deer.glb','stag.glb','wolf.glb','seagull.glb'].some(name=>text.includes(name));
    };
    const isPlannedNpcGlb=value=>{
      const text=String(value||'').toLowerCase();
      return ['armored-knight-rigged.glb','man-base-character-rigged.glb'].some(name=>text.includes(name));
    };
    const isPlannedOptionalGlb=value=>isPlannedFaunaGlb(value)||isPlannedNpcGlb(value);
    const unexpectedPostEntry={
      calls:manifest.postEntryAudit.calls.filter(item=>!isPlannedOptionalGlb(item.value)),
      network:manifest.postEntryAudit.network.filter(item=>!isPlannedOptionalGlb(item.value)),
      resources:manifest.postEntryAudit.resources.filter(item=>!isPlannedOptionalGlb(item.name))
    };
    manifest.postEntryAudit.unexpected=unexpectedPostEntry;
    const entryAt=Number(manifest.postEntryAudit.entryAt);
    assert.ok(Number.isFinite(entryAt)&&entryAt>0,'El auditor debe registrar el instante exacto de entrada a la partida.');
    const postEntryOptionalWork={
      calls:manifest.postEntryAudit.calls.filter(item=>isPlannedNpcGlb(item.value)),
      network:manifest.postEntryAudit.network.filter(item=>isPlannedNpcGlb(item.value)),
      resources:manifest.postEntryAudit.resources.filter(item=>isPlannedNpcGlb(item.name))
    };
    manifest.postEntryAudit.postEntryNpcVisualUpgradeWork=postEntryOptionalWork;
    const postEntryFaunaWork={
      calls:manifest.postEntryAudit.calls.filter(item=>isPlannedFaunaGlb(item.value)),
      network:manifest.postEntryAudit.network.filter(item=>isPlannedFaunaGlb(item.value)),
      resources:manifest.postEntryAudit.resources.filter(item=>isPlannedFaunaGlb(item.name))
    };
    assert.deepEqual(postEntryFaunaWork,{calls:[],network:[],resources:[]},
      'La fauna completa debe seguir precargada; no debe competir con los GLB NPC después de entrar: '+JSON.stringify(postEntryFaunaWork));
    assert.ok(postEntryOptionalWork.calls.length>=2,
      'Los dos GLB NPC deben montarse mediante mejoras asíncronas posteriores a la entrada: '+JSON.stringify(postEntryOptionalWork));
    let npcUpgradeState=await page.evaluate(()=>window.__ELSN_OPTIONAL_NPC_MODELS__?.state||null);
    manifest.postEntryAudit.npcUpgradeStateAt20s=npcUpgradeState;
    assert.ok(['loading-after-entry','ready-after-entry','optional-failed'].includes(npcUpgradeState),
      'El scheduler de mejora visual NPC no arrancó después de entrar: '+String(npcUpgradeState));
    try {
      await page.waitForFunction(() => {
        const state=window.__ELSN_OPTIONAL_NPC_MODELS__?.state;
        return state==='ready-after-entry'||state==='optional-failed';
      }, undefined, {timeout:180000,polling:250});
    } catch (error) {
      const diagnostic=await page.evaluate(()=>({
        optionalNpcModels:window.__ELSN_OPTIONAL_NPC_MODELS__||null,
        backgroundTasks:window.__elSinNombreBackgroundModelTasks||null,
        roster:window.__elSinNombreStartupNpcRoster||null,
        npcVisuals:window.__ELSN_NPC_VISUAL_DIAGNOSTICS__?.()||null,
        npcStartupTrace:window.__ELSN_NPC_STARTUP_TRACE__||null,
        glbTimings:window.__elSinNombreGlbTimings||null,
        world:window.getGameHealthDebug?.()||null
      }));
      manifest.postEntryAudit.npcUpgradeTimeoutDiagnostic=diagnostic;
      await fs.promises.writeFile(path.join(OUT,'npc-upgrade-timeout-diagnostics.json'),JSON.stringify(diagnostic,null,2));
      throw new Error('La mejora GLB NPC no alcanzó un estado terminal después de entrar. Diagnóstico: '+JSON.stringify(diagnostic)+' · '+String(error?.message||error));
    }
    const npcUpgradeEvidence=await page.evaluate(()=>({
      state:window.__ELSN_OPTIONAL_NPC_MODELS__?.state||null,
      optional:window.__ELSN_OPTIONAL_NPC_MODELS__||null,
      roster:window.__elSinNombreStartupNpcRoster||null,
      visuals:window.__ELSN_NPC_VISUAL_DIAGNOSTICS__?.()||null,
      timings:(window.__elSinNombreGlbTimings||[]).slice(-80),
      trace:window.__ELSN_NPC_STARTUP_TRACE__||null
    }));
    npcUpgradeState=npcUpgradeEvidence.state;
    manifest.postEntryAudit.npcUpgradeState=npcUpgradeState;
    manifest.postEntryAudit.npcUpgradeEvidence=npcUpgradeEvidence;
    assert.equal(npcUpgradeState,'ready-after-entry',
      'La mejora visual GLB de guardianes y aldeanos debe completarse después de la entrada, sin bloquearla: '+JSON.stringify(npcUpgradeEvidence));
    assert.equal(npcUpgradeEvidence.roster?.gameplayReady,true,
      'El roster NPC debe conservar sus actores jugables: '+JSON.stringify(npcUpgradeEvidence.roster));
    assert.equal(npcUpgradeEvidence.roster?.modelsReady,true,
      'Los GLB humanos iniciales no quedaron montados después de entrar: '+JSON.stringify(npcUpgradeEvidence.roster));
    const postEntryNpcMountTimings=npcUpgradeEvidence.timings.filter(item=>/^(Caballero|Aldeano) /.test(String(item.model||''))&&item.stage==='instanciación y montaje'&&item.ok);
    manifest.postEntryAudit.postEntryNpcMountTimings=postEntryNpcMountTimings;
    assert.ok(postEntryNpcMountTimings.length>=2,
      'Faltan las dos pruebas de montaje GLB independiente de caballero y aldeano después de entrar: '+JSON.stringify({postEntryNpcMountTimings,npcUpgradeEvidence}));
    const preEntryCompletion=await page.evaluate(()=>{
      const resources=window.__ELSN_STARTUP_RESOURCE_GATE__?.resources||{};
      return {
        tasks:{npc:resources.npcRoster?.state||null,fauna:resources.fauna?.state||null},
        roster:resources.npcRoster||null,
        npcVisuals:resources.npcVisuals||null,
        fauna:resources.fauna||null
      };
    });
    manifest.preEntryCompletion=preEntryCompletion;
    assert.equal(preEntryCompletion.tasks?.npc,'queued-after-entry',
      'Los GLB NPC deben quedar pendientes de mejora progresiva después de la entrada: '+JSON.stringify(preEntryCompletion));
    const tasks=preEntryCompletion.tasks;
    assert.equal(tasks?.fauna,'ready-before-entry',
      'La fauna no terminó antes de la entrada: '+JSON.stringify(preEntryCompletion));
    assert.equal(preEntryCompletion.roster?.gameplayReady,true,
      'Los actores de juego NPC no están disponibles: '+JSON.stringify(preEntryCompletion.roster));
    assert.equal(preEntryCompletion.roster?.modelsReady,false,
      'La importación GLB NPC no debe bloquear el arranque: '+JSON.stringify(preEntryCompletion.roster));
    assert.equal(preEntryCompletion.npcVisuals?.gameplayActorsReady,true,
      'Los actores NPC visibles deben tener cuerpos procedurales funcionales: '+JSON.stringify(preEntryCompletion.npcVisuals));
    assert.equal(preEntryCompletion.fauna?.complete,true,
      'La barrera no confirmó todos los animales antes de entrar: '+JSON.stringify(preEntryCompletion.fauna));
    const startupHudAfterEntry=await page.evaluate(()=>{
      const panel=document.getElementById('elsnStartupProgressPanel');
      return {
        gameRunning:document.body.classList.contains('game-running'),
        panelCount:panel?1:0,
        panelVisible:!!panel&&getComputedStyle(panel).display!=='none'&&getComputedStyle(panel).visibility!=='hidden'&&Number(getComputedStyle(panel).opacity||1)>0
      };
    });
    manifest.startupHudAfterEntry=startupHudAfterEntry;
    assert.deepEqual(startupHudAfterEntry,{gameRunning:true,panelCount:0,panelVisible:false},
      'La barra cinematográfica de arranque debe desaparecer por completo al entrar y no reaparecer en la partida.');
    assert.equal(unexpectedPostEntry.calls.length,0,
      'Se invocó un importador no perteneciente a la fauna ambiental después de entrar: ' + JSON.stringify(unexpectedPostEntry.calls));
    assert.equal(unexpectedPostEntry.network.length,0,
      'Se inició una petición no musical ni perteneciente a fauna después de entrar: ' + JSON.stringify(unexpectedPostEntry.network));
    assert.equal(unexpectedPostEntry.resources.length,0,
      'El navegador descargó un recurso no musical ni perteneciente a fauna después de entrar: ' + JSON.stringify(unexpectedPostEntry.resources));
    const postEntryPlayer = await page.evaluate(() => window.__ELSN_PLAYER_STARTUP_SMOKE__?.state() || null);
    assert.ok(postEntryPlayer && postEntryPlayer.modelReady && !postEntryPlayer.fallbackVisible,
      'El personaje provisional sigue visible después de entrar: ' + JSON.stringify(postEntryPlayer));
    const finalErrors = await page.evaluate(() => ({
      consoleErrors: window.__elSinNombreStartupSmoke?.consoleErrors?.length || 0,
      runtimeErrors: window.__elSinNombreStartupSmoke?.runtimeErrors?.length || 0,
      unhandledRejections: window.__elSinNombreStartupSmoke?.unhandledRejections?.length || 0
    }));
    manifest.postEntryErrors = finalErrors;
    assert.deepEqual(finalErrors, { consoleErrors: 0, runtimeErrors: 0, unhandledRejections: 0 },
      'Se detectaron errores durante los primeros 20 segundos de partida.');

// End the measured session through the same game-running state transition watched by the
    // production recorder. Verify that the post-session idle audit reaches IndexedDB as JSON.
    const recorderBeforeStop = await page.evaluate(() => window.__ELSN_SESSION_RECORDER_STATUS__ || null);
    manifest.sessionRecorderBeforeStop = recorderBeforeStop;
    assert.ok(recorderBeforeStop && recorderBeforeStop.active === true && recorderBeforeStop.sessionId,
      'El registrador de partidas no está activo al terminar la sesión: ' + JSON.stringify(recorderBeforeStop));
    await page.evaluate(() => {
      if (!document.body.classList.contains('game-running')) throw new Error('La partida ya no estaba activa al solicitar el cierre de prueba.');
      document.body.classList.remove('game-running');
    });
    await page.waitForFunction(() => {
      const status = window.__ELSN_SESSION_RECORDER_STATUS__;
      return !!status && status.active === false && status.finalizing === false &&
        status.status === 'completed' && !!status.sessionId;
    }, undefined, { timeout: 60000, polling: 100 });
    const savedSessionReport = await page.evaluate(async sessionId => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('elsn-game-session-reports', 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains('sessions'))
            request.result.createObjectStore('sessions', { keyPath: 'sessionId' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('No se pudo abrir la base de informes de partidas.'));
      });
      try {
        return await new Promise((resolve, reject) => {
          const transaction = db.transaction('sessions', 'readonly');
          const request = transaction.objectStore('sessions').get(sessionId);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () => reject(request.error || new Error('No se pudo leer el informe final de la partida.'));
        });
      } finally {
        db.close();
      }
    }, recorderBeforeStop.sessionId);
    assert.ok(savedSessionReport, 'El informe final no aparece en IndexedDB después del cierre normal.');
    assert.equal(savedSessionReport.status, 'completed', 'El informe guardado no terminó en estado completed.');
    assert.equal(savedSessionReport.finalWorldInspection?.status, 'captured',
      'La inspección automática del mundo no llegó al informe: ' + JSON.stringify(savedSessionReport.finalWorldInspection));
    assert.equal(savedSessionReport.finalWorldInspection?.mode, 'automatic-post-session-idle');
    assert.equal(savedSessionReport.finalWorldInspection?.limits?.maxMeshes, 6000, 'La auditoría final debe cubrir el inventario real de hasta 6.000 mallas.');
    assert.equal(savedSessionReport.finalWorldInspection?.limits?.maxActors, 80);
    assert.equal(savedSessionReport.recorder?.automaticWorldInspection, true);
    assert.ok(Number.isFinite(savedSessionReport.recorder?.worldInspectionCaptureMs) &&
      savedSessionReport.recorder.worldInspectionCaptureMs >= 0,
      'El informe no registra el coste de la inspección automática.');
    assert.equal(savedSessionReport.summary?.reportingImpact?.worldInspectionCaptureMs,
      savedSessionReport.recorder.worldInspectionCaptureMs,
      'El resumen y el detalle del registrador deben coincidir en el coste de la inspección.');
    assert.ok(savedSessionReport.finalWorldInspection.meshes &&
      Number.isFinite(savedSessionReport.finalWorldInspection.meshes.count),
      'El informe no contiene el inventario real de mallas capturado al finalizar.');
    await fs.promises.writeFile(
      path.join(OUT, 'session-report-after-normal-close.json'),
      JSON.stringify(savedSessionReport, null, 2)
    );
    manifest.sessionReportAcceptance = {
      sessionId: savedSessionReport.sessionId,
      gameBuild: savedSessionReport.gameBuild,
      status: savedSessionReport.status,
      sampleCount: savedSessionReport.samples?.length || 0,
      inspectionMode: savedSessionReport.finalWorldInspection.mode,
      inspectionStatus: savedSessionReport.finalWorldInspection.status,
      inspectionCaptureMs: savedSessionReport.recorder.worldInspectionCaptureMs,
      meshCount: savedSessionReport.finalWorldInspection.meshes.count,
      terrainAuditComplete: savedSessionReport.finalWorldInspection.terrainObjects?.complete ?? null
    };
    if (process.env.PLAYER_TEST_SKIP_WARM_RESTART === '1') {
      // The dedicated HTTPS runtime-acceptance workflow owns warm and offline restart.
      // Keep this run focused on a cold first boot and the first gameplay interval;
      // avoid repeating a second 5,183-mesh scene load on the same constrained runner.
      manifest.cachedRestart = {
        enabled: false,
        delegatedTo: 'Game runtime acceptance — EL SIN NOMBRE',
        reason: 'Dedicated HTTPS workflow validates warm start and Service Worker offline restart.'
      };
      manifest.offlineReload = {
        enabled: false,
        delegatedTo: 'Game runtime acceptance — EL SIN NOMBRE'
      };
      return;
    }
    if (SKIP_WARM_ONLINE_RESTART) {
      manifest.cachedRestart = {
        enabled: false,
        reason: 'Release gate covers cold startup plus a full offline Service Worker restart; standalone diagnostics retain the online warm-start pass.'
      };
    } else {
      // Repeat in the same browser profile to measure the Service Worker/Cache API warm path.
      const cachedLaunchStartedAt = performance.now();
      // Dispose of the renderer that just completed the 5,000+ mesh gameplay
      // session before measuring the warm launch. Keep the same browser context so
      // localStorage, Cache API and the Service Worker remain intact.
      await page.close({ runBeforeUnload: false });
      page = await context.newPage();
      page.setDefaultTimeout(60000);
      page.setDefaultNavigationTimeout(90000);
      attachPageDiagnostics(page);
      const warmNavigationResponse = await page.goto(BASE_URL + '?playertest=1&debug=1&preserveDrawingBuffer=0', {
        waitUntil: 'domcontentloaded',
        timeout: 90000
      });
      assert.ok(warmNavigationResponse && warmNavigationResponse.status() === 200,
        'El arranque con caché no respondió HTTP 200: ' +
        JSON.stringify({ status: warmNavigationResponse?.status(), url: warmNavigationResponse?.url() }));
      const cachedAudioGate = page.locator('#audioGateStart');
      if (await cachedAudioGate.isVisible().catch(() => false)) await cachedAudioGate.click({ timeout: 30000 });
      await page.locator('#chooseQuality').waitFor({ state: 'visible', timeout: 60000 });
      await page.locator('#chooseQuality').click();
  
      // A warm launch has a saved identity: it can enter booting directly and must not
      // wait for the first-run-only "continue without name" button.
      await page.waitForFunction(() => {
        const identity = document.getElementById('identitySetup');
        const loading = document.getElementById('loading');
        const visible = element => !!element &&
          getComputedStyle(element).display !== 'none' &&
          getComputedStyle(element).visibility !== 'hidden';
        const identityVisible = visible(identity) && identity?.getAttribute('aria-hidden') !== 'true';
        const intro = document.getElementById('intro');
        const campaignOptions = document.getElementById('campaignOptions');
        const campaignReady = document.body.classList.contains('intro-open') &&
          visible(intro) && intro?.getAttribute('aria-hidden') !== 'true' && visible(campaignOptions);
        const booting = document.body.classList.contains('booting') ||
          (visible(loading) && !document.body.classList.contains('boot-failed'));
        return identityVisible || booting || campaignReady || document.body.classList.contains('boot-failed');
      }, undefined, { timeout: 30000, polling: 50 });
      const cachedPreflightState = await page.evaluate(() => {
        const identity = document.getElementById('identitySetup');
        const loading = document.getElementById('loading');
        const continueButton = document.getElementById('continueUnnamed');
        const intro = document.getElementById('intro');
        const campaignOptions = document.getElementById('campaignOptions');
        const visible = element => !!element &&
          getComputedStyle(element).display !== 'none' &&
          getComputedStyle(element).visibility !== 'hidden';
        return {
          bodyClass: document.body.className,
          identityVisible: visible(identity) && identity?.getAttribute('aria-hidden') !== 'true',
          continueUnnamedVisible: visible(continueButton),
          campaignReady: document.body.classList.contains('intro-open') &&
            visible(intro) && intro?.getAttribute('aria-hidden') !== 'true' && visible(campaignOptions),
          booting: document.body.classList.contains('booting') || visible(loading),
          bootFailed: document.body.classList.contains('boot-failed'),
          identityStored: localStorage.getItem('el-sin-nombre-identity-main-v1') !== null
        };
      });
      manifest.cachedPreflightState = cachedPreflightState;
      manifest.cachedIdentityPreferencePersisted = cachedPreflightState.identityStored;
      if (new URL(BASE_URL).protocol === 'https:') {
        assert.equal(manifest.cachedIdentityPreferencePersisted, true,
          'La identidad elegida no sobrevivió al reinicio con caché.');
      }
      if (cachedPreflightState.bootFailed) {
        throw new Error('El arranque con caché falló antes de preparar el mundo: ' +
          JSON.stringify(cachedPreflightState));
      }
      if (cachedPreflightState.identityVisible && cachedPreflightState.continueUnnamedVisible) {
        await page.locator('#continueUnnamed').click({ timeout: 15000 });
        manifest.cachedIdentityFlow = 'first-run-anonymous';
      } else if (cachedPreflightState.booting) {
        manifest.cachedIdentityFlow = 'returning-player-auto-boot';
      } else if (cachedPreflightState.campaignReady) {
        manifest.cachedIdentityFlow = 'returning-player-campaign-ready';
      } else {
        throw new Error('El segundo arranque no coincide con identidad nueva, carga activa ni selector preparado: ' +
          JSON.stringify(cachedPreflightState));
      }
      const cachedBarrierStartedAt = performance.now();
      const cachedStartupWait = await waitForWorldReadyWithRecovery(page, 'El arranque con caché');
      manifest.cachedStartupPresentation=await waitForStartupPresentation(page,'Arranque con caché');
      manifest.cachedStartupWaitRecoveredAfterRendererStall = cachedStartupWait.recoveredAfterWaitTimeout;
      manifest.cachedStartupWaitDiagnostic = cachedStartupWait.recoveredAfterWaitTimeout
        ? { ...cachedStartupWait.snapshot, recoveredAfterWaitTimeout: true,
            waitTimeoutMs: cachedStartupWait.waitTimeoutMs, elapsedMs: cachedStartupWait.elapsedMs,
            waitError: cachedStartupWait.waitError }
        : { recoveredAfterWaitTimeout: false, elapsedMs: cachedStartupWait.elapsedMs };
      if (await page.evaluate(() => document.body.classList.contains('boot-failed'))) {
        throw new Error('El arranque con caché terminó en boot-failed: ' +
          JSON.stringify(await page.evaluate(() => ({
            loadHelp: document.querySelector('#loadHelp')?.textContent || null,
            recorder: window.__elSinNombreStartupSmoke || null
          }))));
      }
      const cachedPlayerState = await page.evaluate(() => ({
        player: window.__ELSN_PLAYER_STARTUP_SMOKE__?.state() || null,
        recorder: window.__elSinNombreStartupSmoke || null,
        bootFailed: document.body.classList.contains('boot-failed')
      }));
      manifest.cachedPlayerState = cachedPlayerState;
      assert.equal(cachedPlayerState.bootFailed, false,
        'El segundo arranque marcó boot-failed.');
      assert.equal(cachedPlayerState.player?.modelReady, true,
        'El protagonista real no quedó listo en el arranque con caché: ' +
        JSON.stringify(cachedPlayerState.player));
      assert.ok(cachedPlayerState.player?.realPlayerMeshCount > 0,
        'El segundo arranque no contiene mallas reales del protagonista.');
      assert.equal(cachedPlayerState.player?.fallbackVisible, false,
        'El personaje provisional sigue visible en el arranque con caché.');
      assert.equal(cachedPlayerState.recorder?.worldReady, true,
        'La barrera completa no quedó lista en el arranque con caché.');
      assert.equal((cachedPlayerState.recorder?.consoleErrors || []).length, 0,
        'Errores de consola en el segundo arranque: ' +
        JSON.stringify(cachedPlayerState.recorder?.consoleErrors || []));
      assert.equal((cachedPlayerState.recorder?.runtimeErrors || []).length, 0,
        'Errores de ejecución en el segundo arranque: ' +
        JSON.stringify(cachedPlayerState.recorder?.runtimeErrors || []));
      assert.equal((cachedPlayerState.recorder?.unhandledRejections || []).length, 0,
        'Promesas rechazadas en el segundo arranque: ' +
        JSON.stringify(cachedPlayerState.recorder?.unhandledRejections || []));
      assert.equal(manifest.consoleErrors.length, 0,
        'Errores de consola del navegador tras ambos arranques: ' + manifest.consoleErrors.join(' | '));
      assert.equal(manifest.pageErrors.length, 0,
        'Errores JavaScript del navegador tras ambos arranques: ' + manifest.pageErrors.join(' | '));
      manifest.cachedNavigationAndProfileMs = Number((cachedBarrierStartedAt - cachedLaunchStartedAt).toFixed(1));
      manifest.cachedBlockingStartupMs = Number((performance.now() - cachedBarrierStartedAt).toFixed(1));
      manifest.cachedMemoryEstimate = await page.evaluate(() => window.__elSinNombreStartupMemoryEstimate || null);
  
  
    }

    if (secureOrigin && process.env.PLAYER_TEST_SKIP_OFFLINE_FULL_RESTART === 'true') {
      const offlineStartedAt = performance.now();
      const offlineFailureStart = manifest.requestFailures.length;
      await context.setOffline(true);
      const cacheCheck = await page.evaluate(async () => {
        const cacheNames = await caches.keys();
        const shellName = cacheNames.find(name => name.startsWith('el-sin-nombre-shell-'));
        const assetName = cacheNames.find(name => name.startsWith('el-sin-nombre-assets-'));
        const shell = shellName ? await caches.open(shellName) : null;
        const assets = assetName ? await caches.open(assetName) : null;
        const shellDocumentCached = !!(shell && await shell.match(new URL('./index.html', location.href).toString()));
        const assetKeys = assets ? await assets.keys() : [];
        const assetProbe = assetKeys.find(request => new URL(request.url).pathname.includes('/assets/'))?.url || null;
        const requiredRequests = [
          './assets/vendor/babylon.js',
          './assets/vendor/babylonjs.loaders.min.js',
          './assets/vendor/meshopt_decoder.js',
          `./scripts/game-session-recorder.js?v=${document.querySelector('meta[name="el-sin-nombre-build"]')?.content || 'unknown'}-session-audit1`
        ];
        if (assetProbe) requiredRequests.push(assetProbe);
        const requests = await Promise.all(requiredRequests.map(async relativePath => {
          const response = await fetch(new URL(relativePath, location.href).toString(), { cache: 'no-store' });
          return { path: relativePath, status: response.status, ok: response.ok,
            contentType: response.headers.get('content-type') || null };
        }));
        const registration = await navigator.serviceWorker.getRegistration();
        return {
          online: navigator.onLine,
          controlled: !!navigator.serviceWorker.controller,
          controllerState: navigator.serviceWorker.controller?.state || null,
          registrationState: registration?.active?.state || null,
          cacheNames,
          shellDocumentCached,
          assetCachePresent: !!assetName,
          assetProbe,
          requests
        };
      });
      manifest.offlineReload = {
        enabled: true,
        fullRestart: false,
        mode: 'offline-service-worker-cache-smoke',
        durationMs: Number((performance.now() - offlineStartedAt).toFixed(1)),
        ...cacheCheck
      };
      assert.equal(cacheCheck.online, false, 'La comprobación rápida no quedó realmente sin conexión.');
      assert.equal(cacheCheck.controlled, true, 'La pestaña perdió el control del Service Worker durante la prueba offline.');
      assert.equal(cacheCheck.registrationState, 'activated', 'El Service Worker no sigue activo en el smoke offline.');
      assert.equal(cacheCheck.shellDocumentCached, true, 'No existe una copia verificada del shell en la caché offline.');
      assert.equal(cacheCheck.assetCachePresent, true, 'No existe la caché de recursos del juego.');
      assert.ok(cacheCheck.assetProbe, 'La caché del juego no contiene ningún recurso para probar sin conexión.');
      assert.ok(cacheCheck.requests.every(item => item.ok && item.status === 200),
        'El Service Worker no pudo servir todos los recursos críticos sin conexión: ' + JSON.stringify(cacheCheck.requests));
      await context.setOffline(false);
    } else if (secureOrigin) {
      const offlineStartedAt = performance.now();
      const offlineFailureStart = manifest.requestFailures.length;
      manifest.offlineReload = { enabled: true, coldTabRestart: true, mode: 'offline-cold-tab-restart', navigation: 'pending', worldReady: false };
      await context.setOffline(true);
      // Do not reload the gameplay tab in place: its renderer may still be busy with the
      // just-finished 5,000+ mesh scene (especially under SwiftShader). Close that client
      // and create a cold browser tab in the SAME context so localStorage, Cache API and
      // the active Service Worker are preserved while the renderer starts clean.
      await page.close({ runBeforeUnload: false });
      page = await context.newPage();
      page.setDefaultTimeout(60000);
      page.setDefaultNavigationTimeout(90000);
      attachPageDiagnostics(page);
      const offlineNavigationResponse = await page.goto(BASE_URL + '?playertest=1&debug=1&profile=1&test=1&preserveDrawingBuffer=0', {
        waitUntil: 'commit',
        timeout: 60000
      });
      assert.ok(offlineNavigationResponse,
        'La navegación offline no devolvió una respuesta principal.');
      assert.equal(new URL(offlineNavigationResponse.url()).searchParams.get('test'), '1',
        'El reinicio offline debe conservar el modo test y no aplicar el control físico de 60 FPS a SwiftShader.');
      manifest.offlineReload.navigationResponse = {
        status: offlineNavigationResponse.status(),
        fromServiceWorker: offlineNavigationResponse.fromServiceWorker(),
        url: offlineNavigationResponse.url()
      };
      assert.equal(offlineNavigationResponse.status(), 200,
        'El shell offline no respondió HTTP 200: ' + JSON.stringify(manifest.offlineReload.navigationResponse));
      assert.equal(offlineNavigationResponse.fromServiceWorker(), true,
        'La página nueva no se sirvió desde el Service Worker: ' +
        JSON.stringify(manifest.offlineReload.navigationResponse));
      manifest.offlineReload.navigation = 'loaded-from-service-worker-cache';

      const offlineAudioGate = page.locator('#audioGateStart');
      if (await offlineAudioGate.isVisible().catch(() => false)) {
        await offlineAudioGate.click({ timeout: 30000 });
      }
      // Offline reload can restore the saved player and enter booting immediately.
      // In that valid returning-player path the quality selector is intentionally hidden.
      // Wait for either the first-run selector or an already-started/failed boot; never
      // require a hidden UI control after the Service Worker has restored the app shell.
      await page.waitForFunction(() => {
        const quality = document.getElementById('chooseQuality');
        const identity = document.getElementById('identitySetup');
        const loading = document.getElementById('loading');
        const visible = element => !!element &&
          getComputedStyle(element).display !== 'none' &&
          getComputedStyle(element).visibility !== 'hidden';
        const qualityVisible = visible(quality);
        const identityVisible = visible(identity) && identity?.getAttribute('aria-hidden') !== 'true';
        const booting = document.body.classList.contains('booting') ||
          (visible(loading) && !document.body.classList.contains('boot-failed'));
        return qualityVisible || identityVisible || booting ||
          document.body.classList.contains('boot-failed');
      }, undefined, { timeout: 60000, polling: 100 });
      if (await page.locator('#chooseQuality').isVisible().catch(() => false)) {
        await page.locator('#chooseQuality').click();
      }
      await page.waitForFunction(() => {
        const identity = document.getElementById('identitySetup');
        const loading = document.getElementById('loading');
        const visible = element => !!element &&
          getComputedStyle(element).display !== 'none' &&
          getComputedStyle(element).visibility !== 'hidden';
        const identityVisible = visible(identity) && identity?.getAttribute('aria-hidden') !== 'true';
        const intro = document.getElementById('intro');
        const campaignOptions = document.getElementById('campaignOptions');
        const campaignReady = document.body.classList.contains('intro-open') &&
          visible(intro) && intro?.getAttribute('aria-hidden') !== 'true' && visible(campaignOptions);
        const booting = document.body.classList.contains('booting') ||
          (visible(loading) && !document.body.classList.contains('boot-failed'));
        return identityVisible || booting || campaignReady || document.body.classList.contains('boot-failed');
      }, undefined, { timeout: 30000, polling: 100 });

      const offlinePreflight = await page.evaluate(() => {
        const identity = document.getElementById('identitySetup');
        const loading = document.getElementById('loading');
        const continueButton = document.getElementById('continueUnnamed');
        const intro = document.getElementById('intro');
        const campaignOptions = document.getElementById('campaignOptions');
        const visible = element => !!element &&
          getComputedStyle(element).display !== 'none' &&
          getComputedStyle(element).visibility !== 'hidden';
        return {
          bodyClass: document.body.className,
          identityVisible: visible(identity) && identity?.getAttribute('aria-hidden') !== 'true',
          continueUnnamedVisible: visible(continueButton),
          campaignReady: document.body.classList.contains('intro-open') &&
            visible(intro) && intro?.getAttribute('aria-hidden') !== 'true' && visible(campaignOptions),
          worldReady: window.__elSinNombreStartupSmoke?.worldReady === true,
          playerModelReady: window.__ELSN_PLAYER_STARTUP_SMOKE__?.state?.().modelReady === true,
          booting: document.body.classList.contains('booting') || visible(loading),
          bootFailed: document.body.classList.contains('boot-failed'),
          identityStored: localStorage.getItem('el-sin-nombre-identity-main-v1') !== null
        };
      });
      manifest.offlineReload.preflight = offlinePreflight;
      assert.equal(offlinePreflight.identityStored, true,
        'La identidad del jugador no sobrevivió al reinicio offline.');
      if (offlinePreflight.bootFailed) {
        throw new Error('El arranque offline falló antes de completar el preflight: ' +
          JSON.stringify(offlinePreflight));
      }
      if (offlinePreflight.identityVisible && offlinePreflight.continueUnnamedVisible) {
        await page.locator('#continueUnnamed').click({ timeout: 15000 });
      } else if (!offlinePreflight.booting && !offlinePreflight.campaignReady) {
        throw new Error('El arranque offline no coincide con identidad nueva, carga activa ni selector de campaña preparado: ' +
          JSON.stringify(offlinePreflight));
      }

      const offlineStartupWait = await waitForWorldReadyWithRecovery(page, 'El reinicio offline');
      manifest.offlineReload.startupPresentation=await waitForStartupPresentation(page,'Reinicio offline');
      manifest.offlineReload.startupWaitRecoveredAfterRendererStall = offlineStartupWait.recoveredAfterWaitTimeout;
      manifest.offlineReload.startupWaitDiagnostic = offlineStartupWait.recoveredAfterWaitTimeout
        ? { ...offlineStartupWait.snapshot, recoveredAfterWaitTimeout: true,
            waitTimeoutMs: offlineStartupWait.waitTimeoutMs, elapsedMs: offlineStartupWait.elapsedMs,
            waitError: offlineStartupWait.waitError }
        : { recoveredAfterWaitTimeout: false, elapsedMs: offlineStartupWait.elapsedMs };
      const offlinePlayerState = await page.evaluate(() => ({
        player: window.__ELSN_PLAYER_STARTUP_SMOKE__?.state() || null,
        recorder: window.__elSinNombreStartupSmoke || null,
        bootFailed: document.body.classList.contains('boot-failed')
      }));
      manifest.offlineReload.playerState = offlinePlayerState;
      assert.equal(offlinePlayerState.bootFailed, false,
        'El reinicio offline terminó en boot-failed: ' + JSON.stringify(offlinePlayerState));
      assert.equal(offlinePlayerState.recorder?.worldReady, true,
        'La barrera de recursos no se completó en el reinicio offline.');
      assert.equal(offlinePlayerState.player?.modelReady, true,
        'El protagonista real no quedó listo en el reinicio offline.');
      assert.ok(offlinePlayerState.player?.realPlayerMeshCount > 0,
        'El reinicio offline no contiene las mallas del protagonista.');
      assert.equal(offlinePlayerState.player?.fallbackVisible, false,
        'El personaje provisional reapareció en el reinicio offline.');
      assert.equal((offlinePlayerState.recorder?.runtimeErrors || []).length, 0,
        'Errores de runtime en el reinicio offline: ' +
        JSON.stringify(offlinePlayerState.recorder?.runtimeErrors || []));
      assert.equal((offlinePlayerState.recorder?.unhandledRejections || []).length, 0,
        'Promesas rechazadas en el reinicio offline: ' +
        JSON.stringify(offlinePlayerState.recorder?.unhandledRejections || []));

      manifest.serviceWorkerAfterOfflineReload = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const cacheNames = await caches.keys();
        const cacheStats = await Promise.all(cacheNames.map(async name => ({
          name, entries: (await (await caches.open(name)).keys()).length
        })));
        return {
          online: navigator.onLine,
          controlled: !!navigator.serviceWorker.controller,
          controllerState: navigator.serviceWorker.controller?.state || null,
          registrationState: registration?.active?.state || null,
          cacheNames, cacheStats
        };
      });
      assert.equal(manifest.serviceWorkerAfterOfflineReload.online, false,
        'La prueba offline recuperó inesperadamente la conexión.');
      assert.equal(manifest.serviceWorkerAfterOfflineReload.controlled, true,
        'El reinicio offline perdió el control del Service Worker.');
      assert.equal(manifest.serviceWorkerAfterOfflineReload.registrationState, 'activated',
        'El Service Worker no siguió activo tras el reinicio offline.');
      const offlineAssetCache = manifest.serviceWorkerAfterOfflineReload.cacheStats.find(entry =>
        entry.name.startsWith('el-sin-nombre-assets-'));
      assert.ok(offlineAssetCache && offlineAssetCache.entries > 0,
        'La caché de recursos desapareció en el reinicio offline.');
      const offlineRequiredResources = await page.evaluate(async () => {
        const paths = [
          './scripts/npc-dialogue-core.js',
          './scripts/npc-dialogue-runtime.js',
          './assets/asset-manifest.json',
          './assets/audio/menu/winter_s_final_toll.mp3',
          './assets/audio/gameplay/the_weight_of_empire.mp3',
          './assets/textures/sand-color.jpg',
          './assets/textures/sand-normal-gl.jpg',
          './assets/textures/sand-roughness.jpg',
          './assets/environmentSpecular.env'
        ];
        return Promise.all(paths.map(async path => {
          try {
            const response = await fetch(new URL(path, location.href).toString(), { cache: 'no-store' });
            return { path, status: response.status, ok: response.ok, bytes: Number(response.headers.get('content-length')) || null };
          } catch (error) {
            return { path, status: 0, ok: false, error: String(error && error.message || error) };
          }
        }));
      });
      manifest.offlineReload.requiredResources = offlineRequiredResources;
      assert.ok(offlineRequiredResources.every(item => item.ok && item.status === 200),
        'Faltan recursos del diálogo NPC, manifiesto o bandas sonoras en la caché offline: ' + JSON.stringify(offlineRequiredResources));
      manifest.offlineReload.worldReady = true;
      manifest.offlineReload.durationMs = Number((performance.now() - offlineStartedAt).toFixed(1));
      manifest.offlineReload.bodyClass = await page.locator('body').getAttribute('class');
      manifest.offlineReload.offlineConsoleErrors = manifest.consoleErrors.slice();
      manifest.offlineReload.offlineFailedRequests = manifest.requestFailures.slice(offlineFailureStart);
      manifest.offlineReload.pageErrors = manifest.pageErrors.slice();
      assert.equal(manifest.pageErrors.length, 0,
        'Errores JavaScript tras el reinicio offline: ' + manifest.pageErrors.join(' | '));
    } else {
      manifest.offlineReload = {
        enabled: false,
        reason: 'El reinicio offline requiere HTTPS; este runner usa HTTP.'
      };
    }

    console.log('[player-startup] first/cached/offline startup + first 20s: ' +
      JSON.stringify({ npcRoster, identityPreferencePersisted: manifest.identityPreferencePersisted,
        memoryEstimate: manifest.memoryEstimate, cachedMemoryEstimate: manifest.cachedMemoryEstimate,
        perf20s, postEntryAudit: manifest.postEntryAudit, postEntryErrors: finalErrors,
        serviceWorkerBeforeOfflineReload: manifest.serviceWorkerBeforeOfflineReload,
        serviceWorkerAfterOfflineReload: manifest.serviceWorkerAfterOfflineReload,
        waterGpu: manifest.waterGpu,
        offlineReload: manifest.offlineReload, worldUpdateWaitMs: manifest.worldUpdateWaitMs,
        cachedNavigationAndProfileMs: manifest.cachedNavigationAndProfileMs,
        cachedBlockingStartupMs: manifest.cachedBlockingStartupMs }));
  } catch (error) {
    manifest.failure = String(error && error.stack || error);
    throw error;
  } finally {
    manifest.totalMs = Number((performance.now() - startedAt).toFixed(1));
    fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
    if (browser) await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
