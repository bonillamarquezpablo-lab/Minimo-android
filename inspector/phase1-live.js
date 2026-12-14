import '../scripts/diagnostic-triage-core.js';
import {
  DIAGNOSTIC_SCHEMA_VERSION, DEFAULT_TARGET_FPS, analyzeFrameStability, normalizeGameTelemetry
} from '../scripts/phase1-diagnostics-core.mjs';
import { analyzeWorldInspectionSnapshot } from '../scripts/phase2-world-inspection-core.mjs';

(() => {
  const $ = id => document.getElementById(id);
  const frame = $('liveGameFrame');
  const history = [];
  const MAX_SAMPLES = 180;
  const SAMPLE_INTERVAL_MS = 1000;
  let sampleTimer = null;
  let waitTimer = null;
  let sessionStartedAt = null;
  let lastSnapshot = null;
  let lastWorldUpdateCount = null;
  let unchangedWorldPolls = 0;
  let lastReadError = null;
  let lastWorldInspection = null;
  let lastWorldInspectionAnalysis = null;
  const SCREENSHOT_DB = 'elsn-inspector-capture-vault';
  const SCREENSHOT_STORE = 'screenshots';
  const SCREENSHOT_LIMIT = 40;
  const INCIDENT_DB = 'elsn-inspector-incident-vault';
  const INCIDENT_STORE = 'incidents';
  const INCIDENT_LIMIT = 20;
  let screenshotUrls = [];
  let latestIncident = null;

  function openScreenshotDb() {
    return new Promise((resolve,reject) => {
      if (!window.indexedDB) return reject(new Error('Este navegador no permite guardar capturas localmente.'));
      const request = indexedDB.open(SCREENSHOT_DB,1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SCREENSHOT_STORE)) db.createObjectStore(SCREENSHOT_STORE,{keyPath:'id',autoIncrement:true});
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('No se pudo abrir la galería local.'));
    });
  }

  async function saveScreenshotBlob(blob,metadata) {
    const db = await openScreenshotDb();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(SCREENSHOT_STORE,'readwrite');
      const store = tx.objectStore(SCREENSHOT_STORE);
      const request = store.add({...metadata,blob});
      let savedId=null;
      request.onsuccess = () => { savedId=request.result; };
      request.onerror = () => { db.close(); reject(request.error || new Error('No se pudo guardar la imagen.')); };
      tx.oncomplete = () => { db.close(); resolve(savedId); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('Falló el guardado de la captura.')); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error('Se canceló el guardado de la captura.')); };
    });
  }

  async function listScreenshots() {
    const db = await openScreenshotDb();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(SCREENSHOT_STORE,'readonly');
      const request = tx.objectStore(SCREENSHOT_STORE).getAll();
      let items=[];
      request.onsuccess = () => { items=(request.result||[]).sort((a,b)=>b.id-a.id).slice(0,SCREENSHOT_LIMIT); };
      request.onerror = () => { db.close(); reject(request.error || new Error('No se pudo leer la galería.')); };
      tx.oncomplete = () => { db.close(); resolve(items); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('Falló la lectura de la galería.')); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error('Se canceló la lectura de la galería.')); };
    });
  }

  async function deleteScreenshot(id) {
    const db = await openScreenshotDb();
    return new Promise((resolve,reject) => {
      const tx = db.transaction(SCREENSHOT_STORE,'readwrite');
      tx.objectStore(SCREENSHOT_STORE).delete(Number(id));
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error('No se pudo borrar la captura.')); };
    });
  }

  async function renderScreenshotVault() {
    const host=$('captureVaultGrid');
    if(!host)return;
    screenshotUrls.forEach(url=>URL.revokeObjectURL(url));
    screenshotUrls=[];
    try {
      const items=await listScreenshots();
      if(!items.length){host.innerHTML='<div class="capture-vault-empty">Todavía no hay capturas guardadas. Abre el juego y pulsa «Guardar captura».</div>';return;}
      host.replaceChildren();
      for(const item of items){
        const url=URL.createObjectURL(item.blob);screenshotUrls.push(url);
        const card=document.createElement('article');card.className='capture-vault-card';
        const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener';link.title='Abrir captura en grande';
        const img=document.createElement('img');img.src=url;img.alt='Captura de partida '+new Date(item.capturedAt).toLocaleString('es-ES');img.loading='lazy';link.appendChild(img);
        const foot=document.createElement('div');foot.className='capture-vault-card-foot';
        const time=document.createElement('span');time.textContent=new Date(item.capturedAt).toLocaleString('es-ES',{dateStyle:'short',timeStyle:'short'});
        const remove=document.createElement('button');remove.type='button';remove.textContent='Borrar';remove.addEventListener('click',async()=>{await deleteScreenshot(item.id);await renderScreenshotVault();$('captureVaultStatus').textContent='Captura eliminada de este navegador.';});
        foot.append(time,remove);card.append(link,foot);host.appendChild(card);
      }
    } catch(error) {
      host.innerHTML='<div class="capture-vault-empty">No se pudo abrir la galería: '+String(error.message||error)+'</div>';
    }
  }

  async function captureGameScreenshot() {
    const button=$('captureGameScreenshot');
    button.disabled=true;
    $('captureVaultStatus').textContent='Capturando el fotograma actual…';
    try {
      const sample=readSnapshot();
      if(!sample||sample.game.gameStarted!==true)throw new Error('Primero abre la partida y espera a que el mundo esté listo.');
      lastSnapshot=sample;
      const win=frame?.contentWindow;
      const captureFrame=win&&win.__ELSN_INSPECTOR_CAPTURE_FRAME__;
      if(typeof captureFrame!=='function')throw new Error('El capturador seguro no está disponible en esta carga. Cierra y vuelve a abrir la partida desde el Inspector.');
      const captured=await captureFrame();
      const blob=captured&&captured.blob;
      const width=Number(captured&&captured.width)||0;
      const height=Number(captured&&captured.height)||0;
      if(!blob||typeof blob.size!=='number'||blob.size<2048)throw new Error('El motor no entregó una imagen válida. No se ha guardado nada.');
      if(width<1||height<1)throw new Error('La imagen no tiene dimensiones válidas. No se ha guardado nada.');
      const capturedAt=new Date().toISOString();
      await saveScreenshotBlob(blob,{capturedAt,width,height,build:captured.build||'EL SIN NOMBRE',source:'Inspector Center'});
      await renderScreenshotVault();
      $('captureVaultStatus').textContent='Captura guardada en este navegador · '+width+' × '+height+' · '+(blob.size/1024).toFixed(0)+' KB.';
      return true;
    } catch(error) {
      $('captureVaultStatus').textContent='No se ha guardado ninguna imagen: '+String(error.message||error);
      return false;
    } finally {button.disabled=!lastSnapshot||lastSnapshot.game?.gameStarted!==true;}
  }

  const fmt = (value, digits = 1, suffix = '') =>
    value === null || value === undefined || !Number.isFinite(Number(value))
      ? '—' : Number(value).toLocaleString('es-ES', { maximumFractionDigits: digits }) + suffix;

  function setStatus(message) {
    const target = $('liveDiagnosticStatus');
    if (target) target.textContent = message;
  }

  function setMetric(id, value) {
    const target = $(id);
    if (target) target.textContent = value;
  }

  function readSnapshot() {
    try {
      const win = frame?.contentWindow;
      if (!win || win.location.origin !== window.location.origin) {
        lastReadError = 'El juego todavía no está disponible o no comparte el origen del Inspector.';
        return null;
      }
      if (typeof win.getGameHealthDebug !== 'function') {
        lastReadError = 'El juego no ha publicado getGameHealthDebug().';
        return null;
      }
      const health = win.getGameHealthDebug();
      if (!health || typeof health !== 'object') {
        lastReadError = 'El motor ha devuelto una respuesta de diagnóstico vacía.';
        return null;
      }
      const memory = win.performance?.memory || null;
      const game = normalizeGameTelemetry(health, win.navigator || {}, {
        memory,
        physicalDeviceUserDeclared: $('livePhysicalDevice').checked,
        environment: 'browser'
      });
      const worldCount = game.worldUpdateCount;
      if (worldCount !== null && worldCount === lastWorldUpdateCount) unchangedWorldPolls++;
      else unchangedWorldPolls = 0;
      lastWorldUpdateCount = worldCount;
      const qualityWarnings = [...game.dataQuality.warnings];
      if (unchangedWorldPolls >= 3 && game.gameStarted === true && document.visibilityState === 'visible') {
        qualityWarnings.push('El contador de actualización del mundo no avanza en tres lecturas; puede existir una pausa o telemetría detenida.');
      }
      const longTasks = typeof win.performance?.getEntriesByType === 'function'
        ? win.performance.getEntriesByType('longtask') : null;
      const longTaskSummary = Array.isArray(longTasks)
        ? {
            supported: true,
            count: longTasks.length,
            totalDurationMs: Number(longTasks.reduce((sum, entry) => sum + (Number(entry.duration) || 0), 0).toFixed(2)),
            maximumDurationMs: longTasks.length ? Number(Math.max(...longTasks.map(entry => Number(entry.duration) || 0)).toFixed(2)) : 0
          }
        : { supported: false, count: null, totalDurationMs: null, maximumDurationMs: null };
      let waterDiagnostics = { available: false, timings: null, note: 'The game did not expose its water debug snapshot.' };
      if (typeof win.__elSinNombreWaterDebugSnapshot === 'function') {
        try {
          const waterSnapshot = win.__elSinNombreWaterDebugSnapshot();
          const waterTimings = waterSnapshot && typeof waterSnapshot === 'object' ? waterSnapshot.timings : null;
          waterDiagnostics = {
            available: !!waterSnapshot,
            timings: waterTimings && typeof waterTimings === 'object'
              ? JSON.parse(JSON.stringify(waterTimings)) : null,
            note: null
          };
        } catch (waterError) {
          waterDiagnostics = { available: false, timings: null, note: String(waterError?.message || waterError) };
        }
      }
      lastReadError = null;
      return {
        capturedAt: new Date().toISOString(),
        visible: document.visibilityState === 'visible',
        game,
        longTasks: longTaskSummary,
        waterDiagnostics,
        qualityWarnings,
        gameBuild: win.document.querySelector('meta[name="el-sin-nombre-build"]')?.content || null,
        gameUrl: win.location.href
      };
    } catch (error) {
      lastReadError = String(error?.message || error);
      return null;
    }
  }

  function renderWildlifeInspection(snapshot) {
    const host=$('wildlifeInspectionGrid'),summary=$('wildlifeInspectionSummary');
    if(!host||!summary)return;
    host.replaceChildren();
    const inventory=snapshot.actors?.wildlife,birdInventory=snapshot.actors?.ambientBirds;
    const landAnimals=Array.isArray(inventory?.returned)?inventory.returned:[];
    const birds=Array.isArray(birdInventory?.returned)?birdInventory.returned:[];
    const animals=[...landAnimals,...birds];
    const landCount=Number(inventory?.count)||0,birdCount=Number(birdInventory?.count)||0,count=landCount+birdCount;
    const truncated=(Number(inventory?.truncated)||0)+(Number(birdInventory?.truncated)||0);
    const names={deer:'Ciervo',stag:'Ciervo macho',wolf:'Lobo',gull:'Gaviota'};
    if(!count||!animals.length){
      summary.textContent='Fauna cargada: '+count+' · no hay fichas individuales disponibles.';
      const empty=document.createElement('div');empty.className='wildlife-inspection-empty';
      empty.textContent='No se han encontrado animales. Revisa la carga de fauna terrestre y el rig de vuelo de las gaviotas.';
      host.appendChild(empty);return;
    }
    const line=(parent,label,value)=>{
      const row=document.createElement('div');row.className='wildlife-inspection-line';
      const key=document.createElement('span');key.className='wildlife-inspection-key';key.textContent=label;
      const val=document.createElement('strong');
      val.textContent=value===null||value===undefined||value===''?'No disponible':String(value);
      row.append(key,val);parent.appendChild(row);
    };
    const flagged=[];
    for(const animal of animals){
      const isBird=animal.role==='ambient-bird'||animal.kind==='gull';
      const integrity=animal.visualIntegrity||{},textures=animal.textureReadiness||{};
      const groups=Array.isArray(animal.animationGroups)?animal.animationGroups:[];
      const faults=[];
      if(!integrity.hasMeshes)faults.push('Sin mallas');
      if(isBird){
        if(!integrity.hasFlightRig||!animal.flightRig?.complete)faults.push('Rig de vuelo incompleto');
        if(animal.flightRig?.complete&&!animal.flightRig.animationPlaying)faults.push('Animación de vuelo detenida');
      }else if(!integrity.hasSkinnedMesh||!integrity.hasSkeleton)faults.push('Rig óseo incompleto');
      if(!integrity.hasFinitePosition||!integrity.hasVisibleGeometry)faults.push('Geometría no visible o posición inválida');
      if(!integrity.hasFiniteBounds||!integrity.plausibleBounds)faults.push('Escala o límites sospechosos');
      if(!isBird&&animal.activeMode!=='distance-idle'&&animal.activeAnimation&&Number(animal.playingAnimationGroups)===0)faults.push('Animación activa sin reproducción');
      if(Number(textures.pending)>0)faults.push('Texturas pendientes: '+textures.pending);
      if(Number(textures.unknown)>0)faults.push('Disponibilidad de texturas desconocida');
      if(!groups.length)faults.push(isBird?'Sin animación de vuelo':'Sin clips de animación');
      if(faults.length)flagged.push(animal.name||animal.kind||'Animal');
      const card=document.createElement('article');card.className='wildlife-inspection-card'+(faults.length?' has-issues':'');
      const head=document.createElement('div');head.className='wildlife-inspection-card-head';
      const title=document.createElement('div'),species=document.createElement('strong'),actorName=document.createElement('small');
      species.textContent=names[animal.kind]||animal.kind||'Animal desconocido';
      actorName.textContent=animal.name||'Raíz sin nombre';title.append(species,actorName);
      const status=document.createElement('span');status.className='wildlife-inspection-status '+(faults.length?'is-warning':'is-ok');
      status.textContent=faults.length?'REVISAR':'SIN INCIDENCIAS OBSERVADAS';
      head.append(title,status);card.appendChild(head);
      const facts=document.createElement('div');facts.className='wildlife-inspection-facts';
      line(facts,'Posición XYZ',animal.position?[animal.position.x,animal.position.y,animal.position.z].map(value=>Number(value).toFixed(2)).join(' · '):null);
      line(facts,'Mallas',animal.meshCount+' · '+animal.visibleMeshCount+' visibles · '+animal.totalVertices+' vértices');
      line(facts,'Rig',isBird
        ? (animal.flightRig?.complete?'Vuelo completo · '+animal.flightRig.partCount+'/'+animal.flightRig.expectedPartCount+' pivotes':'Vuelo incompleto · '+(animal.flightRig?.partCount??0)+'/'+(animal.flightRig?.expectedPartCount??9)+' pivotes')
        : (animal.skeletons?.map(item=>item.name+' ('+item.boneCount+' huesos)').join(', ')||'Esqueleto no detectado'));
      line(facts,'Animación',isBird
        ? String(animal.flightRig?.animationGroupName||'sin grupo de vuelo')+' · '+(animal.flightRig?.animationPlaying?'reproduciéndose':'detenida')+' · '+(animal.flightRig?.targetedAnimations??0)+' pistas'
        : String(animal.activeMode||'sin modo')+' · '+String(animal.activeAnimation||'sin clip activo')+' · '+animal.playingAnimationGroups+'/'+groups.length+' reproduciéndose');
      line(facts,'Texturas',textures.count===null||textures.count===undefined?'Sin inventario':textures.ready+'/'+textures.count+' listas · '+textures.pending+' pendientes · '+textures.unknown+' desconocidas');
      line(facts,'Volumen XYZ',animal.bounds?.size?[animal.bounds.size.x,animal.bounds.size.y,animal.bounds.size.z].join(' × ')+' m':null);
      card.appendChild(facts);
      if(faults.length){
        const list=document.createElement('ul');list.className='wildlife-inspection-faults';
        for(const fault of faults){const item=document.createElement('li');item.textContent=fault;list.appendChild(item);}
        card.appendChild(list);
      }
      const details=document.createElement('details');details.className='wildlife-inspection-details';
      const detailSummary=document.createElement('summary');detailSummary.textContent='Ver inventario de mallas y animación';details.appendChild(detailSummary);
      const body=document.createElement('div');body.className='wildlife-inspection-detail-body';
      if(isBird&&animal.flightRig?.parts)for(const [name,present] of Object.entries(animal.flightRig.parts))line(body,'Pivote '+name,present?'encontrado':'AUSENTE');
      for(const group of groups)line(body,'Clip '+group.name,(group.playing?'REPRODUCIÉNDOSE':'detenido')+' · '+group.targetedAnimations+' pistas');
      for(const mesh of animal.meshes||[])line(body,'Malla '+mesh.name,(mesh.vertices??'—')+' vértices · '+(mesh.skeleton||'sin esqueleto')+' · '+(mesh.material||'sin material')+(mesh.bounds?.size?' · '+mesh.bounds.size.x+'×'+mesh.bounds.size.y+'×'+mesh.bounds.size.z+' m':''));
      for(const texture of textures.items||[])line(body,'Textura '+texture.name,(texture.ready===true?'lista':texture.ready===false?'pendiente':'estado desconocido')+(texture.size?' · '+texture.size.width+'×'+texture.size.height:''));
      details.appendChild(body);card.appendChild(details);host.appendChild(card);
    }
    summary.textContent='Fauna terrestre: '+landAnimals.length+'/'+landCount+' · gaviotas: '+birds.length+'/'+birdCount+' · '+(flagged.length?'requieren revisión: '+[...new Set(flagged)].join(', '):'sin anomalías observadas en esta captura')+(truncated?' · inventario incompleto':'');
  }

  function renderWorldInspection(snapshot) {
    const analysis = analyzeWorldInspectionSnapshot(snapshot);
    lastWorldInspection = snapshot;
    lastWorldInspectionAnalysis = analysis;
    renderWildlifeInspection(snapshot);
    const scene = snapshot.scene || {};
    const islands = snapshot.islands || {};
    const structureAudit = snapshot.structures?.audit;
    const actorCounts = snapshot.actors || {};
    const actorTotal = ['hostileVillageGuards','campGuards','companions','enemyShipCrew','wildlife','ambientPeople','ambientBirds']
      .reduce((sum, key) => sum + (Number(actorCounts[key]?.count) || 0), 0);
    setMetric('worldIslandsCount', String(islands.count ?? '—') + (islands.complete ? ' / 13' : ''));
    setMetric('worldMeshCount', fmt(scene.meshCount, 0));
    setMetric('worldTransformCount', fmt(scene.transformNodeCount, 0));
    setMetric('worldStructureCount', fmt(structureAudit?.total, 0));
    setMetric('worldUnsafeCount', fmt(structureAudit?.unsafeCount, 0));
    setMetric('worldVisibleUnsafeCount', fmt(structureAudit?.visibleInvalidAfterRepair, 0));
    setMetric('worldActorCount', fmt(actorTotal, 0));
    setMetric('worldShipCrewCount', fmt(actorCounts.enemyShipCrew?.count, 0));
    setMetric('worldPendingTextures', fmt(snapshot.textures?.pendingCount, 0));
    setMetric('worldAnimationGroups', fmt(snapshot.animations?.count, 0));
    setMetric('worldCollisionCount', fmt(scene.collisionEnabledMeshCount, 0));
    setMetric('worldInvalidTransformCount', fmt(snapshot.meshes?.invalidTransformCount, 0));
    setMetric('worldFps', fmt(snapshot.runtime?.fps, 0));
    setMetric('worldColliderCount', fmt(snapshot.collisions?.customColliderCount, 0));
    const terrainRange = snapshot.terrain?.overallHeightRange;
    setMetric('worldTerrainRange', terrainRange ? fmt(terrainRange.minimum, 2, ' m') + ' – ' + fmt(terrainRange.maximum, 2, ' m') : '—');
    const severityLabels = { high: 'Alta', medium: 'Media', info: 'Informativa', none: 'Sin incidencias observadas', unknown: 'No disponible' };
    setMetric('worldInspectionFindingStatus', analysis.status);
    setMetric('worldInspectionFindingSeverity', severityLabels[analysis.severity] || analysis.severity);
    $('worldInspectionFindingSummary').textContent =
      analysis.findings.length
        ? 'Hallazgos: ' + analysis.findings.length + ' · incidencias: ' + analysis.summary.issues + ' · avisos / evidencias incompletas: ' + analysis.summary.warnings
        : 'No se han observado anomalías en esta captura. Esto no demuestra que todo el mundo esté libre de errores.';
    const renderList = (id, values, fallback) => {
      const list = $(id);
      list.replaceChildren();
      const entries = values && values.length ? values : [fallback];
      for (const value of entries) {
        const item = document.createElement('li');
        item.textContent = value;
        list.appendChild(item);
      }
    };
    renderList('worldInspectionFindings', analysis.findings.map(item =>
      '[' + (severityLabels[item.severity] || item.severity) + '] ' + item.message +
      (item.evidence ? ' · ' + JSON.stringify(item.evidence) : '')
    ), 'No hay hallazgos en esta captura.');
    const quality = snapshot.dataQuality || {};
    renderList('worldInspectionQuality', [
      'Inventario de 13 islas: ' + (quality.islandRegistryComplete ? 'completo' : 'incompleto'),
      'Inventario de mallas: ' + (quality.fullMeshInventory ? 'completo' : 'parcial o limitado'),
      'Auditoría de estructuras: ' + (quality.structureAuditAvailable ? 'disponible' : 'todavía no disponible'),
      'Disponibilidad de texturas: ' + (quality.textureReadinessComplete ? 'consultada' : 'parcial'),
      'Muestras de altura: ' + (quality.terrainSamplesAvailable ? 'disponibles' : 'incompletas'),
      'Inventario de colisionadores: ' + (quality.colliderInventoryComplete ? 'completo' : 'limitado')
    ], 'Calidad de datos no disponible.');
    $('worldInspectionJson').textContent = JSON.stringify({ snapshot, analysis }, null, 2);
    $('worldInspectionDownload').disabled = false;
  }

  async function captureWorldInspection() {
    try {
      const win = frame?.contentWindow;
      if (!win || win.location.origin !== window.location.origin) {
        throw new Error('El juego todavía no está disponible en el mismo origen.');
      }
      if (typeof win.getGameWorldInspectionSnapshot !== 'function') {
        throw new Error('El juego aún no ha publicado la API de inspección. Espera a que termine el arranque y vuelve a capturar.');
      }
      $('worldInspectionCapture').disabled = true;
      $('worldInspectionStatus').textContent = 'Leyendo la escena Babylon.js…';
      const snapshot = win.getGameWorldInspectionSnapshot({ includeMeshes: true, maxMeshes: 6000, maxActors: 180 });
      renderWorldInspection(snapshot);
      const screenshotSaved = await captureGameScreenshot();
      $('worldInspectionStatus').textContent =
        'Captura puntual completada · ' + new Date(snapshot.capturedAt).toLocaleTimeString('es-ES') +
        ' · ' + snapshot.scene.meshCount + ' mallas inspeccionadas · ' +
        (screenshotSaved ? 'fotograma guardado en la galería local.' : 'fotograma no disponible; el informe JSON sí se ha generado.');
    } catch (error) {
      $('worldInspectionStatus').textContent = String(error?.message || error);
    } finally {
      $('worldInspectionCapture').disabled = false;
    }
  }

  function sessionAnalysis() {
    return analyzeFrameStability(history, DEFAULT_TARGET_FPS, 1);
  }

  function openIncidentDb() {
    return new Promise((resolve,reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB no está disponible para guardar incidencias.'));
      const request = indexedDB.open(INCIDENT_DB,1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(INCIDENT_STORE)) db.createObjectStore(INCIDENT_STORE,{keyPath:'id'});
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('No se pudo abrir el archivo de incidencias.'));
      request.onblocked = () => reject(new Error('El archivo de incidencias está ocupado por otra pestaña.'));
    });
  }

  async function persistIncident(incident) {
    const db = await openIncidentDb();
    try {
      await new Promise((resolve,reject) => {
        const tx = db.transaction(INCIDENT_STORE,'readwrite');
        const store = tx.objectStore(INCIDENT_STORE);
        store.put(incident);
        const request = store.getAll();
        request.onsuccess = () => {
          const stale = (request.result || []).sort((a,b)=>Date.parse(b.capturedAt||'')-Date.parse(a.capturedAt||'')).slice(INCIDENT_LIMIT);
          stale.forEach(item=>store.delete(item.id));
        };
        request.onerror = () => reject(request.error || new Error('No se pudo limitar el historial de incidencias.'));
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error('Falló el guardado del expediente.'));
        tx.onabort = () => reject(tx.error || new Error('Se canceló el guardado del expediente.'));
      });
    } finally { db.close(); }
  }

  function renderIncidentHistory(items) {
    const host=$('liveIncidentHistory');
    if(!host)return;
    host.replaceChildren();
    for(const incident of (Array.isArray(items)?items:[]).slice(0,5)){
      const row=document.createElement('div');row.className='live-incident-history-item';
      const label=document.createElement('span');
      const issue=incident.triage?.topIncidents?.[0];
      label.textContent=new Date(incident.capturedAt||'').toLocaleString('es-ES')+' · '+String(incident.gameBuild||'build desconocida')+
        (issue?' · '+issue.priority+' '+issue.title:' · sin incidencia cuantificada');
      const button=document.createElement('button');button.type='button';button.className='small-button';button.textContent='Descargar';
      button.addEventListener('click',()=>downloadIncident(incident));
      row.append(label,button);host.appendChild(row);
    }
    if(!items || !items.length){
      const empty=document.createElement('p');empty.className='live-diagnostic-note';empty.textContent='Aún no hay expedientes anteriores en este navegador.';
      host.appendChild(empty);
    }
  }

  async function loadLatestIncident() {
    const host=$('liveIncidentSummary');
    if(!host || !window.indexedDB)return;
    try{
      const db=await openIncidentDb();
      let items=[];
      try{
        items=await new Promise((resolve,reject)=>{
          const tx=db.transaction(INCIDENT_STORE,'readonly'),request=tx.objectStore(INCIDENT_STORE).getAll();
          request.onsuccess=()=>resolve(request.result||[]);
          request.onerror=()=>reject(request.error||new Error('No se pudo leer el historial de incidencias.'));
        });
      }finally{db.close();}
      items.sort((a,b)=>Date.parse(b.capturedAt||'')-Date.parse(a.capturedAt||''));
      renderIncidentHistory(items);
      if(items.length){
        latestIncident=items[0];
        renderIncidentSummary(latestIncident);
        $('liveIncidentStatus').textContent='Último expediente recuperado de este navegador · '+new Date(latestIncident.capturedAt).toLocaleString('es-ES')+' · '+items.length+' incidencias archivadas.';
        $('liveIncidentDownload').disabled=false;
      }
    }catch(error){
      $('liveIncidentStatus').textContent='No se pudo leer el archivo de incidencias: '+String(error?.message||error);
    }
  }

  function renderIncidentSummary(incident) {
    const host=$('liveIncidentSummary');
    if(!host)return;
    host.replaceChildren();
    const triage=incident && incident.triage || {};
    const summary=triage.summary || {};
    const counts=document.createElement('p');
    counts.className='live-diagnostic-note';
    counts.textContent=(summary.incidentCount??0)+' incidencias · '+(summary.evidenceGaps??0)+' faltas de evidencia · '+(summary.proposedTasks??0)+' tareas propuestas · build '+String(incident.gameBuild||'desconocido');
    host.appendChild(counts);
    const rows=Array.isArray(triage.topIncidents)?triage.topIncidents:[];
    if(!rows.length){
      const empty=document.createElement('p');
      empty.textContent='No se ha confirmado una incidencia con estas muestras. Revisa las faltas de evidencia antes de concluir que el juego está bien.';
      host.appendChild(empty);
    }
    for(const item of rows.slice(0,3)){
      const card=document.createElement('article');
      card.className='live-incident-item';
      const title=document.createElement('strong');
      title.textContent=item.priority+' · '+item.title+' · '+item.owner;
      const body=document.createElement('p');
      body.textContent=item.summary;
      const proof=document.createElement('small');
      proof.textContent='Confianza orientativa '+Math.round((Number(item.confidence)||0)*100)+'% · '+(item.observations?.length||0)+' lecturas con evidencia';
      card.append(title,body,proof);
      host.appendChild(card);
    }
    const gaps=Array.isArray(triage.evidenceGaps)?triage.evidenceGaps:[];
    if(gaps.length){
      const gapTitle=document.createElement('strong');gapTitle.textContent='Qué falta para diagnosticar';
      const list=document.createElement('ul');
      for(const gap of gaps.slice(0,3)){const li=document.createElement('li');li.textContent=gap.owner+': '+gap.message;list.appendChild(li);}
      host.append(gapTitle,list);
    }
  }

  async function captureIncident() {
    const button=$('liveCaptureIncident');
    if(!button || button.disabled)return;
    button.disabled=true;
    $('liveIncidentStatus').textContent='Capturando el estado y las lecturas recientes…';
    try{
      const snapshot=readSnapshot();
      if(!snapshot)throw new Error(lastReadError||'No se ha podido leer el estado del juego.');
      if(snapshot.game.gameStarted!==true)throw new Error('Inicia una partida antes de guardar una incidencia.');
      lastSnapshot=snapshot;
      if(snapshot.game.dataQuality.validFrameWindow){
        history.push(snapshot);
        if(history.length>MAX_SAMPLES)history.shift();
      }
      render(snapshot);
      const capturedAt=new Date().toISOString();
      const sessionId='incident-'+capturedAt.replace(/[^0-9]/g,'').slice(0,17)+'-'+Math.random().toString(36).slice(2,7);
      const report={
        sessionId,
        gameBuild:snapshot.gameBuild||null,
        renderer:snapshot.game.device?.gpuRenderer||null,
        device:snapshot.game.device||{},
        samples:(()=>{const context=history.slice(-14);if(!context.length||context[context.length-1].capturedAt!==snapshot.capturedAt)context.push(snapshot);return context.slice(-15);})(),
        finalWorldInspection:lastWorldInspection,
        longTasks:[],
        captureSource:'inspector-live-incident',
        capturedAt
      };
      const triageCore=window.ELSN_DIAGNOSTIC_TRIAGE;
      if(!triageCore||typeof triageCore.analyzeReport!=='function')throw new Error('El motor de clasificación de incidencias no está cargado.');
      const triage=triageCore.analyzeReport(report,[]);
      latestIncident={
        schemaVersion:1,
        id:sessionId,
        capturedAt,
        trigger:'manual-live-capture',
        project:'EL SIN NOMBRE',
        gameBuild:report.gameBuild,
        device:report.device,
        latest:snapshot,
        recentSamples:report.samples,
        worldInspection:lastWorldInspection,
        triage
      };
      await persistIncident(latestIncident);
      await loadLatestIncident();
      renderIncidentSummary(latestIncident);
      $('liveIncidentDownload').disabled=false;
      $('liveIncidentStatus').textContent='Expediente guardado y recuperable · '+report.samples.length+' lecturas de contexto · '+triage.summary.incidentCount+' incidencias · '+triage.summary.evidenceGaps+' faltas de evidencia.';
    }catch(error){
      $('liveIncidentStatus').textContent='No se ha guardado el expediente: '+String(error?.message||error);
    }finally{button.disabled=false;}
  }

  function downloadIncident(incident) {
    if(!incident)return;
    const blob=new Blob([JSON.stringify(incident,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='elsn-incidencia-'+String(incident.id||'captura').replace(/[^a-z0-9_-]/gi,'-')+'.json';
    document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function downloadLatestIncident() { downloadIncident(latestIncident); }


  function buildReport(latest = lastSnapshot) {
    return {
      schemaVersion: DIAGNOSTIC_SCHEMA_VERSION,
      project: 'EL SIN NOMBRE',
      sessionStartedAt,
      generatedAt: new Date().toISOString(),
      sampleIntervalMs: SAMPLE_INTERVAL_MS,
      sampleCount: history.length,
      objective: { fps: DEFAULT_TARGET_FPS, frameBudgetMs: Number((1000 / DEFAULT_TARGET_FPS).toFixed(3)) },
      sessionFinding: sessionAnalysis(),
      latest,
      worldInspection: lastWorldInspection,
      worldInspectionAnalysis: lastWorldInspectionAnalysis,
      recentSamples: history.slice(-60),
      measurementContract: {
        fpsAndFrameTiming: 'Game runtime. Real device measurements only when the game itself is running on that device.',
        cpuTimings: 'JavaScript/Babylon wall-clock stage durations, not operating-system CPU utilization.',
        gpuTiming: 'Optional Babylon EngineInstrumentation timer. Null means not measured; it is never treated as 0 ms.',
        memory: 'Only JavaScript heap exposed by Chromium, not Android system RAM or GPU VRAM.',
        deviceIdentity: 'The device checkbox is a user declaration, not hardware attestation.',
        temperature: 'Android SoC/GPU temperature is not exposed by this web page.'
      },
      limitations: [
        'Chromium CI / SwiftShader results are emulation and cannot be presented as Galaxy S26 Ultra GPU performance.',
        'Browser APIs do not expose total CPU utilization, Android system RAM usage, VRAM usage or SoC/GPU temperature.',
        'A GPU timer value is shown only when the optional profiler is enabled and Babylon publishes a valid counter.',
        'A single session can produce a probable finding; confirmation requires at least two independent sessions.',
        'Visual quality requires synchronized captures and inspection; FPS alone cannot prove a visual defect.'
      ]
    };
  }

  function render(sample) {
    const game = sample.game;
    const values = game.measurements;
    const timing = game.frameTiming;
    setMetric('liveFps', fmt(values.fps, 0));
    setMetric('liveP50', fmt(timing.p50Ms, 2, ' ms'));
    setMetric('liveP95', fmt(timing.p95Ms, 2, ' ms'));
    setMetric('liveP99', fmt(timing.p99Ms, 2, ' ms'));
    setMetric('liveWorldCpu', fmt(values.worldUpdateMs, 2, ' ms'));
    setMetric('liveRenderCpu', fmt(values.renderCpuMs, 2, ' ms'));
    setMetric('liveGpu', fmt(values.gpuFrameMs, 2, ' ms'));
    setMetric('liveSceneRender', fmt(values.sceneRenderMs, 2, ' ms'));
    setMetric('liveDrawCalls', fmt(values.drawCalls, 0));
    setMetric('liveActiveMeshes', fmt(values.activeMeshes, 0));
    setMetric('liveRenderSize', values.renderWidth !== null && values.renderHeight !== null
      ? fmt(values.renderWidth, 0) + ' × ' + fmt(values.renderHeight, 0) : '—');
    setMetric('liveHeap', fmt(values.jsHeapUsedMB, 1, ' MB'));
    const analysis = sessionAnalysis();
    const statusLabels = {
      'confirmado': 'Confirmado en varias sesiones',
      'probable': 'Incidencia probable',
      'sin-datos-suficientes': 'Faltan evidencias',
      'sin-incidencia-observada': 'Sin incidencia observada'
    };
    const severityLabels = {
      critica: 'Crítica', alta: 'Alta', media: 'Media', baja: 'Baja',
      'sin-determinar': 'Sin determinar', 'sin-incidencia-observada': 'Sin incidencia observada'
    };
    setMetric('liveFindingStatus', statusLabels[analysis.status] || analysis.status);
    setMetric('liveFindingSeverity', severityLabels[analysis.severity] || analysis.severity);
    setMetric('liveFindingPriority', analysis.priority || 'Sin asignar');
    $('liveFindingInterpretation').textContent = analysis.interpretation;
    const renderList = (id, items, fallback) => {
      const list = $(id);
      list.replaceChildren();
      const values = items && items.length ? items : [fallback];
      for (const value of values) {
        const item = document.createElement('li');
        item.textContent = value;
        list.appendChild(item);
      }
    };
    renderList('liveFindingCauses', analysis.possibleCauses,
      analysis.status === 'sin-incidencia-observada'
        ? 'No se ha observado un problema de frame time en los intervalos recogidos.'
        : 'No es posible atribuir una causa todavía; faltan datos o repetición.');
    renderList('liveFindingNextSteps', analysis.recommendedChecks, 'Recoger más muestras comparables.');
    $('liveDiagnosticJson').textContent = JSON.stringify(buildReport(sample), null, 2);
    $('liveDiagnosticSource').textContent =
      'Origen: juego en navegador · Perfil: ' + (game.graphicsProfile || 'no informado') +
      ' · Diagnóstico GPU: ' + (game.profileDiagnosticsEnabled ? 'instrumentación solicitada' : 'no activada') +
      ' · Dispositivo: ' + (game.device.physicalDeviceUserDeclared ? 'declarado por el usuario, no verificado' : 'no declarado') +
      ' · Estabilidad: ' + analysis.status + '. Temperatura y memoria total del sistema: no disponibles desde esta página.';
  }

  function takeSample() {
    if (document.visibilityState !== 'visible') {
      setStatus('Medición pausada: la pestaña está en segundo plano y sus tiempos no serían representativos.');
      return;
    }
    const sample = readSnapshot();
    if (!sample) {
      setStatus(lastReadError || 'Esperando a que el juego publique sus datos.');
      return;
    }
    lastSnapshot = sample;
    if (sample.game.gameStarted === true && sample.game.dataQuality.validFrameWindow) {
      history.push(sample);
      if (history.length > MAX_SAMPLES) history.shift();
    }
    render(sample);
    setStatus(sample.game.gameStarted === true
      ? 'Midiendo · ' + history.length + ' intervalos válidos · lectura ' + new Date(sample.capturedAt).toLocaleTimeString('es-ES')
      : 'Juego cargado, pero todavía no hay una partida activa. Inicia la partida para medir.');
  }

  function startSampling() {
    if (sampleTimer) return;
    sessionStartedAt = new Date().toISOString();
    history.length = 0;
    lastWorldUpdateCount = null;
    unchangedWorldPolls = 0;
    $('liveGameSample').disabled = false;
    $('liveGameStop').disabled = false;
    takeSample();
    sampleTimer = window.setInterval(takeSample, SAMPLE_INTERVAL_MS);
  }

  function stopSampling() {
    if (sampleTimer) window.clearInterval(sampleTimer);
    if (waitTimer) window.clearInterval(waitTimer);
    sampleTimer = null;
    waitTimer = null;
    $('liveGameStop').disabled = true;
    $('liveGameSample').disabled = !lastSnapshot;
    $('captureGameScreenshot').disabled = !lastSnapshot||lastSnapshot.game?.gameStarted!==true;
    $('worldInspectionCapture').disabled = !lastSnapshot||lastSnapshot.game?.gameStarted!==true;
    setStatus('Medición detenida · ' + history.length + ' intervalos válidos conservados en esta sesión.');
  }

  function beginGameLoad() {
    stopSampling();
    history.length = 0;
    sessionStartedAt = null;
    lastSnapshot = null;
    lastReadError = null;
    lastWorldInspection = null;
    lastWorldInspectionAnalysis = null;
    $('worldInspectionCapture').disabled = true;
    $('worldInspectionDownload').disabled = true;
    $('worldInspectionJson').textContent = 'Sin captura todavía.';
    $('worldInspectionStatus').textContent = 'Cargando el juego…';
    $('liveDiagnosticJson').textContent = 'Esperando a que el juego publique los datos.';
    $('liveGameFrameWrap').hidden = false;
    $('liveGameStart').disabled = true;
    $('liveGameSample').disabled = true;
    $('liveCaptureIncident').disabled = true;
    $('liveIncidentDownload').disabled = !latestIncident;
    $('liveGameStop').disabled = true;
    lastWorldUpdateCount = null;
    unchangedWorldPolls = 0;
    $('captureGameScreenshot').disabled = true;
    $('captureVaultStatus').textContent='Abre la partida; la captura se habilitará cuando el mundo esté listo.';
    const profiler = $('liveEnableGpuProfiler').checked;
    const query = profiler ? '?phase1-diagnostics=1&profile=1&inspector-capture=2' : '?phase1-diagnostics=1&inspector-capture=2';
    frame.src = '../guest/' + query;
    setStatus(profiler
      ? 'Cargando el juego con instrumentación GPU opcional. Puede añadir algo de carga al diagnóstico.'
      : 'Cargando el juego en modo normal. Se medirá el rendimiento sin activar el perfilador detallado.');
  }

  function beginWaitingForGame() {
    if (waitTimer) window.clearInterval(waitTimer);
    let elapsed = 0;
    waitTimer = window.setInterval(() => {
      elapsed += SAMPLE_INTERVAL_MS;
      const sample = readSnapshot();
      if (sample && sample.game.gameStarted === true) {
        window.clearInterval(waitTimer);
        waitTimer = null;
        $('liveGameSample').disabled = false;
        $('liveCaptureIncident').disabled = false;
        $('worldInspectionCapture').disabled = false;
        $('captureGameScreenshot').disabled = false;
        $('captureVaultStatus').textContent='Partida lista. Ya puedes guardar capturas de la escena.';
        startSampling();
      } else if (elapsed >= 180000) {
        window.clearInterval(waitTimer);
        waitTimer = null;
        $('captureVaultStatus').textContent='Todavía no hay una partida activa. Inicia la partida y vuelve a intentarlo.';
        $('captureGameScreenshot').disabled=true;
        setStatus(lastReadError || 'No se ha detectado una partida activa en tres minutos. No se han inventado métricas.');
      }
    }, SAMPLE_INTERVAL_MS);
  }

  $('captureGameScreenshot').addEventListener('click',captureGameScreenshot);
  $('liveCaptureIncident').addEventListener('click',captureIncident);
  $('liveIncidentDownload').addEventListener('click',downloadLatestIncident);
  renderScreenshotVault();
  loadLatestIncident();
  $('liveGameStart').addEventListener('click', beginGameLoad);
  $('worldInspectionCapture').addEventListener('click', captureWorldInspection);
  $('worldInspectionDownload').addEventListener('click', () => {
    if (!lastWorldInspection) return;
    const blob = new Blob([JSON.stringify({snapshot:lastWorldInspection,analysis:lastWorldInspectionAnalysis}, null, 2)], {type:'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'el-sin-nombre-mundo-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('liveGameSample').addEventListener('click', takeSample);
  $('liveGameStop').addEventListener('click', stopSampling);
  frame.addEventListener('load', () => {
    if ($('liveGameFrameWrap').hidden) return;
    $('liveGameStart').disabled = false;
    $('liveGameSample').disabled = true;
    $('liveCaptureIncident').disabled = true;
    $('worldInspectionCapture').disabled = true;
    $('captureGameScreenshot').disabled = true;
    $('captureVaultStatus').textContent='Juego abierto. Esperando a que el motor confirme que la partida está lista…';
    $('worldInspectionStatus').textContent = 'Juego cargado. La captura del mundo se habilitará cuando el motor termine de arrancar.';
    setStatus('Juego cargado. Esperando a que el mundo esté listo para medir y capturar.');
    beginWaitingForGame();
  });
  frame.addEventListener('error', () => {
    $('worldInspectionCapture').disabled = true;
    $('captureGameScreenshot').disabled = true;
    $('liveCaptureIncident').disabled = true;
    $('liveGameStart').disabled = false;
    setStatus('No se pudo cargar el juego en el Inspector. Puedes volver a intentarlo.');
  });
  $('liveDownloadReport').addEventListener('click', () => {
    const report = buildReport();
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'el-sin-nombre-diagnostico-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') setStatus('Medición pausada en segundo plano para evitar datos sesgados.');
    else if (sampleTimer) takeSample();
  });
  window.addEventListener('beforeunload', stopSampling);
})();
