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

function createCompactComparisonIndex(manifest){
  const source=manifest?.results?.beforeAfter;
  if(!Array.isArray(source?.zones)||!source.zones.length)return null;
  const cameraFields=['x','y','z','targetX','targetY','targetZ'];
  const compactCamera=camera=>camera&&typeof camera==='object'
    ?Object.fromEntries(cameraFields.filter(key=>camera[key]!==null&&camera[key]!==undefined&&Number.isFinite(Number(camera[key])))
      .map(key=>[key,Number(camera[key])])):null;
  const compactCapture=capture=>{
    if(!capture)return null;
    const camera=compactCamera(capture.camera);
    const referenceCamera=compactCamera(capture.referenceCamera);
    return {
      cameraVerified:capture.cameraVerified===true,
      ...(camera?{camera}:{}),
      ...(capture.referenceRunId?{referenceRunId:String(capture.referenceRunId)}:{}),
      ...(capture.referenceZoneId?{referenceZoneId:String(capture.referenceZoneId)}:{}),
      ...(referenceCamera?{referenceCamera}:{}),
      referenceCameraVerified:capture.referenceCameraVerified===true
    };
  };
  const zones=source.zones.map(zone=>({
    id:zone.id,label:zone.label||zone.id,
    islandIndex:Number.isInteger(zone.islandIndex)?zone.islandIndex:null,
    averageChangedPixelRatio:Number.isFinite(Number(zone.averageChangedPixelRatio))?Number(zone.averageChangedPixelRatio):null,
    phases:(Array.isArray(zone.phases)?zone.phases:[]).map(phase=>({
      id:phase.id,hour:phase.hour,
      before:compactCapture(phase.before),after:compactCapture(phase.after),
      comparison:phase.comparison||null
    }))
  }));
  const persistence=source.previewPersistence||manifest.capturePersistence||{};
  return {
    schema:1,runId:RUN_ID,finishedAt:manifest.finishedAt||new Date().toISOString(),
    builds:{before:{build:source.builds?.before?.build||null},after:{build:source.builds?.after?.build||null}},
    sourceOriginalRunId:String(source.capturePlan?.sourceOriginalRunId||source.sourceOriginalRunId||'')||null,
    capturePlan:{
      scope:source.capturePlan?.scope||null,selectedIslands:source.capturePlan?.selectedIslands||null,
      selectedProfiles:source.capturePlan?.selectedProfiles||null,framesPerBuild:source.capturePlan?.framesPerBuild||null,
      sourceOriginalRunId:String(source.capturePlan?.sourceOriginalRunId||source.sourceOriginalRunId||'')||null,
      cameraMatching:source.capturePlan?.cameraMatching||null
    },
    zones,previews:source.previews||persistence.previews||{},
    previewPersistence:{
      status:persistence.status||'failed',completeness:persistence.completeness||'unknown',
      complete:persistence.complete===true,zones:persistence.zones??zones.length,
      assets:persistence.assets??0,historyUrl:persistence.historyUrl||null,
      publishedAt:persistence.publishedAt||null,assetMode:persistence.assetMode||null,
      error:persistence.error||null
    }
  };
}

async function putFile(relativePath,bytes,message){
  const endpoint=API+relativePath;
  const existing=await fetch(endpoint+'?ref='+encodeURIComponent(BRANCH),{headers:HEADERS,cache:'no-store'});
  const payload={
    message,
    content:Buffer.from(bytes).toString('base64'),
    branch:BRANCH
  };
  if(existing.ok){
    const previous=await existing.json();
    if(previous.sha)payload.sha=previous.sha;
  }else if(existing.status!==404){
    throw new Error('No se pudo consultar '+relativePath+': HTTP '+existing.status);
  }
  const response=await fetch(endpoint,{method:'PUT',headers:HEADERS,body:JSON.stringify(payload)});
  if(!response.ok){
    throw new Error('GitHub no guardó '+relativePath+': HTTP '+response.status+' '+(await response.text()).slice(0,500));
  }
  const saved=await response.json();
  if(!saved.content?.sha&&!saved.commit?.sha){
    throw new Error('GitHub no confirmó el guardado de '+relativePath+'.');
  }
  return saved.content?.sha||saved.commit?.sha;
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
    const partial=await publishPartialComparisonPreviews(manifest,comparison);
    if(partial.status==='published')return partial;
    result.error=String(error?.message||error)+(partial.error?'; partial fallback: '+partial.error:'');
    console.error('[INSPECTOR_PREVIEW_PUBLISH_FAILED] '+JSON.stringify(result));
  }
  return result;
}

function countVerifiedPairs(index){
  return (index?.zones||[]).reduce((total,zone)=>total+
    (Array.isArray(zone.phases)?zone.phases.filter(row=>
      row?.before?.cameraVerified===true&&row?.after?.cameraVerified===true).length:0),0);
}

function cameraCoordinatesMatch(first,second,tolerance=.001){
  const fields=['x','y','z','targetX','targetY','targetZ'];
  return fields.every(key=>Number.isFinite(Number(first?.[key]))&&Number.isFinite(Number(second?.[key]))&&
    Math.abs(Number(first[key])-Number(second[key]))<=tolerance);
}

async function publishMatchedComparisonCatalog(focusedIndex){
  const result={status:'not-required',path:null,originalRunId:null,focusedRunId:RUN_ID,pairCount:0,cameraMatches:0,error:null};
  if(focusedIndex?.capturePlan?.scope!=='matched-original-16')return result;
  result.status='failed';
  try{
    const originalRunId=String(focusedIndex.sourceOriginalRunId||focusedIndex.capturePlan?.sourceOriginalRunId||'');
    if(!/^\\d+$/.test(originalRunId))throw new Error('La comparación cercana no identifica el archivo original.');
    result.originalRunId=originalRunId;
    if(String(focusedIndex.runId)!==String(RUN_ID))throw new Error('El índice cercano pertenece a otra ejecución.');
    if(focusedIndex.previewPersistence?.status!=='published'||countVerifiedPairs(focusedIndex)!==16||
      !Array.isArray(focusedIndex.zones)||focusedIndex.zones.length!==4){
      throw new Error('La comparación cercana no contiene las 16 parejas publicadas y verificadas.');
    }
    const originalUrl='https://raw.githubusercontent.com/'+REPOSITORY+'/'+BRANCH+'/runs/'+originalRunId+'-comparison.json';
    const originalResponse=await fetch(originalUrl,{method:'GET',cache:'no-store'});
    if(!originalResponse.ok)throw new Error('No se pudo recuperar el índice original '+originalRunId+': HTTP '+originalResponse.status);
    const originalIndex=await originalResponse.json();
    if(String(originalIndex.runId)!==originalRunId||originalIndex.previewPersistence?.status!=='published'||
      countVerifiedPairs(originalIndex)!==104||!Array.isArray(originalIndex.zones)||originalIndex.zones.length!==26){
      throw new Error('El archivo original no contiene las 104 parejas publicadas y verificadas.');
    }
    const originalZones=new Map(originalIndex.zones.map(zone=>[String(zone.id),zone]));
    let verifiedPairs=0;
    for(const zone of focusedIndex.zones){
      if(!Array.isArray(zone.phases)||zone.phases.length!==4)throw new Error('Faltan horas en '+zone.id+'.');
      const originalZone=originalZones.get(String(zone.id));
      if(!originalZone)throw new Error('La zona '+zone.id+' no existe en el archivo original.');
      const seenPhases=new Set();
      for(const row of zone.phases){
        const phaseId=String(row.id||'');
        if(seenPhases.has(phaseId))throw new Error('Hora duplicada en '+zone.id+'/'+phaseId+'.');
        seenPhases.add(phaseId);
        const originalPhase=(originalZone.phases||[]).find(item=>String(item.id)===phaseId);
        if(!originalPhase)throw new Error('No existe la pareja original '+zone.id+'/'+phaseId+'.');
        for(const kind of ['before','after']){
          const capture=row[kind]||{};
          if(capture.referenceRunId!==originalRunId||capture.referenceZoneId!==String(zone.id)||
            capture.referenceCameraVerified!==true||capture.cameraVerified!==true){
            throw new Error('La cámara de referencia no está verificada en '+zone.id+'/'+phaseId+'/'+kind+'.');
          }
          if(!cameraCoordinatesMatch(capture.referenceCamera,originalPhase.before?.camera)||
            !cameraCoordinatesMatch(capture.camera,capture.referenceCamera)){
            throw new Error('Las coordenadas no coinciden con la captura original en '+zone.id+'/'+phaseId+'/'+kind+'.');
          }
        }
        verifiedPairs++;
      }
    }
    if(verifiedPairs!==16)throw new Error('Solo se han enlazado '+verifiedPairs+' de las 16 parejas originales.');
    const catalog={
      schema:1,createdAt:new Date().toISOString(),
      original:{runId:originalRunId,pairCount:104},
      focused:{runId:String(RUN_ID),pairCount:16,matchedCameras:true,sourceOriginalRunId:originalRunId}
    };
    result.path='comparison-catalog.json';
    result.pairCount=verifiedPairs;
    result.cameraMatches=verifiedPairs;
    await putFile(result.path,Buffer.from(JSON.stringify(catalog,null,2)+'\\n'),
      'Publish linked 104-pair archive and 16 matched close-ups');
    result.status='published';
    console.log('[INSPECTOR_COMPARISON_CATALOG_PUBLISHED] '+JSON.stringify({
      originalRunId,focusedRunId:RUN_ID,originalPairs:104,focusedPairs:verifiedPairs
    }));
  }catch(error){
    result.error=String(error?.message||error);
    console.error('[INSPECTOR_COMPARISON_CATALOG_FAILED] '+JSON.stringify(result));
  }
  return result;
}

async function main(){
  if(!RUN_ID||!REPOSITORY||!TOKEN)throw new Error('Faltan GITHUB_RUN_ID, GITHUB_REPOSITORY o el token de GitHub con permiso de escritura.');
  const manifestPath=path.resolve('artifacts/unified-inspector/manifest.json');
  const manifest=readJson(manifestPath);
  if(!manifest)throw new Error('No se encontró el manifiesto final del Inspector: '+manifestPath);
  const started=Date.now();

  const persistence=await publishComparisonPreviews(manifest);
  manifest.capturePersistence=persistence;
  if(manifest.results?.beforeAfter){
    manifest.results.beforeAfter.previews=persistence.previews||{};
    manifest.results.beforeAfter.previewPersistence=persistence;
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

  const compactIndex=createCompactComparisonIndex(manifest);
  const comparisonIndexStatus={status:'not-required',path:null,error:null};
  let comparisonCatalogStatus={status:'not-required',path:null,originalRunId:null,focusedRunId:RUN_ID,pairCount:0,cameraMatches:0,error:null};
  if(compactIndex&&persistence.status==='published'){
    comparisonIndexStatus.path='runs/'+RUN_ID+'-comparison.json';
    try{
      await putFile(comparisonIndexStatus.path,Buffer.from(JSON.stringify(compactIndex)+'\\n'),
        'Publish compact automatic comparison index for run '+RUN_ID);
      comparisonIndexStatus.status='published';
    }catch(error){
      comparisonIndexStatus.status='failed';
      comparisonIndexStatus.error=String(error?.message||error);
      console.error('[INSPECTOR_COMPARISON_INDEX_PUBLISH_FAILED] '+JSON.stringify(comparisonIndexStatus));
    }
    if(comparisonIndexStatus.status==='published'){
      comparisonCatalogStatus=await publishMatchedComparisonCatalog(compactIndex);
    }
  }
  manifest.statusPublication={
    status:'published',runId:RUN_ID,branch:BRANCH,publishedAt:new Date().toISOString(),
    comparisonIndex:comparisonIndexStatus,comparisonCatalog:comparisonCatalogStatus
  };
  const runPath='runs/'+RUN_ID+'.json';
  await putFile(runPath,Buffer.from(JSON.stringify(manifest,null,2)+'\n'),'Publish final Inspector report for run '+RUN_ID);
  console.log('[INSPECTOR_STATUS_PUBLISHED] '+JSON.stringify({
    runId:RUN_ID,level:manifest.level,phaseCount:manifest.phases?.length||0,
    previewStatus:persistence.status,previewAssets:persistence.assets||0,
    comparisonIndex:comparisonIndexStatus.status,runPath
  }));
  if(persistence.status==='failed'||comparisonIndexStatus.status==='failed'||comparisonCatalogStatus.status==='failed')process.exitCode=2;
}

main().catch(error=>{
  console.error('[INSPECTOR_STATUS_PUBLICATION_FATAL]',error?.stack||error);
  process.exitCode=1;
});
