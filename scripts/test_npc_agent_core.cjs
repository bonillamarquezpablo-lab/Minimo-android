"use strict";
const assert = require("node:assert/strict");
const Core = require("./npc-agent-core.js");
const fs = require("node:fs");
const vm = require("node:vm");
const runtimeSource = fs.readFileSync("scripts/npc-agent-runtime.js", "utf8");
const currentGameVersion = fs.readFileSync("VERSION", "utf8").trim();

assert.equal(Core.PROTOCOL_VERSION, 1);
assert.equal(Core.ROLES.length, 4);

const civilians = [];
for (let village = 0; village < 8; village++) {
  for (let slot = 0; slot < 2; slot++) {
    const npc = { parts: { name: "Villager_" + village + "_" + slot, civilian: true, role: "civilian" }, recruited: false };
    assert.equal(Core.isEligibleCivilian(npc), true);
    const agent = Core.assignCivilianAgent(npc);
    assert.ok(agent);
    assert.equal(agent.npcId, npc.parts.name);
    civilians.push(agent);
  }
}
assert.deepEqual(new Set(civilians.map(agent => agent.roleId)), new Set(Core.ROLES.map(role => role.id)));
assert.equal(Core.roleForVillager("Villager_2_1").id, "water-coast");
const deterministicSample = {
  parts: { name: "Villager_2_1", civilian: true, role: "civilian" },
  recruited: false
};
const firstAssignment = Core.assignCivilianAgent(deterministicSample);
const reconstructedAssignment = Core.assignCivilianAgent({
  parts: { ...deterministicSample.parts },
  recruited: false
});
assert.deepEqual(reconstructedAssignment, firstAssignment,
  "The same civilian identity must receive the same specialist assignment after reconstruction.");
assert.equal(Core.roleForVillager("VillageGuard0_0"), null);
assert.equal(Core.roleForVillager("Viking"), null);
assert.equal(Core.isEligibleCivilian({ parts: { name: "VillageGuard0_0", civilian: false, role: "warrior" } }), false);
assert.equal(Core.isEligibleCivilian({ parts: { name: "Villager_1_0", civilian: true, role: "civilian" }, recruited: true }), false);
assert.equal(Core.isEligibleCivilian({ parts: { name: "Villager_1_4", civilian: true, role: "civilian" } }), false);

assert.equal(Core.normalizeBridgeEndpoint("http://example.com"), null);
assert.equal(Core.normalizeBridgeEndpoint("https://user:pass@example.com"), null);
assert.equal(Core.normalizeBridgeEndpoint("https://example.com?token=secret"), null);
assert.equal(Core.normalizeBridgeEndpoint("https://agents.example.com/norse/"), "https://agents.example.com/norse");

const validEvent = Core.normalizeEvent({
  id: "evt-1", kind: "diagnosis", source: "npc", roleId: "performance",
  summary: "p99 elevado", confidence: 0.8, evidence: { p99: 21.4 }
});
assert.equal(validEvent.ok, true);
assert.equal(validEvent.event.confidence, 0.8);
assert.equal(Core.normalizeEvent({ id: "evt-2", kind: "execute-code", summary: "ejecutar" }).ok, false);
assert.equal(Core.normalizeEvent({ id: "evt-3", kind: "diagnosis", summary: "x", evidence: { body: "x".repeat(13000) } }).ok, false);

const remote = Core.normalizeRemoteEnvelope({
  protocolVersion: 1,
  cursor: "cursor-2",
  events: [
    { id: "remote-1", kind: "observation", summary: "Hallazgo", roleId: "water-coast", evidence: { source: "test" } },
    { id: "remote-2", kind: "execute-code", summary: "No permitido" },
    { id: "remote-3", kind: "task-result", summary: "Propuesta lista", roleId: "terrain-structures" }
  ]
});
assert.equal(remote.ok, true);
assert.equal(remote.events.length, 2);
assert.ok(remote.events.every(event => event.source === "external-agent"));
assert.equal(remote.cursor, "cursor-2");

const agent = civilians[0];
assert.equal(Core.normalizeTask({ action: "apply-patch", goal: "cambiar código" }, agent).ok, false);
assert.equal(Core.normalizeTask({ action: "investigate", goal: "Analizar tirones", detail: "Sin cambiar el motor" }, agent).ok, true);

const recorderSource = fs.readFileSync("scripts/game-session-recorder.js", "utf8");
const inspectorHtml = fs.readFileSync("inspector/index.html", "utf8");
assert.deepEqual(Core.SPECIALISTS.map(agent => agent.name), ["Eira", "Sól", "Ulf", "Týr"]);
assert.deepEqual(Core.SPECIALISTS.map(agent => agent.roleId), Core.ROLES.map(role => role.id));

const makeReport = sessionId => ({
  sessionId,
  samples: Array.from({ length: 3 }, (_, index) => ({
    capturedAt: new Date(Date.UTC(2026, 10, 14, 10, index)).toISOString(),
    targetFps: 120,
    frameTiming: { p95Ms: 20 }
  }))
});
const singleSessionAnalysis = Core.analyzeSessionReports([makeReport("one")]);
assert.equal(singleSessionAnalysis.independentPerformanceSessions, 1);
assert.equal(singleSessionAnalysis.specialists.find(agent => agent.id === "eira").status, "probable",
  "One session may produce a probable finding but must never confirm a repeated fault.");
const repeatedAnalysis = Core.analyzeSessionReports([makeReport("one"), makeReport("two")]);
assert.equal(repeatedAnalysis.independentPerformanceSessions, 2);
assert.equal(Core.analyzeSessionReports([makeReport("duplicate"), makeReport("duplicate")]).independentPerformanceSessions, 1,
  "Duplicate copies of one session must not count as independent confirmation.");
assert.equal(repeatedAnalysis.specialists.find(agent => agent.id === "eira").status, "confirmado");
const stableReport = sessionId => ({
  sessionId,
  samples: Array.from({ length: 3 }, () => ({ targetFps: 120, frameTiming: { p95Ms: 7 } }))
});
assert.equal(Core.analyzeSessionReports([stableReport("a"), stableReport("b")])
  .specialists.find(agent => agent.id === "eira").status, "sin-incidencia-observada");
assert.equal(Core.analyzeSessionReports([])
  .specialists.find(agent => agent.id === "eira").status, "sin-datos-suficientes");

const integratedReport = {
  sessionId: "session-intelligence-test",
  gameBuild: "0.6.302",
  status: "completed",
  device: { userAgent: "ELSN-Test-Device", devicePixelRatio: 3, hardwareConcurrency: 8, deviceMemoryGB: 8, screen: { width: 412, height: 915 } },
  samples: Array.from({ length: 3 }, (_, index) => ({
    capturedAt: new Date(Date.UTC(2026, 10, 15, 10, index)).toISOString(),
    targetFps: 60,
    frameTiming: { p95Ms: 25 },
    waterDiagnostics: { available: true, measurements: { wetSteps: index + 1, maxShoreStepMeters: 1.4 } },
    subsystems: { activeWorldShadowCasters: 12 }
  })),
  finalWorldInspection: {
    dataQuality: { sceneAvailable: true, islandRegistryComplete: true, fullMeshInventory: true, structureAuditAvailable: true, textureReadinessComplete: true, colliderInventoryComplete: true, terrainSamplesAvailable: true },
    islands: { complete: true, count: 13 },
    collisions: { invalidPositionCount: 0 },
    terrainObjects: {
      complete: true, fullyBuriedCount: 1, penetratingCount: 0,
      items: [{
        name: "Roca junto a la casa", status: "fully-buried",
        worldPosition: { x: 12.5, y: -0.4, z: 8.25 },
        nearestIsland: { name: "Isla norte" }
      }]
    },
    meshes: { included: true, invalidTransformCount: 0 },
    textures: { count: 50, pendingCount: 1, unknownReadinessCount: 0 }
  }
};
const intelligence = Core.analyzeSessionIntelligence(integratedReport, [
  {
    id: "agent-observation-current", source: "npc", kind: "observation",
    roleId: "terrain-structures", status: "observed", summary: "La roca queda por debajo de la superficie.",
    evidence: { sessionId: "session-intelligence-test" }, createdAt: new Date().toISOString()
  },
  {
    id: "agent-observation-old", source: "npc", kind: "observation",
    roleId: "terrain-structures", status: "observed", summary: "Hallazgo de otra partida.",
    evidence: { sessionId: "older-session" }, createdAt: new Date().toISOString()
  }
]);
assert.equal(intelligence.specialists.length, 4);
assert.equal(intelligence.specialists.find(agent => agent.id === "eira").status, "probable");

const previousPerformanceReport = JSON.parse(JSON.stringify(integratedReport));
previousPerformanceReport.sessionId = "session-intelligence-test-previous";
const repeatedPerformance = Core.analyzeSessionIntelligence(integratedReport, [], [integratedReport, previousPerformanceReport]);
assert.equal(repeatedPerformance.specialists.find(agent => agent.id === "eira").status, "confirmado",
  "Eira may confirm a recurring performance regression only after at least two independent saved sessions.");
assert.equal(repeatedPerformance.specialists.find(agent => agent.id === "eira").evidence.historicalSessionsAnalyzed, 2);
const differentBuildReport = JSON.parse(JSON.stringify(previousPerformanceReport));
differentBuildReport.sessionId = "session-intelligence-other-build";
differentBuildReport.gameBuild = "0.6.300";
const isolatedBuildPerformance = Core.analyzeSessionIntelligence(integratedReport, [], [integratedReport, differentBuildReport]);
assert.equal(isolatedBuildPerformance.specialists.find(agent => agent.id === "eira").status, "probable",
  "Performance evidence from another game build must not confirm a current-build regression.");
assert.equal(isolatedBuildPerformance.specialists.find(agent => agent.id === "eira").evidence.historicalSessionsAnalyzed, 1);
const differentDeviceReport = JSON.parse(JSON.stringify(previousPerformanceReport));
differentDeviceReport.sessionId = "session-intelligence-other-device";
differentDeviceReport.device.userAgent = "Another-Device";
const isolatedDevicePerformance = Core.analyzeSessionIntelligence(integratedReport, [], [integratedReport, differentDeviceReport]);
assert.equal(isolatedDevicePerformance.specialists.find(agent => agent.id === "eira").status, "probable",
  "Performance readings from a different browser/device must not confirm a recurring issue.");
assert.equal(isolatedDevicePerformance.specialists.find(agent => agent.id === "eira").evidence.historicalSessionsAnalyzed, 1);



assert.equal(intelligence.specialists.find(agent => agent.id === "sol").status, "evidencia-recogida");
const ulfIntelligence = intelligence.specialists.find(agent => agent.id === "ulf");
assert.equal(ulfIntelligence.status, "necesita-revision");
assert.equal(ulfIntelligence.observations.length, 1, "Only specialist observations linked to the current session may appear.");
assert.ok(ulfIntelligence.findings.some(finding => finding.locations?.some(location => location.includes("X 12.50"))),
  "Terrain defects must retain their measured world coordinates.");
assert.equal(intelligence.specialists.find(agent => agent.id === "tyr").status, "necesita-revision");
assert.equal(intelligence.summary.needReview, 3, "Probable performance regressions must appear in the at-a-glance review count.");
assert.equal(intelligence.autonomy.automaticWorldChanges, false);
assert.equal(intelligence.autonomy.automaticCodeChanges, false);

const patrolFixture = {
  schema: 1,
  mode: "test-only-read-only-observer-patrol",
  build: "0.6.299",
  renderer: "Chromium headless + ANGLE SwiftShader",
  verdict: "issues-found",
  startedAt: "2026-11-15T04:07:46.716Z",
  finishedAt: "2026-11-15T04:11:13.325Z",
  run: { id: "43675326364", url: "https://github.com/bonillamarquezpablo-lab/Minimo-android/actions/runs/43675326364", branch: "main", sha: "abc123" },
  world: { expectedIslands: 13, observedIslands: 13, visitedIslands: 13, observationMode: "camera-observation", physicalRouteSupported: false, physicalRouteTested: false, physicalRouteComplete: false },
  limitations: ["La patrulla es de prueba y lectura."],
  agents: [{
    name: "Ulf", specialization: "Física y cimentación", severity: "critical",
    summary: "Se detectaron estructuras que necesitan una segunda comprobación.",
    issues: [{
      title: "Estructura insegura visible",
      detail: "IslandGarrisonOutpost_4 continúa visible según la auditoría.",
      severity: "critical", islandIndex: 4
    }, {
      title: "Estructura fuera de tolerancia de 2 cm",
      detail: "Estructura presenta 39.8 cm de diferencia en una medición explícita de apoyo.",
      severity: "critical", islandIndex: 0
    }],
    missing: ["No hay locomoción de NPC para recorrer rutas físicas."],
    readings: {
      structures: [
        { name: "IslandGarrisonOutpost_4", islandIndex: 4, x: 146, z: -132, measurements: { maximumAnchorErrorMeters: 0.0043 } },
        { name: "Estructura", islandIndex: 0, x: 24.69, z: -13.35, gapMeters: 0, measurements: { maximumFootingGapMeters: 0 } },
        { name: "Estructura", islandIndex: 0, x: 13.69, z: -4.35, gapMeters: 0.3982, measurements: { maximumFootingGapMeters: 0.3982 } }
      ]
    }
  }, {
    name: "Eira", specialization: "Costa y pisadas", severity: "unknown",
    summary: "No hay contadores válidos de pisadas.", issues: [], missing: ["Contador de pisadas no disponible."],
    readings: { wetSteps: null }
  }]
};
const patrolAnalysis = Core.analyzeObserverPatrol(patrolFixture, "0.6.302");
assert.equal(patrolAnalysis.runId, "43675326364");
assert.equal(patrolAnalysis.world.coverageComplete, true);
assert.equal(patrolAnalysis.world.observationCoverageComplete, true);
assert.equal(patrolAnalysis.world.physicalRouteTested, false);
assert.equal(patrolAnalysis.world.physicalRouteComplete, false, "13 camera observations must never certify physical NPC locomotion.");
assert.equal(patrolAnalysis.sameBuild, false, "An older patrol must be kept separate from the current game build.");
const legacyCameraCoverage = Core.analyzeObserverPatrol(Object.assign({}, patrolFixture, {
  world: { expectedIslands: 13, visitedIslands: 13 }
}), "0.6.302");
assert.equal(legacyCameraCoverage.world.observationCoverageComplete, true,
  "Legacy visitedIslands reports must be interpreted only as camera observations.");
assert.equal(legacyCameraCoverage.world.physicalRouteComplete, false,
  "Legacy camera-only reports must never imply a completed physical NPC route.");
assert.equal(patrolAnalysis.softwareRenderer, true, "SwiftShader test results must be marked as software-rendered.");

const currentPatrolReport = {
  schema: 1,
  mode: "test-only-camera-observation-and-physical-guard-routes",
  build: currentGameVersion,
  renderer: "Chromium headless + ANGLE SwiftShader",
  verdict: "passed",
  run: { id: "47696572814", url: "https://github.com/bonillamarquezpablo-lab/Minimo-android/actions/runs/47696572814", branch: "305/merge", sha: "3fb5b67482e810c5c43aa0c71a6ec8b8b838e1f3" },
  world: {
    expectedIslands: 13, observedIslands: 13, visitedIslands: 13,
    observationMode: "camera-observation",
    physicalRouteMode: "real-guard-local-out-and-back-sequential",
    physicalRouteSupported: true, physicalRouteTested: true, physicalRouteComplete: true,
    physicalRoutes: Array.from({ length: 13 }, (_, islandIndex) => ({
      islandIndex, island: "Isla " + islandIndex, npcId: "VillageGuard" + islandIndex,
      status: "complete", traveledMeters: 2.05, finalDisplacementMeters: 0.08,
      completedWaypoints: 4, totalWaypoints: 4, blockedTicks: 0, elapsedMs: 9000
    })),
    grassStreaming: {
      supported: true, mode: "preloaded-all-islands", islandCount: 13, streamedIslands: 13, residentIslandCount: 13, residentBatchCount: 10,
      islands: [
        { islandIndex: 0, name: "Isla del Cuervo", target: 57200, instances: 21284, batches: 6, active: true,
          fillPct: 37.2, gridPct: 39, attempts: 500, maxAttempts: 457600, unplaced: 35916,
          attemptBudgetExhausted: false, rejectionReasons: { terrainOrSlope: 210, occupiedGridCell: 150, minimumSpacing: 40, treeClearance: 50, rockClearance: 20, trailClearance: 10, settlementClearance: 10, worldColliderClearance: 10 } },
        { islandIndex: 1, name: "Costa de Skall", target: 6510, instances: 4928, batches: 4, active: true,
          fillPct: 75.7, gridPct: 78, attempts: 12000, maxAttempts: 52080, unplaced: 1582,
          attemptBudgetExhausted: false, rejectionReasons: { terrainOrSlope: 4000, occupiedGridCell: 2500, minimumSpacing: 1800, treeClearance: 700, rockClearance: 200, trailClearance: 80, settlementClearance: 60, worldColliderClearance: 50 } }
      ]
    }
  },
  agents: [
    { name: "Eira", specialization: "Costa y pisadas", severity: "ok", summary: "Medición costera.", issues: [], missing: [], readings: { wetSteps: 0 } },
    { name: "Sól", specialization: "Vegetación y fluidez", severity: "ok", summary: "Medición de vegetación.", issues: [], missing: [], readings: { grassInstances: 21284, frameTimeP95Ms: 55.4 } },
    { name: "Ulf", specialization: "Física y cimentación", severity: "ok", summary: "Rutas físicas.", issues: [], missing: [], readings: { structures: [] } },
    { name: "Týr", specialization: "Inventario y contenido del mundo", severity: "ok", summary: "Inventario.", issues: [], missing: [], readings: { inventoryCount: 2154 } }
  ],
  limitations: ["La patrulla conmuta la isla visible y confirma trece campos de hierba residentes simultáneamente."]
};
const currentPatrolAnalysis = Core.analyzeObserverPatrol(currentPatrolReport, currentGameVersion);
assert.ok(currentPatrolAnalysis, "The current physical-guard patrol report mode must be accepted.");
assert.equal(currentPatrolAnalysis.world.observationCoverageComplete, true);
assert.equal(currentPatrolAnalysis.world.physicalRouteSupported, true);
assert.equal(currentPatrolAnalysis.world.physicalRouteTested, true);
assert.equal(currentPatrolAnalysis.world.physicalRouteComplete, true);
assert.equal(currentPatrolAnalysis.world.physicalRoutes.length, 13);
assert.equal(currentPatrolAnalysis.world.completedPhysicalRoutes, 13);
assert.equal(currentPatrolAnalysis.world.physicalRouteCoverageComplete, true);
const unverifiedPhysicalRouteReport = JSON.parse(JSON.stringify(currentPatrolReport));
unverifiedPhysicalRouteReport.world.physicalRouteTested = false;
assert.equal(Core.analyzeObserverPatrol(unverifiedPhysicalRouteReport, currentGameVersion).world.physicalRouteCoverageComplete, false,
  "A route list alone must not certify physical patrol coverage without explicit tested/completed flags.");
assert.equal(currentPatrolAnalysis.world.physicalRoutes[0].npcId, "VillageGuard0");
assert.equal(currentPatrolAnalysis.world.grassStreaming.sequential, false);
assert.equal(currentPatrolAnalysis.world.grassStreaming.preloaded, true);
assert.equal(currentPatrolAnalysis.world.grassStreaming.residentIslands, 13);
assert.equal(currentPatrolAnalysis.world.grassStreaming.residentBatches, 10);
assert.equal(currentPatrolAnalysis.world.grassStreaming.measuredIslands, 2);
assert.equal(currentPatrolAnalysis.world.grassStreaming.targetInstances, 63710);
assert.equal(currentPatrolAnalysis.world.grassStreaming.placedInstances, 26212);
assert.equal(currentPatrolAnalysis.world.grassStreaming.coveragePercent, 41.1);
assert.equal(currentPatrolAnalysis.world.grassStreaming.islands[0].attempts, 500);
assert.equal(currentPatrolAnalysis.world.grassStreaming.islands[0].maxAttempts, 457600);
assert.equal(currentPatrolAnalysis.world.grassStreaming.islands[0].rejectionReasons.terrainOrSlope, 210);
assert.equal(currentPatrolAnalysis.world.grassStreaming.belowTargetIslands.length, 2);
assert.equal(currentPatrolAnalysis.world.grassStreaming.belowTargetIslands.length, 2);
assert.equal(currentPatrolAnalysis.world.grassStreaming.belowTargetIslands[0].coveragePercent, 37.2);
assert.ok(currentPatrolAnalysis.cautions.some(item => item.includes("residente simultáneamente")));
assert.ok(!currentPatrolAnalysis.cautions.some(item => item.includes("streaming secuencial")));
assert.ok(currentPatrolAnalysis.cautions.some(item => item.includes("no prueban navegación entre islas")));
assert.equal(currentPatrolAnalysis.sameBuild, true);
const patrolUlf = patrolAnalysis.agents.find(agent => agent.name === "Ulf");
assert.equal(patrolUlf.issues[0].position.x, 146);
assert.equal(patrolUlf.issues[0].position.z, -132);
assert.equal(patrolUlf.issues[0].position.islandIndex, 4);
assert.equal(patrolUlf.issues[1].position.x, 13.69, "A measured footing gap must be matched to the correct structure on the same island.");
assert.equal(patrolUlf.issues[1].position.z, -4.35);
assert.ok(patrolUlf.issues[1].nextStep.includes("puntos de apoyo"));

assert.ok(patrolAnalysis.cautions.some(item => item.includes("no al build actual")));
assert.ok(patrolAnalysis.cautions.some(item => item.includes("GPU Adreno")));
assert.ok(patrolAnalysis.cautions.some(item => item.includes("no se reasignan automáticamente")),"Patrol assignments must remain distinct from match specialist roles.");
assert.equal(Core.analyzeObserverPatrol(Object.assign({}, patrolFixture, { mode: "gameplay-session" }), "0.6.302"), null,
  "Only the explicitly read-only observer patrol format may enter the patrol report.");
const memoryWithPatrol = Core.analyzeSessionIntelligence(integratedReport, [
  { id: "session-event", source: "npc", kind: "observation", roleId: "terrain-structures",
    summary: "Observación de esta partida.", status: "observed", createdAt: new Date().toISOString(),
    evidence: { sessionId: integratedReport.sessionId } },
  { id: "patrol-event", source: "system", kind: "diagnosis", roleId: "general",
    summary: "Resultado de patrulla independiente.", status: "critical", createdAt: new Date().toISOString(),
    evidence: { source: "observer-patrol", patrolRunId: patrolAnalysis.runId } }
]);
assert.equal(memoryWithPatrol.autonomy.specialistEvents, 1,
  "Independent observer patrol memory must never be counted as a same-session NPC observation.");

const incompleteWorldReport = JSON.parse(JSON.stringify(integratedReport));
incompleteWorldReport.sessionId = "session-incomplete-world-evidence";
incompleteWorldReport.finalWorldInspection.dataQuality.fullMeshInventory = false;
incompleteWorldReport.finalWorldInspection.dataQuality.colliderInventoryComplete = false;
incompleteWorldReport.finalWorldInspection.collisions.invalidPositionCount = null;
incompleteWorldReport.finalWorldInspection.terrainObjects.fullyBuriedCount = 0;
incompleteWorldReport.finalWorldInspection.terrainObjects.penetratingCount = 0;
const incompleteUlf = Core.analyzeSessionIntelligence(incompleteWorldReport, []).specialists.find(agent => agent.id === "ulf");
assert.equal(incompleteUlf.status, "sin-datos-suficientes",
  "A missing mesh/collider inventory must never be treated as a clean world inspection.");
assert.equal(incompleteUlf.confidence, null,
  "An incomplete world inspection must not receive a positive confidence score.");
assert.equal(incompleteUlf.evidence.invalidColliders, null,
  "Missing collider measurements must remain null rather than being rewritten as zero.");
assert.ok(incompleteUlf.evidence.missingRequirements.some(item => item.includes("Inventario completo de mallas")));
assert.ok(incompleteUlf.evidence.missingRequirements.some(item => item.includes("Inventario completo de colisionadores")));
const knownDefectWithIncompleteInventory = JSON.parse(JSON.stringify(incompleteWorldReport));
knownDefectWithIncompleteInventory.finalWorldInspection.terrainObjects.fullyBuriedCount = 1;
knownDefectWithIncompleteInventory.finalWorldInspection.terrainObjects.items[0].status = "fully-buried";
const knownDefectUlf = Core.analyzeSessionIntelligence(knownDefectWithIncompleteInventory, []).specialists.find(agent => agent.id === "ulf");
assert.equal(knownDefectUlf.status, "necesita-revision",
  "Known positive defects must remain visible even when another inventory is incomplete.");
assert.equal(knownDefectUlf.evidence.worldComplete, false);

const noWorldIntelligence = Core.analyzeSessionIntelligence({
  sessionId: "session-without-world", samples: [], finalWorldInspection: null
}, []);
assert.equal(noWorldIntelligence.specialists.find(agent => agent.id === "ulf").status, "sin-datos-suficientes",
  "Missing world capture must never be reported as a clean inspection.");

assert.ok(runtimeSource.includes("function isInspectorCenterPath()"));
const gameWindow = {
  location: { pathname: "/Minimo-android/guest/" },
  ELSN_NPC_AGENT_CORE: Core,
  indexedDB: { open() { throw new Error("NPC memory must not open from a gameplay page."); } }
};
vm.runInNewContext(runtimeSource, { window: gameWindow });
assert.equal(gameWindow.__ELSN_NPC_AGENT_SYSTEM__, undefined,
  "The specialists must not initialize while the player is on a game route.");

assert.ok(runtimeSource.includes("Core.SPECIALISTS.map"));
assert.doesNotMatch(runtimeSource, /context\.getCivilianRoster|npc\.aiAgent/,
  "Inspector specialists must not be assigned to game civilians.");
assert.ok(recorderSource.includes("elsn-game-session-reports"));
assert.ok(recorderSource.includes("window.top !== window.self"),"Inspector diagnostic iframes must not be misclassified as player sessions.");
assert.ok(recorderSource.includes("MAX_SAMPLES_PER_SESSION = 1440"));
assert.ok(recorderSource.includes("MAX_STORED_SESSIONS = 20"));
assert.ok(recorderSource.includes('classList.contains("game-running")'));
assert.ok(recorderSource.includes("player && player.actor && player.actor.position,\n      player"),"Session reports must capture the actual x/y/z player position exposed by the game health API.");
assert.doesNotMatch(recorderSource, /BABYLON|MeshBuilder|new B\.Mesh/,
  "Session recording must not create game meshes or characters.");
assert.ok(inspectorHtml.includes('id="inteligencia-npc"'));
assert.ok(inspectorHtml.includes('id="npcAgentsSpecialists"'));
assert.ok(inspectorHtml.includes("npc-agents.js?v=4"));
const inspectorAppSource = fs.readFileSync("inspector/npc-agents.js", "utf8");
assert.ok(inspectorAppSource.includes("Guardar informe JSON"));
assert.ok(inspectorAppSource.includes("downloadJson"));
assert.ok(inspectorAppSource.includes("Ver informe técnico y coordenadas"));


console.log("NPC agent core contract: all checks passed.");

assert.match(runtimeSource, /cursorAvailable: Boolean\(state\.bridge\.cursor\)/,
  "The public bridge snapshot may expose cursor presence, not the opaque cursor value.");
assert.doesNotMatch(runtimeSource, /bridge: Object\.assign\(\{\}, state\.bridge/,
  "getSnapshot/exportSnapshot must not serialize the live bridge CSRF token.");
assert.match(runtimeSource, /credentials: "include"/,
  "The external bridge must continue using its authenticated session.");
assert.match(runtimeSource, /"X-CSRF-Token": state\.bridge\.csrfToken/,
  "Task submission must retain explicit CSRF protection.");


const Triage = require("./diagnostic-triage-core.js");
const triageBase = Date.parse("2026-12-08T05:00:00.000Z");
const triageSamples = Array.from({length:8},(_,index)=>({
  capturedAt:new Date(triageBase+index*5000).toISOString(),
  targetFps:60,
  fps:22,
  frameTiming:{samples:60,averageMs:31,p50Ms:29,p95Ms:44,p99Ms:61,maxMs:88},
  cpu:{preWorldMaintenanceMs:4,worldUpdateMs:13,renderCpuMs:12},
  gpu:{frameMs:12,sceneRenderMs:9},
  sceneTimings:{activeMeshesEvaluationMs:5,renderTargetsMs:2,shaderCompilationMs:index===5?9:0},
  scene:{meshCount:5100,activeMeshes:1600,renderDpr:3.75,renderWidth:1440,renderHeight:3120,gpuRenderer:"Qualcomm Adreno 840",graphicsProfile:"quality"},
  subsystems:{waterUpdateMs:4,waterNormalMs:1.2},
  waterDiagnostics:{available:true,measurements:{wetSteps:5,activeSplashParticles:20}},
  modelLoading:{optionalNpc:{state:index===4?"optional-failed":"ready-after-entry",error:index===4?"GLB parse failed":null}},
  longTasks:{count:index===3?1:0,maximumDurationMs:index===3?132:0,totalDurationMs:index===3?132:0},
  playerPosition:{x:125.5,y:4.2,z:-88.1,islandIndex:3}
}));
const triageReport={
  sessionId:"triage-session-01",gameBuild:"0.6.379",
  device:{userAgent:"Android Chrome test",gpuRenderer:"Qualcomm Adreno 840",renderer:"Qualcomm Adreno 840",devicePixelRatio:3.75,hardwareConcurrency:8,deviceMemoryGB:12,screen:{width:1440,height:3120}},
  samples:triageSamples,
  longTasks:[{capturedAt:triageSamples[3].capturedAt,durationMs:132,attribution:[{name:"npc-dialogue-runtime.js"}]}],
  runtimeErrors:[
    {capturedAt:new Date(triageBase+15000).toISOString(),kind:"javascript",message:"NPC update rejected invalid state",source:"index.html",line:1200},
    {capturedAt:new Date(triageBase+16000).toISOString(),kind:"resource-load",message:"GLB import failed",resourcePath:"assets/npc/knight.glb"},
    {capturedAt:new Date(triageBase+17000).toISOString(),kind:"resource-load",message:"Texture response failed",resourcePath:"assets/textures/rock-normal.ktx"}
  ],
  summary:{longAnimationFrameDiagnostics:{supported:true,count:3,maximumDurationMs:140,totalBlockingDurationMs:250,scripts:[{source:"npc-dialogue-runtime.js"}]},performanceDiagnosis:{
    phaseCosts:[
      {id:"npc-update",label:"Personajes e inteligencia",samples:40,meanMs:11,p95Ms:17,maxMs:24},
      {id:"water-update",label:"Actualización del agua",samples:40,meanMs:4,p95Ms:6,maxMs:8}
    ],
    worstMoments:[{capturedAt:triageSamples[3].capturedAt,p95Ms:44,topPhase:{id:"npc-update"},location:triageSamples[3].playerPosition}],
    longTasks:{top:[{capturedAt:triageSamples[3].capturedAt,durationMs:132,attribution:[{name:"npc-dialogue-runtime.js"}]}]}
  }},
  finalWorldInspection:{
    capturedAt:triageSamples[7].capturedAt,
    dataQuality:{fullMeshInventory:true,islandRegistryComplete:true},
    terrainObjects:{complete:true,fullyBuriedCount:2,penetratingCount:1,items:[
      {name:"House_3",status:"fully-buried",worldPosition:{x:120,y:2,z:-80},nearestIsland:{name:"Island 3"}},
      {name:"Hall_3",status:"penetrates-terrain",worldPosition:{x:122,y:3,z:-81},nearestIsland:{name:"Island 3"}}
    ]},
    meshes:{included:true,invalidTransformCount:0},
    collisions:{invalidPositionCount:0},
    structureAudit:{visibleInvalidAfterRepair:0,unsafeVisibleBeforeRepair:0},
    textures:{count:80,pendingCount:0,unknownReadinessCount:1,items:[{name:"rock-normal",ready:null}]}
  }
};
const triage= Triage.analyzeReport(triageReport,[]);
assert.ok(triage.summary.incidentCount>=5,"The triage core must convert measured failures into separate actionable incidents.");
assert.ok(triage.incidents.some(item=>item.code==="frame-budget-overrun"&&item.owner==="Eira"),"Frame pacing incidents must route to Eira.");
assert.ok(triage.incidents.some(item=>item.code==="phase-hotspot:npc-update"&&item.owner==="Eira"),"Detailed internal phase hot spots must be routed with their exact phase ID.");
assert.ok(triage.incidents.some(item=>item.code==="water-update-cost"&&item.owner==="Sól"),"Water CPU cost must route to Sól without declaring it the only cause.");
assert.ok(triage.incidents.some(item=>item.code==="buried-terrain-object"&&item.owner==="Ulf"),"Terrain defects must route to Ulf.");
assert.ok(triage.incidents.some(item=>item.code==="texture-readiness-incomplete"&&item.owner==="Týr"),"Unknown texture readiness must remain a review finding for Týr.");
assert.ok(triage.incidents.some(item=>item.code==="deferred-model-load-failed"&&item.owner==="Eira"),"Deferred NPC/GLB failures must route to the performance and asset-loading specialist.");
assert.ok(triage.incidents.some(item=>item.code==="model-asset-load-errors"&&item.owner==="Eira"),"GLB and actor import failures must not be assigned to the texture specialist.");
assert.ok(triage.incidents.some(item=>item.code==="visual-asset-load-errors"&&item.owner==="Týr"),"Texture and material failures must route to Týr.");
assert.ok(triage.incidents.some(item=>item.code==="main-thread-long-task"),"Long-task evidence must survive live and full-session capture.");
assert.ok(triage.incidents.some(item=>item.code==="runtime-errors"),"Runtime exceptions must become a separate actionable issue.");
assert.ok(triage.incidents.some(item=>item.code==="long-animation-frame"),"Long Animation Frames must be attributed separately from GPU timings.");
assert.ok(triage.tasks.every(task=>task.acceptanceCriteria.length>0&&task.requiredEvidence.length>0&&task.verificationRequired),"Every proposed specialist task must have an explicit close-out checklist.");
assert.ok(triage.tasks.some(task=>task.ownerRole==="terrain-structures"&&task.sessionId==="triage-session-01"),"Tasks must carry their specialist owner and originating session ID.");
const triagePrevious=JSON.parse(JSON.stringify(triageReport));
triagePrevious.sessionId="triage-session-previous";
const recurringTriage=Triage.analyzeReport(triageReport,[triageReport,triagePrevious]);
assert.ok(recurringTriage.incidents.find(item=>item.code==="frame-budget-overrun").independentSessions>=2,
  "Comparable independent sessions must raise recurrence evidence.");
const liveIncidentReport={
  sessionId:"live-incident-01",gameBuild:"0.6.379",
  samples:triageSamples.slice(-4).map(sample=>({
    capturedAt:sample.capturedAt,
    game:{
      gameStarted:true,reportedGameTargetFps:60,
      frameTiming:{sampleCount:60,p50Ms:30,p95Ms:48,p99Ms:61,maxMs:88},
      measurements:{fps:21,worldUpdateMs:14,renderCpuMs:12,gpuFrameMs:12,jsHeapUsedMB:720,meshCount:5000,renderDpr:3.75},
      device:{userAgent:"Android Chrome test",gpuRenderer:"Qualcomm Adreno 840"}
    },
    longTasks:{count:1,maximumDurationMs:99,totalDurationMs:99}
  }))
};
const liveTriage=Triage.analyzeReport(liveIncidentReport,[]);
assert.ok(liveTriage.incidents.some(item=>item.code==="main-thread-long-task"),
  "The momentary FPS incident capture must preserve long-task summaries without requiring a full session report.");
assert.ok(liveTriage.incidents.some(item=>item.code==="frame-budget-overrun"),
  "The momentary FPS incident capture must reuse the same triage rules as stored sessions.");
const incompleteTriage=Triage.analyzeReport({sessionId:"incomplete",gameBuild:"0.6.379",samples:[]},[]);
assert.ok(incompleteTriage.evidenceGaps.length>0,"Missing telemetry must produce evidence gaps, not a clean verdict.");
assert.equal(Triage.validateTaskResult({status:"completed",evidence:{verification:{passed:true,testName:"suite",commitSha:"abcdef1234567"}}}).verified,false,
  "A completed status without an HTTPS artifact must not verify a repair.");
assert.equal(Triage.validateTaskResult({status:"completed",evidence:{verification:{passed:true,testName:"suite",commitSha:"abcdef1234567",artifactUrl:"https://github.com/example/reports/artifact.zip"}}}).verified,true,
  "A repair may be verified only with a passing test, valid commit SHA and HTTPS artifact.");
const structuredTask=Core.normalizeTask({
  goal:"Revisar el hotspot de NPC",detail:"Comparar timings antes/después",action:"investigate",
  priority:"P1",issueCode:"phase-hotspot:npc-update",sessionId:"triage-session-01",gameBuild:"0.6.379",
  evidenceRefs:["2026-12-08T05:00:00.000Z"],acceptanceCriteria:["p95 baja"],requiredEvidence:["artefacto de prueba"],verificationRequired:true
},Core.SPECIALISTS[0]);
assert.equal(structuredTask.ok,true);
assert.equal(structuredTask.task.priority,"P1");
assert.equal(structuredTask.task.issueCode,"phase-hotspot:npc-update");
const completedWithoutProof=Core.normalizeRemoteEnvelope({protocolVersion:Core.PROTOCOL_VERSION,events:[{
  id:"task-result-incomplete",kind:"task-result",status:"completed",summary:"Arreglado",
  evidence:{verification:{passed:true,testName:"suite",commitSha:"abcdef1234567"}}
}]});
assert.equal(completedWithoutProof.events[0].status,"needs-verification",
  "External specialists cannot close a task by claiming completion without its artifact.");
const completedWithProof=Core.normalizeRemoteEnvelope({protocolVersion:Core.PROTOCOL_VERSION,events:[{
  id:"task-result-verified",kind:"task-result",status:"completed",summary:"Reparación probada",
  evidence:{verification:{passed:true,testName:"mobile-runtime-suite",commitSha:"abcdef1234567",artifactUrl:"https://github.com/example/reports/artifact.zip"}}
}]});
assert.equal(completedWithProof.events[0].status,"verified");
const integratedTriageIntelligence=Core.analyzeSessionIntelligence(triageReport,[],[]);
assert.ok(integratedTriageIntelligence.diagnosticTriage.summary.incidentCount>0);
assert.ok(integratedTriageIntelligence.specialists.find(agent=>agent.id==="eira").diagnosticTasks.length>0);
assert.equal(integratedTriageIntelligence.autonomy.automaticCodeChanges,false);

const forgedVerified=Core.normalizeRemoteEnvelope({protocolVersion:Core.PROTOCOL_VERSION,events:[{
  id:"task-result-forged-verified",kind:"task-result",status:"verified",summary:"Dice estar verificado",
  evidence:{verification:{passed:true,testName:"suite",commitSha:"abcdef1234567"}}
}]});
assert.equal(forgedVerified.events[0].status,"needs-verification",
  "Even an explicit verified status must be downgraded when the HTTPS artifact is absent.");
