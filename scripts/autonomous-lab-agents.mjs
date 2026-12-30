#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.resolve('artifacts/autonomous-agents');

function readJson(relativePath) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
  } catch {
    return null;
  }
}

function countArray(value) {
  if (Array.isArray(value)) return value.length;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function getNumberDeep(source, aliases, depth = 0) {
  if (!source || typeof source !== 'object' || depth > 8) return null;
  for (const [key, value] of Object.entries(source)) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (aliases.includes(normalized) && typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }
  for (const value of Object.values(source)) {
    const found = getNumberDeep(value, aliases, depth + 1);
    if (found !== null) return found;
  }
  return null;
}

function hasValue(value) {
  return value !== null && value !== undefined && value !== '';
}

export function analyzeEvidence(evidence = {}) {
  const unified = evidence.unified || null;
  const results = unified?.results || {};
  const phases = Array.isArray(unified?.phases) ? unified.phases : [];
  const normalizedPhaseStatus = row => String(row?.status || '').toLowerCase();
  const failedPhases = phases.filter(row => ['failed', 'failure', 'error', 'timed_out', 'cancelled'].includes(normalizedPhaseStatus(row)));
  const skippedPhases = phases.filter(row => normalizedPhaseStatus(row) === 'skipped');
  const passedPhases = phases.filter(row => normalizedPhaseStatus(row) === 'passed');
  const unknownPhases = phases.filter(row => !['passed', 'skipped', 'failed', 'failure', 'error', 'timed_out', 'cancelled'].includes(normalizedPhaseStatus(row)));

  const player = evidence.player || null;
  const texture = evidence.texture || null;
  const grounding = evidence.grounding || null;
  const coastal = evidence.coastal || null;
  const custom = evidence.custom || null;
  const beforeAfter = evidence.beforeAfter || null;
  const fauna = evidence.fauna || results.fauna || null;
  const npcVisuals = evidence.npcs || player?.npcVisualDiagnostics || player?.visualActorAcceptance?.npcVisualDiagnostics || null;
  const actorVisual = player?.visualActorAcceptance?.before || player?.visualActorsBefore || null;
  const playerClub = actorVisual?.playerClub || null;
  const clubAnchorInvalid = !!playerClub && (
    playerClub.holderParentIsModelPivot !== true ||
    (Number.isFinite(Number(playerClub.holderHandDistance)) && Number(playerClub.holderHandDistance) >= 1.5)
  );
  const faunaFailures = Array.isArray(fauna?.failures) ? fauna.failures : [];
  const invalidFaunaRasters = faunaFailures.filter(row => row && (row.code === 'fauna-raster-silhouette-invalid' || row.code === 'gull-flight-translation-stalled' || row.code === 'fauna-animation-continuity-failed'));
  const nearbyActors = (values, maxDistanceMeters = 115) => (Array.isArray(values) ? values : []).filter(actor => Number.isFinite(Number(actor?.distanceToPlayer)) && Number(actor.distanceToPlayer) <= maxDistanceMeters);
  const hasWarriorRoster = Array.isArray(npcVisuals?.warriors);
  const hasCivilianRoster = Array.isArray(npcVisuals?.civilians);
  const hasHostileRoster = Array.isArray(npcVisuals?.hostileEntities);
  const missingNpcRosters = [
    ...(!hasWarriorRoster ? ['warriors'] : []),
    ...(!hasCivilianRoster ? ['civilians'] : []),
    ...(!hasHostileRoster ? ['hostileEntities'] : [])
  ];
  const allWarriors = hasWarriorRoster ? npcVisuals.warriors : [];
  const allCivilians = hasCivilianRoster ? npcVisuals.civilians : [];
  const allHostileWarriors = hasHostileRoster ? npcVisuals.hostileEntities : [];
  const unrenderableWarriors = allWarriors.filter(actor => actor.renderable !== true);
  const unrenderableCivilians = allCivilians.filter(actor => actor.renderable !== true);
  const unrenderableHostileWarriors = allHostileWarriors.filter(actor => actor.renderable !== true);
  const nearbyWarriors = nearbyActors(allWarriors, 115);
  // Match index.html:updateNpcShadowLod civilian hide radius (90 m); the generic
  // warrior radius is wider and would mislabel intentionally culled civilians.
  const nearbyCivilians = nearbyActors(allCivilians, 90);
  const invisibleWarriors = nearbyWarriors.filter(actor => actor.visualPresent !== true);
  const invisibleCivilians = nearbyCivilians.filter(actor => actor.visualPresent !== true);
  const visibleGlbWarriors = nearbyWarriors.filter(actor => actor.realModelVisible === true);

  const afterPerformance = beforeAfter?.builds?.after?.performance || null;
  const beforePerformance = beforeAfter?.builds?.before?.performance || null;
  const afterFps = getNumberDeep(afterPerformance, ['averagefps', 'avgfps', 'medianfps', 'fps']);
  const beforeFps = getNumberDeep(beforePerformance, ['averagefps', 'avgfps', 'medianfps', 'fps']);
  const afterP95 = getNumberDeep(afterPerformance, ['p95frametime', 'p95frametimems', 'frametimep95ms', 'p95ms', 'framep95ms']);
  const pendingTextures = countArray(texture?.readiness?.pendingTextures)
    ?? countArray(custom?.readiness?.pendingTextures);
  const captures = countArray(custom?.shots?.captured) ?? countArray(custom?.captures);
  const structureCount = countArray(custom?.structures);
  const groundingVerdict = grounding?.verdict ?? null;
  const normalizedFiles = Array.isArray(evidence.files) ? evidence.files.map(file => String(file).replace(/^artifacts\//, '')) : [];
  const contactSheet = normalizedFiles.includes('custom-scene-captures/contact-sheet.png') || normalizedFiles.includes('artifacts/custom-scene-captures/contact-sheet.png');
  const coastalCaptureCount = countArray(coastal?.captureCount) ?? countArray(coastal?.captures);

  const agents = [];

  // NPC 01 — Performance specialist.
  const performanceFindings = [];
  if (afterPerformance && afterFps === null) {
    performanceFindings.push({ status: 'unusable-or-unknown', metric: 'afterFps', value: null, evidence: 'Hrafn performance object exists but contains no recognized finite FPS field.' });
  }
  if (afterFps !== null) {
    performanceFindings.push({
      status: 'measured',
      metric: 'afterFps',
      value: afterFps,
      unit: 'fps',
      evidence: 'Hrafn before/after report'
    });
  }
  if (beforeFps !== null && afterFps !== null) {
    const deltaPercent = beforeFps === 0 ? null : Number((((afterFps - beforeFps) / beforeFps) * 100).toFixed(2));
    performanceFindings.push({
      status: 'compared',
      metric: 'fpsDeltaPercent',
      value: deltaPercent,
      unit: '%',
      evidence: 'Same-run before/after comparison'
    });
    if (deltaPercent !== null && deltaPercent <= -5) {
      performanceFindings.push({
        status: 'regression-candidate',
        severity: 'high',
        message: 'The candidate FPS is at least 5% below its baseline; isolate the cause before changing quality or removing features.'
      });
    }
  }
  if (afterP95 !== null) {
    performanceFindings.push({
      status: 'measured',
      metric: 'frameTimeP95',
      value: afterP95,
      unit: 'ms',
      evidence: 'Hrafn performance report'
    });
  }
  agents.push({
    id: 'npc-performance',
    role: 'Especialista de rendimiento',
    scope: ['FPS', 'frame time', 'CPU/JavaScript', 'GPU when available', 'draw calls', 'startup'],
    status: performanceFindings.length ? 'evidence-found' : 'insufficient-data',
    findings: performanceFindings,
    guardrail: 'Never recommend lowering visual quality or removing gameplay systems as a first-line fix.'
  });

  // NPC 02 — Visual quality specialist. Captures are evidence, not an automatic quality verdict.
  const visualFindings = [];
  if (captures !== null) visualFindings.push({ metric: 'sceneCaptures', value: captures, unit: 'captures' });
  if (coastalCaptureCount !== null) {
    visualFindings.push({ metric: 'coastalCaptures', value: coastalCaptureCount, unit: 'captures' });
  }
  if (contactSheet) visualFindings.push({ metric: 'sceneContactSheet', value: 'available', unit: 'artifact' });
  if (fauna) {
    visualFindings.push({ metric: 'faunaVerdict', value: fauna.verdict || 'unknown', unit: 'verdict' });
    visualFindings.push({ metric: 'faunaActors', value: countArray(fauna.animalCount) ?? countArray(fauna.animals) ?? null, unit: 'actors' });
    visualFindings.push({ metric: 'faunaViews', value: countArray(fauna.captureCount) ?? countArray(fauna.captures) ?? null, unit: 'views' });
  }
  for (const row of invalidFaunaRasters) {
    visualFindings.push({
      status: 'confirmed-raster-failure', severity: 'critical', metric: 'faunaRaster',
      animal: row.animal || null, angle: row.angle || null,
      imageIntegrity: row.imageIntegrity || null,
      diagnosticImage: row.diagnosticImage || null,
      evidence: 'artifacts/fauna-visual-captures/' + String(row.diagnosticImage || ((row.animal || 'animal') + '-' + (row.angle || 'view') + '-rejected.png'))
    });
  }
  if (faunaFailures.length) {
    visualFindings.push({ status: 'release-blocker', severity: 'critical', metric: 'faunaAcceptanceFailures', value: faunaFailures.length, unit: 'failures', message: 'La aceptación de fauna contiene fallos concretos; no se puede declarar que los animales aparezcan correctamente solo porque sus rigs estén cargados.' });
  }
  if (clubAnchorInvalid) visualFindings.push({
    status: 'confirmed-character-attachment-failure', severity: 'warning', metric: 'playerClubAnchor',
    value: playerClub.holderHandDistance ?? null, unit: 'meters',
    message: 'El arma del jugador no conserva el anclaje validado a la mano.'
  });
  if (npcVisuals) {
    if (hasWarriorRoster) {
      visualFindings.push({ metric: 'warriorRoster', value: allWarriors.length, unit: 'actors' });
      visualFindings.push({ metric: 'nearbyGlbWarriorsVisible', value: visibleGlbWarriors.length, unit: 'warriors' });
      visualFindings.push({ metric: 'nearbyWarriorsWithoutBody', value: invisibleWarriors.length, unit: 'warriors' });
    }
    if (hasCivilianRoster) {
      visualFindings.push({ metric: 'civilianRoster', value: allCivilians.length, unit: 'actors' });
      visualFindings.push({ metric: 'nearbyCiviliansWithoutBody', value: invisibleCivilians.length, unit: 'civilians' });
    }
    if (hasHostileRoster) visualFindings.push({ metric: 'hostileWarriorRoster', value: allHostileWarriors.length, unit: 'actors' });
    if (missingNpcRosters.length) visualFindings.push({
      status: 'visual-evidence-incomplete',
      missingRosters: missingNpcRosters,
      message: 'El inventario NPC no contiene todas las listas; las listas ausentes permanecen sin medir y no se interpretan como cero.'
    });
    if (unrenderableWarriors.length || unrenderableCivilians.length || unrenderableHostileWarriors.length) visualFindings.push({
      status: 'confirmed-full-roster-visibility-failure', severity: 'critical', metric: 'unrenderableCharacterRoster',
      value: unrenderableWarriors.length + unrenderableCivilians.length + unrenderableHostileWarriors.length,
      actors: [...unrenderableWarriors, ...unrenderableCivilians, ...unrenderableHostileWarriors].slice(0, 30).map(actor => ({ name: actor.name, role: actor.role, modelType: actor.modelType, rootHierarchy: actor.rootHierarchy, modelHierarchy: actor.modelHierarchy }))
    });
  }
  if (!fauna && !npcVisuals) visualFindings.push({
    status: 'visual-evidence-missing',
    message: 'No se ha conectado al análisis el manifiesto visual de fauna ni el inventario bajo demanda de guerreros.'
  });
  if (!faunaFailures.length && !invisibleWarriors.length && !invisibleCivilians.length && !unrenderableWarriors.length && !unrenderableCivilians.length && !unrenderableHostileWarriors.length) visualFindings.push({
    status: 'visual-judgement-pending',
    message: 'La ausencia de fallos automáticos no equivale por sí sola a una revisión visual humana; se conservan las imágenes y sus métricas de raster para comprobarlas.'
  });
  agents.push({
    id: 'npc-visual-quality',
    role: 'Especialista de calidad visual',
    scope: ['water', 'foam', 'lighting', 'shadows', 'materials', 'textures', 'composition', 'visual regressions'],
    status: faunaFailures.length || invisibleWarriors.length || invisibleCivilians.length || unrenderableWarriors.length || unrenderableCivilians.length || unrenderableHostileWarriors.length ? 'issues-found' : (visualFindings.some(item => item.metric) ? 'evidence-collected-review-pending' : 'insufficient-data'),
    findings: visualFindings,
    guardrail: 'Do not change the art direction, materials, resolution or effects based only on a pixel-difference score.'
  });

  // NPC 03 — World geometry specialist.
  const geometryFindings = [];
  if (hasValue(groundingVerdict)) {
    geometryFindings.push({ metric: 'groundingVerdict', value: groundingVerdict, unit: 'verdict' });
  }
  if (structureCount !== null) geometryFindings.push({ metric: 'structuralCandidates', value: structureCount, unit: 'objects' });
  const groundingErrors = grounding?.summary?.errors ?? grounding?.errors ?? null;
  if (typeof groundingErrors === 'number' && groundingErrors > 0) {
    geometryFindings.push({ status: 'issue-candidate', metric: 'groundingErrors', value: groundingErrors, unit: 'errors' });
  }
  if (groundingVerdict && !['grounded', 'pass', 'passed', 'ok'].includes(String(groundingVerdict).toLowerCase())) {
    geometryFindings.push({
      status: 'issue-candidate',
      message: 'The grounding audit did not return a clean verdict. Inspect the exact objects and coordinates before proposing a repair.'
    });
  }
  if (pendingTextures !== null && pendingTextures > 0) {
    geometryFindings.push({ status: 'issue-candidate', metric: 'pendingTextures', value: pendingTextures, unit: 'textures' });
  }
  if (unrenderableWarriors.length || unrenderableCivilians.length || unrenderableHostileWarriors.length) geometryFindings.push({
    status: 'confirmed-full-roster-body-failure', severity: 'critical', metric: 'unrenderableCharacterRoster',
    value: unrenderableWarriors.length + unrenderableCivilians.length + unrenderableHostileWarriors.length,
    actors: [...unrenderableWarriors, ...unrenderableCivilians, ...unrenderableHostileWarriors].slice(0, 20).map(actor => ({ name: actor.name, role: actor.role, modelType: actor.modelType, rootHierarchy: actor.rootHierarchy, modelHierarchy: actor.modelHierarchy, meshStates: actor.meshStates }))
  });
  if (invisibleWarriors.length) geometryFindings.push({
    status: 'confirmed-visual-body-failure', severity: 'high', metric: 'invisibleNearbyWarriors', value: invisibleWarriors.length, unit: 'warriors',
    actors: invisibleWarriors.map(actor => ({ name: actor.name, modelType: actor.modelType, rootHierarchy: actor.rootHierarchy, modelHierarchy: actor.modelHierarchy, meshStates: actor.meshStates }))
  });
  if (invisibleCivilians.length) geometryFindings.push({
    status: 'confirmed-visual-body-failure', severity: 'high', metric: 'invisibleNearbyCivilians', value: invisibleCivilians.length, unit: 'civilians',
    actors: invisibleCivilians.map(actor => ({ name: actor.name, modelType: actor.modelType, rootHierarchy: actor.rootHierarchy, modelHierarchy: actor.modelHierarchy, meshStates: actor.meshStates }))
  });
  if (fauna?.spawnTrace && fauna.spawnTrace.state && fauna.spawnTrace.state !== 'spawn-points-ready') geometryFindings.push({
    status: 'placement-review', metric: 'faunaSpawnTrace', value: fauna.spawnTrace.state, unit: 'state', evidence: fauna.spawnTrace
  });
  agents.push({
    id: 'npc-world-geometry',
    role: 'Especialista de mundo y geometría',
    scope: ['13 islands', 'terrain', 'shoreline', 'structures', 'grounding', 'floating/intersecting objects', 'textures readiness'],
    status: geometryFindings.length ? 'evidence-found' : 'insufficient-data',
    findings: geometryFindings,
    guardrail: 'Do not reposition, delete or rebuild world objects without object-level evidence and a regression capture.'
  });

  // NPC 04 — QA and evidence coordinator.
  const qaFindings = failedPhases.map(row => ({
    status: 'failed-phase',
    phase: row.name,
    result: row.status,
    durationMs: row.durationMs ?? null,
    error: row.error ?? null
  }));
  if (faunaFailures.length) qaFindings.push({ status: 'failed-visual-acceptance', phase: 'fauna-four-view-raster', result: fauna.verdict || 'failed', failures: faunaFailures.map(row => ({ code: row.code || null, animal: row.animal || null, angle: row.angle || null, imageIntegrity: row.imageIntegrity || null, diagnosticImage: row.diagnosticImage || null })) });
  if (npcVisuals) qaFindings.push({
    status: unrenderableWarriors.length || unrenderableCivilians.length || unrenderableHostileWarriors.length
      ? 'failed-full-roster-npc-visuals'
      : (missingNpcRosters.length ? 'incomplete-npc-visual-evidence' : 'npc-visuals-measured'),
    phase: 'complete-warrior-civilian-and-hostile-roster',
    missingRosters: missingNpcRosters,
    warriors: hasWarriorRoster ? allWarriors.length : null,
    unrenderableWarriors: hasWarriorRoster ? unrenderableWarriors.length : null,
    civilians: hasCivilianRoster ? allCivilians.length : null,
    unrenderableCivilians: hasCivilianRoster ? unrenderableCivilians.length : null,
    hostileWarriors: hasHostileRoster ? allHostileWarriors.length : null,
    unrenderableHostileWarriors: hasHostileRoster ? unrenderableHostileWarriors.length : null,
    nearbyWarriors: hasWarriorRoster ? nearbyWarriors.length : null,
    visibleGlbWarriors: hasWarriorRoster ? visibleGlbWarriors.length : null,
    invisibleWarriors: hasWarriorRoster ? invisibleWarriors.length : null,
    nearbyCivilians: hasCivilianRoster ? nearbyCivilians.length : null,
    invisibleCivilians: hasCivilianRoster ? invisibleCivilians.length : null
  });
  agents.push({
    id: 'npc-validation',
    role: 'Especialista de pruebas y validación',
    scope: ['startup', 'test contracts', 'phase results', 'artifacts', 'regression gates'],
    status: failedPhases.length ? 'issues-found' : (unknownPhases.length ? 'incomplete-evidence' : (phases.length ? 'passed-or-skipped' : 'no-run-data')),
    findings: qaFindings.concat(unknownPhases.map(row => ({ status: 'unknown-phase-status', phase: row.name ?? null, result: row.status ?? null, error: row.error ?? null }))),
    guardrail: 'Skipped phases are not passes. Missing test evidence never counts as a successful validation.'
  });

  const tasks = [];
  for (const row of failedPhases) {
    tasks.push({
      id: 'investigate-' + String(row.script || row.name || 'unknown').replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
      priority: 'P1',
      owner: 'npc-validation',
      title: 'Investigar fase fallida: ' + row.name,
      evidence: row.error || row.status,
      nextAction: 'Reproducir la fase aislada, revisar sus logs y añadir una prueba de regresión antes de modificar el juego.'
    });
  }
  if (beforeFps !== null && afterFps !== null && beforeFps > 0 && afterFps < beforeFps * 0.95) {
    tasks.push({
      id: 'investigate-fps-regression',
      priority: 'P1',
      owner: 'npc-performance',
      title: 'Investigar regresión de FPS',
      evidence: 'Baseline ' + beforeFps + ' FPS; candidate ' + afterFps + ' FPS.',
      nextAction: 'Aislar la etapa responsable con contadores CPU/GPU y repetir la captura con la misma semilla y perfil.'
    });
  }
  if (faunaFailures.length) {
    const first = invalidFaunaRasters[0] || faunaFailures[0];
    tasks.push({
      id: 'repair-fauna-visibility', priority: 'P1', owner: 'npc-visual-quality',
      title: 'Reparar representación raster de fauna en el juego',
      evidence: JSON.stringify({ verdict: fauna.verdict || null, failures: faunaFailures.slice(0, 12).map(row => ({ code: row.code || null, animal: row.animal || null, angle: row.angle || null, imageIntegrity: row.imageIntegrity || null, diagnosticImage: row.diagnosticImage || null, captureDiagnostics: row.captureDiagnostics || null })) }),
      nextAction: 'Abrir los PNG rechazados y sus diagnósticos de cámara/jerarquía; aislar si falla el padre, el material, el skinning o la ruta de render. Corregir la causa y repetir las cuatro vistas sin bajar umbrales ni ocultar la malla.'
    });
  }
  if (unrenderableWarriors.length || unrenderableCivilians.length || unrenderableHostileWarriors.length) {
    tasks.push({
      id: 'inspect-npc-full-roster-visual-hierarchy', priority: 'P1', owner: 'npc-world-geometry',
      title: 'Revisar todos los cuerpos 3D del roster de guerreros, aldeanos y enemigos',
      evidence: JSON.stringify({ warriors: unrenderableWarriors.slice(0, 8), civilians: unrenderableCivilians.slice(0, 8), hostileWarriors: unrenderableHostileWarriors.slice(0, 8) }),
      nextAction: 'Seguir las jerarquías de raíz y modelo de cada actor no renderizable, comprobar cuerpo GLB o fallback, mallas, materiales y texturas; mantener IA, colisiones y animaciones y repetir la captura de gameplay.'
    });
  }
  if (clubAnchorInvalid) tasks.push({
    id: 'repair-player-weapon-attachment', priority: 'P2', owner: 'npc-world-geometry',
    title: 'Comprobar el anclaje del arma del jugador',
    evidence: 'holderParentIsModelPivot=' + playerClub.holderParentIsModelPivot + '; holderHandDistance=' + playerClub.holderHandDistance,
    nextAction: 'Verificar el pivote, la mano animada y la pose del arma con una captura de gameplay; no cambiar el modelo ni la animación.'
  }); else if (invisibleWarriors.length || invisibleCivilians.length) {
    tasks.push({
      id: 'inspect-npc-visual-hierarchy', priority: 'P1', owner: 'npc-world-geometry',
      title: 'Investigar cuerpos invisibles de guerreros o aldeanos cercanos',
      evidence: JSON.stringify({ warriors: invisibleWarriors.slice(0, 10), civilians: invisibleCivilians.slice(0, 10) }),
      nextAction: 'Seguir rootHierarchy y modelHierarchy, comprobar visibilidad heredada, mallas GLB, materiales y texturas; capturar la cámara real del juego antes/después de la corrección.'
    });
  } else if (!npcVisuals || missingNpcRosters.length) {
    tasks.push({
      id: 'collect-warrior-visual-evidence', priority: 'P2', owner: 'npc-validation',
      title: 'Recoger evidencia visual de todos los guerreros y aldeanos cercanos',
      evidence: 'El informe de sesión no incluye getGameNpcVisualDiagnostics.',
      nextAction: 'Ejecutar la inspección bajo demanda y conservar la imagen de la cámara del juego junto al inventario de cuerpos, mallas y animaciones.'
    });
  }
  if (groundingVerdict && !['grounded', 'pass', 'passed', 'ok'].includes(String(groundingVerdict).toLowerCase())) {
    tasks.push({
      id: 'inspect-world-grounding',
      priority: 'P2',
      owner: 'npc-world-geometry',
      title: 'Revisar objetos señalados por la auditoría de cimentación',
      evidence: 'grounding.verdict=' + groundingVerdict,
      nextAction: 'Obtener IDs, coordenadas y mallas exactas; no aplicar cambios globales.'
    });
  }
  if (!afterPerformance || afterFps === null) {
    tasks.push({
      id: 'collect-performance-evidence',
      priority: 'P2',
      owner: 'npc-performance',
      title: 'Completar evidencia de rendimiento comparable',
      evidence: 'No se ha localizado una métrica FPS válida en el manifiesto Hrafn.',
      nextAction: 'Comprobar el contrato del perfilador y mantener separados los resultados emulados de los obtenidos en Adreno.'
    });
  }
  if (!contactSheet) {
    tasks.push({
      id: 'collect-visual-evidence',
      priority: 'P2',
      owner: 'npc-visual-quality',
      title: 'Completar capturas visuales sincronizadas',
      evidence: 'No se ha encontrado la lámina de escena esperada.',
      nextAction: 'Repetir las cámaras y hora de captura; no inferir calidad visual de una ejecución sin imágenes.'
    });
  }

  const missing = [];
  if (!unified) missing.push('artifacts/unified-inspector/manifest.json');
  if (!player) missing.push('artifacts/player-startup/manifest.json');
  if (!texture) missing.push('artifacts/texture-readiness-smoke/manifest.json');
  if (!grounding) missing.push('artifacts/structure-grounding/manifest.json');
  if (!custom) missing.push('artifacts/custom-scene-captures/manifest.json');
  if (!beforeAfter) missing.push('artifacts/hrafn-before-after/manifest.json');

  return {
    schema: 1,
    project: 'EL SIN NOMBRE',
    kind: 'autonomous-specialist-agent-report',
    generatedAt: new Date().toISOString(),
    run: {
      id: process.env.GITHUB_RUN_ID || null,
      url: process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
        ? (process.env.GITHUB_SERVER_URL || 'https://github.com') + '/' + process.env.GITHUB_REPOSITORY + '/actions/runs/' + process.env.GITHUB_RUN_ID
        : null,
      commit: process.env.GITHUB_SHA || null,
      ref: process.env.GITHUB_REF || null
    },
    summary: {
      inspectionLevel: unified?.level ?? null,
      phases: phases.length,
      passed: passedPhases.length,
      failed: failedPhases.length,
      skipped: skippedPhases.length,
      unknown: unknownPhases.length,
      evidenceMissing: missing,
      faunaVerdict: fauna?.verdict ?? null,
      faunaFailures: faunaFailures.length,
      invalidFaunaRasters: invalidFaunaRasters.length,
      warriors: hasWarriorRoster ? allWarriors.length : null,
      civilians: hasCivilianRoster ? allCivilians.length : null,
      hostileWarriors: hasHostileRoster ? allHostileWarriors.length : null,
      missingNpcRosters,
      nearbyWarriors: hasWarriorRoster ? nearbyWarriors.length : null,
      visibleGlbWarriors: hasWarriorRoster ? visibleGlbWarriors.length : null,
      invisibleWarriors: hasWarriorRoster ? invisibleWarriors.length : null,
      nearbyCivilians: hasCivilianRoster ? nearbyCivilians.length : null,
      invisibleCivilians: hasCivilianRoster ? invisibleCivilians.length : null
    },
    agents,
    tasks,
    autonomy: {
      evidenceCollection: 'automatic',
      specialistAnalysis: 'deterministic-evidence-rules',
      sourceCodeModification: false,
      deployment: false,
      note: 'The specialists now consume the unified fauna raster manifest and on-demand warrior/civilian body inventory, create actor/view-specific repair tasks and retain their evidence. They do not write game source, lower quality or publish unvalidated repairs.'
    },
    limitations: [
      'GitHub Actions Chromium/SwiftShader is a cloud test environment, not the physical Galaxy S26 Ultra Adreno GPU.',
      'No judgement of visual quality is inferred from screenshot counts or pixel differences alone.',
      'Unavailable metrics remain unknown; they are never fabricated as zero.',
      'The specialist rules are not LLM agents. A model-backed external agent requires a separately configured provider credential and an approved usage budget.'
    ]
  };
}

function renderMarkdown(report) {
  const lines = [
    '# EL SIN NOMBRE — Informe de agentes especialistas',
    '',
    '- Ejecución: ' + (report.run.url || report.run.id || 'local'),
    '- Commit: ' + (report.run.commit || 'no disponible'),
    '- Nivel: ' + (report.summary.inspectionLevel || 'no disponible'),
    '- Fases: ' + report.summary.passed + ' correctas · ' + report.summary.failed + ' fallidas · ' + report.summary.skipped + ' omitidas · ' + (report.summary.unknown || 0) + ' sin clasificar',
    '',
    '## Especialistas',
    ''
  ];
  for (const agent of report.agents) {
    lines.push('### ' + agent.role, '', '- Estado: **' + agent.status + '**');
    if (!agent.findings.length) lines.push('- Sin evidencias suficientes para emitir una conclusión.');
    for (const finding of agent.findings) {
      lines.push('- ' + (finding.message || finding.metric || finding.phase || 'Observación') +
        (hasValue(finding.value) ? ': **' + finding.value + (finding.unit ? ' ' + finding.unit : '') + '**' : '') +
        (finding.error ? ' — ' + finding.error : ''));
    }
    lines.push('- Límite: ' + agent.guardrail, '');
  }
  lines.push('## Tareas propuestas', '');
  if (!report.tasks.length) lines.push('No hay tareas justificadas por las evidencias disponibles.', '');
  for (const task of report.tasks) {
    lines.push('- **' + task.priority + ' · ' + task.title + '** (' + task.owner + ')', '  - Evidencia: ' + task.evidence, '  - Siguiente paso: ' + task.nextAction);
  }
  lines.push('', '## Alcance de autonomía', '', report.autonomy.note, '');
  return lines.join('\n');
}

async function publishStatus(report) {
  const token = process.env.INSPECTOR_GITHUB_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  if (!token || !repository || !runId) return 'not-configured';
  const branch = process.env.INSPECTOR_STATUS_BRANCH || 'inspector-status';
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: 'Bearer ' + token,
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json'
  };
  const writeReport = async (relative, message) => {
    const endpoint = 'https://api.github.com/repos/' + repository + '/contents/' + relative;
    const isLatest = relative === 'latest-agents.json';
    const incomingRunId = Number(report.run?.id || runId);
    for (let attempt = 1; attempt <= 12; attempt++) {
      const existing = await fetch(endpoint + '?ref=' + encodeURIComponent(branch), { headers, cache: 'no-store' });
      const payload = {
        message,
        content: Buffer.from(JSON.stringify(report, null, 2) + '\\n').toString('base64'),
        branch
      };
      if (existing.ok) {
        const previous = await existing.json();
        if (previous.sha) payload.sha = previous.sha;
        if (isLatest && previous.content) {
          try {
            const previousReport = JSON.parse(Buffer.from(previous.content, 'base64').toString('utf8'));
            const previousRunId = Number(previousReport.run?.id);
            if (Number.isSafeInteger(previousRunId) && previousRunId > incomingRunId) {
              console.log('[AUTONOMOUS_AGENT_PUBLISH_SKIPPED] newer run ' + previousRunId + ' already owns latest-agents.json');
              return;
            }
          } catch (_) {}
        }
      } else if (existing.status !== 404) {
        throw new Error('Could not inspect status branch path ' + relative + ': HTTP ' + existing.status);
      }
      const response = await fetch(endpoint, { method: 'PUT', headers, body: JSON.stringify(payload) });
      if (response.ok) return;
      const detail = (await response.text()).slice(0, 500);
      if (response.status === 409 && attempt < 12) {
        const waitMs = Math.min(8000, 250 * attempt * attempt) + Math.floor(Math.random() * 250);
        console.warn('[AUTONOMOUS_AGENT_PUBLISH_RETRY] ' + JSON.stringify({ relative, attempt, waitMs }));
        await new Promise(resolve => setTimeout(resolve, waitMs));
        continue;
      }
      throw new Error('Could not publish specialist report ' + relative + ': HTTP ' + response.status + ' ' + detail);
    }
    throw new Error('Could not publish specialist report ' + relative + ': repeated concurrent updates.');
  };
  await writeReport('runs/' + runId + '-agents.json', 'Publish autonomous specialist report for run ' + runId);
  // Stable pointer consumed by Inspector Center; run-specific history remains immutable.
  await writeReport('latest-agents.json', 'Update latest autonomous specialist report for run ' + runId);
  return 'published';
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const paths = {
    unified: 'artifacts/unified-inspector/manifest.json',
    player: 'artifacts/player-startup/manifest.json',
    texture: 'artifacts/texture-readiness-smoke/manifest.json',
    grounding: 'artifacts/structure-grounding/manifest.json',
    coastal: 'artifacts/coastal-reference/manifest.json',
    custom: 'artifacts/custom-scene-captures/manifest.json',
    beforeAfter: 'artifacts/hrafn-before-after/manifest.json'
  };
  const evidence = Object.fromEntries(Object.entries(paths).map(([key, file]) => [key, readJson(file)]));
  evidence.files = [
    'artifacts/custom-scene-captures/contact-sheet.png',
    'artifacts/coastal-reference/contact-sheet.png',
    'artifacts/fauna-visual-captures/fauna-contact-sheet.jpg',
    'artifacts/fauna-visual-captures/fauna-visual-summary.json',
    'artifacts/player-startup/npc-visual-diagnostics.json',
    'artifacts/player-startup/warrior-game-camera-live.png',
    'artifacts/hrafn-before-after/report.md'
  ].filter(file => fs.existsSync(path.join(ROOT, file)));
  const report = analyzeEvidence(evidence);
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), renderMarkdown(report) + '\n');
  try {
    report.statusBranchPublication = await publishStatus(report);
  } catch (error) {
    report.statusBranchPublication = 'failed';
    report.publicationError = String(error?.message || error);
    console.error('[AUTONOMOUS_AGENT_PUBLISH_FAILED]', report.publicationError);
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), renderMarkdown(report) + '\n');
  console.log('[AUTONOMOUS_SPECIALISTS_RESULT] ' + JSON.stringify({
    agents: report.agents.map(agent => ({ id: agent.id, status: agent.status, findings: agent.findings.length })),
    tasks: report.tasks.length,
    missing: report.summary.evidenceMissing,
    publication: report.statusBranchPublication
  }));
}

if (process.env.AUTONOMOUS_AGENTS_TEST !== '1') {
  main().catch(error => {
    console.error('[AUTONOMOUS_SPECIALISTS_FATAL]', error);
    process.exitCode = 1;
  });
}
