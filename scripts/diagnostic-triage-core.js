(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.ELSN_DIAGNOSTIC_TRIAGE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const VERSION = 1;
  const OWNERS = Object.freeze({
    performance: Object.freeze({ id: "performance", name: "Eira" }),
    "water-coast": Object.freeze({ id: "water-coast", name: "Sól" }),
    "terrain-structures": Object.freeze({ id: "terrain-structures", name: "Ulf" }),
    "materials-lighting": Object.freeze({ id: "materials-lighting", name: "Týr" }),
    "asset-loading": Object.freeze({ id: "asset-loading", name: "Eira" })
  });
  const PRIORITY_WEIGHT = Object.freeze({ P1: 300, P2: 200, P3: 100 });

  function finite(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function text(value, limit = 240) {
    return String(value == null ? "" : value).replace(/[\u0000-\u001f]/g, "").trim().slice(0, limit);
  }

  function values(items, getter) {
    return (Array.isArray(items) ? items : []).map(item => finite(getter(item))).filter(value => value !== null && value >= 0);
  }

  function percentile(items, fraction) {
    const sorted = items.slice().sort((a, b) => a - b);
    if (!sorted.length) return null;
    const position = (sorted.length - 1) * fraction;
    const low = Math.floor(position), high = Math.ceil(position);
    return Number((sorted[low] + (sorted[high] - sorted[low]) * (position - low)).toFixed(2));
  }

  function sampleView(sample) {
    const live = sample && sample.game && typeof sample.game === "object" ? sample.game : null;
    const frame = live ? (live.frameTiming || {}) : (sample && sample.frameTiming || {});
    const measure = live ? (live.measurements || {}) : {};
    const cpu = sample && sample.cpu || {};
    const gpu = sample && sample.gpu || {};
    const subsystems = sample && sample.subsystems || {};
    const scene = sample && sample.scene || (live && live.scene) || {};
    const water = sample && sample.waterDiagnostics || {};
    const diagnostics = sample && sample.diagnostics || {};
    return {
      capturedAt: text(sample && sample.capturedAt, 40) || null,
      targetFps: finite(sample && sample.targetFps) ?? finite(live && live.reportedGameTargetFps),
      fps: finite(sample && sample.fps) ?? finite(measure.fps),
      p50Ms: finite(frame.p50Ms),
      p95Ms: finite(frame.p95Ms),
      p99Ms: finite(frame.p99Ms),
      maxFrameMs: finite(frame.maxMs),
      worldUpdateMs: finite(cpu.worldUpdateMs) ?? finite(measure.worldUpdateMs),
      renderCpuMs: finite(cpu.renderCpuMs) ?? finite(measure.renderCpuMs),
      preWorldMaintenanceMs: finite(cpu.preWorldMaintenanceMs) ?? finite(measure.preWorldMaintenanceMs),
      gpuFrameMs: finite(gpu.frameMs) ?? finite(measure.gpuFrameMs),
      sceneRenderMs: finite(gpu.sceneRenderMs) ?? finite(measure.sceneRenderMs),
      activeMeshesEvaluationMs: finite(sample && sample.sceneTimings && sample.sceneTimings.activeMeshesEvaluationMs) ?? finite(measure.activeMeshesEvaluationMs),
      renderTargetsMs: finite(sample && sample.sceneTimings && sample.sceneTimings.renderTargetsMs) ?? finite(measure.renderTargetsMs),
      shaderCompilationMs: finite(sample && sample.sceneTimings && sample.sceneTimings.shaderCompilationMs) ?? finite(measure.shaderCompilationMs),
      heapUsedBytes: finite(sample && sample.memory && sample.memory.usedJSHeapSizeBytes),
      heapLimitBytes: finite(sample && sample.memory && sample.memory.jsHeapLimitBytes),
      heapUsedMB: finite(measure.jsHeapUsedMB),
      renderDpr: finite(scene.renderDpr) ?? finite(measure.renderDpr),
      renderWidth: finite(scene.renderWidth) ?? finite(measure.renderWidth),
      renderHeight: finite(scene.renderHeight) ?? finite(measure.renderHeight),
      meshCount: finite(scene.meshCount) ?? finite(measure.meshCount),
      activeMeshes: finite(scene.activeMeshes) ?? finite(measure.activeMeshes),
      waterUpdateMs: finite(subsystems.waterUpdateMs),
      waterNormalMs: finite(subsystems.waterNormalMs),
      playerPosition: sample && sample.playerPosition || null,
      modelLoading: sample && sample.modelLoading || null,
      waterDiagnostics: water,
      diagnosticsBreakdown: diagnostics,
      longTaskCount: finite(sample && sample.longTasks && sample.longTasks.count),
      longTaskMaxMs: finite(sample && sample.longTasks && sample.longTasks.maximumDurationMs),
      longTaskTotalMs: finite(sample && sample.longTasks && sample.longTasks.totalDurationMs),
      renderer: text(scene.gpuRenderer || (live && live.device && live.device.gpuRenderer), 140) || null,
      graphicsProfile: text(scene.graphicsProfile || (live && live.graphicsProfile), 40) || null,
      profileDiagnosticsEnabled: scene.profileDiagnosticsEnabled === true || (live && live.profileDiagnosticsEnabled === true),
      runtimeTelemetry: sample && sample.runtimeTelemetry || (live && live.runtimeTelemetry) || null
    };
  }

  function issue(code, domain, title, summary, severity, confidence, metric, observed, action, acceptance, extra) {
    const owner = OWNERS[domain] || OWNERS.performance;
    const safeSeverity = ["critical", "warning", "info"].includes(severity) ? severity : "info";
    const priority = safeSeverity === "critical" ? "P1" : safeSeverity === "warning" ? "P2" : "P3";
    return Object.assign({
      id: code,
      code,
      domain,
      owner: owner.name,
      title: text(title, 120),
      summary: text(summary, 520),
      severity: safeSeverity,
      priority,
      confidence: Math.max(0, Math.min(1, finite(confidence) || 0)),
      evidence: Object.assign({}, metric || {}),
      observations: Array.isArray(observed) ? observed.slice(0, 8) : [],
      nextAction: text(action, 520),
      acceptanceCriteria: (Array.isArray(acceptance) ? acceptance : []).map(item => text(item, 260)).slice(0, 6),
      status: "open"
    }, extra || {});
  }

  function deviceKey(report) {
    const d = report && report.device || {};
    const screen = d.screen || {};
    const value = input => input && typeof input === "object" && "value" in input ? finite(input.value) : finite(input);
    return [
      text(report && report.gameBuild, 40),
      text(d.userAgent, 180),
      text(d.gpuRenderer || d.renderer || "", 140),
      value(d.devicePixelRatio),
      value(d.hardwareConcurrency ?? d.reportedLogicalProcessors),
      value(d.deviceMemoryGB ?? d.reportedDeviceMemoryGB),
      finite(screen.width), finite(screen.height)
    ].join("|");
  }

  function analyzeReport(report, historicalReports) {
    const sourceSamples = Array.isArray(report && report.samples) ? report.samples :
      Array.isArray(report && report.recentSamples) ? report.recentSamples : [];
    const snapshots = sourceSamples.map(sampleView);
    const valid = snapshots.filter(sample => sample.p95Ms !== null && sample.targetFps !== null && sample.targetFps > 0);
    const targetFps = percentile(valid.map(sample => sample.targetFps), 0.5) || 60;
    const frameBudgetMs = 1000 / targetFps;
    const p95Values = valid.map(sample => sample.p95Ms);
    const p95Median = percentile(p95Values, 0.5);
    const p95Worst = p95Values.length ? Math.max(...p95Values) : null;
    const p95OverBudget = valid.filter(sample => sample.p95Ms > frameBudgetMs * 1.2);
    const p95Severe = valid.filter(sample => sample.p95Ms > frameBudgetMs * 2.5);
    const worldValues = values(snapshots, sample => sample.worldUpdateMs);
    const renderValues = values(snapshots, sample => sample.renderCpuMs);
    const preValues = values(snapshots, sample => sample.preWorldMaintenanceMs);
    const gpuValues = values(snapshots, sample => sample.gpuFrameMs);
    const waterValues = values(snapshots, sample => sample.waterUpdateMs);
    const worldP95 = percentile(worldValues, 0.95);
    const renderP95 = percentile(renderValues, 0.95);
    const preP95 = percentile(preValues, 0.95);
    const gpuP95 = percentile(gpuValues, 0.95);
    const waterP95 = percentile(waterValues, 0.95);
    const incidents = [];
    const evidenceGaps = [];
    const diagnosis = report && report.summary && report.summary.performanceDiagnosis || {};

    if (valid.length < 3) evidenceGaps.push({
      code: "frame-window-insufficient", domain: "performance", owner: "Eira",
      message: "Faltan al menos tres intervalos con p95 y objetivo de FPS para evaluar la estabilidad.",
      required: ["3 o más intervalos válidos", "misma versión y perfil", "marca de tiempo por lectura"]
    });

    if (p95OverBudget.length >= 2 || (p95Worst !== null && p95Worst > frameBudgetMs * 3)) {
      const ratio = p95Median === null ? p95Worst / frameBudgetMs : p95Median / frameBudgetMs;
      const severe = ratio >= 2.5 || p95Severe.length >= 2;
      const observations = valid.slice().sort((a, b) => b.p95Ms - a.p95Ms).slice(0, 5)
        .map(sample => ({ capturedAt: sample.capturedAt, p95Ms: sample.p95Ms, fps: sample.fps, playerPosition: sample.playerPosition }));
      incidents.push(issue(
        "frame-budget-overrun", "performance", "Se supera el presupuesto de fotograma",
        "El p95 mediano es " + (p95Median === null ? "desconocido" : p95Median.toFixed(1) + " ms") +
          " frente a " + frameBudgetMs.toFixed(1) + " ms disponibles. Esto confirma inestabilidad, no identifica por sí solo la causa raíz.",
        severe ? "critical" : "warning",
        valid.length >= 8 ? 0.82 : 0.64,
        { targetFps, frameBudgetMs: Number(frameBudgetMs.toFixed(2)), p95MedianMs: p95Median, p95WorstMs: p95Worst,
          windowsOver120Percent: p95OverBudget.length, validWindows: valid.length, overrunRatio: Number((ratio || 0).toFixed(2)) },
        observations,
        "Repetir la ruta y comparar CPU de mundo, preparación de render y GPU con muestras simultáneas. No cambiar el perfil gráfico durante la comprobación.",
        ["Al menos dos sesiones comparables con la misma build y dispositivo", "p95 y p99 registrados junto a las fases CPU y GPU", "La mejora debe repetirse sin perder contenido ni funciones"]
      ));
    }

    const frameProblem = incidents.some(item => item.code === "frame-budget-overrun");
    const stageEvidenceCount = Math.min(worldValues.length, renderValues.length);
    if (frameProblem && worldP95 !== null && worldP95 >= frameBudgetMs * 0.35 && stageEvidenceCount >= 3) {
      incidents.push(issue(
        "world-update-pressure", "performance", "La simulación del mundo consume demasiado tiempo",
        "La actualización del mundo alcanza p95 de " + worldP95.toFixed(1) + " ms (" +
          (worldP95 / frameBudgetMs * 100).toFixed(0) + "% del presupuesto). Es una candidata CPU; no se declara causa única.",
        worldP95 >= frameBudgetMs * 0.8 ? "critical" : "warning",
        stageEvidenceCount >= 8 ? 0.78 : 0.62,
        { p95Ms: worldP95, frameBudgetMs: Number(frameBudgetMs.toFixed(2)), budgetShare: Number((worldP95 / frameBudgetMs).toFixed(2)), sampleCount: worldValues.length },
        snapshots.filter(sample => sample.worldUpdateMs !== null).sort((a, b) => b.worldUpdateMs - a.worldUpdateMs).slice(0, 4)
          .map(sample => ({ capturedAt: sample.capturedAt, worldUpdateMs: sample.worldUpdateMs, phase: report && report.worldUpdatePhase, playerPosition: sample.playerPosition })),
        "Cruzar los tiempos por fase (NPC, agua, costa, cámara, IA y físicas) con los instantes de p95 alto. Priorizar la fase que coincide con esos instantes.",
        ["Una fase concreta con p95 y duración máxima", "Prueba de regresión que cubra esa fase", "Misma ruta antes/después con tiempos comparables"]
      ));
    }

    if (frameProblem && renderP95 !== null && renderP95 >= frameBudgetMs * 0.28 && renderValues.length >= 3) {
      incidents.push(issue(
        "render-submission-pressure", "performance", "La preparación de render es costosa en CPU",
        "El envío de la escena a Babylon alcanza p95 de " + renderP95.toFixed(1) + " ms. Esto es CPU de preparación, no tiempo GPU.",
        renderP95 >= frameBudgetMs * 0.55 ? "critical" : "warning",
        renderValues.length >= 8 ? 0.76 : 0.60,
        { p95Ms: renderP95, frameBudgetMs: Number(frameBudgetMs.toFixed(2)), budgetShare: Number((renderP95 / frameBudgetMs).toFixed(2)), sampleCount: renderValues.length },
        snapshots.filter(sample => sample.renderCpuMs !== null).sort((a, b) => b.renderCpuMs - a.renderCpuMs).slice(0, 4)
          .map(sample => ({ capturedAt: sample.capturedAt, renderCpuMs: sample.renderCpuMs, activeMeshes: sample.activeMeshes, meshCount: sample.meshCount })),
        "Separar evaluación de mallas activas, render targets, envío de cámara y draw calls con los mismos fotogramas lentos.",
        ["Métrica por fase que demuestre qué parte consume el tiempo", "Validación que confirme que el inventario de mallas no se reduce", "Captura visual antes/después"]
      ));
    }

    if (frameProblem && gpuP95 !== null && gpuP95 >= frameBudgetMs * 0.35 && gpuValues.length >= 3) {
      incidents.push(issue(
        "gpu-frame-pressure", "performance", "La GPU consume una parte importante del presupuesto",
        "El temporizador del controlador gráfico alcanza p95 de " + gpuP95.toFixed(1) + " ms. Solo se usa cuando el timer query es válido.",
        gpuP95 >= frameBudgetMs * 0.7 ? "critical" : "warning",
        gpuValues.length >= 8 ? 0.80 : 0.63,
        { p95Ms: gpuP95, frameBudgetMs: Number(frameBudgetMs.toFixed(2)), budgetShare: Number((gpuP95 / frameBudgetMs).toFixed(2)), sampleCount: gpuValues.length },
        snapshots.filter(sample => sample.gpuFrameMs !== null).sort((a, b) => b.gpuFrameMs - a.gpuFrameMs).slice(0, 4)
          .map(sample => ({ capturedAt: sample.capturedAt, gpuFrameMs: sample.gpuFrameMs, renderDpr: sample.renderDpr, renderWidth: sample.renderWidth, renderHeight: sample.renderHeight })),
        "Medir reflejos, sombras, shaders y carga de píxeles con el perfilador opcional; contrastar contra la resolución interna registrada.",
        ["Tiempo GPU válido en dispositivo físico", "Capturas comparables sin apagar sistemas gráficos", "p95 mejorado dentro del mismo perfil y ruta"]
      ));
    } else if (frameProblem && gpuValues.length === 0) {
      evidenceGaps.push({
        code: "gpu-timer-missing", domain: "performance", owner: "Eira",
        message: "Hay tirones pero no hay tiempos GPU válidos; no se puede atribuir el fallo a la GPU.",
        required: ["Timer query compatible o medición alternativa validada", "Renderer físico identificado", "La ausencia permanece como null, nunca como 0 ms"]
      });
    }


    const recordedErrorsRaw = Array.isArray(report && report.runtimeErrors) && report.runtimeErrors.length
      ? report.runtimeErrors
      : (diagnosis.runtimeErrors && Array.isArray(diagnosis.runtimeErrors.recent) ? diagnosis.runtimeErrors.recent : []);
    const recordedErrors = recordedErrorsRaw.filter(item=>item&&typeof item==="object");
    if(recordedErrors.length){
      const assetErrors=recordedErrors.filter(item=>
        /resource-load|asset|gltf|glb|texture|material/i.test(String((item.kind||"")+" "+(item.resourcePath||"")+" "+(item.message||""))));
      const modelAssetErrors=assetErrors.filter(item=>/gltf|glb|model|npc|wildlife|fauna|animal|character|actor/i.test(String((item.resourcePath||"")+" "+(item.message||""))));
      const visualAssetErrors=assetErrors.filter(item=>!modelAssetErrors.includes(item));
      const codeErrors=recordedErrors.filter(item=>!assetErrors.includes(item));
      if(modelAssetErrors.length)incidents.push(issue(
        "model-asset-load-errors","performance","Fallos al importar modelos GLB o actores",
        "El informe registra "+modelAssetErrors.length+" errores de modelos o actores. Deben separarse los fallos de descarga, decodificación, importación y montaje en escena.",
        modelAssetErrors.length>=3?"critical":"warning",modelAssetErrors.length>=3?.88:.70,
        {count:modelAssetErrors.length,kinds:Array.from(new Set(modelAssetErrors.map(item=>text(item.kind,60))))},
        modelAssetErrors.slice(-6).reverse().map(item=>({capturedAt:item.capturedAt||null,kind:item.kind||null,
          message:text(item.message,240),resourcePath:text(item.resourcePath,260),line:finite(item.line),column:finite(item.column)})),
        "Comprobar la URL del GLB, su respuesta HTTP, el importador, el rig, las animaciones y que el actor sea visible desde la cámara real.",
        ["El modelo se descarga e importa sin errores", "Rig, animaciones y mallas quedan montados", "Captura visual y prueba de carga repetible"]
      ));
      if(visualAssetErrors.length)incidents.push(issue(
        "visual-asset-load-errors","materials-lighting","Fallos al cargar texturas o materiales",
        "El informe registra "+visualAssetErrors.length+" errores de recursos visuales. Es necesario localizar qué textura o material permanece sin preparar.",
        visualAssetErrors.length>=3?"critical":"warning",visualAssetErrors.length>=3?.88:.70,
        {count:visualAssetErrors.length,kinds:Array.from(new Set(visualAssetErrors.map(item=>text(item.kind,60))))},
        visualAssetErrors.slice(-6).reverse().map(item=>({capturedAt:item.capturedAt||null,kind:item.kind||null,
          message:text(item.message,240),resourcePath:text(item.resourcePath,260),line:finite(item.line),column:finite(item.column)})),
        "Comprobar el recurso exacto, su respuesta HTTP, la readiness del material, los shaders y la captura desde la cámara real.",
        ["Textura/material preparado o error explicado", "Captura visual sin recurso ausente", "Prueba de carga repetible"]
      ));
      if(codeErrors.length)incidents.push(issue(
        "runtime-errors","performance","Errores de ejecución durante la partida",
        "Se registraron "+codeErrors.length+" excepciones o errores de runtime. Los errores deben agruparse por stack y momento para relacionarlos con el fotograma afectado.",
        codeErrors.length>=3?"critical":"warning",codeErrors.length>=5?.86:.68,
        {count:codeErrors.length},
        codeErrors.slice(-6).reverse().map(item=>({capturedAt:item.capturedAt||null,kind:item.kind||null,
          message:text(item.message,240),source:text(item.source,200),line:finite(item.line),column:finite(item.column)})),
        "Agrupar por mensaje, archivo, línea y build; reproducir el mismo recorrido y asociar cada excepción con sus lecturas FPS y fases CPU.",
        ["Stack y origen exactos identificados", "Prueba de regresión que falla antes y pasa después", "Sin errores de consola repetidos"]
      ));
    }
    const animationFrames = report && report.summary && report.summary.longAnimationFrameDiagnostics || {};
    if(animationFrames.supported===true && finite(animationFrames.count)>0 && finite(animationFrames.maximumDurationMs)>=50){
      incidents.push(issue(
        "long-animation-frame","performance","Se detectaron fotogramas largos del hilo principal",
        "El navegador registró "+finite(animationFrames.count)+" Long Animation Frames; el máximo fue "+finite(animationFrames.maximumDurationMs)+" ms. Esto revela trabajo síncrono que puede bloquear la interacción.",
        finite(animationFrames.maximumDurationMs)>=250?"critical":"warning",
        finite(animationFrames.count)>=3?.82:.66,
        {count:finite(animationFrames.count),maximumDurationMs:finite(animationFrames.maximumDurationMs),
          totalBlockingDurationMs:finite(animationFrames.totalBlockingDurationMs)},
        Array.isArray(animationFrames.scripts)?animationFrames.scripts.slice(0,5):[],
        "Revisar el script atribuido y la tarea ejecutada durante el bloqueo; dividir trabajo o diferirlo sin degradar los recursos visibles.",
        ["Atribución al script o función responsable", "Ningún bloqueo repetido ≥50 ms en la ruta corregida", "Misma ruta y dispositivo antes/después"]
      ));
    }

    const recordedLongTasks = Array.isArray(report && report.longTasks) ? report.longTasks : [];
    const diagnosisLongTasks = diagnosis.longTasks && Array.isArray(diagnosis.longTasks.top) ? diagnosis.longTasks.top : [];
    const sampleLongTasks = snapshots.filter(sample=>sample.longTaskMaxMs!==null&&sample.longTaskMaxMs>=50)
      .map(sample=>({capturedAt:sample.capturedAt,durationMs:sample.longTaskMaxMs,attribution:[],sampleTotalDurationMs:sample.longTaskTotalMs}));
    const longTasks = recordedLongTasks.length ? recordedLongTasks : (diagnosisLongTasks.length ? diagnosisLongTasks : sampleLongTasks);
    const majorTasks = longTasks.filter(item => finite(item && item.durationMs) !== null && finite(item.durationMs) >= 50);
    if (majorTasks.length) {
      incidents.push(issue(
        "main-thread-long-task", "performance", "Hay bloqueos largos en el hilo principal",
        "Se registraron " + majorTasks.length + " tareas de 50 ms o más; pueden provocar tirones aunque no sean trabajo GPU.",
        majorTasks.some(item => finite(item.durationMs) >= 250) ? "critical" : "warning",
        majorTasks.length >= 3 ? 0.82 : 0.66,
        { count: majorTasks.length, maxDurationMs: Math.max(...majorTasks.map(item => finite(item.durationMs) || 0)) },
        majorTasks.slice().sort((a, b) => (finite(b.durationMs) || 0) - (finite(a.durationMs) || 0)).slice(0, 5)
          .map(item => ({ capturedAt: item.capturedAt || null, durationMs: finite(item.durationMs), attribution: item.attribution || [] })),
        "Agrupar las tareas por script, fase y momento; vincularlas a los fotogramas p95 afectados antes de cambiar el código.",
        ["Script o función responsable identificada", "Prueba de carga prolongada sin tareas de bloqueo repetidas", "No mover trabajo pesado al hilo principal"]
      ));
    }


    const phaseRows = Array.isArray(diagnosis.phaseCosts) ? diagnosis.phaseCosts : [];
    const phaseOwner = id => {
      const key=String(id||"").toLowerCase();
      if(/water|coast|shore|foam|tide|wave|beach/.test(key))return "water-coast";
      if(/terrain|structure|grass|tree|rock|island|settlement|collider/.test(key))return "terrain-structures";
      if(/material|shader|shadow|lighting|atmosphere|reflection/.test(key))return "materials-lighting";
      return "performance";
    };
    const phaseIssues=phaseRows.map(phase=>{
      const id=text(phase && phase.id,120),label=text(phase && phase.label,120)||id;
      const measuredP95=finite(phase && phase.p95Ms);
      const measuredMean=finite(phase && phase.meanMs) ?? finite(phase && phase.medianMs);
      const value=measuredP95 ?? measuredMean;
      const samplesCount=finite(phase && (phase.samples ?? phase.sampleCount));
      return {id,label,value,meanMs:measuredMean,p95Ms:measuredP95,maxMs:finite(phase && phase.maxMs),samples:samplesCount};
    }).filter(phase=>phase.id&&phase.value!==null&&phase.value>=frameBudgetMs*.12&&
      (phase.samples===null||phase.samples>=3))
      .sort((a,b)=>b.value-a.value).slice(0,3);
    if(frameProblem){
      for(const phase of phaseIssues){
        const owner=phaseOwner(phase.id);
        const ratio=phase.value/frameBudgetMs;
        incidents.push(issue(
          "phase-hotspot:"+phase.id,owner,
          "Fase interna costosa: "+phase.label,
          "La fase «"+phase.label+"» registra "+phase.value.toFixed(2)+" ms ("+(ratio*100).toFixed(0)+"% del presupuesto por fotograma). Se prioriza como candidata coincidente con la pérdida de fluidez, no como causa única.",
          ratio>=.55?"critical":"warning",
          (phase.samples||0)>=12?.82:.63,
          {phaseId:phase.id,label:phase.label,meanMs:phase.meanMs,p95Ms:phase.p95Ms,maxMs:phase.maxMs,
            frameBudgetMs:Number(frameBudgetMs.toFixed(2)),budgetShare:Number(ratio.toFixed(2)),sampleCount:phase.samples},
          (Array.isArray(diagnosis.worstMoments)?diagnosis.worstMoments:[]).filter(moment=>
            moment && moment.topPhase && moment.topPhase.id===phase.id).slice(0,4)
            .map(moment=>({capturedAt:moment.capturedAt,p95Ms:moment.p95Ms,topPhase:moment.topPhase,location:moment.location})),
          "Revisar el código de esta fase y su subfase más cara. Mantener el sistema activo; repartir o cachear su trabajo solo después de medir la misma ruta.",
          ["Fase y subfase responsable identificadas con P95/máximo",
            "Prueba de regresión para la fase y su comportamiento","Mediciones antes/después en misma build base, dispositivo y ruta",
            "Sin pérdida de contenido, densidad, animaciones ni funciones"]
        ));
      }
    }

    const modelFailures = [];
    for (const sample of snapshots) {
      const loading = sample.modelLoading || {};
      const npcState = loading.optionalNpc && loading.optionalNpc.state;
      const wildlifeState = loading.wildlifeStartup && loading.wildlifeStartup.state;
      if (npcState === "optional-failed" || npcState === "failed") modelFailures.push({ capturedAt: sample.capturedAt, subsystem: "NPC", state: npcState, error: loading.optionalNpc && loading.optionalNpc.error });
      if (wildlifeState === "failed" || (Array.isArray(loading.wildlifeStartup && loading.wildlifeStartup.failures) && loading.wildlifeStartup.failures.length)) {
        modelFailures.push({ capturedAt: sample.capturedAt, subsystem: "fauna", state: wildlifeState, failures: loading.wildlifeStartup && loading.wildlifeStartup.failures });
      }
    }
    if (modelFailures.length) {
      incidents.push(issue(
        "deferred-model-load-failed", "performance", "La carga diferida de modelos ha fallado",
        "El runtime registró fallos explícitos de carga de NPC o fauna. Un estado en cola no se considera fallo ni éxito.",
        "critical", 0.90,
        { failures: modelFailures.length },
        modelFailures.slice(0, 6),
        "Inspeccionar la ruta GLB, error de importación, estado final de cada actor y captura real del cuerpo renderizado.",
        ["Todos los modelos requeridos montados o error de carga explicado", "Captura del actor visible desde la cámara del juego", "Prueba de regresión de carga diferida"]
      ));
    }

    // Runtime telemetry arrives incrementally from each Inspector sample.
    const runtimeTelemetryEvents = [];
    const seenRuntimeTelemetryEvents = new Set();
    for (const sample of snapshots) {
      const telemetry = sample.runtimeTelemetry || {};
      for (const event of Array.isArray(telemetry.events) ? telemetry.events : []) {
        if (!event || !event.type) continue;
        const eventKey = text(telemetry.sessionId, 120) + "|" + text(event.sequence, 40) + "|" + text(event.type, 80);
        if (seenRuntimeTelemetryEvents.has(eventKey)) continue;
        seenRuntimeTelemetryEvents.add(eventKey);
        runtimeTelemetryEvents.push(Object.assign({ capturedAt: sample.capturedAt || null }, event));
      }
    }

    const duplicateReadEvents = runtimeTelemetryEvents.filter(event => event.type === "duplicate-read" || event.type === "repeated-read-candidate");
    if (duplicateReadEvents.length) {
      const categories = [...new Set(duplicateReadEvents.map(event => text(event.category, 60)).filter(Boolean))];
      incidents.push(issue(
        "duplicate-resource-reads", "asset-loading", "Se están repitiendo lecturas del mismo recurso",
        "La instrumentación ha observado " + duplicateReadEvents.length + " posibles lecturas duplicadas o concurrentes. Es una señal para revisar la ruta; no demuestra por sí sola que todas sean defectos.",
        duplicateReadEvents.length >= 3 ? "critical" : "warning", duplicateReadEvents.length >= 3 ? 0.82 : 0.70,
        { count: duplicateReadEvents.length, categories },
        duplicateReadEvents.slice(0, 8).map(event => ({ capturedAt: event.capturedAt || event.at || null, category: text(event.category, 60), key: text(event.key, 220), concurrentCount: finite(event.concurrentCount), countInWindow: finite(event.countInWindow) })),
        "Seguir la clave del recurso desde Cache API/IndexedDB hasta fetch o XHR; comprobar si dos rutas solicitan el mismo modelo y reutilizar una única promesa/blob cuando sea seguro.",
        ["La ruta del recurso queda trazada de principio a fin", "Las solicitudes concurrentes duplicadas desaparecen o quedan justificadas", "Prueba de regresión para la ruta móvil y reinicio offline"]
      ));
    }

    const slowRuntimeEvents = runtimeTelemetryEvents.filter(event => event.type === "slow-operation" || event.type === "operation-still-pending" || event.type === "slow-resource");
    if (slowRuntimeEvents.length) {
      const pendingEvents = slowRuntimeEvents.filter(event => event.type === "operation-still-pending");
      incidents.push(issue(
        "slow-resource-operations", "asset-loading", "Hay operaciones de recursos demasiado lentas",
        "Se registraron " + slowRuntimeEvents.length + " operaciones lentas; " + pendingEvents.length + " seguían pendientes al superar el umbral de observación. La medición no cancela ni modifica esas operaciones.",
        pendingEvents.length ? "critical" : "warning", slowRuntimeEvents.length >= 3 ? 0.84 : 0.72,
        { count: slowRuntimeEvents.length, stillPending: pendingEvents.length },
        slowRuntimeEvents.slice(0, 8).map(event => ({ capturedAt: event.capturedAt || event.at || null, type: event.type, category: text(event.category, 60), key: text(event.key, 220), durationMs: finite(event.durationMs) ?? finite(event.ageMs), thresholdMs: finite(event.thresholdMs) })),
        "Identificar la operación concreta, medir su cadena de dependencias y añadir un timeout/fallback acotado en el punto de llamada sin ocultar el error.",
        ["Cada lectura esencial tiene límite de espera verificable", "Los fallbacks mantienen el recurso definitivo y su integridad", "Prueba de carga lenta, caché vacía y reinicio sin conexión"]
      ));
    }

    const resourceErrors = runtimeTelemetryEvents.filter(event => event.type === "operation-error" && /^(fetch|xhr|cache-read|cache-write|cache-open|indexeddb-read|indexeddb-write|indexeddb-open)$/.test(String(event.category || "")));
    if (resourceErrors.length) {
      incidents.push(issue(
        "resource-operation-errors", "asset-loading", "Han fallado operaciones de caché o recursos",
        "La instrumentación ha capturado " + resourceErrors.length + " errores en operaciones de red, caché o IndexedDB.",
        resourceErrors.length >= 3 ? "critical" : "warning", resourceErrors.length >= 2 ? 0.82 : 0.68,
        { count: resourceErrors.length, categories: [...new Set(resourceErrors.map(event => text(event.category, 60)))] },
        resourceErrors.slice(0, 8).map(event => ({ capturedAt: event.capturedAt || event.at || null, category: text(event.category, 60), key: text(event.key, 220), durationMs: finite(event.durationMs), error: text(event.error, 240) })),
        "Revisar el error original, el recurso y el estado de caché; distinguir recurso ausente, corrupción, respuesta HTTP no válida y fallo de almacenamiento.",
        ["Causa del error identificada con evidencia", "Reintento o recuperación validado sin bucles", "No se aceptan respuestas HTML/redirecciones como modelos válidos"]
      ));
    }

    const pendingTextureCounts = values(sourceSamples, sample => sample && sample.finalWorldInspection && sample.finalWorldInspection.textures && sample.finalWorldInspection.textures.pendingCount);
    const world = report && report.finalWorldInspection || report && report.worldInspection || null;
    const texture = world && world.textures || {};
    const pendingTextures = finite(texture.pendingCount);
    const unknownTextures = finite(texture.unknownReadinessCount);
    if ((pendingTextures !== null && pendingTextures > 0) || (unknownTextures !== null && unknownTextures > 0)) {
      incidents.push(issue(
        "texture-readiness-incomplete", "materials-lighting", "Hay texturas pendientes o sin estado confirmado",
        "La captura final registra " + (pendingTextures === null ? "texturas pendientes sin medir" : pendingTextures + " pendientes") +
          " y " + (unknownTextures === null ? "estado desconocido sin medir" : unknownTextures + " con estado desconocido") + ".",
        pendingTextures > 0 ? "warning" : "info",
        0.88, { pendingTextures, unknownTextures, total: finite(texture.count) },
        [{ capturedAt: world.capturedAt || null, items: Array.isArray(texture.items) ? texture.items.filter(item => item && item.ready !== true).slice(0, 8) : [] }],
        "Comprobar las texturas concretas con error o estado desconocido y capturar el material afectado desde la vista de juego.",
        ["Ninguna textura crítica queda pendiente sin explicación", "Captura comparable del material correcto", "Sin errores de consola o carga de recursos"]
      ));
    } else if (!world || pendingTextures === null || unknownTextures === null) {
      evidenceGaps.push({
        code: "texture-readiness-not-measured", domain: "materials-lighting", owner: "Týr",
        message: "No existe una lectura completa de disponibilidad de texturas; la ausencia de incidencias no demuestra que estén bien.",
        required: ["Inventario de texturas", "Pendientes y desconocidas explícitos", "Captura visual sincronizada si se investiga un defecto de apariencia"]
      });
    }

    const terrain = world && world.terrainObjects || {};
    const meshes = world && world.meshes || {};
    const collisions = world && world.collisions || {};
    const structures = world && world.structureAudit || {};
    const physical = [
      { code: "buried-terrain-object", count: finite(terrain.fullyBuriedCount), title: "Objetos completamente enterrados", detail: "objetos enterrados" },
      { code: "terrain-penetration", count: finite(terrain.penetratingCount), title: "Objetos que atraviesan el terreno", detail: "penetraciones" },
      { code: "invalid-transform", count: finite(meshes.invalidTransformCount), title: "Transformaciones de mallas inválidas", detail: "transformaciones inválidas" },
      { code: "invalid-collider", count: finite(collisions.invalidPositionCount), title: "Colisionadores con posición inválida", detail: "colisionadores inválidos" },
      { code: "unsafe-structure", count: finite(structures.visibleInvalidAfterRepair) ?? finite(structures.unsafeVisibleBeforeRepair), title: "Estructuras inseguras visibles", detail: "estructuras inseguras" }
    ];
    for (const item of physical) {
      if (item.count !== null && item.count > 0) incidents.push(issue(
        item.code, "terrain-structures", item.title,
        "La inspección final registra " + item.count + " " + item.detail + ".",
        item.count >= 5 ? "critical" : "warning", 0.90,
        { count: item.count, auditComplete: terrain.complete === true },
        (Array.isArray(terrain.items) ? terrain.items : []).filter(entry => entry && (
          (item.code === "buried-terrain-object" && entry.status === "fully-buried") ||
          (item.code === "terrain-penetration" && entry.status === "penetrates-terrain")
        )).slice(0, 6).map(entry => ({ name: text(entry.name || entry.id, 100), status: entry.status, position: entry.worldPosition, island: entry.nearestIsland })),
        "Volver a inspeccionar los objetos con sus coordenadas reales y clasificar estructuras naturales frente a defectos antes de modificar posiciones.",
        ["Inspección de 13 islas completa", "Hallazgo reproducido y localizado", "Cero defectos visibles después de la reparación sin mover objetos válidos"]
      ));
    }
    if (!world || terrain.complete !== true || meshes.included !== true) evidenceGaps.push({
      code: "world-inventory-incomplete", domain: "terrain-structures", owner: "Ulf",
      message: "La inspección del mundo no contiene un inventario completo. Los recuentos parciales no pueden certificar las 13 islas.",
      required: ["13 islas confirmadas", "Inventario de mallas no truncado", "Auditoría de terreno y colisiones completada"]
    });

    const shaderValues = values(snapshots, sample => sample.shaderCompilationMs);
    const shaderP95 = percentile(shaderValues, 0.95);
    if (shaderP95 !== null && shaderP95 >= 4) incidents.push(issue(
      "shader-compilation-runtime-cost", "materials-lighting", "Hay compilación de shaders durante la partida",
      "El tiempo medido de compilación alcanza p95 de " + shaderP95.toFixed(1) + " ms. Hay que determinar qué material o transición la provoca.",
      shaderP95 >= 12 ? "critical" : "warning", shaderValues.length >= 6 ? 0.78 : 0.61,
      { p95Ms: shaderP95, sampleCount: shaderValues.length },
      snapshots.filter(sample => sample.shaderCompilationMs !== null).sort((a, b) => b.shaderCompilationMs - a.shaderCompilationMs).slice(0, 4)
        .map(sample => ({ capturedAt: sample.capturedAt, shaderCompilationMs: sample.shaderCompilationMs, playerPosition: sample.playerPosition })),
      "Relacionar la compilación con cambio de isla, material, luz o shader variant; capturar el primer fotograma afectado.",
      ["Shader/material responsable identificado", "Precalentamiento o caché validado", "No aparecen flashes ni largos bloqueos al cambiar de zona"]
    ));

    if (waterP95 !== null && waterP95 > frameBudgetMs * 0.16 && waterValues.length >= 3) incidents.push(issue(
      "water-update-cost", "water-coast", "El subsistema de agua consume tiempo apreciable",
      "La actualización de agua alcanza p95 de " + waterP95.toFixed(2) + " ms. Esto es una pista de coste, no prueba de que sea la causa única de los tirones.",
      waterP95 > frameBudgetMs * 0.32 ? "critical" : "warning", waterValues.length >= 8 ? 0.76 : 0.60,
      { p95Ms: waterP95, frameBudgetMs: Number(frameBudgetMs.toFixed(2)), sampleCount: waterValues.length },
      snapshots.filter(sample => sample.waterUpdateMs !== null).sort((a, b) => b.waterUpdateMs - a.waterUpdateMs).slice(0, 4)
        .map(sample => ({ capturedAt: sample.capturedAt, waterUpdateMs: sample.waterUpdateMs, waterNormalMs: sample.waterNormalMs })),
      "Comparar actualización de superficie, normales, espuma y reflejos en el mismo tramo de costa y con la misma marea.",
      ["Capturas del mismo tramo de costa", "Tiempos de agua antes/después", "Sin pérdida de espuma, reflejos ni interacción de orilla"]
    ));

    const renderer = snapshots.map(sample => sample.renderer).find(Boolean) || text(report && report.renderer, 140) || null;
    const softwareRenderer = /swiftshader|software|llvmpipe/i.test(renderer || "");
    if (softwareRenderer) evidenceGaps.push({
      code: "physical-gpu-not-proven", domain: "performance", owner: "Eira",
      message: "El renderer es de software. Esta ejecución valida la lógica, pero no la fluidez de Adreno 840.",
      required: ["Muestra capturada en Galaxy S26 Ultra", "Renderer Qualcomm Adreno 840", "FPS y p95 de fotograma físico"]
    });
    if (gpuValues.length === 0) evidenceGaps.push({
      code: "gpu-time-unavailable", domain: "performance", owner: "Eira",
      message: "No se recogió tiempo GPU válido. No se debe interpretar como 0 ms.",
      required: ["Timer query válido o perfil alternativo validado", "CPU y GPU medidos por separado"]
    });

    const historical = Array.isArray(historicalReports) ? historicalReports.slice(-30) : [];
    const currentKey = deviceKey(report);
    const comparable = historical.filter(item => item && item.sessionId && item.sessionId !== report?.sessionId &&
      item.gameBuild === report?.gameBuild && deviceKey(item) === currentKey);
    // Analyze each comparable report once, then reuse its issue codes for every current finding.
    const recurrenceCounts = new Map();
    for (const item of comparable) {
      const previous = analyzeReportSingle(item);
      for (const candidate of previous.incidents) {
        recurrenceCounts.set(candidate.code, (recurrenceCounts.get(candidate.code) || 0) + 1);
      }
    }
    for (const entry of incidents) {
      const recurrence = recurrenceCounts.get(entry.code) || 0;
      entry.independentSessions = recurrence + 1;
      if (recurrence > 0) {
        entry.recurrence = recurrence;
        entry.confidence = Math.min(0.98, entry.confidence + Math.min(0.12, recurrence * 0.06));
        entry.summary += " La misma señal aparece en " + (recurrence + 1) + " sesiones comparables.";
      } else {
        entry.recurrence = 0;
      }
    }
    incidents.sort((a, b) =>
      (PRIORITY_WEIGHT[b.priority] + b.confidence * 25 + b.observations.length * 2) -
      (PRIORITY_WEIGHT[a.priority] + a.confidence * 25 + a.observations.length * 2)
    );

    const taskLimit = Math.min(10, Math.max(4, incidents.length + evidenceGaps.length));
    const tasks = [];
    const seenDomains = new Set();
    for (const item of incidents) {
      if (tasks.length >= taskLimit) break;
      const taskId = "triage-" + text(report && report.sessionId, 120).replace(/[^a-z0-9_-]/gi, "-") + "-" + item.code;
      tasks.push({
        id: taskId,
        issueId: item.id,
        issueCode: item.code,
        ownerRole: item.domain,
        owner: item.owner,
        priority: item.priority,
        action: "investigate",
        goal: item.title,
        detail: item.summary + " Siguiente paso: " + item.nextAction,
        evidenceRefs: item.observations.map(observation => observation.capturedAt).filter(Boolean).slice(0, 5),
        acceptanceCriteria: item.acceptanceCriteria,
        requiredEvidence: ["resultado de la prueba", "commit SHA", "mediciones antes/después", "captura o artefacto cuando el defecto sea visual"],
        verificationRequired: true,
        sessionId: text(report && report.sessionId, 160),
        gameBuild: text(report && report.gameBuild, 40) || null,
        status: "proposed"
      });
      seenDomains.add(item.domain);
    }
    for (const gap of evidenceGaps) {
      if (tasks.length >= taskLimit) break;
      if (seenDomains.has(gap.domain)) continue;
      tasks.push({
        id: "evidence-" + text(report && report.sessionId, 120).replace(/[^a-z0-9_-]/gi, "-") + "-" + gap.code,
        issueId: gap.code,
        issueCode: gap.code,
        ownerRole: gap.domain,
        owner: gap.owner,
        priority: "P3",
        action: "investigate",
        goal: "Completar evidencia: " + gap.code,
        detail: gap.message,
        evidenceRefs: [],
        acceptanceCriteria: gap.required,
        requiredEvidence: gap.required,
        verificationRequired: true,
        sessionId: text(report && report.sessionId, 160),
        gameBuild: text(report && report.gameBuild, 40) || null,
        status: "blocked-on-evidence"
      });
      seenDomains.add(gap.domain);
    }

    const topIncidents = incidents.slice(0, 3).map(item => ({
      code: item.code, title: item.title, owner: item.owner, priority: item.priority,
      summary: item.summary, confidence: item.confidence, observations: item.observations.slice(0, 3)
    }));
    const totalKnown = snapshots.length;
    const coverage = Math.min(1, (valid.length / Math.max(3, totalKnown)) *
      ([world && world.dataQuality?.fullMeshInventory === true, gpuValues.length > 0,
        snapshots.some(sample => sample.worldUpdateMs !== null && sample.renderCpuMs !== null)].filter(Boolean).length / 3));
    return {
      schemaVersion: VERSION,
      sessionId: text(report && report.sessionId, 160) || null,
      gameBuild: text(report && report.gameBuild, 40) || null,
      generatedAt: new Date().toISOString(),
      evidenceQuality: {
        sampleCount: snapshots.length,
        validFrameWindows: valid.length,
        coveragePercent: totalKnown ? Number((valid.length / totalKnown * 100).toFixed(1)) : 0,
        confidenceCoveragePercent: Number((coverage * 100).toFixed(1)),
        missingGpuSamples: gpuValues.length === 0,
        physicalRenderer: renderer,
        softwareRenderer,
        physicalDeviceUserDeclared: !!(report && report.device && report.device.physicalDeviceUserDeclared === true),
        physicalDeviceVerified: false
      },
      summary: {
        incidentCount: incidents.length,
        criticalCount: incidents.filter(item => item.severity === "critical").length,
        warningCount: incidents.filter(item => item.severity === "warning").length,
        evidenceGaps: evidenceGaps.length,
        proposedTasks: tasks.length,
        topPriority: tasks[0]?.priority || "none"
      },
      incidents,
      topIncidents,
      evidenceGaps,
      tasks
    };
  }

  function analyzeReportSingle(report) {
    return analyzeReport(report, []);
  }

  function validateTaskResult(event) {
    const evidence = event && event.evidence || {};
    const verification = evidence.verification && typeof evidence.verification === "object" ? evidence.verification : {};
    const passed = verification.passed === true || verification.testsPassed === true;
    const testName = text(verification.testName || verification.testSuite, 160);
    const commitSha = text(verification.commitSha || evidence.commitSha, 64);
    const artifact = text(verification.artifactUrl || evidence.artifactUrl || evidence.evidenceUrl, 500);
    const commitValid = /^[a-f0-9]{7,40}$/i.test(commitSha);
    const artifactValid = /^https:\/\//i.test(artifact);
    const verified = passed && !!testName && commitValid && artifactValid;
    return {
      verified,
      status: verified ? "verified" : "needs-verification",
      missing: [
        !passed ? "Prueba automática marcada como superada" : "",
        !testName ? "Nombre de prueba o suite" : "",
        !commitValid ? "SHA de commit válido" : "",
        !artifactValid ? "URL HTTPS de artefacto o evidencia exportable" : ""
      ].filter(Boolean),
      testName: testName || null,
      commitSha: commitValid ? commitSha : null,
      artifactUrl: artifact || null
    };
  }

  return Object.freeze({ VERSION, OWNERS, analyzeReport, analyzeReportSingle, validateTaskResult, sampleView });
});
