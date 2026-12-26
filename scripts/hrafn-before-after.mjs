#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { expandCapturePlan, createZoneInspectionShots } from './scene-capture-inspection.mjs';

const beforeUrl = process.env.HRAFN_BEFORE_URL;
const afterUrl = process.env.HRAFN_AFTER_URL;
function revisionFor(label){
  const value=label==='before'?process.env.HRAFN_BEFORE_REVISION:process.env.HRAFN_AFTER_REVISION;
  return String(value||'').trim();
}
const output = path.resolve(process.env.HRAFN_COMPARE_OUT || 'artifacts/hrafn-before-after');
const captureSeed = Number.parseInt(process.env.HRAFN_CAPTURE_SEED || process.env.CAPTURE_SEED || '20261110', 10) >>> 0;
const viewport = { width: 384, height: 832 };
const deviceScaleFactor = 3.75;
const deviceProfile = { name: 'Samsung Galaxy S26 Ultra (emulado)', model: 'SM-S948B', deviceScaleFactor, deviceMemoryGB: 12, hardwareConcurrency: 8, touch: true, rendererLimit: 'CI usa ANGLE SwiftShader, no la GPU Adreno física' };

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


async function captureZoneFrame(page, shot, phase, label) {
  const prepared = await withTimeout(page.evaluate(async ({camera, hour, tide}) => {
    const clock = window.__ELSN_ATMOSPHERE_CONTROLS || window.__ELSN_ATMOSPHERE;
    const api = window.__ELSN_TEST__;
    const missing=[];
    if (!clock || typeof clock.pause !== 'function' || typeof clock.setTime !== 'function') missing.push('atmosphere.pause/setTime');
    if (!api || typeof api.setCamera !== 'function') missing.push('__ELSN_TEST__.setCamera');
    if (!api || typeof api.setWaterState !== 'function') missing.push('__ELSN_TEST__.setWaterState');
    if (!api || typeof api.sceneViewSnapshot !== 'function') missing.push('__ELSN_TEST__.sceneViewSnapshot');
    if (missing.length) {
      throw new Error('El juego no expone las API básicas de captura: '+missing.join(', ')+
        '. Diagnóstico: '+JSON.stringify({clockControls:!!window.__ELSN_ATMOSPHERE_CONTROLS,atmosphere:!!window.__ELSN_ATMOSPHERE,testApi:!!api,methods:api?Object.keys(api).filter(key=>/camera|water|capture|render/i.test(key)):[]}));
    }
    clock.pause();
    const clockState = clock.setTime(hour);
    api.setCamera(camera);
    api.setWaterState({time:hour,tide});
    const cameraReadback = api.sceneViewSnapshot();
    const actualPosition = cameraReadback?.camera || null;
    const actualTarget = cameraReadback?.target || null;
    const near = (a,b) => Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Math.abs(Number(a)-Number(b)) <= .20;
    const cameraVerified = !!actualPosition && !!actualTarget &&
      near(actualPosition.x,camera.x) && near(actualPosition.y,camera.y) && near(actualPosition.z,camera.z) &&
      near(actualTarget.x,camera.targetX) && near(actualTarget.y,camera.targetY) && near(actualTarget.z,camera.targetZ);
    if (!cameraVerified) {
      throw new Error('La cámara no alcanzó la zona solicitada: '+JSON.stringify({expected:camera,actual:cameraReadback}));
    }
    // Both the legacy baseline and the current candidate use the same live Babylon
    // loop during capture. Two ordinary browser RAF turns let the changed camera/time
    // reach the compositor without requiring candidate-only pause/resume APIs or
    // disabling reflections / changing the visual quality of either build.
    const frameReady=await new Promise(resolve=>{
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;clearTimeout(timeout);resolve(value);};
      const timeout=setTimeout(()=>finish(false),15000);
      requestAnimationFrame(()=>requestAnimationFrame(()=>finish(true)));
    });
    if(!frameReady)throw new Error('El navegador no terminó los dos fotogramas normales preparados para la captura.');
    return {clockState,cameraReadback,cameraVerified,frameReady,renderPaused:false,frameStrategy:'same-live-render-loop-two-raf'};
  }, {camera:shot.camera,hour:phase.hour,tide:shot.tide||'natural'}), 30000, label+' '+shot.zoneId+' '+phase.id+' preparación y congelación del fotograma');

  try {
    // The full-resolution frame is now static; the browser can read it without
    // competing against the 3D render loop or lowering the scene quality.
    await page.waitForTimeout(120);
    const expectedWidth=Number(prepared.cameraReadback?.viewport?.width);
    const expectedHeight=Number(prepared.cameraReadback?.viewport?.height);
    const pngDimensions=value=>{
      if(!Buffer.isBuffer(value)||value.length<24||value.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')return null;
      return {width:value.readUInt32BE(16),height:value.readUInt32BE(20)};
    };
    const valid=value=>{
      const dimensions=pngDimensions(value);
      return !!dimensions&&value.length>10000&&dimensions.width>0&&dimensions.height>0;
    };
    let bytes=null,method=null,compositorError=null,canvasReadbackError=null,screenshotError=null;
    try{
      const screenshot=await withTimeout(page.screenshot({
        type:'png',scale:'device',fullPage:false,animations:'disabled'
      }),20000,label+' '+shot.zoneId+' '+phase.id+' captura compuesta del navegador');
      const dimensions=pngDimensions(screenshot);
      if(valid(screenshot)&&dimensions.width===expectedWidth&&dimensions.height===expectedHeight){
        bytes=screenshot;
        method='playwright-composited-device-frame';
      }else{
        screenshotError='La captura compuesta no coincide con el viewport físico esperado: '+JSON.stringify({actual:dimensions,expected:{width:expectedWidth,height:expectedHeight}});
      }
    }catch(error){screenshotError=String(error?.message||error);}
    if(!valid(bytes)){
      let captureResult=null;
      try{
        captureResult=await withTimeout(page.evaluate(async()=>{
          const api=window.__ELSN_TEST__;
          if(!api||typeof api.captureCanvas!=='function')throw new Error('La API de captura del juego no está disponible.');
          const dataUrl=typeof api.captureCanvasBlob==='function'
            ?await api.captureCanvasBlob()
            :api.captureCanvas();
          return {dataUrl,canvasError:dataUrl?null:'La lectura asíncrona del lienzo no devolvió PNG.'};
        }),20000,label+' '+shot.zoneId+' '+phase.id+' lectura asíncrona del lienzo');
        const dataUrl=String(captureResult?.dataUrl||'');
        const dataUrlPrefix='data:image/png;base64,';
        const canvasBytes=dataUrl.startsWith(dataUrlPrefix)?Buffer.from(dataUrl.slice(dataUrlPrefix.length),'base64'):null;
        const dimensions=pngDimensions(canvasBytes);
        if(valid(canvasBytes)&&dimensions.width===expectedWidth&&dimensions.height===expectedHeight){
          bytes=canvasBytes;
          method='game-canvas-async-readback';
        }else{
          canvasReadbackError='La lectura asíncrona no coincide con la resolución esperada: '+JSON.stringify({actual:dimensions,expected:{width:expectedWidth,height:expectedHeight}});
        }
      }catch(error){canvasReadbackError=String(error?.message||error);}
    }
    if(!valid(bytes)){
      let session=null;
      try{
        session=await withTimeout(page.context().newCDPSession(page),5000,'CDP session creation');
        const shotResult=await withTimeout(session.send('Page.captureScreenshot',{
          format:'png',fromSurface:true,captureBeyondViewport:false,optimizeForSpeed:true
        }),15000,label+' '+shot.zoneId+' '+phase.id+' compositor fallback via CDP');
        const cdpBytes=Buffer.from(shotResult.data||'','base64');
        const dimensions=pngDimensions(cdpBytes);
        if(valid(cdpBytes)&&dimensions.width===expectedWidth&&dimensions.height===expectedHeight){
          bytes=cdpBytes;
          method='cdp-composited-frame';
        }else{
          compositorError='El compositor CDP devolvió una resolución distinta: '+JSON.stringify({actual:dimensions,expected:{width:expectedWidth,height:expectedHeight}});
        }
      }catch(error){compositorError=String(error?.message||error);}
      finally{if(session)await withTimeout(session.detach(),2000,'CDP session detach').catch(()=>{});}
    }
    const finalDimensions=pngDimensions(bytes);
    if(!valid(bytes)||finalDimensions.width!==expectedWidth||finalDimensions.height!==expectedHeight){
      throw new Error(label+' '+shot.zoneId+' '+phase.id+': no se obtuvo un PNG válido a resolución completa. Navegador: '+(screenshotError||'sin imagen válida')+'. Canvas: '+(canvasReadbackError||'sin lectura válida')+'. CDP: '+(compositorError||'sin imagen válida')+'.');
    }
    return {bytes,method,width:finalDimensions.width,height:finalDimensions.height,canvasReadbackError,screenshotError,...prepared};
  } finally {
    if(prepared.renderPaused){
      await page.evaluate(()=>{
        const api=window.__ELSN_TEST__;
        if(api&&typeof api.resumeAfterCapture==='function')return api.resumeAfterCapture();
        return false;
      }).catch(()=>null);
    }
  }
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
  const requestedIslands=new Set(String(process.env.HRAFN_CAPTURE_ISLANDS||'')
    .split(',').map(value=>value.trim()).filter(value=>/^[0-9]+$/.test(value))
    .map(value=>Number(value)-1));
  // expandCapturePlan() normalizes each zone into a flat object (id, islandIndex,
  // absolute, center, ...); it does not retain the original nested request.zone.
  // Convert the user-facing 1-based island selector to the planner's 0-based index.
  const selectedZones=requestedIslands.size
    ?expanded.zones.filter(zone=>zone.absolute!==true&&Number.isInteger(zone.islandIndex)&&requestedIslands.has(zone.islandIndex))
    :expanded.zones;
  if(requestedIslands.size&&!selectedZones.length){
    throw new Error('No hay zonas de captura para las islas solicitadas: '+[...requestedIslands].map(index=>index+1).join(', ')+'.');
  }
  const shots=[];
  const zones=[];
  for(const request of selectedZones){
    const zone={...request,focus:'coast',angles:[45],times:[6],tides:['natural'],includeOverview:false,includeTopDown:false};
    if(Number.isInteger(zone.islandIndex)&&!zone.absolute){
      const island=runtime.islands[zone.islandIndex];
      const islandRadius=Number(island?.r);
      if(!Number.isFinite(islandRadius)||islandRadius<=0)throw new Error('No hay radio válido para encuadrar la costa de '+request.id+'.');
      // Put the target on the sandy shoreline and the camera just offshore,
      // looking back across the wet/dry sand, foam and shallow-water band.
      const shoreRadius=Math.max(4,islandRadius*.90),shoreAngle=Math.PI/4;
      zone.center={
        x:Number((Math.sin(shoreAngle)*shoreRadius).toFixed(3)),
        y:Number(zone.center?.y)||2.2,
        z:Number((Math.cos(shoreAngle)*shoreRadius).toFixed(3))
      };
      zone.radiusMeters=12;
      zone.cameraDistanceMeters=8;
      zone.label=(zone.label||request.label||request.id)+' — costa';
    }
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
      url, revision: revisionFor(label)||null, startupReady: false, startupWaitMs: Date.now() - startupStartedAt,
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
    revision: revisionFor(label)||null,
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
    scope: 'capture-batch',
    selectedIslands: [...new Set(comparisonPlan.zones.map(zone => zone.islandIndex).filter(Number.isInteger).map(index => index + 1))].sort((a,b)=>a-b),
    selectedProfiles: ['coastline-light-depth-shadows'],
    cameraMatching: 'same-runtime-camera-replay',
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
      file:relative.replaceAll(path.sep,'/'),bytes:result.bytes.length,width:result.width,height:result.height,method:result.method,
      camera:shot.camera,cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,
      clock:result.clockState,tide:shot.tide||'natural'};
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
  const beforeRevision=revisionFor('before'),afterRevision=revisionFor('after');
  if(!/^[a-f0-9]{40}$/.test(beforeRevision)||!/^[a-f0-9]{40}$/.test(afterRevision)){
    throw new Error('Comparación rechazada: faltan los SHA completos de la revisión ANTES o DESPUÉS.');
  }
  if(beforeRevision===afterRevision){
    throw new Error('Comparación rechazada: ANTES y DESPUÉS apuntan al mismo commit '+afterRevision+'.');
  }
  manifest.builds.before.revision=beforeRevision;
  manifest.builds.after.revision=afterRevision;
  manifest.builds.after.captures=[];
  for(const shot of comparisonPlan.shots){
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrame(after.page,shot,phase,'after');
    const relative=path.join('after',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.bytes);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.bytes.length,width:result.width,height:result.height,method:result.method,
      camera:shot.camera,cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,
      clock:result.clockState,tide:shot.tide||'natural'};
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
  if(manifest.builds.before.pageErrors?.length||manifest.builds.after.pageErrors?.length||
     manifest.builds.before.consoleErrors?.length||manifest.builds.after.consoleErrors?.length){
    manifest.warnings.push('Se registraron errores de página o consola; revisar antes de aceptar la comparación.');
  }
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
