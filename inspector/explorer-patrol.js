(() => {
  'use strict';
  const RAW = 'https://raw.githubusercontent.com/bonillamarquezpablo-lab/Minimo-android/inspector-status';
  const REPORT_URL = RAW + '/inspector/data/explorer-patrol/latest.json';
  const WORKFLOW_URL = 'https://github.com/bonillamarquezpablo-lab/Minimo-android/actions/workflows/explorer-patrol.yml';
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));
  const fmt = (value, digits = 2, unit = '') => {
    if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return 'No medido';
    return Number(value).toLocaleString('es-ES', { maximumFractionDigits: digits }) + unit;
  };
  const labels = {
    wetSteps: ['Pisadas húmedas', '', 0],
    waterParticlesEmitted: ['Salpicaduras emitidas', '', 0],
    activeSplashParticles: ['Salpicaduras vivas', '', 0],
    maxShoreStepMeters: ['Separación vertical terreno/agua (diagnóstico)', ' m', 3],
    grassInstances: ['Matas/instancias de hierba', '', 0],
    grassBatches: ['Lotes de hierba', '', 0],
    grassTargetFillPct: ['Objetivo de colocación alcanzado', '%', 1],
    grassUnderTargetIslands: ['Islas por debajo del objetivo', '', 0],
    grassTargetShortfall: ['Matas pendientes frente al objetivo', '', 0],
    drawCalls: ['Draw calls', '', 0],
    worldUpdateMs: ['Actualización del mundo (CI)', ' ms', 2],
    renderCpuMs: ['Preparación del render (CI)', ' ms', 2],
    frameTimeP95Ms: ['Frame time p95 (SwiftShader)', ' ms', 2],
    structuresMeasured: ['Estructuras con medida', '', 0],
    inventoryCount: ['Objetos de inventario', '', 0],
    movementSupported: ['API de rutas físicas', '', 0]
  };
  function severityLabel(severity) {
    if (severity === 'critical') return 'Fallo detectado';
    if (severity === 'warning') return 'Aviso';
    if (severity === 'ok') return 'Comprobado';
    return 'Datos incompletos';
  }
  function grassCoverageHtml(agent) {
    const rows = Array.isArray(agent.readings?.perIslandGrass) ? agent.readings.perIslandGrass : [];
    if (!rows.length) return '';
    return '<details class="patrol-pending"><summary>Detalle de hierba por isla (' + rows.length + ')</summary><ul>' +
      rows.map(row => {
        const name = esc(row.name || ('Isla ' + (Number(row.islandIndex) + 1)));
        const coverage = fmt(row.fillPct, 1, '%');
        const placed = fmt(row.instances, 0);
        const target = fmt(row.target, 0);
        const shortfall = row.shortfall > 0 ? ' · faltan ' + fmt(row.shortfall, 0) : '';
        const grid = row.gridPct == null ? '' : ' · ocupación de celdas ' + fmt(row.gridPct, 1, '%');
        const labels = {safeRadius:'fuera del radio útil',shorelineMargin:'margen de costa',elevationRange:'altura fuera de rango',shorelineSample:'muestra de borde/costa',terrainSlope:'pendiente del terreno',deformedSlope:'pendiente deformada',occupiedCell:'celda ya ocupada',minSpacing:'separación mínima',treeClearance:'margen de árbol',rockClearance:'margen de roca',worldColliderClearance:'colisión del mundo',trailClearance:'camino',settlementClearance:'asentamiento',outsideCandidateCircle:'fuera del círculo de muestreo'};
        const causes = Object.entries(row.placementDiagnostics?.rejectionCounts || {})
          .filter(([, count]) => Number(count) > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const causeText = causes.length ? ' · rechazos: ' + causes.map(([key, count]) => (labels[key] || key) + ' ' + fmt(count, 0)).join(', ') : '';
        const attempts = row.placementDiagnostics?.attemptLimitReached ? ' · límite de intentos alcanzado' : '';
        return '<li><strong>' + name + '</strong>: ' + placed + ' / ' + target + ' matas (' + coverage + ')' + shortfall + grid + causeText + attempts + '</li>';
      }).join('') + '</ul></details>';
  }
  function readingsHtml(agent) {
    const rows = Object.entries(agent.readings || {}).filter(([key, value]) =>
      Object.prototype.hasOwnProperty.call(labels, key) && !Array.isArray(value) && value !== undefined
    );
    if (!rows.length) return '<p class="patrol-muted">No hay lecturas numéricas disponibles.</p>';
    return '<dl class="patrol-readings">' + rows.map(([key, value]) => {
      const [label, unit, digits] = labels[key];
      const rendered = typeof value === 'boolean' ? (value ? 'Sí' : 'No') : fmt(value, digits, unit);
      return '<div><dt>' + esc(label) + '</dt><dd>' + esc(rendered) + '</dd></div>';
    }).join('') + '</dl>';
  }
  function renderAgent(agent) {
    const issues = Array.isArray(agent.issues) ? agent.issues : [];
    const missing = Array.isArray(agent.missing) ? agent.missing : [];
    const notes = Array.isArray(agent.notes) ? agent.notes : [];
    const issueHtml = issues.length
      ? '<ul class="patrol-issues">' + issues.map((issue, index) => {
          const copyText = [agent.name + ' · ' + issue.title, issue.detail, issue.islandIndex == null ? '' : 'Isla: ' + (Number(issue.islandIndex) + 1)].filter(Boolean).join('\n');
          return '<li class="patrol-issue patrol-' + esc(issue.severity || 'warning') + '"><div><strong>' + esc(issue.title) + '</strong><p>' + esc(issue.detail) + '</p></div><button class="patrol-copy" type="button" data-copy="' + esc(copyText) + '">Copiar fallo</button></li>';
        }).join('') + '</ul>'
      : '<p class="patrol-muted">No hay fallos confirmados con los sensores disponibles.</p>';
    const missingHtml = missing.length
      ? '<details class="patrol-pending"><summary>Pendiente de medir (' + missing.length + ')</summary><ul>' + missing.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></details>'
      : '';
    const notesHtml = notes.length ? '<ul class="patrol-muted">' + notes.map(note => '<li>' + esc(note) + '</li>').join('') + '</ul>' : '';
    const state = agent.severity || 'unknown';
    return '<article class="patrol-agent patrol-state-' + esc(state) + '">' +
      '<div class="patrol-agent-head"><div><span class="patrol-agent-name">' + esc(agent.name) + '</span><span class="patrol-agent-role">' + esc(agent.specialization || '') + '</span></div>' +
      '<span class="patrol-severity ' + esc(state) + '">' + esc(severityLabel(state)) + '</span></div>' +
      '<p class="patrol-agent-summary">' + esc(agent.summary || '') + '</p>' +
      readingsHtml(agent) + grassCoverageHtml(agent) + issueHtml + notesHtml + missingHtml + '</article>';
  }
  function render(report) {
    const status = report.verdict || 'unknown';
    const names = { passed: 'Observación completada', partial: 'Observación parcial', 'issues-found': 'Incidencias detectadas', failed: 'Ejecución fallida', 'not-run': 'Pendiente' };
    $('patrolState').textContent = names[status] || 'Estado desconocido';
    $('patrolState').className = 'patrol-overall-state ' + (status === 'issues-found' || status === 'failed' ? 'critical' : status === 'passed' ? 'ok' : 'warning');
    const world = report.world || {};
    const observed = world.observedIslands ?? world.visitedIslands ?? 0;
    const physicalRoutes = Array.isArray(world.physicalRoutes) ? world.physicalRoutes : [];
    const completedRoutes = physicalRoutes.filter(route => route.status === 'complete').length;
    const physicalRoute = ' · rutas físicas NPC ' + completedRoutes + '/' + (world.expectedIslands ?? 13);
    $('patrolMeta').textContent = 'Informe: ' + (report.finishedAt ? new Date(report.finishedAt).toLocaleString('es-ES') : 'sin finalizar') +
      ' · ' + observed + '/' + (world.expectedIslands ?? 13) + ' puntos de cámara observados' + physicalRoute +
      (report.build ? ' · versión ' + report.build : '');
    $('patrolRenderer').textContent = report.renderer || 'Entorno no declarado';
    const limitations = Array.isArray(report.limitations) ? report.limitations.slice() : [];
    if (world.physicalRouteComplete !== true) limitations.push('No se han completado todas las rutas físicas de NPCs en las islas.');
    $('patrolCaveat').textContent = limitations.join(' ');
    $('patrolAgents').innerHTML = (report.agents || []).map(renderAgent).join('') ||
      '<div class="patrol-empty">La ejecución todavía no ha publicado agentes.</div>';
    $('patrolReportJson').textContent = JSON.stringify(report, null, 2);
    $('patrolUpdated').textContent = 'Última lectura: ' + new Date().toLocaleTimeString('es-ES');
    $('patrolAgents').querySelectorAll('[data-copy]').forEach(button => button.addEventListener('click', async () => {
      const text = button.getAttribute('data-copy') || '';
      try {
        await navigator.clipboard.writeText(text);
      } catch (_) {
        const area = document.createElement('textarea');
        area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
        document.body.appendChild(area); area.select();
        try { document.execCommand('copy'); } catch (_) {}
        area.remove();
      }
      const previous = button.textContent;
      button.textContent = 'Copiado';
      setTimeout(() => { button.textContent = previous; }, 1300);
    }));
  }
  let busy = false;
  async function load() {
    if (busy) return;
    busy = true;
    $('patrolRefresh').disabled = true;
    try {
      const response = await fetch(REPORT_URL + '?t=' + Date.now(), { cache: 'no-store' });
      if (!response.ok) throw new Error('Todavía no hay informe publicado (HTTP ' + response.status + ').');
      const report = await response.json();
      render(report);
    } catch (error) {
      $('patrolState').textContent = 'Sin informe disponible';
      $('patrolState').className = 'patrol-overall-state warning';
      $('patrolMeta').textContent = error.message;
      $('patrolAgents').innerHTML = '<div class="patrol-empty">La primera observación aparecerá aquí cuando termine una ejecución de GitHub Actions.</div>';
    } finally {
      busy = false;
      $('patrolRefresh').disabled = false;
    }
  }
  $('patrolRefresh').addEventListener('click', load);
  $('patrolRunWorkflow').addEventListener('click', () => window.open(WORKFLOW_URL, '_blank', 'noopener'));
  load();
  setInterval(() => { if (document.visibilityState === 'visible') load(); }, 120000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
})();
