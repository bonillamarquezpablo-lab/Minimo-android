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
  const maxAttempts=8;
  for(let attempt=1;attempt<=maxAttempts;attempt++){
    const existing=await fetch(endpoint+'?ref='+encodeURIComponent(BRANCH),{headers:HEADERS,cache:'no-store'});
    const payload={message,content,branch:BRANCH};
    if(existing.ok){
      const previous=await existing.json();
      if(previous.sha)payload.sha=previous.sha;
    }else if(existing.status!==404){
      const detail=(await existing.text()).slice(0,500);
      if([409,502,503,504].includes(existing.status)&&attempt<maxAttempts){
        const waitMs=Math.min(250*attempt*attempt,4000);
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
      const waitMs=Math.min(250*attempt*attempt,4000);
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

function buildCaptureReview(comparison){
  if(comparison?.capturePlan?.scope!=='island-coast-closeup-24')return null;
  const id=String(process.env.INSPECTOR_CAPTURE_REVIEW_ID||'ELSN-ISLA1-06404-06409-R04').trim();
  const title=String(process.env.INSPECTOR_CAPTURE_REVIEW_TITLE||'Isla 1 · Cámara a 55 cm sobre arena real · comparación 0.6.404 → 0.6.409 · R04').trim();
  if(!/^[A-Z0-9._-]{6,64}$/.test(id)||!title||title.length>160){
    throw new Error('La revisión visual necesita un ID válido y un título de hasta 160 caracteres.');
  }
  const before=comparison?.builds?.before||{};
  const after=comparison?.builds?.after||{};
  const baselineRevision=String(before.revision||'');
  const candidateRevision=String(after.revision||'');
  const expectedBeforeBuild=String(process.env.INSPECTOR_CAPTURE_REVIEW_BEFORE_BUILD||'0.6.404');
  const expectedAfterBuild=String(process.env.INSPECTOR_CAPTURE_REVIEW_AFTER_BUILD||'0.6.409');
  const expectedBaselineRevision=String(process.env.INSPECTOR_CAPTURE_REVIEW_BEFORE_REVISION||'c6fc592095ffd453dfbf7830421a5d7087391fc5');
  const expectedCandidateRevision=String(process.env.INSPECTOR_CAPTURE_REVIEW_AFTER_REVISION||'');
  const reviewRevision=String(process.env.INSPECTOR_CAPTURE_REVIEW_CODE||(expectedAfterBuild==='0.6.410'?'R05':'R04'));
  if(before.build!==expectedBeforeBuild||after.build!==expectedAfterBuild||
     baselineRevision!==expectedBaselineRevision||
     !/^[a-f0-9]{40}$/.test(candidateRevision)||
     (expectedCandidateRevision&&candidateRevision!==expectedCandidateRevision)){
    throw new Error('La revisión '+reviewRevision+' exige '+expectedBeforeBuild+' → '+expectedAfterBuild+
      ' y los commits exactos de la compilación base y candidata.');
  }
  if(!['same-runtime-camera-replay','exact-original-camera-readback'].includes(String(comparison?.capturePlan?.cameraMatching||''))){
    throw new Error('La revisión '+reviewRevision+' no declara una política válida de repetición de cámaras.');
  }
  const macroZones=Array.isArray(comparison?.zones)?comparison.zones:[];
  const macroCameraValid=zone=>{
    const groundY=Number(zone?.cameraGroundY),baselineGroundY=Number(zone?.baselineCameraGroundY),cameraY=Number(zone?.camera?.y);
    const height=Number(zone?.cameraSurfaceClearanceMeters??zone?.cameraHeightMeters);
    const baselineHeight=Number(zone?.baselineCameraSurfaceClearanceMeters);
    const shoreline=Number(zone?.shorelineRadiusMeters);
    return Number.isFinite(groundY)&&Number.isFinite(baselineGroundY)&&Number.isFinite(cameraY)&&
      Number.isFinite(height)&&Number.isFinite(baselineHeight)&&
      Math.abs(height-.55)<=.001&&Math.abs((cameraY-groundY)-.55)<=.001&&
      Math.abs(baselineHeight-.55)<=.01&&Math.abs((cameraY-baselineGroundY)-.55)<=.01&&
      zone?.baselineCameraSurfaceVerified===true&&
      Number.isFinite(shoreline)&&shoreline>0&&zone?.cameraGeometry?.direction==='land-to-sea'&&
      Number.isFinite(Number(zone?.cameraGeometry?.shorelineResidualMeters))&&
      Math.abs(Number(zone?.cameraGeometry?.shorelineResidualMeters))<=.05;
  };
  if(macroZones.length!==6||macroZones.some(zone=>!macroCameraValid(zone))){
    throw new Error('La revisión '+reviewRevision+' exige seis cámaras situadas a 0,55 m sobre arena renderizada y apuntando a la intersección agua/terreno medida.');
  }
  return {
    id,title,label:'REV '+reviewRevision+' · ISLA 1 · MACRO 55 CM SOBRE ARENA',
    runId:RUN_ID,createdAt:new Date().toISOString(),status:'pendiente de revisión visual',
    scope:'island-coast-closeup-24',island:1,pairCount:24,cameraHeightMeters:0.55,
    baseline:{version:before.build,revision:baselineRevision},
    candidate:{version:after.build,revision:candidateRevision,branch:process.env.GITHUB_REF_NAME||null},
    cameraMatching:comparison.capturePlan.cameraMatching,
    cameraPolicy:'Cámara a 0,55 m sobre la superficie de arena renderizada; objetivo en la intersección medida agua/terreno. Cada pareja ANTES/DESPUÉS repite las mismas coordenadas, hora, marea y resolución.'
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
    cameraHeightMeters:Number.isFinite(Number(zone.cameraSurfaceClearanceMeters??zone.cameraHeightMeters))?Number(zone.cameraSurfaceClearanceMeters??zone.cameraHeightMeters):null,
    cameraGroundY:Number.isFinite(Number(zone.cameraGroundY))?Number(zone.cameraGroundY):null,
    baselineCameraGroundY:Number.isFinite(Number(zone.baselineCameraGroundY))?Number(zone.baselineCameraGroundY):null,
    baselineCameraSurfaceClearanceMeters:Number.isFinite(Number(zone.baselineCameraSurfaceClearanceMeters))?Number(zone.baselineCameraSurfaceClearanceMeters):null,
    baselineCameraSurfaceVerified:zone.baselineCameraSurfaceVerified===true,
    baselineCameraSurfaceVerified:zone.baselineCameraSurfaceVerified===true,
    cameraSurfaceClearanceMeters:Number.isFinite(Number(zone.cameraSurfaceClearanceMeters))?Number(zone.cameraSurfaceClearanceMeters):null,
    shorelineRadiusMeters:Number.isFinite(Number(zone.shorelineRadiusMeters))?Number(zone.shorelineRadiusMeters):null,
    cameraGeometry:zone.cameraGeometry||null,
    cameraAngleDegrees:Number.isFinite(Number(zone.cameraAngleDegrees))?Number(zone.cameraAngleDegrees):null,
    cameraPose:zone.camera&&['x','y','z','targetX','targetY','targetZ'].every(key=>Number.isFinite(Number(zone.camera[key])))
      ?Object.fromEntries(['x','y','z','targetX','targetY','targetZ'].map(key=>[key,Number(zone.camera[key])])):null,
    islandGeometry:Array.isArray(comparison?.islands)&&comparison.islands[zone.islandIndex]
      ?{name:comparison.islands[zone.islandIndex].name||('Isla '+(Number(zone.islandIndex)+1)),
        x:Number(comparison.islands[zone.islandIndex].x),z:Number(comparison.islands[zone.islandIndex].z),
        radius:Number(comparison.islands[zone.islandIndex].r)}:null,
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
      cameraHeightReference:comparison?.capturePlan?.cameraHeightReference||null,
      cameraHeightMeters:comparison?.capturePlan?.cameraHeightMeters??null,
      cameraTargetReference:comparison?.capturePlan?.cameraTargetReference||null,
      baselineCameraSurfaceToleranceMeters:comparison?.capturePlan?.baselineCameraSurfaceToleranceMeters??null,
      framesPerBuild:comparison?.capturePlan?.framesPerBuild??null
    },
    islands:(Array.isArray(comparison?.islands)?comparison.islands:[]).map((island,index)=>({index,name:island.name||('Isla '+(index+1)),x:Number(island.x),z:Number(island.z),radius:Number(island.r)})),
    builds:{
      before:{build:builds.before?.build||null,revision:builds.before?.revision||null,buildIdentity:builds.before?.buildIdentity||null},
      after:{build:builds.after?.build||null,revision:builds.after?.revision||null,buildIdentity:builds.after?.buildIdentity||null}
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
  const manifestPath=path.resolve('artifacts/unified-inspector/manifest.json');
  const manifest=readJson(manifestPath);
  if(!manifest)throw new Error('No se encontró el manifiesto final del Inspector: '+manifestPath);
  const started=Date.now();

  const persistence=await publishComparisonPreviews(manifest);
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
    if(sourceComparison.captureReview){
      console.log('[INSPECTOR_CAPTURE_REVIEW_ATTACHED] '+JSON.stringify({
        id:sourceComparison.captureReview.id,
        label:sourceComparison.captureReview.label,
        reviewType:'VISUAL_AB_COMPARISON',
        scope:sourceComparison.captureReview.scope,
        status:sourceComparison.captureReview.status,
        runId:sourceComparison.captureReview.runId,
        baseline:sourceComparison.captureReview.baseline,
        candidate:sourceComparison.captureReview.candidate,
        cameraMatching:sourceComparison.captureReview.cameraMatching,
        pairCount:sourceComparison.captureReview.pairCount
      }));
    }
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
      // Preserve the last accepted batch as RECENT and append previous recent/latest batches
      // to the cumulative history. Never overwrite the 104-pair archive or the 16 matched cameras.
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
        'Append '+(process.env.INSPECTOR_CAPTURE_REVIEW_CODE||'R04')+' ground-relative 55 cm macro batch while retaining the historical gallery');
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
    comparisonCatalog:comparisonCatalogStatus
  };
  const runPath='runs/'+RUN_ID+'.json';
  await putFile(runPath,Buffer.from(JSON.stringify(manifest,null,2)+'\n'),'Publish final Inspector report for run '+RUN_ID);
  console.log('[INSPECTOR_STATUS_PUBLISHED] '+JSON.stringify({
    runId:RUN_ID,level:manifest.level,phaseCount:manifest.phases?.length||0,
    previewStatus:persistence.status,previewAssets:persistence.assets||0,runPath
  }));
  if(persistence.status==='failed')process.exitCode=2;
}

main().catch(error=>{
  console.error('[INSPECTOR_STATUS_PUBLICATION_FATAL]',error?.stack||error);
  process.exitCode=1;
});
