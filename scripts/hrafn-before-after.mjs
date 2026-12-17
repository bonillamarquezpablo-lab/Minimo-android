#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { expandCapturePlan, createZoneInspectionShots } from './scene-capture-inspection.mjs';

const beforeUrl = process.env.HRAFN_BEFORE_URL;
const afterUrl = process.env.HRAFN_AFTER_URL;
const output = path.resolve(process.env.HRAFN_COMPARE_OUT || 'artifacts/hrafn-before-after');
const captureSeed = Number.parseInt(process.env.HRAFN_CAPTURE_SEED || process.env.CAPTURE_SEED || '20261110', 10) >>> 0;
const viewport = { width: 852, height: 480 };
const deviceScaleFactor = 2;
const deviceProfile = { name: 'Samsung Galaxy S26 Ultra (emulado en horizontal)', model: 'SM-S948B', orientation: 'landscape', viewport, deviceScaleFactor, deviceMemoryGB: 12, hardwareConcurrency: 8, touch: true, rendererLimit: 'CI usa ANGLE SwiftShader, no la GPU Adreno física' };

async function withTimeout(promise, timeoutMs, label) {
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
async function safeClosePage(page) {
  if (!page) return;
  try {
    await withTimeout(page.close({ runBeforeUnload: false }), 5000, 'Page close').catch(() => {});
  } catch (_) {}
}
async function safeCloseBrowser(browser) {
  if (!browser) return;
  let closed = false;
  const closing = browser.close().then(() => { closed = true; }).catch(() => {});
  await withTimeout(closing, 7000, 'Browser close').catch(() => {});
  if (!closed) {
    const process = browser.process?.();
    if (process && !process.killed) {
      try { process.kill('SIGKILL'); } catch (_) {}
    }
    await withTimeout(closing, 2000, 'Browser forced shutdown').catch(() => {});
  }
}

const phases = [
  { id: 'dawn', hour: 6 },
  { id: 'noon', hour: 12 },
  { id: 'dusk', hour: 18 },
  { id: 'midnight', hour: 0 }
];


function inspectPngBuffer(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 10000 ||
      bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('El archivo de captura no es un PNG completo o tiene menos de 10 KB.');
  }
  if (bytes.length < 24 || bytes.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('El PNG no contiene una cabecera IHDR válida.');
  }
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  if(width<640||height<360)throw new Error('Resolución de captura insuficiente: '+width+'×'+height+'.');
  return {width,height,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
}

function assertRuntimeClean(build,label) {
  const pageErrors=Array.isArray(build?.pageErrors)?build.pageErrors:[];
  const consoleErrors=Array.isArray(build?.consoleErrors)?build.consoleErrors:[];
  if(pageErrors.length||consoleErrors.length){
    const sample={
      pageErrors:pageErrors.slice(0,8),
      consoleErrors:consoleErrors.slice(0,12),
      pageErrorCount:pageErrors.length,
      consoleErrorCount:consoleErrors.length
    };
    throw new Error(label+' contiene errores de JavaScript o consola; se rechaza la evidencia: '+JSON.stringify(sample));
  }
}

async function captureZoneFrame(page, shot, phase, label) {
  const prepared = await withTimeout(page.evaluate(async ({camera, hour, tide}) => {
    const clock=window.__ELSN_ATMOSPHERE_CONTROLS;
    const api=window.__ELSN_TEST__;
    if(!clock||typeof clock.pause!=='function'||typeof clock.setTime!=='function'||
       !api||typeof api.setCamera!=='function'||typeof api.setWaterState!=='function'||
       typeof api.sceneViewSnapshot!=='function'||typeof api.captureCanvas!=='function'){
      throw new Error('El juego no expone todas las API necesarias para la captura por zona.');
    }
    clock.pause();
    clock.setTime(hour);
    api.setCamera(camera);
    api.setWaterState({time:hour,tide});
    let frameBarrier=null;
    if(typeof api.waitForRenderFrame==='function'){
      frameBarrier=await api.waitForRenderFrame({timeoutMs:15000,minFrames:2});
    }else if(typeof api.prepareCaptureFrame==='function'){
      // Compatibility with the older baseline build: it includes a Babylon render-loop
      // barrier plus a read-only texture-readiness inventory.
      const legacy=await api.prepareCaptureFrame({timeoutMs:30000,maxFrames:150});
      frameBarrier={
        ready:legacy?.ready===true&&legacy?.sceneReady===true,
        initialFrame:null,finalFrame:null,observedFrames:legacy?.convergence?.gameRenderFrames??0,
        requiredFrames:1,elapsedMs:legacy?.elapsedMs??null,
        method:'legacy-prepareCaptureFrame-with-texture-readiness',
        textureReadiness:legacy?.textureDiagnostics||null
      };
    }else{
      throw new Error('El juego no expone una barrera de fotograma real de Babylon.');
    }
    if(!frameBarrier?.ready){
      throw new Error('Babylon no presentó los fotogramas necesarios después de cambiar la cámara: '+JSON.stringify(frameBarrier));
    }
    const cameraReadback=api.sceneViewSnapshot();
    const actualPosition=cameraReadback?.camera||null,actualTarget=cameraReadback?.target||null;
    const near=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=.20;
    const cameraVerified=!!actualPosition&&!!actualTarget&&
      near(actualPosition.x,camera.x)&&near(actualPosition.y,camera.y)&&near(actualPosition.z,camera.z)&&
      near(actualTarget.x,camera.targetX)&&near(actualTarget.y,camera.targetY)&&near(actualTarget.z,camera.targetZ);
    if(!cameraVerified)throw new Error('La cámara real no alcanzó el punto solicitado tras renderizar: '+JSON.stringify({expected:camera,actual:cameraReadback}));
    const viewport=cameraReadback?.viewport||{};
    if(Number(viewport.width)<640||Number(viewport.height)<360){
      throw new Error('Babylon informa un viewport de captura insuficiente: '+JSON.stringify(viewport));
    }
    const currentClock=clock.getState?.()||null;
    const clockReadback=currentClock||null;
    const observedHour=Number(clockReadback?.timeOfDay??clockReadback?.hour);
    if(Number.isFinite(observedHour)&&Math.abs(observedHour-hour)>.02){
      throw new Error('El reloj atmosférico no coincide con la fase solicitada: '+JSON.stringify({expectedHour:hour,clock:clockReadback}));
    }
    const canvas=document.getElementById('renderCanvas');
    if(!canvas||canvas.width<640||canvas.height<360)throw new Error('El lienzo WebGL tiene una resolución insuficiente.');
    return {clockState:clockReadback||{requestedHour:hour},cameraReadback,cameraVerified,frameBarrier,
      canvas:{width:canvas.width,height:canvas.height},viewport:{width:Number(viewport.width),height:Number(viewport.height)}};
  }, {camera:shot.camera,hour:phase.hour,tide:shot.tide||'natural'}), 45000,
  label+' '+shot.zoneId+' '+shot.phaseId+' barrera y verificación de cámara');

  const captureResult=await withTimeout(page.evaluate(async()=>{
    const api=window.__ELSN_TEST__;
    if(!api||typeof api.captureCanvas!=='function')throw new Error('La API de captura del juego no está disponible.');
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    let dataUrl=null,canvasError=null;
    try{dataUrl=api.captureCanvas();}catch(error){canvasError=String(error?.message||error);}
    return {dataUrl,canvasError};
  }),60000,label+' '+shot.zoneId+' '+phase.id+' lectura del lienzo');

  const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(captureResult.dataUrl||'');
  let bytes=match?Buffer.from(match[1],'base64'):null;
  let method='game-canvas-readback';
  const valid=value=>Buffer.isBuffer(value)&&value.length>10000&&value.subarray(0,8).toString('hex')==='89504e470d0a1a0a';
  if(!valid(bytes)){
    const session=await withTimeout(page.context().newCDPSession(page),5000,'CDP session creation');
    try{
      const shotResult=await withTimeout(session.send('Page.captureScreenshot',{
        format:'png',fromSurface:true,captureBeyondViewport:false,optimizeForSpeed:true
      }),15000,label+' '+shot.zoneId+' '+phase.id+' compositor capture');
      bytes=Buffer.from(shotResult.data||'','base64');method='cdp-composited-frame';
    }finally{await withTimeout(session.detach(),2000,'CDP session detach').catch(()=>{});}
  }
  let png;
  try{png=inspectPngBuffer(bytes);}catch(error){
    throw new Error(label+' '+shot.zoneId+' '+phase.id+': captura rechazada: '+String(error?.message||error)+
      ' '+(captureResult.canvasError||''));
  }
  if(png.width!==prepared.viewport.width||png.height!==prepared.viewport.height){
    throw new Error(label+' '+shot.zoneId+' '+phase.id+': el PNG ('+png.width+'×'+png.height+
      ') no coincide con el viewport Babylon ('+prepared.viewport.width+'×'+prepared.viewport.height+').');
  }
  return {bytes,method,...prepared,png};
}

async function buildComparisonShots(page) {
  const runtime = await page.evaluate(() => {
    const api=window.__ELSN_TEST__;
    if(!api||!Array.isArray(api.islands))throw new Error('El juego no publicó el inventario real de islas.');
    return {islands:api.islands.map(island=>({name:island.name,x:Number(island.x),z:Number(island.z),r:Number(island.r)}))};
  });
  const planPath=path.resolve('scripts/scene-capture-plan.json');
  const sourcePlan=JSON.parse(fs.readFileSync(planPath,'utf8'));
  const expanded=expandCapturePlan(sourcePlan);
  const shots=[];
  const zones=[];
  for(const request of expanded.zones){
    const zone={...request.zone,focus:'terrain',angles:[45],times:[6],tides:['natural'],includeOverview:false,includeTopDown:false};
    const zoneRecord={id:request.id,label:zone.label||request.label||request.id,islandIndex:zone.islandIndex??null,phases:[]};
    for(const phase of phases){
      const phaseRequest={...request,id:request.id+'-'+phase.id,zone:{...zone,times:[phase.hour]}};
      const created=createZoneInspectionShots(phaseRequest,runtime.islands,[]);
      const shot=created.shots[0];
      if(!shot)throw new Error('No se pudo crear una cámara de comparación para '+request.id+' · '+phase.id);
      shots.push({...shot,zoneId:request.id,zoneLabel:zoneRecord.label,islandIndex:zone.islandIndex??null,phaseId:phase.id,hour:phase.hour});
      zoneRecord.phases.push({id:phase.id,hour:phase.hour,before:null,after:null,comparison:null});
    }
    zones.push(zoneRecord);
  }
  if(!shots.length)throw new Error('El plan de capturas no contiene zonas comparables.');
  if(shots.length>120)throw new Error('El comparador superaría el presupuesto seguro de 120 imágenes por versión: '+shots.length);
  return {shots,zones,islands:runtime.islands,planPath};
}

if (!beforeUrl || !afterUrl) {
  console.error('HRAFN_BEFORE_URL and HRAFN_AFTER_URL are required; refusing to invent a baseline.');
  process.exit(2);
}
for (const value of [beforeUrl, afterUrl]) {
  const parsed = new URL(value);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('A/B URLs must use HTTP or HTTPS.');
}

const browser = await chromium.launch({
  headless: true,
  timeout: 60000,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--enable-webgl2',
    '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage',
    '--force-color-profile=srgb'
  ]
});

const manifest = {
  schema: 2,
  createdAt: new Date().toISOString(),
  method: 'same-seed-same-browser-same-S26-Ultra-mobile-emulation-same-game-state-four-clock-phases-plus-performance-sampling',
  renderer: 'Chromium headless + ANGLE SwiftShader (software; no es benchmark físico del S26 Ultra)',
  deviceProfile,
  viewport: { ...viewport, deviceScaleFactor },
  captureSeed,
  beforeUrl,
  afterUrl,
  builds: {},
  phases: [],
  warnings: [
    'Pixel differences identify changes; edge energy is an auxiliary sharpness indicator, not a subjective quality verdict.',
    'Performance values use S26 Ultra capability emulation on SwiftShader; they are not physical Adreno measurements.',
    'Both versions use the same deterministic random seed, menu flow, scene-readiness gate and frozen clock.'
  ]
};

function saveManifest() {
  fs.mkdirSync(output, { recursive: true });
  const temporary = path.join(output, 'manifest.json.tmp');
  fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2) + '\n');
  fs.renameSync(temporary, path.join(output, 'manifest.json'));
}


async function sampleGraphicsPerformance(page, label, startupHeapTrace = []) {
  const samples = (startupHeapTrace || []).map(sample => ({...sample, sampleLabel:'Carga / entrada'}));
  const sampleStartedAt = Date.now();
  const collect = async () => withTimeout(page.evaluate(() => {
    if (typeof window.getGameHealthDebug !== 'function') throw new Error('getGameHealthDebug() is unavailable.');
    const health = window.getGameHealthDebug(), runtime = health.runtime || {}, fsr = window.__ELSN_FSR1 || null, renderResolution = runtime.renderResolution || window.__ELSN_RENDER_RESOLUTION?.() || null;
    const water = typeof window.__elSinNombreWaterDebugSnapshot === 'function' ? window.__elSinNombreWaterDebugSnapshot() : null;
    const memory = performance.memory && typeof performance.memory === 'object' ? performance.memory : null;
    const toMB = value => value!==null&&value!==undefined&&Number.isFinite(Number(value)) ? Number((Number(value) / 1048576).toFixed(2)) : null;
    return {
      build: document.querySelector('meta[name="el-sin-nombre-build"]')?.content || null,
      profile: runtime.graphicsProfile || null, fps: runtime.fps ?? health.fps ?? null,
      frameTiming: runtime.frameTimingMs || null, performanceAssessment: runtime.performanceAssessment || null,
      renderDpr: renderResolution?.renderDpr ?? runtime.renderDpr ?? null, renderWidth: renderResolution?.renderWidth ?? runtime.renderWidth ?? null, renderHeight: renderResolution?.renderHeight ?? runtime.renderHeight ?? null, renderResolution, qualityScaleFixed: renderResolution?.qualityScaleFixed ?? runtime.qualityScaleFixed ?? null, physicalPixelCoveragePct: renderResolution?.physicalPixelCoveragePct ?? runtime.physicalPixelCoveragePct ?? null,
      drawCalls: runtime.drawCalls ?? null, activeMeshes: runtime.activeMeshes ?? null, totalVertices: runtime.totalVertices ?? null,
      worldUpdateMs: runtime.worldUpdateMs ?? null, renderCpuMs: runtime.renderCpuMs ?? null,
      gpuRenderer: runtime.gpuRenderer || null, gpuVendor: runtime.gpuVendor || null, webglVersion: runtime.webglVersion || null,
      devicePixelRatio: runtime.devicePixelRatio ?? window.devicePixelRatio, isTouchDevice: runtime.isTouchDevice ?? null,
      deviceMemory: runtime.deviceMemory ?? navigator.deviceMemory ?? null, hardwareConcurrency: runtime.hardwareConcurrency ?? navigator.hardwareConcurrency ?? null,
      heapUsedMB: memory ? toMB(memory.usedJSHeapSize) : null,
      heapTotalMB: memory ? toMB(memory.totalJSHeapSize) : null,
      heapLimitMB: memory ? toMB(memory.jsHeapSizeLimit) : null,
      fsr1: fsr ? { enabled:fsr.enabled===true, method:fsr.method||null, outputDpr:fsr.outputDpr??null,
        inputScale:typeof fsr.inputScale==='function'?fsr.inputScale():null,
        effectiveSourceDpr:typeof fsr.effectiveSourceDpr==='function'?fsr.effectiveSourceDpr():null,
        source:typeof fsr.source==='function'?fsr.source():null, output:typeof fsr.output==='function'?fsr.output():null,
        reason:fsr.reason||null } : null,
      waterTimings: water?.timings || null
    };
  }), 10000, label + ' graphics telemetry sample');
  const initial = await collect();
  samples.push({...initial, elapsedMs:0, sampleLabel:'Entrada'});
  await page.waitForTimeout(8000);
  for (let index = 0; index < 8; index++) {
    const sample = await collect();
    samples.push({...sample, elapsedMs:Date.now()-sampleStartedAt, sampleLabel:'Estable '+(index+1)});
    if (index < 7) await page.waitForTimeout(1000);
  }
  const median = values => { const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b); if(!sorted.length)return null; const m=Math.floor(sorted.length/2); return Number((sorted.length%2?sorted[m]:(sorted[m-1]+sorted[m])/2).toFixed(3)); };
  const values = key => samples.map(sample=>sample[key]).filter(value=>value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value))).map(Number);
  const fpsValues=values('fps'),p95Values=samples.map(s=>s.frameTiming?.p95).filter(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))).map(Number),p99Values=samples.map(s=>s.frameTiming?.p99).filter(v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))).map(Number);
  const heapValues=values('heapUsedMB'),last=samples[samples.length-1]||{};
  return {label,sampleCount:samples.length,medianFps:median(fpsValues),minimumFps:fpsValues.length?Math.min(...fpsValues):null,
    medianFrameP95Ms:median(p95Values),medianFrameP99Ms:median(p99Values),medianWorldUpdateCpuMs:median(values('worldUpdateMs')),
    medianRenderSubmissionCpuMs:median(values('renderCpuMs')),medianDrawCalls:median(values('drawCalls')),
    heapInitialMB:samples[0]?.heapUsedMB??null,heapPeakMB:heapValues.length?Math.max(...heapValues):null,
    heapFinalMB:last.heapUsedMB??null,heapSampleCount:heapValues.length,
    profile:last.profile,build:last.build,renderDpr:last.renderDpr,renderWidth:last.renderWidth,renderHeight:last.renderHeight,renderResolution:last.renderResolution||null,nativeResolutionPreserved:last.nativeResolutionPreserved??null,
    gpuRenderer:last.gpuRenderer,gpuVendor:last.gpuVendor,webglVersion:last.webglVersion,devicePixelRatio:last.devicePixelRatio,
    isTouchDevice:last.isTouchDevice,deviceMemory:last.deviceMemory,hardwareConcurrency:last.hardwareConcurrency,
    fsr1:last.fsr1,performanceAssessment:last.performanceAssessment,samples};
}

async function bootGame(label, url) {
  const page = await browser.newPage({ viewport, deviceScaleFactor, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 17; SM-S948B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  page.setDefaultTimeout(60000);
  page.setDefaultNavigationTimeout(90000);
  const errors = [];
  const consoleErrors = [];
  page.on('pageerror', error => errors.push(String(error && error.stack || error)));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  await page.addInitScript(({ seed }) => {
    Object.defineProperty(Object.getPrototypeOf(navigator), 'deviceMemory', { configurable: true, get: () => 12 });
    Object.defineProperty(Object.getPrototypeOf(navigator), 'hardwareConcurrency', { configurable: true, get: () => 8 });
    if (new URLSearchParams(location.search).get('test') !== '1') return;
    let state = seed >>> 0;
    Math.random = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    Object.defineProperty(window, '__ELSN_CAPTURE_SEED__', { value: seed, configurable: false });
  }, { seed: captureSeed });

  const target = new URL(url);
  target.searchParams.set('test', '1');
  target.searchParams.delete('coastref');
  await page.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 90000 });

  const audioGate = page.locator('#audioGateStart');
  if (await audioGate.isVisible().catch(() => false)) await audioGate.click();
  await page.locator('#chooseQuality').waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#chooseQuality').click();
  await page.locator('#continueUnnamed').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('#continueUnnamed').click();

  const startupStartedAt = Date.now();
  try {
    await page.waitForFunction(
      () => window.__elSinNombreStartupSmoke?.worldReady === true ||
        !!document.querySelector('#intro.open'),
      undefined,
      { timeout: 240000, polling: 500 }
    );
    // Older baseline builds may expose the visible ready intro a frame before
    // their optional test API is attached. Treat UI readiness and test-API
    // readiness as separate gates so failures are attributed accurately.
    await page.waitForFunction(
      () => !!window.__ELSN_TEST__ &&
        typeof window.__ELSN_TEST__.prepareCaptureFrame === 'function' &&
        typeof window.__ELSN_TEST__.captureCanvas === 'function',
      undefined,
      { timeout: 30000, polling: 250 }
    );
  } catch (error) {
    const startupDiagnostics = await withTimeout(page.evaluate(() => ({
      readyState: document.readyState,
      bodyClass: document.body?.className || '',
      testApiAvailable: !!window.__ELSN_TEST__,
      testApiMethods: window.__ELSN_TEST__ ? Object.keys(window.__ELSN_TEST__).filter(key => /capture|render|prepare/i.test(key)) : [],
      introOpen: !!document.querySelector('#intro.open'),
      startupSmoke: window.__elSinNombreStartupSmoke || null,
      qualitySelectorVisible: !!document.querySelector('#chooseQuality'),
      continueButtonVisible: !!document.querySelector('#continueUnnamed'),
      introVisible: !!document.querySelector('#intro'),
      canvasCount: document.querySelectorAll('canvas').length,
      canvasSizes: [...document.querySelectorAll('canvas')].map(canvas => ({
        width: canvas.width, height: canvas.height,
        clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight
      }))
    })), 5000, label + ' startup diagnostics').catch(() => ({ evaluationFailedOrRendererBlocked: true }));
    manifest.builds[label] = {
      url, startupReady: false, startupWaitMs: Date.now() - startupStartedAt,
      pageErrors: errors, consoleErrors, startupDiagnostics
    };
    saveManifest();
    throw new Error(label + ' startup did not reach worldReady after ' +
      (Date.now() - startupStartedAt) + ' ms. Diagnostics: ' +
      JSON.stringify(startupDiagnostics) + '. Original error: ' + String(error?.message || error));
  }
  await page.locator('#intro.open').waitFor({ state: 'visible', timeout: 60000 });
  // Start a bounded 250 ms heap trace before the player enters the world.
  // It records the transition into the playable scene, not device-wide RAM/VRAM.
  await page.evaluate(() => {
    const trace = { startedAt: performance.now(), samples: [], timer: null };
    const capture = () => {
      const memory = performance.memory;
      if (!memory || !Number.isFinite(memory.usedJSHeapSize)) return;
      trace.samples.push({
        elapsedMs: Math.round(performance.now() - trace.startedAt),
        heapUsedMB: Number((memory.usedJSHeapSize / 1048576).toFixed(2)),
        heapTotalMB: Number((memory.totalJSHeapSize / 1048576).toFixed(2)),
        heapLimitMB: Number((memory.jsHeapSizeLimit / 1048576).toFixed(2))
      });
    };
    capture();
    trace.timer = window.setInterval(capture, 250);
    window.__ELSN_INSPECTOR_HEAP_TRACE = trace;
  });
  await page.locator('#newGameChoice').click();
  await page.waitForFunction(
    () => document.body.classList.contains('game-running') &&
      document.querySelector('#intro')?.getAttribute('aria-hidden') === 'true',
    undefined,
    { timeout: 30000, polling: 250 }
  );

  const readiness = await page.evaluate(async () => {
    const api = window.__ELSN_TEST__;
    if (!api || typeof api.prepareCaptureFrame !== 'function') {
      throw new Error('The game test API does not expose prepareCaptureFrame().');
    }
    const prepared = await api.prepareCaptureFrame({ timeoutMs: 120000 });
    const clock = window.__ELSN_ATMOSPHERE_CONTROLS;
    if (!clock || typeof clock.pause !== 'function' || typeof clock.setTime !== 'function') {
      throw new Error('The atmosphere clock does not expose pause() and setTime().');
    }
    if (typeof api.captureCanvas !== 'function') {
      throw new Error('The game test API does not expose captureCanvas().');
    }
    return {
      build: api.build || null,
      gameRunning: document.body.classList.contains('game-running'),
      worldReady: window.__elSinNombreStartupSmoke?.worldReady === true,
      readiness: prepared,
      clock: clock.getState?.() || null
    };
  });

  const startupHeapTrace = await page.evaluate(() => {
    const trace = window.__ELSN_INSPECTOR_HEAP_TRACE;
    if (!trace) return [];
    if (trace.timer) window.clearInterval(trace.timer);
    const memory = performance.memory;
    if (memory && Number.isFinite(memory.usedJSHeapSize)) {
      trace.samples.push({
        elapsedMs: Math.round(performance.now() - trace.startedAt),
        heapUsedMB: Number((memory.usedJSHeapSize / 1048576).toFixed(2)),
        heapTotalMB: Number((memory.totalJSHeapSize / 1048576).toFixed(2)),
        heapLimitMB: Number((memory.jsHeapSizeLimit / 1048576).toFixed(2))
      });
    }
    return trace.samples;
  });
  const performance = await sampleGraphicsPerformance(page, label, startupHeapTrace);
  manifest.builds[label] = {
    url,
    build: readiness.build,
    performance,
    worldReady: readiness.worldReady,
    gameRunning: readiness.gameRunning,
    readiness: readiness.readiness,
    initialClock: readiness.clock,
    pageErrors: errors,
    consoleErrors
  };
  if (!readiness.worldReady || !readiness.gameRunning) {
    throw new Error(label + ' did not reach a fully running, ready game scene.');
  }
  return { page, errors, consoleErrors };
}

async function capture(page, label, phase) {
  const result = await capturePhaseFrame(page, phase.hour, label, phase.id);
  const clockState = result.clockState;
  if (clockState && Number.isFinite(clockState.timeOfDay) &&
      Math.abs(clockState.timeOfDay - phase.hour) > 0.01) {
    throw new Error(label + ' clock did not settle at ' + phase.hour + ':00.');
  }
  const directory = path.join(output, label);
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, phase.id + '.png');
  fs.writeFileSync(file, result.bytes);
  return {
    label, phase: phase.id, hour: phase.hour,
    file: path.relative(process.cwd(), file),
    bytes: result.bytes.length, method: result.method,
    clock: clockState || null
  };
}

let before = null;
let after = null;
try {
  fs.mkdirSync(output, { recursive: true });

  // One baseline camera per zone and hour is resolved from the actual island
  // coordinates. The exact same camera list is replayed on the candidate build.
  before = await bootGame('before', beforeUrl);
  const comparisonPlan = await buildComparisonShots(before.page);
  manifest.islands = comparisonPlan.islands;
  manifest.zones = comparisonPlan.zones;
  manifest.capturePlan = {
    source: 'scripts/scene-capture-plan.json',
    zones: comparisonPlan.zones.length,
    phasesPerZone: phases.length,
    viewsPerZoneAndPhase: 1,
    framesPerBuild: comparisonPlan.shots.length
  };
  manifest.builds.before.captures = [];
  saveManifest();

  for (const shot of comparisonPlan.shots) {
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrame(before.page,shot,phase,'before');
    const relative=path.join('before',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.bytes);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.png.bytes,width:result.png.width,height:result.png.height,
      sha256:result.png.sha256,method:result.method,
      camera:shot.camera,cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,
      frameBarrier:result.frameBarrier,viewport:result.viewport,canvas:result.canvas,
      clock:result.clockState,tide:shot.tide||'natural',captureSeed};
    manifest.builds.before.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.before=capture;
    saveManifest();
    console.log('[HRAFN_ZONE_CAPTURE] before '+shot.zoneId+'/'+shot.phaseId+' '+result.bytes.length+' bytes');
  }
  await safeClosePage(before.page);
  before=null;

  after = await bootGame('after', afterUrl);
  if(manifest.builds.before.build&&manifest.builds.after.build&&manifest.builds.before.build===manifest.builds.after.build){
    throw new Error('Comparación rechazada: antes y después apuntan al mismo build '+manifest.builds.after.build+'.');
  }
  manifest.builds.after.captures=[];
  for(const shot of comparisonPlan.shots){
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrame(after.page,shot,phase,'after');
    const relative=path.join('after',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.bytes);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.png.bytes,width:result.png.width,height:result.png.height,
      sha256:result.png.sha256,method:result.method,
      camera:shot.camera,cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,
      frameBarrier:result.frameBarrier,viewport:result.viewport,canvas:result.canvas,
      clock:result.clockState,tide:shot.tide||'natural',captureSeed};
    manifest.builds.after.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.after=capture;
    saveManifest();
    console.log('[HRAFN_ZONE_CAPTURE] after '+shot.zoneId+'/'+shot.phaseId+' '+result.bytes.length+' bytes');
  }
  await safeClosePage(after.page);
  after=null;

  manifest.phases=phases.map(phase=>({
    id:phase.id,hour:phase.hour,
    capturedZones:manifest.zones.filter(zone=>zone.phases.some(row=>row.id===phase.id&&row.before?.cameraVerified&&row.after?.cameraVerified)).length
  }));
  const expected=manifest.capturePlan.framesPerBuild;
  const beforeCount=manifest.builds.before.captures.filter(item=>item.cameraVerified).length;
  const afterCount=manifest.builds.after.captures.filter(item=>item.cameraVerified).length;
  if(beforeCount!==expected||afterCount!==expected)throw new Error('Comparación incompleta: antes '+beforeCount+'/'+expected+', después '+afterCount+'/'+expected+'.');
  assertRuntimeClean(manifest.builds.before,'ANTES');
  assertRuntimeClean(manifest.builds.after,'DESPUÉS');
  const unmatched=manifest.zones.flatMap(zone=>zone.phases.filter(row=>
    !row.before?.cameraVerified||!row.after?.cameraVerified||
    !/^[a-f0-9]{64}$/i.test(row.before?.sha256||'')||!/^[a-f0-9]{64}$/i.test(row.after?.sha256||'')||
    row.before?.width!==row.after?.width||row.before?.height!==row.after?.height||
    row.before?.tide!==row.after?.tide||
    Math.abs(Number(row.before?.hour)-Number(row.after?.hour))>.01
  ).map(row=>zone.id+'/'+row.id));
  if(unmatched.length)throw new Error('Parejas de capturas sin integridad, resolución o sincronización verificadas: '+unmatched.join(', '));
  manifest.captureIntegrity={status:'verified',pairs:manifest.zones.reduce((sum,zone)=>sum+zone.phases.length,0),
    checkedFields:['cameraVerified','sha256','width','height','hour','tide','frameBarrier'],
    beforeRuntimeErrors:0,afterRuntimeErrors:0};
  manifest.warnings.push('La comparación de esta ejecución usa Chromium + ANGLE SwiftShader. No equivale a una medición ni captura física de la GPU Adreno.');
  manifest.finishedAt=new Date().toISOString();
  saveManifest();
  console.log('[HRAFN_AB_RESULT] '+JSON.stringify({
    zones:manifest.zones.length,phases:manifest.phases.length,
    framesPerBuild:expected,before:beforeCount,after:afterCount,
    seed:captureSeed,viewport,renderer:manifest.renderer
  }));
}catch(error){
  manifest.failure=String(error&&error.stack||error);
  manifest.finishedAt=new Date().toISOString();
  saveManifest();
  console.error('[HRAFN_AB_FATAL]',manifest.failure);
  process.exitCode=1;
}finally{
  if(before?.page)await safeClosePage(before.page);
  if(after?.page)await safeClosePage(after.page);
  await safeCloseBrowser(browser);
}
