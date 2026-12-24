import '../scripts/diagnostic-triage-core.js';
import {
  DIAGNOSTIC_SCHEMA_VERSION, DEFAULT_TARGET_FPS, analyzeFrameStability, normalizeGameTelemetry
} from '../scripts/phase1-diagnostics-core.mjs';
import { analyzeWorldInspectionSnapshot } from '../scripts/phase2-world-inspection-core.mjs';

(() => {
  const $ = id => document.getElementById(id);
  const frame = $('liveGameFrame');
  const history = [];
  const MAX_SAMPLES = 900; // 15 minutes at one sample per second, with a hard memory bound.
  const SAMPLE_INTERVAL_MS = 1000;
  let sampleTimer = null;
  let waitTimer = null;
  let sessionStartedAt = null;
  let sessionActive = false;
  let samplingPausedAt = null;
  let pausedDurationMs = 0;
  let backgroundPauseCount = 0;
  let totalCapturedSamples = 0;
  let totalValidSamples = 0;
  let invalidEvidenceSamples = 0;
  let droppedSamples = 0;
  let lastRenderedAnalysis = null;
  let lastAnalysisSampleCount = -1;
  let sessionId = null;
  let lastSnapshot = null;
  let lastWorldUpdateCount = null;
  let unchangedWorldPolls = 0;
  let lastReadError = null;
  let operationTraceSessionId = null;
  let operationTraceCursor = 0;
  const operationTraceAnomalyHistory = [];
  let lastWorldInspection = null;
  let lastWorldInspectionAnalysis = null;
  const INCIDENT_DB = 'elsn-inspector-incident-vault';
  const INCIDENT_STORE = 'incidents';
  const INCIDENT_LIMIT = 20;
  let latestIncident = null;
  let incidentCaptureInProgress = false;

  const fmt = (value, digits = 1, suffix = '') =>
    value === null || value === undefined || !Number.isFinite(Number(value))
      ? '—' : Number(value).toLocaleString('es-ES', { maximumFractionDigits: digits }) + suffix;

  function setStatus(message) {
    const target = $('liveDiagnosticStatus');
    if (!target) return;
    const full = String(message || '');
    let visible = full;
    let match;
    if ((match = full.match(/^Informe generado · (\d+) lecturas guardadas · (\d+) con ventana/))) {
      visible = 'Informe listo · ' + match[1] + ' muestras · ' + match[2] + ' completas';
    } else if ((match = full.match(/^Muestra guardada · (\d+) lecturas conservadas/))) {
      visible = 'Muestra guardada · ' + match[1] + ' lecturas';
    } else if (full.startsWith('Cargando el juego')) {
      visible = 'Cargando partida…';
    } else if (full.startsWith('Juego cargado. Esperando')) {
      visible = 'Esperando a que entres en partida…';
    } else if (full.startsWith('Juego cargado, pero')) {
      visible = 'Entra en una partida para empezar a medir.';
    } else if (full.startsWith('Medición detenida')) {
      visible = 'Medición detenida · ' + history.length + ' lecturas';
    } else if (full.startsWith('Medición reanudada')) {
      visible = 'Medición reanudada · segundo plano excluido';
    } else if (full.startsWith('Medición pausada:')) {
      visible = 'Medición pausada · vuelve al juego';
    } else if (full.startsWith('No se ha detectado una partida activa')) {
      visible = 'No se detectó partida · pulsa Reintentar';
    } else if (full.startsWith('No se pudo cargar el juego')) {
      visible = 'No se pudo cargar · pulsa Reintentar';
    }
    if (visible.length > 112) visible = visible.slice(0,109).trimEnd() + '…';
    target.textContent = visible;
    target.title = full;
    target.setAttribute('aria-label', full);
  }

  function setLiveControls(state) {
    const start = $('liveGameStart');
    const sample = $('liveGameSample');
    const incident = $('liveCaptureIncident');
    const stop = $('liveGameStop');
    if (!start || !sample || !incident || !stop) return;
    const states = {
      idle: ['Abrir partida real', false, true, true, true],
      loading: ['Cargando partida…', true, true, true, true],
      waiting: ['Esperando partida…', true, true, true, true],
      running: ['Partida abierta', true, false, incidentCaptureInProgress, false],
      finished: ['Abrir otra partida', false, true, true, true],
      error: ['Reintentar partida', false, true, true, true]
    };
    const config = states[state] || states.idle;
    start.textContent = config[0];
    start.disabled = config[1];
    sample.disabled = config[2];
    incident.disabled = config[3];
    stop.disabled = config[4];
  }

  function setMetric(id, value) {
    const target = $(id);
    if (target) target.textContent = value;
  }

  let longTaskObserver = null;
  let longTaskObservedWindow = null;
  let longTaskTotals = { supported:false, count:null, totalDurationMs:null, maximumDurationMs:null };

  function stopLongTaskObserver(reset = false) {
    if (longTaskObserver) {
      try { longTaskObserver.disconnect(); } catch (_) {}
    }
    longTaskObserver = null;
    if (reset) {
      longTaskObservedWindow = null;
      longTaskTotals = { supported:false, count:null, totalDurationMs:null, maximumDurationMs:null };
    }
  }

  function observeLongTasks(win, reset = false) {
    if (reset || longTaskObservedWindow !== win) {
      stopLongTaskObserver(true);
      longTaskObservedWindow = win;
      longTaskTotals = { supported:false, count:null, totalDurationMs:null, maximumDurationMs:null };
    }
    if (longTaskObserver || !win || typeof win.PerformanceObserver !== 'function') return;
    const totals = { supported:true, count:0, totalDurationMs:0, maximumDurationMs:0 };
    try {
      const observer = new win.PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          const duration = Number(entry.duration);
          if (!Number.isFinite(duration) || duration < 0) continue;
          totals.count++;
          totals.totalDurationMs += duration;
          totals.maximumDurationMs = Math.max(totals.maximumDurationMs, duration);
        }
      });
      observer.observe({ entryTypes:['longtask'] });
      longTaskTotals = totals;
      longTaskObserver = observer;
    } catch (_) {
      longTaskTotals = { supported:false, count:null, totalDurationMs:null, maximumDurationMs:null };
    }
  }

  function currentLongTaskSummary(win) {
    if (longTaskObservedWindow !== win) observeLongTasks(win,true);
    else if (!longTaskObserver && document.visibilityState === 'visible') observeLongTasks(win,false);
    return {
      supported:longTaskTotals.supported,
      count:longTaskTotals.count,
      totalDurationMs:Number.isFinite(longTaskTotals.totalDurationMs)
        ? Number(longTaskTotals.totalDurationMs.toFixed(2)) : null,
      maximumDurationMs:Number.isFinite(longTaskTotals.maximumDurationMs)
        ? Number(longTaskTotals.maximumDurationMs.toFixed(2)) : null
    };
  }

  function recordHistorySample(sample) {
    history.push(sample);
    totalCapturedSamples++;
    if (sample?.game?.dataQuality?.validFrameWindow === true) totalValidSamples++;
    else invalidEvidenceSamples++;
    if (history.length > MAX_SAMPLES) {
      history.shift();
      droppedSamples++;
    }
  }

  function resetSessionMeasurements() {
    history.length = 0;
    operationTraceSessionId = null;
    operationTraceCursor = 0;
    operationTraceAnomalyHistory.length = 0;
    totalCapturedSamples = 0;
    totalValidSamples = 0;
    invalidEvidenceSamples = 0;
    droppedSamples = 0;
    pausedDurationMs = 0;
    backgroundPauseCount = 0;
    samplingPausedAt = null;
    lastRenderedAnalysis = null;
    lastAnalysisSampleCount = -1;
  }

  function liveSnapshotDiagnostic(sample, analysis) {
    const game = sample.game || {};
    const metrics = game.measurements || {};
    const timing = game.frameTiming || {};
    const trace = sample.operationTrace || {};
    const traceAnomalies = operationTraceAnomalyHistory;
    const traceActive = Array.isArray(trace.active) ? trace.active : [];
    const traceSummary = {
      available: trace.available === true,
      sessionId: trace.sessionId || null,
      cursor: trace.cursor ?? null,
      droppedSinceCursor: Number(trace.droppedSinceCursor) || 0,
      counters: trace.counters || null,
      observers: trace.observers || null,
      active: traceActive.slice(0, 20).map(item => ({
        id: item.id, operation: item.operation, key: item.key,
        elapsedMs: item.elapsedMs, resourceKey: item.details?.resourceKey || null,
        assetFormat: item.details?.assetFormat || null, loaderMethod: item.details?.loaderMethod || null
      })),
      latestAnomalies: traceAnomalies.slice(-12).map(item => ({
        at: item.at, code: item.code, severity: item.severity,
        operation: item.operation, key: item.key, intervalMs: item.intervalMs,
        durationMs: item.durationMs, resourceKey: item.resourceKey || null,
        assetFormat: item.assetFormat || null, loaderMethod: item.loaderMethod || null,
        origin: item.origin || null, message: item.message || null
      }))
    };
    return {
      type: 'live-snapshot',
      capturedAt: sample.capturedAt,
      gameBuild: sample.gameBuild || null,
      gameStarted: game.gameStarted === true,
      session: {
        capturedSamples: totalCapturedSamples,
        validSamples: totalValidSamples,
        incompleteEvidenceSamples: invalidEvidenceSamples,
        retainedSamples: history.length,
        droppedSamples,
        retentionLimit: MAX_SAMPLES,
        intervalMs: SAMPLE_INTERVAL_MS
      },
      current: {
        fps: metrics.fps ?? null,
        frameTiming: {
          p50Ms: timing.p50Ms ?? null,
          p95Ms: timing.p95Ms ?? null,
          p99Ms: timing.p99Ms ?? null,
          maxMs: timing.maxMs ?? null
        },
        worldUpdateMs: metrics.worldUpdateMs ?? null,
        renderCpuMs: metrics.renderCpuMs ?? null,
        gpuFrameMs: metrics.gpuFrameMs ?? null,
        drawCalls: metrics.drawCalls ?? null,
        activeMeshes: metrics.activeMeshes ?? null,
        jsHeapUsedMB: metrics.jsHeapUsedMB ?? null
      },
      analysis: analysis ? {
        status: analysis.status,
        severity: analysis.severity,
        priority: analysis.priority,
        interpretation: analysis.interpretation
      } : null,
      operationTrace: traceSummary,
      note: 'La telemetría de operaciones muestra duplicaciones, errores y fases de carga/importación/montaje. El informe completo se calcula una sola vez al terminar la sesión.'
    };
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
        physicalDeviceUserDeclared: $('livePhysicalDevice')?.checked === true,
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
      const longTaskSummary = currentLongTaskSummary(win);
      let operationTrace = { available: false, note: 'El runtime no expone el rastreador de operaciones.' };
      try {
        const traceApi = win.ELSN_OPERATION_TRACE;
        if (typeof traceApi?.snapshot === 'function') {
          const traceSessionId = traceApi.sessionId || null;
          if (traceSessionId !== operationTraceSessionId) {
            operationTraceSessionId = traceSessionId;
            operationTraceCursor = 0;
            operationTraceAnomalyHistory.length = 0;
          }
          const nextTrace = traceApi.snapshot({ since: operationTraceCursor });
          if (nextTrace && typeof nextTrace === 'object') {
            operationTrace = nextTrace;
            if (Array.isArray(nextTrace.records)) {
              for (const record of nextTrace.records) {
                if (record && record.type === 'anomaly') operationTraceAnomalyHistory.push(record);
              }
              if (operationTraceAnomalyHistory.length > 40) {
                operationTraceAnomalyHistory.splice(0, operationTraceAnomalyHistory.length - 40);
              }
            }
            const nextCursor = Number(nextTrace.cursor);
            if (Number.isFinite(nextCursor) && nextCursor >= 0) operationTraceCursor = nextCursor;
          }
        }
      } catch (traceError) {
        operationTrace = { available: false, note: String(traceError?.message || traceError).slice(0, 240) };
      }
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
        operationTrace,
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
      $('worldInspectionStatus').textContent =
        'Inspección puntual completada · ' + new Date(snapshot.capturedAt).toLocaleTimeString('es-ES') +
        ' · ' + snapshot.scene.meshCount + ' mallas inspeccionadas · informe de mundo disponible para exportar.';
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
    incidentCaptureInProgress=true;
    button.disabled=true;
    button.textContent='Guardando…';
    $('liveIncidentStatus').textContent='Guardando incidencia…';
    try{
      const snapshot=readSnapshot();
      if(!snapshot)throw new Error(lastReadError||'No se ha podido leer el estado del juego.');
      if(snapshot.game.gameStarted!==true)throw new Error('Inicia una partida antes de guardar una incidencia.');
      lastSnapshot=snapshot;
      if(snapshot.game.gameStarted===true)recordHistorySample(snapshot);
      render(snapshot,true);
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
    }finally{
      incidentCaptureInProgress=false;
      button.textContent='Marcar tirón';
      button.disabled=!sessionActive;
    }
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
    const samples=history.map(sample=>{
      const game=sample.game||{},m=game.measurements||{},timing=game.frameTiming||{};
      return {
        ...sample,
        fps:m.fps??null,
        targetFps:DEFAULT_TARGET_FPS,
        frameTiming:{p50Ms:timing.p50Ms??null,p95Ms:timing.p95Ms??null,p99Ms:timing.p99Ms??null,maxMs:timing.maxMs??null},
        cpu:{worldUpdateMs:m.worldUpdateMs??null,renderCpuMs:m.renderCpuMs??null},
        gpu:{frameMs:m.gpuFrameMs??null},
        scene:{meshCount:m.meshCount??null,totalVertices:m.totalVertices??null,drawCalls:m.drawCalls??null,activeMeshes:m.activeMeshes??null},
        memory:{jsHeapUsedMB:m.jsHeapUsedMB??null,jsHeapLimitMB:m.jsHeapLimitMB??null},
        subsystems:sample.waterDiagnostics?.timings||null
      };
    });
    const finding=sessionAnalysis();
    const vals=key=>samples.map(item=>Number(item[key])).filter(Number.isFinite).sort((a,b)=>a-b);
    const median=values=>values.length?(values.length%2?values[(values.length-1)/2]:(values[values.length/2-1]+values[values.length/2])/2):null;
    const fpsValues=vals('fps');
    const p95Values=samples.map(item=>item.frameTiming.p95Ms).filter(Number.isFinite).sort((a,b)=>a-b);
    const p99Values=samples.map(item=>item.frameTiming.p99Ms).filter(Number.isFinite).sort((a,b)=>a-b);
    const worldValues=samples.map(item=>item.cpu.worldUpdateMs).filter(Number.isFinite).sort((a,b)=>a-b);
    const renderValues=samples.map(item=>item.cpu.renderCpuMs).filter(Number.isFinite).sort((a,b)=>a-b);
    const gpuValues=samples.map(item=>item.gpu.frameMs).filter(Number.isFinite).sort((a,b)=>a-b);
    const avgFps=fpsValues.length?fpsValues.reduce((a,b)=>a+b,0)/fpsValues.length:null;
    const finishedAt=new Date().toISOString();
    return {
      schemaVersion:DIAGNOSTIC_SCHEMA_VERSION,
      project:'EL SIN NOMBRE',
      reportSource:'inspector-live-session',
      sessionId:sessionId||('inspector-'+Date.now().toString(36)),
      startedAt:sessionStartedAt||finishedAt,
      sessionStartedAt:sessionStartedAt||finishedAt,
      finishedAt,generatedAt:finishedAt,status:totalValidSamples>0?'completed':(samples.length?'partial':'insufficient-data'),
      gameBuild:latest?.gameBuild||null,
      gameUrl:latest?.gameUrl||null,
      sampleIntervalMs:SAMPLE_INTERVAL_MS,
      sampleCount:samples.length,
      totalCapturedSampleCount:totalCapturedSamples,
      totalValidSampleCount:totalValidSamples,
      invalidEvidenceSampleCount:invalidEvidenceSamples,
      droppedSampleCount:droppedSamples,
      sampleRetention:{
        maximumSamples:MAX_SAMPLES,
        retainedSamples:samples.length,
        totalCapturedSamples,
        totalValidSamples,
        invalidEvidenceSamples,
        droppedSamples,
        firstRetainedAt:samples[0]?.capturedAt||null,
        lastRetainedAt:samples[samples.length-1]?.capturedAt||null,
        retainedWindowSeconds:samples.length>1?Math.max(0,(Date.parse(samples[samples.length-1].capturedAt)-Date.parse(samples[0].capturedAt))/1000):0
      },
      measurementVisibility:{
        backgroundPauseCount,
        excludedBackgroundDurationMs:Math.round(pausedDurationMs),
        activeDurationSeconds:Math.max(0,(Date.parse(finishedAt)-Date.parse(sessionStartedAt||finishedAt)-pausedDurationMs)/1000)
      },
      objective:{fps:DEFAULT_TARGET_FPS,frameBudgetMs:Number((1000/DEFAULT_TARGET_FPS).toFixed(3))},
      summary:{
        averageFps:avgFps===null?null:Number(avgFps.toFixed(2)),
        minimumFps:fpsValues.length?Math.min(...fpsValues):null,
        medianP95Ms:median(p95Values),medianP99Ms:median(p99Values),
        worldUpdateMedianMs:median(worldValues),renderCpuMedianMs:median(renderValues),gpuFrameMedianMs:median(gpuValues),
        validIntervals:samples.filter(item=>item.fps!==null&&item.frameTiming.p95Ms!==null).length,
        durationSeconds:Math.max(0,(Date.parse(finishedAt)-Date.parse(sessionStartedAt||finishedAt)-pausedDurationMs)/1000),
        retainedWindowSeconds:samples.length>1?Math.max(0,(Date.parse(samples[samples.length-1].capturedAt)-Date.parse(samples[0].capturedAt))/1000):0
      },
      sessionFinding:finding,
      captureDiagnostics:{
        readableSamples:samples.length,
        totalCapturedSamples,
        validFrameTimingSamples:totalValidSamples,
        incompleteFrameTimingSamples:invalidEvidenceSamples,
        lastReadError:lastReadError||null
      },
      latest,
      worldInspection:lastWorldInspection,
      worldInspectionAnalysis:lastWorldInspectionAnalysis,
      samples,recentSamples:samples.slice(-60),
      measurementContract:{
        fpsAndFrameTiming:'Métricas medidas por el runtime del juego durante la sesión abierta dentro del Inspector.',
        cpuTimings:'Duraciones de etapas JavaScript/Babylon; no equivalen al uso total de CPU del sistema operativo.',
        gpuTiming:'El tiempo GPU solo se presenta cuando el perfilador opcional publica una medición válida.',
        memory:'Solo heap JavaScript expuesto por Chromium; no es la RAM total ni la VRAM.',
        deviceIdentity:'La casilla del dispositivo es una declaración del usuario, no una autenticación física.',
        temperature:'El navegador no expone temperatura del SoC/GPU.'
      },
      limitations:[
        'Las medidas de CPU son duraciones de etapas JavaScript/Babylon, no porcentaje global del procesador.',
        'El navegador no expone RAM total de Android, VRAM, temperatura de SoC/GPU ni carga de sistema.',
        'La medición GPU es nula cuando no hay un contador válido; no se sustituye por cero.',
        'Las ejecuciones CI con SwiftShader son emulación y no representan el rendimiento físico de la Adreno 840.',
        'Una sesión permite señalar indicios; la confirmación de una causa requiere repetir la prueba en condiciones equivalentes.'
      ]
    };
  }
  function finishLiveSession(){
    if(!sessionStartedAt){
      setStatus('No hay una sesión de medición iniciada desde el Inspector.');
      return;
    }
    if(document.visibilityState==='visible')takeSample();
    stopSampling();
    const report=buildReport(lastSnapshot);
    report.status=report.totalValidSampleCount>0?'completed':(report.sampleCount>0?'partial':'insufficient-data');
    report.captureDiagnostics=Object.assign({},report.captureDiagnostics||{},{
      finishReadError:report.sampleCount===0?(lastReadError||'No se pudo obtener ninguna lectura legible del juego.'):null,
      finishReason:report.totalValidSampleCount>0?'complete-frame-window':(report.sampleCount>0?'partial-telemetry':'no-readable-snapshot')
    });
    window.dispatchEvent(new CustomEvent('elsn-inspector-session-report',{detail:report}));
    setLiveControls('finished');
    setStatus(report.sampleCount>0
      ?'Informe generado · '+report.sampleCount+' lecturas guardadas · '+report.totalValidSampleCount+' con ventana de fotogramas completa · disponible en Informe.'
      :'Informe generado sin lecturas · '+(report.captureDiagnostics.finishReadError||'No hay telemetría legible.')+' · revisa el estado de conexión del juego.');
    const node=$('liveDiagnosticJson');if(node)node.textContent=JSON.stringify(report,null,2);
  }

  function render(sample, forceAnalysis = false) {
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
    if (forceAnalysis || !lastRenderedAnalysis || totalValidSamples-lastAnalysisSampleCount>=5) {
      lastRenderedAnalysis = sessionAnalysis();
      lastAnalysisSampleCount = history.length;
    }
    const analysis = lastRenderedAnalysis || sessionAnalysis();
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
    const diagnosticJson = $('liveDiagnosticJson');
    if (diagnosticJson) diagnosticJson.textContent = JSON.stringify(liveSnapshotDiagnostic(sample, analysis), null, 2);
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
    if (sample.game.gameStarted === true) recordHistorySample(sample);
    render(sample);
    if (sample.game.gameStarted === true) {
      const evidence = sample.game.dataQuality.validFrameWindow
        ? totalValidSamples + ' ventanas de fotogramas completas'
        : 'lectura parcial guardada; frame time todavía incompleto';
      setStatus('Muestra guardada · ' + history.length + ' lecturas conservadas · ' + evidence +
        ' · ' + new Date(sample.capturedAt).toLocaleTimeString('es-ES'));
    } else {
      setStatus('Juego cargado, pero todavía no hay una partida activa. Inicia la partida para medir.');
    }
  }

  function startSampling() {
    if (sampleTimer) return;
    sessionStartedAt = new Date().toISOString();
    sessionId = window.crypto&&typeof window.crypto.randomUUID==='function'?window.crypto.randomUUID():'inspector-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    resetSessionMeasurements();
    sessionActive = true;
    lastWorldUpdateCount = null;
    unchangedWorldPolls = 0;
    setLiveControls('running');
    takeSample();
    sampleTimer = window.setInterval(takeSample, SAMPLE_INTERVAL_MS);
  }

  function stopSampling() {
    if (sampleTimer) window.clearInterval(sampleTimer);
    if (waitTimer) window.clearInterval(waitTimer);
    sampleTimer = null;
    waitTimer = null;
    sessionActive = false;
    if (samplingPausedAt !== null) {
      pausedDurationMs += Math.max(0,Date.now()-samplingPausedAt);
      samplingPausedAt = null;
    }
    stopLongTaskObserver(false);
    $('liveGameStop').disabled = true;
    $('liveGameSample').disabled = !lastSnapshot;
    $('worldInspectionCapture').disabled = !lastSnapshot||lastSnapshot.game?.gameStarted!==true;
    setStatus('Medición detenida · ' + history.length + ' intervalos válidos conservados en esta sesión.');
  }

  function beginGameLoad() {
    if(sessionActive)finishLiveSession();
    else stopSampling();
    resetSessionMeasurements();
    sessionActive = false;
    sessionStartedAt = null;
    sessionId = null;
    lastSnapshot = null;
    lastReadError = null;
    lastWorldInspection = null;
    lastWorldInspectionAnalysis = null;
    stopLongTaskObserver(true);
    $('worldInspectionCapture').disabled = true;
    $('worldInspectionDownload').disabled = true;
    $('worldInspectionJson').textContent = 'Sin captura todavía.';
    $('worldInspectionStatus').textContent = 'Cargando el juego…';
    $('liveDiagnosticJson').textContent = 'Esperando a que el juego publique los datos.';
    $('liveGameFrameWrap').hidden = false;
    $('liveIncidentDownload').disabled = !latestIncident;
    setLiveControls('loading');
    lastWorldUpdateCount = null;
    unchangedWorldPolls = 0;
    const profiler = $('liveEnableGpuProfiler').checked;
    const query = profiler ? '?phase1-diagnostics=1&profile=1&inspector-capture=2' : '?phase1-diagnostics=1&inspector-capture=2';
    setLiveControls('loading');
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
        $('worldInspectionCapture').disabled = false;
        startSampling();
      } else if (elapsed >= 180000) {
        window.clearInterval(waitTimer);
        waitTimer = null;
        setLiveControls('error');
        setStatus(lastReadError || 'No se ha detectado una partida activa en tres minutos. No se han inventado métricas.');
      }
    }, SAMPLE_INTERVAL_MS);
  }

  setLiveControls('idle');
  $('liveCaptureIncident').addEventListener('click',captureIncident);
  $('liveIncidentDownload').addEventListener('click',downloadLatestIncident);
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
  $('liveGameStop').addEventListener('click', finishLiveSession);
  frame.addEventListener('load', () => {
    if ($('liveGameFrameWrap').hidden) return;
    setLiveControls('waiting');
    $('worldInspectionCapture').disabled = true;
    $('worldInspectionStatus').textContent = 'Juego cargado. La captura del mundo se habilitará cuando el motor termine de arrancar.';
    setStatus('Juego cargado. Esperando a que el mundo esté listo para medir y capturar.');
    observeLongTasks(frame.contentWindow,true);
    beginWaitingForGame();
  });
  frame.addEventListener('error', () => {
    $('worldInspectionCapture').disabled = true;
    setLiveControls('error');
    setStatus('No se pudo cargar el juego en el Inspector. Puedes volver a intentarlo.');
  });
  $('liveDownloadReport').addEventListener('click',()=>{
    const report=buildReport(lastSnapshot);
    report.status='snapshot';
    report.finishedAt=null;
    const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='el-sin-nombre-muestra-inspector-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
    document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') {
      if (sessionActive && sampleTimer) {
        window.clearInterval(sampleTimer);
        sampleTimer = null;
        samplingPausedAt = Date.now();
        backgroundPauseCount++;
      }
      stopLongTaskObserver(false);
      setStatus('Medición pausada en segundo plano para no sesgar los resultados ni consumir recursos.');
      return;
    }
    if (sessionActive && samplingPausedAt !== null) {
      pausedDurationMs += Math.max(0,Date.now()-samplingPausedAt);
      samplingPausedAt = null;
      takeSample();
      if (!sampleTimer) sampleTimer = window.setInterval(takeSample,SAMPLE_INTERVAL_MS);
      setStatus('Medición reanudada · el tiempo en segundo plano queda excluido del informe.');
    } else if (sampleTimer) {
      takeSample();
    }
  });
  window.addEventListener('beforeunload', stopSampling,{once:true});
})();
