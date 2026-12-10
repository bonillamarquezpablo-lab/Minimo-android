const assert = require('node:assert/strict');
const fs = require('node:fs');

const dashboard = fs.readFileSync('inspector/npc-agents.js', 'utf8');
const html = fs.readFileSync('inspector/index.html', 'utf8');
const coordinator = fs.readFileSync('scripts/autonomous-lab-agents.mjs', 'utf8');
const runtime = fs.readFileSync('scripts/npc-agent-runtime.js', 'utf8');

assert.ok(dashboard.includes('inspector-status/latest-agents.json'),
  'The NPC Inspector must read the latest specialist report published by the laboratory.');
assert.ok(dashboard.includes('async function loadSpecialistReport()') &&
  dashboard.includes('kind !== "autonomous-specialist-agent-report"'),
  'The dashboard must validate the published specialist report before importing it.');
assert.ok(dashboard.includes('async function importAutonomousTasks(report)') &&
  dashboard.includes('const submitted = await API.submitTask(agent.id, {') &&
  dashboard.includes('acceptanceCriteria, requiredEvidence, verificationRequired: true') &&
  dashboard.includes('API.remember({'),
  'Evidence-backed tasks must be assigned to the matching NPC, include acceptance criteria and required proof, and be persisted in specialist memory.');
assert.ok(dashboard.includes('autonomous-task:') &&
  dashboard.includes('function stableTaskEvidenceHash(value)') &&
  dashboard.includes('stableTaskEvidenceHash(text(task.evidence || "no-evidence"))') &&
  dashboard.includes('const ownerRoles =') &&
  dashboard.includes('npc-performance') &&
  dashboard.includes('npc-visual-quality') &&
  dashboard.includes('npc-world-geometry') &&
  dashboard.includes('npc-validation'),
  'Task imports must be deduplicated and routed to Eira, Sól, Ulf and Týr by specialist role.');
assert.ok(dashboard.includes('renderAutonomousTasks(specialistReport)') &&
  dashboard.includes('const labAgent = specialistReport?.agents?.find(item => item.id === owner)') &&
  dashboard.includes('const assignedTasks = (specialistReport?.tasks || []).filter(task => task.owner === owner)') &&
  html.includes('id="npcAgentsTasks"'),
  'The Inspector must display each NPC current findings, assigned tasks and the task queue.');
assert.ok(coordinator.includes("writeReport('latest-agents.json'") &&
  coordinator.includes("JSON.stringify(report, null, 2) + '\\n'"),
  'The laboratory coordinator must publish valid JSON bytes and a stable latest-report pointer for the Inspector.');
assert.ok(runtime.includes('async function submitTask(agentId, input)') &&
  runtime.includes('state.outbox.set(task.id, task)'),
  'The NPC runtime must persist specialist tasks in its outbox for an optional authenticated bridge.');
assert.ok(dashboard.includes('action: "investigate"') &&
  !dashboard.includes('action: "propose-fix"'),
  'Automatically imported tasks may investigate and diagnose but must not authorize automatic code changes.');

console.log('NPC specialist dashboard and task-queue contracts: OK');
