import assert from 'node:assert/strict';
import { validatePatrolReport } from './validate_explorer_patrol_report.mjs';

const build = '0.6.408';
const sha = 'abc123candidate';
const runId = '12345';
function fixture() {
  return {
    schema: 1,
    project: 'EL SIN NOMBRE',
    mode: 'test-only-camera-observation-and-physical-guard-routes',
    build,
    run: { id: runId, sha },
    verdict: 'passed',
    gameplay: { gameRunning: true, gameStarted: true },
    failures: [],
    pageErrors: [],
    consoleErrors: [],
    world: {
      expectedIslands: 13,
      observedIslands: 13,
      garrisonRouteRecovery: { checked: 13, failed: [] },
      physicalRouteSupported: true,
      physicalRouteTested: true,
      physicalRouteComplete: true,
      islands: Array.from({ length: 13 }, (_, index) => ({
        island: { index, name: 'Isla ' + (index + 1) },
        cameraVerified: true
      })),
      physicalRoutes: Array.from({ length: 13 }, (_, islandIndex) => ({
        islandIndex, accepted: true, status: 'complete',
        plannedPathLengthMeters: 2, minimumTravelMeters: 1.6,
        traveledMeters: 1.7, maxDisplacementMeters: 1.2,
        completedWaypoints: 4, totalWaypoints: 4,
        finalDisplacementMeters: 0.1
      }))
    },
    agents: [
      { id: 'eira', name: 'Eira', summary: 'Costa observada', readings: { wetSteps: 0 }, issues: [], missing: [] },
      { id: 'sol', name: 'Sól', summary: 'Vegetación medida', readings: { grassInstances: 100 }, issues: [], missing: [] },
      { id: 'ulf', name: 'Ulf', summary: 'Rutas completadas', readings: { physicalRouteComplete: true }, issues: [], missing: [] },
      { id: 'tyr', name: 'Týr', summary: 'Inventario medido', readings: { inventoryCount: 20 }, issues: [], missing: [] }
    ]
  };
}

const valid = validatePatrolReport(fixture(), { expectedBuild: build, expectedSha: sha, expectedRunId: runId });
assert.equal(valid.valid, true);
assert.equal(valid.summary.observedIslands, 13);
assert.equal(valid.summary.completedRoutes, 13);

const missingUlfEvidence = fixture();
missingUlfEvidence.agents[2].issues = [{
  severity: 'critical', title: 'Cimentación fuera de tolerancia',
  detail: 'La medida supera el umbral.', islandIndex: 0
}];
assert.equal(validatePatrolReport(missingUlfEvidence, { expectedBuild: build }).valid, false,
  'Ulf findings must retain a real source, island and world coordinates.');

const verifiedUlfEvidence = fixture();
verifiedUlfEvidence.agents[2].issues = [{
  severity: 'critical', title: 'Cimentación fuera de tolerancia',
  detail: 'La medida supera el umbral.', islandIndex: 0,
  evidence: { source: 'houses', name: 'Aldea · cabaña 1', islandIndex: 0, x: 13.69, z: -4.35, cause: 'foundation-base-offset' }
}];
assert.equal(validatePatrolReport(verifiedUlfEvidence, { expectedBuild: build }).valid, true,
  'Ulf findings with source, island and coordinates must remain valid evidence.');

const missingRoute = fixture();
missingRoute.world.physicalRoutes.pop();
assert.equal(validatePatrolReport(missingRoute, { expectedBuild: build }).valid, false);

const stalledRoute = fixture();
stalledRoute.world.physicalRoutes[3].traveledMeters = 0.2;
assert.equal(validatePatrolReport(stalledRoute, { expectedBuild: build }).valid, false);

const wrongBuild = fixture();
wrongBuild.build = '0.6.407';
assert.equal(validatePatrolReport(wrongBuild, { expectedBuild: build }).valid, false);

const missingSpecialist = fixture();
missingSpecialist.agents = missingSpecialist.agents.filter(agent => agent.id !== 'tyr');
assert.equal(validatePatrolReport(missingSpecialist, { expectedBuild: build }).valid, false);

const emptySpecialist = fixture();
emptySpecialist.agents[2].readings = {};
assert.equal(validatePatrolReport(emptySpecialist, { expectedBuild: build }).valid, false);

const issueFinding = fixture();
issueFinding.verdict = 'issues-found';
issueFinding.agents[3].issues = [{ severity: 'warning', title: 'Textura con aviso', detail: 'La lectura indica una incidencia.' }];
const findingResult = validatePatrolReport(issueFinding, { expectedBuild: build });
assert.equal(findingResult.valid, true, 'A real finding is evidence, not a malformed report.');
assert.equal(findingResult.summary.reportedIssues, 1);
assert.ok(findingResult.warnings.some(warning => warning.includes('incidencias')));

const unknownSensors = fixture();
unknownSensors.agents[0].missing = ['wetSteps'];
const unknownResult = validatePatrolReport(unknownSensors, { expectedBuild: build });
assert.equal(unknownResult.valid, true, 'Missing values remain explicit; they are not fabricated as zero.');
assert.equal(unknownResult.summary.missingReadings, 1);
assert.ok(unknownResult.warnings.some(warning => warning.includes('no disponibles')));

console.log('Explorer patrol report validation contracts: OK');
