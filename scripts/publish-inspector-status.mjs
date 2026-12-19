#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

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

async function publishComparisonPreviews(manifest){
  const result={
    status:'not-required',runId:RUN_ID,branch:BRANCH,zones:0,assets:0,previews:{},error:null
  };
  if(manifest.level!=='deep'||manifest.visualCapturesSkipped===true)return result;

  result.status='failed';
  try{
    const root=path.resolve('artifacts/hrafn-before-after/previews');
    const comparison=readJson(path.resolve('artifacts/hrafn-before-after/manifest.json'))||{};
    const zones=Array.isArray(comparison.zones)?comparison.zones:[];
    if(comparison.failure)throw new Error('La captura A/B terminó con errores: '+String(comparison.failure).slice(0,260));
    if(!comparison.finishedAt)throw new Error('La captura A/B no tiene fecha de finalización.');
    if(!zones.length)throw new Error('La captura A/B no contiene ninguna zona.');
    const expected=Number(comparison.capturePlan?.framesPerBuild);
    const beforeCount=(comparison.builds?.before?.captures||[]).filter(item=>item.cameraVerified===true).length;
    const afterCount=(comparison.builds?.after?.captures||[]).filter(item=>item.cameraVerified===true).length;
    if(!Number.isInteger(expected)||expected<1||beforeCount!==expected||afterCount!==expected){
      throw new Error('Capturas incompletas: antes '+beforeCount+'/'+(expected||'?')+' · después '+afterCount+'/'+(expected||'?')+'.');
    }
    const phases=Array.isArray(comparison.phases)?comparison.phases:[];
    const previews={};
    let published=0;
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
        if(!row?.before?.cameraVerified||!row?.after?.cameraVerified){
          throw new Error('Cámara no verificada en '+zoneId+'/'+phaseId+'.');
        }
        for(const kind of ['before','after','difference']){
          const filename=fullResolution[kind]?.[phaseId];
          if(typeof filename!=='string'||path.basename(filename)!==filename){
            throw new Error('Falta el nombre de la imagen de resolución completa: '+zoneId+'/'+phaseId+'/'+kind);
          }
          const imagePath=path.join(root,filename);
          if(!fs.existsSync(imagePath))throw new Error('No existe la captura que se debe guardar: '+filename);
          const bytes=fs.readFileSync(imagePath);
          if(bytes.length<512||bytes[0]!==0xff||bytes[1]!==0xd8){
            throw new Error('La captura no es un JPEG válido: '+filename+' ('+bytes.length+' bytes).');
          }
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
    console.log('[INSPECTOR_PREVIEWS_PUBLISHED] '+JSON.stringify({runId:RUN_ID,zones:result.zones,assets:published,status:result.status}));
  }catch(error){
    result.error=String(error?.message||error);
    console.error('[INSPECTOR_PREVIEW_PUBLISH_FAILED] '+JSON.stringify(result));
  }
  return result;
}

async function main(){
  if(!RUN_ID||!REPOSITORY||!TOKEN)throw new Error('Faltan GITHUB_RUN_ID, GITHUB_REPOSITORY o el token protegido.');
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
    const phaseName='Guardar capturas en historial protegido';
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
    status:'published',runId:RUN_ID,branch:BRANCH,publishedAt:new Date().toISOString()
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
