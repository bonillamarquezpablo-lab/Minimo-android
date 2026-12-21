#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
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

const captureScope=process.env.HRAFN_CAPTURE_SCOPE==='single-coast-zone'?'single-coast-zone':'full';

const phases = [
  { id: 'dawn', hour: 6 },
  { id: 'noon', hour: 12 },
  { id: 'dusk', hour: 18 },
  { id: 'midnight', hour: 0 }
];

function inspectPng(buffer, label) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 10000 ||
      buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || buffer.length < 24) {
    throw new Error(label + ': PNG vacío, incompleto o inválido.');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 640 || height < 360 ||
      width > 8192 || height > 8192) {
    throw new Error(label + ': resolución no válida (' + width + '×' + height + ').');
  }
  return {
    width, height, byteLength: buffer.length,
    sha256: createHash('sha256').update(buffer).digest('hex')
  };
}

function inspectCameraPair(before, after, label) {
  if (!before?.cameraVerified || !after?.cameraVerified) {
    throw new Error(label + ': cámara sin verificar en uno de los dos builds.');
  }
  if (before.tide !== after.tide || before.hour !== after.hour) {
    throw new Error(label + ': marea u hora distintas entre ANTES y DESPUÉS.');
  }
  const waterTimeBefore=Number(before.waterReadback?.oceanTime),waterTimeAfter=Number(after.waterReadback?.oceanTime);
  if(!Number.isFinite(waterTimeBefore)||!Number.isFinite(waterTimeAfter)||Math.abs(waterTimeBefore-waterTimeAfter)>.01||
     before.waterReadback?.tide?.mode!==after.waterReadback?.tide?.mode){
    throw new Error(label+': estado interno del agua distinto entre ANTES y DESPUÉS.');
  }
  const fields = ['x', 'y', 'z', 'targetX', 'targetY', 'targetZ'];
  for (const field of fields) {
    const a = Number(before.camera?.[field]);
    const b = Number(after.camera?.[field]);
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > 0.001) {
      throw new Error(label + ': cámara distinta entre builds en ' + field + ' (' + a + ' vs ' + b + ').');
    }
  }
  if (before.width !== after.width || before.height !== after.height) {
    throw new Error(label + ': resolución distinta entre builds.');
  }
  return true;
}

async function captureZoneFrame(page, shot, phase, label) {
  const captureStartedAt=Date.now();
  const prepared = await withTimeout(page.evaluate(async ({camera, hour, tide}) => {
    const clock = window.__ELSN_ATMOSPHERE_CONTROLS;
    const api = window.__ELSN_TEST__;
    if (!clock || typeof clock.pause !== 'function' || typeof clock.setTime !== 'function' ||
        !api || typeof api.setCamera !== 'function' ||
        typeof api.setWaterState !== 'function' || typeof api.sceneViewSnapshot !== 'function' ||
        typeof api.snapshot !== 'function') {
      throw new Error('El juego no expone todas las API necesarias para la captura por zona.');
    }
    clock.pause();
    const clockState = clock.setTime(hour);
    api.setCamera(camera);
    api.setWaterState({time:hour,tide,freeze:true});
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
    const clockReadback = typeof clock.getState === 'function' ? clock.getState() : clockState;
    const actualHour = Number(clockReadback?.timeOfDay ?? clockReadback?.hour ?? clockReadback?.time ?? clockState?.timeOfDay ?? clockState?.hour ?? clockState?.time);
    if (Number.isFinite(actualHour) && Math.abs(actualHour-hour)>0.01) {
      throw new Error('El reloj no alcanzó la hora solicitada: '+JSON.stringify({expected:hour,actual:clockReadback}));
    }
    const rawWaterReadback=api.snapshot()||{};
    const actualWaterTime=Number(rawWaterReadback?.oceanTime);
    const expectedTideMode=tide==='natural'?'natural':tide==='high'?'forced-high':'forced-low';
    if(Number.isFinite(actualWaterTime)&&Math.abs(actualWaterTime-hour)>.01){
      throw new Error('El reloj interno del oleaje no está congelado en la fase solicitada: '+JSON.stringify({expectedHour:hour,actualWaterTime,waterReadback:rawWaterReadback}));
    }
    if(rawWaterReadback?.tide?.mode&&rawWaterReadback.tide.mode!==expectedTideMode){
      throw new Error('La marea real no coincide con la solicitada: '+JSON.stringify({expectedTideMode,waterReadback:rawWaterReadback}));
    }
    const waterReadback={
      ...rawWaterReadback,
      oceanTime:Number.isFinite(actualWaterTime)?actualWaterTime:hour,
      tide:rawWaterReadback?.tide||{mode:expectedTideMode,verification:'setWaterState-acknowledged-legacy'},
      clockVerification:Number.isFinite(actualWaterTime)?'snapshot-readback':'setWaterState-acknowledged-legacy'
    };
    // Prefer a naturally presented Babylon frame, but do not let a starved software-render
    // loop block the whole capture. After a short grace period, render exactly one frame
    // synchronously with the same scene, camera, materials, shadows and water reflection.
    // This is a capture fallback only: it does not lower quality or disable scene features.
    if(typeof api.waitForRenderFrame!=='function'||typeof api.render!=='function')throw new Error('El juego no expone los controles de render necesarios para capturar.');
    let frameBarrier=await api.waitForRenderFrame({timeoutMs:8000});
    if(frameBarrier?.ready!==true||Number(frameBarrier?.framesDelta)<1){
      const fallbackStarted=performance.now();
      api.render();
      frameBarrier={ready:true,framesDelta:0,manualFrameRendered:true,elapsedMs:Number((performance.now()-fallbackStarted).toFixed(1)),
        renderLoopCount:Array.isArray(window.__ELSN_TEST__?._activeRenderLoops)?window.__ELSN_TEST__._activeRenderLoops.length:null,
        method:'synchronous-scene-render-fallback-preserving-quality'};
    }
    return {clockState:clockReadback||clockState,cameraReadback,cameraVerified,waterReadback,frameBarrier};
  }, {camera:shot.camera,hour:phase.hour,tide:shot.tide||'natural'}), 120000, label+' '+shot.zoneId+' '+phase.id+' preparación de cámara y fotograma');

  const canvas=page.locator('#renderCanvas');
  const canvasInfo=await withTimeout(canvas.evaluate(element=>({width:element.width,height:element.height})),5000,label+' canvas dimensions');
  if(!Number.isInteger(canvasInfo.width)||!Number.isInteger(canvasInfo.height)||canvasInfo.width<640||canvasInfo.height<360){
    throw new Error(label+' '+shot.zoneId+' '+phase.id+': resolución del canvas no válida '+JSON.stringify(canvasInfo));
  }

  let bytes=null,method='',pngAudit=null;
  const captureErrors={blob:null,cdp:null,playwright:null,legacy:null};
  const acceptPng=(candidate,captureMethod)=>{
    const audit=inspectPng(candidate,label+' '+shot.zoneId+' '+phase.id+' '+captureMethod);
    if(audit.width!==canvasInfo.width||audit.height!==canvasInfo.height){
      throw new Error(captureMethod+' devolvió '+audit.width+'×'+audit.height+' pero el canvas mide '+canvasInfo.width+'×'+canvasInfo.height+'.');
    }
    bytes=candidate;pngAudit=audit;method=captureMethod;
  };

  // Primary path: asynchronous Blob encoding. Unlike toDataURL(), this does not synchronously
  // serialize the whole preserved WebGL drawing buffer on the page's main thread.
  try{
    const blobResult=await withTimeout(page.evaluate(async()=>{
      const api=window.__ELSN_TEST__;
      const targetCanvas=document.getElementById('renderCanvas');
      if(!targetCanvas)throw new Error('Render canvas is missing in this test build.');
      // New candidates expose a named API; the 0.6.407 baseline predates it.
      // Use the native canvas Blob channel on that historical build instead of
      // rejecting the comparison before trying the same asynchronous WebGL readback.
      const source=typeof api?.captureCanvasBlob==='function'?'game-test-api-blob':'native-canvas-blob-compat';
      const blob=source==='game-test-api-blob'
        ?await api.captureCanvasBlob()
        :await new Promise((resolve,reject)=>{
          try{targetCanvas.toBlob(value=>value?resolve(value):reject(new Error('HTMLCanvasElement.toBlob returned an empty Blob')),'image/png');}
          catch(error){reject(error);}
        });
      if(!(blob instanceof Blob)||blob.size<10000)throw new Error('The asynchronous canvas channel returned an empty or invalid Blob.');
      const dataUrl=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result||''));
        reader.onerror=()=>reject(new Error('FileReader could not encode the captured PNG Blob.'));
        reader.readAsDataURL(blob);
      });
      return {dataUrl,source};
    }),35000,label+' '+shot.zoneId+' '+phase.id+' asynchronous Blob capture');
    const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(blobResult?.dataUrl||'');
    if(!match)throw new Error('The async Blob channel did not return a PNG data URL.');
    acceptPng(Buffer.from(match[1],'base64'),blobResult.source||'native-canvas-blob-compat');
  }catch(error){captureErrors.blob=String(error?.message||error);}

  // First fallback: capture the complete viewport compositor surface without a crop rectangle.
  // The target game canvas fills the mobile viewport, and omitting clip avoids a second layout/readback path.
  if(!bytes){
    let session=null;
    try{
      session=await withTimeout(page.context().newCDPSession(page),3000,'CDP session creation');
      const result=await withTimeout(session.send('Page.captureScreenshot',{
        format:'png',fromSurface:true,captureBeyondViewport:false,optimizeForSpeed:true
      }),12000,label+' '+shot.zoneId+' '+phase.id+' full-viewport compositor capture');
      if(!result?.data)throw new Error('CDP returned no screenshot data.');
      acceptPng(Buffer.from(result.data,'base64'),'cdp-viewport-composited-frame');
    }catch(error){captureErrors.cdp=String(error?.message||error);}
    finally{if(session)await withTimeout(session.detach(),1500,'CDP session detach').catch(()=>{});}
  }

  // Second fallback: Playwright captures the viewport (not the canvas element) at device scale.
  if(!bytes){
    try{
      const screenshot=await withTimeout(page.screenshot({type:'png',fullPage:false,animations:'disabled',timeout:10000}),12000,
        label+' '+shot.zoneId+' '+phase.id+' Playwright viewport screenshot');
      acceptPng(screenshot,'playwright-viewport-screenshot');
    }catch(error){captureErrors.playwright=String(error?.message||error);}
  }

  // Last compatibility fallback: retain the old synchronous data-URL API, but never let it stall the run.
  if(!bytes){
    try{
      const dataUrl=await withTimeout(page.evaluate(()=>window.__ELSN_TEST__?.captureCanvas?.()||null),8000,
        label+' '+shot.zoneId+' '+phase.id+' legacy canvas readback');
      const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl||'');
      if(!match)throw new Error('The legacy canvas API did not return a PNG data URL.');
      acceptPng(Buffer.from(match[1],'base64'),'game-canvas-legacy-readback');
    }catch(error){captureErrors.legacy=String(error?.message||error);}
  }

  if(!bytes){
    throw new Error(label+' '+shot.zoneId+' '+phase.id+': todos los canales de captura fallaron. '+JSON.stringify(captureErrors));
  }

  return {
    buffer:bytes,
    method,
    ...pngAudit,
    visualAudit:{method:'Pillow report audit',pending:true},
    waterReadback:prepared.waterReadback,
    captureMs:Date.now()-captureStartedAt,
    captureErrors,
    ...prepared
  };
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
  const expectedIndexes=[...new Set(expanded.zones.map(zone=>zone.islandIndex).filter(Number.isInteger))].sort((a,b)=>a-b);
  if(expectedIndexes.length!==13||expectedIndexes.some((value,index)=>value!==index)){
    throw new Error('El plan costero debe conservar cobertura explícita de las 13 islas: '+JSON.stringify(expectedIndexes));
  }
  if(runtime.islands.length!==13)throw new Error('El runtime publicó '+runtime.islands.length+' islas; se esperaban 13 para la prueba costera.');
  const shots=[];
  const zones=[];
  const viewProfiles=[
    {id:'surf-foam',label:'Espuma y rompiente',cameraRadius:1.62,cameraHeight:3.4,targetRadius:.965,targetHeight:.16},
    {id:'wet-dry-transition',label:'Arena húmeda y seca',cameraRadius:2.08,cameraHeight:7.0,targetRadius:.88,targetHeight:.42}
  ];
  const selectedIndexes=captureScope==='single-coast-zone'?[0]:expectedIndexes;
  const selectedProfiles=captureScope==='single-coast-zone'?viewProfiles.slice(0,1):viewProfiles;
  for(const islandIndex of selectedIndexes){
    const island=runtime.islands[islandIndex];
    if(!island||![island.x,island.z,island.r].every(Number.isFinite)||island.r<4){
      throw new Error('Geometría costera no válida para isla '+(islandIndex+1)+': '+JSON.stringify(island));
    }
    const angleDegrees=(45+islandIndex*137.508)%360;
    const angle=angleDegrees*Math.PI/180;
    const radialX=Math.sin(angle),radialZ=Math.cos(angle);
    for(const profile of selectedProfiles){
      const zoneId='coast-island-'+String(islandIndex+1).padStart(2,'0')+'-'+profile.id;
      const zoneLabel='Isla '+String(islandIndex+1).padStart(2,'0')+' — '+profile.label;
      const target={
        x:island.x+radialX*island.r*profile.targetRadius,
        y:profile.targetHeight,
        z:island.z+radialZ*island.r*profile.targetRadius
      };
      const camera={
        x:island.x+radialX*island.r*profile.cameraRadius,
        y:profile.cameraHeight,
        z:island.z+radialZ*island.r*profile.cameraRadius,
        targetX:target.x,targetY:target.y,targetZ:target.z
      };
      const zoneRecord={id:zoneId,label:zoneLabel,islandIndex,capturePurpose:profile.id,
        cameraAngleDegrees:Number(angleDegrees.toFixed(3)),phases:[]};
      for(const phase of phases){
        const id=zoneId+'-'+phase.id;
        shots.push({
          id,camera:{...camera},time:phase.hour,tide:'natural',zoneId,zoneLabel,
          islandIndex,phaseId:phase.id,hour:phase.hour,
          inspectionFocus:'coast',
          inspectionPurpose:profile.id,
          worldTarget:{...target},
          cameraAngleDegrees:Number(angleDegrees.toFixed(3))
        });
        zoneRecord.phases.push({id:phase.id,hour:phase.hour,before:null,after:null,comparison:null});
      }
      zones.push(zoneRecord);
    }
  }
  const expectedFramesPerBuild=selectedIndexes.length*selectedProfiles.length*phases.length;
  if(shots.length!==expectedFramesPerBuild)throw new Error('Presupuesto costero inesperado: se esperaban '+expectedFramesPerBuild+' vistas para el alcance '+captureScope+', se generaron '+shots.length+'.');
  if(shots.length>120)throw new Error('El comparador superaría el presupuesto seguro de 120 imágenes por versión: '+shots.length);
  return {shots,zones,islands:runtime.islands,planPath,profileCount:selectedProfiles.length,scope:captureScope,sourceCoverageIslandCount:expectedIndexes.length};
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
  method: 'coastal-material-ab-same-seed-same-browser-same-camera-per-island-same-tide-four-clock-phases-full-resolution-png-audit',
  capturePurpose: 'water-surf-foam-wet-sand-dry-sand-transition',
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
  const performance = captureScope==='single-coast-zone'
    ? {label,sampleCount:0,skipped:true,skipReason:'El humo A/B de una zona valida capturas, no mide rendimiento con SwiftShader; las mediciones de GPU se realizan en una prueba dedicada.'}
    : await sampleGraphicsPerformance(page, label, startupHeapTrace);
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
    sourceRole: '13-island-canonical-world-index',
    purpose: 'coastal-texture-ab',
    scope: comparisonPlan.scope,
    sourceCoverageIslandCount: comparisonPlan.sourceCoverageIslandCount,
    zones: comparisonPlan.zones.length,
    islandCount: comparisonPlan.islands.length,
    profilesPerIsland: comparisonPlan.profileCount,
    phasesPerZone: phases.length,
    viewsPerZoneAndPhase: 1,
    framesPerBuild: comparisonPlan.shots.length,
    expectedFramesPerBuild: captureScope==='single-coast-zone'?4:104
  };
  manifest.builds.before.captures = [];
  saveManifest();

  for (const shot of comparisonPlan.shots) {
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrame(before.page,shot,phase,'before');
    const relative=path.join('before',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.buffer);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.byteLength,width:result.width,height:result.height,sha256:result.sha256,
      method:result.method,cameraProfile:shot.inspectionPurpose,cameraAngleDegrees:shot.cameraAngleDegrees,
      camera:shot.camera,cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,
      visualAudit:result.visualAudit,waterReadback:result.waterReadback,captureMs:result.captureMs,captureErrors:result.captureErrors,frameBarrier:result.frameBarrier,clock:result.clockState,tide:shot.tide||'natural'};
    manifest.builds.before.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.before=capture;
    saveManifest();
    console.log('[HRAFN_ZONE_CAPTURE] before '+shot.zoneId+'/'+shot.phaseId+' '+result.byteLength+' bytes');
  }
  await safeClosePage(before.page);
  before=null;

  after = await bootGame('after', afterUrl);
  if(!manifest.builds.before.build||!manifest.builds.after.build){
    throw new Error('Comparación rechazada: ambos builds deben publicar un identificador de versión verificable.');
  }
  if(manifest.builds.before.build===manifest.builds.after.build){
    throw new Error('Comparación rechazada: antes y después apuntan al mismo build '+manifest.builds.after.build+'.');
  }
  manifest.builds.after.captures=[];
  for(const shot of comparisonPlan.shots){
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrame(after.page,shot,phase,'after');
    const relative=path.join('after',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.buffer);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.byteLength,width:result.width,height:result.height,sha256:result.sha256,
      method:result.method,cameraProfile:shot.inspectionPurpose,cameraAngleDegrees:shot.cameraAngleDegrees,
      camera:shot.camera,cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,
      visualAudit:result.visualAudit,waterReadback:result.waterReadback,captureMs:result.captureMs,captureErrors:result.captureErrors,frameBarrier:result.frameBarrier,clock:result.clockState,tide:shot.tide||'natural'};
    manifest.builds.after.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.after=capture;
    if(row?.before)inspectCameraPair(row.before,row.after,shot.zoneId+'/'+shot.phaseId);
    saveManifest();
    console.log('[HRAFN_ZONE_CAPTURE] after '+shot.zoneId+'/'+shot.phaseId+' '+result.byteLength+' bytes');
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
