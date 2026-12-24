(function () {
  "use strict";
  const Core = window.ELSN_NPC_AGENT_CORE;
  const API = window.__ELSN_NPC_AGENT_SYSTEM__;
  const SPECIALIST_REPORT_URL = "https://raw.githubusercontent.com/bonillamarquezpablo-lab/Minimo-android/inspector-status/latest-agents.json";
  const DB_NAME = "elsn-game-session-reports";
  const DB_VERSION = 1;
  const STORE = "sessions";
  const $ = id => document.getElementById(id);
  let reports = [];
  let analysis = null;
  let specialistReport = null;
  let importedAutonomousTaskCount = 0;

  function text(value) { return String(value == null ? "" : value); }
  function fmt(value, digits) {
    return value === null || value === undefined || !Number.isFinite(Number(value))
      ? "—" : Number(value).toLocaleString("es-ES", { maximumFractionDigits: digits === undefined ? 1 : digits });
  }
  function label(status) {
    const labels = {
      "confirmado": "Repetido en varias sesiones",
      "probable": "Incidencia probable",
      "sin-datos-suficientes": "Faltan evidencias",
      "sin-incidencia-observada": "Sin incidencia observada",
      "evidencia-recogida": "Evidencias recogidas",
      "pendiente-recorrido-fisico": "Pendiente de recorrido físico",
      "pendiente-capturas-visuales": "Pendiente de capturas visuales",
      "evidence-found": "Evidencias encontradas",
      "issues-found": "Incidencias encontradas",
      "incomplete-evidence": "Evidencia incompleta",
      "passed-or-skipped": "Pruebas completadas u omitidas",
      "no-run-data": "Sin datos de ejecución",
      "evidence-collected-review-pending": "Evidencias recogidas · revisión pendiente",
      "insufficient-data": "Faltan evidencias"
    };
    return labels[status] || status || "Sin estado";
  }
  function make(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }
  function openReports() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "sessionId" });
      };
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) { db.close(); resolve([]); return; }
        const transaction = db.transaction(STORE, "readonly");
        const read = transaction.objectStore(STORE).getAll();
        read.onsuccess = () => {
          const values = Array.isArray(read.result) ? read.result : [];
          db.close();
          resolve(values.sort((a, b) => Date.parse(b.startedAt || "") - Date.parse(a.startedAt || "")));
        };
        read.onerror = () => { db.close(); reject(read.error || new Error("No se pudieron leer los informes.")); };
      };
      request.onerror = () => reject(request.error || new Error("IndexedDB no está disponible."));
      request.onblocked = () => reject(new Error("La base de informes está bloqueada por otra pestaña."));
    });
  }

  async function importSessionMemory() {
    if (!API || typeof API.getMemory !== "function" || typeof API.remember !== "function") return;
    const existing = await API.getMemory({ limit: 200 });
    const ids = new Set(existing.map(event => event.id));
    for (const report of reports.slice(0, 20)) {
      const id = "session-report:" + text(report.sessionId).slice(0, 120);
      if (ids.has(id)) continue;
      const latest = report.samples && report.samples.length ? report.samples[report.samples.length - 1] : null;
      await API.remember({
        id,
        source: "system",
        npcId: "Eira",
        roleId: "performance",
        domain: "performance",
        kind: "observation",
        status: report.status || "recorded",
        summary: "Informe de partida recibido: " + text(report.gameBuild || "versión desconocida") +
          " · " + Number(report.sampleCount || 0) + " muestras.",
        evidence: {
          sessionId: report.sessionId,
          startedAt: report.startedAt,
          finishedAt: report.finishedAt,
          gameBuild: report.gameBuild,
          sampleCount: report.sampleCount,
          latestFps: latest && latest.fps,
          latestP95Ms: latest && latest.frameTiming && latest.frameTiming.p95Ms,
          summary: report.summary || null,
          terrainObjectCandidates: report.finalWorldInspection?.terrainObjects?.items?.slice(0, 40) || [],
          terrainObjectAuditComplete: report.finalWorldInspection?.terrainObjects?.complete === true
        }
      });
      ids.add(id);
    }
  }

  async function loadSpecialistReport() {
    try {
      const response = await fetch(SPECIALIST_REPORT_URL, { cache: "no-store" });
      if (!response.ok) return null;
      const report = await response.json();
      if (!report || report.kind !== "autonomous-specialist-agent-report" ||
          !report.run || !report.run.id || !Array.isArray(report.agents) || !Array.isArray(report.tasks)) return null;
      return report;
    } catch (_) {
      return null;
    }
  }

  function stableTaskEvidenceHash(value) {
    const source = String(value == null ? "" : value);
    let hash = 2166136261;
    for (let index = 0; index < source.length; index++) {
      hash ^= source.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
  }

  async function importAutonomousTasks(report) {
    if (!report || !API || typeof API.submitTask !== "function" || typeof API.getMemory !== "function") return 0;
    const existing = await API.getMemory({ limit: 200 });
    const known = new Set(existing.map(event => event.id));
    const agents = API.listAgents();
    const ownerRoles = {
      "npc-performance": "performance",
      "npc-visual-quality": "water-coast",
      "npc-world-geometry": "terrain-structures",
      "npc-validation": "materials-lighting",
      "Eira": "performance",
      "Sól": "water-coast",
      "Ulf": "terrain-structures",
      "Týr": "materials-lighting"
    };
    let queued = 0;
    for (const task of report.tasks.slice(0, 40)) {
      if (!task || typeof task !== "object") continue;
      const taskKey = text(task.id).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 70);
      const evidenceKey = stableTaskEvidenceHash(text(task.evidence || "no-evidence"));
      const eventId = "autonomous-task:" + taskKey + ":" + evidenceKey;
      if (known.has(eventId)) continue;
      const roleId = ownerRoles[task.owner];
      const agent = agents.find(item => item.roleId === roleId);
      if (!agent) continue;
      const priority = ["P1", "P2", "P3"].includes(task.priority) ? task.priority : "P2";
      const goal = text(task.title || "Investigar incidencia del Inspector").slice(0, 600);
      const detail = [
        "Prioridad: " + priority,
        "Ejecución: " + text(report.run.url || report.run.id).slice(0, 300),
        "Evidencia: " + text(task.evidence || "No detallada").slice(0, 700),
        "Siguiente paso: " + text(task.nextAction || "Revisar la evidencia antes de proponer cambios.").slice(0, 700)
      ].join("\n");
      const acceptanceCriteria = Array.isArray(task.acceptanceCriteria) && task.acceptanceCriteria.length
        ? task.acceptanceCriteria.slice(0,6).map(value=>text(value).slice(0,260))
        : ["Reproducir la observación con el mismo build y entorno.", "Adjuntar mediciones antes/después.", "No declarar resuelto sin prueba y captura si afecta a lo visual."];
      const requiredEvidence = Array.isArray(task.requiredEvidence) && task.requiredEvidence.length
        ? task.requiredEvidence.slice(0,6).map(value=>text(value).slice(0,180))
        : ["Prueba automática", "SHA del cambio", "Artefacto o captura verificable"];
      const submitted = await API.submitTask(agent.id, {
        action: "investigate", goal, detail, priority,
        issueCode: task.id, sessionId: text(report.run.id), gameBuild: text(report.build),
        evidenceRefs: [text(report.run.url || report.run.id).slice(0,300)],
        acceptanceCriteria, requiredEvidence, verificationRequired: true
      });
      await API.remember({
        id: eventId,
        source: "system",
        npcId: agent.npcId,
        roleId: agent.roleId,
        domain: agent.domain,
        kind: "diagnosis",
        status: "queued",
        summary: goal,
        evidence: {
          runId: text(report.run.id),
          taskId: text(task.id),
          priority,
          evidence: text(task.evidence || "").slice(0, 700),
          nextAction: text(task.nextAction || "").slice(0, 700),
          acceptanceCriteria, requiredEvidence,
          verificationRequired: true,
          queuedTaskId: submitted && submitted.task ? submitted.task.id : null,
          bridgeStatus: submitted && submitted.bridgeStatus || "unknown"
        }
      });
      known.add(eventId);
      queued++;
    }
    return queued;
  }

  function renderAutonomousTasks(report) {
    const host = $("npcAgentsTasks");
    host.replaceChildren();
    if (!report) {
      host.appendChild(make("p", "live-diagnostic-note", "No hay un informe automático publicado todavía. Ejecuta una inspección desde GitHub Actions o el Inspector."));
      return;
    }
    const meta = make("p", "live-diagnostic-note",
      "Ejecución " + text(report.run.id) + " · " +
      Number(report.tasks.length) + " tareas detectadas · " +
      text(report.generatedAt || report.run.commit || "fecha no disponible"));
    host.appendChild(meta);
    for (const task of report.tasks.slice(0, 24)) {
      const article = make("article", "panel");
      const priority = ["P1", "P2", "P3"].includes(task.priority) ? task.priority : "P2";
      const heading = make("strong", "", priority + " · " + text(task.title || "Tarea sin título"));
      const owner = make("p", "live-diagnostic-note", "Asignada a: " + text(task.owner || "pendiente"));
      const evidence = make("p", "", "Evidencia: " + text(task.evidence || "No detallada").slice(0, 700));
      const next = make("p", "live-diagnostic-note", "Siguiente paso: " + text(task.nextAction || "Revisar evidencia."));
      const completion = make("p", "live-diagnostic-note",
        "Cierre verificable: " + (Array.isArray(task.acceptanceCriteria) && task.acceptanceCriteria.length
          ? task.acceptanceCriteria.slice(0,3).map(text).join(" · ")
          : "prueba reproducible, SHA y artefacto verificable"));
      const status = make("p", "live-diagnostic-note",
        "Estado comunicado: " + text(task.status || "propuesto") + " · no se considera resuelta sin prueba, commit y artefacto.");
      article.append(heading, owner, evidence, next, completion, status);
      host.appendChild(article);
    }
    if (!report.tasks.length) host.appendChild(make("p", "live-diagnostic-note", "La última inspección no ha generado tareas pendientes."));
  }

  function renderSpecialists() {
    const host = $("npcAgentsSpecialists");
    host.replaceChildren();
    const ownerByRole = {
      performance: "npc-performance",
      "water-coast": "npc-visual-quality",
      "terrain-structures": "npc-world-geometry",
      "materials-lighting": "npc-validation",
      "asset-loading": "npc-performance"
    };
    for (const specialist of analysis.specialists) {
      const article = make("article", "chart-card");
      const heading = make("div", "chart-card-head");
      const title = make("h3", "", specialist.name + " · " + (Core.SPECIALISTS.find(item => item.name === specialist.name)?.roleName || specialist.roleId));
      const owner = ownerByRole[specialist.roleId];
      const labAgent = specialistReport?.agents?.find(item => item.id === owner) || null;
      const assignedTasks = (specialistReport?.tasks || []).filter(task => task.owner === owner);
      const status = make("span", "step-label", label(labAgent?.status || specialist.status));
      heading.append(title, status);
      const summaryText = labAgent
        ? "Inspección automática: " + labAgent.findings.length + " observaciones · " + assignedTasks.length + " tareas asignadas. " +
          labAgent.findings.slice(0, 3).map(item => text(item.message || item.metric || item.phase || "Observación")).join(" · ")
        : specialist.summary;
      const summary = make("p", "live-diagnostic-note", summaryText);
      const evidenceData = labAgent
        ? { scope: labAgent.scope, findings: labAgent.findings, assignedTasks }
        : specialist.evidence;
      const evidence = make("pre", "npc-agent-evidence", JSON.stringify(evidenceData, null, 2));
      article.append(heading, summary, evidence);
      host.appendChild(article);
    }
  }

  function downloadJson(payload, filename) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderReports() {
    const host = $("npcAgentsReports");
    host.replaceChildren();
    for (const report of reports.slice(0, 12)) {
      const item = make("article", "panel");
      const start = report.startedAt ? new Date(report.startedAt).toLocaleString("es-ES") : "Fecha no disponible";
      const heading = make("strong", "", start + " · " + text(report.gameBuild || "versión desconocida"));
      const meta = make("p", "live-diagnostic-note",
        Number(report.sampleCount || 0) + " lecturas · " +
        (report.status === "active" ? "sesión abierta" : report.status === "interrupted" ? "sesión interrumpida" : "sesión finalizada") +
        " · " + text(report.sessionId).slice(0, 12));
      const last = report.samples && report.samples.length ? report.samples[report.samples.length - 1] : null;
      const summary = report.summary || {};
      const fps = summary.fps || {};
      const frame = summary.frameTimeMs || {};
      const world = report.finalWorldInspection || {};
      const terrain = world.terrainObjects || {};
      const metrics = make("p", "", "FPS medio: " + fmt(fps.average, 1) +
        " · mínimo: " + fmt(fps.minimum, 0) +
        " · p95 mediano: " + fmt(frame.p95Median, 2) + " ms" +
        " · peor p95: " + fmt(frame.worstP95, 2) + " ms" +
        " · último FPS: " + fmt(last && last.fps, 0));
      const anomalies = Array.isArray(report.anomalies) ? report.anomalies : [];
      const runtimeErrors = Array.isArray(report.runtimeErrors) ? report.runtimeErrors : [];
      const incidentLine = make("p", "live-diagnostic-note",
        "Tirones agrupados: " + anomalies.length +
        " · graves: " + fmt(summary.criticalAnomalyEvents, 0) +
        " · errores de ejecución/recursos: " + runtimeErrors.length +
        " · muestreo: " + fmt(report.sampleIntervalMs, 0) + " ms");
      const incidentList = make("div", "npc-report-incidents");
      for (const event of anomalies.slice(-8).reverse()) {
        const start = event.startedAt ? new Date(event.startedAt).toLocaleTimeString("es-ES") : "Hora desconocida";
        const end = event.lastSeenAt && event.lastSeenAt !== event.startedAt
          ? "–" + new Date(event.lastSeenAt).toLocaleTimeString("es-ES") : "";
        const position = event.playerPosition || event.lastPlayerPosition;
        const coordinates = position
          ? " · XYZ " + fmt(position.x, 1) + ", " + fmt(position.y, 1) + ", " + fmt(position.z, 1)
          : "";
        const line = (event.severity === "critical" ? "GRAVE" : "TIRÓN") + " · " + start + end +
          " · FPS mínimo " + fmt(event.minimumFps, 0) +
          " · p95 " + fmt(event.peakP95Ms, 1) + " ms" +
          " · p99 " + fmt(event.peakP99Ms, 1) + " ms" +
          " · " + fmt(event.observations, 0) + " lecturas" + coordinates;
        incidentList.appendChild(make("p", "live-diagnostic-note", line));
      }
      if (!anomalies.length) incidentList.appendChild(make("p", "live-diagnostic-note", "No se detectaron tirones por encima de los umbrales de esta sesión."));
      const recentErrors = runtimeErrors.slice(-4).reverse();
      const errorList = make("div", "npc-report-incidents");
      for (const error of recentErrors) {
        const when = error.capturedAt ? new Date(error.capturedAt).toLocaleTimeString("es-ES") : "Hora desconocida";
        errorList.appendChild(make("p", "live-diagnostic-note",
          "ERROR · " + when + " · " + text(error.kind) + " · " + text(error.message) +
          (error.resourcePath ? " · " + text(error.resourcePath) : "")));
      }
      if (!recentErrors.length) errorList.appendChild(make("p", "live-diagnostic-note", "No se registraron errores JavaScript ni fallos de carga durante la sesión."));
      const diagnosis = make("p", "live-diagnostic-note",
        "Cuello de botella orientativo: " + text(summary.probableBottleneck || "sin atribución") +
        " · CPU mundo: " + fmt(summary.cpu && summary.cpu.worldUpdateMedianMs, 2) + " ms" +
        " · CPU render: " + fmt(summary.cpu && summary.cpu.renderPreparationMedianMs, 2) + " ms" +
        " · GPU: " + fmt(summary.gpu && summary.gpu.frameMedianMs, 2) + " ms" +
        " · heap JS: " + fmt(summary.memory && summary.memory.jsHeapUsedMedianMB, 1) + " MB" +
        " · mallas activas: " + fmt(summary.sceneTimings && summary.sceneTimings.activeMeshesEvaluationMedianMs, 2) + " ms" +
        " · render targets: " + fmt(summary.sceneTimings && summary.sceneTimings.renderTargetsMedianMs, 2) + " ms");
      const terrainLine = make("p", "live-diagnostic-note",
        "Objetos bajo terreno: " + fmt(terrain.candidateCount, 0) +
        " · completamente enterrados: " + fmt(terrain.fullyBuriedCount, 0) +
        " · con intersección: " + fmt(terrain.penetratingCount, 0) +
        " · auditoría completa: " + (terrain.complete === true ? "sí" : terrain.complete === false ? "no" : "sin captura"));
      const actions = make("div", "npc-report-actions");
      const save = make("button", "small-button", "Guardar informe JSON");
      save.type = "button";
      const safeId = text(report.sessionId, 64).replace(/[^a-z0-9_-]/gi, "") || "sin-id";
      save.addEventListener("click", () => downloadJson(report, "el-sin-nombre-partida-" + safeId + ".json"));
      actions.appendChild(save);
      const details = make("details", "technical");
      const summaryLabel = make("summary", "", "Ver informe técnico y coordenadas");
      const worstSamples = (Array.isArray(report.samples) ? report.samples : [])
        .slice()
        .sort((a, b) => Number(b.frameTiming && b.frameTiming.p95Ms || 0) - Number(a.frameTiming && a.frameTiming.p95Ms || 0))
        .slice(0, 12);
      const evidence = {
        sessionId: report.sessionId, startedAt: report.startedAt, finishedAt: report.finishedAt,
        gameBuild: report.gameBuild, status: report.status, summary,
        sampleIntervalMs: report.sampleIntervalMs,
        device: report.device || null,
        anomalyEvents: anomalies,
        runtimeErrors,
        longTasks: report.longTasks || [],
        deviceEvents: report.deviceEvents || [],
        worstSamples,
        scene: world.scene || null,
        terrain: world.terrain || null,
        terrainObjects: (terrain.items || []).slice(0, 100),
        structures: world.structureAudit || null,
        worldInspectionError: world.error || null
      };
      const pre = make("pre", "npc-agent-evidence", JSON.stringify(evidence, null, 2));
      details.append(summaryLabel, pre);
      item.append(heading, meta, metrics, incidentLine, incidentList, diagnosis, terrainLine, errorList, actions, details);
      host.appendChild(item);
    }
    if (!reports.length) host.appendChild(make("p", "live-diagnostic-note", "Todavía no hay informes de partidas guardados en este navegador."));
  }

  function renderMemory(events) {
    const host = $("npcAgentsMemory");
    host.replaceChildren();
    for (const event of events.slice(0, 8)) {
      const item = make("li", "", new Date(event.createdAt).toLocaleString("es-ES") + " · " + event.summary);
      host.appendChild(item);
    }
    if (!events.length) host.appendChild(make("li", "", "Aún no hay observaciones guardadas en la memoria de los especialistas."));
  }

  async function refresh() {
    $("npcAgentsRefresh").disabled = true;
    $("npcAgentsStatus").textContent = "Leyendo informes locales y memoria de especialistas…";
    try {
      reports = await openReports();
      analysis = Core.analyzeSessionReports(reports);
      if (API && API.ready) await API.ready;
      specialistReport = await loadSpecialistReport();
      importedAutonomousTaskCount = await importAutonomousTasks(specialistReport);
      await importSessionMemory();
      const memory = API && API.getMemory ? await API.getMemory({ limit: 100 }) : [];
      const snapshot = API && API.getSnapshot ? await API.getSnapshot() : null;
      renderSpecialists();
      renderReports();
      renderAutonomousTasks(specialistReport);
      renderMemory(memory);
      $("npcAgentsSessionCount").textContent = String(reports.length);
      $("npcAgentsSampleCount").textContent = String(reports.reduce((sum, report) => sum + Number(report.sampleCount || 0), 0));
      $("npcAgentsStatus").textContent = "Memoria persistente: " + (snapshot && snapshot.persistentMemory ? "activa" : "no disponible") +
        " · Tareas nuevas asignadas: " + importedAutonomousTaskCount +
        " · Pendientes: " + (snapshot ? snapshot.pendingExternalTasks : "—") +
        " · Puente de IA externo: " + (snapshot ? snapshot.bridge.status : "no disponible");
    } catch (error) {
      $("npcAgentsStatus").textContent = "No se pudieron actualizar los informes: " + text(error && error.message || error);
    } finally {
      $("npcAgentsRefresh").disabled = false;
    }
  }

  $("npcAgentsRefresh").addEventListener("click", refresh);
  $("npcAgentsExport").addEventListener("click", () => {
    const payload = { reports, analysis, specialistReport, memory: null, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "el-sin-nombre-informes-npc-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json";
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  refresh();
})();