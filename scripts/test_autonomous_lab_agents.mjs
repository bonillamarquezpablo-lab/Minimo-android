import assert from 'node:assert/strict';
process.env.AUTONOMOUS_AGENTS_TEST = '1';
const { analyzeEvidence } = await import('./autonomous-lab-agents.mjs');

const empty = analyzeEvidence({});
assert.equal(empty.summary.phases, 0);
assert.equal(empty.summary.failed, 0);
assert.ok(empty.summary.evidenceMissing.length >= 1);
assert.equal(empty.agents.find(agent => agent.id === 'npc-performance').status, 'insufficient-data');
assert.equal(empty.autonomy.sourceCodeModification, false);

const report = analyzeEvidence({
  unified: {
    level: 'deep',
    results: {
      fauna: {
        verdict: 'failed', animalCount: 8, captureCount: 1,
        failures: [{ code: 'fauna-raster-silhouette-invalid', animal: 'RealSeagullActor_0', angle: 'front', imageIntegrity: { changedPixels: 0, widthPx: 0, heightPx: 0, rasterFillRatio: 0 }, diagnosticImage: 'RealSeagullActor_0-front-rejected.png' }]
      }
    },
    phases: [
      { name: 'Arranque', script: 'startup.mjs', status: 'passed', durationMs: 1000 },
      { name: 'Costas', script: 'coastal.mjs', status: 'failed', error: 'capture timeout' },
      { name: 'Comparación Hrafn', script: 'hrafn.mjs', status: 'skipped' },
      { name: 'Fase nueva', script: 'new-phase.mjs', status: 'not-run' }
    ]
  },
  player: { finalState: { modelReady: true }, npcVisualDiagnostics: {
    warriors: [
      { name: 'VillageGuard0_0', distanceToPlayer: 12, modelType: 'procedural-fallback', visualPresent: false, renderable: false, rootHierarchy: [{ name: 'EnemyHumanModelRoot_0', enabled: false }] },
      { name: 'VillageGuard0_1', distanceToPlayer: 24, modelType: 'glb', visualPresent: true, renderable: true, realModelVisible: true },
      { name: 'VillageGuard12_1', distanceToPlayer: 320, modelType: 'missing', visualPresent: false, renderable: false, rootHierarchy: [{ name: 'VillageGuard12_1', enabled: true }] }
    ],
    civilians: [
      { name: 'Villager_0_0', distanceToPlayer: 16, visualPresent: true, renderable: true, modelType: 'glb' },
      { name: 'Villager_2_0', distanceToPlayer: 97.75, visualPresent: false, renderable: true, modelType: 'glb' },
      { name: 'Villager_12_1', distanceToPlayer: 280, visualPresent: false, renderable: false, modelType: 'missing' }
    ],
    hostileEntities: [{ name: 'Raider_12_0', role: 'hostile-warrior', visualPresent: false, renderable: false, modelType: 'missing' }]
  }, visualActorAcceptance: { before: { playerClub: { holderParentIsModelPivot: false, holderHandDistance: 2.1 } } } },
  texture: { readiness: { pendingTextures: ['missing-a.png'] } },
  grounding: { verdict: 'misaligned', summary: { errors: 1 } },
  coastal: { captureCount: 4 },
  custom: { shots: { captured: 3, planned: 3 }, structures: [{ id: 'hut-1' }] },
  beforeAfter: { builds: { before: { performance: { averageFps: 60 } }, after: { performance: { averageFps: 52, frameTimeP95Ms: 19.5 } } } },
  files: ['custom-scene-captures/contact-sheet.png']
});

assert.equal(report.summary.passed, 1);
assert.equal(report.summary.failed, 1);
assert.equal(report.summary.skipped, 1);
assert.equal(report.summary.unknown, 1);
assert.equal(report.agents.find(agent => agent.id === 'npc-validation').status, 'issues-found');
assert.ok(report.agents.find(agent => agent.id === 'npc-validation').findings.some(finding => finding.status === 'unknown-phase-status'));
assert.ok(report.agents.find(agent => agent.id === 'npc-performance').findings.some(finding => finding.metric === 'frameTimeP95' && finding.value === 19.5));
assert.ok(report.tasks.some(task => task.id === 'investigate-coastal-mjs'));
assert.ok(report.tasks.some(task => task.id === 'investigate-fps-regression'));
assert.ok(report.tasks.some(task => task.id === 'inspect-world-grounding'));
assert.equal(report.summary.faunaVerdict, 'failed');
assert.equal(report.summary.faunaFailures, 1);
assert.equal(report.summary.invalidFaunaRasters, 1);
assert.equal(report.summary.nearbyWarriors, 2);
assert.equal(report.summary.visibleGlbWarriors, 1);
assert.equal(report.summary.invisibleWarriors, 1);
assert.equal(report.summary.nearbyCivilians, 1, 'A renderable civilian outside the 90 m hide radius must not be classified as nearby.');
assert.equal(report.summary.invisibleCivilians, 0, 'A deliberately culled civilian at 97.75 m is not a nearby missing-body regression.');
assert.ok(report.tasks.some(task => task.id === 'repair-fauna-visibility' && task.priority === 'P1'));
assert.ok(report.tasks.some(task => task.id === 'inspect-npc-full-roster-visual-hierarchy' && task.priority === 'P1'));
assert.ok(report.tasks.some(task => task.id === 'repair-player-weapon-attachment' && task.priority === 'P2'));
assert.ok(report.agents.find(agent => agent.id === 'npc-visual-quality').findings.some(finding => finding.metric === 'unrenderableCharacterRoster' && finding.value === 4));
assert.ok(report.agents.find(agent => agent.id === 'npc-world-geometry').findings.some(finding => finding.metric === 'unrenderableCharacterRoster'));
assert.ok(report.agents.find(agent => agent.id === 'npc-visual-quality').findings.some(finding => finding.status === 'confirmed-raster-failure' && finding.animal === 'RealSeagullActor_0'));
assert.ok(report.agents.find(agent => agent.id === 'npc-validation').findings.some(finding => finding.status === 'failed-visual-acceptance'));
assert.ok(report.agents.find(agent => agent.id === 'npc-world-geometry').findings.some(finding => finding.metric === 'invisibleNearbyWarriors'));
assert.equal(report.agents.find(agent => agent.id === 'npc-performance').status, 'evidence-found');
assert.equal(report.agents.find(agent => agent.id === 'npc-world-geometry').status, 'evidence-found');
const visual = report.agents.find(agent => agent.id === 'npc-visual-quality');
assert.ok(visual.findings.some(finding => finding.metric === 'sceneCaptures' && finding.value === 3));
assert.ok(visual.findings.some(finding => finding.metric === 'coastalCaptures' && finding.value === 4));
assert.ok(visual.findings.some(finding => finding.metric === 'sceneContactSheet' && finding.value === 'available'));
assert.equal(report.autonomy.deployment, false);

const partialNpcReport = analyzeEvidence({
  player: { npcVisualDiagnostics: {} }
});
const partialVisual = partialNpcReport.agents.find(agent => agent.id === 'npc-visual-quality');
const partialQa = partialNpcReport.agents.find(agent => agent.id === 'npc-validation');
assert.equal(partialNpcReport.summary.warriors, null);
assert.equal(partialNpcReport.summary.civilians, null);
assert.equal(partialNpcReport.summary.hostileWarriors, null);
assert.deepEqual(partialNpcReport.summary.missingNpcRosters, ['warriors', 'civilians', 'hostileEntities']);
assert.ok(!partialVisual.findings.some(finding =>
  ['warriorRoster', 'civilianRoster', 'hostileWarriorRoster'].includes(finding.metric)
));
assert.ok(partialVisual.findings.some(finding =>
  finding.status === 'visual-evidence-incomplete' &&
  finding.missingRosters.includes('warriors')
));
const partialNpcQa = partialQa.findings.find(finding =>
  finding.phase === 'complete-warrior-civilian-and-hostile-roster'
);
assert.equal(partialNpcQa.warriors, null);
assert.equal(partialNpcQa.civilians, null);
assert.equal(partialNpcQa.hostileWarriors, null);
assert.equal(partialNpcQa.status, 'incomplete-npc-visual-evidence');
assert.ok(partialNpcReport.tasks.some(task => task.id === 'collect-warrior-visual-evidence'));

console.log('Autonomous specialist agent contracts: OK');
