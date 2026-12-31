(() => {
  'use strict';
  // Trigger the final mobile selector and command-center integration checks.
  const OWNER='bonillamarquezpablo-lab', REPO='Minimo-android', WORKFLOW='coastal-reference.yml';
  // Capture against the installed main build and the current candidate branch. [24-pair Island 1 review]
  const CAPTURE_BRANCH='feat/arena-cinematic-06409';
  const CAPTURE_BASELINE='main';
  const CAPTURE_24_BASELINE='c6fc592095ffd453dfbf7830421a5d7087391fc5';
  const STATUS_BRANCH='inspector-status';
  const API='https://api.github.com/repos/'+OWNER+'/'+REPO;
  const GITHUB_WORKFLOW='https://github.com/'+OWNER+'/'+REPO+'/actions/workflows/'+WORKFLOW;
  const RAW='https://raw.githubusercontent.com/'+OWNER+'/'+REPO+'/'+STATUS_BRANCH;
  const PHASES=[
    {id:'dawn',label:'Amanecer',time:'06:00',short:'Alba'},
    {id:'noon',label:'Mediodía',time:'12:00',short:'Día'},
    {id:'dusk',label:'Atardecer',time:'18:00',short:'Ocaso'},
    {id:'midnight',label:'Noche',time:'00:00',short:'Noche'}
  ];
  const LEVELS={quick:'Rápido',complete:'Completo',deep:'Profundo'};
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const niceDate=value=>value?new Date(value).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}):'—';
  const number=(v,d=1)=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v).toLocaleString('es-ES',{maximumFractionDigits:d}):'—';
  const formatElapsed=ms=>{if(!Number.isFinite(ms)||ms<0)return '—';const s=Math.round(ms/1000);if(s<60)return s+' s';const m=Math.floor(s/60),r=s%60;return m+' min '+String(r).padStart(2,'0')+' s';};
  let chosenLevel='quick',activeRun=null,progressData=null,jobsData=null,activePhase='dawn',activeCompareZone='',comparePosition=50,differenceVisible=false,comparisonMode='wipe',radarData=null,selectedIsland=null,selectedStructure=null;
  let publishedComparisonData=null,publishedComparisonRun=null,lastPublishedComparisonLookupAt=0;
  let originalComparisonData=null,focusedComparisonData=null,recentComparisonData=null,latestComparisonData=null,historyComparisonData=[],historyCatalogLoaded=false,comparisonCatalog=null,lastCatalogLookupAt=0,comparisonCatalogWarning='';
  let importedComparison=null;
  const importedComparisonObjectUrls=new Set();
  let currentToken='',refreshTimer=null,fetchBusy=false,refreshQueued=false,launching=false,latestRuns=[],activeRuns=[],selectedRunId=null,lastError=null,lastRunsFetchAt=0,lastJobsFetchAt=0,jobsRunId=null,lastProgressFetchAt=0,progressRunId=null,progressRunStatus=null,usedCachedApiResponse=false;
  let liveCaptureProgressData=null,liveCaptureProgressRunId=null,lastLiveCaptureLookupAt=0;
  let liveCapturePollTimer=null,liveCapturePollKey='',liveCapturePollBusy=false;
  let lastApiFailure='';
  const API_CACHE_PREFIX='elsn-inspector-public-api:';
  const apiResponseCache=new Map();
  let lastGoodManifest=null,lastGoodRun=null,lastGoodLookupAt=0;
  let publishedCoastalData=null,publishedCoastalRun=null,lastCoastalLookupAt=0;

  function setConnection(text,online,detail=''){$('connection').textContent=text;$('connection').classList.toggle('online',!!online);$('connection').title=detail;$('connection').setAttribute('aria-label',detail?text+'. '+detail:text);}
  function setMessage(text,type=''){const node=$('launchMessage');node.textContent=text;node.className='inline-state'+(type?' '+type:'');}
  function setLevel(level){
    chosenLevel=level;
    document.querySelectorAll('[data-level]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.level===level)));
    $('selectedLevel').textContent=LEVELS[level];
  }
  document.querySelectorAll('[data-level]').forEach(button=>button.addEventListener('click',()=>setLevel(button.dataset.level)));

  function loadSessionToken(){
    try{currentToken=sessionStorage.getItem('elsn_inspector_token')||'';}catch(_){currentToken='';}
    if(currentToken){$('githubToken').value=currentToken;$('sessionKeep').checked=true;$('tokenState').textContent='Token disponible en esta sesión';}
  }
  function saveToken(){
    const value=$('githubToken').value.trim();
    if(!value){currentToken='';try{sessionStorage.removeItem('elsn_inspector_token');}catch(_){}$('tokenState').textContent='No hay token cargado.';return;}
    if(!/^github_pat_[A-Za-z0-9_]+$/.test(value)&&!/^gh[pousr]_[A-Za-z0-9_]+$/.test(value)){
      $('tokenState').textContent='El formato no parece un token personal de GitHub.';return;
    }
    currentToken=value;
    if($('sessionKeep').checked){try{sessionStorage.setItem('elsn_inspector_token',value);}catch(_){$('tokenState').textContent='El navegador no permite guardar la sesión; el token solo se conserva en memoria.';return;}}
    else{try{sessionStorage.removeItem('elsn_inspector_token');}catch(_){}}
    $('tokenState').textContent=$('sessionKeep').checked?'Token guardado hasta cerrar esta pestaña.':'Token cargado solo en memoria hasta salir o recargar.';
  }
  $('tokenSettingsButton').addEventListener('click',()=>{const open=!$('tokenDetails').open;$('tokenDetails').open=open;$('tokenSettingsButton').setAttribute('aria-expanded',String(open));if(open)$('tokenDetails').scrollIntoView({behavior:'smooth',block:'nearest'});});
  $('tokenDetails').addEventListener('toggle',()=>$('tokenSettingsButton').setAttribute('aria-expanded',String($('tokenDetails').open)));
  $('saveToken').addEventListener('click',saveToken);
  $('clearToken').addEventListener('click',()=>{$('githubToken').value='';currentToken='';try{sessionStorage.removeItem('elsn_inspector_token');}catch(_){}$('tokenState').textContent='Token eliminado de esta sesión.';});
  $('toggleToken').addEventListener('click',()=>{const input=$('githubToken');input.type=input.type==='password'?'text':'password';$('toggleToken').textContent=input.type==='password'?'Mostrar':'Ocultar';});
  $('sessionKeep').addEventListener('change',()=>{if(currentToken)saveToken();});
  $('githubToken').addEventListener('input',()=>{currentToken='';$('tokenState').textContent='Guarda el token para habilitar el inicio directo.';});

  function statusInfo(run){
    if(!run)return {label:'Sin ejecuciones',kind:'',done:false};
    if(run.status==='in_progress')return {label:'En marcha',kind:'running',done:false};
    if(run.status==='queued')return {label:'En cola',kind:'queued',done:false};
    if(run.status==='waiting')return {label:'En espera',kind:'queued',done:false};
    if(run.status==='requested')return {label:'Solicitada',kind:'queued',done:false};
    if(run.conclusion==='success')return {label:'Superada',kind:'success',done:true};
    if(run.conclusion==='cancelled')return {label:'Cancelada',kind:'failure',done:true};
    if(run.conclusion==='timed_out')return {label:'Tiempo agotado',kind:'failure',done:true};
    return {label:'Fallida',kind:'failure',done:true};
  }
  function renderRunShell(run){
    if(!run){
      $('runState').textContent='Sin ejecuciones';$('runState').className='status-pill';
      $('runNumber').textContent='—';$('runBranch').textContent='Todavía no hay pruebas registradas.';
      $('runDate').textContent='Inicia una revisión para verla aquí.';
      $('runArtifactsLink').href=API+'/actions';$('runTechnicalLink').href=API+'/actions';
      $('runPhaseStatus').textContent='SIN EJECUCIONES';
      $('runPhaseTitle').textContent='Esperando una prueba';
      $('runPhaseDescription').textContent='Elige un nivel y pulsa Iniciar inspección.';
      $('progressValue').textContent='—';$('progressValue').classList.remove('is-spinning');
      $('progressCircle').style.strokeDashoffset='188.5';$('progressTrack').style.width='0%';$('progressTrack').classList.remove('indeterminate');
      renderEvidence(null);
      $('stepList').innerHTML='<div class="empty-state"><div><strong>No hay una ejecución seleccionada</strong>Cuando empiece una prueba, sus pasos aparecerán aquí.</div></div>';
      return;
    }
    const state=statusInfo(run);
    $('runState').textContent=state.label;$('runState').className='status-pill '+state.kind;
    $('runNumber').innerHTML='#'+esc(run.run_number)+' <span>· '+(run.id===selectedRunId?'seleccionada':'historial')+'</span>';
    $('runBranch').textContent='Rama: '+(run.head_branch||'—')+' · '+(run.event==='workflow_dispatch'?'Inicio desde el panel':run.event==='pull_request'?'Pull request':'Ejecución automática');
    $('runDate').textContent='Iniciada: '+niceDate(run.created_at)+' · Commit '+String(run.head_sha||'').slice(0,8);
    $('runTechnicalLink').href=run.html_url||'#';
    $('runArtifactsLink').href=run.html_url?(run.html_url+'#artifacts'):(API+'/actions');
    if(run.status==='queued'||run.status==='waiting'||run.status==='requested'){
      $('runPhaseStatus').textContent='EN COLA';
      $('runPhaseTitle').textContent='Esperando a GitHub';
      $('runPhaseDescription').textContent='La prueba está registrada, pero todavía no ha empezado a ejecutarse.';
      $('progressValue').textContent='—';$('progressValue').classList.remove('is-spinning');
      $('progressCircle').style.strokeDashoffset='188.5';$('progressTrack').style.width='0%';$('progressTrack').classList.remove('indeterminate');
    }else if(run.status==='in_progress'){
      $('runPhaseStatus').textContent='EN CURSO';
      $('runPhaseTitle').textContent='Conectando con esta prueba';
      $('runPhaseDescription').textContent='Consultando los pasos reales de GitHub Actions.';
      $('progressValue').textContent='↻';$('progressValue').classList.add('is-spinning');
      $('progressCircle').style.strokeDashoffset='141.4';$('progressTrack').style.width='';$('progressTrack').classList.add('indeterminate');
      $('stepList').innerHTML='<div class="empty-state"><div><strong>Prueba seleccionada</strong>Consultando sus pasos actuales.</div></div>';
    }
  }

  function isInspectorRun(run){
    return !!(run&&(run.name?.includes('Inspector único')||run.path?.includes(WORKFLOW)));
  }
  function runAgeLabel(run){
    const stamp=Date.parse(run.run_started_at||run.created_at||'');
    return Number.isFinite(stamp)?'hace '+formatElapsed(Date.now()-stamp):'tiempo no disponible';
  }
  function publicationApprovalPending(run=activeRun){
    if(!run||run.status!=='waiting')return false;
    const jobs=Array.isArray(jobsData?.jobs)?jobsData.jobs:[];
    const inspection=jobs.find(job=>String(job.name||'').includes('Inspector único: todas las pruebas'));
    const publisher=jobs.find(job=>String(job.name||'').includes('Publicar informes y capturas en historial protegido'));
    return inspection?.status==='completed'&&publisher?.status==='waiting';
  }
  function publicationSaving(run=activeRun){
    if(!run||!['in_progress','waiting'].includes(run.status))return false;
    const jobs=Array.isArray(jobsData?.jobs)?jobsData.jobs:[];
    const inspection=jobs.find(job=>String(job.name||'').includes('Inspector único: todas las pruebas'));
    const publisher=jobs.find(job=>String(job.name||'').includes('Guardar automáticamente informes y capturas en el historial'));
    return inspection?.status==='completed'&&publisher?.status==='in_progress';
  }
  function renderActiveRuns(){
    activeRuns=(latestRuns||[]).filter(run=>isInspectorRun(run)&&['in_progress','queued','waiting','requested'].includes(run.status))
      .sort((a,b)=>Date.parse(b.created_at||0)-Date.parse(a.created_at||0));
    const running=activeRuns.filter(run=>run.status==='in_progress').length;
    const queued=activeRuns.length-running;
    $('overviewRunning').textContent=String(running);
    $('overviewRunningFoot').textContent=running===1?'1 prueba ejecutándose':running+' pruebas ejecutándose';
    $('overviewQueued').textContent=String(queued);
    $('overviewQueuedFoot').textContent=queued===1?'1 prueba esperando turno':queued+' pruebas esperando turno';
    $('activeRunCount').textContent=String(activeRuns.length);
    $('activeRunsSubtitle').textContent=activeRuns.length
      ?running+' en marcha · '+queued+' en cola. Selecciona una para ver sus pasos.'
      :'No hay pruebas en marcha ni en cola. Puedes iniciar una revisión nueva.';
    const list=$('activeRunsList');
    if(!activeRuns.length){
      list.innerHTML='<div class="active-runs-empty"><strong>No hay inspecciones activas</strong>Cuando inicies una prueba, aparecerá aquí con su estado real. El último informe se conserva más abajo.</div>';
      return;
    }
    list.innerHTML=activeRuns.map(run=>{
      const info=statusInfo(run),selected=run.id===activeRun?.id;
      const publicationPending=selected&&publicationApprovalPending(run);
      const publicationIsSaving=selected&&publicationSaving(run);
      const label=publicationPending?'Publicación pendiente':publicationIsSaving?'Guardando capturas':info.label;
      const line=publicationPending?'Pruebas terminadas · esperando aprobación':publicationIsSaving?'Pruebas terminadas · guardando imágenes':run.status==='in_progress'?'En marcha '+runAgeLabel(run):'En cola '+runAgeLabel(run);
      return '<button type="button" class="active-run-card '+(selected?'selected':'')+'" data-active-run="'+esc(run.id)+'" aria-pressed="'+String(selected)+'">'+
        '<span class="active-run-top"><strong class="active-run-number">#'+esc(run.run_number)+'</strong><span class="active-run-status '+info.kind+'"><i></i>'+label+'</span><span class="active-run-time">'+esc(line)+'</span></span>'+
        '<span class="active-run-branch">'+esc(run.head_branch||'Rama desconocida')+' <span>· '+esc(String(run.head_sha||'').slice(0,8))+'</span></span>'+
        '<span class="active-run-track '+(run.status==='in_progress'?'is-running':'is-queued')+'"><i></i></span>'+
        '<span class="active-run-bottom"><span>'+(run.event==='pull_request'?'Pull request':run.event==='workflow_dispatch'?'Iniciada desde el panel':'Ejecución automática')+'</span><b>'+(selected?'DETALLE ABIERTO':'VER DETALLE →')+'</b></span></button>';
    }).join('');
    list.querySelectorAll('[data-active-run]').forEach(button=>button.addEventListener('click',()=>selectActiveRun(button.dataset.activeRun)));
  }
  function selectActiveRun(id){
    const run=activeRuns.find(item=>String(item.id)===String(id));
    if(!run)return;
    selectedRunId=run.id;activeRun=run;progressData=null;jobsData=null;jobsRunId=null;lastJobsFetchAt=0;
    renderActiveRuns();renderRunShell(run);
    if(!fetchBusy)refreshDashboard(true);
  }
  function phaseGuide(name){
    const value=String(name||'');
    if(/Arranque del juego|modelo vikingo/i.test(value))return {title:'Arrancando el juego',detail:'Cargando al vikingo y esperando a que el mundo esté listo.'};
    if(/Texturas|preparación de cámara/i.test(value))return {title:'Comprobando gráficos',detail:'Revisando texturas, materiales y preparación de las cámaras.'};
    if(/Cimentación|estructuras|reparación/i.test(value))return {title:'Midiendo las construcciones',detail:'Comprobando si las casas y estructuras apoyan bien en el terreno.'};
    if(/Referencias costeras|agua|visibilidad/i.test(value))return {title:'Revisando costa y agua',detail:'Comprobando playas, agua, visibilidad y capturas del entorno.'};
    if(/Comparación.*ANTES|ANTES.*DESPUÉS/i.test(value))return {title:'Comparando las versiones',detail:'Preparando las imágenes de antes y después en las cuatro horas.'};
    if(/Inventario|islas|estructuras/i.test(value))return {title:'Contando el mundo',detail:'Buscando islas, objetos y estructuras con sus coordenadas reales.'};
    if(/Informe visual|capturas|cámaras/i.test(value))return {title:'Preparando las evidencias',detail:'Guardando las capturas y el informe de inspección.'};
    return {title:'Comprobando el mundo',detail:value||'Ejecutando las pruebas del Inspector.'};
  }
  function renderSteps(phases,jobSteps){
    const normalized=phases?.length?phases.map(p=>({name:p.name||p.script,status:p.status==='completed'?'passed':p.status,startedAt:p.startedAt,durationMs:p.durationMs,error:p.error})):
      (jobSteps||[]).map(step=>({name:step.name,status:step.status==='completed'?(step.conclusion==='success'?'passed':step.conclusion==='failure'||step.conclusion==='cancelled'?'failed':step.conclusion==='skipped'?'skipped':'completed'):step.status==='in_progress'?'running':'pending',startedAt:step.started_at,completedAt:step.completed_at,conclusion:step.conclusion}));
    const done=normalized.filter(p=>['passed','completed','skipped'].includes(p.status)).length;
    const failed=normalized.filter(p=>p.status==='failed'||p.status==='timed_out').length;
    const running=normalized.find(p=>p.status==='running'||p.status==='in_progress');
    const publicationPending=publicationApprovalPending(activeRun);
    const publicationIsSaving=publicationSaving(activeRun);
    const queued=['queued','waiting','requested'].includes(activeRun?.status)&&!publicationPending&&!publicationIsSaving;
    const percent=normalized.length?Math.round(done/normalized.length*100):null;
    const indeterminate=!queued&&activeRun?.status==='in_progress'&&done===0;
    $('progressValue').textContent=queued?'—':indeterminate?'↻':percent===null?'—':percent+'%';
    $('progressValue').classList.toggle('is-spinning',indeterminate);
    $('progressCircle').style.strokeDashoffset=indeterminate?'141.4':percent===null?'188.5':188.5-(188.5*percent/100);
    $('progressTrack').style.width=indeterminate?'':(percent??0)+'%';
    $('progressTrack').classList.toggle('indeterminate',indeterminate);
    const runningGuide=running?phaseGuide(running.name):null;
    $('runPhaseStatus').textContent=publicationPending?'PRUEBAS TERMINADAS · PUBLICACIÓN PENDIENTE':publicationIsSaving?'GUARDANDO CAPTURAS EN EL HISTORIAL':queued?'EN COLA':running?(failed?'EN CURSO · CON AVISOS':'EN CURSO'):failed?'REVISAR':done===normalized.length&&normalized.length?'COMPLETADA':'PREPARANDO';
    $('runPhaseTitle').textContent=publicationPending?'Esperando aprobación para guardar el historial':publicationIsSaving?'Inspección completada; guardando las imágenes':queued?'Esperando a que GitHub asigne un runner':running?runningGuide.title:failed?failed+' comprobación(es) necesitan revisión':done===normalized.length&&normalized.length?'Inspección completada':'Preparando la siguiente fase';
    $('runPhaseDescription').textContent=publicationPending
      ?'Esta es una ejecución anterior que todavía espera aprobación para publicar el historial.'
      :publicationIsSaving
        ?'Las pruebas han terminado. El Centro está guardando las imágenes verificadas y la comparación para que puedas abrirlas y usar el deslizador.'
      :queued
        ?'La prueba está en cola. Todavía no ha empezado; el porcentaje aparecerá cuando GitHub publique sus pasos.'
      :running
        ?runningGuide.detail+' Tiempo en esta fase: '+formatElapsed(Date.now()-Date.parse(running.startedAt||new Date().toISOString()))+'. '+(done?done+' fase(s) terminadas.':'Aún no hay fases terminadas; mostramos actividad, no un 0% engañoso.')
        :failed?'Hay resultados que necesitan revisión. Abre los pasos para ver cuáles.':done===normalized.length&&normalized.length?'Todas las fases publicadas han terminado.':'Los pasos aparecerán aquí conforme avance la prueba.';
    if(!normalized.length){
      $('stepList').innerHTML='<div class="empty-state"><div><strong>'+(queued?'Esperando turno':activeRun?.status==='in_progress'?'La prueba está en marcha':'Sin pasos publicados')+'</strong>'+(queued?'GitHub todavía no ha iniciado esta ejecución.':activeRun?.status==='in_progress'?'GitHub aún no ha publicado el detalle de sus pasos. Se actualizará automáticamente.':'No hay pasos disponibles para esta ejecución.')+'</div></div>';
      return;
    }
    $('stepList').innerHTML=normalized.map(p=>{
      const passed=['passed','completed','skipped'].includes(p.status),bad=['failed','timed_out'].includes(p.status),now=['running','in_progress'].includes(p.status);
      const icon=passed?'✓':bad?'!':now?'<span class="spin"></span>':'·';
      const label=bad?'Necesita revisión':passed?(p.status==='skipped'?'Omitida':'Terminada'):now?'En curso':'Pendiente';
      const friendly=phaseGuide(p.name);
      return '<div class="step '+(passed?'done':bad?'failed':now?'current':'')+'"><span class="step-icon">'+icon+'</span><span class="step-name">'+esc(friendly.title)+(p.error?'<br><small>'+esc(p.error)+'</small>':'')+'</span><span class="step-time">'+(p.durationMs!=null?formatElapsed(p.durationMs):label)+'</span></div>';
    }).join('');
  }
  function statusName(s){return ({pending:'Pendiente',queued:'En cola',running:'En curso',in_progress:'En curso',skipped:'Omitida',failed:'Fallida'})[s]||s||'Pendiente';}

  function readApiCache(url){
    let cached=apiResponseCache.get(url);
    if(cached?.data)return cached;
    try{
      const raw=sessionStorage.getItem(API_CACHE_PREFIX+url);
      if(raw){
        const stored=JSON.parse(raw);
        if(stored&&stored.data&&Date.now()-Number(stored.savedAt||0)<7*24*60*60*1000){
          cached={data:stored.data,savedAt:stored.savedAt||0};
          apiResponseCache.set(url,cached);
          return cached;
        }
      }
    }catch(_){}
    return null;
  }
  function writeApiCache(url,data){
    const cached={data,savedAt:Date.now()};
    apiResponseCache.set(url,cached);
    // Keep only the public run list between visits. Job details remain in memory
    // to avoid growing session storage with large workflow payloads.
    if(url.endsWith('/actions/runs?per_page=100')||url===API+'/contents/runs?ref='+STATUS_BRANCH){
      try{
        const serialized=JSON.stringify(cached);
        if(serialized.length<1800000)sessionStorage.setItem(API_CACHE_PREFIX+url,serialized);
      }catch(_){}
    }
  }
  async function apiGet(url){
    const cached=readApiCache(url);
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{
      // These are public read-only endpoints. Send a plain CORS GET: custom
      // headers and stored credentials trigger a browser preflight and can make
      // the dashboard appear offline even though the public API is reachable.
      const response=await fetch(url,{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal
      });
      if(response.status===304&&cached)return cached.data;
      if((response.status===403||response.status===429)&&cached){
        usedCachedApiResponse=true;
        lastApiFailure='GitHub está limitando temporalmente las consultas ('+response.status+').';
        return cached.data;
      }
      if(!response.ok)throw new Error('GitHub API '+response.status);
      const data=await response.json();
      writeApiCache(url,data);
      lastApiFailure='';
      return data;
    }catch(error){
      if(cached){
        usedCachedApiResponse=true;
        lastApiFailure=controller.signal.aborted?'La consulta a GitHub agotó el tiempo de espera.':String(error&&error.message||error);
        return cached.data;
      }
      if(controller.signal.aborted)throw new Error('GitHub no respondió en 9 segundos.');
      throw error;
    }finally{
      window.clearTimeout(timeout);
    }
  }
  async function fetchProgress(run){
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),6000);
    try{
      const response=await fetch(RAW+'/runs/'+run.id+'.json?cache='+Date.now(),{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal
      });
      if(response.ok)return await response.json();
    }catch(_){}
    finally{window.clearTimeout(timeout);}
    return null;
  }
  async function fetchLiveCaptureProgress(run,force=false){
    const runId=String(run?.id||'');
    if(!/^\d+$/.test(runId))return null;
    const now=Date.now();
    if(!force&&liveCaptureProgressRunId===runId&&now-lastLiveCaptureLookupAt<3000)return liveCaptureProgressData;
    lastLiveCaptureLookupAt=now;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),4500);
    try{
      const response=await fetch(RAW+'/active-capture-progress.json?cache='+now,{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal
      });
      if(!response.ok)return null;
      const snapshot=await response.json();
      if(String(snapshot?.runId||'')!==runId)return null;
      liveCaptureProgressData=snapshot;
      liveCaptureProgressRunId=runId;
      return snapshot;
    }catch(_){return null;}
    finally{window.clearTimeout(timeout);}
  }
  function renderLiveCapturePreview(){
    const live=liveCaptureProgressData;
    const panel=$('liveCapturePreview');
    if(!panel)return;
    const validStatus=['running','completed'].includes(String(live?.status||''));
    const livePairs=Array.isArray(live.livePairs)?live.livePairs:[];
    const latest=[...livePairs].reverse().find(pair=>
      pair?.cameraVerified===true&&pair?.cameraReadback?.activeCameraMatchesCapture===true&&
      safeComparisonUrl(pair.beforeUrl)&&safeComparisonUrl(pair.afterUrl)
    );
    const beforeUrl=latest?safeComparisonUrl(latest.beforeUrl):'';
    const afterUrl=latest?safeComparisonUrl(latest.afterUrl):'';
    const progress=live.progress||{};
    const percent=Math.max(0,Math.min(100,Number(progress.percent)||0));
    const before=Math.max(0,Number(progress.beforeVerified)||0);
    const after=Math.max(0,Number(progress.afterVerified)||0);
    const expected=Math.max(1,Number(progress.expected)||Number(live?.capturePlan?.framesPerBuild)||24);
    panel.hidden=!(validStatus&&(live.status==='running'||latest));
    if(!validStatus)return;
    const setPreview=(imageId,placeholderId,url,alt)=>{
      const image=$(imageId),placeholder=$(placeholderId),safeUrl=safeComparisonUrl(url);
      if(!image)return;
      if(safeUrl){
        if(image.dataset.captureUrl!==safeUrl){image.src=safeUrl;image.dataset.captureUrl=safeUrl;}
        image.alt=alt;
        if(placeholder)placeholder.hidden=true;
      }else{
        image.removeAttribute('src');image.dataset.captureUrl='';
        if(placeholder)placeholder.hidden=false;
      }
    };
    setPreview('liveBeforePreview','liveBeforePlaceholder',beforeUrl,'Captura ANTES · '+(latest?.zoneLabel||'Isla 1'));
    setPreview('liveAfterPreview','liveAfterPlaceholder',afterUrl,'Captura DESPUÉS · '+(latest?.zoneLabel||'Isla 1'));
    $('liveCaptureStatus').textContent=live.status==='running'?'CAPTURANDO':'COMPLETADO';
    $('liveCapturePairLabel').textContent=latest
      ?(latest.zoneLabel||latest.zoneId||'Isla 1')+' · '+(PHASES.find(phase=>phase.id===latest.phaseId)?.label||latest.phaseId||'Hora no indicada')
      :'Esperando la primera pareja con cámara verificada…';
    $('liveCaptureProgressText').textContent=Math.round(percent)+'% · ANTES '+before+'/'+expected+' · DESPUÉS '+after+'/'+expected;
    const bar=$('liveCaptureProgressBar');
    if(bar)bar.style.width=percent+'%';
    const track=panel.querySelector('[role="progressbar"]');
    if(track)track.setAttribute('aria-valuenow',String(Math.round(percent)));
  }
  function scheduleLiveCapturePolling(run){
    const runId=String(run?.id||'');
    if(!/^\d+$/.test(runId)){
      if(liveCapturePollTimer)window.clearInterval(liveCapturePollTimer);
      liveCapturePollTimer=null;liveCapturePollKey='';
      return;
    }
    const liveInterval=run.status==='in_progress'?3500:0;
    const pollKey=runId+':'+run.status;
    if(liveCapturePollKey===pollKey&&liveCapturePollTimer)return;
    if(liveCapturePollTimer)window.clearInterval(liveCapturePollTimer);
    liveCapturePollTimer=null;
    liveCapturePollKey=pollKey;
    if(liveCaptureProgressRunId===runId&&liveCaptureProgressData)renderLiveCapturePreview();
    if(liveInterval>0){
      const refreshLive=async()=>{
        if(liveCapturePollBusy||document.visibilityState!=='visible')return;
        liveCapturePollBusy=true;
        try{
          const snapshot=await fetchLiveCaptureProgress(run);
          if(snapshot)renderLiveCapturePreview();
        }finally{liveCapturePollBusy=false;}
      };
      refreshLive();
      liveCapturePollTimer=window.setInterval(()=>refreshDashboard(false),liveInterval);
    }
  }
  async function fetchComparisonIndex(runId){
    const id=String(runId||'');
    if(!/^\d+$/.test(id))return null;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch(RAW+'/runs/'+id+'-comparison.json?cache='+Date.now(),{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal
      });
      if(response.ok)return await response.json();
    }catch(_){}
    finally{window.clearTimeout(timeout);}
    return null;
  }
  function hasVerifiedCommonCameraReference(phase){
    const keys=['x','y','z','targetX','targetY','targetZ'];
    const hasCoordinates=camera=>keys.every(key=>camera&&camera[key]!==null&&camera[key]!==undefined&&camera[key]!==''&&Number.isFinite(Number(camera[key])));
    const reference=phase?.referenceCamera||null;
    // A valid capture on each build is not enough: both readbacks must explicitly
    // confirm the same shared reference pose before the UI claims camera synchronization.
    if(phase?.before?.referenceCameraVerified===true&&phase?.after?.referenceCameraVerified===true&&hasCoordinates(reference))return true;
    const before=phase?.before?.camera||{},after=phase?.after?.camera||{};
    return hasCoordinates(before)&&hasCoordinates(after)&&keys.every(key=>Math.abs(Number(before[key])-Number(after[key]))<=.001);
  }
  function countVerifiedComparisonPairs(data){
    return (data?.zones||[]).reduce((total,zone)=>total+
      (Array.isArray(zone.phases)?zone.phases.filter(row=>row?.before?.cameraVerified===true&&row?.after?.cameraVerified===true).length:0),0);
  }
  function mergePublishedComparisonSets(original,focused,catalog,recent=null,latest=null,history=[]){
    const namespace=(data,prefix,label)=>{
      const previews={};
      const zones=(data.zones||[]).map(zone=>{
        const id=prefix+':'+zone.id;
        previews[id]=data.previews?.[zone.id]||zone.previews||{};
        return {...zone,id,label:label+' · '+(zone.label||zone.id),
          captureReview:data.review||null,captureRunId:String(data.runId||''),
          captureGeneratedAt:data.generatedAt||null};
      });
      return {zones,previews,review:data.review||null,runId:String(data.runId||''),generatedAt:data.generatedAt||null};
    };
    const latestIsSeparate=!!(latest&&String(latest.runId)!==String(recent?.runId||''));
    const latestSet=latestIsSeparate?namespace(latest,'latest','ÚLTIMA TANDA PUBLICADA'):{zones:[],previews:{}};
    const recentSet=recent?namespace(recent,'recent','TANDA RECIENTE'):{zones:[],previews:{}};
    const historySets=(history||[]).map(item=>{
      const data=item?.data;
      if(!data)return {zones:[],previews:{}};
      const label=String(item.entry?.label||('HISTORIAL · LOTE #'+data.runId));
      return namespace(data,'history-'+String(data.runId),label);
    });
    const detail=namespace(focused,'focus','PRIMEROS PLANOS ENLAZADOS');
    const archive=namespace(original,'original','ARCHIVO ORIGINAL');
    const zones=[...latestSet.zones,...recentSet.zones,...historySets.flatMap(set=>set.zones),...detail.zones,...archive.zones];
    const historyAssetCount=(history||[]).reduce((sum,item)=>sum+Number(item.data?.previewPersistence?.assets||0),0);
    return {
      schema:1,runId:latest?.runId||recent?.runId||history?.[0]?.data?.runId||focused.runId,
      builds:latest?.builds||recent?.builds||history?.[0]?.data?.builds||focused.builds||original.builds,
      captureReview:latestIsSeparate?latest?.review||null:(recent?.review||null),
      captureRunId:String(latestIsSeparate?latest?.runId||'':recent?.runId||''),
      captureGeneratedAt:latestIsSeparate?latest?.generatedAt||null:(recent?.generatedAt||null),
      zones,previews:{...latestSet.previews,...recentSet.previews,...Object.assign({},...historySets.map(set=>set.previews)),...detail.previews,...archive.previews},
      sourceSets:{
        originalRunId:String(original.runId),originalPairCount:countVerifiedComparisonPairs(original),
        focusedRunId:String(focused.runId),focusedPairCount:countVerifiedComparisonPairs(focused),
        recentRunId:String(recent?.runId||''),recentPairCount:recent?countVerifiedComparisonPairs(recent):0,
        latestRunId:String(latestIsSeparate?latest?.runId||'':''),latestPairCount:latestIsSeparate?countVerifiedComparisonPairs(latest):0,
        historyRuns:(history||[]).map(item=>({runId:String(item.data?.runId||''),pairCount:countVerifiedComparisonPairs(item.data),label:String(item.entry?.label||''),generatedAt:item.data?.generatedAt||null})),
        historyPairCount:(history||[]).reduce((sum,item)=>sum+countVerifiedComparisonPairs(item.data),0),
        latestIncluded:latestIsSeparate,recentIndependent:!!recent,matchedCameras:focused.matchedCameras===true,
        recentMatchedToOriginalArchive:recent?recent.matchedCameras===true:null,
        latestMatchedToOriginalArchive:latestIsSeparate?latest?.matchedCameras===true:(latest?latest.matchedCameras===true:null),
        recentUsesSameRuntimeCameraReplay:recent?.capturePlan?.cameraMatching==='same-runtime-camera-replay',
        latestUsesSameRuntimeCameraReplay:latestIsSeparate?latest?.capturePlan?.cameraMatching==='same-runtime-camera-replay':(latest?latest.capturePlan?.cameraMatching==='same-runtime-camera-replay':false)
      },
      previewPersistence:{
        status:'published',completeness:'complete',complete:true,zones:zones.length,
        assets:Number(latestIsSeparate?(latest?.previewPersistence?.assets||0):0)+Number(recent?.previewPersistence?.assets||0)+historyAssetCount+Number(focused.previewPersistence?.assets||0)+Number(original.previewPersistence?.assets||0),
        historyUrl:(latestIsSeparate?latest?.previewPersistence?.historyUrl:null)||recent?.previewPersistence?.historyUrl||history?.[0]?.data?.previewPersistence?.historyUrl||focused.previewPersistence?.historyUrl||original.previewPersistence?.historyUrl||null,
        publishedAt:(latestIsSeparate?latest?.previewPersistence?.publishedAt:null)||recent?.previewPersistence?.publishedAt||history?.[0]?.data?.previewPersistence?.publishedAt||focused.previewPersistence?.publishedAt||original.previewPersistence?.publishedAt||null,
        assetMode:'cumulative-archive-plus-all-verified-capture-batches'
      },
      capturePlan:latestIsSeparate?latest.capturePlan:recent?.capturePlan||history?.[0]?.data?.capturePlan||focused.capturePlan||null
    };
  }
  async function loadComparisonCatalog(force=false){
    if(!force&&originalComparisonData&&focusedComparisonData&&
       (!comparisonCatalog?.recent||recentComparisonData)&&(!comparisonCatalog?.latest||latestComparisonData)&&
       historyCatalogLoaded&&
       Date.now()-lastCatalogLookupAt<120000)return true;
    lastCatalogLookupAt=Date.now();
    try{
      const response=await fetch(RAW+'/comparison-catalog.json?cache='+Date.now(),{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store'
      });
      if(!response.ok)return false;
      const catalog=await response.json();
      const originalId=String(catalog?.original?.runId||'');
      const focusedId=String(catalog?.focused?.runId||'');
      const recentId=String(catalog?.recent?.runId||'');
      const latestId=String(catalog?.latest?.runId||'');
      if(catalog?.schema!==1||!/^\d+$/.test(originalId)||!/^\d+$/.test(focusedId)||
         catalog?.focused?.matchedCameras!==true||String(catalog?.focused?.sourceOriginalRunId||'')!==originalId||
         Number(catalog?.original?.pairCount)!==104||Number(catalog?.focused?.pairCount)!==16)return false;
      const allowedScopes=['capture-batch','island-coast-closeup-24','island-coast-40','island-coast-smoke-4','single-view','single-coast-zone','full','matched-original-16'];
      const isValidCatalogEntry=(entry)=>{
        const id=String(entry?.runId||'');
        return /^\d+$/.test(id)&&Number.isInteger(Number(entry?.pairCount))&&Number(entry.pairCount)>0&&
          allowedScopes.includes(String(entry?.captureScope||''))&&
          (!entry.indexPath||entry.indexPath==='runs/'+id+'-comparison.json');
      };
      if(catalog?.recent&&!isValidCatalogEntry(catalog.recent))return false;
      if(catalog?.latest&&!isValidCatalogEntry(catalog.latest))return false;
      const historyEntries=Array.isArray(catalog?.history)?catalog.history.filter(isValidCatalogEntry):[];
      const uniqueHistoryEntries=historyEntries.filter((entry,index,all)=>
        all.findIndex(other=>String(other.runId)===String(entry.runId))===index&&
        String(entry.runId)!==originalId&&String(entry.runId)!==focusedId&&
        String(entry.runId)!==recentId&&String(entry.runId)!==latestId
      ).sort((a,b)=>(Date.parse(b.generatedAt||'')||0)-(Date.parse(a.generatedAt||'')||0)).slice(0,40);
      const [original,focused,recent,latest]=await Promise.all([
        fetchComparisonIndex(originalId),fetchComparisonIndex(focusedId),
        recentId?fetchComparisonIndex(recentId):Promise.resolve(null),
        latestId?fetchComparisonIndex(latestId):Promise.resolve(null)
      ]);
      if(!hasPublishedComparison(original)||!hasPublishedComparison(focused))return false;
      if(String(original.runId)!==originalId||String(focused.runId)!==focusedId||
         String(focused.sourceOriginalRunId||focused.capturePlan?.referenceRunId||'')!==originalId||
         countVerifiedComparisonPairs(original)!==104||countVerifiedComparisonPairs(focused)!==16)return false;
      const referencePairs=(focused.zones||[]).reduce((total,zone)=>total+
        (zone.phases||[]).filter(row=>row?.before?.referenceCameraVerified===true&&row?.after?.referenceCameraVerified===true).length,0);
      if(referencePairs!==16)return false;
      const recentValid=!!(recentId&&hasPublishedComparison(recent)&&String(recent.runId)===recentId&&
         recent.capturePlan?.scope===String(catalog.recent?.captureScope||'')&&
         recent.previewPersistence?.completeness==='complete'&&
         countVerifiedComparisonPairs(recent)===Number(catalog.recent?.pairCount));
      const latestValid=!!(latestId&&hasPublishedComparison(latest)&&String(latest.runId)===latestId&&
         latest.capturePlan?.scope===String(catalog.latest?.captureScope||'')&&
         latest.previewPersistence?.completeness==='complete'&&
         countVerifiedComparisonPairs(latest)===Number(catalog.latest?.pairCount));
      const validHistory=[];
      let invalidHistoryCount=0;
      for(let offset=0;offset<uniqueHistoryEntries.length;offset+=6){
        const chunk=uniqueHistoryEntries.slice(offset,offset+6);
        const records=await Promise.all(chunk.map(async entry=>({
          entry,data:await fetchComparisonIndex(entry.runId)
        })));
        for(const record of records){
          const data=record.data,entry=record.entry;
          const valid=!!(hasPublishedComparison(data)&&String(data.runId)===String(entry.runId)&&
            data.capturePlan?.scope===String(entry.captureScope||'')&&
            data.previewPersistence?.completeness==='complete'&&
            countVerifiedComparisonPairs(data)===Number(entry.pairCount));
          if(valid)validHistory.push(record);
          else invalidHistoryCount++;
        }
      }
      comparisonCatalogWarning=(recentId&&!recentValid)||(latestId&&!latestValid)||invalidHistoryCount>0
        ?'Algunas tandas no se han podido validar ahora mismo. El resto del archivo histórico sigue disponible.'
        :'';
      const previousLatestId=String(comparisonCatalog?.latest?.runId||'');
      const availableRecent=recentValid?recent:null;
      const availableLatest=latestValid?latest:null;
      comparisonCatalog=catalog;
      originalComparisonData=original;
      focusedComparisonData=focused;
      recentComparisonData=availableRecent;
      latestComparisonData=availableLatest;
      historyComparisonData=validHistory;
      historyCatalogLoaded=true;
      publishedComparisonData=mergePublishedComparisonSets(original,focused,catalog,availableRecent,availableLatest,validHistory);
      const newestAvailable=availableLatest||availableRecent;
      if(newestAvailable?.zones?.length&&String(newestAvailable.runId)!==previousLatestId){
        const prefix=availableLatest&&String(availableLatest.runId)!==String(availableRecent?.runId||'')?'latest:':'recent:';
        const defaultLatestZone=newestAvailable.zones.find(zone=>/wet-dry-transition/.test(String(zone.id||'')))||newestAvailable.zones[0];
        activeCompareZone=prefix+defaultLatestZone.id;
      }
      publishedComparisonRun={id:newestAvailable?.runId||historyComparisonData[0]?.data?.runId||focusedId,status:'completed',
        name:'Últimas capturas, historial acumulado y archivo original'};
      lastPublishedComparisonLookupAt=Date.now();
      return true;
    }catch(_){return false;}
  }
  async function fetchComparisonProgress(run){
    if(!run?.id)return null;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch(RAW+'/runs/'+run.id+'-comparison.json?cache='+Date.now(),{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal
      });
      if(response.ok)return await response.json();
    }catch(_){}
    finally{window.clearTimeout(timeout);}
    return null;
  }
  async function loadPublishedComparison(preferredRun=null,force=false){
    if(!force&&publishedComparisonData&&Date.now()-lastPublishedComparisonLookupAt<120000)return publishedComparisonData;
    if(await loadComparisonCatalog(force))return publishedComparisonData;
    const candidates=[
      ...(preferredRun?.status==='completed'?[preferredRun]:[]),
      ...(latestRuns||[]).filter(run=>run.status==='completed'&&isInspectorRun(run)&&
        (!preferredRun||String(run.id)!==String(preferredRun.id)))
    ].filter((run,index,all)=>all.findIndex(item=>String(item.id)===String(run.id))===index).slice(0,5);
    const records=await Promise.all(candidates.map(async candidate=>({
      candidate,record:await fetchComparisonProgress(candidate)
    })));
    for(const item of records){
      const comparison=item.record?.results?.beforeAfter||item.record?.beforeAfter||item.record;
      if(hasPublishedComparison(comparison)){
        publishedComparisonData=comparison;
        publishedComparisonRun=item.candidate;
        lastPublishedComparisonLookupAt=Date.now();
        return comparison;
      }
    }
    lastPublishedComparisonLookupAt=Date.now();
    return publishedComparisonData;
  }
  function findLatestInspectorRun(runs){
    const matching=(runs||[]).filter(isInspectorRun);
    const live=matching.filter(run=>['in_progress','queued','waiting','requested'].includes(run.status));
    const selected=live.find(run=>String(run.id)===String(selectedRunId));
    return selected||live.find(run=>run.status==='in_progress')||live[0]||matching[0]||null;
  }
  function hasUsableReport(manifest){return !!(manifest?.finishedAt&&((manifest.results?.custom?.islands?.length||0)>0||(manifest.results?.beforeAfter?.phases?.length||0)>0||Object.keys(manifest.results?.beforeAfter?.previews||{}).length>0));}
  async function loadLastGoodManifest(excludeRunId=null,force=false){
    if(!force&&lastGoodManifest&&lastGoodRun&&Date.now()-lastGoodLookupAt<180000)return lastGoodManifest;
    const candidates=(latestRuns||[]).filter(r=>r.id!==excludeRunId&&r.status==='completed'&&r.conclusion==='success'&&r.event!=='pull_request'&&(r.name?.includes('Inspector único')||r.path?.includes(WORKFLOW))).slice(0,5);
    const reports=await Promise.all(candidates.map(async candidate=>({candidate,report:await fetchProgress(candidate)})));
    for(const item of reports){
      if(hasUsableReport(item.report)){
        lastGoodManifest=item.report;lastGoodRun=item.candidate;lastGoodLookupAt=Date.now();
        return item.report;
      }
    }
    lastGoodLookupAt=Date.now();return lastGoodManifest;
  }
  function composeDisplayManifest(live,fallback){
    if(!fallback)return live?{...live,_sourceRun:activeRun,_isLastGood:false}:null;
    const lr=live?.results||{},old=fallback.results||{};
    const custom=((lr.custom?.islands?.length||0)>0||(lr.custom?.structures?.length||0)>0)?lr.custom:old.custom;
    const lba=lr.beforeAfter||{},oba=old.beforeAfter||{};
    const hasVisual=(lba.phases?.length||0)>0||Object.keys(lba.previews||{}).length>0||!!lba.builds?.after?.performance?.samples?.length;
    const beforeAfter=hasVisual?{...oba,...lba,previews:{...(oba.previews||{}),...(lba.previews||{})},builds:{...(oba.builds||{}),...(lba.builds||{})},phases:lba.phases?.length?lba.phases:oba.phases}:oba;
    const results={...old,...lr,custom,beforeAfter};
    for(const key of ['player','texture','grounding','coastal'])if(!lr[key]||!Object.keys(lr[key]||{}).length)results[key]=old[key];
    const liveFinished=hasUsableReport(live);
    return {...(liveFinished?fallback:live||fallback),...(live||{}),results,phases:live?.phases?.length?live.phases:fallback.phases,_sourceRun:liveFinished?activeRun:lastGoodRun,_isLastGood:!liveFinished&&!!lastGoodRun&&lastGoodRun.id!==activeRun?.id};
  }
  function renderLastGoodNotice(display){
    const source=display?._sourceRun,show=!!(display?._isLastGood&&source);
    $('lastGoodNotice').hidden=!show;if(!show)return;
    const running=activeRuns.filter(run=>run.status==='in_progress').length;
    const queued=activeRuns.length-running;
    $('lastGoodTitle').textContent='Último informe disponible · #'+(source.run_number||'—');
    const stateText=running?running+' prueba(s) en marcha':queued?queued+' prueba(s) en cola':'no hay pruebas activas ahora';
    $('lastGoodDescription').textContent='Se muestran los datos del informe anterior mientras '+stateText+'. Se actualizarán cuando la nueva inspección publique resultados.';
    if(source.conclusion&&source.conclusion!=='success')$('lastGoodDescription').textContent+=' El informe anterior terminó con avisos o fallos.';
    $('lastGoodRun').textContent='INFORME #'+(source.run_number||'—');
  }
  async function refreshDashboard(force=false){
    if(fetchBusy){if(force)refreshQueued=true;return;}fetchBusy=true;usedCachedApiResponse=false;
    try{
      const now=Date.now();
      const listUrl=API+'/actions/runs?per_page=100';
      const listCache=readApiCache(listUrl);
      const metadataInterval=activeRun?.status==='in_progress'?(listCache?45000:60000):activeRun?.status==='queued'?90000:(listCache?120000:180000);
      const needRunRefresh=force||!lastRunsFetchAt||now-lastRunsFetchAt>=metadataInterval;
      if(needRunRefresh){
        lastRunsFetchAt=Date.now();
        const list=await apiGet(listUrl);
        latestRuns=(list.workflow_runs||[]).filter(isInspectorRun);
        activeRuns=latestRuns.filter(run=>isInspectorRun(run)&&['in_progress','queued','waiting','requested'].includes(run.status));
        activeRun=findLatestInspectorRun(latestRuns);
        selectedRunId=activeRun?.id??null;
        renderActiveRuns();
        renderRunShell(activeRun);
      }
      const run=activeRun;
      scheduleLiveCapturePolling(run);
      const liveCapturePromise=run?.status==='in_progress'?fetchLiveCaptureProgress(run,force):Promise.resolve(null);
      const comparisonNeedsRefresh=!publishedComparisonData||
        (run?.status==='completed'&&String(publishedComparisonRun?.id)!==String(run.id))||
        Date.now()-lastPublishedComparisonLookupAt>120000;
      await loadPublishedComparison(run,comparisonNeedsRefresh);
      await loadPublishedCoastalDiagnostics(force);
      renderCoastalDiagnostics(publishedCoastalData);
      if(!run){
        await loadLastGoodManifest(null,force&&!lastGoodManifest);
        const display=composeDisplayManifest(null,lastGoodManifest);renderLastGoodNotice(display);
        renderRunShell(null);renderEvidence(display);renderCompare(display);renderRadar(display);renderTelemetry(display);
        $('updatedAt').textContent='Sin ejecuciones recientes';
        setConnection(usedCachedApiResponse?'Datos guardados':'GitHub conectado',!usedCachedApiResponse,usedCachedApiResponse?(lastApiFailure||'Se muestran los últimos datos disponibles del navegador.'):'Lectura pública de GitHub verificada.');lastError=null;return;
      }
      const progressInterval=run.status==='in_progress'?15000:run.status==='queued'?45000:180000;
      const shouldRefreshProgress=force||progressRunId!==run.id||progressRunStatus!==run.status||now-lastProgressFetchAt>=progressInterval;
      let manifest=progressData&&progressRunId===run.id?progressData:null;
      if(shouldRefreshProgress){
        lastProgressFetchAt=Date.now();
        manifest=await fetchProgress(run);
        progressData=manifest;
        progressRunId=run.id;
        progressRunStatus=run.status;
      }
      if(hasUsableReport(manifest)){lastGoodManifest=manifest;lastGoodRun=run;lastGoodLookupAt=Date.now();}
      else await loadLastGoodManifest(run.id,force&&!lastGoodManifest);
      const displayManifest=composeDisplayManifest(manifest,lastGoodManifest);
      renderLastGoodNotice(displayManifest);
      let jobs={jobs:[]},jobsError=null;
      // A pull_request run cannot safely publish a progress manifest with a write token.
      // Poll the public Actions jobs endpoint frequently instead of leaving a stale
      // "Preparación" card on screen for minutes.
      const jobsUrl=API+'/actions/runs/'+run.id+'/jobs?per_page=100';
      const jobsCache=readApiCache(jobsUrl);
      const jobsInterval=run.status==='in_progress'?(jobsCache?45000:60000):run.status==='queued'?90000:180000;
      const shouldRefreshJobs=force||jobsRunId!==run.id||now-lastJobsFetchAt>=jobsInterval;
      if(shouldRefreshJobs){
        lastJobsFetchAt=Date.now();
        try{
          jobs=await apiGet(jobsUrl);
          jobsData=jobs;jobsRunId=run.id;lastJobsFetchAt=Date.now();
          renderActiveRuns();
        }catch(error){
          jobsError=error;
          if(jobsData&&jobsRunId===run.id)jobs=jobsData;
        }
      }else if(jobsData&&jobsRunId===run.id){
        jobs=jobsData;
      }
      const phases=manifest?.phases||[];
      const allSteps=(jobs.jobs||[]).flatMap(job=>(job.steps||[]).map(step=>({...step,jobName:job.name})));
      renderSteps(phases,allSteps);
      renderEvidence(displayManifest);
      renderCompare(displayManifest);
      renderRadar(displayManifest);
      renderTelemetry(displayManifest);
      const liveCapture=await liveCapturePromise;
      if(liveCapture)renderLiveCapturePreview();
      if(liveCapture?.status==='running'&&liveCapture.progress){
        const live=liveCapture.progress;
        const percent=Math.max(0,Math.min(100,Number(live.percent)||0));
        const before=Math.max(0,Number(live.beforeVerified)||0);
        const after=Math.max(0,Number(live.afterVerified)||0);
        const etaMs=Number(live.estimatedRemainingMs);
        const eta=Number.isFinite(etaMs)&&etaMs>=0?' · quedan '+formatElapsed(etaMs):'';
        const progressMessage='Capturas en curso: '+Math.round(percent)+'% · ANTES '+before+' · DESPUÉS '+after+eta;
        setCaptureSaveStatus(progressMessage);
        if($('captureCloseup24Status'))$('captureCloseup24Status').textContent=progressMessage;
      }else if(liveCapture?.status==='completed'){
        const completionMessage='Capturas completadas · '+Math.max(0,Number(liveCapture.progress?.verifiedPairs)||0)+' parejas verificadas.';
        setCaptureSaveStatus(completionMessage);
        if($('captureCloseup24Status'))$('captureCloseup24Status').textContent=completionMessage;
      }
      const latest=jobs.jobs?.find(job=>job.status==='in_progress');
      const current=latest?.steps?.find(step=>step.status==='in_progress');
      if(!phases.length&&!allSteps.length&&run.status==='in_progress'){
        $('runPhaseTitle').textContent='Runner activo · detalle pendiente';
        $('runPhaseDescription').textContent=jobsError
          ?'GitHub no ha permitido leer los pasos ('+jobsError.message+'). La ejecución sigue marcada como activa; no se inventa un porcentaje.'
          :'El runner está activo, pero GitHub aún no ha devuelto sus pasos. Se volverán a consultar en 15 segundos.';
        $('progressValue').textContent='↻';
        $('progressValue').classList.add('is-spinning');
        $('runPhaseStatus').textContent='EN CURSO';
        $('progressCircle').style.strokeDashoffset='141.4';
        $('progressTrack').style.width='';
        $('progressTrack').classList.add('indeterminate');
        $('stepList').innerHTML='<div class="empty-state"><div><strong>Auditoría en ejecución</strong>Esperando los pasos reales de GitHub Actions. No se muestra un 0% engañoso ni se inventan fases.</div></div>';
      }else if(!phases.length&&current){
        $('runPhaseDescription').textContent='Paso activo: '+current.name+'. GitHub Actions todavía no expone las subfases internas del proceso.';
      }else if(!phases.length&&run.status==='queued'){
        $('runPhaseDescription').textContent='En cola de GitHub Actions. El runner aún no ha comenzado.';
      }
      $('updatedAt').textContent='Actualizado '+new Date().toLocaleTimeString('es-ES')+' · '+(phases.length?'telemetría interna':allSteps.length?'pasos de GitHub Actions':'estado de ejecución');
      // The run card links to the workflow directly; no separate artifacts element exists.
      setConnection(usedCachedApiResponse?'Datos guardados':'GitHub conectado',!usedCachedApiResponse,usedCachedApiResponse?(lastApiFailure||'Se muestran los últimos datos guardados.'):'Lectura pública de GitHub verificada.');lastError=null;
    }catch(error){
      lastError=error;
      const offline=typeof navigator!=='undefined'&&navigator.onLine===false;
      setConnection(offline?'Sin internet':'GitHub no disponible',false,'No se pudo consultar la lista de ejecuciones: '+String(error&&error.message||error));
      $('updatedAt').textContent='No se pudo actualizar: '+error.message;
      if(!activeRun)$('runPhaseDescription').textContent='No se pudo consultar GitHub. Comprueba la conexión e inténtalo de nuevo.';
    }finally{
      fetchBusy=false;
      if(refreshQueued){refreshQueued=false;window.setTimeout(()=>refreshDashboard(true),0);}
    }
  }
  async function findNewDispatch(existingIds,ref,clickedAt){
    const until=Date.now()+35000;
    while(Date.now()<until){
      try{
        const list=await apiGet(API+'/actions/runs?per_page=100');
        const found=(list.workflow_runs||[]).filter(isInspectorRun).find(r=>!existingIds.has(r.id)&&r.event==='workflow_dispatch'&&r.head_branch===ref&&Date.parse(r.created_at)>=clickedAt-90000);
        if(found){activeRun=found;selectedRunId=found.id;renderRunShell(found);return found;}
      }catch(_){}
      await new Promise(resolve=>setTimeout(resolve,2200));
    }
    return null;
  }
  function openGithubWorkflow(){
    window.open(GITHUB_WORKFLOW,'_blank','noopener');
    setMessage('GitHub se ha abierto. Elige la rama y el nivel de auditoría. Rápido viene seleccionado; el Inspector solo se ejecutará cuando confirmes “Run workflow”. No necesitas un token.','success');
  }
  async function launchInspection(){
    if(launching)return;
    saveToken();
    if(!currentToken){openGithubWorkflow();return;}
    const ref=$('targetBranch').value.trim()||'main';
    const beforeRef=$('beforeRef').value.trim();
    if(!/^[A-Za-z0-9._/-]+$/.test(ref)){setMessage('La rama contiene caracteres no válidos.','error');return;}
    launching=true;$('launchButton').disabled=true;$('launchButton').innerHTML='<span class="spin"></span> Enviando auditoría…';
    setMessage('Enviando la orden a GitHub Actions desde esta página…');
    const existingIds=new Set(latestRuns.map(run=>run.id)),clickedAt=Date.now();
    const inputs={inspection_level:chosenLevel};
    if(beforeRef)inputs.before_ref=beforeRef;
    try{
      const response=await fetch(API+'/actions/workflows/'+WORKFLOW+'/dispatches',{
        method:'POST',
        headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+currentToken,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
        body:JSON.stringify({ref,inputs})
      });
      if(!response.ok){const body=await response.text();throw new Error('GitHub rechazó el inicio ('+response.status+'): '+body.slice(0,260));}
      setMessage('Solicitud aceptada. Localizando la ejecución y conectando su progreso…','success');
      const run=await findNewDispatch(existingIds,ref,clickedAt);
      if(run){setMessage('Auditoría iniciada correctamente. El progreso se actualizará en esta misma página.','success');await refreshDashboard(true);}
      else{setMessage('GitHub aceptó la orden, pero todavía no ha publicado el identificador de ejecución. Se está comprobando el estado en segundo plano.','success');await refreshDashboard(true);}
    }catch(error){setMessage(error.message,'error');}
    finally{launching=false;$('launchButton').disabled=false;$('launchButton').innerHTML='Iniciar inspección <span aria-hidden="true">↗</span>';}
  }
  $('launchButton').addEventListener('click',launchInspection);

  let captureLaunching=false;
  async function launchSingleCapture(){
    if(captureLaunching)return;
    const status=$('captureRunStatus');
    const button=$('captureRunButton');
    saveToken();
    if(!currentToken){
      const details=$('tokenDetails');
      if(details)details.open=true;
      status.textContent='Abre Conexión avanzada, introduce tu token de GitHub con permiso Actions: Read and write y pulsa de nuevo.';
      $('githubToken')?.focus();
      return;
    }
    const island=Number($('captureIslandIndex')?.value||1);
    const profile=$('captureProfile')?.value||'wet-dry-transition';
    const phase=$('capturePhase')?.value||'dawn';
    if(!Number.isInteger(island)||island<1||island>13||!['wet-dry-transition','surf-foam'].includes(profile)||!['dawn','noon','dusk','midnight','all'].includes(phase)){
      status.textContent='Revisa la isla, la vista y la hora seleccionadas.';
      return;
    }
    captureLaunching=true;
    button.disabled=true;
    button.textContent='Enviando captura…';
    status.textContent='Preparando una captura puntual para la isla '+island+'…';
    const existingIds=new Set(latestRuns.map(run=>run.id)),clickedAt=Date.now();
    const inputs={
      inspection_level:'deep',
      capture_only:true,
      capture_island_index:String(island),
      capture_profile:profile,
      capture_phase:phase,
      before_ref:CAPTURE_BASELINE
    };
    try{
      const response=await fetch(API+'/actions/workflows/'+WORKFLOW+'/dispatches',{
        method:'POST',
        headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+currentToken,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
        body:JSON.stringify({ref:CAPTURE_BRANCH,inputs})
      });
      if(!response.ok){
        const body=await response.text();
        throw new Error('GitHub rechazó la captura ('+response.status+'): '+body.slice(0,260));
      }
      activePhase=phase==='all'?'dawn':phase;
      document.querySelectorAll('[data-phase]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.phase===activePhase)));
      status.textContent='Solicitud aceptada. Localizando la captura…';
      const run=await findNewDispatch(existingIds,CAPTURE_BRANCH,clickedAt);
      if(run){
        selectedRunId=run.id;
        activeRun=run;
        status.textContent='Captura en marcha · ejecución #'+(run.run_number||run.id)+'. Al terminar aparecerá guardada aquí.';
        await refreshDashboard(true);
      }else{
        status.textContent='GitHub aceptó la captura. El Centro actualizará el estado cuando aparezca la ejecución.';
        await refreshDashboard(true);
      }
    }catch(error){
      status.textContent='No se pudo iniciar la captura: '+String(error?.message||error);
    }finally{
      captureLaunching=false;
      button.disabled=false;
      button.textContent='Capturar y guardar';
    }
  }
  $('captureRunButton')?.addEventListener('click',launchSingleCapture);
  async function launchIslandCloseup24Capture(){
    if(captureLaunching)return;
    const button=$('captureCloseup24Button');
    const status=$('captureCloseup24Status');
    if(!button||!status)return;
    saveToken();
    if(!currentToken){
      const details=$('tokenDetails');
      if(details)details.open=true;
      status.textContent='Abre Conexión avanzada, introduce tu token de GitHub con permiso Actions: Read and write y vuelve a pulsar.';
      $('githubToken')?.focus();
      return;
    }
    captureLaunching=true;
    button.disabled=true;
    button.textContent='Preparando nueva tanda…';
    status.textContent='Generando REV R02: 24 parejas de Isla 1 · ANTES 0.6.404 → DESPUÉS 0.6.409. La tanda R01 anterior se conservará en recientes e historial.';
    const existingIds=new Set(latestRuns.map(run=>run.id)),clickedAt=Date.now();
    const inputs={
      inspection_level:'deep',
      capture_island_coast_closeup_24:true,
      before_ref:CAPTURE_24_BASELINE
    };
    try{
      const response=await fetch(API+'/actions/workflows/'+WORKFLOW+'/dispatches',{
        method:'POST',
        headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+currentToken,'X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
        body:JSON.stringify({ref:CAPTURE_BRANCH,inputs})
      });
      if(!response.ok){
        const body=await response.text();
        throw new Error('GitHub rechazó la comparación ('+response.status+'): '+body.slice(0,260));
      }
      status.textContent='Solicitud aceptada. Localizando la ejecución…';
      const run=await findNewDispatch(existingIds,CAPTURE_BRANCH,clickedAt);
      if(run){
        selectedRunId=run.id;
        activeRun=run;
        status.textContent='Nueva tanda R02 en marcha · ejecución #'+(run.run_number||run.id)+'. Al finalizar, las imágenes se publicarán directamente en el Centro y R01 seguirá disponible en el historial.';
        await refreshDashboard(true);
      }else{
        status.textContent='GitHub aceptó la nueva tanda R02. El Centro actualizará el estado cuando aparezca la ejecución; R01 se conserva en el historial.';
        await refreshDashboard(true);
      }
    }catch(error){
      status.textContent='No se pudo iniciar la comparación: '+String(error?.message||error);
    }finally{
      captureLaunching=false;
      button.disabled=false;
      button.textContent='Generar nueva tanda · 24 parejas';
    }
  }
  $('captureCloseup24Button')?.addEventListener('click',launchIslandCloseup24Capture);

  function metricDelta(before,after,direction){
    if(!Number.isFinite(Number(before))||!Number.isFinite(Number(after)))return {label:'Sin comparación',kind:'neutral'};
    if(Number(before)===0)return {label:Number(after)===0?'Sin cambio':'Nueva medición: '+number(after),kind:'neutral'};
    const pct=(Number(after)-Number(before))/Math.abs(Number(before))*100;
    const good=direction==='higher'?pct>0:pct<0;
    if(Math.abs(pct)<.5)return {label:'Prácticamente igual',kind:'neutral'};
    return {label:(pct>0?'+':'')+number(pct,0)+'% · '+(good?'mejora':'empeora'),kind:good?'good':'bad'};
  }
  function chartLine(samples,key,nestedKey=null){
    return (samples||[]).map(sample=>{
      const raw=nestedKey?sample?.[nestedKey]?.[key]:sample?.[key];
      if(raw===null||raw===undefined||raw==='')return null;
      const value=Number(raw);
      return Number.isFinite(value)?{value}:null;
    }).filter(Boolean).map((point,index)=>({...point,index}));
  }
  function svgLine(points,mapY,color,dash=''){
    if(!points.length)return '';
    const width=628,left=48,right=676,top=18,bottom=178;
    const lastIndex=Math.max(1,points[points.length-1]?.index||0);
    const coords=points.map(point=>{
      const x=left+(points.length===1?(right-left)/2:point.index/lastIndex*(right-left));
      return x.toFixed(1)+','+mapY(point.value,top,bottom).toFixed(1);
    }).join(' ');
    return '<polyline points="'+coords+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
  }
  function renderPerformanceGraph(before,after){
    const svg=$('performanceChart');
    const bf=chartLine(before?.samples,'fps'),af=chartLine(after?.samples,'fps');
    const bm=chartLine(before?.samples,'p95','frameTiming'),am=chartLine(after?.samples,'p95','frameTiming');
    const allFps=[...bf,...af].map(p=>p.value),allMs=[...bm,...am].map(p=>p.value);
    if(!allFps.length&&!allMs.length){
      svg.innerHTML='<text x="360" y="112" text-anchor="middle" class="chart-empty">La inspección profunda todavía no ha publicado muestras.</text>';
      $('performanceSummary').textContent=activeRun?.status==='in_progress'?'La prueba aún está trabajando. Las muestras aparecerán al llegar a la fase de rendimiento.':'Esta ejecución no publicó muestras de rendimiento. Consulta sus evidencias.';
      return;
    }
    const maxFps=Math.max(75,Math.ceil(Math.max(60,...allFps)/15)*15);
    const maxMs=Math.max(33.2,Math.ceil(Math.max(16.6,...allMs)/10)*10);
    const yFps=v=>178-(v/maxFps)*160,yMs=v=>178-(v/maxMs)*160;
    const grid=[0,1,2,3,4].map(i=>{
      const y=18+i*40;
      return '<line x1="48" y1="'+y+'" x2="676" y2="'+y+'" class="chart-grid-line"/>';
    }).join('');
    const fpsTarget=yFps(60),msTarget=yMs(16.6);
    svg.innerHTML=grid+
      '<line x1="48" y1="'+fpsTarget+'" x2="676" y2="'+fpsTarget+'" class="chart-target"/>'+
      '<line x1="48" y1="'+msTarget+'" x2="676" y2="'+msTarget+'" class="chart-target chart-target-alt"/>'+
      '<text x="8" y="22" class="chart-axis">FPS</text><text x="712" y="22" text-anchor="end" class="chart-axis">ms</text>'+
      '<text x="50" y="'+(fpsTarget-6)+'" class="chart-target-label">60 FPS</text>'+
      '<text x="674" y="'+(msTarget-6)+'" text-anchor="end" class="chart-target-label">16,6 ms</text>'+
      '<text x="48" y="204" class="chart-axis">Entrada</text><text x="676" y="204" text-anchor="end" class="chart-axis">Muestras posteriores</text>'+
      svgLine(bf,yFps,'#7596bf','7 6')+svgLine(af,yFps,'#65dbe1')+
      svgLine(bm,yMs,'#a27ec5','7 6')+svgLine(am,yMs,'#f4bd68');
    animateChartLines(svg);
    const currentFps=after?.medianFps,currentMs=after?.medianFrameP95Ms;
    $('performanceSummary').textContent='Actual: '+number(currentFps,0)+' FPS · '+number(currentMs,1)+' ms p95. Valores objetivo: ≥60 FPS y ≤16,6 ms.';
  }
  function renderMemoryGraph(before,after){
    const svg=$('memoryChart'),bf=chartLine(before?.samples,'heapUsedMB'),af=chartLine(after?.samples,'heapUsedMB');
    const all=[...bf,...af].map(p=>p.value);
    if(!all.length){
      svg.innerHTML='<text x="360" y="100" text-anchor="middle" class="chart-empty">Chromium no ha expuesto lecturas del heap en esta ejecución.</text>';
      $('memorySummary').textContent=activeRun?.status==='in_progress'?'Aún no se han tomado muestras. La lectura llega durante la entrada al mundo.':'Chromium no publicó lecturas del heap en esta ejecución; no equivale a RAM ni GPU.';
      return;
    }
    const max=Math.max(32,Math.ceil(Math.max(...all)*1.18/16)*16),y=v=>158-(v/max)*135;
    const grid=[0,1,2,3].map(i=>'<line x1="48" y1="'+(18+i*45)+'" x2="676" y2="'+(18+i*45)+'" class="chart-grid-line"/>').join('');
    svg.innerHTML=grid+'<text x="8" y="20" class="chart-axis">MB</text><text x="48" y="184" class="chart-axis">Entrada</text><text x="676" y="184" text-anchor="end" class="chart-axis">Después</text>'+
      svgLine(bf,y,'#7596bf','7 6')+svgLine(af,y,'#65dbe1');
    animateChartLines(svg);
    const peak=Math.max(...all),first=af[0]?.value??bf[0]?.value,last=af.at(-1)?.value??bf.at(-1)?.value;
    $('memorySummary').textContent='Entrada: '+number(first,1)+' MB · pico: '+number(peak,1)+' MB · última lectura: '+number(last,1)+' MB.';
  }
  function renderGauge(prefix,value,max,unit,mode){
    const arc=$(prefix+'Arc'),needle=$(prefix+'Needle'),valueNode=$(prefix+'Value'),stateNode=$(prefix+'State'),card=$(prefix+'Card');
    const valid=value!==null&&value!==undefined&&value!==''&&Number.isFinite(Number(value));if(!arc||!needle||!valueNode||!stateNode||!card)return;
    if(!valid){arc.style.strokeDasharray='0 100';needle.setAttribute('x2','80');needle.setAttribute('y2','78');valueNode.textContent='—';stateNode.textContent='Sin medición';card.dataset.state='unknown';return;}
    const n=Number(value),fraction=Math.max(0,Math.min(1,n/max)),angle=Math.PI-fraction*Math.PI;
    arc.style.strokeDasharray=(fraction*100)+' 100';needle.setAttribute('x2',(80+50*Math.cos(angle)).toFixed(2));needle.setAttribute('y2',(78-50*Math.sin(angle)).toFixed(2));
    valueNode.textContent=number(n,mode==='fps'?0:1)+' '+unit;
    const status=mode==='fps'?(n>=55?'Fluido':n>=30?'Justo':'Lento'):(n<=8?'Fluido':n<=16.7?'Justo':'Lento');stateNode.textContent=status;card.dataset.state=status.toLowerCase();
  }
  function animateChartLines(svg){if(!svg)return;svg.querySelectorAll('polyline').forEach((line,i)=>{try{const len=line.getTotalLength();line.style.strokeDasharray=String(len);line.style.strokeDashoffset=String(len);line.getBoundingClientRect();line.style.transition='stroke-dashoffset '+(950+i*160)+'ms cubic-bezier(.2,.7,.25,1)';requestAnimationFrame(()=>{line.style.strokeDashoffset='0';});}catch(_){}});}
  function animateCounter(node,target){if(!node||!Number.isFinite(Number(target)))return;const next=Number(target),prev=Number(node.dataset.countValue??0);node.dataset.countValue=String(next);if(prev===next){node.textContent=String(next);return;}const start=performance.now(),duration=650;const step=now=>{const t=Math.min(1,(now-start)/duration),e=1-Math.pow(1-t,3);node.textContent=String(Math.round(prev+(next-prev)*e));if(t<1)requestAnimationFrame(step);};requestAnimationFrame(step);}
  function renderTelemetry(manifest){
    const data=manifest?.results?.beforeAfter,builds=data?.builds||{},before=builds.before?.performance,after=builds.after?.performance;
    renderPerformanceGraph(before,after);
    renderMemoryGraph(before,after);
    renderGauge('fpsGauge',after?.medianFps,60,'FPS','fps');
    renderGauge('frameGauge',after?.medianFrameP95Ms,60,'ms','lower');
    renderGauge('worldCpuGauge',after?.medianWorldUpdateCpuMs,33.3,'ms','lower');
    renderGauge('renderCpuGauge',after?.medianRenderSubmissionCpuMs,33.3,'ms','lower');
    $('worldCpuValue').textContent=after?.medianWorldUpdateCpuMs==null?'—':number(after.medianWorldUpdateCpuMs,2)+' ms';
    $('renderCpuValue').textContent=after?.medianRenderSubmissionCpuMs==null?'—':number(after.medianRenderSubmissionCpuMs,2)+' ms';
    $('worldCpuUnit').textContent=after?.medianWorldUpdateCpuMs==null?(activeRun?.status==='in_progress'?'Esperando la fase de rendimiento':'Esta ejecución no informó esta lectura'):'Tiempo de actualización · menor es mejor';
    $('renderCpuUnit').textContent=after?.medianRenderSubmissionCpuMs==null?(activeRun?.status==='in_progress'?'Esperando la fase de rendimiento':'Esta ejecución no informó esta lectura'):'Tiempo de envío a render · menor es mejor';
    const renderer=data?.renderer||'Sin datos de renderizador';
    $('telemetryCaveat').textContent=renderer.includes('SwiftShader')
      ?'Datos del laboratorio Chromium + SwiftShader: permiten comparar versiones, pero no miden la GPU Adreno ni la RAM total del móvil. El tiempo de render es tiempo de CPU, no porcentaje de uso de GPU.'
      :'Las lecturas pertenecen al entorno indicado por el informe; no se atribuyen al hardware físico sin una medición en el dispositivo.';
    const diagnostics={run:activeRun?.id,level:manifest?.level,renderer,builds,results:manifest?.results,phases:manifest?.phases};
    $('technicalJson').textContent=JSON.stringify(diagnostics,null,2);
  }

  function safeEvidenceUrl(value){
    const prefix='https://raw.githubusercontent.com/'+OWNER+'/'+REPO+'/inspector-status/';
    return typeof value==='string'&&value.startsWith(prefix)?value:'';
  }
  function renderEvidence(manifest){
    const data=manifest?.results?.beforeAfter;
    const zones=Array.isArray(data?.zones)?data.zones:[];
    const previews=data?.previews||{};
    let totalPairs=0,totalImages=0;
    const pairCard=(zoneLabel,phase,zonePreviews,phaseRow,pairKey)=>{
      const before=getPhaseCaptureUrl(zonePreviews,'before',phase.id);
      const after=getPhaseCaptureUrl(zonePreviews,'after',phase.id);
      const verified=!!(phaseRow?.before?.cameraVerified&&phaseRow?.after?.cameraVerified);
      totalPairs++;
      const imageLink=(url,label,side)=>url
        ?'<a class="evidence-image-link" data-evidence-side="'+side+'" href="'+esc(url)+'" target="_blank" rel="noopener" aria-label="Abrir imagen '+side+' de '+esc(zoneLabel)+' · '+esc(phase.label)+'"><img data-evidence-image="true" data-evidence-key="'+esc(pairKey)+'" data-evidence-side="'+side+'" src="'+esc(url)+'" alt="'+esc(zoneLabel)+' · '+esc(phase.label)+' · '+side+'" loading="lazy" decoding="async"><span>'+side+'</span><small class="evidence-image-state">Comprobando…</small></a>'
        :'<div class="evidence-missing">'+label+' no generada</div>';
      if(before)totalImages++;
      if(after)totalImages++;
      return '<article class="evidence-card is-checking" data-evidence-pair="'+esc(pairKey)+'" data-camera-verified="'+String(verified)+'"><div class="evidence-card-head"><strong>'+esc(phase.label)+'</strong><small>'+esc(phase.time)+'</small></div><div class="evidence-pair">'+imageLink(before,'ANTES','ANTES')+imageLink(after,'DESPUÉS','DESPUÉS')+'</div><small class="evidence-card-state" aria-live="polite">Verificando las dos imágenes y la cámara…</small></article>';
    };
    let html='';
    if(zones.length){
      html=zones.map((zone,index)=>{
        const zonePreviews=previews[zone.id]||zone.previews||{};
        const phaseRows=Array.isArray(zone.phases)?zone.phases:[];
        const firstPairIndex=totalPairs;
        const cards=PHASES.map(phase=>pairCard(zone.label||zone.id,phase,zonePreviews,phaseRows.find(row=>row.id===phase.id),'pair-'+index+'-'+phase.id)).join('');
        const zonePairCount=totalPairs-firstPairIndex;
        const island=Number.isInteger(zone.islandIndex)?' · Isla '+(zone.islandIndex+1):'';
        return '<details class="evidence-zone" '+(index===0?'open':'')+' data-evidence-zone="'+index+'"><summary><span>'+esc(zone.label||zone.id)+esc(island)+'</span><small data-evidence-zone-count>0/'+zonePairCount+' pares verificados</small></summary><div class="evidence-zone-grid">'+cards+'</div></details>';
      }).join('');
    }else{
      const legacy=PHASES.map((phase,index)=>pairCard('Bahía de Hrafn',phase,previews[phase.id]||{},null,'legacy-'+index)).join('');
      html=legacy;
    }
    const source=manifest?._sourceRun;
    const runPrefix='https://github.com/'+OWNER+'/'+REPO+'/actions/runs/';
    const archiveUrl=typeof source?.html_url==='string'&&source.html_url.startsWith(runPrefix)?source.html_url+'#artifacts':'';
    const archiveLink=archiveUrl?'<a class="evidence-archive-link" href="'+esc(archiveUrl)+'" target="_blank" rel="noopener">Abrir archivos originales y el informe completo</a>':'';
    const grid=$('evidenceGrid');
    grid.innerHTML=html+archiveLink;
    const updateCounts=()=>{
      let verifiedPairs=0,loadedImages=0,failedImages=0;
      grid.querySelectorAll('[data-evidence-pair]').forEach(card=>{
        const images=[...card.querySelectorAll('img[data-evidence-image]')];
        const ready=images.filter(image=>image.dataset.evidenceState==='ready');
        const failed=images.filter(image=>image.dataset.evidenceState==='failed');
        loadedImages+=ready.length;failedImages+=failed.length;
        const verified=card.dataset.cameraVerified==='true';
        const complete=images.length===2&&ready.length===2&&verified;
        card.classList.toggle('is-ready',complete);
        card.classList.toggle('is-partial',!complete);
        card.classList.toggle('is-checking',images.some(image=>!['ready','failed'].includes(image.dataset.evidenceState)));
        const state=card.querySelector('.evidence-card-state');
        if(state)state.textContent=complete?'Par verificado · cámara y 2 PNG íntegros'
          :failed.length?'Error de archivo · '+failed.length+' imagen(es) no válidas'
          :!verified?'Imágenes cargadas · falta verificar la cámara'
          :ready.length+'/2 imágenes cargadas · esperando la pareja completa';
        if(complete)verifiedPairs++;
      });
      grid.querySelectorAll('[data-evidence-zone]').forEach(zone=>{
        const cards=[...zone.querySelectorAll('[data-evidence-pair]')];
        const count=cards.filter(card=>card.classList.contains('is-ready')).length;
        const label=zone.querySelector('[data-evidence-zone-count]');
        if(label)label.textContent=count+'/'+cards.length+' pares verificados';
      });
      $('evidenceStatus').textContent=verifiedPairs+' / '+totalPairs+' pares verificados · '+loadedImages+' / '+totalImages+' imágenes íntegras'+(failedImages?' · '+failedImages+' fallidas':'');
      grid.classList.toggle('waiting',verifiedPairs===0);
      grid.setAttribute('aria-label',verifiedPairs
        ?verifiedPairs+' pares antes y después comprobados; '+loadedImages+' imágenes cargadas'
        :'Las capturas todavía no han superado la verificación de imagen y cámara');
    };
    const validateImage=image=>{
      const finish=(valid,reason)=>{
        if(image.dataset.evidenceState==='ready'||image.dataset.evidenceState==='failed')return;
        const link=image.closest('a');
        image.dataset.evidenceState=valid?'ready':'failed';
        if(link){
          link.classList.toggle('is-image-valid',valid);
          link.classList.toggle('is-image-invalid',!valid);
          const state=link.querySelector('.evidence-image-state');
          if(state)state.textContent=valid?image.naturalWidth+'×'+image.naturalHeight:reason||'Imagen no válida';
          if(!valid)link.removeAttribute('href');
        }
        updateCounts();
      };
      const loaded=()=>{
        const valid=image.naturalWidth>=640&&image.naturalHeight>=360;
        finish(valid,valid?'':'Resolución insuficiente');
      };
      image.addEventListener('load',loaded,{once:true});
      image.addEventListener('error',()=>finish(false,'No se pudo cargar'),{once:true});
      if(image.complete){
        if(image.naturalWidth>0)loaded();
        else finish(false,'Archivo no disponible');
      }
    };
    grid.querySelectorAll('img[data-evidence-image]').forEach(validateImage);
    updateCounts();
  }

  async function fetchCoastalDiagnosticIndex(runId){
    const id=String(runId||'');
    if(!/^\d+$/.test(id))return null;
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch(RAW+'/runs/'+id+'-coastal.json?cache='+Date.now(),{
        method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal
      });
      if(!response.ok)return null;
      const data=await response.json();
      if(data?.schema!==1||String(data.runId)!==id||!Array.isArray(data.captures))return null;
      return data;
    }catch(_){return null;}
    finally{window.clearTimeout(timeout);}
  }
  async function loadPublishedCoastalDiagnostics(force=false){
    if(!force&&publishedCoastalData&&Date.now()-lastCoastalLookupAt<120000)return publishedCoastalData;
    lastCoastalLookupAt=Date.now();
    let candidateIds=[];
    try{
      // The global Actions feed is capped at 100 runs and can drop older coastal runs
      // when other repository workflows are busy. The status-branch index is the
      // durable source of truth for every coastal report already published.
      const entries=await apiGet(API+'/contents/runs?ref='+STATUS_BRANCH);
      candidateIds=(Array.isArray(entries)?entries:[])
        .filter(entry=>entry?.type==='file'&&/^\d+-coastal\.json$/.test(String(entry.name||'')))
        .map(entry=>String(entry.name).replace(/-coastal\.json$/,''))
        .sort((a,b)=>Number(b)-Number(a))
        .slice(0,12);
    }catch(_){}
    if(!candidateIds.length){
      candidateIds=(latestRuns||[])
        .filter(run=>String(run.path||'').endsWith('/coastal-reference.yml'))
        .sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0))
        .map(run=>String(run.id))
        .slice(0,10);
    }
    if(!candidateIds.length)return publishedCoastalData;
    const records=await Promise.all(candidateIds.map(async id=>{
      const data=await fetchCoastalDiagnosticIndex(id);
      return {run:{id,html_url:'https://github.com/'+OWNER+'/'+REPO+'/actions/runs/'+id},data};
    }));
    const available=records.filter(item=>item.data&&
      (Number(item.data.publishedDiagnosticCount)||item.data.captures.length)>0)
      .sort((a,b)=>(Date.parse(b.data.generatedAt||'')||0)-
                   (Date.parse(a.data.generatedAt||'')||0));
    if(available.length){
      publishedCoastalData=available[0].data;
      publishedCoastalRun=available[0].run;
    }
    return publishedCoastalData;
  }
  function coastalVariantLabel(value){
    const labels={
      baseline:'Escena completa · referencia',
      'no-shorebreaker-wash':'Sin lavado de rompiente',
      'no-volumetric-shore-breaker':'Sin rompiente volumétrica',
      'no-living-beach-layer':'Sin capa de playa dinámica',
      'no-submerged-sand':'Sin arena sumergida',
      'no-continuous-shore-foam':'Sin espuma continua de costa',
      'previous-ocean-normal':'Normal del océano anterior',
      'no-ocean-depth-alpha':'Sin alfa de profundidad del océano',
      'no-ocean-vertex-alpha':'Sin alfa de vértices del océano',
      'no-ground-vertex-alpha':'Sin alfa de vértices del terreno',
      'no-ocean-normal-map':'Sin mapa normal del océano',
      'no-ocean-specular':'Sin reflejo especular del océano',
      'no-short-vertex-waves':'Sin ondas cortas de vértices',
      'no-ocean-depth-tint':'Sin tinte por profundidad',
      'no-near-water-detail':'Sin detalle de agua cercana',
      'no-island-heightfield':'Sin altura de isla',
      'no-shore-foundation':'Sin cimentación de costa',
      'no-village-buildings':'Sin edificios del poblado'
    };
    return labels[String(value||'')]||String(value||'Variación').replace(/^no-/,'Sin ').replace(/-/g,' ');
  }
  function coastalValidationLabel(value){
    const message=String(value||'').replace(/\s+/g,' ').trim();
    if(/Visible foam may not extend more than/i.test(message))
      return 'La espuma visible supera el límite de 0,8 m mar adentro.';
    if(/At midnight the sun must be off and moonlight must be active/i.test(message))
      return 'En la captura de medianoche, el sol seguía activo o faltaba la luz lunar.';
    if(/Request 100 analytic vertex samples/i.test(message))
      return 'La prueba no completó las 100 muestras analíticas de vértices.';
    const assertion=message.match(/AssertionError(?:\s*\[[^\]]+\])?:\s*([^:]+)(?::|$)/i);
    return (assertion?.[1]||message).slice(0,180)||'Validación pendiente.';
  }
  function renderCoastalDiagnostics(data=publishedCoastalData){
    const host=$('captureRecentEvidenceSlot');
    const notice=$('coastalDiagnosticNotice');
    const noticeText=$('coastalDiagnosticNoticeText');
    const allCaptures=Array.isArray(data?.captures)?data.captures:[];
    const captures=allCaptures.map(item=>({...item,safeUrl:safeComparisonUrl(item?.url)}))
      .filter(item=>item.safeUrl);
    const hasCaptures=captures.length>0;
    const expected=Math.max(0,Number(data?.expectedDiagnosticCount)||allCaptures.length);
    const published=Math.max(0,Number(data?.publishedDiagnosticCount)||captures.length);
    const failures=Math.max(0,Number(data?.validationFailureCount)||0);
    if(notice){
      notice.hidden=!hasCaptures;
      if(noticeText)noticeText.textContent=hasCaptures
        ?published+' capturas de diagnóstico costero publicadas'+(failures?' · '+failures+' comprobaciones necesitan revisión':'')+'. No son parejas ANTES/DESPUÉS.'
        :'';
    }
    if(!host)return;
    const signature=hasCaptures?String(data?.runId||'')+'|'+String(data?.generatedAt||'')+'|'+captures.map(item=>item.safeUrl).join('|'):'none';
    if(host.dataset.coastalSignature===signature)return;
    host.dataset.coastalSignature=signature;
    if(!hasCaptures){
      host.innerHTML='<section class="coastal-diagnostic-panel"><header><div><span class="capture-lab-kicker">DIAGNÓSTICO COSTERO</span><h3>Capturas a ras de arena</h3></div><span class="coastal-diagnostic-status is-pending">Buscando evidencias</span></header><p class="coastal-diagnostic-empty">Las imágenes aparecerán aquí cuando una inspección costera las publique en el historial del Inspector.</p></section>';
      return;
    }
    const cameras=Array.isArray(data.cameras)?data.cameras:[];
    const cameraIds=[...cameras.map(item=>String(item.id||'')),...new Set(captures.map(item=>String(item.camera||'')))];
    const uniqueCameraIds=[...new Set(cameraIds)].filter(Boolean);
    const warnings=[];
    (Array.isArray(data.atmosphereFailures)?data.atmosphereFailures:[]).forEach(item=>warnings.push(coastalValidationLabel(item)));
    captures.filter(item=>item.validationError).forEach(item=>warnings.push(coastalValidationLabel(item.validationError)));
    const uniqueWarnings=[...new Set(warnings)];
    if(failures&&!uniqueWarnings.length)uniqueWarnings.push(failures+' comprobaciones de la inspección necesitan revisión.');
    const complete=data.status==='complete'&&failures===0&&published>=expected&&captures.length>=expected;
    const groups=uniqueCameraIds.map((cameraId,index)=>{
      const camera=cameras.find(item=>String(item.id)===cameraId)||{};
      const rows=captures.filter(item=>String(item.camera||'')===cameraId);
      if(!rows.length)return '';
      const stateCount=rows.filter(item=>item.stateVerified===true&&!item.validationError).length;
      const title=String(camera.label||cameraId);
      const height=camera.heightMeters!==null&&camera.heightMeters!==undefined&&Number.isFinite(Number(camera.heightMeters))
        ?' · Cámara a '+number(camera.heightMeters,2)+' m':'';
      const cards=rows.map(capture=>{
        const variant=coastalVariantLabel(capture.variant);
        const validation=capture.validationError?coastalValidationLabel(capture.validationError)
          :capture.stateVerified===true?'Estado de la escena confirmado':'Imagen publicada · validación no confirmada';
        const warning=!!capture.validationError||capture.stateVerified===false;
        const time=Number.isFinite(Number(capture.timeSeconds))?'t = '+number(capture.timeSeconds,0)+' s':'Tiempo no indicado';
        const tide=String(capture.tide||'marea no indicada');
        const resolution=Number(capture.width)>0&&Number(capture.height)>0
          ?Number(capture.width)+' × '+Number(capture.height):'Resolución no indicada';
        return '<article class="coastal-diagnostic-card'+(warning?' is-warning':'')+'">'+
          '<a class="coastal-diagnostic-image" href="'+esc(capture.safeUrl)+'" target="_blank" rel="noopener">'+
          '<img data-coastal-image="true" src="'+esc(capture.safeUrl)+'" alt="'+esc(title+' · '+variant+' · '+time)+'" loading="lazy" decoding="async">'+
          '<span>'+(capture.variant==='baseline'?'REFERENCIA':'AISLAMIENTO')+'</span></a>'+
          '<div class="coastal-diagnostic-copy"><strong>'+esc(variant)+'</strong>'+
          '<small>'+esc(time)+' · '+esc(tide)+' · '+esc(resolution)+'</small>'+
          '<small class="coastal-diagnostic-validation">'+esc(validation)+'</small></div></article>';
      }).join('');
      return '<details class="coastal-diagnostic-camera" '+(index===0?'open':'')+'><summary><span><strong>'+esc(title)+'</strong><small>'+rows.length+' imágenes'+esc(height)+'</small></span><b>'+stateCount+'/'+rows.length+' estados confirmados</b></summary><div class="coastal-diagnostic-grid">'+cards+'</div></details>';
    }).join('');
    const ungrouped=captures.filter(item=>!uniqueCameraIds.includes(String(item.camera||'')));
    const date=data.generatedAt?niceDate(data.generatedAt):'Fecha no disponible';
    const runId=String(data.runId||publishedCoastalRun?.id||'');
    const reportUrl=runId?RAW+'/runs/'+encodeURIComponent(runId)+'-coastal.json':'';
    const runUrl=publishedCoastalRun?.html_url||'';
    const warningMarkup=uniqueWarnings.length
      ?'<aside class="coastal-diagnostic-warnings"><strong>'+failures+' comprobaciones con avisos</strong><ul>'+uniqueWarnings.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul><p>Las imágenes se conservan para investigar el problema; estos avisos no se presentan como una validación correcta.</p></aside>'
      :'';
    host.innerHTML='<section class="coastal-diagnostic-panel">'+
      '<header><div><span class="capture-lab-kicker">DIAGNÓSTICO COSTERO · ISLA 1</span><h3>Capturas a ras de arena</h3><p>Lote #'+esc(runId)+' · '+esc(date)+' · versión '+esc(data.build||'—')+'</p></div>'+
      '<span class="coastal-diagnostic-status '+(complete?'is-complete':'is-warning')+'">'+(complete?'Completa · sin avisos':'Publicada · con avisos')+'</span></header>'+
      '<div class="coastal-diagnostic-summary"><strong>'+captures.length+' imágenes accesibles</strong><span>'+published+' publicadas de '+expected+' previstas · '+failures+' validaciones con avisos</span></div>'+
      warningMarkup+
      '<div class="coastal-diagnostic-camera-list">'+groups+'</div>'+
      (ungrouped.length?'<div class="coastal-diagnostic-grid">'+ungrouped.map(item=>'<a href="'+esc(item.safeUrl)+'" target="_blank" rel="noopener"><img src="'+esc(item.safeUrl)+'" alt="Captura costera" loading="lazy"></a>').join('')+'</div>':'')+
      '<footer>'+(reportUrl?'<a href="'+esc(reportUrl)+'" target="_blank" rel="noopener">Abrir informe completo</a>':'')+
      (runUrl?'<a href="'+esc(runUrl)+'" target="_blank" rel="noopener">Ver ejecución de GitHub Actions</a>':'')+
      '</footer></section>';
    host.querySelectorAll('img[data-coastal-image]').forEach(image=>{
      image.addEventListener('error',()=>{
        const card=image.closest('.coastal-diagnostic-card');
        if(card){card.classList.add('is-image-missing');const status=card.querySelector('.coastal-diagnostic-validation');if(status)status.textContent='El índice existe, pero esta imagen no responde ahora mismo.';}
      },{once:true});
    });
  }

  function safeComparisonUrl(value){
    if(typeof value==='string'&&importedComparisonObjectUrls.has(value))return value;
    const prefix=RAW+'/';
    if(typeof value!=='string'||!value.startsWith(prefix)||value.includes('..'))return '';
    const clean=value.split(/[?#]/)[0].toLowerCase();
    return ['.jpg','.jpeg','.png'].some(extension=>clean.endsWith(extension))?value:'';
  }
  function getPhaseCaptureUrl(previews,kind,phaseId=activePhase){
    const source=previews?.[kind];
    if(typeof source==='string')return safeComparisonUrl(source); // legacy four-frame strip
    if(source&&typeof source==='object'){
      const entry=source[phaseId];
      return safeComparisonUrl(typeof entry==='string'?entry:entry?.url);
    }
    return '';
  }
  function enableGalleryDrag(grid){
    if(!grid)return;
    let drag=null,suppress=false;
    grid.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||e.pointerType!=='mouse')return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:grid.scrollLeft,moved:false};
    });
    grid.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved){
        if(Math.hypot(dx,dy)<6)return;
        drag.moved=true;suppress=true;grid.classList.add('is-mouse-dragging');
        try{grid.setPointerCapture(e.pointerId);}catch(_){}
      }
      e.preventDefault();grid.scrollLeft=drag.left-dx;
    });
    const finish=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      drag=null;grid.classList.remove('is-mouse-dragging');
      try{if(grid.hasPointerCapture(e.pointerId))grid.releasePointerCapture(e.pointerId);}catch(_){}
    };
    grid.addEventListener('pointerup',finish);
    grid.addEventListener('pointercancel',e=>{finish(e);suppress=false;});
    grid.addEventListener('lostpointercapture',finish);
    grid.addEventListener('pointerleave',e=>{if(drag&&drag.id===e.pointerId&&e.buttons===0)finish(e);});
    grid.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
    grid.addEventListener('pointerdown',()=>{suppress=false;},true);
    grid.addEventListener('dragstart',e=>e.preventDefault());

    // Delegated mouse fallback also survives gallery contents being rebuilt after data refresh.
    document.addEventListener('mousedown',e=>{
      const target=e.target instanceof Element?e.target:null;
      const activeGrid=target?.closest('#captureRecentGrid');
      if(!activeGrid||e.button!==0||drag)return;
      suppress=false;
      drag={id:null,x:e.clientX,y:e.clientY,left:activeGrid.scrollLeft,moved:false,grid:activeGrid,mouseFallback:true};
    },true);
    document.addEventListener('mousemove',e=>{
      if(!drag||!drag.mouseFallback)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved){
        if(Math.hypot(dx,dy)<6)return;
        drag.moved=true;suppress=true;
        drag.grid.classList.add('is-mouse-dragging');
      }
      e.preventDefault();
      drag.grid.scrollLeft=drag.left-dx;
    },true);
    document.addEventListener('mouseup',()=>{
      if(!drag||!drag.mouseFallback)return;
      const active=drag;drag=null;
      active.grid.classList.remove('is-mouse-dragging');
    },true);
  }
  enableGalleryDrag($('captureRecentGrid'));
  function renderIslandGallery(data){
    const grid=$('captureRecentGrid');
    const meta=$('captureRecentMeta');
    if(!grid)return;
    const zones=Array.isArray(data?.zones)?data.zones:[];
    const previews=data?.previews||{};
    const beforeBuild=String(data?.builds?.before?.build||'ANTES');
    const afterBuild=String(data?.builds?.after?.build||'DESPUÉS');
    const groups=new Map();
    const sourceRank=id=>id.startsWith('latest:')?5:id.startsWith('recent:')?4:id.startsWith('focus:')?3:id.startsWith('history-')?2:1;
    const sourceLabel=id=>{
      if(id.startsWith('latest:'))return 'NUEVA';
      if(id.startsWith('recent:')){
        return String(comparisonCatalog?.latest?.runId||'')===String(comparisonCatalog?.recent?.runId||'')
          ?'NUEVA':'RECIENTE';
      }
      if(id.startsWith('history-'))return 'HISTORIAL';
      return id.startsWith('focus:')?'ENLAZADA':'ARCHIVO';
    };
    const viewLabel=zone=>{
      const profile=String(zone.cameraProfile||zone.id||'');
      if(zone.islandIndex===0&&profile.includes('wet-dry-transition'))return 'Arena húmeda y seca';
      if(zone.islandIndex===0&&profile.includes('surf-foam'))return 'Espuma y rompiente';
      let label=String(zone.label||zone.id||'Vista de costa');
      const prefixes=[
        'NUEVAS · ISLA 01 · ','NUEVAS · ISLA 1 · ','RECIENTES · ENCUADRES INDEPENDIENTES · ',
        'ÚLTIMA TANDA PUBLICADA · ','TANDA HISTÓRICA · ','TANDA HISTÓRICA RÁPIDA · ','TANDA GUARDADA · ',
        'COMPARACIÓN ANTERIOR · ','REVISIÓN VISUAL ANTERIOR · ','PRIMEROS PLANOS RECIENTES · INDEPENDIENTES · ',
        'PRIMEROS PLANOS ENLAZADOS · ','COMPARACIONES ENLAZADAS · ','ARCHIVO HISTÓRICO · ','ARCHIVO ORIGINAL · '
      ];
      for(const prefix of prefixes){if(label.startsWith(prefix)){label=label.slice(prefix.length);break;}}
      const islandPrefix=label.match(/^Isla [0-9]+ [—-] /i);
      if(islandPrefix)label=label.slice(islandPrefix[0].length);
      return label.trim()||'Vista de costa';
    };
    for(const zone of zones){
      if(!Number.isInteger(zone.islandIndex)||zone.islandIndex<0||zone.islandIndex>12)continue;
      const zonePreviews=previews[zone.id]||zone.previews||{};
      const rows=Array.isArray(zone.phases)?zone.phases:[];
      const usable=row=>row?.before?.cameraVerified===true&&row?.after?.cameraVerified===true&&
        getPhaseCaptureUrl(zonePreviews,'before',row.id)&&getPhaseCaptureUrl(zonePreviews,'after',row.id);
      const row=rows.find(item=>item.id===activePhase&&usable(item))||
        rows.find(item=>item.id==='dawn'&&usable(item))||rows.find(usable);
      if(!row)continue;
      const id=String(zone.id||'');
      const source=sourceLabel(id);
      const profile=String(zone.cameraProfile||zone.id||'');
      const item={
        zoneId:id,phaseId:row.id,islandIndex:zone.islandIndex,
        view:viewLabel(zone),profile,source,
        review:zone.captureReview||null,runId:String(zone.captureRunId||''),
        before:getPhaseCaptureUrl(zonePreviews,'before',row.id),
        after:getPhaseCaptureUrl(zonePreviews,'after',row.id),
        score:sourceRank(id)*100+(zone.islandIndex===0&&profile.includes('wet-dry-transition')?8:0)+(activeCompareZone===id?1000:0)
      };
      if(!groups.has(zone.islandIndex))groups.set(zone.islandIndex,{index:zone.islandIndex,views:[],preferred:null});
      const group=groups.get(zone.islandIndex);
      group.views.push(item);
      if(!group.preferred||item.score>group.preferred.score)group.preferred=item;
    }
    const islands=[...groups.values()].sort((a,b)=>a.index-b.index);
    if(meta)meta.textContent=islands.length
      ?islands.length+' islas · '+islands.reduce((sum,item)=>sum+item.views.length,0)+' vistas guardadas'
      :'Esperando capturas verificadas';
    if(!islands.length){
      grid.innerHTML='<div class="capture-recent-empty">Las islas aparecerán aquí cuando haya comparaciones verificadas.</div>';
      return;
    }
    grid.innerHTML=islands.map(group=>{
      const item=group.preferred;
      const selected=group.views.some(view=>view.zoneId===activeCompareZone);
      const counts={
        fresh:group.views.filter(view=>view.source==='NUEVA').length,
        recent:group.views.filter(view=>view.source==='RECIENTE').length,
        history:group.views.filter(view=>view.source==='HISTORIAL').length,
        linked:group.views.filter(view=>view.source==='ENLAZADA').length,
        archive:group.views.filter(view=>view.source==='ARCHIVO').length
      };
      const summary=[
        counts.fresh?counts.fresh+' nuevas':null,
        counts.recent?counts.recent+' recientes':null,
        counts.history?counts.history+' históricas':null,
        counts.linked?counts.linked+' enlazadas':null,
        counts.archive?counts.archive+' archivo':null
      ].filter(Boolean).join(' · ');
      return '<button class="capture-recent-card capture-island-card'+(selected?' is-selected':'')+'" type="button" data-recent-zone="'+esc(item.zoneId)+'" data-recent-phase="'+esc(item.phaseId)+'" data-island-index="'+group.index+'" aria-pressed="'+String(selected)+'" aria-label="Abrir Isla '+(group.index+1)+', '+esc(item.view)+'">'+
        '<span class="capture-recent-image"><img src="'+esc(item.after)+'" alt="Miniatura de Isla '+(group.index+1)+' · '+esc(item.view)+'" loading="lazy" decoding="async"><span>DESPUÉS · v'+esc(afterBuild)+'</span></span>'+
        '<span class="capture-recent-card-copy"><strong>Isla '+String(group.index+1).padStart(2,'0')+'</strong><small>'+esc(item.view)+'</small><small class="capture-island-source">'+esc(summary||'Vista guardada')+'</small>'+
        (item.review?'<small class="capture-island-review" title="'+esc(item.review.title||item.review.label||'')+'">'+esc(item.review.label||('REV '+item.review.id))+'</small><small class="capture-island-run">LOTE #'+esc(item.runId||item.review.runId||'—')+' · '+(item.review.cameraMatching==='same-runtime-camera-replay'?'MISMA CÁMARA A/B':'CÁMARA DE REFERENCIA')+'</small>':'')+
        '<small class="capture-island-version">v'+esc(beforeBuild)+' → v'+esc(afterBuild)+'</small></span>'+
      '</button>';
    }).join('');
    grid.querySelectorAll('[data-recent-zone]').forEach(button=>button.addEventListener('click',()=>{
      window.__ELSN_CAPTURE_NAV__?.("comparativas");
      activeCompareZone=button.dataset.recentZone||'';
      activePhase=button.dataset.recentPhase||'dawn';
      document.querySelectorAll('[data-phase]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.phase===activePhase)));
      renderCompare(progressData);
      requestAnimationFrame(()=>{
        const comparePanel=document.getElementById('captureViewCompare');
        if(comparePanel)comparePanel.scrollTop=0;
      });
    }));
  }

  function hasPublishedComparison(data){
    const zones=Array.isArray(data?.zones)?data.zones:[];
    if(!zones.length||data?.previewPersistence?.status!=='published')return false;
    const previews=data.previews||{};
    return zones.some(zone=>{
      const source=previews[zone.id]||zone.previews||{};
      return (zone.phases||[]).some(phase=>
        phase?.before?.cameraVerified===true&&phase?.after?.cameraVerified===true&&
        !!getPhaseCaptureUrl(source,'before',phase.id)&&!!getPhaseCaptureUrl(source,'after',phase.id)
      );
    });
  }

  async function readComparisonZipEntry(bytes,entry){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const offset=Number(entry.localOffset);
    if(!Number.isInteger(offset)||offset<0||offset+30>bytes.length||view.getUint32(offset,true)!==0x04034b50){
      throw new Error('El ZIP contiene una entrada dañada: '+entry.name);
    }
    const nameLength=view.getUint16(offset+26,true),extraLength=view.getUint16(offset+28,true);
    const start=offset+30+nameLength+extraLength;
    const end=start+entry.compressedSize;
    if(end>bytes.length)throw new Error('La imagen está incompleta dentro del ZIP: '+entry.name);
    const compressed=bytes.subarray(start,end);
    let output;
    if(entry.method===0){
      output=compressed.slice();
    }else if(entry.method===8){
      if(typeof DecompressionStream!=='function')throw new Error('Este navegador no permite abrir ZIP directamente. Actualiza Chrome e inténtalo otra vez.');
      const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      output=new Uint8Array(await new Response(stream).arrayBuffer());
    }else{
      throw new Error('El ZIP usa un método de compresión no compatible ('+entry.method+').');
    }
    if(output.length!==entry.uncompressedSize)throw new Error('La imagen no se pudo descomprimir completa: '+entry.name);
    return output;
  }
  function parseComparisonZipDirectory(bytes){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const minimum=Math.max(0,bytes.length-65557);
    let eocd=-1;
    for(let i=bytes.length-22;i>=minimum;i--){
      if(view.getUint32(i,true)===0x06054b50){eocd=i;break;}
    }
    if(eocd<0)throw new Error('No encuentro la estructura ZIP. Comprueba que has elegido el paquete de comparación.');
    const disk=view.getUint16(eocd+4,true),directoryDisk=view.getUint16(eocd+6,true);
    const diskEntries=view.getUint16(eocd+8,true),entryCount=view.getUint16(eocd+10,true);
    const directorySize=view.getUint32(eocd+12,true),directoryOffset=view.getUint32(eocd+16,true);
    if(disk!==0||directoryDisk!==0||diskEntries!==entryCount||entryCount===0xffff||directoryOffset===0xffffffff||directorySize===0xffffffff){
      throw new Error('El ZIP está dividido en partes o usa ZIP64; selecciona el paquete de 16 parejas.');
    }
    if(directoryOffset+directorySize>bytes.length)throw new Error('El índice del ZIP está incompleto.');
    const decoder=new TextDecoder('utf-8');
    const entries=new Map();
    let cursor=directoryOffset;
    for(let i=0;i<entryCount;i++){
      if(cursor+46>bytes.length||view.getUint32(cursor,true)!==0x02014b50)throw new Error('No se puede leer el índice del ZIP.');
      const flags=view.getUint16(cursor+8,true);
      if(flags&1)throw new Error('El ZIP está protegido con contraseña.');
      const method=view.getUint16(cursor+10,true);
      const compressedSize=view.getUint32(cursor+20,true),uncompressedSize=view.getUint32(cursor+24,true);
      const nameLength=view.getUint16(cursor+28,true),extraLength=view.getUint16(cursor+30,true),commentLength=view.getUint16(cursor+32,true);
      const localOffset=view.getUint32(cursor+42,true);
      const name=decoder.decode(bytes.subarray(cursor+46,cursor+46+nameLength));
      if(!name.endsWith('/')){
        if(compressedSize===0xffffffff||uncompressedSize===0xffffffff||localOffset===0xffffffff)throw new Error('El ZIP usa una entrada ZIP64 no compatible: '+name);
        entries.set(name,{name,method,compressedSize,uncompressedSize,localOffset});
      }
      cursor+=46+nameLength+extraLength+commentLength;
    }
    if(!entries.size)throw new Error('El ZIP no contiene archivos.');
    return entries;
  }
  const COMPARISON_CACHE_DB='elsn-inspector-coastal-comparison';
  const COMPARISON_CACHE_STORE='archive';
  const COMPARISON_CACHE_KEY='verified-16-pairs';
  const COMPARISON_PHASES=['dawn','noon','dusk','midnight'];

  function openComparisonCache(){
    return new Promise((resolve,reject)=>{
      if(!window.indexedDB){reject(new Error('Este navegador no permite guardar la comparación en el dispositivo.'));return;}
      let request;
      try{request=indexedDB.open(COMPARISON_CACHE_DB,1);}catch(error){reject(error);return;}
      request.onupgradeneeded=()=>{
        if(!request.result.objectStoreNames.contains(COMPARISON_CACHE_STORE))request.result.createObjectStore(COMPARISON_CACHE_STORE);
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error('No se pudo abrir el almacenamiento local.'));
      request.onblocked=()=>reject(new Error('Cierra otras pestañas del Inspector y vuelve a intentarlo.'));
    });
  }
  async function saveComparison(record){
    const db=await openComparisonCache();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(COMPARISON_CACHE_STORE,'readwrite');
      tx.objectStore(COMPARISON_CACHE_STORE).put(record,COMPARISON_CACHE_KEY);
      tx.oncomplete=()=>{db.close();resolve(true);};
      tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudo guardar la comparación en este dispositivo.'));};
      tx.onabort=()=>{db.close();reject(tx.error||new Error('Chrome canceló el guardado local.'));};
    });
  }
  async function readSavedComparison(){
    const db=await openComparisonCache();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(COMPARISON_CACHE_STORE,'readonly');
      const request=tx.objectStore(COMPARISON_CACHE_STORE).get(COMPARISON_CACHE_KEY);
      request.onsuccess=()=>resolve(request.result||null);
      request.onerror=()=>reject(request.error||new Error('No se pudo recuperar la comparación guardada.'));
      tx.oncomplete=()=>db.close();
      tx.onerror=()=>{db.close();reject(tx.error||new Error('Falló la lectura del archivo guardado.'));};
    });
  }
  async function deleteSavedComparison(){
    const db=await openComparisonCache();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(COMPARISON_CACHE_STORE,'readwrite');
      tx.objectStore(COMPARISON_CACHE_STORE).delete(COMPARISON_CACHE_KEY);
      tx.oncomplete=()=>{db.close();resolve(true);};
      tx.onerror=()=>{db.close();reject(tx.error||new Error('No se pudo borrar la comparación local.'));};
    });
  }
  async function sha256Hex(bytes){
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    return Array.from(digest,value=>value.toString(16).padStart(2,'0')).join('');
  }
  async function validateImageBlob(blob,kind,label,expectedSha=null){
    if(!(blob instanceof Blob)||blob.size<10000)throw new Error('Imagen vacía o dañada: '+label);
    const bytes=new Uint8Array(await blob.arrayBuffer()),png=kind!=='difference';
    const signatureOk=png
      ?bytes.length>24&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71
      :bytes.length>4&&bytes[0]===255&&bytes[1]===216&&bytes[2]!==0&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
    if(!signatureOk)throw new Error('Formato de imagen incorrecto: '+label);
    const bitmap=await createImageBitmap(blob),width=bitmap.width,height=bitmap.height;
    bitmap.close?.();
    if(width!==1704||height!==960)throw new Error('La imagen no mide 1704 × 960: '+label);
    const digest=await sha256Hex(bytes);
    if(expectedSha&&digest!==expectedSha)throw new Error('No coincide la huella de seguridad: '+label);
    return {sha256:digest,size:blob.size};
  }
  function parseComparisonZipDirectory(bytes){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),minimum=Math.max(0,bytes.length-65557);
    let eocd=-1;
    for(let i=bytes.length-22;i>=minimum;i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break;}}
    if(eocd<0)throw new Error('No encuentro la estructura ZIP. Elige el paquete de 16 parejas.');
    const disk=view.getUint16(eocd+4,true),directoryDisk=view.getUint16(eocd+6,true);
    const diskEntries=view.getUint16(eocd+8,true),entryCount=view.getUint16(eocd+10,true);
    const directorySize=view.getUint32(eocd+12,true),directoryOffset=view.getUint32(eocd+16,true);
    if(disk!==0||directoryDisk!==0||diskEntries!==entryCount||entryCount===0xffff||directoryOffset===0xffffffff||directorySize===0xffffffff){
      throw new Error('El ZIP está dividido en partes o usa ZIP64.');
    }
    if(entryCount<16||entryCount>1000||directoryOffset+directorySize>bytes.length)throw new Error('El índice ZIP no es válido.');
    const decoder=new TextDecoder('utf-8'),entries=new Map();
    let cursor=directoryOffset,total=0;
    for(let i=0;i<entryCount;i++){
      if(cursor+46>bytes.length||view.getUint32(cursor,true)!==0x02014b50)throw new Error('No se puede leer el índice del ZIP.');
      const flags=view.getUint16(cursor+8,true);
      if(flags&1)throw new Error('El ZIP está protegido con contraseña.');
      const method=view.getUint16(cursor+10,true),compressedSize=view.getUint32(cursor+20,true),uncompressedSize=view.getUint32(cursor+24,true);
      const nameLength=view.getUint16(cursor+28,true),extraLength=view.getUint16(cursor+30,true),commentLength=view.getUint16(cursor+32,true);
      const localOffset=view.getUint32(cursor+42,true),name=decoder.decode(bytes.subarray(cursor+46,cursor+46+nameLength));
      if(!name.endsWith('/')){
        if(compressedSize===0xffffffff||uncompressedSize===0xffffffff||localOffset===0xffffffff)throw new Error('El ZIP usa ZIP64.');
        if(name.startsWith('/')||name.split(/[\\/]+/).includes('..')||entries.has(name))throw new Error('Ruta o archivo duplicado dentro del ZIP.');
        entries.set(name,{name,method,compressedSize,uncompressedSize,localOffset});total+=uncompressedSize;
      }
      cursor+=46+nameLength+extraLength+commentLength;
    }
    if(!entries.size||total>180000000)throw new Error('El contenido del ZIP supera el límite permitido.');
    return entries;
  }
  async function readComparisonZipEntry(bytes,entry){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),offset=Number(entry.localOffset);
    if(!Number.isInteger(offset)||offset<0||offset+30>bytes.length||view.getUint32(offset,true)!==0x04034b50)throw new Error('Entrada ZIP dañada: '+entry.name);
    if(entry.uncompressedSize>50000000)throw new Error('Archivo demasiado grande: '+entry.name);
    const first=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true),last=first+entry.compressedSize;
    if(last>bytes.length)throw new Error('La imagen está incompleta: '+entry.name);
    const compressed=bytes.subarray(first,last);
    let output;
    if(entry.method===0)output=compressed.slice();
    else if(entry.method===8){
      if(typeof DecompressionStream!=='function')throw new Error('Actualiza Chrome para importar este ZIP.');
      output=new Uint8Array(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }else throw new Error('Método ZIP no compatible: '+entry.method);
    if(output.length!==entry.uncompressedSize)throw new Error('No se pudo descomprimir: '+entry.name);
    return output;
  }
  function buildComparisonView(record,urlSet){
    const previews={},zones=Array.isArray(record?.zones)?record.zones:[];
    for(const zone of zones)previews[zone.id]={label:zone.label,islandIndex:zone.islandIndex,before:{},after:{},difference:{},phases:(zone.phases||[]).map(row=>({id:row.id,hour:row.hour,comparison:row.comparison||null}))};
    for(const image of record.images||[]){
      if(!previews[image.zoneId]||!COMPARISON_PHASES.includes(image.phase)||!['before','after','difference'].includes(image.kind)||!(image.blob instanceof Blob))continue;
      const url=URL.createObjectURL(image.blob);urlSet.add(url);previews[image.zoneId][image.kind][image.phase]=url;
    }
    return {
      builds:record.builds||{before:{build:'0.6.407'},after:{build:'0.6.409'}},
      capturePlan:record.capturePlan||null,zones,previews,
      previewPersistence:{status:'published',completeness:'complete',zones:zones.length,assets:(record.images||[]).length,historyUrl:null,assetMode:'verified-local-indexeddb-archive',sourceArchiveName:record.sourceArchiveName||'capturas-originales.zip',savedAt:record.savedAt||null}
    };
  }
  async function restoreSavedComparison(){
    const status=$('compareImportStatus'),reset=$('compareImportReset');
    try{
      const record=await readSavedComparison();
      if(!record)return false;
      const v=record.verification||{};
      if(record.schema!==1||v.status!=='passed'||v.archiveImages!==104||v.archiveHashesVerified!==104||
        v.selectedPairs!==16||v.selectedImages!==32||v.cameraMatches!==16||
        !Array.isArray(record.images)||record.images.length!==48||!Array.isArray(record.zones)||record.zones.length!==4){
        throw new Error('La comparación guardada no ha superado las comprobaciones. Vuelve a importar el ZIP de 16 parejas.');
      }
      const seen=new Set(),zoneIds=new Set(record.zones.map(zone=>zone.id));
      for(const image of record.images){
        const key=image.zoneId+'/'+image.phase+'/'+image.kind;
        if(seen.has(key)||!zoneIds.has(image.zoneId)||!COMPARISON_PHASES.includes(image.phase))throw new Error('Hay imágenes duplicadas o mal asignadas.');
        seen.add(key);
        const audit=await validateImageBlob(image.blob,image.kind,key,image.sha256);
        if(audit.size!==image.size)throw new Error('Tamaño de imagen incorrecto: '+key);
      }
      if(seen.size!==48)throw new Error('No están las 48 imágenes verificadas.');
      const newUrls=new Set(),view=buildComparisonView(record,newUrls);
      for(const oldUrl of importedComparisonObjectUrls)URL.revokeObjectURL(oldUrl);
      importedComparisonObjectUrls.clear();
      for(const url of newUrls)importedComparisonObjectUrls.add(url);
      importedComparison=view;activeCompareZone='';activePhase='dawn';differenceVisible=false;comparePosition=50;
      if($('compareRange'))$('compareRange').value='50';
      if($('differenceToggle'))$('differenceToggle').checked=false;
      if(reset)reset.hidden=false;
      if(status)status.textContent='Comparación recuperada automáticamente · 16 parejas · 48 imágenes verificadas.';
      renderCompare(progressData,true);
      return true;
    }catch(error){
      if(status)status.textContent='No se pudo recuperar la comparación guardada: '+String(error?.message||error);
      return false;
    }
  }
  async function importComparisonArchive(file){
    const status=$('compareImportStatus'),input=$('compareImportZip'),reset=$('compareImportReset');
    if(!file)return;
    const newUrls=new Set(),storedImages=[];
    try{
      if(!/\.zip$/i.test(file.name||''))throw new Error('Selecciona el ZIP de las 16 parejas, no el archivo de las 104 capturas.');
      if(file.size<1000000||file.size>250000000)throw new Error('El tamaño del ZIP no coincide con el paquete esperado.');
      if(status)status.textContent='Comprobando las 104 originales y las 16 parejas…';
      const bytes=new Uint8Array(await file.arrayBuffer()),entries=parseComparisonZipDirectory(bytes);
      const findEntry=suffix=>{
        const matches=[...entries.values()].filter(entry=>entry.name===suffix||entry.name.endsWith('/'+suffix));
        if(matches.length!==1)throw new Error('Falta un archivo único dentro del ZIP: '+suffix);
        return matches[0];
      };
      const readJson=async suffix=>{
        const entry=findEntry(suffix);
        if(entry.uncompressedSize>12000000)throw new Error('El manifiesto supera el tamaño permitido.');
        return JSON.parse(new TextDecoder().decode(await readComparisonZipEntry(bytes,entry)));
      };
      const [viewer,manifest,verification]=await Promise.all([readJson('viewer-data.json'),readJson('manifest.json'),readJson('verification.json')]);
      const validation=manifest?.captureValidation||{};
      if(verification?.status!=='passed'||verification.archiveImages!==104||verification.archiveHashesVerified!==104||
        verification.selectedPairs!==16||verification.selectedImages!==32||verification.cameraMatches!==16||verification.resolution!=='1704x960'||
        validation.status!=='passed'||validation.verifiedPairs!==16||validation.verifiedImages!==32||
        validation.sha256VerifiedImages!==32||validation.sourceArchiveVerifiedImages!==104||
        validation.cameraSynchronizedPairs!==16||validation.resolution!=='1704x960'){
        throw new Error('El paquete no contiene la verificación completa de las 104 capturas y las 16 parejas.');
      }
      const pairs=Array.isArray(viewer?.pairs)?viewer.pairs:[];
      if(pairs.length!==16)throw new Error('Se esperaban 16 parejas exactas y el ZIP contiene '+pairs.length+'.');
      const manifestZones=new Map((manifest.zones||[]).map(zone=>[zone.id,zone]));
      const previews={},zoneMap=new Map(),seenPairs=new Set();
      let checkedPngs=0,checkedDiffs=0;
      for(const pair of pairs){
        if(!pair.zoneId||!COMPARISON_PHASES.includes(pair.phase))throw new Error('Zona u hora no válida dentro del ZIP.');
        const pairKey=pair.zoneId+'/'+pair.phase;
        if(seenPairs.has(pairKey))throw new Error('Pareja repetida: '+pairKey);
        seenPairs.add(pairKey);
        if(pair.cameraVerified!==true||!/^1704\s*[×x]\s*960$/.test(String(pair.resolution||'')))throw new Error('Cámara o resolución no verificadas: '+pairKey);
        const sourceZone=manifestZones.get(pair.zoneId),sourcePhase=sourceZone?.phases?.find(row=>row.id===pair.phase);
        if(!sourcePhase?.before?.cameraVerified||!sourcePhase?.after?.cameraVerified)throw new Error('Falta verificación de cámara: '+pairKey);
        for(const key of ['x','y','z','targetX','targetY','targetZ']){
          const a=Number(sourcePhase.before.camera?.[key]),b=Number(sourcePhase.after.camera?.[key]);
          if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>.001)throw new Error('Las cámaras no coinciden: '+pairKey);
        }
        const captures={};
        for(const kind of ['before','after']){
          const capture=sourcePhase[kind];
          if(typeof capture?.file!=='string'||capture.file!==pair[kind]||!capture.file.startsWith(kind+'/')||capture.file.split(/[\\/]+/).includes('..'))throw new Error('Ruta de imagen no coincide con el manifiesto.');
          const imageBytes=await readComparisonZipEntry(bytes,findEntry(capture.file));
          if(imageBytes.length!==Number(capture.bytes))throw new Error('Tamaño incorrecto: '+capture.file);
          const blob=new Blob([imageBytes],{type:'image/png'});
          const audit=await validateImageBlob(blob,kind,pairKey+'/'+kind,capture.sha256);
          const url=URL.createObjectURL(blob);newUrls.add(url);captures[kind]=url;
          storedImages.push({zoneId:pair.zoneId,phase:pair.phase,kind,blob,sha256:audit.sha256,size:audit.size});
          checkedPngs++;
        }
        const differencePath='previews/'+pair.zoneId+'-'+pair.phase+'-difference.jpg';
        const diffBytes=await readComparisonZipEntry(bytes,findEntry(differencePath));
        const diffBlob=new Blob([diffBytes],{type:'image/jpeg'});
        const diffAudit=await validateImageBlob(diffBlob,'difference',pairKey+'/difference');
        const diffUrl=URL.createObjectURL(diffBlob);newUrls.add(diffUrl);captures.difference=diffUrl;
        storedImages.push({zoneId:pair.zoneId,phase:pair.phase,kind:'difference',blob:diffBlob,sha256:diffAudit.sha256,size:diffAudit.size});
        checkedDiffs++;
        let zone=zoneMap.get(pair.zoneId);
        if(!zone){
          zone={id:pair.zoneId,label:pair.zoneLabel||pair.zoneId,islandIndex:Number(pair.island)-1,phases:[]};
          zoneMap.set(pair.zoneId,zone);
          previews[pair.zoneId]={label:zone.label,islandIndex:zone.islandIndex,before:{},after:{},difference:{},phases:[]};
        }
        const comparison=sourcePhase.comparison||{changedPixelRatio:Number(pair.changedPixelRatio)||null,meanAbsoluteRgbDelta:Number(pair.meanAbsoluteRgbDelta)||null};
        zone.phases.push({id:pair.phase,hour:Number(pair.hour),before:{cameraVerified:true,camera:sourcePhase.before.camera},after:{cameraVerified:true,camera:sourcePhase.after.camera},comparison});
        previews[pair.zoneId].before[pair.phase]=captures.before;
        previews[pair.zoneId].after[pair.phase]=captures.after;
        previews[pair.zoneId].difference[pair.phase]=captures.difference;
      }
      if(checkedPngs!==32||checkedDiffs!==16||zoneMap.size!==4||seenPairs.size!==16)throw new Error('No se han validado las 32 capturas, los 16 mapas y las cuatro zonas.');
      for(const zone of zoneMap.values()){
        if(zone.phases.length!==4||COMPARISON_PHASES.some(phase=>!zone.phases.some(row=>row.id===phase)))throw new Error('Falta una hora en '+zone.id+'.');
        zone.phases.sort((a,b)=>COMPARISON_PHASES.indexOf(a.id)-COMPARISON_PHASES.indexOf(b.id));
        const values=zone.phases.map(row=>Number(row.comparison?.changedPixelRatio)).filter(Number.isFinite);
        zone.averageChangedPixelRatio=values.length?values.reduce((sum,value)=>sum+value,0)/values.length:null;
        previews[zone.id].phases=zone.phases.map(row=>({id:row.id,hour:row.hour,comparison:row.comparison}));
      }
      const next={
        builds:{before:{build:String(viewer.beforeBuild||verification.beforeBuild||'0.6.407').split('·')[0].trim()},after:{build:String(viewer.afterBuild||verification.afterBuild||'0.6.409').split('·')[0].trim()}},
        capturePlan:manifest.capturePlan,zones:[...zoneMap.values()],previews,
        previewPersistence:{status:'published',completeness:'complete',zones:4,assets:storedImages.length,historyUrl:null,assetMode:'local-original-zip-import'}
      };
      const storageBytes=storedImages.reduce((sum,image)=>sum+image.size,0);
      let cacheSaved=false,storagePersisted=false,cacheWarning='';
      try{
        const estimate=await navigator.storage?.estimate?.();
        if(estimate?.quota&&estimate?.usage!==undefined&&estimate.quota-estimate.usage<storageBytes*1.15)throw new Error('No hay suficiente espacio libre en Chrome para guardar las 48 imágenes.');
        try{storagePersisted=await navigator.storage?.persist?.()===true;}catch(_){}
        await saveComparison({
          schema:1,savedAt:new Date().toISOString(),sourceArchiveName:file.name||'ELSN-comparativa-16-parejas.zip',
          verification:{status:'passed',archiveImages:104,archiveHashesVerified:104,selectedPairs:16,selectedImages:32,cameraMatches:16},
          builds:next.builds,capturePlan:manifest.capturePlan,zones:next.zones,images:storedImages,storageBytes,storagePersisted
        });
        cacheSaved=true;
      }catch(error){cacheWarning=String(error?.message||error);}
      for(const oldUrl of importedComparisonObjectUrls)URL.revokeObjectURL(oldUrl);
      importedComparisonObjectUrls.clear();
      for(const url of newUrls)importedComparisonObjectUrls.add(url);
      importedComparison=next;activeCompareZone='';activePhase='dawn';differenceVisible=false;comparePosition=50;
      if($('compareRange'))$('compareRange').value='50';
      if($('differenceToggle'))$('differenceToggle').checked=false;
      if(reset)reset.hidden=false;
      renderCompare(progressData,true);
      if(status)status.textContent=cacheSaved
        ?'Comparación guardada en este dispositivo · 16 parejas · 48 imágenes · se recuperará automáticamente la próxima vez.'+(storagePersisted?'':' Chrome no garantizó almacenamiento permanente.')
        :'Comparación cargada para esta sesión · 16 parejas · 48 imágenes. No se pudo guardar para la próxima visita: '+cacheWarning;
      if(input)input.value='';
    }catch(error){
      for(const url of newUrls)URL.revokeObjectURL(url);
      if(status)status.textContent='No se pudo importar el ZIP: '+String(error?.message||error);
      if(input)input.value='';
    }
  }
  $('compareImportZip')?.addEventListener('change',event=>{
    const file=event.target.files?.[0];
    importComparisonArchive(file);
  });
  $('compareImportReset')?.addEventListener('click',async()=>{
    for(const oldUrl of importedComparisonObjectUrls)URL.revokeObjectURL(oldUrl);
    importedComparisonObjectUrls.clear();
    importedComparison=null;activeCompareZone='';
    try{
      await deleteSavedComparison();
      if($('compareImportStatus'))$('compareImportStatus').textContent='Comparación borrada de este dispositivo. Mostrando el historial normal.';
    }catch(error){
      if($('compareImportStatus'))$('compareImportStatus').textContent='No se pudo borrar la comparación local: '+String(error?.message||error);
    }
    renderCompare(progressData,true);
  });


  function setCaptureSaveStatus(message){
    const node=$('compareSaveStatus');
    if(node)node.textContent=String(message||'');
  }
  function setCompareEmpty(title,message,showRetry=false,archiveUrl=''){
    const heading=$('compareEmptyTitle'),body=$('compareEmptyMessage'),retry=$('compareRetry'),archive=$('compareArchiveLink');
    if(heading)heading.textContent=title;
    if(body)body.textContent=message;
    if(retry)retry.hidden=!showRetry;
    const prefix='https://github.com/'+OWNER+'/'+REPO+'/actions/runs/';
    const safeArchive=typeof archiveUrl==='string'&&archiveUrl.startsWith(prefix)&&/^https:\/\/github\.com\//.test(archiveUrl)?archiveUrl:'';
    if(archive){archive.hidden=!safeArchive;if(safeArchive)archive.href=safeArchive;}
    if($('compareEmpty'))$('compareEmpty').hidden=false;
    if($('compareStage'))$('compareStage').hidden=true;
  }
  function updateCaptureDownloadButtons(){
    const ready=id=>$(id)?.dataset.captureState==='ready'&&!!$(id)?.dataset.captureUrl;
    const before=ready('beforeImage'),after=ready('afterImage'),difference=ready('differenceImage');
    const beforeButton=$('compareDownloadBefore'),afterButton=$('compareDownloadAfter'),differenceButton=$('compareDownloadDifference');
    if(beforeButton)beforeButton.disabled=!before;
    if(afterButton)afterButton.disabled=!after;
    if(differenceButton)differenceButton.disabled=!difference;
  }
  function showCompareImageFailure(imageId){
    updateCaptureDownloadButtons();
    if(imageId==='differenceImage'){
      setCaptureSaveStatus('La imagen de diferencias no está disponible. Las capturas ANTES y DESPUÉS se mantienen.');
      return;
    }
    $('compareOverallStatus').textContent='CAPTURA NO DISPONIBLE';
    setCompareControlsEnabled(false);
    const source=progressData?._sourceRun;
    setCompareEmpty('No se pudo cargar la captura','El archivo no está disponible en el historial remoto. Pulsa Reintentar carga para volver a comprobarlo.',true,source?.html_url?source.html_url+'#artifacts':'');
    setCaptureSaveStatus('No se pueden descargar imágenes hasta recuperar la captura.');
  }
  function updateCaptureAssetStatus(){
    updateCaptureDownloadButtons();
    const before=$('beforeImage'),after=$('afterImage'),difference=$('differenceImage');
    const required=[before,after].filter(image=>image?.dataset.captureUrl);
    const failed=required.some(image=>image.dataset.captureState==='failed');
    const ready=required.length===2&&required.every(image=>image.dataset.captureState==='ready');
    const differenceReady=!!difference?.dataset.captureUrl&&difference.dataset.captureState==='ready';
    const status=$('compareAssetStatus'),stage=$('compareStage'),empty=$('compareEmpty');
    if(failed){
      setCompareControlsEnabled(false);
      if(stage)stage.hidden=true;
      if(empty)empty.hidden=false;
      if(status)status.textContent='Captura rechazada: falta una imagen íntegra de la pareja.';
      $('compareOverallStatus').textContent='CAPTURA NO VÁLIDA';
      const source=progressData?._sourceRun;
      setCompareEmpty('No se pudo verificar la captura','Una imagen no se ha podido cargar o no alcanza la resolución mínima. Pulsa Reintentar para volver a comprobar los archivos.',true,source?.html_url?source.html_url+'#artifacts':'');
      return;
    }
    if(ready){
      setCompareControlsEnabled(true,differenceReady);
      if(status)status.textContent='Las dos imágenes originales están cargadas y superan la comprobación de resolución.';
      if(stage){stage.hidden=false;stage.dataset.ready='true';}
      if(empty)empty.hidden=true;
      $('compareOverallStatus').textContent='COMPARACIÓN VERIFICADA';
      return;
    }
    setCompareControlsEnabled(false);
    if(stage){stage.hidden=true;stage.dataset.ready='false';}
    if(empty)empty.hidden=false;
    if(required.length&&status)status.textContent='Comprobando archivos ANTES y DESPUÉS…';
  }
  function setCompareImageFrame(image,url,phaseIndex,isStrip,forceReload=false){
    if(!image)return;
    const safeUrl=safeComparisonUrl(url);
    if(!safeUrl){
      image.removeAttribute('src');
      image.dataset.captureUrl='';
      image.dataset.captureState='empty';
      image.dataset.captureStrip='0';
      image.style.width='';image.style.left='';image.style.right='';image.style.objectFit='';
      updateCaptureAssetStatus();
      return;
    }
    image.dataset.captureUrl=safeUrl;
    image.dataset.captureState='loading';
    image.dataset.captureStrip=isStrip?'1':'0';
    image.onload=()=>{
      if(image.dataset.captureUrl!==safeUrl)return;
      const strip=image.dataset.captureStrip==='1';
      const valid=strip
        ?image.naturalWidth>=PHASES.length*640&&image.naturalWidth%PHASES.length===0&&image.naturalHeight>=360
        :image.naturalWidth>=640&&image.naturalHeight>=360;
      if(!valid){
        image.dataset.captureState='failed';
        showCompareImageFailure(image.id);
        return;
      }
      image.dataset.captureState='ready';
      updateCaptureAssetStatus();
    };
    image.onerror=()=>{
      if(image.dataset.captureUrl!==safeUrl)return;
      image.dataset.captureState='failed';
      showCompareImageFailure(image.id);
    };
    if(isStrip){
      image.style.width='400%';
      image.style.height='100%';
      image.style.left=(-phaseIndex*100)+'%';
      image.style.right='auto';
      image.style.top='0';
      image.style.bottom='0';
      image.style.objectFit='fill';
    }else{
      image.style.width='100%';
      image.style.height='100%';
      image.style.left='0';
      image.style.right='0';
      image.style.top='0';
      image.style.bottom='0';
      image.style.objectFit='contain';
    }
    const currentSrc=(image.getAttribute('src')||'').split(/[?#]/)[0];
    if(forceReload||currentSrc!==safeUrl){
      image.src=importedComparisonObjectUrls.has(safeUrl)?safeUrl:(safeUrl+(safeUrl.includes('?')?'&':'?')+'refresh='+Date.now());
    }else if(image.complete&&image.naturalWidth>0){
      image.dataset.captureState='ready';
      updateCaptureAssetStatus();
    }else if(image.complete&&image.naturalWidth===0){
      image.dataset.captureState='failed';
      showCompareImageFailure(image.id);
    }
    updateCaptureDownloadButtons();
  }
  async function downloadCurrentCapture(kind){
    const ids={before:'beforeImage',after:'afterImage',difference:'differenceImage'};
    const image=$(ids[kind]);
    const url=safeComparisonUrl(image?.dataset.captureUrl);
    if(!url||image.dataset.captureState!=='ready'){
      setCaptureSaveStatus('La imagen todavía no está lista para descargar.');
      return;
    }
    const button=$(({before:'compareDownloadBefore',after:'compareDownloadAfter',difference:'compareDownloadDifference'})[kind]);
    if(button){button.disabled=true;button.textContent='Descargando…';}
    try{
      const controller=new AbortController();
      const timeout=window.setTimeout(()=>controller.abort(),20000);
      let response;
      try{response=await fetch(url,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',signal:controller.signal});}
      finally{window.clearTimeout(timeout);}
      if(!response.ok)throw new Error('El servidor respondió '+response.status+'.');
      const sourceBlob=await response.blob();
      const mime=(sourceBlob.type||'').toLowerCase();
      if(!sourceBlob.size||!['image/jpeg','image/png','image/webp'].includes(mime))throw new Error('El archivo recibido no es una imagen válida.');
      let downloadBlob=sourceBlob;
      let extension=sourceBlob.type==='image/png'?'png':sourceBlob.type==='image/webp'?'webp':'jpg';
      if(image.dataset.captureStrip==='1'){
        let drawable=null,dispose=()=>{};
        if(typeof createImageBitmap==='function'){
          drawable=await createImageBitmap(sourceBlob);
          dispose=()=>drawable?.close?.();
        }else{
          const temporaryUrl=URL.createObjectURL(sourceBlob);
          const temporaryImage=new Image();
          try{
            temporaryImage.src=temporaryUrl;
            if(typeof temporaryImage.decode==='function')await temporaryImage.decode();
            else await new Promise((resolve,reject)=>{temporaryImage.onload=resolve;temporaryImage.onerror=()=>reject(new Error('No se pudo leer la imagen para recortarla.'));});
            drawable=temporaryImage;
          }finally{
            dispose=()=>URL.revokeObjectURL(temporaryUrl);
          }
        }
        try{
          const frameWidth=Math.floor(drawable.width/PHASES.length);
          if(frameWidth<1||drawable.width%PHASES.length!==0)throw new Error('La tira de capturas tiene un tamaño incorrecto.');
          const canvas=document.createElement('canvas');
          canvas.width=frameWidth;canvas.height=drawable.height;
          const context=canvas.getContext('2d');
          if(!context)throw new Error('No se pudo preparar la imagen para guardarla.');
          const phaseIndex=Math.max(0,PHASES.findIndex(phase=>phase.id===activePhase));
          context.drawImage(drawable,phaseIndex*frameWidth,0,frameWidth,drawable.height,0,0,frameWidth,drawable.height);
          downloadBlob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo generar la imagen descargable.')),'image/png'));
          extension='png';
        }finally{dispose();}
      }
      const objectUrl=URL.createObjectURL(downloadBlob);
      const zone=String(activeCompareZone||'hrafn').replace(/[^a-z0-9_-]/gi,'-').slice(0,36);
      const build=kind==='before'?'antes':kind==='after'?'despues':'diferencias';
      const link=document.createElement('a');
      link.href=objectUrl;
      link.download='el-sin-nombre-'+zone+'-'+activePhase+'-'+build+'.'+extension;
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1500);
      setCaptureSaveStatus('Imagen guardada · '+PHASES.find(phase=>phase.id===activePhase)?.label+'.');
    }catch(error){
      setCaptureSaveStatus('No se pudo guardar la imagen: '+String(error?.message||error));
    }finally{
      if(button){button.textContent=kind==='before'?'Descargar ANTES':kind==='after'?'Descargar DESPUÉS':'Descargar diferencias';}
      updateCaptureDownloadButtons();
    }
  }
  // Keep the new Island 1 batch discoverable before the linked and archived camera sets.
  // The searchable mobile chooser is built from the same verified public comparison catalogue.
  function zonePickerGroup(zone){
    const id=String(zone?.id||'');
    if(id.startsWith('latest:')||id.startsWith('recent:'))return {key:'new',label:'NUEVAS CAPTURAS',badge:'NUEVA'};
    if(id.startsWith('history-'))return {key:'history',label:'HISTORIAL DE TANDAS ANTERIORES',badge:'HISTORIAL'};
    if(id.startsWith('focus:'))return {key:'linked',label:'PRIMEROS PLANOS ENLAZADOS',badge:'ENLAZADA'};
    return {key:'archive',label:'ARCHIVO ORIGINAL',badge:'ARCHIVO'};
  }
  function zonePickerTitle(zone){
    return String(zone?.label||zone?.id||'Comparación')
      .replace(/^(?:ÚLTIMA TANDA PUBLICADA|TANDA RECIENTE|HISTORIAL · LOTE #\\d+|PRIMEROS PLANOS ENLAZADOS|ARCHIVO ORIGINAL)\s*[·:]\s*/i,'')
      .replace(/^PRIMER PLANO\s*[·:]\s*/i,'');
  }
  function zonePickerProfile(zone){
    const profile=String(zone?.cameraProfile||zone?.capturePurpose||'');
    if(profile==='surf-foam')return 'Espuma y rompiente';
    if(profile==='wet-dry-transition')return 'Arena húmeda y seca';
    const title=zonePickerTitle(zone).replace(/^Isla\s+0*\d+\s*[—–-]\s*/i,'');
    return title.replace(/\s*[—–-]\s*encuadre\s+\d+\/\d+$/i,'').trim()||'Vista costera';
  }
  function setZonePickerOpen(open){
    const menu=$('compareZoneMenu'),trigger=$('compareZoneTrigger');
    if(!menu||!trigger)return;
    menu.hidden=!open;
    trigger.setAttribute('aria-expanded',String(!!open));
    trigger.classList.toggle('is-open',!!open);
    if(open){filterZonePickerOptions();$('compareZoneSearch')?.focus();}
  }
  function filterZonePickerOptions(){
    const search=$('compareZoneSearch'),list=$('compareZoneOptions');
    if(!search||!list)return;
    const query=search.value.trim().toLocaleLowerCase('es');
    list.querySelectorAll('[data-compare-zone-option]').forEach(button=>{
      button.hidden=!!query&&!button.textContent.toLocaleLowerCase('es').includes(query);
    });
    list.querySelectorAll('[data-zone-picker-group]').forEach(group=>{
      group.hidden=!group.querySelector('[data-compare-zone-option]:not([hidden])');
    });
  }
  function renderZonePicker(zones,selectedZone){
    const trigger=$('compareZoneTrigger'),menu=$('compareZoneMenu'),list=$('compareZoneOptions');
    const native=$('compareZone'),title=$('compareZoneCurrent'),badge=$('compareZoneBadge');
    if(!trigger||!menu||!list||!native)return;
    if(!Array.isArray(zones)||!zones.length||!selectedZone){
      trigger.disabled=true;
      if(title)title.textContent='Esperando nuevas capturas…';
      if(badge)badge.textContent='SIN CAPTURAS';
      list.replaceChildren();native.disabled=true;return;
    }
    trigger.disabled=false;
    const group=zonePickerGroup(selectedZone);
    const island=Number.isInteger(selectedZone.islandIndex)?selectedZone.islandIndex+1:null;
    if(badge)badge.textContent=group.key==='new'?(island?'NUEVA · ISLA '+String(island).padStart(2,'0'):'NUEVA TANDA'):group.badge;
    const view=zonePickerTitle(selectedZone).match(/encuadre\s+\d+\/\d+/i);
    if(title)title.textContent=zonePickerProfile(selectedZone)+(view?' · '+view[0]:'');
    const signature=zones.map(zone=>String(zone.id)+':'+String(zone.label||'')).join('|');
    if(native.dataset.signature!==signature){
      native.replaceChildren();
      zones.forEach(zone=>{const option=document.createElement('option');option.value=zone.id;option.textContent=zone.label||zone.id;native.appendChild(option);});
      native.dataset.signature=signature;
    }
    native.disabled=false;native.value=selectedZone.id;
    list.replaceChildren();
    [
      {key:'new',label:'NUEVAS CAPTURAS'},
      {key:'linked',label:'PRIMEROS PLANOS ENLAZADOS'},
      {key:'archive',label:'ARCHIVO ORIGINAL'}
    ].forEach(definition=>{
      const items=zones.filter(zone=>zonePickerGroup(zone).key===definition.key);
      if(!items.length)return;
      const section=document.createElement('section');
      section.className='capture-zone-option-group';section.dataset.zonePickerGroup=definition.key;
      const heading=document.createElement('h5');heading.className='capture-zone-option-heading';
      heading.textContent=definition.label+(definition.key==='new'?' · '+items.length+' vistas':' · '+items.length+' zonas');
      section.appendChild(heading);
      items.forEach(zone=>{
        const button=document.createElement('button');
        button.type='button';button.className='capture-zone-option';button.dataset.compareZoneOption=zone.id;
        button.setAttribute('role','option');button.setAttribute('aria-selected',String(zone.id===selectedZone.id));
        const number=Number.isInteger(zone.islandIndex)?String(zone.islandIndex+1).padStart(2,'0'):'—';
        const zoneView=zonePickerTitle(zone).match(/encuadre\s+(\d+\/\d+)/i);
        button.innerHTML='<span class="capture-zone-option-copy"><small>ISLA '+number+(zoneView?' · VISTA '+esc(zoneView[1]):'')+'</small><strong>'+esc(zonePickerProfile(zone))+'</strong></span><span class="capture-zone-option-mark" aria-hidden="true">'+(zone.id===selectedZone.id?'✓':'›')+'</span>';
        section.appendChild(button);
      });
      list.appendChild(section);
    });
    filterZonePickerOptions();
  }

  function setCompareControlsEnabled(enabled,hasDifference=false){
    const range=$('compareRange'),reset=$('compareReset'),fullscreen=$('compareFullscreen'),difference=$('differenceToggle');
    if(range)range.disabled=!enabled||comparisonMode==='side-by-side';
    if(reset)reset.disabled=!enabled;
    if(fullscreen){fullscreen.disabled=!enabled;fullscreen.hidden=!enabled;}
    if(difference)difference.disabled=!enabled||!hasDifference;
    document.querySelectorAll('[data-compare-preset]').forEach(button=>{button.disabled=!enabled||comparisonMode==='side-by-side';});
    const viewerHint=document.querySelector('.capture-viewer-toolbar strong');
    if(viewerHint)viewerHint.textContent=enabled?'Arrastra la línea para descubrir el cambio':'La vista se activará cuando haya capturas verificadas.';
    const sliderPanel=document.querySelector('.capture-slider-panel');
    if(sliderPanel)sliderPanel.hidden=!enabled;
    if(!enabled){
      comparePosition=50;
      differenceVisible=false;
      if(range)range.value='50';
      if(difference)difference.checked=false;
      $('compareStage')?.classList.remove('show-difference');
      if($('compareStage'))$('compareStage').dataset.ready='false';
      document.querySelectorAll('[data-compare-preset]').forEach(button=>
        button.setAttribute('aria-pressed',String(button.dataset.comparePreset==='50')));
    }
  }

  setCompareControlsEnabled(false);
  function renderGenerationIdentity(){
    const host=$('captureComparisonSlot');
    if(!host)return;
    let panel=$('captureGenerationIdentity');
    if(!panel){
      panel=document.createElement('section');
      panel.id='captureGenerationIdentity';
      panel.setAttribute('aria-live','polite');
      host.before(panel);
    }
    panel.hidden=false;
    panel.style.cssText='display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;padding:7px 10px;margin:0 0 7px;border:1px solid #bca56a;border-radius:12px;background:#111b20;color:#f4e8c9;font-size:.76rem;line-height:1.25;min-width:0';
    const entry=comparisonCatalog?.latest;
    panel.replaceChildren();
    const heading=document.createElement('strong');
    heading.style.cssText='font-size:.72rem;color:#a8e6bd;white-space:nowrap'
    heading.textContent=entry?'ÚLTIMA GENERACIÓN DEL CATÁLOGO':'IDENTIFICACIÓN DE CAPTURAS';
    panel.append(heading);
    if(!entry){
      const p=document.createElement('span');
      p.textContent='Esperando verificación del catálogo. No se puede confirmar la última tanda.';
      panel.append(p);
    }else{
      const id=document.createElement('strong');
      id.style.cssText='font-size:1rem;line-height:1;white-space:nowrap'
      id.textContent='#'+String(entry.runId);
      panel.append(id);
      const date=entry.review?.createdAt;
      const p=document.createElement('span');
      const formatted=date?new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'}).format(new Date(date)):'Fecha no disponible';
      p.style.cssText='margin:0;overflow-wrap:anywhere';
      p.textContent=formatted+' · '+(entry.pairCount||0)+' parejas / '+((entry.pairCount||0)*2)+' fotos · '+(entry.review?.baseline?.version||'—')+' → '+(entry.review?.candidate?.version||'—');
      panel.append(p);
      const note=document.createElement('small');
      note.textContent='Cámara: '+(entry.matchedCameras===true?'verificada':'pendiente de verificar');
      note.style.cssText='font-size:.68rem;color:#c6b98f'
      panel.append(note);
    }
    const button=document.createElement('button');
    button.type='button';
    button.textContent='Actualizar';
    button.style.cssText='min-height:28px;padding:3px 8px;font-size:.72rem;line-height:1.1';
    button.addEventListener('click',()=>window.location.reload());
    panel.append(button);
  }

  function renderCompare(manifest,forceRetry=false){
    renderGenerationIdentity();
    const reportComparison=manifest?.results?.beforeAfter;
    const publishedData=hasPublishedComparison(publishedComparisonData)?publishedComparisonData:reportComparison;
    const publishedReady=hasPublishedComparison(publishedData)&&publishedData?.previewPersistence?.completeness==='complete';
    // The compact trusted history index is preferred; the full report is the
    // backward-compatible fallback. A local ZIP is only used when neither exists.
    const data=publishedReady?publishedData:(importedComparison||publishedData);
    const previews=data?.previews||{},zones=Array.isArray(data?.zones)?data.zones:[];
    const automaticStatus=$('compareImportStatus');
    const automaticDetails=$('compareImportDetails');
    if(automaticStatus&&publishedReady){
      const verifiedPairs=countVerifiedComparisonPairs(publishedData);
      let detailText='';
      if(publishedData.sourceSets){
        const recentSummary=publishedData.sourceSets.recentPairCount
          ?' · Nuevos primeros planos: '+publishedData.sourceSets.recentPairCount+' parejas (encuadre independiente; no emparejado con las cámaras antiguas)'
          :'';
        const latestSummary=publishedData.sourceSets.latestPairCount
          ?' · Última tanda automática: '+publishedData.sourceSets.latestPairCount+' parejas'
          :'';
        detailText='Archivo original: '+publishedData.sourceSets.originalPairCount+' parejas · Primeros planos enlazados: '+publishedData.sourceSets.focusedPairCount+' parejas'+recentSummary+latestSummary+' · '+zones.length+' zonas cargadas · '+(publishedData.builds?.before?.build||'ANTES')+' → '+(publishedData.builds?.after?.build||'DESPUÉS')+'. Todo listo; no hace falta importar ningún ZIP.';
      }else{
        detailText='Comparación cargada automáticamente · '+zones.length+' zonas · '+verifiedPairs+' parejas verificadas · '+(publishedData.builds?.before?.build||'ANTES')+' → '+(publishedData.builds?.after?.build||'DESPUÉS')+'. No hace falta importar el ZIP.';
      }
      if(comparisonCatalogWarning)detailText+=' · '+comparisonCatalogWarning;
      automaticStatus.textContent=zones.length+' vistas guardadas · '+verifiedPairs+' parejas verificadas';
      if(automaticDetails)automaticDetails.textContent=detailText;
    }
    if(automaticDetails&&publishedReady&&publishedData.captureReview?.id){
      const review=publishedData.captureReview;
      automaticDetails.textContent+=' · REV '+review.id+' · '+(review.title||'Revisión visual')+
        ' · LOTE #'+(review.runId||publishedData.captureRunId||'—')+
        ' · '+(review.status||'pendiente de revisión visual');
    }
    if(!zones.length)renderIslandGallery(data);
    const persistence=data?.previewPersistence||manifest?.capturePersistence;
    const historyLink=$('compareHistoryLink');
    if(historyLink){
      const prefix='https://github.com/'+OWNER+'/'+REPO+'/tree/inspector-status/runs/';
      const url=typeof persistence?.historyUrl==='string'&&persistence.historyUrl.startsWith(prefix)&&persistence.historyUrl.endsWith('/previews')
        ?persistence.historyUrl:'';
      historyLink.href=url||'#';
      historyLink.hidden=!url;
    }
    $('beforeBuild').textContent=data?.builds?.before?.build||'—';
    $('afterBuild').textContent=data?.builds?.after?.build||'—';
    const zoneSelect=$('compareZone');
    let selectedZone=null,selectedPreviews=null,selectedPhase=null,stripMode=false;
    if(zones.length){
      const preferredZone=zones.find(zone=>String(zone.id||'').startsWith('latest:'))||
        zones.find(zone=>String(zone.id||'').startsWith('recent:'))||zones[0];
      if(!activeCompareZone||!zones.some(zone=>zone.id===activeCompareZone))activeCompareZone=preferredZone.id;
      selectedZone=zones.find(zone=>zone.id===activeCompareZone)||zones[0];
      selectedPreviews=previews[selectedZone.id]||selectedZone.previews||null;
      if(zoneSelect){
        const current=zoneSelect.value;
        const signature=zones.map(zone=>zone.id+':'+zone.label).join('|');
        if(zoneSelect.dataset.signature!==signature){
          zoneSelect.replaceChildren();
          zones.forEach(zone=>{
            const option=document.createElement('option');
            option.value=zone.id;option.textContent=zone.label||zone.id;
            zoneSelect.appendChild(option);
          });
          zoneSelect.dataset.signature=signature;
        }
        zoneSelect.disabled=false;
        zoneSelect.value=selectedZone.id;
        if(current&&current!==selectedZone.id)zoneSelect.value=selectedZone.id;
      }
      renderZonePicker(zones,selectedZone);
      renderIslandGallery(data);
      const island=Number.isInteger(selectedZone.islandIndex)?' · Isla '+(selectedZone.islandIndex+1):'';
      const selectedReview=selectedZone.captureReview||null;
      const reviewMeta=selectedReview?.id
        ?' · REV '+selectedReview.id+' · '+(selectedReview.title||'Revisión visual')+
          ' · LOTE #'+(selectedReview.runId||selectedZone.captureRunId||'—')+
          ' · '+(selectedReview.cameraPolicy||'Cámaras A/B verificadas')
        :'';
      $('compareZoneMeta').textContent=(selectedZone.label||selectedZone.id)+island+reviewMeta+' · hora registrada y cámara comprobada frente a la solicitud';
      const phaseRows=selectedZone.phases||selectedPreviews?.phases||[];
      const usablePhase=row=>!!(row?.before?.cameraVerified&&row?.after?.cameraVerified&&
        getPhaseCaptureUrl(selectedPreviews,'before',row.id)&&getPhaseCaptureUrl(selectedPreviews,'after',row.id));
      if(!phaseRows.some(row=>row.id===activePhase&&usablePhase(row))){
        const firstAvailable=phaseRows.find(usablePhase);
        if(firstAvailable)activePhase=firstAvailable.id;
      }
      document.querySelectorAll('[data-phase]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.phase===activePhase)));
      selectedPhase=phaseRows.find(row=>row.id===activePhase)||null;
      const legacyStripMode=typeof selectedPreviews?.before==='string'&&typeof selectedPreviews?.after==='string';
      const phaseBeforeUrl=getPhaseCaptureUrl(selectedPreviews,'before',activePhase);
      const phaseAfterUrl=getPhaseCaptureUrl(selectedPreviews,'after',activePhase);
      const phaseDifferenceUrl=getPhaseCaptureUrl(selectedPreviews,'difference',activePhase);
      const cameraVerified=phase=>!!(phase?.before?.cameraVerified&&phase?.after?.cameraVerified);
      const phaseHasImages=phaseId=>!!(getPhaseCaptureUrl(selectedPreviews,'before',phaseId)&&getPhaseCaptureUrl(selectedPreviews,'after',phaseId));
      const availablePhases=phaseRows.filter(phase=>cameraVerified(phase)&&phaseHasImages(phase.id)).length;
      const ready=!!cameraVerified(selectedPhase)&&!!phaseBeforeUrl&&!!phaseAfterUrl;
      const setCompareText=(id,value)=>{const target=$(id);if(target)target.textContent=value;};
      const phaseIndexForHeading=PHASES.findIndex(phase=>phase.id===activePhase);
      const comparison=selectedPhase?.comparison||{};
      const phaseComparison=comparison;
      const sandRegion=comparison?.sandRegion?.status==='measured'&&Number.isFinite(Number(comparison?.sandRegion?.changedPixelRatio))?comparison.sandRegion:null;
      const measuredZoneRatios=phaseRows.map(row=>row?.comparison?.changedPixelRatio).filter(value=>value!==null&&value!==undefined&&Number.isFinite(Number(value))).map(Number);
      const zoneAverage=selectedZone.averageChangedPixelRatio!==null&&selectedZone.averageChangedPixelRatio!==undefined
        ?Number(selectedZone.averageChangedPixelRatio)
        :measuredZoneRatios.length?measuredZoneRatios.reduce((sum,value)=>sum+value,0)/measuredZoneRatios.length:null;
      setCompareText('compareZoneCount',String(zones.length));
      setCompareText('comparePhaseCount',availablePhases+' / '+phaseRows.length);
      setCompareText('compareZoneDelta',zoneAverage!==null&&zoneAverage!==undefined&&Number.isFinite(Number(zoneAverage))?number(Number(zoneAverage)*100,1)+'%':'—');
      setCompareText('compareCaptureState',availablePhases===phaseRows.length&&phaseRows.length>0?'Completa':availablePhases>0?'Parcial':'Pendiente');
      setCompareText('compareCaptureStateNote',availablePhases+' de '+phaseRows.length+' horas verificadas');
      setCompareText('compareOverallStatus',ready?'COMPARACIÓN DISPONIBLE':availablePhases?'EVIDENCIA PARCIAL':'ESPERANDO CAPTURAS');
      setCompareText('compareChangedHeading','Imagen completa · píxeles diferentes');
      setCompareText('compareSandHeading','Arena · diferencia dentro de la máscara mineral');
      setCompareText('compareChangedRatio',phaseComparison.changedPixelRatio!==null&&phaseComparison.changedPixelRatio!==undefined?number(Number(phaseComparison.changedPixelRatio)*100,1)+'%':'—');
      setCompareText('compareChangedPixels',phaseComparison.changedPixels!==null&&phaseComparison.changedPixels!==undefined?number(phaseComparison.changedPixels,0)+' de '+number(phaseComparison.totalPixels,0)+' píxeles':'Sin medición disponible');
      setCompareText('compareSandChangedRatio',sandRegion?number(Number(sandRegion.changedPixelRatio)*100,1)+'%':'Sin medición disponible');
      setCompareText('compareSandChangedPixels',sandRegion?number(sandRegion.changedPixels,0)+' de '+number(sandRegion.maskPixelCount,0)+' píxeles de la máscara':'Sin medición de arena');
      setCompareText('compareSandCoverage',sandRegion?number(sandRegion.maskCoveragePct,1)+'% de la imagen':'—');
      setCompareText('compareSandMeanDelta',sandRegion?number(sandRegion.meanAbsoluteRgbDelta,2)+' / 255 RGB':'—');
      const commonCameraVerified=hasVerifiedCommonCameraReference(selectedPhase);
      const cameraBadge=$('compareCameraBadge');
      if(cameraBadge){
        cameraBadge.textContent=commonCameraVerified?'CÁMARA SINCRONIZADA':'SIN REFERENCIA COMÚN';
        cameraBadge.classList.toggle('is-unverified',!commonCameraVerified);
        cameraBadge.setAttribute('aria-label',commonCameraVerified?'Cámara sincronizada y verificada en ambas versiones':'La misma posición de cámara no está verificada entre las dos versiones');
      }
      setCompareText('compareCameraStatus',commonCameraVerified?'Cámara sincronizada y verificada':'Capturas válidas por separado; falta una referencia común');

      setCompareText('compareMeanDelta',phaseComparison.meanAbsoluteRgbDelta!==null&&phaseComparison.meanAbsoluteRgbDelta!==undefined?number(phaseComparison.meanAbsoluteRgbDelta,2)+' / 255 RGB':'—');
      setCompareText('compareEdgeDelta',phaseComparison.edgeEnergyDeltaPct!==null&&phaseComparison.edgeEnergyDeltaPct!==undefined?(Number(phaseComparison.edgeEnergyDeltaPct)>0?'+':'')+number(phaseComparison.edgeEnergyDeltaPct,1)+'%':'—');
      setCompareText('compareCaptureStatus',ready?(commonCameraVerified?'Lista · cámara sincronizada':'Imágenes válidas · cámara no comparada'):'No disponible para esta hora');
      const beforeBuildRevision=data?.builds?.before?.revision?String(data.builds.before.revision).slice(0,12):'sin SHA';
       const afterBuildRevision=data?.builds?.after?.revision?String(data.builds.after.revision).slice(0,12):'sin SHA';
       setCompareText('compareVersionPair',(data?.builds?.before?.build||'Anterior')+' · '+beforeBuildRevision+' → '+(data?.builds?.after?.build||'Nueva')+' · '+afterBuildRevision);
      setCompareText('phaseName',PHASES[phaseIndexForHeading]?.label||activePhase);
      setCompareText('phaseTime',PHASES[phaseIndexForHeading]?.time||'');
      document.querySelectorAll('[data-phase]').forEach(button=>{
        const p=PHASES.find(x=>x.id===button.dataset.phase);
        const row=phaseRows.find(item=>item.id===p?.id);
        const imageUrl=getPhaseCaptureUrl(selectedPreviews,'after',p?.id)||getPhaseCaptureUrl(selectedPreviews,'before',p?.id);
        button.disabled=!(row?.before?.cameraVerified&&row?.after?.cameraVerified&&imageUrl);
        button.setAttribute('aria-pressed',String(button.dataset.phase===activePhase));
        const img=button.querySelector('img');
        if(img){
          if(imageUrl){
            img.src=imageUrl;
            img.style.width='100%';img.style.height='100%';img.style.left='0';img.style.right='0';img.style.objectFit='cover';
            img.alt=(p?.label||'Fase')+' — captura original · '+selectedZone.label;
          }else{
            img.removeAttribute('src');
            img.alt='';
          }
        }
        const placeholder=button.querySelector('.phase-placeholder');
        if(placeholder)placeholder.textContent=button.disabled?'Pendiente':'Imagen lista';
      });
      if(!ready){
        setCompareControlsEnabled(false);
        setCompareImageFrame($('beforeImage'),null,0,true);
        setCompareImageFrame($('afterImage'),null,0,true);
        setCompareImageFrame($('differenceImage'),null,0,true);
        const persistence=data?.previewPersistence||manifest?.capturePersistence;
        const message=persistence?.status==='published'&&persistence?.completeness==='partial'
          ?'Se han guardado las capturas válidas de esta ejecución, pero la comparación quedó incompleta. Revisa las fases disponibles.'
          :persistence?.status==='failed'
          ?'Las capturas se generaron, pero no se confirmó su guardado: '+String(persistence.error||'error de almacenamiento')
          :manifest?._isLastGood
            ?'Se muestran las últimas capturas guardadas del informe anterior.'
            :manifest?.level!=='deep'
              ?'Esta ejecución no genera comparativas. Inicia una inspección en nivel Profundo para crear y guardar capturas.'
              :activeRun?.status==='in_progress'
                ?'La inspección sigue en curso. Las imágenes aparecerán cuando termine la captura y se guarden en el historial.'
                :activeRun?.status==='queued'
                  ?'La inspección está en cola. Las capturas aparecerán cuando se ejecute el nivel Profundo.'
                  :'La inspección terminó sin imágenes publicadas. Revisa los archivos de la ejecución.';
        const archiveUrl=manifest?._sourceRun?.html_url?manifest._sourceRun.html_url+'#artifacts':'';
        setCompareEmpty('Capturas pendientes',message,false,archiveUrl);
        $('phaseMeta').textContent=availablePhases+' / '+phaseRows.length+' horas disponibles';
        setCompareText('compareCaptureState',persistence?.status==='failed'?'No guardadas':persistence?.completeness==='partial'?'Parciales':'Pendiente');
        setCompareText('compareCaptureStatus','Esperando archivos');
        setCaptureSaveStatus(persistence?.status==='failed'?'El último guardado falló: '+String(persistence.error||'error de almacenamiento'):persistence?.completeness==='partial'?'Capturas parciales guardadas · '+(persistence.assets||0)+' archivos.':'Las descargas se activan al cargar las imágenes.');
        return;
      }
      setCompareControlsEnabled(false);
      $('compareOverallStatus').textContent='VERIFICANDO IMÁGENES';
      setCaptureSaveStatus('Comprobando integridad de las imágenes originales…');
      setCompareEmpty('Verificando capturas','La cámara ya está verificada. Se están cargando los dos PNG originales y comprobando sus dimensiones.',false);
      const phaseIndex=PHASES.findIndex(phase=>phase.id===activePhase);
      setCompareImageFrame($('beforeImage'),phaseBeforeUrl,phaseIndex,legacyStripMode,forceRetry);
      setCompareImageFrame($('afterImage'),phaseAfterUrl,phaseIndex,legacyStripMode,forceRetry);
      setCompareImageFrame($('differenceImage'),phaseDifferenceUrl,phaseIndex,legacyStripMode,forceRetry);
      const persistence=data?.previewPersistence||manifest?.capturePersistence;
      const sourceLabel=manifest?._isLastGood&&manifest?._sourceRun?' · informe #'+(manifest._sourceRun.run_number||'anterior'):'';
      if(persistence?.status==='published'){
        const partial=persistence?.completeness==='partial';
        const captureRunStatus=$('captureRunStatus');
        if(captureRunStatus)captureRunStatus.textContent=partial
          ?'Captura parcial guardada. Las imágenes válidas ya están disponibles en esta galería.'
          :'Captura guardada en el historial. Puedes abrirla, mover el deslizador o descargar las imágenes.';
        setCaptureSaveStatus((partial?'Capturas parciales guardadas · ':'Guardadas en el historial · ')+(persistence.assets||0)+' archivos · '+(persistence.zones||zones.length)+' zonas'+sourceLabel+'.');
        $('compareOverallStatus').textContent=partial?'CAPTURAS PARCIALES GUARDADAS':'CAPTURAS GUARDADAS';
      }else if(manifest?._isLastGood){
        setCaptureSaveStatus('Mostrando las últimas capturas guardadas'+sourceLabel+'.');
      }else if(persistence?.status==='failed'){
        setCaptureSaveStatus('Guardado incompleto: '+String(persistence.error||'error desconocido'));
        $('compareOverallStatus').textContent='GUARDADO INCOMPLETO';
      }
      $('phaseName').textContent=PHASES[phaseIndex]?.label||activePhase;
      $('phaseTime').textContent=PHASES[phaseIndex]?.time||'';
      $('beforeTag').textContent='ANTES · '+(data?.builds?.before?.build||'versión anterior');
      $('afterTag').textContent='DESPUÉS · '+(data?.builds?.after?.build||'candidata');
      const phaseSummaryComparison=selectedPhase?.comparison;
      const changed=phaseSummaryComparison?.changedPixelRatio;
      $('phaseMeta').textContent='Zona '+(zones.findIndex(zone=>zone.id===selectedZone.id)+1)+' / '+zones.length+' · '+(changed!=null?number(changed*100,1)+'% de píxeles distintos':availablePhases+' horas capturadas');
      updateCompareOverlay();
      return;
    }

    // Backward compatibility: older four-phase runs only contain one Hrafn camera.
    if(zoneSelect){zoneSelect.replaceChildren();const option=document.createElement('option');option.value='';option.textContent='Bahía de Hrafn · versión anterior';zoneSelect.append(option);zoneSelect.disabled=true;}
    const legacyAvailable=PHASES.filter(phase=>previews[phase.id]?.before&&previews[phase.id]?.after).length;
    const legacyComparison=data?.phases?.find(phase=>phase.id===activePhase)?.comparison||{};
    const setLegacyText=(id,value)=>{const target=$(id);if(target)target.textContent=value;};
    setLegacyText('compareZoneCount','1');
    setLegacyText('comparePhaseCount',legacyAvailable+' / 4');
    setLegacyText('compareZoneDelta','—');
    setLegacyText('compareCaptureState',legacyAvailable===4?'Completa':legacyAvailable?'Parcial':'Pendiente');
    setLegacyText('compareCaptureStateNote','Comparación heredada de una sola zona');
    setLegacyText('compareOverallStatus',legacyAvailable?'COMPARACIÓN HEREDADA':'ESPERANDO CAPTURAS');
    setLegacyText('compareChangedRatio',legacyComparison.changedPixelRatio!=null?number(Number(legacyComparison.changedPixelRatio)*100,1)+'%':'—');
    setLegacyText('compareChangedPixels',legacyComparison.changedPixels!=null?number(legacyComparison.changedPixels,0)+' de '+number(legacyComparison.totalPixels,0)+' píxeles':'Sin medición disponible');
    setLegacyText('compareCameraStatus','Datos de cámara no registrados');
    setLegacyText('compareMeanDelta',legacyComparison.meanAbsoluteRgbDelta!=null?number(legacyComparison.meanAbsoluteRgbDelta,2)+' / 255 RGB':'—');
    setLegacyText('compareEdgeDelta',legacyComparison.edgeEnergyDeltaPct!=null?number(legacyComparison.edgeEnergyDeltaPct,1)+'%':'—');
    setLegacyText('compareCaptureStatus',legacyAvailable?'Lista · formato heredado':'No disponible');
    setLegacyText('compareVersionPair',(data?.builds?.before?.build||'Anterior')+' → '+(data?.builds?.after?.build||'Nueva'));
    $('compareZoneMeta').textContent='Comparación heredada de una sola zona. Las nuevas inspecciones incluirán más zonas del archipiélago.';
    const ready=PHASES.filter(p=>safeComparisonUrl(previews[p.id]?.before)&&safeComparisonUrl(previews[p.id]?.after));
    document.querySelectorAll('[data-phase]').forEach(button=>{
      const p=PHASES.find(x=>x.id===button.dataset.phase),item=previews[p?.id];
      button.disabled=!(item?.before&&item?.after);
      button.setAttribute('aria-pressed',String(button.dataset.phase===activePhase));
      const img=button.querySelector('img');if(img&&item?.after){img.src=item.after;img.alt=p.label+' — después';}
      const placeholder=button.querySelector('.phase-placeholder');if(placeholder)placeholder.textContent=item?.before&&item?.after?'Lista':'Pendiente';
    });
    const selected=previews[activePhase];
    const beforeImage=$('beforeImage'),afterImage=$('afterImage'),differenceImage=$('differenceImage');
    if(!selected?.before||!selected?.after){
      setCompareControlsEnabled(false);
      setCompareImageFrame(beforeImage,null,0,false);setCompareImageFrame(afterImage,null,0,false);setCompareImageFrame(differenceImage,null,0,false);
      const source=manifest?._sourceRun,hasRecordedPhases=(data?.phases?.length||0)>0;
      const archiveMessage=hasRecordedPhases&&source?.run_number?'El informe #'+source.run_number+' contiene horarios comparados, pero no hay miniaturas accesibles para el visor.':'Esta ejecución todavía no tiene imágenes guardadas.';
      setCompareEmpty('Capturas no disponibles',archiveMessage,true,source?.html_url?source.html_url+'#artifacts':'');
      $('phaseMeta').textContent=ready.length+' / 4 fases disponibles';return;
    }
    setCompareControlsEnabled(false);
    setCompareEmpty('Verificando capturas','Comprobando que ambas imágenes originales se pueden cargar correctamente.',false);
    setCompareImageFrame(beforeImage,selected.before,0,false,forceRetry);setCompareImageFrame(afterImage,selected.after,0,false,forceRetry);
    if(selected.difference)setCompareImageFrame(differenceImage,selected.difference,0,false,forceRetry);else setCompareImageFrame(differenceImage,null,0,false);
    $('phaseName').textContent=PHASES.find(p=>p.id===activePhase)?.label||activePhase;
    $('phaseTime').textContent=PHASES.find(p=>p.id===activePhase)?.time||'';
    $('beforeTag').textContent='ANTES · '+(data?.builds?.before?.build||'versión anterior');
    $('afterTag').textContent='DESPUÉS · '+(data?.builds?.after?.build||'candidata');
    const comparison=data?.phases?.find(p=>p.id===activePhase)?.comparison;
    $('phaseMeta').textContent=ready.length+' / 4 fases · '+(comparison?.changedPixelRatio!=null?number(comparison.changedPixelRatio*100,1)+'% de píxeles distintos':'comparación visual capturada');
    updateCompareOverlay();
  }
    function updateCompareOverlay(){
    const stage=$('compareStage'),sideBySide=comparisonMode==='side-by-side';
    if(!stage)return;
    stage.classList.toggle('is-side-by-side',sideBySide);
    $('afterImage').style.clipPath=sideBySide?'none':'inset(0 0 0 '+comparePosition+'%)';
    $('compareDivider').style.left=comparePosition+'%';
    $('compareDivider').hidden=sideBySide;
    $('compareRange').value=String(comparePosition);
    $('compareRange').disabled=sideBySide||stage.dataset.ready!=='true';
    document.querySelectorAll('[data-compare-preset]').forEach(button=>{button.disabled=sideBySide||stage.dataset.ready!=='true';});
    const modeButton=$('compareSideBySide');
    if(modeButton){modeButton.setAttribute('aria-pressed',String(sideBySide));modeButton.textContent=sideBySide?'Volver al barrido':'Lado a lado';}
    stage.classList.toggle('show-difference',differenceVisible&&!!$('differenceImage').getAttribute('src'));
    $('differenceToggle').checked=differenceVisible;
  }
  document.querySelectorAll('[data-phase]').forEach(button=>button.addEventListener('click',()=>{activePhase=button.dataset.phase;document.querySelectorAll('[data-phase]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));renderCompare(progressData);}));
  $('compareZone')?.addEventListener('change',event=>{activeCompareZone=event.target.value;renderCompare(progressData);});
  $('compareZoneTrigger')?.addEventListener('click',()=>{
    const menu=$('compareZoneMenu');
    setZonePickerOpen(!!menu?.hidden);
  });
  $('compareZoneSearch')?.addEventListener('input',filterZonePickerOptions);
  $('compareZoneOptions')?.addEventListener('click',event=>{
    const option=event.target.closest('[data-compare-zone-option]');
    if(!option)return;
    activeCompareZone=option.dataset.compareZoneOption||'';
    const native=$('compareZone');
    if(native)native.value=activeCompareZone;
    setZonePickerOpen(false);
    renderCompare(progressData);
  });
  document.addEventListener('click',event=>{
    if(!event.target.closest('.capture-zone-picker'))setZonePickerOpen(false);
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')setZonePickerOpen(false);});
  $('compareDownloadBefore')?.addEventListener('click',()=>downloadCurrentCapture('before'));
  $('compareDownloadAfter')?.addEventListener('click',()=>downloadCurrentCapture('after'));
  $('compareDownloadDifference')?.addEventListener('click',()=>downloadCurrentCapture('difference'));
  $('compareRetry')?.addEventListener('click',()=>renderCompare(progressData,true));
  $('compareSideBySide')?.addEventListener('click',()=>{
    comparisonMode=comparisonMode==='wipe'?'side-by-side':'wipe';
    updateCompareOverlay();
  });
  updateCaptureDownloadButtons();
  function syncComparePresetState(){
    document.querySelectorAll('[data-compare-preset]').forEach(item=>
      item.setAttribute('aria-pressed',String(Number(item.dataset.comparePreset)===comparePosition)));
  }
  $('compareRange').addEventListener('input',event=>{
    comparePosition=Math.max(0,Math.min(100,Number(event.target.value)||0));
    syncComparePresetState();
    updateCompareOverlay();
  });
  const compareStagePointer=$('compareStage');
  let comparePointerId=null;
  function setComparePositionFromPointer(event){
    const bounds=compareStagePointer.getBoundingClientRect();
    if(!bounds.width)return;
    comparePosition=Math.max(0,Math.min(100,((event.clientX-bounds.left)/bounds.width)*100));
    syncComparePresetState();
    updateCompareOverlay();
  }
  compareStagePointer?.addEventListener('pointerdown',event=>{
    if(compareStagePointer.hidden||compareStagePointer.dataset.ready!=='true'||comparisonMode!=='wipe'||!event.isPrimary||event.button!==0||event.target.closest('button,a,input'))return;
    event.preventDefault();
    comparePointerId=event.pointerId;
    compareStagePointer.classList.add('is-dragging');
    try{compareStagePointer.setPointerCapture(event.pointerId);}catch(_){}
    setComparePositionFromPointer(event);
  });
  compareStagePointer?.addEventListener('pointermove',event=>{
    if(comparePointerId===event.pointerId){event.preventDefault();setComparePositionFromPointer(event);}
  });
  const stopComparePointer=event=>{
    if(comparePointerId!==event.pointerId)return;
    comparePointerId=null;
    compareStagePointer.classList.remove('is-dragging');
    try{if(compareStagePointer.hasPointerCapture(event.pointerId))compareStagePointer.releasePointerCapture(event.pointerId);}catch(_){}
  };
  compareStagePointer?.addEventListener('pointerup',stopComparePointer);
  compareStagePointer?.addEventListener('pointercancel',stopComparePointer);
  compareStagePointer?.addEventListener('dragstart',event=>event.preventDefault());
  compareStagePointer?.addEventListener('lostpointercapture',event=>{
    if(comparePointerId===event.pointerId){comparePointerId=null;compareStagePointer.classList.remove('is-dragging');}
  });
  $('differenceToggle').addEventListener('change',event=>{differenceVisible=event.target.checked;updateCompareOverlay();});
  document.querySelectorAll('[data-compare-preset]').forEach(button=>button.addEventListener('click',()=>{
    comparePosition=Math.max(0,Math.min(100,Number(button.dataset.comparePreset)||0));
    document.querySelectorAll('[data-compare-preset]').forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
    updateCompareOverlay();
  }));
  $('compareReset')?.addEventListener('click',()=>{
    comparePosition=50;
    differenceVisible=false;
    document.querySelectorAll('[data-compare-preset]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.comparePreset==='50')));
    updateCompareOverlay();
  });
  const fullscreenButton=$('compareFullscreen');
  const fullscreenExit=$('compareZoomExit');
  function setCompareFullscreenState(enabled){
    const stage=$('compareStage');
    if(stage)stage.classList.toggle('is-zoomed',!!enabled);
    document.body.classList.toggle('capture-zoom-open',!!enabled);
    if(fullscreenExit)fullscreenExit.hidden=!enabled;
    if(fullscreenButton){
      fullscreenButton.innerHTML=enabled?'↙ <span>Salir</span>':'⛶ <span>Ampliar</span>';
      fullscreenButton.setAttribute('aria-label',enabled?'Salir de la ampliación':'Ampliar comparación');
      fullscreenButton.setAttribute('aria-pressed',String(!!enabled));
    }
    updateCompareOverlay();
  }
  async function toggleCompareFullscreen(){
    const stage=$('compareStage');
    if(!stage||stage.hidden)return;
    if(stage.classList.contains('is-zoomed')||document.fullscreenElement===stage){
      if(document.fullscreenElement===stage){try{await document.exitFullscreen();}catch(_){}}
      setCompareFullscreenState(false);
      return;
    }
    // Fullscreen is used as a viewport, not as a magnifier: the entire original 16:9
    // capture remains visible with contain-fit and no fixed scale multiplier.
    let nativeFullscreen=false;
    try{if(stage.requestFullscreen){await stage.requestFullscreen();nativeFullscreen=document.fullscreenElement===stage;}}catch(_){}
    setCompareFullscreenState(true);
    if(nativeFullscreen)stage.dataset.nativeFullscreen='true';
    else delete stage.dataset.nativeFullscreen;
  }
  fullscreenButton?.addEventListener('click',toggleCompareFullscreen);
  fullscreenExit?.addEventListener('click',toggleCompareFullscreen);
  document.addEventListener('fullscreenchange',()=>{
    const stage=$('compareStage');
    if(!stage)return;
    const active=document.fullscreenElement===stage;
    // Escape, Android Back or the system fullscreen exit must always restore the normal layout.
    if(!active&&stage.classList.contains('is-zoomed'))setCompareFullscreenState(false);
    else if(fullscreenButton){
      fullscreenButton.innerHTML=active?'↙ <span>Salir</span>':'⛶ <span>Ampliar</span>';
      fullscreenButton.setAttribute('aria-label',active?'Salir de la ampliación':'Ampliar comparación');
      fullscreenButton.setAttribute('aria-pressed',String(active));
    }
  });

  function coordinate(item){const x=Number(item?.position?.x??item?.x),z=Number(item?.position?.z??item?.z);return Number.isFinite(x)&&Number.isFinite(z)?{x,z}:null;}
  function measuredGrounding(structure,grounding){
    const pos=coordinate(structure);if(!pos)return {state:'unknown',delta:null,source:'No hay coordenadas válidas.'};
    const rows=[...(grounding?.habitableStructures||[]),...(grounding?.settlementHouses||[]),...(grounding?.settlementCamps||[]),...(grounding?.garrisons||[])];
    let match=null,best=Infinity;
    for(const row of rows){const p=coordinate(row);if(!p)continue;const distance=Math.hypot(p.x-pos.x,p.z-pos.z);if(distance<best&&distance<1.1){best=distance;match=row;}}
    const explicit=match?.maximumBaseGapMeters??match?.baseAnchorGapMeters??match?.maximumStructuralBaseGapMeters;
    const fallback=structure.bottomAboveTerrainMeters;
    const delta=explicit!=null&&Number.isFinite(Number(explicit))?Number(explicit):fallback!=null&&Number.isFinite(Number(fallback))?Number(fallback):null;
    if(delta==null)return {state:'unknown',delta:null,source:'Inventariada; falta medición de apoyo a escala centimétrica.'};
    return {state:Math.abs(delta)<=.02?'grounded':'misaligned',delta,source:match?'Auditoría de cimentación / terreno renderizado':'Auditoría geométrica de la escena'};
  }

  function renderRadar(manifest){
    const custom=manifest?.results?.custom,grounding=manifest?.results?.grounding;
    const islands=custom?.islands||[];
    const allItems=(custom?.structures||[]).filter(item=>['structure','unidentified-structure'].includes(item.category)&&coordinate(item));
    const structures=allItems.filter(item=>item.category==='structure'),candidates=allItems.filter(item=>item.category==='unidentified-structure');
    radarData={islands,structures:allItems,confirmedStructures:structures,candidates,grounding};
    const radarMap=$('radarSvg')?.closest('.radar-map');if(radarMap)radarMap.classList.toggle('is-scanning',activeRun?.status==='in_progress');
    if(!islands.length){
      $('radarSvg').innerHTML='';$('radarSvg').removeAttribute('data-live');
      $('radarEmpty').hidden=false;
      $('radarEmpty').textContent=activeRun?.status==='in_progress'?'El inspector aún no ha llegado al inventario del mundo. Las 13 islas y sus estructuras aparecerán cuando termine esa fase. No tienes que tocar nada.':'Esta ejecución no publicó el inventario de islas. Revisa sus evidencias; no se dibujan posiciones estimadas.';
      $('radarDetail').innerHTML='<div class="empty-state"><div><strong>'+(activeRun?.status==='in_progress'?'Esperando el inventario':'Sin inventario geométrico')+'</strong>'+(activeRun?.status==='in_progress'?'La auditoría todavía está recopilando los datos de la escena.':'Esta ejecución no contiene coordenadas reales del motor Babylon.')+'</div></div>';
      $('radarStats').textContent='Pendiente de datos';
      return;
    }
    $('radarEmpty').hidden=true;
    const svg=$('radarSvg');svg.setAttribute('data-live',String(activeRun?.status==='in_progress'));
    const ns='http://www.w3.org/2000/svg';svg.innerHTML='';
    const minX=Math.min(...islands.map(i=>Number(i.x)||0)),maxX=Math.max(...islands.map(i=>Number(i.x)||0));
    const minZ=Math.min(...islands.map(i=>Number(i.z)||0)),maxZ=Math.max(...islands.map(i=>Number(i.z)||0));
    const pad=76,w=900,h=540,spanX=Math.max(1,maxX-minX),spanZ=Math.max(1,maxZ-minZ);
    const scale=Math.min((w-pad*2)/spanX,(h-pad*2)/spanZ);
    const mapX=x=>pad+(x-minX)*scale+(w-pad*2-spanX*scale)/2;
    const mapY=z=>h-pad-(z-minZ)*scale-(h-pad*2-spanZ*scale)/2;
    const make=(tag,attrs={})=>{const node=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>node.setAttribute(k,String(v)));return node;};
    const bg=make('rect',{x:0,y:0,width:w,height:h,fill:'transparent'});svg.appendChild(bg);
    const ring=make('circle',{cx:w/2,cy:h/2,r:205,fill:'none',stroke:'#4d7190','stroke-opacity':'.2','stroke-dasharray':'4 8'});svg.appendChild(ring);
    const sweep=make('circle',{cx:w/2,cy:h/2,r:Math.min(w,h)*.39,class:'radar-sweep-ring'});svg.appendChild(sweep);
    const labels=[];
    islands.forEach((island,index)=>{
      const islandRadius=Number(island.r??island.radiusMeters)||18,x=mapX(Number(island.x)||0),y=mapY(Number(island.z)||0),radius=Math.max(15,Math.min(43,islandRadius*scale*.36));
      const owned=structures.filter(s=>Number(s.islandIndex)===index||s.island===island.name);
      const states=owned.map(s=>measuredGrounding(s,grounding).state);
      const hasBad=states.includes('misaligned'),allMeasured=states.length>0&&states.every(s=>s!=='unknown'),state=hasBad?'misaligned':allMeasured?'grounded':'unknown';
      const g=make('g',{tabindex:'0',role:'button','aria-label':'Seleccionar '+(island.name||('Isla '+(index+1))),'data-island':index});
      const outline=make('ellipse',{cx:x,cy:y,rx:radius*1.2,ry:radius*.83,transform:'rotate('+(index*17-30)+' '+x+' '+y+')',class:'island-shape '+(index===selectedIsland?'selected':'')});
      const contourOne=make('ellipse',{cx:x,cy:y,rx:radius*.88,ry:radius*.61,transform:'rotate('+(index*17-30)+' '+x+' '+y+')',class:'island-contour'});
      const contourTwo=make('ellipse',{cx:x,cy:y,rx:radius*.58,ry:radius*.39,transform:'rotate('+(index*17-30)+' '+x+' '+y+')',class:'island-contour'});
      const node=make('circle',{cx:x,cy:y,r:6.5,class:'island-node'});
      const label=make('text',{x:x,y:y+radius+19,'text-anchor':'middle',class:'island-label'});label.textContent=(index+1)+'. '+(island.name||'Isla');
      g.append(outline,contourOne,contourTwo,node,label);g.addEventListener('click',()=>selectIsland(index));g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectIsland(index);}});svg.appendChild(g);
      const statusCircle=make('circle',{cx:x+radius*.9,cy:y-radius*.6,r:5.5,fill:state==='grounded'?'#52d5a0':state==='misaligned'?'#ff777f':'#91a5bd',stroke:'#091522','stroke-width':2,class:state==='misaligned'?'island-warning':''});svg.appendChild(statusCircle);
      owned.forEach((s,j)=>{
        const p=coordinate(s),m=measuredGrounding(s,grounding),angle=((j*137.508)+index*23)*Math.PI/180;
        const sx=mapX(p.x)+Math.cos(angle)*Math.min(15,(j%4)*3),sy=mapY(p.z)+Math.sin(angle)*Math.min(15,(j%4)*3);
        const circle=make('circle',{cx:sx,cy:sy,r:4.2,class:'structure-node '+m.state,tabindex:'0',role:'button','aria-label':(s.kind||s.name)+' · '+(m.state==='grounded'?'apoyo correcto':m.state==='misaligned'?'desnivel detectado':'sin medir')});
        circle.addEventListener('click',event=>{event.stopPropagation();selectStructure(s,index);});
        circle.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectStructure(s,index);}});
        svg.appendChild(circle);
      });
    });
    const grounded=structures.filter(s=>measuredGrounding(s,grounding).state==='grounded').length;
    const misaligned=structures.filter(s=>measuredGrounding(s,grounding).state==='misaligned').length;
    const unknown=structures.length-grounded-misaligned;
    $('radarStats').textContent=islands.length+' islas · '+structures.length+' edificios · '+candidates.length+' candidatos';
    animateCounter($('overviewIslands'),islands.length);animateCounter($('overviewStructures'),structures.length);
    $('overviewStructuresFoot').textContent=candidates.length+' objetos por clasificar';
    $('radarCounts').innerHTML='<div class="radar-count"><b>'+structures.length+'</b><span>Edificios confirmados</span></div><div class="radar-count"><b style="color:var(--green)">'+grounded+'</b><span>Apoyo correcto</span></div><div class="radar-count"><b style="color:var(--red)">'+misaligned+'</b><span>Con desnivel</span></div><div class="radar-count"><b>'+unknown+'</b><span>Sin medir</span></div><div class="radar-count"><b>'+candidates.length+'</b><span>Por clasificar</span></div>';
    if(selectedIsland==null||selectedIsland>=islands.length)selectedIsland=3<islands.length?3:0;
    selectIsland(selectedIsland);
  }
  function selectIsland(index){selectedIsland=index;selectedStructure=null;if(!radarData)return;document.querySelectorAll('[data-island]').forEach(node=>node.querySelector('.island-shape')?.classList.toggle('selected',Number(node.dataset.island)===index));renderRadarDetail();}
  function selectStructure(structure,index){selectedIsland=index;selectedStructure=structure;document.querySelectorAll('[data-island]').forEach(node=>node.querySelector('.island-shape')?.classList.toggle('selected',Number(node.dataset.island)===index));renderRadarDetail();}
  function renderRadarDetail(){
    const island=radarData?.islands?.[selectedIsland];if(!island)return;
    const rows=radarData.structures.filter(s=>Number(s.islandIndex)===selectedIsland||s.island===island.name).sort((a,b)=>String(a.name||a.kind).localeCompare(String(b.name||b.kind)));
    const chosen=selectedStructure||rows[0]||null,m=chosen?measuredGrounding(chosen,radarData.grounding):null;
    const selectedTitle=chosen?(chosen.kind||chosen.name||'Estructura'):'Sin estructuras candidatas en el inventario';
    const deltaText=m?.delta==null?'Apoyo pendiente de medición':Math.abs(m.delta*100).toFixed(1).replace('.',',')+' cm '+(m.delta<0?'por debajo': 'respecto al terreno');
    const detail='<div class="radar-selected"><span class="step-label">Isla seleccionada</span><h3>'+esc(island.name||('Isla '+(selectedIsland+1)))+'</h3><p>Centro X '+number(island.x,1)+' · Z '+number(island.z,1)+' · Radio '+number(island.r,1)+' m</p></div>'+
      '<div class="radar-counts"><div class="radar-count"><b>'+rows.length+'</b><span>Objetos</span></div><div class="radar-count"><b style="color:'+(m?.state==='grounded'?'var(--green)':m?.state==='misaligned'?'var(--red)':'var(--muted)')+'">'+(m?.state==='grounded'?'OK':m?.state==='misaligned'?'!':'—')+'</b><span>Seleccionado</span></div><div class="radar-count"><b>'+ (m?.delta==null?'—':number(m.delta*100,1))+'</b><span>Delta cm</span></div></div>'+
      (chosen?'<div class="phase-stat"><span>Estructura seleccionada</span><strong>'+esc(selectedTitle)+'</strong><div class="meta">'+esc(chosen.code||('ID '+(chosen.nativeId??chosen.uniqueId??'—')))+'</div><div class="meta">'+esc(deltaText)+'</div><div class="meta">'+esc(m.source)+'</div></div>':'')+
      '<div class="step-label" style="margin:14px 0 7px">Estructuras y objetos detectados</div><div class="structure-list">'+(rows.length?rows.map(row=>{const status=measuredGrounding(row,radarData.grounding);return '<button class="structure-row '+(row===chosen?'selected':'')+'" data-structure-code="'+esc(row.code||row.uniqueId||row.name)+'"><span class="status-dot '+status.state+'"></span><span class="structure-row-text"><strong>'+esc(row.kind||row.name||'Objeto sin nombre')+'</strong><small>'+esc(row.classificationConfidence||row.structuralRole||'Tipo pendiente')+'</small></span><span class="structure-delta '+status.state+'">'+(status.delta==null?'—':number(status.delta*100,1)+' cm')+'</span></button>';}).join(''):'<div class="empty-state">No hay nodos estructurales registrados para esta isla.</div>')+'</div>';
    $('radarDetail').innerHTML=detail;
    $('radarDetail').querySelectorAll('[data-structure-code]').forEach(button=>button.addEventListener('click',()=>{const code=button.dataset.structureCode;selectedStructure=rows.find(r=>String(r.code||r.uniqueId||r.name)===code)||null;renderRadarDetail();}));
  }


  const GUIDE_STEPS=[
    {target:'#workbench-home',title:'1. Elige qué quieres revisar',text:'Empieza por una de las cuatro áreas. Cada una agrupa las herramientas de esa tarea.'},
    {mode:'performance',subview:'diagnostico-en-vivo',target:'#diagnostico-en-vivo',title:'2. Comprueba la fluidez',text:'Abre el juego desde aquí y juega un rato. Verás si los FPS se mantienen y dónde aparecen los tirones.'},
    {mode:'world',subview:'mundo',target:'#mundo',title:'3. Revisa el mundo 3D',text:'Haz una captura de la escena después de recorrer la zona que quieras revisar. El mapa te ayuda a localizar cada isla y estructura.'},
    {mode:'world',subview:'comparativa',target:'#comparativa',title:'4. Compara el aspecto',text:'Elige amanecer, día, atardecer o noche y desliza para comparar las imágenes cuando existan capturas.'},
    {mode:'people',subview:'patrulla-exploradores',target:'#patrulla-exploradores',title:'5. Consulta a los especialistas',text:'Aquí aparecen los recorridos de las islas, los informes de NPC y lo que recuerdan de partidas anteriores.'},
    {mode:'tests',subview:'control',target:'#control',title:'6. Ejecuta una prueba cuando haga falta',text:'Elige rápida, completa o profunda. El Inspector reúne el estado, los pasos y las capturas en el mismo lugar.'}
  ];
  let guideIndex=0,guideActive=false,guideHighlighted=null;
  function clearGuideHighlight(){
    if(guideHighlighted)guideHighlighted.classList.remove('guide-focus');
    guideHighlighted=null;
  }
  function showGuideStep(index){
    guideIndex=Math.max(0,Math.min(GUIDE_STEPS.length-1,index));
    const step=GUIDE_STEPS[guideIndex];
    $('guideStepMeta').textContent='PASO '+(guideIndex+1)+' DE '+GUIDE_STEPS.length;
    $('guideStepTitle').textContent=step.title;
    $('guideStepText').textContent=step.text;
    $('guideProgress').style.width=((guideIndex+1)/GUIDE_STEPS.length*100)+'%';
    $('guidePrev').disabled=guideIndex===0;
    $('guideNext').textContent=guideIndex===GUIDE_STEPS.length-1?'Volver al principio ↺':'Siguiente →';
    clearGuideHighlight();
    if(step.mode && typeof window.__ELSN_INSPECTOR_NAV__==="function"){
      window.__ELSN_INSPECTOR_NAV__(step.mode,step.subview);
    }
    const target=document.querySelector(step.target);
    if(target){
      guideHighlighted=target;
      target.classList.add('guide-focus');
      if(step.target==='#tokenDetails'&&!currentToken)$('tokenDetails').open=true;
      const stickyHeader=document.querySelector('.topbar');
      const offset=(stickyHeader?.getBoundingClientRect().height||0)+18;
      const targetTop=target.getBoundingClientRect().top+window.scrollY-offset;
      window.scrollTo({top:Math.max(0,targetTop),behavior:'smooth'});
    }
  }
  function openGuide(){
    guideActive=true;
    $('guidePanel').hidden=false;
    $('guideFab').hidden=true;
    document.body.classList.add('guide-open');
    showGuideStep(0);
  }
  function closeGuide(){
    guideActive=false;
    clearGuideHighlight();
    $('guidePanel').hidden=true;
    $('guideFab').hidden=false;
    document.body.classList.remove('guide-open');
  }
  $('guideFab').addEventListener('click',openGuide);
  $('guideClose').addEventListener('click',closeGuide);
  $('guideFinish').addEventListener('click',closeGuide);
  $('guidePrev').addEventListener('click',()=>showGuideStep(guideIndex-1));
  $('guideNext').addEventListener('click',()=>guideIndex===GUIDE_STEPS.length-1?showGuideStep(0):showGuideStep(guideIndex+1));
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&guideActive)closeGuide();});

  function bindEvents(){
    $('refreshNow').addEventListener('click',()=>refreshDashboard(true));
    $('artifactsLink').addEventListener('click',()=>{if(activeRun?.html_url)window.open(activeRun.html_url+'#artifacts','_blank','noopener');});
    $('coastalDiagnosticOpenEvidence')?.addEventListener('click',()=>{
      $('captureTabEvidence')?.click();
      $('captureRecentEvidenceSlot')?.scrollIntoView({behavior:'smooth',block:'start'});
    });
  }
  const DASHBOARD_REFRESH_INTERVAL_MS=15000;
  loadSessionToken();setLevel('quick');bindEvents();refreshDashboard(true);restoreSavedComparison();
  refreshTimer=setInterval(()=>{if(document.visibilityState==='visible')refreshDashboard(false);},DASHBOARD_REFRESH_INTERVAL_MS);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshDashboard(true);});
  window.addEventListener('online',()=>refreshDashboard(true));
  window.addEventListener('pageshow',()=>{if(document.visibilityState==='visible')refreshDashboard(true);});
})();
