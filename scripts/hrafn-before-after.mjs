#!/usr/bin/env node
// [camera-locked-capture] Verify the live Babylon render camera after every manual frame; never accept player-follow framing.
// [surf-single-frame-ab] R10 retry: update the frozen surf mesh after coastal preparation and reframe above the waterline.
// [installed-vs-candidate] Resolve ANTES from current main and capture DESPUÉS from the exact V4 candidate commit.
// [revalidated-baseline] Reject any run whose ANTES build is not the installed main revision captured at job start.
// [integrity-test-updated] Run the focused 24-pair batch after aligning the readiness contract with the live function.
// [scan-budget-contract] Keep the 0.6.404 versus 0.6.409 image batch tied to the current texture scan options.
// [workflow-timeout-contract] Revalidate the exact main-versus-candidate build using the current workflow safety ceiling.
// [requested-2026-12-22] Regenerate Island 1's 24 BEFORE/AFTER pairs from identical camera poses and publish the verified gallery.
// [island-closeup-24-captures] Repeat all 24 paired Island 1 close-ups after the camera-locked smoke check passed.
// [island-closeup-24-captures] R06: 24 identical 0.55 m rendered-sand views in 0.6.404 and 0.6.410; keep R01-R05 historical entries.
// [R04-ground-relative-camera] Verify clearance against rendered GroundMesh and aim at the actual water/terrain crossing.
// [R04-diagnostic-gate] Accept only the measured shoreline intersection; never infer camera height from world Y.
// [R04-contract-refresh] The public capture is accepted only with six ground-relative 55 cm poses.
// [R04-baseline-check] Replay one candidate-resolved pose on the installed build and reject any ground-height mismatch.
// [R04-wide-shoreline-scan] Resolve camera at first measured rendered-terrain-to-water crossing.
// [island-closeup-24-captures] Trigger R04 true 55 cm ground-relative A/B recapture after all diagnostic count contracts pass.
// [island-closeup-24-captures] R06 compares the exact 0.6.404 installed release with 0.6.410 on Isla 1, all four phases and both shoreline profiles.
// The game-side inspection hold prevents its live simulation from re-queuing beach work during a still capture.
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
// Canvas backing dimensions remain stable for the lifetime of each fixed-size capture page.
// Cache the first verified read so a heavily loaded software renderer does not need a DOM round-trip per frame.
const canvasDimensionsByPage = new WeakMap();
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

const captureScope=process.env.HRAFN_CAPTURE_SCOPE||'full';
const macroWaterTime=Number.parseFloat(process.env.HRAFN_CAPTURE_WATER_TIME||'37');
if(captureScope==='single-surf-macro'&&!Number.isFinite(macroWaterTime))throw new Error('HRAFN_CAPTURE_WATER_TIME must be a finite wave time in seconds.');
if(!['full','single-coast-zone','single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)){
  throw new Error('HRAFN_CAPTURE_SCOPE must be full, single-coast-zone, single-view, single-surf-macro, capture-batch, matched-original-16, island-coast-40, island-coast-closeup-24 or island-coast-smoke-4.');
}
const allPhases = [
  { id: 'dawn', hour: 6 },
  { id: 'noon', hour: 12 },
  { id: 'dusk', hour: 18 },
  { id: 'midnight', hour: 0 }
];
const requestedPhase=process.env.HRAFN_CAPTURE_PHASE||'dawn';
if(['single-view','single-surf-macro','capture-batch'].includes(captureScope)&&!['all',...allPhases.map(phase=>phase.id)].includes(requestedPhase)){
  throw new Error('HRAFN_CAPTURE_PHASE must be dawn, noon, dusk, midnight or all.');
}
const phases=captureScope==='island-coast-smoke-4'
  ?allPhases.filter(phase=>['dawn','noon'].includes(phase.id))
  :['single-view','single-surf-macro','capture-batch'].includes(captureScope)&&requestedPhase!=='all'
    ?allPhases.filter(phase=>phase.id===requestedPhase)
    :allPhases;

function cameraFingerprint(readback,label='capture camera') {
  const raw=readback?.camera?{
    x:readback.camera.x,y:readback.camera.y,z:readback.camera.z,
    targetX:readback.target?.x,targetY:readback.target?.y,targetZ:readback.target?.z
  }:readback;
  const fields=['x','y','z','targetX','targetY','targetZ'];
  const values=fields.map(field=>{
    const value=Number(raw?.[field]);
    if(!Number.isFinite(value))throw new Error(label+': falta la coordenada '+field+'.');
    return Number(value.toFixed(4));
  });
  return createHash('sha256').update(JSON.stringify(values)).digest('hex');
}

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

function relativeCameraCoordinates(readback,groundY){
  const camera=readback?.camera||readback||{};
  const target=readback?.target||{x:readback?.targetX,y:readback?.targetY,z:readback?.targetZ};
  const base=Number(groundY);
  if(!Number.isFinite(base))throw new Error('Missing local ground height for relative camera validation.');
  const values={
    x:Number(camera.x),y:Number(camera.y)-base,z:Number(camera.z),
    targetX:Number(target.x),targetY:Number(target.y)-base,targetZ:Number(target.z)
  };
  if(Object.values(values).some(value=>!Number.isFinite(value)))throw new Error('Non-finite ground-relative camera coordinate.');
  return values;
}
function relativeCameraCoordinatesMatch(a,b,tolerance=.001){
  return ['x','y','z','targetX','targetY','targetZ'].every(field=>
    Number.isFinite(Number(a?.[field]))&&Number.isFinite(Number(b?.[field]))&&
    Math.abs(Number(a[field])-Number(b[field]))<=tolerance);
}

function inspectCameraPair(before, after, label) {
  if(after?.coastalIntegration?.ready!==true||after.coastalIntegration.islandIndex!==after.islandIndex||
     after.coastalIntegration.textureMapsReady!==true||
     after.coastalIntegration.detailMapReady!==true||
     after.coastalIntegration.detailTextureName!=='CoastalSandMicroDetailV4'||
     after.coastalIntegration.bindingsValid!==true){
    throw new Error(label+': se rechaza la imagen: la arena V4 no está activa en el material real de la isla fotografiada.');
  }
  const coastalMaps=after.coastalPbrTextures||after.coastalStatePrepared?.textureMaps;
  const expectedMapFiles={
    albedo:'./assets/textures/sand-color.jpg',
    normal:'./assets/textures/sand-normal-gl.jpg',
    roughness:'./assets/textures/sand-roughness.jpg'
  };
  if(coastalMaps?.ready!==true||coastalMaps?.source!=='ambientCG Ground 060 2K JPG'||
     JSON.stringify(coastalMaps?.files)!==JSON.stringify(expectedMapFiles)||
     !['albedo','normal','roughness'].every(key=>
       Number(coastalMaps?.sizes?.[key]?.width)>=1024&&Number(coastalMaps?.sizes?.[key]?.height)>=1024)){
    throw new Error(label+': se rechaza la captura: los tres mapas PBR no están cargados con la resolución esperada. '+JSON.stringify(coastalMaps));
  }
  if(after?.coastalStatePrepared?.ready!==true||
     after.coastalStatePrepared?.state?.complete!==true||
     after.coastalStatePrepared?.wetDry?.contrastVerified!==true||
     after.coastalStatePrepared?.foam?.ready!==true){
    throw new Error(label+': se rechaza la captura porque la humedad, la transición seco/húmedo o la espuma no terminaron de prepararse.');
  }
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
  if(before.cameraMatching==='ground-relative-translation-preserving-view-direction'&&
     after.cameraMatching===before.cameraMatching){
    const beforeGround=Number(before.cameraGroundY),afterGround=Number(after.cameraGroundY);
    const verticalOffset=beforeGround-afterGround;
    if(!Number.isFinite(beforeGround)||!Number.isFinite(afterGround)||!Number.isFinite(verticalOffset)){
      throw new Error(label+': falta la altura de terreno para validar la cámara relativa.');
    }
    for(const field of fields){
      const a=Number(before.camera?.[field]),b=Number(after.camera?.[field]);
      const expectedOffset=['y','targetY'].includes(field)?verticalOffset:0;
      if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs((a-b)-expectedOffset)>.001){
        throw new Error(label+': encuadre relativo distinto entre builds en '+field+' ('+a+' vs '+b+').');
      }
    }
    const beforeClearance=Number(before.camera?.y)-beforeGround;
    const afterClearance=Number(after.camera?.y)-afterGround;
    const beforeTargetHeight=Number(before.camera?.targetY)-beforeGround;
    const afterTargetHeight=Number(after.camera?.targetY)-afterGround;
    if(Math.abs(beforeClearance-.55)>.01||Math.abs(afterClearance-.55)>.01||
       Math.abs(beforeTargetHeight-afterTargetHeight)>.001){
      throw new Error(label+': la cámara no conserva los 55 cm sobre cada terreno y el mismo ángulo de visión.');
    }
    const beforeLive=relativeCameraCoordinates(before.cameraReadback,beforeGround);
    const afterLive=relativeCameraCoordinates(after.cameraReadback,afterGround);
    const beforePlanned=relativeCameraCoordinates(before.camera,beforeGround);
    const afterPlanned=relativeCameraCoordinates(after.camera,afterGround);
    if(!relativeCameraCoordinatesMatch(beforeLive,afterLive)||!relativeCameraCoordinatesMatch(beforePlanned,afterPlanned)||
       before.cameraFingerprint!==cameraFingerprint(before.cameraReadback,label+' ANTES')||
       after.cameraFingerprint!==cameraFingerprint(after.cameraReadback,label+' DESPUÉS')||
       before.plannedCameraFingerprint!==cameraFingerprint(before.camera,label+' planned ANTES')||
       after.plannedCameraFingerprint!==cameraFingerprint(after.camera,label+' planned DESPUÉS')){
      throw new Error(label+': encuadre relativo distinto o lectura individual de cámara no verificada.');
    }
  }else{
    for (const field of fields) {
      const a = Number(before.camera?.[field]);
      const b = Number(after.camera?.[field]);
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > 0.001) {
        throw new Error(label + ': cámara distinta entre builds en ' + field + ' (' + a + ' vs ' + b + ').');
      }
    }
    const beforeFingerprint=before.cameraFingerprint||cameraFingerprint(before.cameraReadback,label+' ANTES');
    const afterFingerprint=after.cameraFingerprint||cameraFingerprint(after.cameraReadback,label+' DESPUÉS');
    if(beforeFingerprint!==afterFingerprint||before.plannedCameraFingerprint!==after.plannedCameraFingerprint){
      throw new Error(label+': huella de cámara distinta entre ANTES y DESPUÉS; se rechaza la pareja.');
    }
  }
  if(before.referenceRunId||after.referenceRunId){
    if(before.referenceRunId!==after.referenceRunId||before.referenceZoneId!==after.referenceZoneId||
       before.referenceCameraVerified!==true||after.referenceCameraVerified!==true){
      throw new Error(label+': una de las capturas no coincide con la cámara guardada en el archivo original.');
    }
    const reference=before.referenceCamera||after.referenceCamera;
    for(const field of fields){
      if(!Number.isFinite(Number(reference?.[field]))||
         Math.abs(Number(before.camera?.[field])-Number(reference[field]))>.001||
         Math.abs(Number(after.camera?.[field])-Number(reference[field]))>.001){
        throw new Error(label+': la cámara ya no coincide exactamente con la referencia original en '+field+'.');
      }
    }
  }
  if (before.width !== after.width || before.height !== after.height) {
    throw new Error(label + ': resolución distinta entre builds.');
  }
  return true;
}

function cameraReadbackMatchesReference(readback,reference,tolerance=.002){
  const actualCamera=readback?.camera||{},actualTarget=readback?.target||{};
  const values=[
    [actualCamera.x,reference?.x],[actualCamera.y,reference?.y],[actualCamera.z,reference?.z],
    [actualTarget.x,reference?.targetX],[actualTarget.y,reference?.targetY],[actualTarget.z,reference?.targetZ]
  ];
  return values.every(([actual,expected])=>Number.isFinite(Number(actual))&&Number.isFinite(Number(expected))&&
    Math.abs(Number(actual)-Number(expected))<=tolerance);
}

async function captureZoneFrame(page, shot, phase, label) {
  const captureStartedAt=Date.now();
  const usePresentedCanvas=['single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope);
  const prepared = await withTimeout(page.evaluate(async ({camera, hour, waterTime, tide, usePresentedCanvas, islandIndex, requireCoastalIntegration, isSurfMacroCapture}) => {
    const clock = window.__ELSN_ATMOSPHERE_CONTROLS;
    const api = window.__ELSN_TEST__;
    if (!clock || typeof clock.pause !== 'function' || typeof clock.setTime !== 'function' ||
        !api || typeof api.setCamera !== 'function' ||
        typeof api.setWaterState !== 'function' || typeof api.sceneViewSnapshot !== 'function' ||
        typeof api.snapshot !== 'function') {
      throw new Error('El juego no expone todas las API necesarias para la captura por zona.');
    }
    const cameraControl=window.__ELSN_CAMERA_CONTROL;
    if(!cameraControl||typeof cameraControl.setMode!=='function'||typeof cameraControl.getMode!=='function'||
      cameraControl.setMode('free')!==true||cameraControl.getMode()!=='free'){
      throw new Error('El controlador de cámara no pudo bloquearse en modo libre.');
    }
    clock.pause();
    const clockState=clock.setTime(hour);
    const selectedWaterTime=Number.isFinite(Number(waterTime))?Number(waterTime):hour;
    let coastalPbrTextures=null;
    if(requireCoastalIntegration){
      if(typeof api.prepareCoastalPbrTextures!=='function'){
        throw new Error('El candidato no permite comprobar la carga de los tres mapas PBR de Arena V2.');
      }
      coastalPbrTextures=await api.prepareCoastalPbrTextures({timeoutMs:120000});
      const files=coastalPbrTextures?.files||{};
      if(coastalPbrTextures?.ready!==true||files.albedo!=='./assets/textures/sand-color.jpg'||
         files.normal!=='./assets/textures/sand-normal-gl.jpg'||
         files.roughness!=='./assets/textures/sand-roughness.jpg'){
        throw new Error('Los mapas PBR reales de Arena V2 no están listos: '+JSON.stringify(coastalPbrTextures));
      }
    }
    let coastalIntegration=null;
    if(Number.isInteger(islandIndex)&&typeof api.setCoastalInspectionIsland==='function'){
      coastalIntegration=api.setCoastalInspectionIsland(islandIndex);
    }else if(requireCoastalIntegration){
      throw new Error('El candidato no permite activar y comprobar la arena V2 de la isla '+(islandIndex+1)+'.');
    }
    if(requireCoastalIntegration&&(coastalIntegration?.ready!==true||coastalIntegration.islandIndex!==islandIndex||
      coastalIntegration.textureMapsReady!==true||coastalIntegration.detailMapReady!==true||
      coastalIntegration.detailTextureName!=='CoastalSandMicroDetailV4'||coastalIntegration.bindingsValid!==true)){
      throw new Error('La arena V4 no está activa y enlazada al material fotografiado de la isla '+(islandIndex+1)+'.');
    }
    api.setCamera(camera);
    api.setWaterState({time:selectedWaterTime,tide,freeze:true});
    let coastalStatePrepared=null;
    if(requireCoastalIntegration){
      if(typeof api.prepareCoastalBeachState!=='function')throw new Error('El candidato no ofrece preparación completa de humedad y espuma costera.');
      const beachDeadline=Date.now()+180000;
      let beachAttempts=0;
      while(true){
        coastalStatePrepared=await api.prepareCoastalBeachState({islandIndex,timeoutMs:45000});
        if(coastalStatePrepared?.ready===true)break;
        const state=coastalStatePrepared?.state||{};
        const cellsComplete=Number(state.readyCells)>=Number(state.totalCells)&&Number(state.totalCells)>0;
        if(!cellsComplete||state.workPending!==true){
          throw new Error('La playa sigue incompleta; no se guardará esta captura. '+JSON.stringify(coastalStatePrepared));
        }
        beachAttempts++;
        if(Date.now()>=beachDeadline)throw new Error('La arena terminó de generar sus celdas, pero el trabajo pendiente no se cerró tras '+beachAttempts+' comprobaciones. '+JSON.stringify(coastalStatePrepared));
        await new Promise(resolve=>setTimeout(resolve,1500));
      }
      coastalStatePrepared={...coastalStatePrepared,settleRetries:beachAttempts};
    }
    // The first setWaterState runs before the inspected beach/foam meshes are fully prepared.
    // Re-apply the frozen wave phase after beach preparation, then drain the existing sliced
    // shoreline update so the still frame contains the actual breaking crest, not stale/empty foam.
    let shorelineFoamDiagnostics=null;
    if(isSurfMacroCapture===true&&requireCoastalIntegration){
      if(typeof api.advanceWaterWork!=='function'||typeof api.sheetOpacityDepth!=='function'){
        throw new Error('La captura de rompiente requiere el bombeo de trabajo costero y sus diagnósticos.');
      }
      api.setWaterState({time:selectedWaterTime,tide,freeze:true});
      const foamDeadline=Date.now()+45000;
      let foamAttempts=0;
      shorelineFoamDiagnostics=api.sheetOpacityDepth();
      while(shorelineFoamDiagnostics?.updatePending===true&&Date.now()<foamDeadline&&foamAttempts<256){
        shorelineFoamDiagnostics=api.advanceWaterWork();
        foamAttempts++;
      }
      if(shorelineFoamDiagnostics?.workComplete!==true||Number(shorelineFoamDiagnostics?.totalColumns)<1){
        throw new Error('La malla de espuma no terminó de actualizarse en la fase congelada: '+JSON.stringify({foamAttempts,shorelineFoamDiagnostics}));
      }
      if(Number(shorelineFoamDiagnostics?.nonZeroAlphaVertices)<1||Number(shorelineFoamDiagnostics?.maxEffectiveAlpha)<=.01){
        throw new Error('La fase elegida no produce espuma visible en la zona de rompiente; se rechaza la captura vacía: '+JSON.stringify(shorelineFoamDiagnostics));
      }
      coastalStatePrepared={...coastalStatePrepared,shorelineFoamDiagnostics:{...shorelineFoamDiagnostics,foamPumpCalls:foamAttempts}};
    }
    const readActiveRenderCamera=()=>{
      if(typeof api.getCaptureCameraReadback!=='function'){
        throw new Error('El juego no expone getCaptureCameraReadback(); no se aceptará una cámara global ambigua.');
      }
      const state=api.getCaptureCameraReadback();
      if(!state?.camera||!state?.target)throw new Error('La cámara del juego devolvió una lectura incompleta: '+JSON.stringify(state));
      return state;
    };
    const near=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=.01;
    if(typeof api.restoreCaptureCamera!=='function')throw new Error('El juego no expone restoreCaptureCamera(); no se iniciará una captura sin bloqueo recuperable.');
    const initialCameraReadback=api.restoreCaptureCamera();
    const initialPosition=initialCameraReadback.camera||{};
    const initialTarget=initialCameraReadback.target||{};
    const initialCameraVerified=initialCameraReadback.source==='game-owned-capture-camera'&&
      initialCameraReadback.captureLocked===true&&initialCameraReadback.activeCameraMatchesCapture===true&&
      initialCameraReadback.cameraMode==='free'&&
      near(initialPosition.x,camera.x)&&near(initialPosition.y,camera.y)&&near(initialPosition.z,camera.z)&&
      near(initialTarget.x,camera.targetX)&&near(initialTarget.y,camera.targetY)&&near(initialTarget.z,camera.targetZ);
    if(!initialCameraVerified){
      throw new Error('La cámara activa no alcanzó la posición solicitada: '+JSON.stringify({expected:camera,actual:initialCameraReadback}));
    }
    const clockReadback = typeof clock.getState === 'function' ? clock.getState() : clockState;
    const actualHour = Number(clockReadback?.timeOfDay ?? clockReadback?.hour ?? clockReadback?.time ?? clockState?.timeOfDay ?? clockState?.hour ?? clockState?.time);
    if (Number.isFinite(actualHour) && Math.abs(actualHour-hour)>0.01) {
      throw new Error('El reloj no alcanzó la hora solicitada: '+JSON.stringify({expected:hour,actual:clockReadback}));
    }
    const rawWaterReadback=api.snapshot()||{};
    const actualWaterTime=Number(rawWaterReadback?.oceanTime);
    const expectedTideMode=tide==='natural'?'natural':tide==='high'?'forced-high':'forced-low';
    if(Number.isFinite(actualWaterTime)&&Math.abs(actualWaterTime-selectedWaterTime)>.01){
      throw new Error('El reloj interno del oleaje no está congelado en la fase solicitada: '+JSON.stringify({expectedWaterTime:selectedWaterTime,lightingHour:hour,actualWaterTime,waterReadback:rawWaterReadback}));
    }
    if(rawWaterReadback?.tide?.mode&&rawWaterReadback.tide.mode!==expectedTideMode){
      throw new Error('La marea real no coincide con la solicitada: '+JSON.stringify({expectedTideMode,waterReadback:rawWaterReadback}));
    }
    const waterReadback={
      ...rawWaterReadback,
      oceanTime:Number.isFinite(actualWaterTime)?actualWaterTime:selectedWaterTime,
      tide:rawWaterReadback?.tide||{mode:expectedTideMode,verification:'setWaterState-acknowledged-legacy'},
      clockVerification:Number.isFinite(actualWaterTime)?'snapshot-readback':'setWaterState-acknowledged-legacy'
    };
    // A one-view request uses the WebGL frame already presented after camera/time selection.
    // Full A/B audits retain the separate Babylon render-target + MSAA reference path.
    if(typeof api.stop!=='function')throw new Error('El juego no expone stop() en su API de captura.');
    const renderStarted=performance.now();
    let frameBarrier;
    if(usePresentedCanvas){
      if(typeof api.renderStaticCaptureFrame!=='function'||
        typeof api.captureCanvasBlob!=='function'){
        throw new Error('El juego no expone las API de fotograma estático y PNG Blob.');
      }
      // Render exactly one full-quality scene frame, then keep Babylon stopped while
      // the browser reads the preserved drawing buffer. This prevents SwiftShader from
      // competing with PNG encoding across thousands of scene meshes/reflection meshes.
      frameBarrier=await api.renderStaticCaptureFrame();
      if(frameBarrier?.ready!==true||frameBarrier?.sceneReady!==true||frameBarrier?.renderLoopStopped!==true||
        frameBarrier?.manualFrameRendered!==true||frameBarrier?.frameEndSignalled!==true||
        frameBarrier?.waterReflectionDisabled!==false||frameBarrier?.waterReflectionWasEnabled!==true||
        Number(frameBarrier?.waterReflectionMeshes)<1){
        throw new Error('El fotograma estático no conserva los reflejos o no detuvo el render continuo: '+JSON.stringify(frameBarrier));
      }
      frameBarrier={...frameBarrier,method:'manual-static-scene-render'};
    }else{
      if(typeof api.captureSceneScreenshot!=='function')throw new Error('El juego no expone captureSceneScreenshot().');
      api.stop();
      frameBarrier={ready:true,renderLoopStopped:true,method:'paused-loop-babylon-render-target-msaa'};
    }
    const renderedCameraReadback=usePresentedCanvas
      ?(frameBarrier?.cameraAfterFrame||readActiveRenderCamera())
      :readActiveRenderCamera();
    const renderedPosition=renderedCameraReadback.camera||{};
    const renderedTarget=renderedCameraReadback.target||{};
    const cameraVerified=renderedCameraReadback.source==='game-owned-capture-camera'&&
      renderedCameraReadback.captureLocked===true&&renderedCameraReadback.activeCameraMatchesCapture===true&&
      renderedCameraReadback.cameraMode==='free'&&
      near(renderedPosition.x,camera.x)&&near(renderedPosition.y,camera.y)&&near(renderedPosition.z,camera.z)&&
      near(renderedTarget.x,camera.targetX)&&near(renderedTarget.y,camera.targetY)&&near(renderedTarget.z,camera.targetZ);
    if(!cameraVerified){
      throw new Error('La cámara del juego se desvió antes de guardar la imagen: '+JSON.stringify({expected:camera,actual:renderedCameraReadback}));
    }
    return {clockState:clockReadback||clockState,cameraReadback:renderedCameraReadback,cameraVerified,
      cameraControlMode:cameraControl.getMode(),waterReadback,frameBarrier,coastalIntegration,coastalPbrTextures,coastalStatePrepared,
      preparationMs:Number((performance.now()-renderStarted).toFixed(1))};
  }, {camera:shot.camera,hour:phase.hour,waterTime:shot.waterTime??phase.hour,tide:shot.tide||'natural',usePresentedCanvas,islandIndex:shot.islandIndex,requireCoastalIntegration:label==='after',isSurfMacroCapture:captureScope==='single-surf-macro'}), 240000, label+' '+shot.zoneId+' '+phase.id+' preparación de cámara y fotograma');

  let canvasInfo=canvasDimensionsByPage.get(page);
  if(!canvasInfo){
    const canvas=page.locator('#renderCanvas');
    canvasInfo=await withTimeout(canvas.evaluate(element=>({width:element.width,height:element.height})),30000,label+' initial canvas dimensions');
    if(!Number.isInteger(canvasInfo.width)||!Number.isInteger(canvasInfo.height)||canvasInfo.width<640||canvasInfo.height<360){
      throw new Error(label+' '+shot.zoneId+' '+phase.id+': resolución del canvas no válida '+JSON.stringify(canvasInfo));
    }
    canvasDimensionsByPage.set(page,canvasInfo);
  }

  const captureErrors={renderTarget:null};
  let captureResult=null,bytes=null,pngAudit=null,sourceDataUrl='';
  try{
    if(usePresentedCanvas){
      // Read a single manually rendered, full-quality WebGL frame through PNG Blob.
      // Babylon has been stopped after the frame was drawn, so SwiftShader does not
      // spend more time rendering while the browser encodes the preserved buffer.
      const blobCaptureStartedAt=Date.now();
      const blobPayload=await withTimeout(page.evaluate(async()=>{
        const api=window.__ELSN_TEST__;
        if(typeof api?.captureCanvasBlob!=='function')throw new Error('The game does not expose captureCanvasBlob().');
        const blob=await api.captureCanvasBlob();
        if(!(blob instanceof Blob)||blob.type!=='image/png'||blob.size<10000){
          throw new Error('The presented WebGL canvas returned an invalid PNG Blob: '+JSON.stringify({type:blob?.type,size:blob?.size}));
        }
        const bitmap=await createImageBitmap(blob);
        const sampleCanvas=document.createElement('canvas');sampleCanvas.width=96;sampleCanvas.height=54;
        const sampleContext=sampleCanvas.getContext('2d',{willReadFrequently:true});
        sampleContext.drawImage(bitmap,0,0,sampleCanvas.width,sampleCanvas.height);
        const pixels=sampleContext.getImageData(0,0,sampleCanvas.width,sampleCanvas.height).data;
        const luminance=new Float32Array(sampleCanvas.width*sampleCanvas.height);
        let minLuma=255,maxLuma=0,sumLuma=0,nonFlat=0;const buckets=new Set();
        for(let pixel=0,index=0;pixel<pixels.length;pixel+=4,index++){
          const luma=Math.round(.2126*pixels[pixel]+.7152*pixels[pixel+1]+.0722*pixels[pixel+2]);
          luminance[index]=luma;
          minLuma=Math.min(minLuma,luma);maxLuma=Math.max(maxLuma,luma);sumLuma+=luma;buckets.add(luma>>3);
          if(pixels[pixel+3]>0&&luma>4)nonFlat++;
        }
        let gradientSum=0,gradientSamples=0;
        for(let y=0;y<sampleCanvas.height-1;y++){
          for(let x=0;x<sampleCanvas.width-1;x++){
            const index=y*sampleCanvas.width+x;
            gradientSum+=Math.abs(luminance[index+1]-luminance[index])+Math.abs(luminance[index+sampleCanvas.width]-luminance[index]);
            gradientSamples+=2;
          }
        }
        const edgeEnergy=Number((gradientSum/Math.max(1,gradientSamples)).toFixed(3));
        const focusStatus=edgeEnergy>=2?'clear':edgeEnergy>=.9?'review':'soft';
        bitmap.close?.();
        const imageAudit={method:'browser-decode-and-sampled-pixel-audit',sampleWidth:96,sampleHeight:54,
          minLuma,maxLuma,meanLuma:Number((sumLuma/luminance.length).toFixed(2)),
          luminanceBuckets:buckets.size,nonFlatRatio:Number((nonFlat/luminance.length).toFixed(3)),
          edgeEnergy,focusStatus,decoded:true};
        if(maxLuma-minLuma<12||buckets.size<8||imageAudit.nonFlatRatio<.05){
          throw new Error('La imagen PNG se puede decodificar, pero parece vacía, plana o casi negra: '+JSON.stringify(imageAudit));
        }
        const dataUrl=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(reader.error||new Error('Could not read the WebGL canvas PNG Blob.'));
          reader.readAsDataURL(blob);
        });
        return {dataUrl,blobBytes:blob.size,imageAudit};
      }),60000,label+' '+shot.zoneId+' '+phase.id+' async WebGL canvas Blob PNG');
      const dataUrl=blobPayload?.dataUrl||'';
      sourceDataUrl=dataUrl;
      const prefix='data:image/png;base64,';
      if(!dataUrl.startsWith(prefix))throw new Error('The asynchronous WebGL canvas capture did not return a PNG data URL.');
      bytes=Buffer.from(dataUrl.slice(prefix.length),'base64');
      if(bytes.length!==blobPayload.blobBytes)throw new Error('The WebGL canvas PNG Blob changed size during transfer.');
      const elapsedMs=Date.now()-blobCaptureStartedAt;
      pngAudit=inspectPng(bytes,label+' '+shot.zoneId+' '+phase.id+' webgl-canvas-toBlob-png');
      captureResult={
        method:'webgl-canvas-toBlob-png',
        elapsedMs,
        samples:null,
        imageAudit:blobPayload.imageAudit
      };
    }else{
      captureResult=await withTimeout(page.evaluate(async({width,height})=>{
        const api=window.__ELSN_TEST__;
        if(typeof api?.captureSceneScreenshot!=='function')throw new Error('Babylon render-target capture API is unavailable.');
        return await api.captureSceneScreenshot({width,height});
      },{width:canvasInfo.width,height:canvasInfo.height}),65000,
        label+' '+shot.zoneId+' '+phase.id+' Babylon render-target screenshot');
      const dataUrl=captureResult?.dataUrl||'';
      sourceDataUrl=dataUrl;
      const prefix='data:image/png;base64,';
      if(!dataUrl.startsWith(prefix))throw new Error('Babylon render-target capture did not return a PNG data URL.');
      const encoded=dataUrl.slice(prefix.length);
      if(!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw new Error('Babylon render-target PNG payload is malformed.');
      bytes=Buffer.from(encoded,'base64');
      pngAudit=inspectPng(bytes,label+' '+shot.zoneId+' '+phase.id+' babylon-render-target-msaa');
      if(pngAudit.width!==canvasInfo.width||pngAudit.height!==canvasInfo.height){
        throw new Error('Render-target capture returned '+pngAudit.width+'×'+pngAudit.height+' but requested canvas size was '+canvasInfo.width+'×'+canvasInfo.height+'.');
      }
    }
  }catch(error){
    captureErrors.renderTarget=String(error?.message||error);
    throw new Error(label+' '+shot.zoneId+' '+phase.id+': screenshot capture failed. '+JSON.stringify(captureErrors));
  }
  if(!sourceDataUrl.startsWith('data:image/png;base64,'))throw new Error(label+' '+shot.zoneId+' '+phase.id+': no hay una imagen PNG de origen para el visor en directo.');
  const previewDataUrl=await withTimeout(page.evaluate(async(dataUrl)=>{
    const image=new Image();image.decoding='async';image.src=dataUrl;await image.decode();
    const width=640,height=360,canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d',{alpha:false});
    if(!context)throw new Error('No se pudo crear el lienzo de vista previa.');
    context.fillStyle='#07101b';context.fillRect(0,0,width,height);
    const scale=Math.min(width/image.naturalWidth,height/image.naturalHeight);
    const drawWidth=image.naturalWidth*scale,drawHeight=image.naturalHeight*scale;
    context.drawImage(image,(width-drawWidth)/2,(height-drawHeight)/2,drawWidth,drawHeight);
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('No se pudo codificar la vista previa JPEG.')),'image/jpeg',.78));
    if(blob.size<3000)throw new Error('La vista previa JPEG está vacía o incompleta.');
    const encoded=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error||new Error('No se pudo leer la vista previa.'));reader.readAsDataURL(blob);});
    return {dataUrl:encoded,bytes:blob.size,width,height};
  },sourceDataUrl),30000,label+' '+shot.zoneId+' '+phase.id+' live comparison preview');
  const previewUrl=String(previewDataUrl?.dataUrl||'');
  if(!previewUrl.startsWith('data:image/jpeg;base64,'))throw new Error(label+' '+shot.zoneId+' '+phase.id+': la vista previa no es JPEG.');
  const previewBytes=Buffer.from(previewUrl.slice('data:image/jpeg;base64,'.length),'base64');
  if(previewBytes.length!==Number(previewDataUrl.bytes)||previewBytes.length<3000)throw new Error(label+' '+shot.zoneId+' '+phase.id+': vista previa JPEG corrupta.');
  const method=captureResult.method||(usePresentedCanvas?'webgl-canvas-toBlob-png':'babylon-render-target-msaa');
  return {
    buffer:bytes,previewBytes,previewWidth:previewDataUrl.width,previewHeight:previewDataUrl.height,method,...pngAudit,
    visualAudit:captureResult.imageAudit||{method:'Pillow report audit',pending:true},
    waterReadback:prepared.waterReadback,captureMs:Date.now()-captureStartedAt,captureErrors,
    frameBarrier:{...prepared.frameBarrier,screenshotElapsedMs:captureResult.elapsedMs,samples:captureResult.samples},
    cameraReadback:prepared.cameraReadback,cameraVerified:prepared.cameraVerified,
    cameraControlMode:prepared.cameraControlMode,clockState:prepared.clockState,
    coastalIntegration:prepared.coastalIntegration,coastalPbrTextures:prepared.coastalPbrTextures,coastalStatePrepared:prepared.coastalStatePrepared
  };
}

function verifyPersistedCapture(file,result,label){
  if(!fs.existsSync(file))throw new Error(label+': la imagen no existe después de guardarla.');
  const saved=fs.readFileSync(file);
  const audit=inspectPng(saved,label+' persisted PNG');
  if(saved.length!==result.byteLength||audit.sha256!==result.sha256||audit.width!==result.width||audit.height!==result.height){
    throw new Error(label+': la imagen guardada no coincide con la captura validada.');
  }
  return audit;
}

async function captureZoneFrameWithRetry(page,shot,phase,label){
  const maxAttempts=3;
  for(let attempt=1;attempt<=maxAttempts;attempt++){
    try{return await captureZoneFrame(page,shot,phase,label);}
    catch(error){
      const message=String(error?.message||error);
      const retryable=/workPending|trabajo pendiente|timed? out|timeout|exceeded|canvas|Blob|render.*frame|frame.*render|camera|cámara|punto de mira|activeCamera/i.test(message);
      if(!retryable||attempt===maxAttempts)throw error;
      console.warn('[HRAFN_CAPTURE_RETRY] '+JSON.stringify({build:label,zone:shot.zoneId,phase:phase.id,attempt,nextAttempt:attempt+1,reason:message.slice(0,500)}));
      await new Promise(resolve=>setTimeout(resolve,2000*attempt));
    }
  }
  throw new Error('Unreachable capture retry state.');
}

async function buildComparisonShots(page) {
  const runtime = await page.evaluate((requestedScope) => {
    const api=window.__ELSN_TEST__;
    if(!api||!Array.isArray(api.islands))throw new Error('El juego no publicó el inventario real de islas.');
    if(['island-coast-closeup-24','single-surf-macro'].includes(requestedScope)&&typeof api.resolveCoastalCameraAnchor!=='function'){
      throw new Error('El juego no expone el anclaje de cámara sobre la arena renderizada.');
    }
    return {islands:api.islands.map(island=>({name:island.name,x:Number(island.x),z:Number(island.z),r:Number(island.r)}))};
  },captureScope);
  const planPath=path.resolve('scripts/scene-capture-plan.json');
  const sourcePlan=JSON.parse(fs.readFileSync(planPath,'utf8'));
  const expanded=expandCapturePlan(sourcePlan);
  const expectedIndexes=[...new Set(expanded.zones.map(zone=>zone.islandIndex).filter(Number.isInteger))].sort((a,b)=>a-b);
  if(expectedIndexes.length!==13||expectedIndexes.some((value,index)=>value!==index)){
    throw new Error('El plan costero debe conservar cobertura explícita de las 13 islas: '+JSON.stringify(expectedIndexes));
  }
  if(runtime.islands.length!==13)throw new Error('El runtime publicó '+runtime.islands.length+' islas; se esperaban 13 para la prueba costera.');
  const focusedCameraPlanFile=process.env.HRAFN_CAPTURE_CAMERA_PLAN_FILE||'';
  if(captureScope==='matched-original-16'){
    if(!focusedCameraPlanFile)throw new Error('Falta HRAFN_CAPTURE_CAMERA_PLAN_FILE para reproducir los 16 encuadres originales.');
    const referencePath=path.resolve(focusedCameraPlanFile);
    const referencePlan=JSON.parse(fs.readFileSync(referencePath,'utf8'));
    if(referencePlan.schema!==1||referencePlan.sourceOriginalRunId!=='50818288471'||referencePlan.expectedPairs!==16||!Array.isArray(referencePlan.zones)){
      throw new Error('El plan de referencia no corresponde al archivo original verificado de 104 parejas.');
    }
    const shots=[],zones=[],seen=new Set(),selectedIslandNumbers=[...(referencePlan.selectedIslands||[])],selectedProfileIds=[...(referencePlan.selectedProfiles||[])];
    for(const sourceZone of referencePlan.zones){
      const zoneId=String(sourceZone.id||'');
      const profile=String(sourceZone.profile||'');
      if(!/^coast-island-\d{2}-(surf-foam|wet-dry-transition)$/.test(zoneId)||!['surf-foam','wet-dry-transition'].includes(profile)){
        throw new Error('Zona o perfil no válido en el plan de cámaras originales: '+zoneId);
      }
      if(seen.has(zoneId))throw new Error('Zona duplicada en el plan de cámaras originales: '+zoneId);
      seen.add(zoneId);
      const islandIndex=Number(sourceZone.islandIndex);
      if(!Number.isInteger(islandIndex)||islandIndex<0||islandIndex>=13)throw new Error('Índice de isla no válido: '+zoneId);
      const rows=Array.isArray(sourceZone.phases)?sourceZone.phases:[];
      if(rows.length!==4)throw new Error('La zona '+zoneId+' debe contener las cuatro horas originales.');
      const zoneRecord={id:zoneId,label:sourceZone.label||zoneId,islandIndex,capturePurpose:profile,
        cameraAngleDegrees:Number(sourceZone.cameraAngleDegrees),sourceOriginalRunId:referencePlan.sourceOriginalRunId,
        sourceOriginalZoneId:zoneId,phases:[]};
      for(const row of rows){
        const phaseId=String(row.id||''),phase=allPhases.find(item=>item.id===phaseId);
        const camera=row.camera||{};
        const fields=['x','y','z','targetX','targetY','targetZ'];
        if(!phase||Number(row.hour)!==phase.hour||!fields.every(key=>Number.isFinite(Number(camera[key])))){
          throw new Error('Hora o cámara original inválida: '+zoneId+'/'+phaseId);
        }
        if(row.tide!=='natural')throw new Error('La marea original debe ser natural: '+zoneId+'/'+phaseId);
        const savedCamera=Object.fromEntries(fields.map(key=>[key,Number(camera[key])]));
        shots.push({id:zoneId+'-'+phaseId,camera:savedCamera,time:phase.hour,tide:'natural',zoneId,zoneLabel:zoneRecord.label,
          islandIndex,phaseId,hour:phase.hour,inspectionFocus:'coast',inspectionPurpose:profile,
          worldTarget:{x:savedCamera.targetX,y:savedCamera.targetY,z:savedCamera.targetZ},
          cameraAngleDegrees:Number(row.cameraAngleDegrees??sourceZone.cameraAngleDegrees),
          referenceCamera:{...savedCamera},sourceOriginalRunId:referencePlan.sourceOriginalRunId,sourceOriginalZoneId:zoneId});
        zoneRecord.phases.push({id:phaseId,hour:phase.hour,before:null,after:null,comparison:null,
          sourceOriginalRunId:referencePlan.sourceOriginalRunId,sourceOriginalZoneId:zoneId});
      }
      zones.push(zoneRecord);
    }
    if(zones.length!==4||shots.length!==16||selectedIslandNumbers.length!==2||selectedProfileIds.length!==2){
      throw new Error('El plan enlazado debe contener 4 zonas y exactamente 16 parejas.');
    }
    return {shots,zones,islands:runtime.islands,planPath:referencePath,profileCount:2,scope:captureScope,
      sourceCoverageIslandCount:13,selectedIslandNumbers,selectedProfileIds,sourceOriginalRunId:referencePlan.sourceOriginalRunId};
  }
  if(focusedCameraPlanFile)throw new Error('El plan de cámaras originales solo puede usarse con matched-original-16.');
  const shots=[];
  const zones=[];
  const closeupMode=captureScope==='full'||captureScope==='single-surf-macro'||captureScope==='island-coast-closeup-24'||captureScope==='island-coast-smoke-4';
  // Only the dedicated 24-pair review uses the macro camera; other capture modes keep their established heights.
  const macro55Mode=captureScope==='island-coast-closeup-24'||captureScope==='single-surf-macro';
  const viewProfiles=[
    // Close, raised views: sand must fill enough of the frame to judge the material, not appear as a distant strip.
    {id:'surf-foam',label:'Espuma y rompiente',cameraHeight:4.2,targetHeight:.08,cameraOffsetMeters:7.5,targetOffsetMeters:-.6,closeupCameraOffsetMeters:-3.2,closeupTargetOffsetMeters:0.6,closeupCameraHeight:1.05,macroLandwardOffsetMeters:3.1,macroTargetOffsetMeters:0,macroLookTargetHeightOffsetMeters:.18},
    {id:'wet-dry-transition',label:'Arena húmeda y seca',cameraHeight:7.5,targetHeight:.08,cameraOffsetMeters:6.0,targetOffsetMeters:-5.0,closeupCameraOffsetMeters:-2.8,closeupTargetOffsetMeters:0.15,closeupCameraHeight:1.0,macroLandwardOffsetMeters:2.8,macroTargetOffsetMeters:0}
  ];
  const selectedIslandNumber=Number.parseInt(process.env.HRAFN_CAPTURE_ISLAND_INDEX||'1',10);
  if(closeupMode&&selectedIslandNumber!==1){
    throw new Error('La tanda de primeros planos está limitada exclusivamente a la Isla 1.');
  }
  if(['single-view','single-surf-macro','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)&&(!Number.isInteger(selectedIslandNumber)||selectedIslandNumber<1||selectedIslandNumber>13)){
    throw new Error('HRAFN_CAPTURE_ISLAND_INDEX must be an island number from 1 to 13.');
  }
  const parseIslandList=(raw,fallback)=>{
    const values=String(raw||fallback).split(',').map(value=>Number.parseInt(value.trim(),10));
    if(!values.length||values.some(value=>!Number.isInteger(value)||value<1||value>13)||new Set(values).size!==values.length){
      throw new Error('HRAFN_CAPTURE_ISLANDS must contain unique island numbers from 1 to 13.');
    }
    return values;
  };
  const selectedIslandNumbers=captureScope==='capture-batch'
    ?parseIslandList(process.env.HRAFN_CAPTURE_ISLANDS,'1,2')
    :['single-view','single-surf-macro','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?[selectedIslandNumber]
    :expectedIndexes.map(index=>index+1);
  if(captureScope==='capture-batch'&&selectedIslandNumbers.length!==2){
    throw new Error('capture-batch requires exactly two selected islands to keep the 16-view budget.');
  }
  const selectedIndexes=captureScope==='single-coast-zone'?[0]
    :['single-view','single-surf-macro','capture-batch','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?selectedIslandNumbers.map(value=>value-1):expectedIndexes;
  // The batch uses both canonical coastal profiles and all four phases for exact 104-set matching.
  const requestedProfile=process.env.HRAFN_CAPTURE_PROFILE||'wet-dry-transition';
  if(['single-view','single-surf-macro'].includes(captureScope)&&!viewProfiles.some(profile=>profile.id===requestedProfile)){
    throw new Error('HRAFN_CAPTURE_PROFILE must be wet-dry-transition or surf-foam.');
  }
  const parseProfileList=(raw,fallback)=>{
    const values=String(raw||fallback).split(',').map(value=>value.trim());
    if(!values.length||values.some(value=>!viewProfiles.some(profile=>profile.id===value))||new Set(values).size!==values.length){
      throw new Error('HRAFN_CAPTURE_PROFILES must contain unique valid coastal profiles.');
    }
    return values;
  };
  const selectedProfileIds=captureScope==='capture-batch'
    ?parseProfileList(process.env.HRAFN_CAPTURE_PROFILES,'surf-foam,wet-dry-transition')
    :['single-view','single-surf-macro'].includes(captureScope)?[requestedProfile]
    :captureScope==='single-coast-zone'?['wet-dry-transition']:viewProfiles.map(profile=>profile.id);
  if(captureScope==='capture-batch'&&selectedProfileIds.length!==2){
    throw new Error('capture-batch requires both coastal profiles to keep the 16-view budget.');
  }
  const selectedProfiles=viewProfiles.filter(profile=>selectedProfileIds.includes(profile.id));
  for(const islandIndex of selectedIndexes){
    const island=runtime.islands[islandIndex];
    if(!island||![island.x,island.z,island.r].every(Number.isFinite)||island.r<4){
      throw new Error('Geometría costera no válida para isla '+(islandIndex+1)+': '+JSON.stringify(island));
    }
    const baseAngleDegrees=(45+islandIndex*137.508)%360;
    // Keep every view on one coastal sector; nearby angle offsets avoid scanning unrelated shores.
    // smoke-4 is exactly one angle × two coastal profiles × two clock phases = four A/B pairs per build.
    const cameraOffsetsDegrees=captureScope==='island-coast-closeup-24'?[-22,0,22]:captureScope==='island-coast-smoke-4'?[0]:captureScope==='island-coast-40'?[-18,-9,0,9,18]:[0];
    for(const [viewIndex,angleOffsetDegrees] of cameraOffsetsDegrees.entries()){
      const angleDegrees=(baseAngleDegrees+angleOffsetDegrees+360)%360;
      const angle=angleDegrees*Math.PI/180;
      const radialX=Math.sin(angle),radialZ=Math.cos(angle);
      for(const profile of selectedProfiles){
        const viewSuffix=['island-coast-40','island-coast-closeup-24'].includes(captureScope)?'-view-'+String(viewIndex+1).padStart(2,'0'):'';
        const zoneId='coast-island-'+String(islandIndex+1).padStart(2,'0')+'-'+profile.id+viewSuffix;
        const zoneLabel='Isla '+String(islandIndex+1).padStart(2,'0')+' — '+profile.label+(macro55Mode?' — MACRO 55 cm':'')+(['island-coast-40','island-coast-closeup-24'].includes(captureScope)?' — encuadre '+(viewIndex+1)+'/'+cameraOffsetsDegrees.length:'');
        const shoreRadius=island.r*.92;
        const cameraRadialDistance=closeupMode?shoreRadius+profile.closeupCameraOffsetMeters:shoreRadius+profile.cameraOffsetMeters;
        const targetRadialDistance=closeupMode?shoreRadius+profile.closeupTargetOffsetMeters:shoreRadius+profile.targetOffsetMeters;
        const macroAnchor=macro55Mode?await page.evaluate(({islandIndex,angle,landwardOffsetMeters,targetOffsetMeters,waterTime})=>{
          const api=window.__ELSN_TEST__;
          if(typeof api?.resolveCoastalCameraAnchor!=='function')throw new Error('Falta el anclaje costero sobre el terreno renderizado.');
          return api.resolveCoastalCameraAnchor({islandIndex,angle,time:waterTime,landwardOffsetMeters,targetOffsetMeters,eyeHeightMeters:.55});
        },{islandIndex,angle,landwardOffsetMeters:captureScope==='single-surf-macro'?2.1:profile.macroLandwardOffsetMeters,
          targetOffsetMeters:profile.macroTargetOffsetMeters,waterTime:macroWaterTime}):null;
        const target=macroAnchor
          ?{x:macroAnchor.camera.targetX,y:macroAnchor.camera.targetY+Number(profile.macroLookTargetHeightOffsetMeters||0),z:macroAnchor.camera.targetZ}
          :{x:island.x+radialX*targetRadialDistance,y:profile.targetHeight,z:island.z+radialZ*targetRadialDistance};
        const camera=macroAnchor?{...macroAnchor.camera,targetX:target.x,targetY:target.y,targetZ:target.z}:{x:island.x+radialX*cameraRadialDistance,
          y:closeupMode?profile.closeupCameraHeight:profile.cameraHeight,z:island.z+radialZ*cameraRadialDistance,
          targetX:target.x,targetY:target.y,targetZ:target.z};
        const measuredCameraHeight=macroAnchor?Number(macroAnchor.cameraSurfaceClearanceMeters):Number(camera.y);
        const cameraGroundY=macroAnchor?Number(macroAnchor.cameraGroundY):null;
        const shorelineRadiusMeters=macroAnchor?Number(macroAnchor.shorelineRadiusMeters):Number(shoreRadius.toFixed(3));
        const actualCameraRadial=macroAnchor?Number(macroAnchor.cameraRadialDistanceMeters):Number(cameraRadialDistance.toFixed(3));
        const actualTargetRadial=macroAnchor?Number(macroAnchor.targetRadialDistanceMeters):Number(targetRadialDistance.toFixed(3));
        const cameraGeometry=closeupMode?{
          direction:'land-to-sea',shoreRadiusMeters:shorelineRadiusMeters,
          cameraRadialDistanceMeters:actualCameraRadial,targetRadialDistanceMeters:actualTargetRadial,
          cameraDistanceMeters:Number(Math.hypot(target.x-camera.x,target.y-camera.y,target.z-camera.z).toFixed(3)),
          ...(macroAnchor?{cameraGroundY:macroAnchor.cameraGroundY,targetGroundY:macroAnchor.targetGroundY,
            targetWaterY:macroAnchor.targetWaterY,shorelineResidualMeters:macroAnchor.shorelineResidualMeters,
            cameraSurfaceClearanceMeters:macroAnchor.cameraSurfaceClearanceMeters}: {})
        }:null;
        const zoneRecord={id:zoneId,label:zoneLabel,islandIndex,capturePurpose:profile.id,camera:{...camera},
          cameraHeightMeters:measuredCameraHeight,cameraGroundY,cameraSurfaceClearanceMeters:macroAnchor?Number(macroAnchor.cameraSurfaceClearanceMeters):null,
          shorelineRadiusMeters,cameraFingerprint:cameraFingerprint(camera),cameraAngleDegrees:Number(angleDegrees.toFixed(3)),
          cameraGeometry,phases:[]};
        for(const phase of phases){
          const id=zoneId+'-'+phase.id;
          shots.push({
            id,camera:{...camera},cameraFingerprint:cameraFingerprint(camera),time:phase.hour,waterTime:captureScope==='single-surf-macro'?macroWaterTime:phase.hour,tide:'natural',zoneId,zoneLabel,
            islandIndex,phaseId:phase.id,hour:phase.hour,
            inspectionFocus:'coast',
            inspectionPurpose:profile.id,
            worldTarget:{...target},
            cameraAngleDegrees:Number(angleDegrees.toFixed(3)),
            cameraHeightMeters:measuredCameraHeight,cameraGroundY,
            cameraSurfaceClearanceMeters:macroAnchor?Number(macroAnchor.cameraSurfaceClearanceMeters):null,
            shorelineRadiusMeters,cameraGeometry
          });
          zoneRecord.phases.push({id:phase.id,hour:phase.hour,before:null,after:null,comparison:null});
        }
        zones.push(zoneRecord);
      }
    }
  }
  const expectedFramesPerBuild=shots.length;
  if(captureScope==='island-coast-closeup-24'){
    const distinctCameraPresets=new Set(zones.map(zone=>zone.cameraFingerprint));
    const profileCounts=Object.fromEntries(viewProfiles.map(profile=>[profile.id,zones.filter(zone=>zone.capturePurpose===profile.id).length]));
    if(zones.length!==6||shots.length!==24||distinctCameraPresets.size!==6||
       profileCounts['surf-foam']!==3||profileCounts['wet-dry-transition']!==3){
      throw new Error('El plan de 24 parejas debe conservar seis cámaras cercanas independientes: tres ángulos por cada vista costera. '+JSON.stringify({zones:zones.length,shots:shots.length,distinctCameras:distinctCameraPresets.size,profileCounts}));
    }
  }
  if(captureScope==='island-coast-smoke-4'&&shots.length!==4){
    throw new Error('El modo rápido debe generar exactamente cuatro encuadres por versión; se planificaron '+shots.length+'.');
  }
  if(shots.length!==expectedFramesPerBuild)throw new Error('Presupuesto costero inesperado: se esperaban '+expectedFramesPerBuild+' vistas para el alcance '+captureScope+', se generaron '+shots.length+'.');
  if(shots.length>120)throw new Error('El comparador superaría el presupuesto seguro de 120 imágenes por versión: '+shots.length);
  return {shots,zones,islands:runtime.islands,planPath,profileCount:selectedProfiles.length,scope:captureScope,sourceCoverageIslandCount:expectedIndexes.length,selectedIslandNumbers,selectedProfileIds};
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
  phases: phases.map(phase=>({id:phase.id,hour:phase.hour,capturedZones:0})),
  warnings: [
    'Pixel differences identify changes; edge energy is an auxiliary sharpness indicator, not a subjective quality verdict.',
    'Performance values use S26 Ultra capability emulation on SwiftShader; they are not physical Adreno measurements.',
    'Both versions use the same deterministic random seed, menu flow, scene-readiness gate and frozen clock.'
  ]
};

function saveManifest() {
  fs.mkdirSync(output, { recursive: true });
  const expected=Number(manifest.capturePlan?.framesPerBuild)||0;
  const before=manifest.builds?.before?.captures||[];
  const after=manifest.builds?.after?.captures||[];
  const beforeVerified=before.filter(item=>item.cameraVerified===true).length;
  const afterVerified=after.filter(item=>item.cameraVerified===true).length;
  const verifiedPairs=(manifest.zones||[]).reduce((sum,zone)=>sum+(zone.phases||[]).filter(row=>row.before?.cameraVerified===true&&row.after?.cameraVerified===true).length,0);
  const missingPairs=(manifest.zones||[]).flatMap(zone=>(zone.phases||[]).filter(row=>row.before?.cameraVerified!==true||row.after?.cameraVerified!==true).map(row=>zone.id+'/'+row.id));
  const allCaptures=[...before.map(item=>({...item,build:'before'})),...after.map(item=>({...item,build:'after'}))];
  const captureDurations=allCaptures.map(item=>Number(item.captureMs)).filter(value=>Number.isFinite(value)&&value>0);
  const averageCaptureMs=captureDurations.length?Math.round(captureDurations.reduce((sum,value)=>sum+value,0)/captureDurations.length):null;
  const remainingFrames=Math.max(0,expected*2-beforeVerified-afterVerified);
  const elapsedMs=Math.max(0,Date.now()-Date.parse(manifest.createdAt));
  const lastBefore=before[before.length-1]||null,lastAfter=after[after.length-1]||null;
  const lastCapture=lastAfter?{build:'after',zoneId:lastAfter.zoneId,phase:lastAfter.phase,file:lastAfter.file,captureMs:lastAfter.captureMs}
    :lastBefore?{build:'before',zoneId:lastBefore.zoneId,phase:lastBefore.phase,file:lastBefore.file,captureMs:lastBefore.captureMs}:null;
  const focusReviewCaptures=allCaptures.filter(item=>['review','soft'].includes(item.visualAudit?.focusStatus));
  const stage=beforeVerified<expected?'before':afterVerified<expected?'after':'validation';
  manifest.progress={updatedAt:new Date().toISOString(),stage,beforeVerified,afterVerified,expected,verifiedPairs,missingPairs,
    percent:expected?Number(((beforeVerified+afterVerified)/(expected*2)*100).toFixed(1)):0,
    elapsedMs,averageCaptureMs,remainingFrames,
    estimatedRemainingMs:averageCaptureMs===null?null:averageCaptureMs*remainingFrames,
    lastCapture,focusReviewCount:focusReviewCaptures.length};
  const temporary = path.join(output, 'manifest.json.tmp');
  fs.writeFileSync(temporary, JSON.stringify(manifest, null, 2) + '\n');
  fs.renameSync(temporary, path.join(output, 'manifest.json'));
  console.log('[HRAFN_CAPTURE_PROGRESS] '+JSON.stringify({stage:manifest.progress.stage,percent:manifest.progress.percent,
    before:beforeVerified,after:afterVerified,expected,verifiedPairs,missing:missingPairs.length,
    etaMs:manifest.progress.estimatedRemainingMs,lastCapture:manifest.progress.lastCapture,
    focusReview:manifest.progress.focusReviewCount}));
}

 
async function publishLiveCaptureAsset(relativePath,bytes){
  const token=process.env.HRAFN_PROGRESS_GITHUB_TOKEN||'';
  const repository=process.env.GITHUB_REPOSITORY||'';
  const branch=process.env.INSPECTOR_STATUS_BRANCH||'inspector-status';
  if(!token||!repository)throw new Error('Falta el token o repositorio para publicar vistas en directo.');
  const endpoint='https://api.github.com/repos/'+repository+'/contents/'+relativePath;
  const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token,
    'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
  const content=Buffer.from(bytes).toString('base64');
  for(let attempt=1;attempt<=5;attempt++){
    try{
      const existing=await fetch(endpoint+'?ref='+encodeURIComponent(branch),{headers,cache:'no-store',signal:AbortSignal.timeout(10000)});
      const body={message:'Publish verified live capture preview for run '+process.env.GITHUB_RUN_ID,content,branch};
      if(existing.ok){const previous=await existing.json();if(previous.sha)body.sha=previous.sha;}
      else if(existing.status!==404)throw new Error('No se pudo consultar la vista previa anterior: HTTP '+existing.status);
      const response=await fetch(endpoint,{method:'PUT',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      if(response.ok){
        const saved=await response.json();
        if(!saved.content?.sha&&!saved.commit?.sha)throw new Error('GitHub no confirmó la vista previa.');
        return 'https://raw.githubusercontent.com/'+repository+'/'+branch+'/'+relativePath;
      }
      const detail=(await response.text()).slice(0,400);
      if([409,422,502,503,504].includes(response.status)&&attempt<5){
        await new Promise(resolve=>setTimeout(resolve,300*attempt*attempt));continue;
      }
      throw new Error('No se pudo publicar la vista previa: HTTP '+response.status+' '+detail);
    }catch(error){
      if(attempt===5)throw error;
      await new Promise(resolve=>setTimeout(resolve,300*attempt*attempt));
    }
  }
  throw new Error('Se agotaron los reintentos de publicación de la vista previa.');
}

async function publishLiveComparisonPair(before,after,zoneId,phaseId){
  if(before?.cameraVerified!==true||after?.cameraVerified!==true){
    throw new Error('No se publican vistas en directo sin dos cámaras verificadas.');
  }
  const runId=String(process.env.GITHUB_RUN_ID||'');
  if(!/^[0-9]+$/.test(runId))throw new Error('El identificador de ejecución no es válido.');
  if(!before.previewFile||!after.previewFile)throw new Error('Falta la vista previa ANTES o DESPUÉS.');
  const safe=value=>String(value||'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,64);
  const base='live/runs/'+runId+'/'+safe(zoneId)+'/'+safe(phaseId);
  const beforeBytes=fs.readFileSync(path.resolve(output,before.previewFile));
  const afterBytes=fs.readFileSync(path.resolve(output,after.previewFile));
  const beforeUrl=await publishLiveCaptureAsset(base+'-before.jpg',beforeBytes);
  const afterUrl=await publishLiveCaptureAsset(base+'-after.jpg',afterBytes);
  const pair={zoneId,phaseId,islandIndex:before.islandIndex,zoneLabel:before.zoneLabel||zoneId,
    hour:before.hour,cameraVerified:true,camera:before.camera,cameraFingerprint:before.cameraFingerprint,plannedCameraFingerprint:before.plannedCameraFingerprint,cameraReadback:before.cameraReadback,
    beforeUrl,afterUrl,updatedAt:new Date().toISOString()};
  const previous=Array.isArray(manifest.livePairs)?manifest.livePairs:[];
  manifest.livePairs=[...previous.filter(item=>!(item.zoneId===zoneId&&item.phaseId===phaseId)),pair].slice(-24);
  return pair;
}

async function publishLiveProgress(){
  const token=process.env.HRAFN_PROGRESS_GITHUB_TOKEN||'';
  const repository=process.env.GITHUB_REPOSITORY||'';
  const runId=String(process.env.GITHUB_RUN_ID||'');
  if(!token||!repository||!runId)return false;
  const branch=process.env.INSPECTOR_STATUS_BRANCH||'inspector-status';
  const relative='active-capture-progress.json';
  const endpoint='https://api.github.com/repos/'+repository+'/contents/'+relative;
  const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token,
    'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
  const snapshot={
    schema:1,runId,status:manifest.failure?'failed':manifest.finishedAt?'completed':'running',
    startedAt:manifest.createdAt,updatedAt:new Date().toISOString(),
    capturePlan:manifest.capturePlan?{
      scope:manifest.capturePlan.scope,framesPerBuild:manifest.capturePlan.framesPerBuild,
      selectedIslands:manifest.capturePlan.selectedIslands,selectedProfiles:manifest.capturePlan.selectedProfiles
    }:null,
    progress:manifest.progress||null,
    livePairs:(manifest.livePairs||[]).slice(-24),
    builds:{
      before:{build:manifest.builds?.before?.build||null,verified:(manifest.builds?.before?.captures||[]).filter(item=>item.cameraVerified===true).length},
      after:{build:manifest.builds?.after?.build||null,verified:(manifest.builds?.after?.captures||[]).filter(item=>item.cameraVerified===true).length}
    },
    failure:manifest.failure?String(manifest.failure).slice(0,1200):null
  };
  const payloadContent=Buffer.from(JSON.stringify(snapshot,null,2)+'\n').toString('base64');
  for(let attempt=1;attempt<=4;attempt++){
    try{
      const existing=await fetch(endpoint+'?ref='+encodeURIComponent(branch),{headers,cache:'no-store',signal:AbortSignal.timeout(10000)});
      let sha=null;
      if(existing.ok){
        const previous=await existing.json();sha=previous.sha||null;
        let previousSnapshot=null;
        try{previousSnapshot=JSON.parse(Buffer.from(previous.content||'','base64').toString('utf8'));}catch(_){}
        const previousRunId=Number(previousSnapshot?.runId);
        if(Number.isFinite(previousRunId)&&previousRunId>Number(runId)){
          console.log('[HRAFN_LIVE_PROGRESS_STALE_RUN] '+JSON.stringify({runId,latestRunId:String(previousSnapshot.runId)}));
          return false;
        }
      }
      else if(existing.status!==404){
        if([409,502,503,504].includes(existing.status)&&attempt<4){await new Promise(resolve=>setTimeout(resolve,attempt*500));continue;}
        throw new Error('No se pudo leer el progreso anterior: HTTP '+existing.status);
      }
      const body={message:'Update live Inspector capture progress for run '+runId,content:payloadContent,branch};
      if(sha)body.sha=sha;
      const response=await fetch(endpoint,{method:'PUT',headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
      if(response.ok){
        const saved=await response.json();
        if(!saved.content?.sha&&!saved.commit?.sha)throw new Error('GitHub no confirmó el progreso.');
        console.log('[HRAFN_LIVE_PROGRESS_PUBLISHED] '+JSON.stringify({runId,status:snapshot.status,
          percent:snapshot.progress?.percent??0,before:snapshot.progress?.beforeVerified??0,
          after:snapshot.progress?.afterVerified??0}));
        return true;
      }
      if([409,422,502,503,504].includes(response.status)&&attempt<4){
        await new Promise(resolve=>setTimeout(resolve,attempt*500));continue;
      }
      throw new Error('No se pudo publicar el progreso: HTTP '+response.status+' '+(await response.text()).slice(0,300));
    }catch(error){
      if(attempt===4)console.warn('[HRAFN_LIVE_PROGRESS_UNAVAILABLE] '+String(error?.message||error));
      else await new Promise(resolve=>setTimeout(resolve,attempt*500));
    }
  }
  return false;
}


async function sampleGraphicsPerformance(page, label, startupHeapTrace = []) {
  const samples = (startupHeapTrace || []).map(sample => ({...sample, sampleLabel:'Carga / entrada'}));
  const sampleStartedAt = Date.now();
  const collect = async () => withTimeout(page.evaluate(() => {
    if (typeof window.getGameHealthDebug !== 'function') throw new Error('getGameHealthDebug() is unavailable.');
    const health = window.getGameHealthDebug(), runtime = health.runtime || {}, fsr = window.__ELSN_FSR1 || null, renderResolution = runtime.renderResolution || window.__ELSN_RENDER_RESOLUTION?.() || null;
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
      waterUpdateMs: runtime.waterUpdateMs ?? null,
      waterNormalMs: runtime.waterNormalMs ?? null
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
  target.searchParams.set('captureBackend',['single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?'canvas':'render-target');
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
        typeof window.__ELSN_TEST__.captureCanvasBlob === 'function',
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

  const readiness = await page.evaluate(async (captureOnlyMode) => {
    const api = window.__ELSN_TEST__;
    if (!api || typeof api.prepareCaptureFrame !== 'function') {
      throw new Error('The game test API does not expose prepareCaptureFrame().');
    }
    const prepared = captureOnlyMode
      ? {ready:true,verdict:'capture-only',method:'selected-camera-frame-barrier'}
      : await api.prepareCaptureFrame({ timeoutMs: 120000 });
    const clock = window.__ELSN_ATMOSPHERE_CONTROLS;
    if (!clock || typeof clock.pause !== 'function' || typeof clock.setTime !== 'function') {
      throw new Error('The atmosphere clock does not expose pause() and setTime().');
    }
    if (typeof api.captureCanvasBlob !== 'function') {
      throw new Error('The game test API does not expose asynchronous captureCanvasBlob().');
    }
    return {
      build: api.build || null,
      gameRunning: document.body.classList.contains('game-running'),
      worldReady: window.__elSinNombreStartupSmoke?.worldReady === true,
      readiness: prepared,
      clock: clock.getState?.() || null
    };
  }, ['single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope));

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
  const performance = ['single-coast-zone','single-view','single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)
    ? {label,sampleCount:0,skipped:true,skipReason:'La captura puntual guarda evidencia visual; no ejecuta mediciones FPS ni diagnósticos de rendimiento.'}
    : await sampleGraphicsPerformance(page, label, startupHeapTrace);
  // A product VERSION can stay unchanged across two different commits. Keep that
  // display label, but identify each built game by the exact Git revision used.
  const sourceRevision=String((label==='before'?process.env.HRAFN_BEFORE_REVISION:process.env.HRAFN_AFTER_REVISION)||'').trim().toLowerCase();
  if(!/^[a-f0-9]{40}$/.test(sourceRevision)){
    throw new Error(label+': falta el SHA completo del commit usado para construir esta versión; no se aceptará una comparación ambigua.');
  }
  const buildIdentity=String(readiness.build||'unknown')+'@'+sourceRevision.slice(0,12);
  manifest.builds[label] = {
    url,
    build: readiness.build,
    revision: sourceRevision,
    buildIdentity,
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

  // Resolve the ground-relative camera on the candidate build, which exposes the
  // measured shoreline helper. Then close it and replay those exact poses on the
  // immutable 0.6.404 baseline; verify the baseline terrain supports the same 55 cm clearance.
  after = await bootGame('after', afterUrl);
  const comparisonPlan = await buildComparisonShots(after.page);
  await safeClosePage(after.page);
  after = null;
  before = await bootGame('before', beforeUrl);
  if(captureScope==='island-coast-closeup-24'||captureScope==='single-surf-macro'){
    const baselineSurfaceChecks=await before.page.evaluate(zones=>{
      const api=window.__ELSN_TEST__;
      if(typeof api?.measureRenderedFootprint!=='function'){
        throw new Error('La versión ANTES no expone la medición del terreno renderizado para validar los 55 cm.');
      }
      return zones.map(zone=>{
        const measurement=api.measureRenderedFootprint({
          islandIndex:zone.islandIndex,x:zone.camera.x,z:zone.camera.z,baseY:zone.camera.y
        });
        return {zoneId:zone.id,renderedGroundY:Number(measurement?.renderedTerrainY),
          candidateCameraY:Number(zone.camera.y),candidateGroundY:Number(zone.cameraGroundY)};
      });
    },comparisonPlan.zones);
    for(const measurement of baselineSurfaceChecks){
      const zone=comparisonPlan.zones.find(item=>item.id===measurement.zoneId);
      const verticalOffset=measurement.renderedGroundY-measurement.candidateGroundY;
      const candidateClearance=measurement.candidateCameraY-measurement.candidateGroundY;
      if(!zone||![measurement.renderedGroundY,measurement.candidateCameraY,measurement.candidateGroundY,
        verticalOffset,candidateClearance].every(Number.isFinite)||Math.abs(candidateClearance-.55)>.01){
        throw new Error('No se pudo medir una pareja de superficies válida para la cámara relativa: '+JSON.stringify({...measurement,verticalOffset,candidateClearance}));
      }
      // The old release has a different shoreline elevation. Translate its camera and
      // look target together by that measured ground delta: both builds remain 55 cm
      // above their own rendered sand while preserving the exact same view direction.
      const baselineCamera={...zone.camera,y:Number((zone.camera.y+verticalOffset).toFixed(5)),
        targetY:Number((zone.camera.targetY+verticalOffset).toFixed(5))};
      const baselineClearance=baselineCamera.y-measurement.renderedGroundY;
      if(Math.abs(baselineClearance-.55)>.01){
        throw new Error('La cámara ANTES no conserva los 55 cm sobre su propio terreno: '+JSON.stringify({zoneId:zone.id,baselineClearance,verticalOffset}));
      }
      zone.baselineCamera={...baselineCamera};
      zone.baselineCameraFingerprint=cameraFingerprint(baselineCamera);
      zone.baselineCameraGroundY=Number(measurement.renderedGroundY.toFixed(4));
      zone.baselineCameraSurfaceClearanceMeters=Number(baselineClearance.toFixed(4));
      zone.baselineCameraVerticalOffsetMeters=Number(verticalOffset.toFixed(4));
      zone.baselineCameraSurfaceVerified=true;
      zone.cameraMatching='ground-relative-translation-preserving-view-direction';
      for(const shot of comparisonPlan.shots.filter(item=>item.zoneId===zone.id)){
        shot.beforeCamera={...baselineCamera};
        shot.beforeCameraFingerprint=zone.baselineCameraFingerprint;
        shot.beforeCameraGroundY=zone.baselineCameraGroundY;
        shot.beforeCameraSurfaceClearanceMeters=zone.baselineCameraSurfaceClearanceMeters;
        shot.cameraMatching=zone.cameraMatching;
      }
    }
  }
  manifest.islands = comparisonPlan.islands;
  manifest.zones = comparisonPlan.zones;
  manifest.capturePlan = {
    source: comparisonPlan.planPath || 'scripts/scene-capture-plan.json',
    sourceRole: '13-island-canonical-world-index',
    purpose: 'coastal-texture-ab',
    scope: comparisonPlan.scope,
    sourceCoverageIslandCount: comparisonPlan.sourceCoverageIslandCount,
    sourceOriginalRunId:comparisonPlan.sourceOriginalRunId||null,
    cameraMatching:comparisonPlan.sourceOriginalRunId?'exact-original-camera-readback':(['island-coast-closeup-24','single-surf-macro'].includes(captureScope)?'ground-relative-translation-preserving-view-direction':'same-runtime-camera-replay'),
    cameraReplayContract:['island-coast-closeup-24','single-surf-macro'].includes(captureScope)?'ground-relative-camera-frame-v2':'sha256-live-camera-readback-v1',cameraPositionToleranceMeters:0.01,
    cameraHeightReference:['island-coast-closeup-24','single-surf-macro'].includes(captureScope)?'rendered-ground-mesh-both-builds':'world-y',
    cameraHeightMeters:['island-coast-closeup-24','single-surf-macro'].includes(captureScope)?0.55:null,
    cameraTargetReference:['island-coast-closeup-24','single-surf-macro'].includes(captureScope)?'vertical-ground-relative-translation-preserving-view-direction':null,
    baselineCameraSurfaceToleranceMeters:['island-coast-closeup-24','single-surf-macro'].includes(captureScope)?0.01:null,
    waterTime:captureScope==='single-surf-macro'?macroWaterTime:null,
    distinctCameraPresets:new Set(comparisonPlan.zones.map(zone=>zone.cameraFingerprint).filter(Boolean)).size,
    zones: comparisonPlan.zones.length,
    islandCount: comparisonPlan.islands.length,
    profilesPerIsland: comparisonPlan.profileCount,
    phasesPerZone: phases.length,
    viewsPerZoneAndPhase: 1,
    framesPerBuild: comparisonPlan.shots.length,
    expectedFramesPerBuild: comparisonPlan.shots.length,
    selectedIslandIndex: ['single-view','single-surf-macro','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope) ? comparisonPlan.shots[0]?.islandIndex ?? null : null,
    selectedProfile: ['single-view','single-surf-macro'].includes(captureScope) ? comparisonPlan.shots[0]?.inspectionPurpose ?? null : null,
    selectedIslands: ['single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope) ? comparisonPlan.selectedIslandNumbers : null,
    selectedProfiles: ['single-surf-macro','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope) ? comparisonPlan.selectedProfileIds : null,
    selectedPhase: captureScope==='island-coast-smoke-4'?'dawn,noon':(['matched-original-16','island-coast-40','island-coast-closeup-24'].includes(captureScope)?'all':(['single-view','single-surf-macro','capture-batch'].includes(captureScope) ? requestedPhase : 'all'))
  };
  manifest.builds.before.captures = [];
  saveManifest();
  await publishLiveProgress();

  for (const shot of comparisonPlan.shots) {
    const phase=phases.find(item=>item.id===shot.phaseId);
    const activeShot=shot.beforeCamera?{...shot,camera:shot.beforeCamera,cameraFingerprint:shot.beforeCameraFingerprint,
      cameraGroundY:shot.beforeCameraGroundY,cameraSurfaceClearanceMeters:shot.beforeCameraSurfaceClearanceMeters,
      cameraMatching:shot.cameraMatching}:shot;
    const result=await captureZoneFrameWithRetry(before.page,activeShot,phase,'before');
    const referenceCameraVerified=shot.referenceCamera?cameraReadbackMatchesReference(result.cameraReadback,shot.referenceCamera):null;
    if(shot.referenceCamera&&!referenceCameraVerified)throw new Error(shot.zoneId+'/'+shot.phaseId+': la cámara ANTES no coincide con la posición guardada en la captura original.');
    const relative=path.join('before',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.buffer);
    verifyPersistedCapture(target,result,'before '+shot.zoneId+'/'+phase.id);
    const previewRelative=path.join('live-previews','before',shot.zoneId,shot.phaseId+'.jpg');
    const previewTarget=path.join(output,previewRelative);
    fs.mkdirSync(path.dirname(previewTarget),{recursive:true});
    fs.writeFileSync(previewTarget,result.previewBytes);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),previewFile:previewRelative.replaceAll(path.sep,'/'),bytes:result.byteLength,width:result.width,height:result.height,sha256:result.sha256,
      method:result.method,cameraProfile:shot.inspectionPurpose,cameraAngleDegrees:shot.cameraAngleDegrees,
       cameraHeightMeters:activeShot.cameraHeightMeters,cameraGroundY:activeShot.cameraGroundY,
       baselineCameraGroundY:comparisonPlan.zones.find(zone=>zone.id===shot.zoneId)?.baselineCameraGroundY??null,
       baselineCameraSurfaceClearanceMeters:comparisonPlan.zones.find(zone=>zone.id===shot.zoneId)?.baselineCameraSurfaceClearanceMeters??null,
       cameraSurfaceClearanceMeters:activeShot.cameraSurfaceClearanceMeters,shorelineRadiusMeters:activeShot.shorelineRadiusMeters,cameraGeometry:activeShot.cameraGeometry,
       cameraMatching:activeShot.cameraMatching||null,
      camera:activeShot.camera,cameraFingerprint:cameraFingerprint(result.cameraReadback),plannedCameraFingerprint:activeShot.cameraFingerprint||cameraFingerprint(activeShot.camera),cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,cameraControlMode:result.cameraControlMode,
      coastalIntegration:result.coastalIntegration||null,coastalPbrTextures:result.coastalPbrTextures||null,coastalStatePrepared:result.coastalStatePrepared||null,
      referenceRunId:shot.sourceOriginalRunId||null,referenceZoneId:shot.sourceOriginalZoneId||null,
      referenceCamera:shot.referenceCamera||null,referenceCameraVerified,
      visualAudit:result.visualAudit,waterReadback:result.waterReadback,captureMs:result.captureMs,captureErrors:result.captureErrors,frameBarrier:result.frameBarrier,clock:result.clockState,tide:shot.tide||'natural',waterTime:result.waterReadback?.oceanTime??shot.waterTime??phase.hour};
    manifest.builds.before.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.before=capture;
    saveManifest();
    await publishLiveProgress();
    console.log('[HRAFN_ZONE_CAPTURE] before '+shot.zoneId+'/'+shot.phaseId+' '+result.byteLength+' bytes');
  }
  await safeClosePage(before.page);
  before=null;

  after = await bootGame('after', afterUrl);
  if(!manifest.builds.before.build||!manifest.builds.after.build){
    throw new Error('Comparación rechazada: ambos builds deben publicar un identificador de versión verificable.');
  }
  if(['island-coast-closeup-24','single-surf-macro'].includes(manifest.capturePlan?.scope)){
    const parseGameVersion=value=>{
      const match=/^(\d+)\.(\d+)\.(\d+)$/.exec(String(value||'').trim());
      return match?match.slice(1).map(Number):null;
    };
    // Distinct commits are not enough: this Island 1 comparison must show a real release-to-release upgrade.
    const beforeVersion=parseGameVersion(manifest.builds.before.build);
    const afterVersion=parseGameVersion(manifest.builds.after.build);
    const versionOrder=beforeVersion&&afterVersion
      ?beforeVersion.reduce((order,part,index)=>order||part-afterVersion[index],0)
      :null;
    if(versionOrder===null||versionOrder>=0){
      throw new Error('Comparación rechazada: ANTES debe ser una versión anterior a DESPUÉS (por ejemplo, 0.6.404 → 0.6.409).');
    }
  }
  const beforeRevision=manifest.builds.before.revision;
  const afterRevision=manifest.builds.after.revision;
  if(!/^[a-f0-9]{40}$/.test(beforeRevision||'')||!/^[a-f0-9]{40}$/.test(afterRevision||'')){
    throw new Error('Comparación rechazada: falta el commit exacto de una de las dos compilaciones.');
  }
  if(beforeRevision===afterRevision){
    throw new Error('Comparación rechazada: ANTES y DESPUÉS proceden del mismo commit '+afterRevision+'.');
  }
  manifest.buildIdentityCheck={
    method:'exact-git-commit',
    sameDisplayVersion:manifest.builds.before.build===manifest.builds.after.build,
    sameSourceRevision:false,
    before:{version:manifest.builds.before.build,revision:beforeRevision,identity:manifest.builds.before.buildIdentity},
    after:{version:manifest.builds.after.build,revision:afterRevision,identity:manifest.builds.after.buildIdentity}
  };
  manifest.builds.after.captures=[];
  for(const shot of comparisonPlan.shots){
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrameWithRetry(after.page,shot,phase,'after');
    const referenceCameraVerified=shot.referenceCamera?cameraReadbackMatchesReference(result.cameraReadback,shot.referenceCamera):null;
    if(shot.referenceCamera&&!referenceCameraVerified)throw new Error(shot.zoneId+'/'+shot.phaseId+': la cámara DESPUÉS no coincide con la posición guardada en la captura original.');
    const relative=path.join('after',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.buffer);
    verifyPersistedCapture(target,result,'after '+shot.zoneId+'/'+phase.id);
    const previewRelative=path.join('live-previews','after',shot.zoneId,shot.phaseId+'.jpg');
    const previewTarget=path.join(output,previewRelative);
    fs.mkdirSync(path.dirname(previewTarget),{recursive:true});
    fs.writeFileSync(previewTarget,result.previewBytes);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),previewFile:previewRelative.replaceAll(path.sep,'/'),bytes:result.byteLength,width:result.width,height:result.height,sha256:result.sha256,
      method:result.method,cameraProfile:shot.inspectionPurpose,cameraAngleDegrees:shot.cameraAngleDegrees,
       cameraHeightMeters:shot.cameraHeightMeters,cameraGroundY:shot.cameraGroundY,
       baselineCameraGroundY:comparisonPlan.zones.find(zone=>zone.id===shot.zoneId)?.baselineCameraGroundY??null,
       baselineCameraSurfaceClearanceMeters:comparisonPlan.zones.find(zone=>zone.id===shot.zoneId)?.baselineCameraSurfaceClearanceMeters??null,
       cameraSurfaceClearanceMeters:shot.cameraSurfaceClearanceMeters,shorelineRadiusMeters:shot.shorelineRadiusMeters,cameraGeometry:shot.cameraGeometry,
       cameraMatching:shot.cameraMatching||null,
      camera:shot.camera,cameraFingerprint:cameraFingerprint(result.cameraReadback),plannedCameraFingerprint:shot.cameraFingerprint||cameraFingerprint(shot.camera),cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,cameraControlMode:result.cameraControlMode,
      coastalIntegration:result.coastalIntegration||null,coastalPbrTextures:result.coastalPbrTextures||null,coastalStatePrepared:result.coastalStatePrepared||null,
      referenceRunId:shot.sourceOriginalRunId||null,referenceZoneId:shot.sourceOriginalZoneId||null,
      referenceCamera:shot.referenceCamera||null,referenceCameraVerified,
      visualAudit:result.visualAudit,waterReadback:result.waterReadback,captureMs:result.captureMs,captureErrors:result.captureErrors,frameBarrier:result.frameBarrier,clock:result.clockState,tide:shot.tide||'natural',waterTime:result.waterReadback?.oceanTime??shot.waterTime??phase.hour};
    manifest.builds.after.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.after=capture;
    if(row?.before){
      inspectCameraPair(row.before,row.after,shot.zoneId+'/'+shot.phaseId);
      saveManifest();
      // Publish verified image counters first; a slow preview upload must not freeze progress.
      await publishLiveProgress();
      try{await publishLiveComparisonPair(row.before,row.after,shot.zoneId,shot.phaseId);}
      catch(error){
        manifest.warnings.push('Vista en directo no publicada para '+shot.zoneId+'/'+shot.phaseId+': '+String(error?.message||error));
        console.warn('[HRAFN_LIVE_PREVIEW_PUBLISH_FAILED] '+JSON.stringify({zone:shot.zoneId,phase:shot.phaseId,error:String(error?.message||error)}));
      }
    }
    saveManifest();
    await publishLiveProgress();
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
  await publishLiveProgress();
  console.log('[HRAFN_AB_RESULT] '+JSON.stringify({
    zones:manifest.zones.length,phases:manifest.phases.length,
    framesPerBuild:expected,before:beforeCount,after:afterCount,
    seed:captureSeed,viewport,renderer:manifest.renderer
  }));
}catch(error){
  manifest.failure=String(error&&error.stack||error);
  manifest.finishedAt=new Date().toISOString();
  saveManifest();
  await publishLiveProgress();
  console.error('[HRAFN_AB_FATAL]',manifest.failure);
  process.exitCode=1;
}finally{
  if(before?.page)await safeClosePage(before.page);
  if(after?.page)await safeClosePage(after.page);
  await safeCloseBrowser(browser);
}

// [coastal-smoke-4] Re-run the four-pair Island 1 A/B validation after fixing Inspector workflow test syntax.

// [coastal-smoke-4] Exercise both baseline and candidate through the permanent game-owned camera lock, serial screenshot path and live Inspector pair publisher before any full 24-pair batch.
// [coastal-smoke-4] Validate the refreshed live Inspector cache key before the full 24-pair run.
// [coastal-smoke-4] Re-check the V3 workflow's deep baseline routing contract before producing any visual evidence.
// [coastal-smoke-4] Verify the V3 workflow's deep baseline routing contract and live camera-pair publication gate.
// [coastal-smoke-4] Re-test the permanent camera lock with bounded preview publication and capture deadlines.
// [coastal-smoke-4] Run only the bounded four-pair baseline/candidate test with camera recovery and live-preview network deadlines enabled.
// [coastal-smoke-4] Revalidate the paired capture after aligning the resolved capture-scope contract.
// [coastal-smoke-4] Verify the 25-minute smoke, 60-minute close-up and 90-minute full audit deadlines.
// [coastal-smoke-4] Verify the V3 sand detail sampler compiles before any visual comparison is accepted.
// [coastal-smoke-4] Verify the V3 same-version/different-commit comparison and partial phase manifest before the 24-pair batch.
// [coastal-smoke-4] Re-run paired A/B after aligning the close-up camera-fingerprint integrity assertion.
