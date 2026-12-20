import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.PATROL_TEST_URL || 'http://127.0.0.1:4175/';
const OUT = path.resolve('artifacts/explorer-patrol/report.json');
const RUN_ID = process.env.GITHUB_RUN_ID || null;
const RUN_URL = RUN_ID && process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
  ? process.env.GITHUB_SERVER_URL + '/' + process.env.GITHUB_REPOSITORY + '/actions/runs/' + RUN_ID : null;
const now = () => new Date().toISOString();
const report = {
  schema: 1,
  project: 'EL SIN NOMBRE',
  level: 1,
  mode: 'test-only-camera-observation-and-physical-guard-routes',
  startedAt: now(),
  finishedAt: null,
  build: null,
  renderer: 'Chromium headless + ANGLE SwiftShader',
  query: '?test=1',
  run: { id: RUN_ID, url: RUN_URL, branch: process.env.GITHUB_REF_NAME || null, sha: process.env.GITHUB_SHA || null },
  world: { expectedIslands: 13, observedIslands: 0, visitedIslands: 0, observationMode: 'camera-observation', physicalRouteMode: 'real-guard-local-out-and-back-sequential', physicalRouteSupported: false, physicalRouteTested: false, physicalRouteComplete: false, physicalRoutes: [], grassStreaming: null, islands: [] },
  startup: null,
  gameplay: null,
  audioNetwork: { requests: [], responses: [], failures: [] },
  agents: [],
  limitations: [
    'La patrulla mueve defensores reales mediante el bucle de IA, la animación del rig y el validador nativo de terreno/colisiones; cada isla recibe una ruta local de ida y vuelta.',
    'Los recorridos son locales a cada isla; no simulan caminar por el mar ni sustituyen la navegación del drakkar.',
    'Los contadores de pisadas y salpicaduras solo se consideran observados cuando el juego los publica; esta patrulla no inventa pasos.',
    'La patrulla conmuta la isla visible para comprobar las 13 coberturas residentes sin reconstruir ni descargar las demás.',
    'El catálogo de actividades por isla no está expuesto como contrato estructurado; no se inventan actividades ausentes.',
    'Chromium/SwiftShader no representa la GPU Adreno física del dispositivo.'
  ],
  consoleErrors: [],
  pageErrors: [],
  failures: [],
  verdict: 'not-run'
};

function writeReport() {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  const tmp = OUT + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(report, null, 2) + '\n');
  fs.renameSync(tmp, OUT);
}
function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
function finite(value) {
  if (value === null || value === undefined || typeof value === 'boolean' || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function findMetric(source, aliases, depth = 0) {
  if (!source || typeof source !== 'object' || depth > 9) return null;
  const normalized = aliases.map(x => String(x).toLowerCase().replace(/[^a-z0-9]/g, ''));
  for (const [key, value] of Object.entries(source)) {
    const k = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized.includes(k)) {
      const n = finite(value);
      if (n !== null) return n;
    }
  }
  for (const value of Object.values(source)) {
    const found = findMetric(value, aliases, depth + 1);
    if (found !== null) return found;
  }
  return null;
}
function rowsOf(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  for (const key of ['structures','items','objects','entries','results','rows','candidates']) {
    if (Array.isArray(value[key])) return value[key];
  }
  return [];
}
function severityOf(findings, missing) {
  if (findings.some(x => x.severity === 'critical')) return 'critical';
  if (findings.some(x => x.severity === 'warning')) return 'warning';
  return missing.length ? 'unknown' : 'ok';
}
async function readGameBoot(page) {
  return page.evaluate(() => {
    const api = window.__ELSN_TEST__;
    if (!api) throw new Error('La API aislada __ELSN_TEST__ no está disponible en ?test=1.');
    const islands = Array.isArray(api.islands) ? api.islands.map((island, index) => ({
      index, name: island.name || 'Isla ' + (index + 1),
      x: Number(island.x), z: Number(island.z), radius: Number(island.r)
    })) : [];
    return {
      build: api.build || document.querySelector('meta[name="el-sin-nombre-build"]')?.content || null,
      islands,
      garrisonRouteRecovery: window.__ELSN_GARRISON_ROUTE_RECOVERY__ || null
    };
  });
}
async function collectGlobalSensors(page) {
  return page.evaluate(() => {
    const api = window.__ELSN_TEST__;
    const safeCall = (fn, fallback = null) => {
      try { return typeof fn === 'function' ? fn() : fallback; }
      catch (error) { return { sensorError: String(error?.message || error) }; }
    };
    const health = safeCall(window.getGameHealthDebug);
    const runtime = health && typeof health === 'object' ? health.runtime || {} : {};
    const diagnostics = safeCall(api?.diagnostics) || null;
    const water = safeCall(window.__elSinNombreWaterDebugSnapshot) || null;
    const call = name => safeCall(api?.[name]);
    const movementSupported = ['walkRoute','moveNpcAlongPath','moveAgentTo','navigateNpc'].some(name => typeof api?.[name] === 'function');
    return {
      movementSupported,
      health: health ? {
        gameStarted: health.gameStarted ?? null,
        worldUpdateCount: health.worldUpdateCount ?? null,
        runtime: {
          fps: runtime.fps ?? null,
          frameTimingMs: runtime.frameTimingMs ?? null,
          drawCalls: runtime.drawCalls ?? null,
          worldUpdateMs: runtime.worldUpdateMs ?? null,
          renderCpuMs: runtime.renderCpuMs ?? null,
          meshCount: runtime.meshCount ?? null,
          activeMeshes: runtime.activeMeshes ?? null,
          grassInstances: runtime.grassInstances ?? null,
          grassBatches: runtime.grassBatches ?? null,
          grassDebugClumpCount: runtime.grassDebugClumpCount ?? null,
          grassDebugBatchCount: runtime.grassDebugBatchCount ?? null
        }
      } : null,
      diagnostics,
      water,
      structures: {
        habitable: call('habitableStructureAudit'),
        houses: call('settlementGrounding'),
        camps: call('settlementCampGrounding'),
        garrisons: call('garrisonGrounding')
      },
      inventory: call('coastalSceneInventory')
    };
  });
}
async function observeIsland(page, island) {
  return page.evaluate(async ({ island }) => {
    const api = window.__ELSN_TEST__;
    const radius = Number.isFinite(island.radius) ? island.radius : 20;
    const camera = {
      x: island.x + radius + 18, y: 14, z: island.z,
      targetX: island.x, targetY: 0, targetZ: island.z
    };
    api.setCamera(camera);
    if (typeof api.setWaterState === 'function') api.setWaterState({ time: 37, tide: 'natural' });
    // setCamera changes the test camera synchronously. A forced Babylon render here
    // would add 13 diagnostic-only full-scene renders and contaminate frame timings.
    const actual = typeof api.sceneViewSnapshot === 'function' ? api.sceneViewSnapshot() : null;
    const close = (a, b) => Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Math.abs(Number(a) - Number(b)) <= 0.25;
    const actualCamera = actual?.camera || null;
    const actualTarget = actual?.target || null;
    const cameraVerified = !!actualCamera && !!actualTarget &&
      close(actualCamera.x, camera.x) && close(actualCamera.y, camera.y) && close(actualCamera.z, camera.z) &&
      close(actualTarget.x, camera.targetX) && close(actualTarget.y, camera.targetY) && close(actualTarget.z, camera.targetZ);
    const diagnostics = typeof api.diagnostics === 'function' ? api.diagnostics() : null;
    const water = typeof window.__elSinNombreWaterDebugSnapshot === 'function' ? window.__elSinNombreWaterDebugSnapshot() : null;
    return {
      island: { index: island.index, name: island.name, x: island.x, z: island.z, radius },
      observationPoint: camera,
      cameraVerified,
      coast: diagnostics?.coast ?? null,
      water,
      sceneView: actual || null
    };
  }, { island });
}
async function runPhysicalNpcRoute(page, island) {
  const started = await page.evaluate((islandIndex) => {
    const api = window.__ELSN_TEST__;
    return typeof api?.walkRoute === 'function'
      ? api.walkRoute(islandIndex)
      : { accepted: false, reason: 'API de locomoción no disponible.' };
  }, island.index);
  if (!started?.accepted || !started.routeId) {
    return { islandIndex: island.index, island: island.name, accepted: false, status: 'unavailable', actualIslandIndex: started?.actualIslandIndex ?? null, start: started?.start ?? null, startOnLand: started?.startOnLand ?? null, attempts: Array.isArray(started?.attempts) ? started.attempts : [], startRecovery: started?.startRecovery ?? null, reason: started?.reason || 'No se pudo iniciar la ruta física.' };
  }
  let waitError = null;
  try {
    await page.waitForFunction(routeId => {
      const status = window.__ELSN_TEST__?.npcRouteStatus?.(routeId);
      return !!status && status.status !== 'running';
    }, started.routeId, { timeout: 50000, polling: 120 });
  } catch (error) {
    waitError = String(error?.message || error);
    await page.evaluate(({routeId,reason}) =>
      window.__ELSN_TEST__?.cancelNpcRoute?.(routeId,reason),
      { routeId: started.routeId, reason: 'Timeout de la patrulla: ' + waitError });
  }
  const status = await page.evaluate(routeId => window.__ELSN_TEST__?.npcRouteStatus?.(routeId) || null, started.routeId);
  return {
    islandIndex: island.index, island: island.name, accepted: true,
    routeId: started.routeId, npcId: started.npcId || status?.npcId || null,
    startRecovery: started?.startRecovery ?? null,
    status: status?.status || 'unknown',
    traveledMeters: status?.traveledMeters ?? null,
    maxDisplacementMeters: status?.maxDisplacementMeters ?? null,
    finalDisplacementMeters: status?.finalDisplacementMeters ?? null,
    completedWaypoints: status?.completedWaypoints ?? 0,
    totalWaypoints: status?.totalWaypoints ?? 0,
    elapsedMs: status?.elapsedMs ?? null,
    blockedTicks: status?.blockedTicks ?? null,
    enemyAiTicks: status?.enemyAiTicks ?? null,
    gameStarted: status?.gameStarted ?? null,
    onShip: status?.onShip ?? null,
    routeActive: status?.routeActive ?? null,
    distanceToWaypoint: status?.distanceToWaypoint ?? null,
    plannedPathLengthMeters: status?.plannedPathLengthMeters ?? null,
    plannedMaxDisplacementMeters: status?.plannedMaxDisplacementMeters ?? null,
    minimumTravelMeters: status?.minimumTravelMeters ?? null,
    plannerDiagnostics: status?.plannerDiagnostics ?? null,
    simulationSubsteps: status?.simulationSubsteps ?? null,
    wallElapsedSeconds: status?.wallElapsedSeconds ?? null,
    lastWallDeltaSeconds: status?.lastWallDeltaSeconds ?? null,
    timeDebt: status?.timeDebt ?? null,
    reason: status?.reason || waitError
  };
}

function physicalNpcRoutePassed(route) {
  const minimumTravelMeters = finite(route?.minimumTravelMeters);
  return route?.accepted === true &&
    route.status === 'complete' &&
    Number(route.plannedPathLengthMeters) >= 1.05 &&
    minimumTravelMeters !== null &&
    minimumTravelMeters >= 1.5 &&
    Number(route.traveledMeters) + 0.02 >= minimumTravelMeters &&
    Number(route.maxDisplacementMeters) >= 0.9 &&
    Number(route.completedWaypoints) >= 4 &&
    Number(route.totalWaypoints) >= 4 &&
    Number.isFinite(Number(route.finalDisplacementMeters)) &&
    Number(route.finalDisplacementMeters) <= 0.35;
}

async function startGame(page) {
  await page.goto(BASE_URL + '?test=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
  const audioGate = page.locator('#audioGateStart');
  if (await audioGate.isVisible().catch(() => false)) await audioGate.click({ timeout: 30000 });
  await page.locator('#chooseQuality').waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#chooseQuality').click();
  await page.locator('#continueUnnamed').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('#continueUnnamed').click();
  try {
    await page.waitForFunction(() =>
      window.__elSinNombreStartupSmoke?.worldReady === true ||
      document.body.classList.contains('boot-failed'),
    undefined, { timeout: 180000, polling: 250 });
  } catch (error) {
    report.startup = await page.evaluate(() => {
      const smoke = window.__elSinNombreStartupSmoke || null;
      const trace = window.__ELSN_WILDLIFE_STARTUP_TRACE__ || null;
      const resourceRows = performance.getEntriesByType('resource')
        .filter(entry => /(?:Deer|Wolf|Stag)\.glb(?:$|[?#])/i.test(entry.name))
        .slice(-12)
        .map(entry => ({name:entry.name,durationMs:Number(entry.duration.toFixed(1)),transferSize:entry.transferSize,encodedBodySize:entry.encodedBodySize,responseStart:entry.responseStart,responseEnd:entry.responseEnd}));
      let wildlife = null;
      try { wildlife = window.__ELSN_WILDLIFE_DIAGNOSTICS__?.getSnapshot?.() || null; } catch (_) {}
      let frameDiagnostics = null;
      try { frameDiagnostics = window.__ELSN_FRAME_DIAGNOSTICS__?.snapshot?.() || null; } catch (_) {}
      const coastWarmup = window.__ELSN_INITIAL_COAST_WARMUP__ || null;
      const sceneWarmup = window.__elSinNombreStartupSceneWarmup || null;
      const resourceGate = window.__ELSN_STARTUP_RESOURCE_GATE__ || null;
      const startupHandoff = window.__ELSN_STARTUP_HANDOFF__ || null;
      const backgroundModels = window.__elSinNombreBackgroundModelTasks || null;
      const scene = window.BABYLON?.EngineStore?.LastCreatedScene || null;
      const sceneSnapshot = scene ? {
        meshCount: scene.meshes?.length || 0,
        transformNodeCount: scene.transformNodes?.length || 0,
        textureCount: scene.textures?.length || 0,
        pendingTextures: (scene.textures || []).filter(texture => {
          try { return typeof texture.isReady === 'function' && !texture.isReady(); } catch (_) { return true; }
        }).length,
        animationGroupCount: scene.animationGroups?.length || 0,
        waitingItems: (() => { try { return scene.getWaitingItemsCount?.() ?? null; } catch (_) { return null; } })()
      } : null;
      return {
        worldReady: smoke?.worldReady === true,
        bootFailed: document.body.classList.contains('boot-failed'),
        bodyClass: document.body.className,
        loadingText: document.querySelector('#loadText')?.textContent || null,
        loadingHelp: document.querySelector('#loadHelp')?.textContent || null,
        wildlifeStartupTrace: trace ? {...trace,history:Array.isArray(trace.history)?trace.history.slice(-24):[]} : null,
        wildlifeReadiness: wildlife?.readiness || wildlife?.byKind || null,
        glbStageTimings: (window.__elSinNombreGlbTimings || []).slice(-40),
        glbResources: resourceRows,
        startupErrors: smoke ? {
          consoleErrors:(smoke.consoleErrors||[]).slice(-12),
          runtimeErrors:(smoke.runtimeErrors||[]).slice(-12),
          unhandledRejections:(smoke.unhandledRejections||[]).slice(-12)
        } : null,
        frameDiagnostics,
        coastWarmup: coastWarmup ? {
          status:coastWarmup.status, budgetMs:coastWarmup.budgetMs,
          deadlineExceeded:coastWarmup.deadlineExceeded, islandIndex:coastWarmup.islandIndex,
          stages:Array.isArray(coastWarmup.stages)?coastWarmup.stages.slice(-12):[],
          waits:Array.isArray(coastWarmup.waits)?coastWarmup.waits.slice(-12):[],
          checks:coastWarmup.checks||null, errors:Array.isArray(coastWarmup.errors)?coastWarmup.errors.slice(-12):[],
          shaderCompile:coastWarmup.shaderCompile||null,
          reflectionTemporarilyDisabled:coastWarmup.reflectionTemporarilyDisabled??null
        } : null,
        sceneWarmup, resourceGate, startupHandoff, backgroundModels, sceneSnapshot,
        captureTimeMs:Number(performance.now().toFixed(1))
      };
    });
    throw new Error('El arranque no alcanzó worldReady: ' + JSON.stringify(report.startup) + ' · ' + String(error?.message || error));
  }
  report.startup = await page.evaluate(() => ({
    worldReady: window.__elSinNombreStartupSmoke?.worldReady === true,
    bootFailed: document.body.classList.contains('boot-failed'),
    bodyClass: document.body.className,
    loadingText: document.querySelector('#loadText')?.textContent || null,
    loadingHelp: document.querySelector('#loadHelp')?.textContent || null
  }));
  if (!report.startup.worldReady || report.startup.bootFailed) {
    throw new Error('El juego marcó boot-failed antes de la patrulla: ' + JSON.stringify(report.startup));
  }
  await page.locator('#intro.open').waitFor({ state: 'visible', timeout: 60000 });
  const newGame = page.locator('#newGameChoice');
  await newGame.waitFor({ state: 'visible', timeout: 30000 });
  await newGame.click();
  await page.waitForFunction(() =>
    document.body.classList.contains('game-running') &&
    document.querySelector('#intro')?.getAttribute('aria-hidden') === 'true',
    undefined, { timeout: 45000, polling: 250 }
  );
  await page.waitForFunction(() => !!window.__ELSN_TEST__?.islands?.length, undefined, { timeout: 30000 });
}
function classifyAgents(global, islandRows, physicalRouteComplete = false) {
  const runtime = global.health?.runtime || {};
  const diagnostic = global.diagnostics || {};
  const water = global.water || {};
  const wetSteps = findMetric([water, diagnostic], ['wetSteps']);
  const emitted = findMetric([water, diagnostic], ['waterParticlesEmitted']);
  const activeSplash = findMetric([water, diagnostic], ['activeSplashParticles','aliveSplashParticles','waterParticlesActive','splashParticlesAlive','wetParticlesAlive']);
  const maxShoreStep = findMetric([water, diagnostic], ['maxShoreStepMeters','maximumShoreStepMeters','shorelineStepMeters','maxCoastalStepMeters']);
  const eiraMissing = [];
  const eiraIssues = [];
  if (wetSteps === null) eiraMissing.push('El motor no expone un contador válido de pisadas húmedas.');
  if (activeSplash === null) eiraMissing.push('El motor no expone cuántas partículas de salpicadura siguen vivas.');
  if (maxShoreStep === null) eiraMissing.push('No existe una medición explícita del escalón arena-agua en esta ejecución.');
  if (wetSteps > 0 && activeSplash === 0) eiraIssues.push({ severity: 'warning', title: 'Pisadas húmedas sin salpicaduras activas', detail: 'Se registraron pisadas húmedas, pero el pool de salpicaduras indica cero partículas activas.' });
  // This sensor measures vertical terrain-to-water separation at the foam radius, not a geometric mesh discontinuity. Never promote water depth to a critical seam defect.
  const eiraNotes = wetSteps === 0 ? ['La patrulla no mueve al jugador; las pisadas húmedas no se evalúan en esta ejecución.'] : [];

  const globalGrass = {
    instances: findMetric(runtime, ['grassInstances','grassDebugClumpCount']),
    batches: findMetric(runtime, ['grassBatches','grassDebugBatchCount'])
  };
  const p95 = findMetric(runtime.frameTimingMs, ['p95','p95Ms','p95FrameTimeMs','frameTimeP95Ms']);
  const drawCalls = finite(runtime.drawCalls ?? diagnostic.drawCalls);
  const worldCpu = finite(runtime.worldUpdateMs);
  const renderCpu = finite(runtime.renderCpuMs);
  const solMissing = [];
  const solIssues = [];
  if (globalGrass.instances === null) solMissing.push('El motor no publica el número de matas o instancias de hierba.');
  if (globalGrass.batches === null) solMissing.push('El motor no publica el número de lotes de hierba.');
  if (drawCalls === null) solMissing.push('No hay contador de draw calls válido.');
  if (worldCpu === null || renderCpu === null) solMissing.push('Falta tiempo de CPU/JavaScript de una o ambas etapas.');
  const diagnosticGrass = Array.isArray(diagnostic.grassByIsland) ? diagnostic.grassByIsland : null;
  const streamedGrass = global.grassStreaming && Array.isArray(global.grassStreaming.islands)
    ? global.grassStreaming.islands : null;
  const perIslandGrass = islandRows.map(row => {
    const index = row.island.index;
    const streamedEntry = streamedGrass?.find(item => Number(item?.islandIndex) === index) ?? null;
    const diagnosticEntry = diagnosticGrass?.find(item => Number(item?.islandIndex) === index) ?? null;
    const source = row.runtime?.grassByIsland;
    const entry = streamedEntry ?? diagnosticEntry ?? (Array.isArray(source) ? source[index] : source?.[index] ?? source?.[String(index)]);
    const rejectionSource = entry?.rejectionReasons && typeof entry.rejectionReasons === 'object'
      ? entry.rejectionReasons : null;
    const rejectionKeys = ['terrainOrSlope','occupiedGridCell','minimumSpacing','treeClearance','rockClearance','trailClearance','settlementClearance','worldColliderClearance'];
    const rejectionReasons = rejectionSource
      ? Object.fromEntries(rejectionKeys.map(key => [key, finite(rejectionSource[key])]))
      : null;
    return { islandIndex: index, name: row.island.name,
      target: finite(entry?.target),
      instances: findMetric(entry, ['instances','grassInstances','clumps','placed']),
      batches: findMetric(entry, ['batches','grassBatches']),
      fillPct: finite(entry?.fillPct),
      gridPct: finite(entry?.gridPct),
      attempts: finite(entry?.attempts),
      maxAttempts: finite(entry?.maxAttempts),
      unplaced: finite(entry?.unplaced),
      attemptBudgetExhausted: entry?.attemptBudgetExhausted === true,
      centralSettlement: entry?.centralSettlement === true,
      safeLandRadius: finite(entry?.safeLandRadius),
      samplingRadius: finite(entry?.samplingRadius),
      candidateGridFactor: finite(entry?.candidateGridFactor),
      candidateGridSide: finite(entry?.candidateGridSide),
      candidateCellSize: finite(entry?.candidateCellSize),
      minSpacingMeters: finite(entry?.minSpacingMeters),
      attemptsUsed: finite(entry?.attemptsUsed),
      attemptLimit: finite(entry?.attemptLimit),
      attemptsExhausted: entry?.attemptsExhausted === true,
      rejectionReasons,
      activeAtCapture: entry?.active === true };
  });
  const grassStreamingComplete = global.grassStreaming?.supported === true &&
    global.grassStreaming?.mode === 'sequential-streaming-validation' &&
    Number(global.grassStreaming?.islandCount) === 13 &&
    Number(global.grassStreaming?.streamedIslands) === 13 &&
    perIslandGrass.length === 13 &&
    perIslandGrass.every(row => row.instances !== null && row.instances > 0 &&
      row.batches !== null && row.batches > 0 &&
      row.target !== null && row.target > 0);
  if (!grassStreamingComplete) solMissing.push('No se ha verificado el streaming secuencial de hierba en las 13 islas.');
  const underfilledGrass = perIslandGrass.filter(row => row.fillPct !== null && row.fillPct < 95);
  if (underfilledGrass.length) {
    const details = underfilledGrass.map(row => {
      const leadingReasons = Object.entries(row.rejectionReasons || {})
        .filter(([, value]) => Number.isFinite(value) && value > 0)
        .sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([name, value]) => name + ': ' + value).join(', ');
      return row.name + ': ' + row.instances + '/' + row.target + ' (' + row.fillPct +
        '%, faltan ' + Math.max(0, row.target - row.instances) + ')' +
        (row.attemptBudgetExhausted ? ' · presupuesto agotado' : '') +
        (leadingReasons ? ' · rechazos principales: ' + leadingReasons : '');
    }).join('; ');
    solIssues.push({
      severity: 'warning',
      title: 'Densidad de hierba por debajo del objetivo',
      detail: 'La patrulla debe alcanzar al menos el 95% de la densidad solicitada en cada isla; no se considera aprobada mientras falten matas. ' + details
    });
  }



  // Keep the SwiftShader p95 as labelled CI evidence; it is not a mobile-GPU acceptance metric and must not make otherwise complete instrumentation incomplete.

  const structureSources = [
    { id: 'habitable', rows: rowsOf(global.structures.habitable), fields: ['anchorErrorMeters'] },
    { id: 'houses', rows: rowsOf(global.structures.houses), fields: ['groundingErrorMeters', 'maximumFootingGapMeters', 'maximumStructuralBaseGapMeters'] },
    { id: 'camps', rows: rowsOf(global.structures.camps), fields: ['anchorErrorMeters', 'maximumBaseGapMeters'] },
    { id: 'garrisons', rows: rowsOf(global.structures.garrisons), fields: ['outpostErrorMeters', 'guardErrorMeters', 'flagErrorMeters', 'maximumAnchorErrorMeters'] }
  ];
  const uLfMeasured = [];
  const ulfIssues = [];
  const ulfMissing = [];
  for (const group of structureSources) {
    for (const row of group.rows) {
      if (!row || typeof row !== 'object') continue;
      const measurements = {};
      for (const field of group.fields) {
        const value = finite(row[field]);
        if (value !== null) measurements[field] = value;
      }
      // Camp support contacts are a typed measurement. Never recursively search an
      // arbitrary nested object for a property named "gapMeters".
      if (group.id === 'camps' && Array.isArray(row.supportPoints)) {
        const contacts = row.supportPoints.map((point, index) => ({
          index, name: String(point?.name || ''),
          baseGapMeters: finite(point?.baseGapMeters)
        })).filter(point => point.baseGapMeters !== null);
        if (contacts.length) {
          measurements.supportPointGaps = contacts;
          measurements.maximumSupportPointGapMeters = Math.max(...contacts.map(point => Math.abs(point.baseGapMeters)));
        }
      }
      const measuredValues = Object.entries(measurements)
        .filter(([key, value]) => key !== 'supportPointGaps' && typeof value === 'number');
      const islandIndex = finite(row.islandIndex ?? row.nearestIslandIndex);
      const rowName = row.name || row.kind ||
        (group.id === 'houses'
          ? (row.village || 'Aldea') + ' · cabaña ' + (Number.isInteger(row.buildingIndex) ? row.buildingIndex + 1 : 'sin índice')
          : row.village || 'Estructura');
      const base = {
        source: group.id,
        islandIndex,
        name: rowName,
        kind: row.kind || null,
        village: row.village || null,
        buildingIndex: Number.isInteger(row.buildingIndex) ? row.buildingIndex : null,
        nearestIsland: row.nearestIsland || row.island || null,
        nearestIslandIndex: finite(row.nearestIslandIndex ?? row.islandIndex),
        x: finite(row.x),
        z: finite(row.z),
        safe: typeof row.safe === 'boolean' ? row.safe : null,
        status: row.status || null,
        reason: row.reason || null,
        enabled: typeof row.enabled === 'boolean' ? row.enabled : null,
        footingPlacementValid: typeof row.footingPlacementValid === 'boolean' ? row.footingPlacementValid : null,
        footingPlacementRequested: row.footingPlacementRequested && typeof row.footingPlacementRequested === 'object' ? row.footingPlacementRequested : null,
        footingPlacementActual: row.footingPlacementActual && typeof row.footingPlacementActual === 'object' ? row.footingPlacementActual : null,
        lastAction: row.lastAction || null,
        distanceToCameraMeters: finite(row.distanceToCameraMeters),
        dryLandMarginMeters: finite(row.dryLandMarginMeters ?? row.dryLandFootprintMarginMeters),
        cause: row.cause || null,
        footingCorners: Array.isArray(row.footingCorners) ? row.footingCorners : [],
        footingMeshBaseY: finite(row.footingMeshBaseY),
        footingMeshBaseGapMeters: finite(row.footingMeshBaseGapMeters),
        footingMeshFootprintCorners: Array.isArray(row.footingMeshFootprintCorners) ? row.footingMeshFootprintCorners : [],
        visualCenterOffsetMeters: finite(row.visualCenterOffsetMeters),
        measurements
      };
      const issueEvidence = {
        source: group.id, name: rowName, islandIndex,
        village: base.village, buildingIndex: base.buildingIndex,
        nearestIsland: base.nearestIsland, x: base.x, z: base.z,
        cause: base.cause, reason: base.reason, safe: base.safe,
        enabled: base.enabled,
        footingPlacementValid: base.footingPlacementValid,
        footingPlacementRequested: base.footingPlacementRequested,
        footingPlacementActual: base.footingPlacementActual,
        lastAction: base.lastAction,
        dryLandMarginMeters: base.dryLandMarginMeters,
        footingCorners: base.footingCorners,
        footingMeshBaseGapMeters: base.footingMeshBaseGapMeters,
        footingMeshFootprintCorners: base.footingMeshFootprintCorners,
        visualCenterOffsetMeters: base.visualCenterOffsetMeters,
        measurements
      };
      if (group.id === 'houses' && row.footingPlacementValid === false && row.enabled !== true) {
        ulfIssues.push({
          severity: 'warning',
          title: 'Cabaña sin emplazamiento seguro en prueba aislada',
          detail: rowName + ' no encontró una huella de apoyo que cumpla la tolerancia de 2 cm y el margen de terreno seco. La cabaña aparece deshabilitada en esta escena de prueba. La medición no demuestra que sea visible al jugador ni sustituye la comprobación de la reparación automática en la partida normal.',
          islandIndex,
          evidence: issueEvidence
        });
      }
      if (group.id === 'habitable' && row.safe === false && row.enabled === true) {
        ulfIssues.push({
          severity: 'warning',
          title: 'Cimentación sin validar en prueba aislada',
          detail: rowName + ' está marcada como insegura (' + (row.reason || row.status || 'motivo no disponible') +
            '). La patrulla lee la auditoría sin aplicar reparaciones; enabled=' + String(row.enabled) +
            ', última acción=' + String(row.lastAction || 'no indicada') +
            '. Esto requiere revisar la reparación del juego normal antes de afirmar que la estructura aparece visible al jugador.',
          islandIndex,
          evidence: issueEvidence
        });
      }
      if (!measuredValues.length && measurements.maximumSupportPointGapMeters === undefined) continue;
      const gap = Math.max(
        ...measuredValues.map(([, value]) => Math.abs(value)),
        measurements.maximumSupportPointGapMeters || 0
      );
      const houseVisibilityNotConfirmed = group.id === 'houses' && row.enabled !== true;
      uLfMeasured.push({
        ...base,
        gapMeters: gap,
        validationState: houseVisibilityNotConfirmed
          ? (row.enabled === false && row.footingPlacementValid === false
              ? 'disabled-no-safe-footing-found-awaiting-runtime-repair-check'
              : row.enabled === false ? 'hidden-in-isolated-test-awaiting-runtime-repair-check' : 'visibility-not-verified')
          : 'measured'
      });
      if (houseVisibilityNotConfirmed) {
        if (gap > 0.02) {
          ulfMissing.push(row.enabled === false
            ? rowName + ': la prueba aislada la encontró deshabilitada; la diferencia de ' + (gap * 100).toFixed(1) + ' cm no demuestra un defecto visible en la partida. Falta validar la reparación automática del juego normal.'
            : rowName + ': no se pudo verificar si la estructura está visible al jugador; la diferencia de apoyo queda pendiente de confirmación.');
        }
        continue;
      }
      if (gap > 0.02) {
        const location = [base.village, Number.isInteger(base.buildingIndex) ? 'cabaña ' + (base.buildingIndex + 1) : null, base.nearestIsland].filter(Boolean).join(' · ');
        ulfIssues.push({
          severity: 'critical',
          title: 'Estructura fuera de tolerancia de 2 cm',
          detail: rowName + (location ? ' (' + location + ')' : '') + ' presenta ' + (gap * 100).toFixed(1) +
            ' cm de diferencia en una medición explícita de apoyo. Causa: ' + (base.cause || 'no clasificada') + '.',
          islandIndex,
          evidence: issueEvidence
        });
      }
    }
  }
  if (!uLfMeasured.length) ulfMissing.push('No se encontraron medidas de cimentación con resolución suficiente para aplicar la tolerancia de 2 cm.');
  const movementSupported = global.movementSupported === true;
  if (!movementSupported) ulfMissing.push('La API de prueba no expone locomoción física de NPC.');
  else if (!physicalRouteComplete) ulfMissing.push('La locomoción está expuesta, pero no se completó el recorrido físico de ida y vuelta en las 13 islas.');

  // The scene inventory is measurable; it is not a quest/activity catalogue. Report only what the API actually exposes.
  const inventoryCount = findMetric(global.inventory, ['returnedCount','candidateCount']);
  const tyrMissing = [];
  if (inventoryCount === null) tyrMissing.push('El inventario de escena no está disponible en esta ejecución.');

  return [
    {
      id: 'eira', name: 'Eira', specialization: 'Costa y pisadas', severity: severityOf(eiraIssues, eiraMissing),
      status: eiraIssues.length ? 'issue-found' : eiraMissing.length ? 'incomplete' : 'measured',
      summary: wetSteps === 0 ? 'Eira ha medido la costa y las salpicaduras; la patrulla no mueve al jugador, por lo que las pisadas no se evalúan aquí.' : 'Eira ha comprobado los contadores reales de pisadas, salpicaduras y perfil de la orilla.',
      readings: { wetSteps, waterParticlesEmitted: emitted, activeSplashParticles: activeSplash, maxShoreStepMeters: maxShoreStep },
      issues: eiraIssues, missing: eiraMissing, notes: eiraNotes
    },
    {
      id: 'sol', name: 'Sól', specialization: 'Vegetación y fluidez', severity: severityOf(solIssues, solMissing),
      status: solIssues.length ? 'issue-found' : solMissing.length ? 'incomplete' : 'measured',
      summary: 'Sól registra hierba, draw calls y tiempos de actualización/render. No declara cobertura por isla si el motor solo entrega totales globales.',
      readings: { grassInstances: globalGrass.instances, grassBatches: globalGrass.batches, drawCalls, worldUpdateMs: worldCpu, renderCpuMs: renderCpu, frameTimeP95Ms: p95, grassStreamingMode: global.grassStreaming?.mode ?? null, grassStreamedIslands: global.grassStreaming?.streamedIslands ?? null, grassStreamingComplete, perIslandGrass },
      issues: solIssues, missing: solMissing
    },
    {
      id: 'ulf', name: 'Ulf', specialization: 'Física y cimentación', severity: severityOf(ulfIssues, ulfMissing),
      status: ulfIssues.length ? 'issue-found' : ulfMissing.length ? 'incomplete' : 'measured',
      summary: 'Ulf compara las medidas de apoyo con la tolerancia de 2 cm y valida que los defensores recorren físicamente los tramos asignados a cada isla.',
      readings: { structuresMeasured: uLfMeasured.length, structures: uLfMeasured, movementSupported, physicalRouteComplete },
      issues: ulfIssues, missing: ulfMissing
    },
    {
      id: 'tyr', name: 'Týr', specialization: 'Inventario y contenido del mundo', severity: severityOf([], tyrMissing),
      status: tyrMissing.length ? 'incomplete' : 'measured',
      summary: 'Týr cuenta los elementos de escena publicados por el inventario. No los confunde con misiones o actividades jugables.',
      readings: { inventoryCount, islandCount: islandRows.length },
      issues: [], missing: tyrMissing
    }
  ];
}
async function main() {
  let browser;
  try {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    browser = await chromium.launch({ headless: true, timeout: 60000, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--disable-dev-shm-usage'] });
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const isAudioResource = url => String(url || '').includes('/assets/audio/') || /\.(?:ogg|wav|mp3|m4a)(?:[?#]|$)/i.test(String(url || ''));
    page.on('request', request => {
      if (!isAudioResource(request.url())) return;
      report.audioNetwork.requests.push({ url: request.url(), method: request.method(), resourceType: request.resourceType() });
    });
    page.on('response', response => {
      if (!isAudioResource(response.url())) return;
      report.audioNetwork.responses.push({ url: response.url(), status: response.status(), statusText: response.statusText() });
    });
    page.on('requestfailed', request => {
      if (!isAudioResource(request.url())) return;
      report.audioNetwork.failures.push({ url: request.url(), error: request.failure()?.errorText || 'unknown request failure' });
    });
    page.setDefaultTimeout(60000);
    page.setDefaultNavigationTimeout(90000);
    page.on('pageerror', error => report.pageErrors.push(String(error?.stack || error)));
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
    await startGame(page);
    const boot = await readGameBoot(page);
    report.build = boot.build;
    report.world.garrisonRouteRecovery = boot.garrisonRouteRecovery;
    if (!boot.garrisonRouteRecovery || boot.garrisonRouteRecovery.checked !== 13 ||
        (boot.garrisonRouteRecovery.failed || []).length !== 0) {
      report.failures.push({
        phase: 'guard-route-start-recovery',
        expectedSettlements: 13,
        checkedSettlements: boot.garrisonRouteRecovery?.checked ?? null,
        alreadyNavigable: boot.garrisonRouteRecovery?.alreadyNavigable ?? null,
        relocated: boot.garrisonRouteRecovery?.relocated ?? null,
        failed: boot.garrisonRouteRecovery?.failed ?? null
      });
    }
    report.gameplay = await page.evaluate(() => {
      const health = window.getGameHealthDebug?.() || null;
      const intro = document.querySelector('#intro');
      return {
        gameRunning: document.body.classList.contains('game-running'),
        gameStarted: typeof health?.gameStarted === 'boolean' ? health.gameStarted : null,
        introHidden: intro?.getAttribute('aria-hidden') === 'true',
        bodyClass: document.body.className
      };
    });
    if (!report.gameplay.gameRunning || report.gameplay.gameStarted === false) {
      throw new Error('La observación comenzó fuera de una partida activa: ' + JSON.stringify(report.gameplay));
    }
    const islands = boot.islands.filter(island => Number.isFinite(island.x) && Number.isFinite(island.z));
    if (islands.length !== 13) report.failures.push({ phase: 'island-roster', expected: 13, actual: islands.length });
    const global = await collectGlobalSensors(page);
    report.world.physicalRouteSupported = global.movementSupported === true;
    try {
      const grassStreaming = await page.evaluate(async () => {
        const api = window.__ELSN_TEST__;
        return typeof api?.streamGrassAcrossArchipelago === 'function'
          ? await api.streamGrassAcrossArchipelago()
          : { supported: false, reason: 'La API de streaming secuencial de hierba no está disponible.' };
      });
      report.world.grassStreaming = grassStreaming;
      global.grassStreaming = grassStreaming;
    } catch (error) {
      report.world.grassStreaming = { supported: false, reason: String(error?.message || error) };
      global.grassStreaming = report.world.grassStreaming;
    }
    for (const island of islands) {
      try {
        const observation = await observeIsland(page, island);
        if (!observation.cameraVerified) throw new Error('El motor no confirmó la cámara en las coordenadas solicitadas.');
        report.world.islands.push(observation);
        report.world.observedIslands++;
        // Legacy alias retained for older Inspector consumers; this value counts camera confirmations only.
        report.world.visitedIslands = report.world.observedIslands;
      } catch (error) {
        report.failures.push({ phase: 'island-observation', islandIndex: island.index, error: String(error?.message || error) });
      }
      await delay(180);
    }
    // Camera checks are cheap and stay sequential; physical NPC routes are independent
    // per island, so start them together instead of serializing up to 13 timeout windows.
    if (global.movementSupported) {
      // Three defenders at a time: enough parallelism to avoid 13 serial timeouts,
      // without turning the acceptance test into a full-world NPC stress test.
      for (let offset = 0; offset < islands.length; offset += 3) {
        const batch = islands.slice(offset, offset + 3);
        const batchRoutes = await Promise.all(batch.map(async island => {
          try {
            const physicalRoute = await runPhysicalNpcRoute(page, island);
            if (!physicalNpcRoutePassed(physicalRoute)) {
              report.failures.push({ phase: 'physical-npc-route', islandIndex: island.index, route: physicalRoute });
            }
            return physicalRoute;
          } catch (error) {
            const failure = { islandIndex: island.index, island: island.name, accepted: false, status: 'error', reason: String(error?.message || error) };
            report.failures.push({ phase: 'physical-npc-route', islandIndex: island.index, route: failure });
            return failure;
          }
        }));
        report.world.physicalRoutes.push(...batchRoutes);
        await delay(80);
      }
    }
    report.world.physicalRouteTested = report.world.physicalRoutes.length === islands.length &&
      report.world.physicalRoutes.every(route => route.accepted === true);
    report.world.physicalRouteComplete = report.world.physicalRoutes.length === 13 &&
      report.world.physicalRoutes.every(physicalNpcRoutePassed);
    report.agents = classifyAgents(global, report.world.islands, report.world.physicalRouteComplete);
    const route = report.world.islands.map(row => ({ islandIndex: row.island.index, island: row.island.name, cameraVerified: row.cameraVerified, observationPoint: row.observationPoint }));
    report.agents.forEach(agent => { agent.patrol = { type: 'camera-observation-plus-physical-guard-routes', cameraObservations: route.length, physicalRoutes: report.world.physicalRoutes.length, physicalRouteComplete: report.world.physicalRouteComplete, route }; });
    const confirmedIssues = report.agents.reduce((count, agent) => count + agent.issues.length, 0);
    const incompleteAgents = report.agents.filter(agent => agent.status === 'incomplete').length;
    const physicalRoutePending = report.world.physicalRouteTested !== true || report.world.physicalRouteComplete !== true;
    report.verdict = report.failures.length || confirmedIssues ? 'issues-found' : incompleteAgents || physicalRoutePending ? 'partial' : 'passed';
    if (report.pageErrors.length || report.consoleErrors.length) {
      report.verdict = report.verdict === 'passed' ? 'partial' : report.verdict;
    }
  } catch (error) {
    report.failures.push({ phase: 'runner', error: String(error?.stack || error) });
    report.verdict = 'failed';
  } finally {
    report.finishedAt = now();
    writeReport();
    if (browser) await browser.close().catch(() => {});
    console.log('[EXPLORER_PATROL_RESULT] ' + JSON.stringify({
      verdict: report.verdict, observedIslands: report.world.observedIslands, visitedIslands: report.world.visitedIslands,
      issues: report.agents.reduce((n, agent) => n + agent.issues.length, 0),
      incompleteAgents: report.agents.filter(agent => agent.status === 'incomplete').length,
      report: OUT
    }));
  }
  if (report.verdict === 'failed' || report.failures.length ||
      report.world.observedIslands !== 13 || report.world.physicalRouteComplete !== true ||
      report.world.physicalRoutes.length !== 13) process.exitCode = 1;
}
main();
