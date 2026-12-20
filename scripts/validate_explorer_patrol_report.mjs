import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REQUIRED_SPECIALISTS = ['eira', 'sol', 'ulf', 'tyr'];
const EXPECTED_ISLANDS = 13;
const now = () => new Date().toISOString();

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function finite(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function hasEvidence(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return false;
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(item => hasEvidence(item, depth + 1));
  if (isRecord(value)) return Object.values(value).some(item => hasEvidence(item, depth + 1));
  return false;
}

function routeIsComplete(route) {
  const minimum = finite(route?.minimumTravelMeters);
  return route?.accepted === true &&
    route.status === 'complete' &&
    finite(route.plannedPathLengthMeters) !== null &&
    finite(route.plannedPathLengthMeters) >= 1.05 &&
    minimum !== null && minimum >= 1.5 &&
    finite(route.traveledMeters) !== null &&
    finite(route.traveledMeters) + 0.02 >= minimum &&
    finite(route.maxDisplacementMeters) !== null &&
    finite(route.maxDisplacementMeters) >= 0.9 &&
    finite(route.completedWaypoints) !== null &&
    finite(route.completedWaypoints) >= 4 &&
    finite(route.totalWaypoints) !== null &&
    finite(route.totalWaypoints) >= 4 &&
    finite(route.finalDisplacementMeters) !== null &&
    finite(route.finalDisplacementMeters) <= 0.35;
}

export function validatePatrolReport(report, options = {}) {
  const errors = [];
  const warnings = [];
  const expectedBuild = options.expectedBuild ?? null;
  const expectedSha = options.expectedSha ?? null;
  const expectedRunId = options.expectedRunId ?? null;
  if (!isRecord(report) || report.schema !== 1) {
    return { valid: false, errors: ['El informe de patrulla falta o tiene un esquema no compatible.'], warnings, summary: null };
  }
  if (report.project !== 'EL SIN NOMBRE') errors.push('El informe no pertenece a EL SIN NOMBRE.');
  if (report.mode !== 'test-only-camera-observation-and-physical-guard-routes') errors.push('La patrulla no declara el modo de rutas físicas esperado.');
  if (!report.build || (expectedBuild && report.build !== expectedBuild)) {
    errors.push('El identificador del build no coincide con la versión candidata: esperado ' + (expectedBuild || 'disponible') + ', recibido ' + (report.build || 'vacío') + '.');
  }
  if (!isRecord(report.run) || !report.run.id || !report.run.sha) errors.push('Falta la identidad de la ejecución y su commit.');
  if (expectedSha && report.run?.sha !== expectedSha) errors.push('El informe pertenece a otro commit.');
  if (expectedRunId && String(report.run?.id) !== String(expectedRunId)) errors.push('El informe pertenece a otra ejecución de GitHub.');
  if (!isRecord(report.gameplay) || report.gameplay.gameRunning !== true || report.gameplay.gameStarted === false) {
    errors.push('La patrulla no se ejecutó dentro de una partida activa.');
  }
  const world = isRecord(report.world) ? report.world : {};
  if (finite(world.expectedIslands) !== EXPECTED_ISLANDS) errors.push('El plan debe cubrir exactamente 13 islas.');
  const observations = Array.isArray(world.islands) ? world.islands : [];
  const observationIndexes = observations.map(row => finite(row?.island?.index)).filter(value => value !== null);
  const uniqueObservations = new Set(observationIndexes);
  if (finite(world.observedIslands) !== EXPECTED_ISLANDS || observations.length !== EXPECTED_ISLANDS ||
      uniqueObservations.size !== EXPECTED_ISLANDS || observations.some(row => row?.cameraVerified !== true)) {
    errors.push('No existen 13 observaciones con cámara verificada, una por isla.');
  }
  const recovery = world.garrisonRouteRecovery;
  if (!isRecord(recovery) || finite(recovery.checked) !== EXPECTED_ISLANDS ||
      !Array.isArray(recovery.failed) || recovery.failed.length !== 0) {
    errors.push('La recuperación inicial de las 13 guarniciones no quedó verificada.');
  }
  if (world.physicalRouteSupported !== true || world.physicalRouteTested !== true ||
      world.physicalRouteComplete !== true) {
    errors.push('La locomoción física no completó la patrulla de las 13 islas.');
  }
  const routes = Array.isArray(world.physicalRoutes) ? world.physicalRoutes : [];
  const routeIndexes = routes.map(route => finite(route?.islandIndex)).filter(value => value !== null);
  if (routes.length !== EXPECTED_ISLANDS || new Set(routeIndexes).size !== EXPECTED_ISLANDS) {
    errors.push('Faltan rutas físicas o hay rutas duplicadas: se requieren 13 rutas únicas.');
  }
  for (const route of routes) {
    if (!routeIsComplete(route)) {
      errors.push('Ruta física incompleta en la isla ' + (route?.islandIndex ?? 'desconocida') + '.');
    }
  }
  if (!Array.isArray(report.failures) || report.failures.length) errors.push('El informe contiene fallos de patrulla.');
  if (Array.isArray(report.pageErrors) && report.pageErrors.length) errors.push('La patrulla registró errores de JavaScript en la página.');
  const agents = Array.isArray(report.agents) ? report.agents : [];
  const byId = new Map(agents.map(agent => [String(agent?.id || ''), agent]));
  for (const id of REQUIRED_SPECIALISTS) {
    const agent = byId.get(id);
    if (!agent) {
      errors.push('Falta el especialista ' + id + '.');
      continue;
    }
    if (typeof agent.name !== 'string' || !agent.name.trim() ||
        typeof agent.summary !== 'string' || !agent.summary.trim() ||
        !isRecord(agent.readings) || !hasEvidence(agent.readings) || !Array.isArray(agent.issues) || !Array.isArray(agent.missing)) {
      errors.push('El informe del especialista ' + id + ' está vacío o incompleto.');
    }
    if (agent.issues.some(issue => !isRecord(issue) || typeof issue.title !== 'string' || !issue.title.trim() ||
        !['critical', 'warning'].includes(issue.severity))) {
      errors.push('El especialista ' + id + ' contiene incidencias sin clasificación válida.');
    }
    if (id === 'ulf' && agent.issues.some(issue => {
      const evidence = issue && issue.evidence;
      return !isRecord(evidence) ||
        !['habitable', 'houses', 'camps', 'garrisons'].includes(evidence.source) ||
        typeof evidence.name !== 'string' || !evidence.name.trim() ||
        finite(evidence.islandIndex) === null || finite(evidence.islandIndex) < 0 || finite(evidence.islandIndex) >= EXPECTED_ISLANDS ||
        finite(evidence.x) === null || finite(evidence.z) === null;
    })) {
      errors.push('Ulf contiene incidencias sin origen, isla y coordenadas verificables.');
    }
    if (agent.missing.length) warnings.push(id + ': ' + agent.missing.length + ' lectura(s) no disponibles; se mantienen como desconocidas.');
  }
  if (!Array.isArray(report.consoleErrors)) warnings.push('La patrulla no incluyó el registro de errores de consola.');
  else if (report.consoleErrors.length) warnings.push('La patrulla registró ' + report.consoleErrors.length + ' error(es) de consola.');
  if (report.verdict === 'issues-found') warnings.push('La patrulla encontró incidencias que deben revisarse; no se han ocultado.');
  if (report.verdict === 'partial') warnings.push('La patrulla quedó marcada como parcial por lecturas no disponibles.');
  const summary = {
    build: report.build || null,
    verdict: report.verdict || 'unknown',
    observedIslands: observations.length,
    physicalRoutes: routes.length,
    completedRoutes: routes.filter(routeIsComplete).length,
    specialists: agents.length,
    reportedIssues: agents.reduce((sum, agent) => sum + (Array.isArray(agent?.issues) ? agent.issues.length : 0), 0),
    missingReadings: agents.reduce((sum, agent) => sum + (Array.isArray(agent?.missing) ? agent.missing.length : 0), 0),
    pageErrors: Array.isArray(report.pageErrors) ? report.pageErrors.length : null,
    consoleErrors: Array.isArray(report.consoleErrors) ? report.consoleErrors.length : null
  };
  return { valid: errors.length === 0, errors, warnings, summary };
}

function appendValidationPhase(result, report) {
  const manifestPath = path.resolve('artifacts/unified-inspector/manifest.json');
  if (!fs.existsSync(manifestPath)) return;
  let manifest;
  try { manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); }
  catch (_) { return; }
  if (!Array.isArray(manifest.phases)) manifest.phases = [];
  const name = 'Patrulla física de especialistas por las 13 islas';
  manifest.phases = manifest.phases.filter(row => row?.name !== name);
  manifest.phases.push({
    name,
    script: 'scripts/explorer-patrol.mjs + scripts/validate_explorer_patrol_report.mjs',
    startedAt: report?.startedAt || now(),
    finishedAt: report?.finishedAt || now(),
    durationMs: report?.startedAt ? Math.max(0, Date.parse(report.finishedAt || now()) - Date.parse(report.startedAt)) : null,
    status: result.valid ? 'passed' : 'failed',
    exitCode: result.valid ? 0 : 1,
    error: result.valid ? null : result.errors.join(' | '),
    evidence: result.summary || null,
    warnings: result.warnings
  });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

async function main() {
  const reportPath = path.resolve(process.argv[2] || 'artifacts/explorer-patrol/report.json');
  let report = null;
  let readError = null;
  try { report = JSON.parse(fs.readFileSync(reportPath, 'utf8')); }
  catch (error) { readError = String(error?.message || error); }
  const expectedBuild = fs.existsSync('VERSION') ? fs.readFileSync('VERSION', 'utf8').trim() : null;
  const result = report
    ? validatePatrolReport(report, { expectedBuild, expectedSha: process.env.GITHUB_SHA || null, expectedRunId: process.env.GITHUB_RUN_ID || null })
    : { valid: false, errors: ['No se pudo leer el informe de patrulla: ' + (readError || 'archivo ausente')], warnings: [], summary: null };
  const validation = {
    schema: 1, kind: 'explorer-patrol-validation', generatedAt: now(),
    reportPath: path.relative(process.cwd(), reportPath), ...result
  };
  const outputPath = path.resolve('artifacts/explorer-patrol/validation.json');
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(validation, null, 2) + '\n');
  appendValidationPhase(result, report);
  console.log('[EXPLORER_PATROL_VALIDATION] ' + JSON.stringify(validation));
  if (!result.valid) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(error => {
    console.error('[EXPLORER_PATROL_VALIDATION_FATAL]', error);
    process.exitCode = 1;
  });
}
