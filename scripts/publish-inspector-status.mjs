#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT=process.cwd();
const RUN_ID=process.env.GITHUB_RUN_ID||'';
const REPOSITORY=process.env.GITHUB_REPOSITORY||'';
const TOKEN=process.env.INSPECTOR_GITHUB_TOKEN||'';
const BRANCH=process.env.INSPECTOR_STATUS_BRANCH||'inspector-status';
const API='https://api.github.com/repos/'+REPOSITORY+'/contents/';
const HEADERS={
  Accept:'application/vnd.github+json',
  Authorization:'Bearer '+TOKEN,
  'X-GitHub-Api-Version':'2022-11-28',
  'Content-Type':'application/json'
};

function readJson(file){
  try{return JSON.parse(fs.readFileSync(file,'utf8'));}catch{return null;}
}

async function readPublishedJson(relativePath){
  const response=await fetch(API+relativePath+'?ref='+encodeURIComponent(BRANCH),{headers:HEADERS,cache:'no-store'});
  if(response.status===404)return null;
  if(!response.ok)throw new Error('No se pudo leer '+relativePath+' desde el historial: HTTP '+response.status);
  const payload=await response.json();
  if(typeof payload.content!=='string')return null;
  return JSON.parse(Buffer.from(payload.content.replace(/\s/g,''),'base64').toString('utf8'));
}

async function putFile(relativePath,bytes,message){
  const endpoint=API+relativePath;
  const content=Buffer.from(bytes).toString('base64');
  const maxAttempts=24;
  for(let attempt=1;attempt<=maxAttempts;attempt++){
    const existing=await fetch(endpoint+'?ref='+encodeURIComponent(BRANCH),{headers:HEADERS,cache:'no-store'});
    const payload={message,content,branch:BRANCH};
    if(existing.ok){
      const previous=await existing.json();
      if(previous.sha)payload.sha=previous.sha;
    }else if(existing.status!==404){
      const detail=(await existing.text()).slice(0,500);
      if([409,502,503,504].includes(existing.status)&&attempt<maxAttempts){
        const waitMs=Math.min(100+Math.floor(Math.random()*700)+200*attempt*attempt,6000);
        console.warn('[INSPECTOR_STATUS_READ_RETRY] '+JSON.stringify({path:relativePath,attempt,status:existing.status,waitMs}));
        await new Promise(resolve=>setTimeout(resolve,waitMs));
        continue;
      }
      throw new Error('No se pudo consultar '+relativePath+': HTTP '+existing.status+' '+detail);
    }
    const response=await fetch(endpoint,{method:'PUT',headers:HEADERS,body:JSON.stringify(payload)});
    if(response.ok){
      const saved=await response.json();
      if(!saved.content?.sha&&!saved.commit?.sha){
        throw new Error('GitHub no confirmó el guardado de '+relativePath+'.');
      }
      return saved.content?.sha||saved.commit?.sha;
    }
    const detail=(await response.text()).slice(0,500);
    if([409,502,503,504].includes(response.status)&&attempt<maxAttempts){
      const waitMs=Math.min(100+Math.floor(Math.random()*700)+200*attempt*attempt,6000);
      console.warn('[INSPECTOR_STATUS_WRITE_RETRY] '+JSON.stringify({path:relativePath,attempt,status:response.status,waitMs}));
      await new Promise(resolve=>setTimeout(resolve,waitMs));
      continue;
    }
    throw new Error('GitHub no guardó '+relativePath+': HTTP '+response.status+' '+detail);
  }
  throw new Error('Se agotaron los reintentos para '+relativePath+'.');
}

async function publishPartialComparisonPreviews(manifest,comparison){
  const result={status:'failed',runId:RUN_ID,branch:BRANCH,historyPath:'runs/'+RUN_ID+'/previews/',historyUrl:'https://github.com/'+REPOSITORY+'/tree/'+BRANCH+'/runs/'+RUN_ID+'/previews',historyMode:'automatic-trusted-branch-publication',zones:0,assets:0,previews:{},partial:true,completeness:'partial',complete:false,error:null};
  try{
    const root=path.resolve('artifacts/hrafn-before-after');
    const zones=Array.isArray(comparison.zones)?comparison.zones:[];
    if(!zones.length)throw new Error('No hay zonas registradas en el manifiesto A/B parcial.');
    const publishedByZone={};
    const errors=[];
    for(const zone of zones){
      const zoneId=String(zone.id||'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,48);
      if(!zoneId)continue;
      const rows=Array.isArray(zone.phases)?zone.phases:[];
      const preview={label:zone.label||zoneId,islandIndex:zone.islandIndex??null,before:{},after:{},difference:{}};
      for(const row of rows){
        const phaseId=String(row.id||'');
        if(!/^[a-zA-Z0-9_-]+$/.test(phaseId))continue;
        // A single valid side is still preserved in history. The gallery enables the
        // slider only when both sides of that phase are present and camera-verified.
        for(const kind of ['before','after']){
          const capture=row[kind];
          if(!capture||capture.cameraVerified!==true||typeof capture.file!=='string')continue;
          try{
            if(path.isAbsolute(capture.file)||capture.file.split(/[\\/]+/).includes('..'))throw new Error('ruta no válida');
            const imagePath=path.resolve(root,capture.file);
            if(!imagePath.startsWith(root+path.sep)||!fs.existsSync(imagePath))throw new Error('archivo no encontrado');
            const bytes=fs.readFileSync(imagePath);
            if(bytes.length<10000||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new Error('PNG inválido');
            const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
            if(width!==Number(capture.width)||height!==Number(capture.height))throw new Error('resolución incorrecta');
            const digest=createHash('sha256').update(bytes).digest('hex');
            if(capture.sha256&&digest!==capture.sha256)throw new Error('SHA-256 incorrecto');
            const relative='runs/'+RUN_ID+'/previews/'+zoneId+'/'+phaseId+'-'+kind+'.png';
            await putFile(relative,bytes,'Preserve verified partial '+zoneId+' '+phaseId+' '+kind+' PNG for run '+RUN_ID);
            preview[kind][phaseId]='https://raw.githubusercontent.com/'+REPOSITORY+'/'+BRANCH+'/'+relative;
            result.assets++;
          }catch(error){
            errors.push(zoneId+'/'+phaseId+'/'+kind+': '+String(error?.message||error));
          }
        }
      }
      preview.phases=rows.map(row=>({id:row.id,hour:row.hour,comparison:row.comparison||null}));
      if(Object.keys(preview.before).length||Object.keys(preview.after).length)publishedByZone[zoneId]=preview;
    }
    result.previews=publishedByZone;
    result.zones=Object.keys(publishedByZone).length;
    if(result.assets===0)throw new Error(errors.join('; ')||'No hay PNG parciales verificados que se puedan publicar.');
    result.publishedAt=new Date().toISOString();
    result.assetMode='verified-original-png-partial';
    result.incompleteReason=String(comparison.failure||manifest.failure||'La inspección A/B terminó antes de completar todas las fases.');
    result.error=errors.length?errors.join('; '):null;
    result.status='published';
    console.log('[INSPECTOR_PARTIAL_PREVIEWS_PUBLISHED] '+JSON.stringify({runId:RUN_ID,zones:result.zones,assets:result.assets,status:result.status,complete:false}));
  }catch(error){
    result.error=String(error?.message||error);
    console.error('[INSPECTOR_PARTIAL_PREVIEW_PUBLISH_FAILED] '+JSON.stringify(result));
  }
  return result;
}

async function publishComparisonPreviews(manifest){
  const result={status:'not-required',runId:RUN_ID,branch:BRANCH,historyPath:'runs/'+RUN_ID+'/previews/',historyUrl:'https://github.com/'+REPOSITORY+'/tree/'+BRANCH+'/runs/'+RUN_ID+'/previews',zones:0,assets:0,previews:{},error:null,complete:true,completeness:'complete'};
  if(manifest.level!=='deep'||manifest.visualCapturesSkipped===true)return result;

  const comparison=readJson(path.resolve('artifacts/hrafn-before-after/manifest.json'))||{};
  const zones=Array.isArray(comparison.zones)?comparison.zones:[];
  const expected=Number(comparison.capturePlan?.framesPerBuild);
  const beforeCount=(comparison.builds?.before?.captures||[]).filter(item=>item.cameraVerified===true).length;
  const afterCount=(comparison.builds?.after?.captures||[]).filter(item=>item.cameraVerified===true).length;
  const captureSetComplete=Number.isInteger(expected)&&expected>0&&zones.length>0&&
    beforeCount===expected&&afterCount===expected&&!comparison.failure&&!!comparison.finishedAt;
  if(!captureSetComplete)return publishPartialComparisonPreviews(manifest,comparison);

  result.status='failed';
  try{
    const root=path.resolve('artifacts/hrafn-before-after/previews');
    if(!zones.length)throw new Error('La captura A/B no contiene ninguna zona.');
    const previews={};
    let published=0;
    const phases=Array.isArray(comparison.phases)?comparison.phases:[];
    for(const zone of zones){
      const zoneId=String(zone.id||'').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,48);
      if(!zoneId)throw new Error('Se encontró una zona sin identificador.');
      const rows=Array.isArray(zone.phases)?zone.phases:[];
      const fullResolution=zone.phasePreviews||{};
      previews[zoneId]={label:zone.label||zoneId,islandIndex:zone.islandIndex??null,before:{},after:{},difference:{}};
      for(const phase of phases){
        const phaseId=String(phase.id||'');
        if(!/^[a-zA-Z0-9_-]+$/.test(phaseId))throw new Error('Identificador de fase no válido.');
        const row=rows.find(item=>item.id===phaseId);
        if(!row?.before?.cameraVerified||!row?.after?.cameraVerified)throw new Error('Cámara no verificada en '+zoneId+'/'+phaseId+'.');
        for(const kind of ['before','after','difference']){
          const filename=fullResolution[kind]?.[phaseId];
          if(typeof filename!=='string'||path.basename(filename)!==filename)throw new Error('Falta el nombre de la imagen de resolución completa: '+zoneId+'/'+phaseId+'/'+kind);
          const imagePath=path.join(root,filename);
          if(!fs.existsSync(imagePath))throw new Error('No existe la captura que se debe guardar: '+filename);
          const bytes=fs.readFileSync(imagePath);
          if(bytes.length<512||bytes[0]!==0xff||bytes[1]!==0xd8)throw new Error('La captura no es un JPEG válido: '+filename+' ('+bytes.length+' bytes).');
          const relative='runs/'+RUN_ID+'/previews/'+zoneId+'/'+phaseId+'-'+kind+'.jpg';
          await putFile(relative,bytes,'Save verified '+zoneId+' '+phaseId+' '+kind+' capture for run '+RUN_ID);
          previews[zoneId][kind][phaseId]='https://raw.githubusercontent.com/'+REPOSITORY+'/'+BRANCH+'/'+relative;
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
    result.complete=true;
    console.log('[INSPECTOR_PREVIEWS_PUBLISHED] '+JSON.stringify({runId:RUN_ID,zones:result.zones,assets:published,status:result.status}));
  }catch(error){
    const fullResolutionError=String(error?.message||error);
    console.error('[INSPECTOR_FULL_PREVIEW_PUBLISH_FAILED] '+JSON.stringify({
      runId:RUN_ID,zones:zones.length,assets:result.assets,error:fullResolutionError
    }));
    const partial=await publishPartialComparisonPreviews(manifest,comparison);
    if(partial.status==='published')return partial;
    result.error=fullResolutionError+(partial.error?'; partial fallback: '+partial.error:'');
    console.error('[INSPECTOR_PREVIEW_PUBLISH_FAILED] '+JSON.stringify(result));
  }
  return result;
}


async function publishCoastalDiagnosticCaptures(){
  const sourcePath=path.resolve('artifacts/coastal-reference/manifest.json');
  const source=readJson(sourcePath);
  const indexPath='runs/'+RUN_ID+'-coastal.json';
  const historyPath='runs/'+RUN_ID+'/coastal-diagnostics/';
  const result={status:'not-available',runId:RUN_ID,branch:BRANCH,indexPath,indexUrl:null,historyPath,historyUrl:'https://github.com/'+REPOSITORY+'/tree/'+BRANCH+'/'+historyPath,expected:72,recorded:0,assets:0,complete:false,failures:[]};
  if(!source){
    result.reason='No se generó el manifiesto de referencias costeras en esta ejecución.';
    return result;
  }
  const root=path.resolve('artifacts/coastal-reference');
  const rows=Array.isArray(source.diagnosticCaptures)?source.diagnosticCaptures:[];
  result.recorded=rows.length;
  const published=[];
  for(const row of rows){
    if(!row||row.captured===false||typeof row.file!=='string'||!row.file){
      result.failures.push({camera:row?.camera||null,variant:row?.variant||null,error:row?.captureError||'La captura no tiene un PNG guardado.'});
      continue;
    }
    const filename=String(row.file);
    if(path.basename(filename)!==filename||!filename.toLowerCase().endsWith('.png')){
      result.failures.push({camera:row.camera||null,variant:row.variant||null,error:'Nombre de archivo PNG no válido.'});
      continue;
    }
    const imagePath=path.resolve(root,filename);
    if(!imagePath.startsWith(root+path.sep)||!fs.existsSync(imagePath)){
      result.failures.push({camera:row.camera||null,variant:row.variant||null,error:'No existe el PNG local '+filename});
      continue;
    }
    const bytes=fs.readFileSync(imagePath);
    if(bytes.length<1000||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'){
      result.failures.push({camera:row.camera||null,variant:row.variant||null,error:'El archivo no supera la validación PNG: '+filename});
      continue;
    }
    const camera=String(row.camera||'unknown').replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,48);
    const relative=historyPath+camera+'/'+filename;
    await putFile(relative,bytes,'Preserve coastal diagnostic '+camera+'/'+filename+' for Inspector run '+RUN_ID);
    const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
    const sha256=createHash('sha256').update(bytes).digest('hex');
    const hasVerifiedCaptureState=row.stateVerified===true || (row.stateVerified!==false && row.captured===true && !row.validationError && (row.variant==='baseline' || (!!row.variantState && !!row.restoredVariantState)));
    const stateVerified=hasVerifiedCaptureState && !row.validationError;
    published.push({
      file:filename,camera:row.camera||'unknown',variant:row.variant||'unknown',
      disabledSource:row.disabledSource||null,
      cameraHeightMeters:row.camera==='shoreline-macro' ? 0.55 : null,
      timeSeconds:row.timeSeconds??37,tide:row.tide||'natural',
      width,height,bytes:bytes.length,sha256,
      url:'https://raw.githubusercontent.com/'+REPOSITORY+'/'+BRANCH+'/'+relative,
      stateVerified,
      captureMode:row.captureMode||'isolated-variant',
      validationError:row.validationError||null
    });
  }
  const cameraOrder=['shore-1m','shoreline-eye','shoreline-macro','lod-90m'];
  const cameras=cameraOrder.map(id=>({
    id,label:id==='shoreline-macro'?'Macro a 55 cm':id==='shoreline-eye'?'Línea de costa a ras de vista':id==='shore-1m'?'Orilla a 1 m':'LOD a 90 m',
    heightMeters:id==='shoreline-macro' ? 0.55 : null,
    captures:published.filter(item=>item.camera===id).length
  }));
  const diagnosticValidationFailures=Array.isArray(source.diagnosticValidationFailures)?source.diagnosticValidationFailures:[];
  const atmosphereFailures=Array.isArray(source.atmosphereFailures)?source.atmosphereFailures:[];
  const pngsComplete=published.length===72&&published.every(item=>item.stateVerified)&&result.failures.length===0;
  const checksComplete=diagnosticValidationFailures.length===0&&atmosphereFailures.length===0;
  const complete=pngsComplete&&checksComplete;
  const index={
    schema:1,runId:RUN_ID,generatedAt:new Date().toISOString(),build:source.build||null,
    status:complete?'complete':published.length?'partial':'failed',
    complete,
    expectedDiagnosticCount:72,recordedDiagnosticCount:rows.length,publishedDiagnosticCount:published.length,
    verifiedDiagnosticCount:published.filter(item=>item.stateVerified).length,
    recoveryFrameCount:published.filter(item=>!item.stateVerified).length,
    validationFailureCount:diagnosticValidationFailures.length+atmosphereFailures.length,
    diagnosticValidationFailureCount:diagnosticValidationFailures.length,
    diagnosticValidationFailures,
    atmosphereFailureCount:atmosphereFailures.length,
    atmosphereFailures,
    cameras,captures:published,failures:result.failures
  };
  await putFile(indexPath,Buffer.from(JSON.stringify(index,null,2)+'\n'),
    'Publish coastal close-up diagnostic gallery index for Inspector run '+RUN_ID);
  result.complete=complete;
  result.status=published.length?(complete?'published':'partial'):'failed';
  result.assets=published.length;
  result.validationFailureCount=index.validationFailureCount;
  result.diagnosticValidationFailureCount=index.diagnosticValidationFailureCount;
  result.atmosphereFailureCount=index.atmosphereFailureCount;
  result.indexUrl='https://raw.githubusercontent.com/'+REPOSITORY+'/'+BRANCH+'/'+indexPath;
  if(!complete)result.error='Publicación parcial: '+published.length+'/72 PNG; '+index.validationFailureCount+' validaciones fallidas ('+index.diagnosticValidationFailureCount+' costeras y '+index.atmosphereFailureCount+' atmosféricas).';
  console.log('[INSPECTOR_COASTAL_CAPTURES_PUBLISHED] '+JSON.stringify({
    runId:RUN_ID,assets:result.assets,expected:result.expected,complete:result.complete,indexPath
  }));
  return result;
}

function buildCaptureReview(comparison){
  if(comparison?.capturePlan?.scope!=='island-coast-closeup-24')return null;
  const id=String(process.env.INSPECTOR_CAPTURE_REVIEW_ID||'').trim();
  const title=String(process.env.INSPECTOR_CAPTURE_REVIEW_TITLE||'').trim();
  if(!id&&!title)return null;
  if(!/^[A-Z0-9._-]{6,64}$/.test(id)||!title||title.length>160){
    throw new Error('La revisión visual necesita un ID válido y un título de hasta 160 caracteres.');
  }
  const before=comparison?.builds?.before||{};
  const after=comparison?.builds?.after||{};
  const baselineRevision=String(before.revision||'');
  const candidateRevision=String(after.revision||'');
  if(before.build!=='0.6.404'||after.build!=='0.6.409'||
     baselineRevision!=='c6fc592095ffd453dfbf7830421a5d7087391fc5'||
     !/^[a-f0-9]{40}$/.test(candidateRevision)){
    throw new Error('La revisión R01 exige exactamente 0.6.404 (commit instalado) → 0.6.409 (candidata), con ambos commits identificados.');
  }
  if(!['same-runtime-camera-replay','exact-original-camera-readback'].includes(String(comparison?.capturePlan?.cameraMatching||''))){
    throw new Error('La revisión R01 no declara una política válida de repetición de cámaras.');
  }
  return {
    id,title,label:'REV R01 · ARENA V4 + CIELO / ESTRELLAS / CONTRASTE',
    runId:RUN_ID,createdAt:new Date().toISOString(),status:'pendiente de revisión visual',
    scope:'island-coast-closeup-24',island:1,pairCount:24,
    baseline:{version:before.build,revision:baselineRevision},
    candidate:{version:after.build,revision:candidateRevision,branch:process.env.GITHUB_REF_NAME||null},
    cameraMatching:comparison.capturePlan.cameraMatching,
    cameraPolicy:'La pareja ANTES/DESPUÉS se acepta solo con las mismas coordenadas de cámara, objetivo, hora, marea, estado del agua y resolución.'
  };
}

function buildPublishedComparisonIndex(comparison,persistence){
  const originalRunId=comparison?.capturePlan?.sourceOriginalRunId||null;
  const zones=(Array.isArray(comparison?.zones)?comparison.zones:[]).map(zone=>({
    id:zone.id,
    label:zone.label||zone.id,
    islandIndex:zone.islandIndex??null,
    sourceOriginalRunId:zone.sourceOriginalRunId||originalRunId,
    sourceOriginalZoneId:zone.sourceOriginalZoneId||zone.id,
    cameraProfile:zone.capturePurpose||null,
    cameraAngleDegrees:Number.isFinite(Number(zone.cameraAngleDegrees))?Number(zone.cameraAngleDegrees):null,
    phases:(Array.isArray(zone.phases)?zone.phases:[]).map(phase=>({
      id:phase.id,
      hour:phase.hour??null,
      before:{
        cameraVerified:phase.before?.cameraVerified===true,
        width:phase.before?.width??null,
        height:phase.before?.height??null,
        referenceCameraVerified:phase.before?.referenceCameraVerified===true
      },
      after:{
        cameraVerified:phase.after?.cameraVerified===true,
        width:phase.after?.width??null,
        height:phase.after?.height??null,
        referenceCameraVerified:phase.after?.referenceCameraVerified===true
      },
      referenceCamera:phase.before?.referenceCamera||phase.before?.camera||null,
      comparison:phase.comparison||null
    }))
  }));
  const builds=comparison?.builds||{};
  return {
    schema:1,
    runId:RUN_ID,
    generatedAt:new Date().toISOString(),
    review:comparison?.captureReview||null,
    sourceOriginalRunId:originalRunId,
    capturePlan:{
      scope:comparison?.capturePlan?.scope||null,
      selectedIslands:comparison?.capturePlan?.selectedIslands||null,
      selectedProfiles:comparison?.capturePlan?.selectedProfiles||null,
      referenceRunId:originalRunId,
      cameraMatching:comparison?.capturePlan?.cameraMatching||null,
      framesPerBuild:comparison?.capturePlan?.framesPerBuild??null
    },
    builds:{
      before:{build:builds.before?.build||null},
      after:{build:builds.after?.build||null}
    },
    phases:(Array.isArray(comparison?.phases)?comparison.phases:[]).map(phase=>({
      id:phase.id,hour:phase.hour,capturedZones:phase.capturedZones??null
    })),
    zones,
    previews:persistence?.previews||{},
    previewPersistence:{
      status:persistence?.status||'failed',
      completeness:persistence?.completeness||'unknown',
      complete:persistence?.complete===true,
      zones:persistence?.zones??zones.length,
      assets:persistence?.assets??0,
      historyUrl:persistence?.historyUrl||null,
      publishedAt:persistence?.publishedAt||null,
      assetMode:persistence?.assetMode||null,
      error:persistence?.error||null
    }
  };
}

async function main(){
  if(!RUN_ID||!REPOSITORY||!TOKEN)throw new Error('Faltan GITHUB_RUN_ID, GITHUB_REPOSITORY o el token de GitHub con permiso de escritura.');
  if(process.argv.includes('--coastal-only')){
    const coastal=await publishCoastalDiagnosticCaptures();
    console.log('[INSPECTOR_COASTAL_ONLY_PUBLICATION] '+JSON.stringify(coastal));
    if(coastal.status!=='published'||coastal.complete!==true)process.exitCode=2;
    return;
  }
  const manifestPath=path.resolve('artifacts/unified-inspector/manifest.json');
  const manifest=readJson(manifestPath);
  if(!manifest)throw new Error('No se encontró el manifiesto final del Inspector: '+manifestPath);
  const started=Date.now();

  const persistence=await publishComparisonPreviews(manifest);
  const coastalPersistence=await publishCoastalDiagnosticCaptures();
  manifest.coastalDiagnosticPersistence=coastalPersistence;
  if(coastalPersistence.status!=='not-available'){
    const coastalPhaseName='Guardar capturas costeras en el Centro de Inspección';
    manifest.phases=Array.isArray(manifest.phases)?manifest.phases:[];
    const coastalPhase={
      name:coastalPhaseName,script:'scripts/publish-inspector-status.mjs',
      startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),
      status:coastalPersistence.status==='published'?'passed':'failed',
      durationMs:0,exitCode:coastalPersistence.status==='published'?0:1,
      error:coastalPersistence.error||null
    };
    const existingCoastalPhase=manifest.phases.findIndex(item=>item.name===coastalPhaseName);
    if(existingCoastalPhase>=0)manifest.phases[existingCoastalPhase]=coastalPhase;
    else manifest.phases.push(coastalPhase);
  }
  let comparisonCatalogStatus={status:'not-required',path:null};
  manifest.capturePersistence=persistence;
  if(manifest.results?.beforeAfter){
    manifest.results.beforeAfter.previews=persistence.previews||{};
    manifest.results.beforeAfter.previewPersistence=persistence;
  }

  // The Inspector reads a compact, public comparison index separately from the
  // detailed run report. Publish it only after every full-resolution A/B image
  // has been saved and verified, so the mobile viewer can load captures directly
  // without a manual ZIP import or downloading the entire report.
  if(persistence.status==='published'&&persistence.completeness==='complete'){
    const sourceComparison=readJson(path.resolve('artifacts/hrafn-before-after/manifest.json'))||
      manifest.results?.beforeAfter||{};
    sourceComparison.captureReview=buildCaptureReview(sourceComparison);
    const comparisonIndex=buildPublishedComparisonIndex(sourceComparison,persistence);
    const indexPath='runs/'+RUN_ID+'-comparison.json';
    await putFile(indexPath,Buffer.from(JSON.stringify(comparisonIndex,null,2)),
      'Publish compact automatic comparison index for run '+RUN_ID);
    console.log('[INSPECTOR_COMPARISON_INDEX_PUBLISHED] '+JSON.stringify({
      runId:RUN_ID,zones:comparisonIndex.zones.length,
      verifiedPairs:comparisonIndex.zones.reduce((sum,zone)=>sum+zone.phases.filter(phase=>
        phase.before.cameraVerified&&phase.after.cameraVerified).length,0),
      assets:persistence.assets||0,indexPath
    }));
    const captureScope=sourceComparison.capturePlan?.scope;
    if(captureScope==='matched-original-16'){
      const sourceOriginalRunId=String(sourceComparison.capturePlan.sourceOriginalRunId||'');
      if(!/^\d+$/.test(sourceOriginalRunId))throw new Error('La comparación de primeros planos no declara un ID de archivo original válido.');
      const existingCatalog=await readPublishedJson('comparison-catalog.json');
      const catalog={
        schema:1,updatedAt:new Date().toISOString(),
        original:{runId:sourceOriginalRunId,indexPath:'runs/'+sourceOriginalRunId+'-comparison.json',pairCount:104,label:'Archivo original · 104 comparaciones'},
        focused:{runId:RUN_ID,indexPath:indexPath,sourceOriginalRunId,pairCount:16,matchedCameras:true,
          selectedIslands:sourceComparison.capturePlan.selectedIslands||[5,6],
          selectedProfiles:sourceComparison.capturePlan.selectedProfiles||['surf-foam','wet-dry-transition']}
      };
      if(existingCatalog?.recent)catalog.recent=existingCatalog.recent;
      if(existingCatalog?.latest)catalog.latest=existingCatalog.latest;
      await putFile('comparison-catalog.json',Buffer.from(JSON.stringify(catalog,null,2)+'\n'),
        'Preserve the previous archive and latest verified coastal capture batch');
      comparisonCatalogStatus={status:'published',path:'comparison-catalog.json',
        originalRunId:catalog.original.runId,focusedRunId:catalog.focused.runId,
        recentRunId:catalog.recent?.runId||null,latestRunId:catalog.latest?.runId||null};
      console.log('[INSPECTOR_COMPARISON_CATALOG_PUBLISHED] '+JSON.stringify(comparisonCatalogStatus));
    }else if(['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch'].includes(captureScope)){
      const existingCatalog=await readPublishedJson('comparison-catalog.json');
      if(!existingCatalog?.original||Number(existingCatalog.original.pairCount)!==104||
         !existingCatalog?.focused||Number(existingCatalog.focused.pairCount)!==16||
         existingCatalog.focused.matchedCameras!==true){
        throw new Error('No se puede publicar la última tanda sin conservar el archivo original de 104 y sus 16 cámaras emparejadas.');
      }
      const verifiedPairs=comparisonIndex.zones.reduce((sum,zone)=>sum+zone.phases.filter(phase=>
        phase.before.cameraVerified&&phase.after.cameraVerified).length,0);
      if(!Number.isInteger(verifiedPairs)||verifiedPairs<1){
        throw new Error('La última tanda no contiene parejas con ambas cámaras verificadas.');
      }
      if(captureScope==='island-coast-smoke-4'&&verifiedPairs!==4){
        throw new Error('La prueba rápida debe contener exactamente cuatro parejas verificadas.');
      }
      if(captureScope==='island-coast-closeup-24'&&verifiedPairs!==24){
        throw new Error('Los primeros planos independientes no contienen las 24 parejas verificadas esperadas.');
      }
      if(captureScope==='island-coast-40'&&verifiedPairs!==40){
        throw new Error('La tanda costera completa no contiene las 40 parejas verificadas esperadas.');
      }
      const review=comparisonIndex.review||null;
      const latest={
        runId:RUN_ID,indexPath:indexPath,pairCount:verifiedPairs,captureScope,matchedCameras:false,
        selectedIslands:sourceComparison.capturePlan.selectedIslands||[1],
        selectedProfiles:sourceComparison.capturePlan.selectedProfiles||['surf-foam','wet-dry-transition'],
        review,
        label:review?review.label:('Última tanda publicada · '+verifiedPairs+' comparaciones independientes')
      };
      // Keep the previously accepted batch as RECENT. Never overwrite the original
      // 104-pair archive or the separately linked 16-pair camera reference.
      const previousLatest=existingCatalog?.latest;
      const historyByRun=new Map();
      for(const entry of (Array.isArray(existingCatalog?.history)?existingCatalog.history:[])){
        if(entry&&/^\d+$/.test(String(entry.runId||''))&&String(entry.runId)!==RUN_ID){
          historyByRun.set(String(entry.runId),entry);
        }
      }
      for(const entry of [existingCatalog?.recent,existingCatalog?.latest]){
        if(entry&&/^\d+$/.test(String(entry.runId||''))&&String(entry.runId)!==RUN_ID){
          historyByRun.set(String(entry.runId),entry);
        }
      }
      const history=[...historyByRun.values()]
        .filter(entry=>String(entry.runId)!==String(existingCatalog.original.runId)&&
          String(entry.runId)!==String(existingCatalog.focused.runId))
        .sort((a,b)=>Date.parse(b.generatedAt||b.createdAt||'')-Date.parse(a.generatedAt||a.createdAt||''))
        .slice(0,100);
      const preservedRecent=previousLatest&&String(previousLatest.runId)!==RUN_ID
        ?previousLatest:existingCatalog?.recent;
      const catalog={...existingCatalog,schema:1,updatedAt:new Date().toISOString(),history,latest};
      if(preservedRecent)catalog.recent=preservedRecent;
      await putFile('comparison-catalog.json',Buffer.from(JSON.stringify(catalog,null,2)+'\n'),
        'Append verified capture batch without replacing the historical archive');
      comparisonCatalogStatus={status:'published',path:'comparison-catalog.json',
        originalRunId:catalog.original.runId,focusedRunId:catalog.focused.runId,
        recentRunId:catalog.recent?.runId||null,latestRunId:catalog.latest.runId,
        latestPairCount:catalog.latest.pairCount,historyCount:history.length};
      console.log('[INSPECTOR_COMPARISON_CATALOG_PUBLISHED] '+JSON.stringify(comparisonCatalogStatus));
    }
  }

  if(manifest.level==='deep'&&manifest.visualCapturesSkipped!==true){
    const phaseName='Guardar capturas automáticamente en el historial';
    const row={
      name:phaseName,script:'scripts/publish-inspector-status.mjs',
      startedAt:new Date().toISOString(),finishedAt:new Date().toISOString(),
      status:persistence.status==='published'?'passed':'failed',
      durationMs:Date.now()-started,exitCode:persistence.status==='published'?0:1,
      error:persistence.error||null
    };
    if(!Array.isArray(manifest.phases))manifest.phases=[];
    const existingIndex=manifest.phases.findIndex(item=>item.name===phaseName);
    if(existingIndex>=0)manifest.phases[existingIndex]=row;
    else manifest.phases.push(row);
  }

  const reportPath=path.resolve('artifacts/unified-inspector/inspection-report.md');
  if(fs.existsSync(reportPath)){
    const relative='runs/'+RUN_ID+'/inspection-report.md';
    try{
      await putFile(relative,fs.readFileSync(reportPath),'Save final Inspector report for run '+RUN_ID);
      manifest.reportUrl='https://raw.githubusercontent.com/'+REPOSITORY+'/'+BRANCH+'/'+relative;
    }catch(error){
      manifest.reportPublicationError=String(error?.message||error);
    }
  }

  manifest.statusPublication={
    status:'published',runId:RUN_ID,branch:BRANCH,publishedAt:new Date().toISOString(),
    comparisonCatalog:comparisonCatalogStatus,coastalDiagnostics:coastalPersistence
  };
  fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
  const runPath='runs/'+RUN_ID+'.json';
  await putFile(runPath,Buffer.from(JSON.stringify(manifest,null,2)+'\n'),'Publish final Inspector report for run '+RUN_ID);
  console.log('[INSPECTOR_STATUS_PUBLISHED] '+JSON.stringify({
    runId:RUN_ID,level:manifest.level,phaseCount:manifest.phases?.length||0,
    previewStatus:persistence.status,previewAssets:persistence.assets||0,runPath
  }));
  if(persistence.status==='failed'||coastalPersistence.status!=='published'||coastalPersistence.complete!==true)process.exitCode=2;
}

main().catch(error=>{
  console.error('[INSPECTOR_STATUS_PUBLICATION_FATAL]',error?.stack||error);
  process.exitCode=1;
});
