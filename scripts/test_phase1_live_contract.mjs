import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../inspector/phase1-live.js', import.meta.url), 'utf8');
const html = fs.readFileSync(new URL('../inspector/index.html', import.meta.url), 'utf8');
assert.match(source, /normalizeGameTelemetry/);
assert.match(source, /analyzeFrameStability/);
assert.match(source, /phase1-diagnostics=1&profile=1/);
assert.match(source, /physicalDeviceUserDeclared/);
assert.doesNotMatch(source, /canvas\.getContext\(/, 'The inspector must not request a WebGL context from the game canvas.');
assert.match(source, /visibilityState/);
assert.match(source, /const MAX_SAMPLES = 900/,'A live session must retain up to fifteen minutes of one-second samples.');
assert.match(source, /function recordHistorySample\(sample\)/,'Sample retention must be centralized and counted.');
assert.match(source, /droppedSamples/,'A bounded report must disclose when older captured readings have been evicted.');
assert.match(source, /invalidEvidenceSamples/,'Incomplete frame-time windows must be retained and counted separately from valid samples.');
assert.match(source, /totalCapturedSamples/,'The report must distinguish all captured readings from those with complete frame-time evidence.');
assert.match(source, /samplingPausedAt/);
assert.match(source, /excludedBackgroundDurationMs/,'Background-tab time must be excluded from active gameplay duration.');
assert.match(source, /liveSnapshotDiagnostic\(sample, analysis\)/,'The live JSON panel must use a compact current snapshot rather than serializing the full report every second.');
const renderStart=source.indexOf('function render(sample, forceAnalysis = false)');
const renderEnd=source.indexOf('function takeSample()',renderStart);
assert.ok(renderStart>=0&&renderEnd>renderStart&&!source.slice(renderStart,renderEnd).includes('buildReport('),'The full session report must not be rebuilt during every telemetry refresh.');
assert.match(source, /totalValidSamples-lastAnalysisSampleCount>=5/,'Expensive session diagnosis must be refreshed less often than the per-second metric display.');

assert.match(source, /new win\.PerformanceObserver/,'Long tasks must be accumulated incrementally instead of rescanning the entire browser performance buffer.');
assert.match(source, /observer\.observe\(\{ entryTypes:\['longtask'\] \}\)/);
assert.doesNotMatch(source, /getEntriesByType\(['"]longtask['"]\)/,'Live sampling must not rescan all long-task entries on every interval.');
assert.match(source, /stopLongTaskObserver\(false\)/,'Long-task observation must pause when the Inspector is hidden or the measured session is stopped.');
assert.match(source, /__elSinNombreWaterDebugSnapshot/);
assert.match(source, /liveDownloadReport/);
assert.match(source, /Abrir otra partida/,'A new run is only offered after the previous session has ended.');
assert.match(source, /function finishLiveSession/);
assert.ok(source.includes("function setLiveControls(state)"),'Live buttons must follow an explicit session state machine.');
for (const state of ['loading','waiting','running','finished','error']) assert.ok(source.includes("setLiveControls('"+state+"')"), 'Missing live button state: '+state);
const frameLoad=source.slice(source.indexOf("frame.addEventListener('load'"),source.indexOf("frame.addEventListener('error'"));
assert.ok(frameLoad.includes("setLiveControls('waiting')"),'The start button must stay locked while waiting for the actual game session.');
assert.ok(!frameLoad.includes("liveGameStart').disabled = false"),'Loading the iframe must not re-enable the start button and allow accidental reloads.');

assert.match(source, /elsn-inspector-session-report/);
assert.match(source, /reportSource:'inspector-live-session'/);
assert.doesNotMatch(source, /captureGameScreenshot|captureVaultGrid|renderScreenshotVault/);
assert.match(source, /indexedDB\.open/);
assert.match(source, /180000/);
for (const id of [
  'liveP50','liveP95','liveP99','liveWorldCpu','liveRenderCpu','liveGpu',
  'liveSceneRender','liveDrawCalls','liveActiveMeshes','liveRenderSize','liveHeap',
  'liveEnableGpuProfiler','liveDownloadReport','liveFindingStatus','liveFindingSeverity','liveFindingPriority','liveFindingInterpretation','liveFindingCauses','liveFindingNextSteps'
]) {
  assert.ok(html.includes('id="' + id + '"'), 'Inspector HTML is missing ' + id);
  assert.ok(source.includes("'" + id + "'"), 'Inspector script does not use ' + id);
}
assert.match(html, /phase1-live\.js\?v=12/);
assert.doesNotMatch(html, /captureGameScreenshot|captureVaultGrid/);

assert.match(source, /getGameWorldInspectionSnapshot/);
assert.match(source, /maxMeshes: 6000, maxActors: 180/);
assert.match(source, /analyzeWorldInspectionSnapshot/);
assert.match(source, /captureWorldInspection/);
assert.match(source, /renderWildlifeInspection/);
assert.ok(html.includes('id="wildlifeInspectionGrid"'));
for (const id of ['worldInspectionCapture','worldIslandsCount','worldMeshCount','worldStructureCount','worldUnsafeCount','worldActorCount','worldShipCrewCount','worldPendingTextures','worldAnimationGroups','worldCollisionCount','worldInvalidTransformCount','worldColliderCount','worldTerrainRange','worldInspectionJson','worldInspectionDownload']) {
  assert.ok(html.includes('id="' + id + '"'), 'Inspector HTML is missing ' + id);
  assert.ok(source.includes("'" + id + "'"), 'Inspector script does not use ' + id);
}
console.log('Phase 1 live inspector + Phase 2 world inspection contracts: OK');
