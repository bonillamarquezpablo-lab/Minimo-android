#!/usr/bin/env node
// [camera-locked-capture] Verify the live Babylon render camera after every manual frame; never accept player-follow framing.
// [camera-stand-off-v2] Keep low ground-relative cameras while widening the inspection frame around the live shoreline.
// [requested-2026-12-22] Regenerate Island 1's 24 BEFORE/AFTER pairs from identical camera poses and publish the verified gallery.
// [island-closeup-24-captures] Repeat all 24 paired Island 1 close-ups after the camera-locked smoke check passed.
// The game-side inspection hold prevents its live simulation from re-queuing beach work during a still capture.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
// [coastal-closeup-24] Camera heights are measured above the live heightfield and replayed identically in BEFORE/AFTER.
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
if(!['full','single-coast-zone','single-view','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)){
  throw new Error('HRAFN_CAPTURE_SCOPE must be full, single-coast-zone, single-view, capture-batch, matched-original-16, island-coast-40, island-coast-closeup-24 or island-coast-smoke-4.');
}
const allPhases = [
  { id: 'dawn', hour: 6 },
  { id: 'noon', hour: 12 },
  { id: 'dusk', hour: 18 },
  { id: 'midnight', hour: 0 }
];
const requestedPhase=process.env.HRAFN_CAPTURE_PHASE||'dawn';
if(['single-view','capture-batch'].includes(captureScope)&&!['all',...allPhases.map(phase=>phase.id)].includes(requestedPhase)){
  throw new Error('HRAFN_CAPTURE_PHASE must be dawn, noon, dusk, midnight or all.');
}
const phases=captureScope==='island-coast-smoke-4'
  ?allPhases.filter(phase=>['dawn','noon'].includes(phase.id))
  :['single-view','capture-batch'].includes(captureScope)&&requestedPhase!=='all'
    ?allPhases.filter(phase=>phase.id===requestedPhase)
    :allPhases;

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
  if(after?.coastalIntegration?.ready!==true||after.coastalIntegration.islandIndex!==after.islandIndex||
     after.coastalIntegration.textureMapsReady!==true){
    throw new Error(label+': la arena V2 no quedó confirmada con sus tres mapas PBR reales en la isla fotografiada.');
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
  for (const field of fields) {
    const a = Number(before.camera?.[field]);
    const b = Number(after.camera?.[field]);
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > 0.001) {
      throw new Error(label + ': cámara distinta entre builds en ' + field + ' (' + a + ' vs ' + b + ').');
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
  const usePresentedCanvas=['single-view','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope);
  const prepared = await withTimeout(page.evaluate(async ({camera, hour, tide, usePresentedCanvas, islandIndex, requireCoastalIntegration, resolveCameraSurface}) => {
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
      coastalIntegration.textureMapsReady!==true)){
      throw new Error('La arena V2 no está integrada con sus tres mapas PBR reales en la isla '+(islandIndex+1)+'.');
    }
    api.setWaterState({time:hour,tide,freeze:true});
    let coastalStatePrepared=null;
    if(requireCoastalIntegration){
      if(typeof api.prepareCoastalBeachState!=='function')throw new Error('El candidato no ofrece preparación completa de humedad y espuma costera.');
      const beachDeadline=Date.now()+180000;
      let beachAttempts=0;
      while(true){
        const island=api.islands?.[islandIndex];
        const cameraBearingRadians=island?Math.atan2(camera.z-Number(island.z),camera.x-Number(island.x)):null;
        coastalStatePrepared=await api.prepareCoastalBeachState({islandIndex,timeoutMs:45000,cameraBearingRadians});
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
    const resolvedCamera={...camera};
    let cameraSurfaceReadback=null;
    if(resolveCameraSurface){
      const BABYLON=window.BABYLON;
      const activeScene=BABYLON?.EngineStore?.LastCreatedScene||
        (BABYLON?.Engine?.Instances||[]).flatMap(engine=>engine.scenes||[])
          .find(candidate=>candidate&&!candidate.isDisposed&&candidate.activeCamera);
      const terrain=activeScene?.getMeshByName?.('IslandHeightfield_'+islandIndex);
      if(!terrain||typeof terrain.getHeightAtCoordinates!=='function'){
        throw new Error('No se pudo leer la altura real del terreno para bajar la cámara hasta la playa.');
      }
      terrain.computeWorldMatrix?.(true);
      const surfaceYAt=(x,z)=>{
        const localOrWorldHeight=Number(terrain.getHeightAtCoordinates(Number(x),Number(z)));
        if(!Number.isFinite(localOrWorldHeight)){
          throw new Error('El terreno no devolvió una altura válida para el punto de cámara: '+JSON.stringify({x,z,mesh:terrain.name}));
        }
        return Number((localOrWorldHeight+Number(terrain.position?.y||0)).toFixed(4));
      };
      const cameraGroundY=surfaceYAt(camera.x,camera.z);
      const targetGroundY=surfaceYAt(camera.targetX,camera.targetZ);
      resolvedCamera.y=Number((cameraGroundY+Number(camera.y)).toFixed(4));
      resolvedCamera.targetY=Number((targetGroundY+Number(camera.targetY)).toFixed(4));
      cameraSurfaceReadback={
        source:'active-babylon-island-heightfield',
        meshName:String(terrain.name||('IslandHeightfield_'+islandIndex)),
        islandIndex,
        cameraGroundY,
        targetGroundY,
        cameraHeightAboveSurface:Number(camera.y),
        targetClearanceAboveSurface:Number(camera.targetY)
      };
    }
    api.setCamera(resolvedCamera);
    const readActiveRenderCamera=()=>{
      const BABYLON=window.BABYLON;
      const activeScene=BABYLON?.EngineStore?.LastCreatedScene||
        (BABYLON?.Engine?.Instances||[]).flatMap(engine=>engine.scenes||[])
          .find(candidate=>candidate&&!candidate.isDisposed&&candidate.activeCamera);
      const activeCamera=activeScene?.activeCamera;
      if(!activeCamera?.position)throw new Error('La escena no expone la cámara Babylon que está renderizando.');
      const position=activeCamera.position;
      let targetVector=null;
      try{targetVector=activeCamera.getTarget?.()||null;}catch(_){}
      if(!targetVector&&typeof activeCamera.getDirection==='function'){
        const direction=activeCamera.getDirection(BABYLON.Axis.Z);
        const lookDistance=Math.hypot(resolvedCamera.targetX-resolvedCamera.x,resolvedCamera.targetY-resolvedCamera.y,resolvedCamera.targetZ-resolvedCamera.z);
        targetVector={x:position.x+direction.x*lookDistance,y:position.y+direction.y*lookDistance,z:position.z+direction.z*lookDistance};
      }
      if(!targetVector)throw new Error('La cámara Babylon activa no permite verificar su punto de mira.');
      return {
        source:'active-babylon-render-camera',
        camera:{x:Number(position.x.toFixed(3)),y:Number(position.y.toFixed(3)),z:Number(position.z.toFixed(3))},
        target:{x:Number(targetVector.x.toFixed(3)),y:Number(targetVector.y.toFixed(3)),z:Number(targetVector.z.toFixed(3))},
        cameraMode:cameraControl.getMode(),
        activeCameraName:String(activeCamera.name||'camera')
      };
    };
    const near=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=.20;
    const initialCameraReadback=readActiveRenderCamera();
    const initialPosition=initialCameraReadback.camera||{};
    const initialTarget=initialCameraReadback.target||{};
    const initialCameraVerified=initialCameraReadback.cameraMode==='free'&&
      near(initialPosition.x,resolvedCamera.x)&&near(initialPosition.y,resolvedCamera.y)&&near(initialPosition.z,resolvedCamera.z)&&
      near(initialTarget.x,resolvedCamera.targetX)&&near(initialTarget.y,resolvedCamera.targetY)&&near(initialTarget.z,resolvedCamera.targetZ);
    if(!initialCameraVerified){
      throw new Error('La cámara activa no alcanzó la posición solicitada: '+JSON.stringify({expected:resolvedCamera,actual:initialCameraReadback,cameraSurfaceReadback}));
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
    const renderedCameraReadback=readActiveRenderCamera();
    const renderedPosition=renderedCameraReadback.camera||{};
    const renderedTarget=renderedCameraReadback.target||{};
    const cameraVerified=renderedCameraReadback.source==='active-babylon-render-camera'&&
      renderedCameraReadback.cameraMode==='free'&&
      near(renderedPosition.x,resolvedCamera.x)&&near(renderedPosition.y,resolvedCamera.y)&&near(renderedPosition.z,resolvedCamera.z)&&
      near(renderedTarget.x,resolvedCamera.targetX)&&near(renderedTarget.y,resolvedCamera.targetY)&&near(renderedTarget.z,resolvedCamera.targetZ);
    if(!cameraVerified){
      throw new Error('La cámara real de renderizado cambió antes de guardar la imagen: '+JSON.stringify({expected:resolvedCamera,actual:renderedCameraReadback,cameraSurfaceReadback}));
    }
    return {clockState:clockReadback||clockState,camera:resolvedCamera,cameraReadback:renderedCameraReadback,cameraVerified,cameraSurfaceReadback,
      cameraControlMode:cameraControl.getMode(),waterReadback,frameBarrier,coastalIntegration,coastalPbrTextures,coastalStatePrepared,
      preparationMs:Number((performance.now()-renderStarted).toFixed(1))};
  }, {camera:shot.camera,hour:phase.hour,tide:shot.tide||'natural',usePresentedCanvas,islandIndex:shot.islandIndex,requireCoastalIntegration:label==='after',resolveCameraSurface:!shot.cameraSurfaceResolved&&['surf-foam','wet-dry-transition'].includes(shot.inspectionPurpose)}), 240000, label+' '+shot.zoneId+' '+phase.id+' preparación de cámara y fotograma');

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
  let captureResult=null,bytes=null,pngAudit=null;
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
        const qualityFailure=maxLuma-minLuma<12||buckets.size<8||imageAudit.nonFlatRatio<.05
          ?'La imagen PNG se puede decodificar, pero parece vacía, plana o casi negra: '+JSON.stringify(imageAudit)
          :null;
        const dataUrl=await new Promise((resolve,reject)=>{
          const reader=new FileReader();
          reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>reject(reader.error||new Error('Could not read the WebGL canvas PNG Blob.'));
          reader.readAsDataURL(blob);
        });
        return {dataUrl,blobBytes:blob.size,imageAudit,qualityFailure};
      }),60000,label+' '+shot.zoneId+' '+phase.id+' async WebGL canvas Blob PNG');
      const dataUrl=blobPayload?.dataUrl||'';
      const prefix='data:image/png;base64,';
      if(!dataUrl.startsWith(prefix))throw new Error('The asynchronous WebGL canvas capture did not return a PNG data URL.');
      bytes=Buffer.from(dataUrl.slice(prefix.length),'base64');
      if(bytes.length!==blobPayload.blobBytes)throw new Error('The WebGL canvas PNG Blob changed size during transfer.');
      const elapsedMs=Date.now()-blobCaptureStartedAt;
      pngAudit=inspectPng(bytes,label+' '+shot.zoneId+' '+phase.id+' webgl-canvas-toBlob-png');
      if(blobPayload.qualityFailure){
        const rejectedDirectory=path.join(output,'rejected-captures');
        fs.mkdirSync(rejectedDirectory,{recursive:true});
        const safeName=[label,shot.zoneId,phase.id].join('-').replace(/[^a-zA-Z0-9._-]+/g,'-');
        const rejectedPngPath=path.join(rejectedDirectory,safeName+'.png');
        const rejectedJsonPath=path.join(rejectedDirectory,safeName+'.json');
        fs.writeFileSync(rejectedPngPath,bytes);
        const diagnostic={
          schema:1,accepted:false,reason:blobPayload.qualityFailure,
          buildLabel:label,zoneId:shot.zoneId,phase:phase.id,hour:phase.hour,
          requestedCamera:shot.camera,actualCamera:prepared.cameraReadback,
          cameraVerified:prepared.cameraVerified,cameraControlMode:prepared.cameraControlMode,
          frameBarrier:prepared.frameBarrier,canvas:canvasInfo,
          png:{width:pngAudit.width,height:pngAudit.height,bytes:pngAudit.byteLength,sha256:pngAudit.sha256},
          visualAudit:blobPayload.imageAudit,
          resolvedCamera:prepared.camera,cameraSurfaceReadback:prepared.cameraSurfaceReadback,
          coastalIntegration:prepared.coastalIntegration,
          coastalPbrTextures:prepared.coastalPbrTextures,
          coastalStatePrepared:prepared.coastalStatePrepared,
          captureMs:Date.now()-captureStartedAt
        };
        fs.writeFileSync(rejectedJsonPath,JSON.stringify(diagnostic,null,2)+'\\n');
        console.error('[HRAFN_REJECTED_CAPTURE_DIAGNOSTIC] '+JSON.stringify({
          png:path.relative(process.cwd(),rejectedPngPath),
          metadata:path.relative(process.cwd(),rejectedJsonPath),
          visualAudit:blobPayload.imageAudit,
          cameraVerified:prepared.cameraVerified
        }));
        throw new Error(blobPayload.qualityFailure+'; PNG diagnóstico conservado sin aceptarlo como evidencia: '+path.relative(process.cwd(),rejectedPngPath));
      }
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
  const method=captureResult.method||(usePresentedCanvas?'webgl-canvas-toBlob-png':'babylon-render-target-msaa');
  return {
    buffer:bytes,method,...pngAudit,
    visualAudit:captureResult.imageAudit||{method:'Pillow report audit',pending:true},
    camera:prepared.camera,cameraSurfaceReadback:prepared.cameraSurfaceReadback,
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
      const retryable=/workPending|trabajo pendiente|timed? out|timeout|exceeded|canvas|Blob|render.*frame|frame.*render/i.test(message);
      if(!retryable||attempt===maxAttempts)throw error;
      console.warn('[HRAFN_CAPTURE_RETRY] '+JSON.stringify({build:label,zone:shot.zoneId,phase:phase.id,attempt,nextAttempt:attempt+1,reason:message.slice(0,500)}));
      await new Promise(resolve=>setTimeout(resolve,2000*attempt));
    }
  }
  throw new Error('Unreachable capture retry state.');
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
  const closeupMode=captureScope==='full'||captureScope==='island-coast-closeup-24'||captureScope==='island-coast-smoke-4';
  const viewProfiles=[
    // Preserve the proven horizontal shoreline framing; lower only the camera to reveal the sand and foam detail.
    {id:'surf-foam',label:'Espuma y rompiente',cameraHeight:4.2,targetHeight:.08,cameraOffsetMeters:7.5,targetOffsetMeters:-.6,closeupCameraOffsetMeters:-3.2,closeupTargetOffsetMeters:3.0,closeupCameraHeight:1.05},
    {id:'wet-dry-transition',label:'Arena húmeda y seca',cameraHeight:7.5,targetHeight:.08,cameraOffsetMeters:6.0,targetOffsetMeters:-5.0,closeupCameraOffsetMeters:-2.8,closeupTargetOffsetMeters:0.15,closeupCameraHeight:1.0}
  ];
  const selectedIslandNumber=Number.parseInt(process.env.HRAFN_CAPTURE_ISLAND_INDEX||'1',10);
  if(closeupMode&&selectedIslandNumber!==1){
    throw new Error('La tanda de primeros planos está limitada exclusivamente a la Isla 1.');
  }
  if(['single-view','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)&&(!Number.isInteger(selectedIslandNumber)||selectedIslandNumber<1||selectedIslandNumber>13)){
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
    :['single-view','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?[selectedIslandNumber]
    :expectedIndexes.map(index=>index+1);
  if(captureScope==='capture-batch'&&selectedIslandNumbers.length!==2){
    throw new Error('capture-batch requires exactly two selected islands to keep the 16-view budget.');
  }
  const selectedIndexes=captureScope==='single-coast-zone'?[0]
    :['single-view','capture-batch','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?selectedIslandNumbers.map(value=>value-1):expectedIndexes;
  // The batch uses both canonical coastal profiles and all four phases for exact 104-set matching.
  const requestedProfile=process.env.HRAFN_CAPTURE_PROFILE||'wet-dry-transition';
  if(captureScope==='single-view'&&!viewProfiles.some(profile=>profile.id===requestedProfile)){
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
    :captureScope==='single-view'?[requestedProfile]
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
        const zoneLabel='Isla '+String(islandIndex+1).padStart(2,'0')+' — '+profile.label+(['island-coast-40','island-coast-closeup-24'].includes(captureScope)?' — encuadre '+(viewIndex+1)+'/'+cameraOffsetsDegrees.length:'');
        const shorelineAnchor=closeupMode?await page.evaluate(({islandIndex,radialX,radialZ,referenceHour})=>{
          const api=window.__ELSN_TEST__;
          const clock=window.__ELSN_ATMOSPHERE_CONTROLS;
          if(!api||typeof api.measureRenderedFootprint!=='function'||!Array.isArray(api.islands)||
             !clock||typeof clock.pause!=='function'||typeof clock.setTime!=='function'||
             typeof api.setWaterState!=='function'||typeof api.diagnostics!=='function'){
            throw new Error('El juego no expone la medición de costa real necesaria para las cámaras de primer plano.');
          }
          const island=api.islands[islandIndex];
          if(!island||![island.x,island.z,island.r].every(Number.isFinite)){
            throw new Error('No hay geometría válida para medir la costa de la Isla '+(islandIndex+1)+'.');
          }
          clock.pause();
          clock.setTime(referenceHour);
          api.setWaterState({time:referenceHour,tide:'natural',freeze:true});
          const water=api.diagnostics()||{};
          const actualWaterTime=Number(water.waterTime);
          const waterTideMode=water.forcedTideOffset===null||water.forcedTideOffset===undefined?'natural':'forced';
          if(!Number.isFinite(actualWaterTime)||Math.abs(actualWaterTime-referenceHour)>.01||waterTideMode!=='natural'){
            throw new Error('No se pudo fijar la marea natural al medir la costa: '+JSON.stringify({
              waterTime:water.waterTime,forcedTideOffset:water.forcedTideOffset,tideMode:waterTideMode,
              referenceHour,waterDebugSnapshot:water.waterDebugSnapshot
            }));
          }
          const measurement=api.measureRenderedFootprint({
            islandIndex,
            x:island.x+radialX*island.r,
            z:island.z+radialZ*island.r,
            baseY:0
          });
          const radius=Number(measurement?.shorelineRadiusMeters);
          if(!Number.isFinite(radius)||radius<island.r*.70||radius>island.r*1.15){
            throw new Error('La orilla real devolvió una distancia no válida para este ángulo: '+JSON.stringify({radius,islandRadius:island.r,measurement}));
          }
          return {radius,method:'live-terrain-water-intersection',referenceHour};
        },{islandIndex,radialX,radialZ,referenceHour:phases[0].hour}):null;
        const shoreRadius=closeupMode?shorelineAnchor.radius:island.r*.92;
        const cameraRadialDistance=closeupMode?shoreRadius+profile.closeupCameraOffsetMeters:shoreRadius+profile.cameraOffsetMeters;
        const targetRadialDistance=closeupMode?shoreRadius+profile.closeupTargetOffsetMeters:shoreRadius+profile.targetOffsetMeters;
        const target={
          x:island.x+radialX*targetRadialDistance,
          y:profile.targetHeight,
          z:island.z+radialZ*targetRadialDistance
        };
        const camera={
          x:island.x+radialX*cameraRadialDistance,
          y:closeupMode?profile.closeupCameraHeight:profile.cameraHeight,
          z:island.z+radialZ*cameraRadialDistance,
          targetX:target.x,targetY:target.y,targetZ:target.z
        };
        const zoneRecord={id:zoneId,label:zoneLabel,islandIndex,capturePurpose:profile.id,
          cameraAngleDegrees:Number(angleDegrees.toFixed(3)),
          ...(closeupMode?{cameraGeometry:{
            direction:'land-to-sea',
            shorelineSource:closeupMode?shorelineAnchor.method:'legacy-island-radius-ratio',
            shorelineReferenceHour:closeupMode?shorelineAnchor.referenceHour:null,
            islandRadiusMeters:Number(island.r.toFixed(3)),
            shoreRadiusMeters:Number(shoreRadius.toFixed(3)),
            cameraRadialDistanceMeters:Number(cameraRadialDistance.toFixed(3)),
            targetRadialDistanceMeters:Number(targetRadialDistance.toFixed(3)),
            horizontalDistanceMeters:Number(Math.hypot(target.x-camera.x,target.z-camera.z).toFixed(3)),
            cameraDistanceMeters:Number(Math.hypot(target.x-camera.x,target.y-camera.y,target.z-camera.z).toFixed(3)),
            lookDownAngleDegrees:Number((Math.atan2(camera.y-target.y,Math.hypot(target.x-camera.x,target.z-camera.z))*180/Math.PI).toFixed(2))
          }}:{}),
          phases:[]};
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
  }
  const expectedFramesPerBuild=shots.length;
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
  phases: [],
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
    builds:{
      before:{build:manifest.builds?.before?.build||null,verified:(manifest.builds?.before?.captures||[]).filter(item=>item.cameraVerified===true).length},
      after:{build:manifest.builds?.after?.build||null,verified:(manifest.builds?.after?.captures||[]).filter(item=>item.cameraVerified===true).length}
    },
    failure:manifest.failure?String(manifest.failure).slice(0,1200):null
  };
  const payloadContent=Buffer.from(JSON.stringify(snapshot,null,2)+'\n').toString('base64');
  for(let attempt=1;attempt<=4;attempt++){
    try{
      const existing=await fetch(endpoint+'?ref='+encodeURIComponent(branch),{headers,cache:'no-store'});
      let sha=null;
      if(existing.ok){const previous=await existing.json();sha=previous.sha||null;}
      else if(existing.status!==404){
        if([409,502,503,504].includes(existing.status)&&attempt<4){await new Promise(resolve=>setTimeout(resolve,attempt*500));continue;}
        throw new Error('No se pudo leer el progreso anterior: HTTP '+existing.status);
      }
      const body={message:'Update live Inspector capture progress for run '+runId,content:payloadContent,branch};
      if(sha)body.sha=sha;
      const response=await fetch(endpoint,{method:'PUT',headers,body:JSON.stringify(body)});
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
  target.searchParams.set('captureBackend',['single-view','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?'canvas':'render-target');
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
  }, ['single-view','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope));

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
  const performance = ['single-coast-zone','single-view','capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)
    ? {label,sampleCount:0,skipped:true,skipReason:'La captura puntual guarda evidencia visual; no ejecuta mediciones FPS ni diagnósticos de rendimiento.'}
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

async function bootGameBounded(label, url) {
  // A stalled Chromium/WebGL page must not hold the focused capture run indefinitely.
  // Eight minutes leaves room for the first world initialization while bounding a stuck baseline/candidate boot.
  const timeoutMs = 8 * 60 * 1000;
  try {
    return await withTimeout(
      bootGame(label, url),
      timeoutMs,
      label + ' game startup (navigation, intro and worldReady) did not settle'
    );
  } catch (error) {
    throw new Error(label + ' game startup failed: ' + String(error?.message || error));
  }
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
  before = await bootGameBounded('before', beforeUrl);
  const comparisonPlan = await buildComparisonShots(before.page);
  manifest.islands = comparisonPlan.islands;
  manifest.zones = comparisonPlan.zones;
  manifest.capturePlan = {
    source: comparisonPlan.planPath || 'scripts/scene-capture-plan.json',
    sourceRole: '13-island-canonical-world-index',
    purpose: 'coastal-texture-ab',
    scope: comparisonPlan.scope,
    sourceCoverageIslandCount: comparisonPlan.sourceCoverageIslandCount,
    sourceOriginalRunId:comparisonPlan.sourceOriginalRunId||null,
    cameraMatching:comparisonPlan.sourceOriginalRunId?'exact-original-camera-readback':'same-runtime-camera-replay',
    zones: comparisonPlan.zones.length,
    islandCount: comparisonPlan.islands.length,
    profilesPerIsland: comparisonPlan.profileCount,
    phasesPerZone: phases.length,
    viewsPerZoneAndPhase: 1,
    framesPerBuild: comparisonPlan.shots.length,
    expectedFramesPerBuild: comparisonPlan.shots.length,
    selectedIslandIndex: ['single-view','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope) ? comparisonPlan.shots[0]?.islandIndex ?? null : null,
    selectedProfile: captureScope==='single-view' ? comparisonPlan.shots[0]?.inspectionPurpose ?? null : null,
    selectedIslands: ['capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope) ? comparisonPlan.selectedIslandNumbers : null,
    selectedProfiles: ['capture-batch','matched-original-16','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope) ? comparisonPlan.selectedProfileIds : null,
    selectedPhase: captureScope==='island-coast-smoke-4'?'dawn,noon':(['matched-original-16','island-coast-40','island-coast-closeup-24'].includes(captureScope)?'all':(['single-view','capture-batch'].includes(captureScope) ? requestedPhase : 'all'))
  };
  manifest.builds.before.captures = [];
  saveManifest();
  await publishLiveProgress();

  for (const shot of comparisonPlan.shots) {
    const phase=phases.find(item=>item.id===shot.phaseId);
    const result=await captureZoneFrameWithRetry(before.page,shot,phase,'before');
    if(result.cameraSurfaceReadback){shot.camera=result.camera;shot.cameraSurfaceReadback=result.cameraSurfaceReadback;shot.cameraSurfaceResolved=true;}
    const referenceCameraVerified=shot.referenceCamera?cameraReadbackMatchesReference(result.cameraReadback,shot.referenceCamera):null;
    if(shot.referenceCamera&&!referenceCameraVerified)throw new Error(shot.zoneId+'/'+shot.phaseId+': la cámara ANTES no coincide con la posición guardada en la captura original.');
    const relative=path.join('before',shot.zoneId,shot.phaseId+'.png');
    const target=path.join(output,relative);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,result.buffer);
    verifyPersistedCapture(target,result,'before '+shot.zoneId+'/'+phase.id);
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.byteLength,width:result.width,height:result.height,sha256:result.sha256,
      method:result.method,cameraProfile:shot.inspectionPurpose,cameraAngleDegrees:shot.cameraAngleDegrees,
      camera:shot.camera,cameraSurfaceReadback:result.cameraSurfaceReadback||shot.cameraSurfaceReadback||null,
      cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,cameraControlMode:result.cameraControlMode,
      coastalIntegration:result.coastalIntegration||null,coastalPbrTextures:result.coastalPbrTextures||null,coastalStatePrepared:result.coastalStatePrepared||null,
      referenceRunId:shot.sourceOriginalRunId||null,referenceZoneId:shot.sourceOriginalZoneId||null,
      referenceCamera:shot.referenceCamera||null,referenceCameraVerified,
      visualAudit:result.visualAudit,waterReadback:result.waterReadback,captureMs:result.captureMs,captureErrors:result.captureErrors,frameBarrier:result.frameBarrier,clock:result.clockState,tide:shot.tide||'natural'};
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

  after = await bootGameBounded('after', afterUrl);
  if(!manifest.builds.before.build||!manifest.builds.after.build){
    throw new Error('Comparación rechazada: ambos builds deben publicar un identificador de versión verificable.');
  }
  if(manifest.builds.before.build===manifest.builds.after.build){
    throw new Error('Comparación rechazada: antes y después apuntan al mismo build '+manifest.builds.after.build+'.');
  }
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
    const capture={zoneId:shot.zoneId,zoneLabel:shot.zoneLabel,islandIndex:shot.islandIndex,phase:shot.phaseId,hour:phase.hour,
      file:relative.replaceAll(path.sep,'/'),bytes:result.byteLength,width:result.width,height:result.height,sha256:result.sha256,
      method:result.method,cameraProfile:shot.inspectionPurpose,cameraAngleDegrees:shot.cameraAngleDegrees,
      camera:shot.camera,cameraSurfaceReadback:result.cameraSurfaceReadback||shot.cameraSurfaceReadback||null,
      cameraReadback:result.cameraReadback,cameraVerified:result.cameraVerified,cameraControlMode:result.cameraControlMode,
      coastalIntegration:result.coastalIntegration||null,coastalPbrTextures:result.coastalPbrTextures||null,coastalStatePrepared:result.coastalStatePrepared||null,
      referenceRunId:shot.sourceOriginalRunId||null,referenceZoneId:shot.sourceOriginalZoneId||null,
      referenceCamera:shot.referenceCamera||null,referenceCameraVerified,
      visualAudit:result.visualAudit,waterReadback:result.waterReadback,captureMs:result.captureMs,captureErrors:result.captureErrors,frameBarrier:result.frameBarrier,clock:result.clockState,tide:shot.tide||'natural'};
    manifest.builds.after.captures.push(capture);
    const zone=manifest.zones.find(item=>item.id===shot.zoneId);
    const row=zone?.phases.find(item=>item.id===shot.phaseId);
    if(row)row.after=capture;
    if(row?.before)inspectCameraPair(row.before,row.after,shot.zoneId+'/'+shot.phaseId);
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
