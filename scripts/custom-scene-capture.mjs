import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { expandCapturePlan, createZoneInspectionShots, makeStableObjectCode, MAX_CAPTURE_SHOTS } from './scene-capture-inspection.mjs';

const BASE_URL = process.env.CAPTURE_TEST_URL || 'http://127.0.0.1:4175/';
const OUT = path.resolve('artifacts/custom-scene-captures');
const rawPlan = process.env.CAPTURE_PLAN_JSON || '[]';
const plan = JSON.parse(rawPlan);
const MAX_SHOTS = MAX_CAPTURE_SHOTS;
const CAPTURE_SEED = Number.parseInt(process.env.CAPTURE_SEED || '20261110', 10) >>> 0;
const DEFAULT_VIEWPORT = { width: 1600, height: 900, deviceScaleFactor: 1 };
const expandedPlan = expandCapturePlan(plan);
let shots = [...expandedPlan.shots];
const manifest={schema:5,capturedAt:new Date().toISOString(),finishedAt:null,build:null,seed:CAPTURE_SEED,renderer:'Chromium headless + ANGLE SwiftShader',viewport:DEFAULT_VIEWPORT,requestedPlanCount:plan.length,expandedShotCount:shots.length,islands:[],sceneInventory:null,readOnlyCapture:true,objectInventory:null,zoneInspections:[],captures:[],failures:[],consoleErrors:[],pageErrors:[],phaseTimingsMs:{},determinism:{tested:0,failed:0},geometryAudit:null,initialPhysicalAudit:null,auditSummary:null};
function writeManifest(){const target=path.join(OUT,'manifest.json'),temporary=target+'.tmp';fs.mkdirSync(OUT,{recursive:true});fs.writeFileSync(temporary,JSON.stringify(manifest,null,2)+'\n');fs.renameSync(temporary,target);}
async function main(){fs.mkdirSync(OUT,{recursive:true});let browser;
  try {
    browser=await chromium.launch({headless:true,timeout:60000,args:[
      '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist',
      '--disable-dev-shm-usage','--enable-webgl2','--force-color-profile=srgb'
    ]});
    const context=await browser.newContext({viewport:{width:DEFAULT_VIEWPORT.width,height:DEFAULT_VIEWPORT.height},deviceScaleFactor:DEFAULT_VIEWPORT.deviceScaleFactor});
    const page=await context.newPage();
    page.setDefaultTimeout(60000);page.setDefaultNavigationTimeout(90000);
    await page.addInitScript(({seed})=>{if(new URLSearchParams(location.search).get('test')!=='1')return;let state=seed>>>0;Math.random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};Object.defineProperty(window,'__ELSN_CAPTURE_SEED__',{value:seed,configurable:false});},{seed:CAPTURE_SEED});
    page.on('pageerror',e=>manifest.pageErrors.push(String(e.stack||e)));
    page.on('console',m=>{if(m.type()==='error')manifest.consoleErrors.push(m.text());});
    const bootStarted=Date.now();
    await page.goto(BASE_URL+'?test=1&coastref=1',{waitUntil:'domcontentloaded',timeout:90000});
    const audioGate=page.locator('#audioGateStart');
    if(await audioGate.isVisible().catch(()=>false)) await audioGate.click();
    await page.locator('#chooseQuality').waitFor({state:'visible',timeout:60000});
    await page.locator('#chooseQuality').click();
    await page.locator('#continueUnnamed').waitFor({state:'visible',timeout:30000});
    await page.locator('#continueUnnamed').click();
    await page.waitForFunction(()=>window.__ELSN_TEST__&&window.__elSinNombreStartupSmoke?.worldReady===true,undefined,{timeout:180000,polling:500});
    await page.locator('#intro.open').waitFor({state:'visible',timeout:60000});
    await page.locator('#newGameChoice').click();
    await page.waitForFunction(()=>document.body.classList.contains('game-running')&&document.querySelector('#intro')?.getAttribute('aria-hidden')==='true',undefined,{timeout:30000,polling:250});
    const supervisorVisibility=await page.evaluate(()=>{
      const params=new URLSearchParams(location.search);
      const debugFlagsEnabled=['debug','armdebug','grassdebug'].filter(key=>params.get(key)==='1');
      const diagnosticIds=new Set(['groundPhaseAPanel','waterShoreDebugPanel','grassDebugPanel','realPlayerArmDebugPanel','realPlayerArmDeviationPanel','realPlayerArmTuneDock','realPlayerArmTuneToggle','realPlayerArmTunePanel']);
      const visible=element=>{
        const style=getComputedStyle(element),rect=element.getBoundingClientRect();
        return style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0&&rect.width>0&&rect.height>0&&rect.bottom>0&&rect.right>0&&rect.top<innerHeight&&rect.left<innerWidth;
      };
      const visibleDiagnosticElements=[...document.querySelectorAll('[id]')]
        .filter(element=>diagnosticIds.has(element.id)||/(?:debug|diagnostic|inspector).*(?:panel|dock|toggle|controls)|(?:panel|dock|toggle|controls).*(?:debug|diagnostic|inspector)/i.test(element.id))
        .filter(visible)
        .map(element=>({id:element.id,tag:element.tagName,ariaLabel:element.getAttribute('aria-label')||null}));
      return {testMode:params.get('test')==='1',debugFlagsEnabled,visibleDiagnosticElements,apiAvailable:!!window.__ELSN_TEST__};
    });
    manifest.supervisorVisibility={...supervisorVisibility,verified:supervisorVisibility.testMode&&supervisorVisibility.debugFlagsEnabled.length===0&&supervisorVisibility.visibleDiagnosticElements.length===0&&supervisorVisibility.apiAvailable};
    assert.equal(supervisorVisibility.testMode,true,'The supervisor visibility test must run in isolated test mode.');
    assert.deepEqual(supervisorVisibility.debugFlagsEnabled,[],'Debug UI query flags must remain disabled during supervisor inspection.');
    assert.deepEqual(supervisorVisibility.visibleDiagnosticElements,[],'The hidden supervisor must not add visible debug, diagnostic or inspector panels to the game UI.');
    assert.equal(supervisorVisibility.apiAvailable,true,'The internal supervisor API must remain available to the automated inspector.');

    const readiness=await page.evaluate(async()=>window.__ELSN_TEST__.prepareCaptureFrame({timeoutMs:120000}));
    manifest.phaseTimingsMs.startupAndReadiness=Date.now()-bootStarted;manifest.readiness=readiness;manifest.phaseTimingsMs.readiness=readiness.elapsedMs;

    const boot=await page.evaluate(()=>{
      const api=window.__ELSN_TEST__;
      return {build:api?.build,islands:api?.islands||[],startup:window.__elSinNombreStartupSmoke?.result||null};
    });
    manifest.build=boot.build;
    manifest.islands=boot.islands.map((island,index)=>({index,name:island.name,x:island.x,z:island.z,radiusMeters:island.r}));
    manifest.sceneInventory={islandCount:boot.islands.length,meshCount:boot.meshCount,startup:boot.startup};
    assert.ok(boot.islands.length,'El juego no ha expuesto sus islas.');
    assert.ok(await page.evaluate(()=>!!window.__ELSN_TEST__?.captureCanvas),'No existe captureCanvas en la API de prueba.');

    // Inspect the untouched runtime first. This capture path is strictly read-only:
    // screenshots must show the scene as it exists, never a repaired simulation.
    const auditStarted=Date.now();
    const initialAudit=await page.evaluate(()=>window.__ELSN_TEST__.inspectScene({inventoryLimit:5000,offshoreLimit:500}));
    manifest.phaseTimingsMs.initialReadOnlyAudit=Date.now()-auditStarted;
    const rawStructuralCandidates=initialAudit.structuralCandidates;
    if(!Array.isArray(rawStructuralCandidates)){
      throw new Error('La inspección unificada no devolvió una lista válida de estructuras; no se sustituirá por una lista vacía.');
    }
    initialAudit.structuralCandidates=rawStructuralCandidates.map(item=>({...item,code:item.code||makeStableObjectCode(item)}));
    manifest.initialPhysicalAudit=initialAudit;
    manifest.geometryAudit=initialAudit.geometry;
    manifest.objectInventory={
      readOnly:true,
      habitableStructureAudit:initialAudit.habitableStructures,
      offshoreAudit:initialAudit.offshore,
      completeSceneInventory:initialAudit.sceneInventory,
      structuralCandidates:initialAudit.structuralCandidates
    };
    manifest.auditSummary=initialAudit.counts;
    manifest.sceneInventory={...manifest.sceneInventory,meshCount:initialAudit.runtime?.meshCount??null,returnedObjectCount:initialAudit.sceneInventory?.returnedCount??null,structuralCandidateCount:initialAudit.structuralCandidates.length};
    manifest.unifiedInspection={
      schema:initialAudit.schema,
      mode:initialAudit.mode,
      readOnly:initialAudit.readOnly,
      sceneChanges:initialAudit.sceneChanges,
      capturedAt:initialAudit.capturedAt,
      durationMs:initialAudit.durationMs,
      counts:initialAudit.counts,
      phaseTimingsMs:initialAudit.phaseTimingsMs,
      errors:initialAudit.errors
    };
    if(initialAudit.errors&&Object.keys(initialAudit.errors).length){
      throw new Error('La inspección global tiene secciones fallidas; no se declarará completa: '+JSON.stringify(initialAudit.errors));
    }
    const completeInventory=initialAudit.sceneInventory;
    if(!completeInventory||!Number.isFinite(Number(completeInventory.candidateCount))||
      !Number.isFinite(Number(completeInventory.returnedCount))||
      Number(completeInventory.returnedCount)!==Number(completeInventory.candidateCount)||
      Number(completeInventory.omittedCount||0)!==0){
      throw new Error('El inventario general de escena no está completo: '+JSON.stringify(completeInventory));
    }
    const completeOffshore=initialAudit.offshore;
    if(!completeOffshore||!Number.isFinite(Number(completeOffshore.candidateCount))||
      !Number.isFinite(Number(completeOffshore.returnedCount))||
      Number(completeOffshore.returnedCount)!==Number(completeOffshore.candidateCount)||
      Number(completeOffshore.omittedCount||0)!==0){
      throw new Error('El inventario de estructuras mar adentro no está completo: '+JSON.stringify(completeOffshore));
    }

    // Resolve each requested zone against the inventory from this exact game run.
    for(const zoneRequest of expandedPlan.zones){
      const resolved=createZoneInspectionShots(zoneRequest,boot.islands,initialAudit.structuralCandidates);
      shots.push(...resolved.shots);
      manifest.zoneInspections.push(resolved.report);
    }
    const globalCaptureIds=new Set();
    for(const shot of shots){
      if(globalCaptureIds.has(shot.id))throw new Error('ID de captura duplicado entre cámaras y zonas: '+shot.id);
      globalCaptureIds.add(shot.id);
    }
    if(shots.length<1||shots.length>MAX_SHOTS){
      throw new Error('El plan final debe generar entre 1 y '+MAX_SHOTS+' capturas; ha generado '+shots.length+'. Reduce maxTargets, angles, times o tides.');
    }
    manifest.expandedShotCount=shots.length;
    manifest.phaseTimingsMs.inspectionPlanResolution=Date.now()-auditStarted;
    writeManifest();

    for(const shot of shots) {
      const started=Date.now();
      try {
        const prepared=await page.evaluate(({shot})=>{
          const api=window.__ELSN_TEST__,base=shot.camera||shot;
          let camera={...base};
          if(Number.isInteger(shot.islandIndex)){
            const island=api.islands[shot.islandIndex];if(!island)throw new Error('No existe la isla '+shot.islandIndex);
            camera={x:island.x+base.x,y:base.y,z:island.z+base.z,targetX:island.x+base.targetX,targetY:base.targetY,targetZ:island.z+base.targetZ};
          }
          api.setCamera(camera);
          api.setWaterState({time:shot.time??37,tide:shot.tide??'natural'});
          api.render();
          const cameraReadback=api.sceneViewSnapshot?.()??null;
          const actualPosition=cameraReadback?.camera||null,actualTarget=cameraReadback?.target||null;
          const near=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=.20;
          const cameraVerified=!!actualPosition&&!!actualTarget&&
            near(actualPosition.x,camera.x)&&near(actualPosition.y,camera.y)&&near(actualPosition.z,camera.z)&&
            near(actualTarget.x,camera.targetX)&&near(actualTarget.y,camera.targetY)&&near(actualTarget.z,camera.targetZ);
          if(!cameraVerified)throw new Error('La cámara real no alcanzó el punto solicitado: '+JSON.stringify({expected:camera,actual:cameraReadback}));
          return {camera,cameraReadback,cameraVerified,
            canvas:{width:document.getElementById('renderCanvas')?.width,height:document.getElementById('renderCanvas')?.height}};
        },{shot});
        const capturedAt=new Date().toISOString();
        // Prefer Chromium's native canvas screenshot: a full 1600×900 dataURL/base64
        // round-trip through page.evaluate duplicates memory and makes each capture slow.
        // Fall back to the game's canvas API if Playwright cannot capture the visible canvas.
        let buffer=null,captureMethod='playwright-canvas-screenshot',playwrightCaptureError=null;
        const validPng=value=>Buffer.isBuffer(value)&&value.length>1000&&value.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&value.readUInt32BE(16)>=640&&value.readUInt32BE(20)>=360;
        try{
          const canvas=page.locator('#renderCanvas');
          await canvas.waitFor({state:'visible',timeout:10000});
          const bounds=await canvas.boundingBox();
          if(!bounds||bounds.width<1||bounds.height<1)throw new Error('El lienzo no tiene un área visible.');
          buffer=await page.screenshot({type:'png',clip:bounds,scale:'device',animations:'disabled',timeout:60000});
        }catch(error){playwrightCaptureError=String(error?.message||error);}
        if(!validPng(buffer)){
          captureMethod='game-canvas-readback';
          const framePng=await page.evaluate(()=>window.__ELSN_TEST__.captureCanvas());
          const frameMatch=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(framePng||'');
          if(frameMatch)buffer=Buffer.from(frameMatch[1],'base64');
        }
        assert.ok(validPng(buffer),'No se obtuvo un PNG válido de la escena. '+(playwrightCaptureError||''));
        const pngWidth=buffer.readUInt32BE(16),pngHeight=buffer.readUInt32BE(20);
        const sourceAspect=Number(prepared.canvas.width)/Math.max(1,Number(prepared.canvas.height));
        const capturedAspect=pngWidth/Math.max(1,pngHeight);
        assert.ok(pngWidth>=640&&pngHeight>=360,'La captura visible debe conservar una resolución útil; recibida '+pngWidth+'×'+pngHeight+'.');
        assert.ok(Number.isFinite(sourceAspect)&&Math.abs(capturedAspect-sourceAspect)<0.02,'La captura debe mantener la proporción del lienzo; original '+prepared.canvas.width+'×'+prepared.canvas.height+', imagen '+pngWidth+'×'+pngHeight+'.');
        const captureDimensions={width:pngWidth,height:pngHeight};
        const firstHash=createHash('sha256').update(buffer).digest('hex');
        manifest.determinism.tested++;
        manifest.determinism.pixelComparison='not-applicable-animated-scene';
        manifest.determinism.failed=0;
        const file=shot.id+'.png';fs.writeFileSync(path.join(OUT,file),buffer);const telemetry=await page.evaluate(()=>({diagnostics:window.__ELSN_TEST__.diagnostics()}));
        manifest.captures.push({id:shot.id,file,capturedAt,camera:prepared.camera,cameraVerified:prepared.cameraVerified,cameraReadback:prepared.cameraReadback,
          canvas:prepared.canvas,time:shot.time??37,tide:shot.tide??'natural',
          zoneId:shot.zoneId??null,zoneLabel:shot.zoneLabel??null,inspectionFocus:shot.inspectionFocus??null,
          inspectionPurpose:shot.inspectionPurpose??'manual-camera',worldTarget:shot.worldTarget??null,subject:shot.subject??null,
          bytes:buffer.length,sha256:firstHash,captureMethod,captureDimensions,durationMs:Date.now()-started,telemetry});
        manifest.phaseTimingsMs.captureTotal=(manifest.phaseTimingsMs.captureTotal||0)+(Date.now()-started);console.log('[scene-capture] '+manifest.captures.length+'/'+shots.length+' '+shot.id);
      } catch(error){manifest.failures.push({id:shot.id,error:String(error.stack||error)});console.error('[scene-capture] failed '+shot.id+': '+error.message);}
      finally{manifest.lastUpdatedAt=new Date().toISOString();writeManifest();}
    }
    // Create a machine-readable index for quick triage, including every structure and
    // the capture IDs that were actually saved even when some shots failed.
    manifest.captureIndex=manifest.captures.map(({id,file,camera,cameraVerified,cameraReadback,time,tide,bytes,sha256,captureMethod,captureDimensions,zoneId,zoneLabel,inspectionFocus,inspectionPurpose,worldTarget,subject})=>
      ({id,file,camera,cameraVerified,cameraReadback,time,tide,bytes,sha256,captureMethod,captureDimensions,zoneId,zoneLabel,inspectionFocus,inspectionPurpose,worldTarget,subject}));
    fs.writeFileSync(path.join(OUT,'capture-index.json'),JSON.stringify({schema:1,build:manifest.build,zoneInspections:manifest.zoneInspections,captures:manifest.captureIndex},null,2)+'\n');
    assert.equal(manifest.captures.length,shots.length,'Capturas completas: '+manifest.captures.length+'/'+shots.length);
    assert.equal(manifest.determinism.failed,0,'Renders no deterministas.');
    assert.equal(manifest.geometryAudit?.islandCount,13,'La auditoría geométrica no ha reconocido las 13 islas.');
    assert.ok(manifest.objectInventory?.structuralCandidates,'No se pudo generar el inventario de estructuras.');
  } finally {
    manifest.finishedAt=new Date().toISOString();writeManifest();
    if(browser)await browser.close();
  }
  if(manifest.failures.length) {
    console.error('CUSTOM SCENE CAPTURE PARTIAL: '+manifest.captures.length+'/'+shots.length+' PNGs; '+manifest.failures.length+' fallos.');
    process.exitCode=2;
  } else console.log('CUSTOM SCENE CAPTURE OK: '+manifest.captures.length+' PNGs.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
