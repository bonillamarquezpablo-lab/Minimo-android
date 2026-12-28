#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT=process.cwd();
const ARTIFACTS=path.resolve('artifacts');
const OUT=path.join(ARTIFACTS,'unified-inspector');
const BASE_URL=process.env.INSPECTOR_TEST_URL||process.env.CAPTURE_TEST_URL||'http://127.0.0.1:4175/';
const HRAFN_BEFORE_URL=process.env.HRAFN_BEFORE_URL||'';
const HRAFN_AFTER_URL=process.env.HRAFN_AFTER_URL||'';
const PLAN=process.env.CAPTURE_PLAN_JSON||fs.readFileSync(path.join(ROOT,'scripts/scene-capture-plan.json'),'utf8');
const phases=[];
const INSPECTOR_LEVEL=process.env.INSPECTOR_LEVEL||'quick';
const SKIP_VISUAL_CAPTURES=process.env.INSPECTOR_SKIP_VISUAL_CAPTURES==='1';
const INSPECTOR_CAPTURE_ONLY=process.env.INSPECTOR_CAPTURE_ONLY||'';
const ISOLATED_COAST_DIAGNOSTIC=INSPECTOR_CAPTURE_ONLY==='coast-diagnostic';
// Coast-only diagnostics skip A/B replay and all-island patrol; only coastal source isolation is executed.
// This diagnostic path intentionally leaves the candidate game and its normal runtime untouched.
// The result is a focused coastal isolation artifact; it does not replace the 0.6.404 baseline or change release state.
// Diagnostic variants are captured from one locked Island 1 camera before they are compared.
// The specialist patrol is intentionally bypassed in this single-island diagnostic mode.
// The separate workflow contract verifies this scoped entry point before any browser capture.
// This dedicated route is bounded to the single coastal diagnostic phase and its image sheet.
const LEVEL_RANK={quick:1,complete:2,deep:3};
if(!(INSPECTOR_LEVEL in LEVEL_RANK))throw new Error('INSPECTOR_LEVEL must be quick, complete or deep.');
function phaseLevel(name){
  // Quick: only confirm the game and real Viking model start.
  if(/Arranque del juego y modelo vikingo real/.test(name))return 1;
  // Complete: add textures, structure grounding, coasts, world inventory and their reports.
  if(/Texturas, carga y preparación de cámara|Cimentación, estructuras|Referencias costeras|Inventario completo|Capturas visuales y diagnóstico de fauna|Lámina e informe visual de fauna|Informe visual unificado|Lámina de referencias/.test(name))return 2;
  // Deep: visual A/B comparison, four times of day and performance.
  if(/Comparación (?:visual|gráfica).*ANTES\/DESPUÉS|Informe visual ANTES\/DESPUÉS/.test(name))return 3;
  return 2;
}
function phaseSkipReason(name){
  if(ISOLATED_COAST_DIAGNOSTIC&&!/Referencias costeras, agua, visibilidad y capturas de entorno|Lámina de referencias costeras/.test(name)){
    return 'Diagnóstico costero puntual: se omiten las demás inspecciones y comparaciones para aislar las capas de la orilla.';
  }
  if(['ab-smoke','capture-only'].includes(INSPECTOR_CAPTURE_ONLY)&&!/Comparación gráfica móvil S26 Ultra ANTES\/DESPUÉS|Informe visual ANTES\/DESPUÉS/.test(name)){
    return 'Captura puntual: se omite la inspección general y el recorrido de islas.';
  }
  if(SKIP_VISUAL_CAPTURES&&phaseLevel(name)>1){
    return 'Visual capture phases temporarily bypassed for this candidate smoke run.';
  }
  if(phaseLevel(name)>LEVEL_RANK[INSPECTOR_LEVEL]){
    return 'Not required by '+INSPECTOR_LEVEL+' inspection level.';
  }
  return null;
}
const startedAt=new Date().toISOString();
const started=Date.now();
const STATUS_TOKEN=process.env.INSPECTOR_GITHUB_TOKEN||'';
const STATUS_REPOSITORY=process.env.GITHUB_REPOSITORY||'';
const STATUS_RUN_ID=process.env.GITHUB_RUN_ID||'';
const STATUS_BRANCH=process.env.INSPECTOR_STATUS_BRANCH||'inspector-status';
let progressQueue=Promise.resolve();
let statusSha=null;
function queueProgressPublish(){
  if(!STATUS_TOKEN||!STATUS_REPOSITORY||!STATUS_RUN_ID)return;
  progressQueue=progressQueue.then(async()=>{
    const manifest=readJson(path.join(OUT,'manifest.json'));
    if(!manifest)return;
    const endpoint='https://api.github.com/repos/'+STATUS_REPOSITORY+'/contents/runs/'+STATUS_RUN_ID+'.json';
    if(!statusSha){
      const existing=await fetch(endpoint+'?ref='+encodeURIComponent(STATUS_BRANCH),{headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+STATUS_TOKEN,'X-GitHub-Api-Version':'2022-11-28'}});
      if(existing.ok)statusSha=(await existing.json()).sha||null;
      else if(existing.status!==404)throw new Error('Could not read existing progress record: HTTP '+existing.status);
    }
    const payload={message:'Update inspector progress for run '+STATUS_RUN_ID,content:Buffer.from(JSON.stringify(manifest,null,2)+'\n').toString('base64'),branch:STATUS_BRANCH};
    if(statusSha)payload.sha=statusSha;
    const response=await fetch(endpoint,{method:'PUT',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+STATUS_TOKEN,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},body:JSON.stringify(payload)});
    if(!response.ok)throw new Error('GitHub progress update failed: HTTP '+response.status+' '+(await response.text()).slice(0,500));
    const saved=await response.json();
    statusSha=saved.content?.sha||null;
  }).catch(error=>console.error('[INSPECTOR_PROGRESS_PUBLISH_FAILED]',String(error?.message||error)));
}

function writeJson(file,value){
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const temporary=file+'.tmp';
  fs.writeFileSync(temporary,JSON.stringify(value,null,2)+'\n');
  fs.renameSync(temporary,file);
  if(file===path.join(OUT,'manifest.json'))queueProgressPublish();
}
function readJson(file){
  try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return null;}
}
const PHASE_DIAGNOSTIC_FILES={
  'scripts/player-startup-smoke.mjs':'artifacts/player-startup/manifest.json',
  'scripts/texture-readiness-smoke.mjs':'artifacts/texture-readiness-smoke/manifest.json',
  'scripts/coastal-structure-grounding-smoke.mjs':'artifacts/structure-grounding/manifest.json',
  'scripts/coastal-reference.mjs':'artifacts/coastal-reference/manifest.json',
  'scripts/custom-scene-capture.mjs':'artifacts/custom-scene-captures/manifest.json',
  'scripts/fauna-visual-capture.mjs':'artifacts/fauna-visual-captures/manifest.json'
};
function pickFields(source,keys){
  if(!source||typeof source!=='object')return null;
  const result={};
  for(const key of keys)if(source[key]!==undefined)result[key]=source[key];
  return Object.keys(result).length?result:null;
}
function phaseDiagnostic(script){
  const relative=PHASE_DIAGNOSTIC_FILES[script];
  if(!relative)return null;
  const manifest=readJson(path.join(ROOT,relative));
  if(!manifest)return {manifest:relative,available:false};
  const failure=manifest.failure||manifest.error||manifest.diagnosticFailure||null;
  const result={manifest:relative,available:true,verdict:manifest.verdict??null,
    failure:failure?String(failure).slice(0,12000):null};
  if(script==='scripts/player-startup-smoke.mjs'){
    result.startup={
      renderer:manifest.renderer||manifest.runnerWebglPreflight?.renderer||null,
      totalMs:manifest.totalMs??null,helperReadyMs:manifest.helperReadyMs??null,
      firstAttemptMs:manifest.firstAttemptMs??null,
      modelReady:manifest.finalState?.modelReady??manifest.initialState?.modelReady??null,
      realPlayerMeshCount:manifest.finalState?.realPlayerMeshCount??manifest.initialState?.realPlayerMeshCount??null,
      finalState:pickFields(manifest.finalState,['modelReady','realPlayerMeshCount','fallbackVisible','loading','error','failure']),
      startupTimeout:pickFields(manifest.startupTimeoutDiagnostics,['bodyClass','bootFailed','booting','progress','loadingText','loadingHelp','recorder','scene','fauna']),
      startupPresentation:pickFields(manifest.startupPresentationDiagnostic,['bodyClass','loadingHelp','booting','bootFailed','runnerContextLost','contextEvents','contextAttributes','drawingBuffer','engineUsesRunnerContext','engineContextLost','canvas','player','worldUpdateCount']),
      glbFailures:Array.isArray(manifest.glbFailures)?manifest.glbFailures.slice(0,12):[],
      pageErrors:Array.isArray(manifest.pageErrors)?manifest.pageErrors.slice(0,12).map(value=>String(value).slice(0,1200)):[]
    };
  }else if(script==='scripts/texture-readiness-smoke.mjs'){
    result.texture={counts:manifest.textureDiagnostics?.counts||null,
      scanScheduling:manifest.textureDiagnostics?.scanScheduling||null,
      usageCoverage:manifest.textureDiagnostics?.usageCoverage||null,
      cameraVerification:manifest.cameraVerification||null,
      pendingTextures:(manifest.textureDiagnostics?.pendingTextures||[]).length};
  }else if(script==='scripts/coastal-structure-grounding-smoke.mjs'){
    result.grounding={summary:manifest.summary||null,errors:manifest.errors||null};
  }else if(script==='scripts/coastal-reference.mjs'){
    result.coastal={captureCount:manifest.captures?.length??null,
      atmosphereCaptureCount:manifest.atmosphereCaptures?.length??null};
  }else if(script==='scripts/custom-scene-capture.mjs'){
    result.scene={build:manifest.build||null,islandCount:manifest.islands?.length??null,
      captureCount:manifest.captures?.length??null,failureCount:manifest.failures?.length??null};
  }else if(script==='scripts/fauna-visual-capture.mjs'){
    result.fauna={verdict:manifest.verdict||null,animalCount:manifest.animalCount??null,
      captureCount:manifest.captureCount??null,
      failures:Array.isArray(manifest.failures)?manifest.failures.slice(0,12):[]};
  }
  return result;
}
async function publishComparisonPreviews(){
  const root=path.resolve('artifacts/hrafn-before-after/previews');
  const comparisonManifest=readJson(path.resolve('artifacts/hrafn-before-after/manifest.json'))||{};
  const zones=Array.isArray(comparisonManifest.zones)?comparisonManifest.zones:[];
  const previews={};
  let published=0;
  const result={status:'failed',runId:STATUS_RUN_ID||null,branch:STATUS_BRANCH,zones:0,assets:0,previews,error:null};
  if(!STATUS_TOKEN&&process.env.INSPECTOR_DEFER_STATUS_PUBLISH==='1'){
    result.status='pending-publication';
    result.deferred=true;
    result.zones=zones.length;
    result.reason='Las capturas verificadas se guardarán automáticamente en el historial del Centro de Inspección al finalizar este paso.';
    return result;
  }
  try{
    if(!STATUS_TOKEN||!STATUS_REPOSITORY||!STATUS_RUN_ID)throw new Error('No hay credenciales de GitHub para guardar las capturas en el historial.');
    if(comparisonManifest.failure)throw new Error('La captura A/B terminó con errores: '+String(comparisonManifest.failure).slice(0,260));
    if(!comparisonManifest.finishedAt)throw new Error('La captura A/B no tiene una fecha de finalización válida.');
    if(!zones.length)throw new Error('La captura A/B no contiene ninguna zona.');
    const expected=Number(comparisonManifest.capturePlan?.framesPerBuild);
    const beforeCount=(comparisonManifest.builds?.before?.captures||[]).filter(item=>item.cameraVerified===true).length;
    const afterCount=(comparisonManifest.builds?.after?.captures||[]).filter(item=>item.cameraVerified===true).length;
    if(!Number.isInteger(expected)||expected<1||beforeCount!==expected||afterCount!==expected){
      throw new Error('Capturas incompletas: antes '+beforeCount+'/'+(expected||'?')+' · después '+afterCount+'/'+(expected||'?')+'.');
    }
    const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+STATUS_TOKEN,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'};
    const phases=Array.isArray(comparisonManifest.phases)?comparisonManifest.phases:[];
    for(const zone of zones){
      const zoneId=String(zone.id||'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,48);
      if(!zoneId)throw new Error('Se encontró una zona sin identificador.');
      const rows=Array.isArray(zone.phases)?zone.phases:[];
      const fullResolution=zone.phasePreviews||{};
      previews[zoneId]={label:zone.label||zoneId,islandIndex:zone.islandIndex??null,before:{},after:{},difference:{},sandDifference:{},sandMask:{}};
      for(const phase of phases){
        const phaseId=String(phase.id||'');
        const row=rows.find(item=>item.id===phaseId);
        if(!row?.before?.cameraVerified||!row?.after?.cameraVerified)throw new Error('Cámara no verificada en '+zoneId+'/'+phaseId+'.');
        for(const kind of ['before','after','difference','sandDifference','sandMask']){
          const filename=fullResolution[kind]?.[phaseId];
          if(typeof filename!=='string'||path.basename(filename)!==filename)throw new Error('Falta el nombre de la imagen de resolución completa: '+zoneId+'/'+phaseId+'/'+kind);
          const file=path.join(root,filename);
          if(!fs.existsSync(file))throw new Error('No existe la captura que se debe guardar: '+filename);
          const bytes=fs.readFileSync(file);
          if(bytes.length<512||bytes[0]!==0xff||bytes[1]!==0xd8)throw new Error('La captura no es un JPEG válido: '+filename+' ('+bytes.length+' bytes).');
          const relative='runs/'+STATUS_RUN_ID+'/previews/'+zoneId+'/'+phaseId+'-'+kind+'.jpg';
          const endpoint='https://api.github.com/repos/'+STATUS_REPOSITORY+'/contents/'+relative;
          const existing=await fetch(endpoint+'?ref='+encodeURIComponent(STATUS_BRANCH),{headers,cache:'no-store'});
          const payload={message:'Save full-resolution '+zoneId+' '+phaseId+' '+kind+' capture for run '+STATUS_RUN_ID,content:bytes.toString('base64'),branch:STATUS_BRANCH};
          if(existing.ok){const previous=await existing.json();if(previous.sha)payload.sha=previous.sha;}
          else if(existing.status!==404)throw new Error('No se pudo comprobar el historial para '+relative+': HTTP '+existing.status);
          const response=await fetch(endpoint,{method:'PUT',headers,body:JSON.stringify(payload)});
          if(!response.ok)throw new Error('GitHub no guardó '+relative+': HTTP '+response.status+' '+(await response.text()).slice(0,350));
          const saved=await response.json();
          if(!saved.content?.sha&&!saved.commit?.sha)throw new Error('GitHub no confirmó el archivo guardado: '+relative);
          previews[zoneId][kind][phaseId]='https://raw.githubusercontent.com/'+STATUS_REPOSITORY+'/'+STATUS_BRANCH+'/'+relative;
          published++;
        }
      }
      previews[zoneId].phases=rows.map(phase=>({id:phase.id,hour:phase.hour,comparison:phase.comparison||null}));
    }
    result.status='published';
    result.zones=Object.keys(previews).length;
    result.assets=published;
    result.previews=previews;
    result.publishedAt=new Date().toISOString();
    result.assetMode='full-resolution-per-zone-per-hour';
    result.assetKinds=['before','after','difference','sandDifference','sandMask'];
    console.log('[INSPECTOR_PREVIEWS_PUBLISHED] '+JSON.stringify({runId:STATUS_RUN_ID,zones:result.zones,assets:published,status:result.status,assetMode:result.assetMode}));
  }catch(error){
    result.zones=Object.keys(previews).length;
    result.assets=published;
    result.previews=previews;
    result.error=String(error?.message||error);
    console.error('[INSPECTOR_PREVIEW_PUBLISH_FAILED] '+JSON.stringify(result));
  }
  return result;
}
function signalChildProcessTree(child,signal){
  if(process.platform!=='win32'&&Number.isInteger(child?.pid)){
    try{process.kill(-child.pid,signal);return true;}
    catch(error){if(error?.code!=='ESRCH')throw error;}
  }
  try{return !!child?.kill(signal);}catch{return false;}
}
function runNodePhase(name,script,env={},timeoutMs=25*60*1000){
  return new Promise(resolve=>{
    const row={name,script,startedAt:new Date().toISOString(),status:'running',durationMs:null,exitCode:null,error:null};
    phases.push(row);
    const skipReason=phaseSkipReason(name);
    if(skipReason){Object.assign(row,{status:'skipped',finishedAt:new Date().toISOString(),durationMs:0,error:skipReason});writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,visualCapturesSkipped:SKIP_VISUAL_CAPTURES,phases,finishedAt:null});console.log('[UNIFIED_INSPECTOR] SKIP '+name+' — '+skipReason);return resolve(row);}
    writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,phases,finishedAt:null});
    console.log('\\n[UNIFIED_INSPECTOR] START '+name+' — '+script);
    const phaseStarted=Date.now();
    let child;
    try{child=spawn(process.execPath,[script],{cwd:ROOT,env:{...process.env,...env},stdio:'inherit',detached:process.platform!=='win32'});}
    catch(error){row.status='failed';row.error=String(error?.stack||error);row.durationMs=Date.now()-phaseStarted;writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,phases,finishedAt:null});return resolve(row);}
    let settled=false,timedOut=false,timer=null,forceTimer=null,finalTimer=null;
    const timeoutMessage='Exceeded phase timeout of '+timeoutMs+' ms.';
    const finish=(status,code,error=null)=>{
      if(settled)return;settled=true;
      clearTimeout(timer);clearTimeout(forceTimer);clearTimeout(finalTimer);
      let detail=error;
      if(status!=='passed'){
        const diagnostic=phaseDiagnostic(script);
        if(diagnostic){row.diagnostic=diagnostic;if(diagnostic.failure)detail=diagnostic.failure;}
      }
      Object.assign(row,{status,exitCode:code,error:detail,finishedAt:new Date().toISOString(),durationMs:Date.now()-phaseStarted});
      writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,phases,finishedAt:null});
      console.log('[UNIFIED_INSPECTOR] END '+name+' — '+status+' ('+row.durationMs+' ms)');
      resolve(row);
    };
    timer=setTimeout(()=>{
      timedOut=true;
      console.error('[UNIFIED_INSPECTOR] TIMEOUT '+name+' — sending SIGTERM to its process tree.');
      try{signalChildProcessTree(child,'SIGTERM');}
      catch(error){finish('timed_out',null,timeoutMessage+' SIGTERM failed: '+String(error?.message||error));return;}
      forceTimer=setTimeout(()=>{
        console.error('[UNIFIED_INSPECTOR] FORCE STOP '+name+' — sending SIGKILL.');
        try{signalChildProcessTree(child,'SIGKILL');}catch(_){}
        finalTimer=setTimeout(()=>finish('timed_out',null,timeoutMessage+' The child did not close after SIGKILL.'),2000);
      },5000);
    },timeoutMs);
    child.once('error',error=>finish(timedOut?'timed_out':'failed',null,timedOut?timeoutMessage+' '+String(error?.stack||error):String(error?.stack||error)));
    // `close` can be delayed by inherited stdio held open by orphaned browser/worker
    // descendants. Settle on the direct child `exit` event and clean its process group.
    child.once('exit',(code,signal)=>{
      if(timedOut)return; // The timeout path still SIGKILLs the whole group before settling.
      try{signalChildProcessTree(child,'SIGTERM');}catch(_){}
      finish(code===0?'passed':'failed',code,code===0?null:'exit='+code+' signal='+(signal||'none'));
    });
  });
}
function runPythonPhase(name,script,arg,timeoutMs=5*60*1000){
  return new Promise(resolve=>{
    const row={name,script,startedAt:new Date().toISOString(),status:'running',durationMs:null,exitCode:null,error:null};
    phases.push(row);
    const skipReason=phaseSkipReason(name);
    if(skipReason){Object.assign(row,{status:'skipped',finishedAt:new Date().toISOString(),durationMs:0,error:skipReason});writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,visualCapturesSkipped:SKIP_VISUAL_CAPTURES,phases,finishedAt:null});console.log('[UNIFIED_INSPECTOR] SKIP '+name+' — '+skipReason);return resolve(row);}
    const phaseStarted=Date.now();
    let child;
    try{child=spawn(process.env.PYTHON||'python3',[script,arg],{cwd:ROOT,env:process.env,stdio:'inherit',detached:process.platform!=='win32'});}
    catch(error){row.status='failed';row.error=String(error?.stack||error);row.durationMs=Date.now()-phaseStarted;row.finishedAt=new Date().toISOString();writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,phases,finishedAt:null});return resolve(row);}
    let settled=false,timedOut=false,timer=null,forceTimer=null,finalTimer=null;
    const finish=(status,code,error=null)=>{
      if(settled)return;settled=true;
      clearTimeout(timer);clearTimeout(forceTimer);clearTimeout(finalTimer);
      Object.assign(row,{status,exitCode:code,error,finishedAt:new Date().toISOString(),durationMs:Date.now()-phaseStarted});
      writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,phases,finishedAt:null});
      resolve(row);
    };
    timer=setTimeout(()=>{
      timedOut=true;
      console.error('[UNIFIED_INSPECTOR] TIMEOUT '+name+' — sending SIGTERM to its process tree.');
      try{signalChildProcessTree(child,'SIGTERM');}catch(_){}
      forceTimer=setTimeout(()=>{
        console.error('[UNIFIED_INSPECTOR] FORCE STOP '+name+' — sending SIGKILL.');
        try{signalChildProcessTree(child,'SIGKILL');}catch(_){}
        finalTimer=setTimeout(()=>finish('timed_out',null,'Python report timeout; child tree did not close after SIGKILL.'),2000);
      },5000);
    },timeoutMs);
    child.once('error',error=>finish('failed',null,String(error?.stack||error)));
    // Do not wait for `close`: descendants can keep inherited stdio alive after Python exits.
    child.once('exit',(code,signal)=>{
      if(timedOut)return;
      try{signalChildProcessTree(child,'SIGTERM');}catch(_){}
      finish(code===0?'passed':'failed',code,code===0?null:'exit='+code+' signal='+(signal||'none'));
    });
  });
}
function summaryFrom(file,selector){
  try{return selector(JSON.parse(fs.readFileSync(path.join(ROOT,file),'utf8')));}catch{return null;}
}

async function main(){
  fs.mkdirSync(OUT,{recursive:true});
  const common={PLAYER_TEST_URL:BASE_URL,CAPTURE_TEST_URL:BASE_URL,STRUCTURE_TEST_URL:BASE_URL,COASTAL_TEST_URL:BASE_URL};
  // Priorizar la evidencia que pide esta candidata: capturar ANTES/DESPUÉS
  // nada más arrancar el Inspector, antes de diagnósticos secundarios que pueden tardar horas.
  // La inspección general continúa después; no se elimina ninguna prueba ni se reduce calidad.
  const captureScope=process.env.HRAFN_CAPTURE_SCOPE||'full';
  const capturePhaseTimeoutMs=captureScope==='island-coast-smoke-4'?25*60*1000:
    captureScope==='island-coast-closeup-24'?60*60*1000:90*60*1000;
  if(ISOLATED_COAST_DIAGNOSTIC){
    const reason='Se ejecuta únicamente el aislamiento de costa para identificar qué capa dibuja la línea negra.';
    for(const [name,script] of [
      ['Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias','scripts/hrafn-before-after.mjs'],
      ['Informe visual ANTES/DESPUÉS y mapas de diferencias','scripts/create_hrafn_ab_report.py']
    ]){
      const now=new Date().toISOString();
      phases.push({name,script,startedAt:now,finishedAt:now,status:'skipped',durationMs:0,exitCode:null,error:reason});
    }
  }else{
    await runNodePhase('Comparación gráfica móvil S26 Ultra ANTES/DESPUÉS + FPS — cuatro fases horarias','scripts/hrafn-before-after.mjs',{
      HRAFN_BEFORE_URL,HRAFN_AFTER_URL,
      HRAFN_COMPARE_OUT:'artifacts/hrafn-before-after',
      HRAFN_CAPTURE_SEED:process.env.CAPTURE_SEED||'20261110',
      HRAFN_CAPTURE_SCOPE:captureScope,
      HRAFN_CAPTURE_CAMERA_PLAN_FILE:process.env.HRAFN_CAPTURE_CAMERA_PLAN_FILE||''
    },capturePhaseTimeoutMs);
    await runPythonPhase('Informe visual ANTES/DESPUÉS y mapas de diferencias','scripts/create_hrafn_ab_report.py','artifacts/hrafn-before-after');
  }

  await runNodePhase('Arranque del juego y modelo vikingo real','scripts/player-startup-smoke.mjs',common,20*60*1000);
  await runNodePhase('Texturas, carga y preparación de cámara','scripts/texture-readiness-smoke.mjs',{...common,CAPTURE_PLAN_JSON:PLAN,CAPTURE_TEXTURE_TIMEOUT_MS:'30000',CAPTURE_TEXTURE_SCAN_BUDGET_MS:'90000',CAPTURE_CANVAS_TIMEOUT_MS:'15000',CAPTURE_CDP_TIMEOUT_MS:'8000',CAPTURE_SKIP_TEXTURE_SCREENSHOT:'1'},10*60*1000);
  await runNodePhase('Cimentación, estructuras y simulación de reparación en entorno desechable','scripts/coastal-structure-grounding-smoke.mjs',common,15*60*1000);
  await runNodePhase('Referencias costeras, agua, visibilidad y capturas de entorno','scripts/coastal-reference.mjs',common,35*60*1000);
  await runNodePhase('Inventario completo, identidades y cámaras desde el agua','scripts/custom-scene-capture.mjs',{...common,CAPTURE_PLAN_JSON:PLAN},70*60*1000);
  await runNodePhase('Capturas visuales y diagnóstico de fauna terrestre','scripts/fauna-visual-capture.mjs',common,20*60*1000);
  await runPythonPhase('Lámina e informe visual de fauna','scripts/create_fauna_contact_sheet.py','artifacts/fauna-visual-captures');
  // These two report builders read separate artifact folders, so they can safely run together.
  await Promise.all([
    runPythonPhase('Informe visual unificado de estructuras','scripts/create_scene_capture_contact_sheet.py','artifacts/custom-scene-captures'),
    runPythonPhase('Lámina de referencias costeras','scripts/create_coastal_contact_sheet.py','artifacts/coastal-reference')
  ]);


  let comparisonPreviewPersistence={status:'not-required',zones:0,assets:0,previews:{}};
  if(INSPECTOR_LEVEL==='deep'&&!SKIP_VISUAL_CAPTURES){
    comparisonPreviewPersistence=await publishComparisonPreviews();
    if(comparisonPreviewPersistence.status==='failed'){
      phases.push({name:'Guardar capturas en el historial del Inspector',script:'GitHub Contents API',startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),status:'failed',durationMs:0,exitCode:1,error:comparisonPreviewPersistence.error||'No se confirmó el guardado de las capturas.'});
      writeJson(path.join(OUT,'manifest.json'),{schema:1,startedAt,level:INSPECTOR_LEVEL,phases,finishedAt:null});
    }
  } else {
    comparisonPreviewPersistence.reason=SKIP_VISUAL_CAPTURES?'La captura visual se omitió en esta ejecución.':'La comparación A/B solo se genera en el nivel Profundo.';
  }
  const comparisonPreviews=comparisonPreviewPersistence.previews||{};
  const custom=summaryFrom('artifacts/custom-scene-captures/manifest.json',m=>({
    build:m.build,islands:m.islands||[],counts:m.auditSummary,structures:m.initialPhysicalAudit?.structuralCandidates||[],
    inspectionErrors:m.initialPhysicalAudit?.errors||{},shots:{planned:m.expandedShotCount,captured:m.captures?.length,failed:m.failures?.length},
    zones:m.zoneInspections,readiness:m.readiness,textures:m.initialPhysicalAudit?.textures,water:m.initialPhysicalAudit?.water,environment:m.initialPhysicalAudit?.environment
  }));
  const fauna=summaryFrom('artifacts/fauna-visual-captures/fauna-visual-summary.json',m=>({
    verdict:m.verdict,animalCount:m.animalCount,captureCount:m.captureCount,warnings:m.warnings||[],failures:m.failures||[],
    animals:(m.animals||[]).map(a=>({id:a.id,kind:a.kind,role:a.role,bounds:a.bounds,meshCount:a.meshCount,visibleMeshCount:a.visibleMeshCount,skinnedVertices:a.skinnedVertices,boneCount:a.boneCount,flightRig:a.flightRig||null,textures:a.textures?.length,animationGroups:a.animationGroups?.length}))
  }));
  const texture=summaryFrom('artifacts/texture-readiness-smoke/manifest.json',m=>({verdict:m.verdict,readiness:m.readiness,textureDiagnostics:m.textureDiagnostics,cameraVerification:m.cameraVerification,actualCamera:m.actualCamera,failure:m.failure}));
  const grounding=summaryFrom('artifacts/structure-grounding/manifest.json',m=>({verdict:m.verdict,summary:m.summary,habitableStructures:m.habitableStructures||[],settlementHouses:m.settlementHouses||[],settlementCamps:m.settlementCamps||[],garrisons:m.garrisons||[],offshoreAudit:m.offshoreAudit||null,outerLandmarks:m.outerLandmarks||[],rocks:m.rocks||[],failure:m.failure}));
  const coastal=summaryFrom('artifacts/coastal-reference/manifest.json',m=>({captureCount:m.captures?.length,atmosphereAudit:m.atmosphereAudit,atmosphereCaptureCount:m.atmosphereCaptures?.length,structureVisibility:m.structureVisibility?.length,failure:m.failure}));
  const player=summaryFrom('artifacts/player-startup/manifest.json',m=>({modelReady:m.finalState?.modelReady,realPlayerMeshCount:m.finalState?.realPlayerMeshCount,failure:m.failure,npcVisualDiagnostics:m.npcVisualDiagnostics||null,visualActorAcceptance:m.visualActorAcceptance||null,warriorGameCameraCapture:m.visualActorAcceptance?.warriorGameCameraCapture||null}));
  const beforeAfter=summaryFrom('artifacts/hrafn-before-after/manifest.json',m=>({
    method:m.method,seed:m.captureSeed,deviceProfile:m.deviceProfile,renderer:m.renderer,
    capturePlan:m.capturePlan||null,
    builds:Object.fromEntries(['before','after'].map(label=>{const build=m.builds?.[label]||{};return [label,{build:build.build||null,revision:build.revision||null,buildIdentity:build.buildIdentity||null,performance:build.performance||null,captureCount:build.captures?.length||0}];})),
    buildIdentityCheck:m.buildIdentityCheck||null,
    phases:m.phases?.map(p=>({id:p.id,hour:p.hour,capturedZones:p.capturedZones||0})),
    zones:(m.zones||[]).map(zone=>({id:zone.id,label:zone.label,islandIndex:zone.islandIndex,phases:zone.phases||[]})),
    previews:comparisonPreviews,previewPersistence:comparisonPreviewPersistence,warnings:m.warnings,failure:m.failure
  }));
  const report={
    schema:1,mode:'tiered-single-entrypoint-inspection',level:INSPECTOR_LEVEL,readOnlyForMainCapture:true,visualCapturesSkipped:SKIP_VISUAL_CAPTURES,
    note:INSPECTOR_CAPTURE_ONLY==='ab-smoke'?'Validación dirigida del comparador: una zona costera, cuatro fases y comparación entre builds. La inspección general queda separada para no bloquear esta prueba inicial.':SKIP_VISUAL_CAPTURES?'Pasada temporal de compilación y auditoría de arranque: las capturas costeras, las panorámicas de escena y la comparación Hrafn se han omitido; el código de captura permanece intacto.':'Las comprobaciones de reparación se ejecutan en navegadores de prueba desechables; no modifican la partida ni los archivos publicados.',
    startedAt,finishedAt:new Date().toISOString(),durationMs:Date.now()-started,
    baseUrl:BASE_URL,phases,capturePersistence:comparisonPreviewPersistence,results:{player,texture,grounding,coastal,custom,fauna,beforeAfter},
    files:INSPECTOR_CAPTURE_ONLY==='ab-smoke' ? [
      'hrafn-before-after/manifest.json','hrafn-before-after/report.md','hrafn-before-after/before/','hrafn-before-after/after/',
      'hrafn-before-after/comparison-dawn.jpg','hrafn-before-after/comparison-noon.jpg','hrafn-before-after/comparison-dusk.jpg','hrafn-before-after/comparison-midnight.jpg',
      'hrafn-before-after/difference-dawn.png','hrafn-before-after/difference-noon.png','hrafn-before-after/difference-dusk.png','hrafn-before-after/difference-midnight.png'
    ] : [
      'player-startup/manifest.json','texture-readiness-smoke/manifest.json',
      'structure-grounding/manifest.json',
      'fauna-visual-captures/manifest.json','fauna-visual-captures/fauna-visual-summary.json',
      'fauna-visual-captures/fauna-inspection-report.md','fauna-visual-captures/fauna-contact-sheet.jpg',
      ...(SKIP_VISUAL_CAPTURES?[]:[
        'coastal-reference/manifest.json','custom-scene-captures/manifest.json',
        'custom-scene-captures/inspection-report.md','custom-scene-captures/contact-sheet.png',
        'custom-scene-captures/vision-review-index.json'
      ]),
      ...(INSPECTOR_LEVEL==='deep'&&!SKIP_VISUAL_CAPTURES?[
        'hrafn-before-after/manifest.json','hrafn-before-after/report.md',
        'hrafn-before-after/before/','hrafn-before-after/after/',
        'hrafn-before-after/comparison-dawn.jpg','hrafn-before-after/comparison-noon.jpg',
        'hrafn-before-after/comparison-dusk.jpg','hrafn-before-after/comparison-midnight.jpg',
        'hrafn-before-after/difference-dawn.png','hrafn-before-after/difference-noon.png',
        'hrafn-before-after/difference-dusk.png','hrafn-before-after/difference-midnight.png'
      ]:[])
    ]
  };
  writeJson(path.join(OUT,'manifest.json'),report);
  const lines=[
    '# EL SIN NOMBRE — Inspector único','',
    '- Una sola entrada ejecuta todas las comprobaciones y capturas.',
    '- La inspección principal del mundo es de solo lectura: no mueve, oculta ni elimina construcciones.',
    '- Las pruebas de reparación se ejecutan en un navegador de prueba independiente y desechable.',
    '- Build: **'+(custom?.build||texture?.readiness?.build||'no disponible')+'**',
    '- Duración: **'+report.durationMs+' ms**','',
    '## Resultado de cada fase','','| Fase | Estado | Duración | Código |','|---|---|---:|---:|'
  ];
  for(const row of phases)lines.push('| '+row.name+' | '+row.status+' | '+(row.durationMs??'—')+' ms | '+(row.exitCode??'—')+' |');
  lines.push('','## Fauna 3D — capturas e informe','',
    '- Animales y aves detectados: **'+(fauna?.animalCount??'no disponible')+'**',
    '- Vistas verificadas: **'+(fauna?.captureCount??0)+'**',
    '- Avisos de geometría, rig, textura o animación: **'+(fauna?.warnings?.length??0)+'**',
    '- Lámina: **artifacts/fauna-visual-captures/fauna-contact-sheet.jpg**',
    '- Informe: **artifacts/fauna-visual-captures/fauna-inspection-report.md**','',
    '| Actor | Especie | Rig | Mallas visibles/total | Vértices skin | Huesos | Texturas | Clips | Dimensiones (m) |',
    '|---|---|---|---:|---:|---:|---:|---:|---|'
  );
  for(const animal of (fauna?.animals||[])){
    const d=animal.bounds?.dimensions||{};
    const rig=animal.role==='ambient-bird'?('Vuelo '+(animal.flightRig?.partCount??'—')+'/'+(animal.flightRig?.expectedPartCount??'—')+' · '+(animal.flightRig?.animationPlaying?'activo':'detenido')):'Óseo';
    lines.push('| '+animal.id+' | '+animal.kind+' | '+rig+' | '+(animal.visibleMeshCount??'—')+'/'+(animal.meshCount??'—')+' | '+(animal.skinnedVertices??'—')+' | '+(animal.boneCount??'—')+' | '+(animal.textures??'—')+' | '+(animal.animationGroups??'—')+' | '+[d.width??'—',d.height??'—',d.depth??'—'].join(' × ')+' |');
  }
    lines.push('','## Inventario de estructuras','',
    '- Islas: **'+(custom?.counts?.islands??'no disponible')+'**',
    '- Objetos estructurales candidatos: **'+(custom?.structures?.length??'no disponible')+'**',
    '- Cabañas registradas: **'+(custom?.counts?.huts??'no disponible')+'**',
    '- Campamentos: **'+(custom?.counts?.camps??'no disponible')+'**',
    '- Guarniciones: **'+(custom?.counts?.garrisons??'no disponible')+'**',
    '- Texturas pendientes detectadas: **'+(custom?.textures?.readiness?.pendingTextures?.length??'no disponible')+'**',
    '- Cámaras: **'+(custom?.shots?.captured??0)+' / '+(custom?.shots?.planned??0)+'**',
    '- Fallos de cámara: **'+(custom?.shots?.failed??0)+'**','',
    ...(INSPECTOR_LEVEL==='deep'?[
      '## Comparación visual antes/después','',
      '- Fases capturadas: **'+(beforeAfter?.phases?.length??0)+' / 4**',
      '- Semilla compartida: **'+(beforeAfter?.seed??'no disponible')+'**',
      '- Informe: **artifacts/hrafn-before-after/report.md**',''
    ]:[]),
    '## Lista de estructuras detectadas','','| Código | ID interno | Nombre | Tipo | Isla | X | Y | Z | Mallas |',
    '|---|---:|---|---|---|---:|---:|---:|---:|'
  );
  for(const item of (custom?.structures||[])){
    const p=item.position||{};
    lines.push('| '+(item.code||'—')+' | '+(item.nativeId??item.uniqueId??'—')+' | '+String(item.name||'sin nombre').replaceAll('|','/')+' | '+(item.kind||item.structuralRole||'sin clasificar')+' | '+(item.island||'sin isla')+' | '+(p.x??'—')+' | '+(p.y??'—')+' | '+(p.z??'—')+' | '+(item.meshCount??'—')+' |');
  }
  lines.push('','## Archivos de salida','',...report.files.map(file=>'- artifacts/'+file),'',
    '## Observaciones','',
    '- Cada estructura conserva su código, nombre, ID interno si está disponible, isla, coordenadas y geometría.',
    '- Las estructuras que no se puedan clasificar quedan como candidatas pendientes; no se descartan silenciosamente.',
    '- Un resultado fallido o incompleto se conserva en el informe y en el manifiesto.'
  );
  fs.writeFileSync(path.join(OUT,'inspection-report.md'),lines.join('\n')+'\n');
  console.log('[TEXTURE_READINESS_SUMMARY] '+JSON.stringify(texture));
  const failures=phases.filter(row=>row.status!=='passed'&&row.status!=='skipped');
  console.log('\n[UNIFIED_INSPECTOR_RESULT] '+JSON.stringify({verdict:failures.length?'issues-found':'pass',passed:phases.filter(row=>row.status==='passed').length,skipped:phases.filter(row=>row.status==='skipped').length,failed:failures.length,structures:custom?.structures?.length??null,captures:custom?.shots??null}));
  await progressQueue;
  if(failures.length)process.exitCode=2;
}
main().catch(error=>{console.error('[UNIFIED_INSPECTOR_FATAL]',error);process.exitCode=1;});
