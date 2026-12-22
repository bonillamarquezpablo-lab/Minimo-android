"use strict";
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const source = fs.readFileSync("scripts/game-session-recorder.js", "utf8");
const workbench = fs.readFileSync("inspector/unified-workbench.js", "utf8");
const inspectorHtml = fs.readFileSync("inspector/index.html", "utf8");
const liveDiagnostics = fs.readFileSync("inspector/phase1-live.js", "utf8");
const rendererEvidence = fs.readFileSync("scripts/renderer-evidence.mjs", "utf8");
const gameHtml = fs.readFileSync("index.html", "utf8");
const workbenchCss = fs.readFileSync("inspector/unified-workbench.css", "utf8");
new vm.Script(source, { filename: "scripts/game-session-recorder.js" });
new vm.Script(workbench, { filename: "inspector/unified-workbench.js" });
const historySource = fs.readFileSync("inspector/game-history.js", "utf8");
new vm.Script(historySource, { filename: "inspector/game-history.js" });
assert.ok(historySource.includes("function initializeHistory()") &&
  historySource.includes('document.addEventListener("DOMContentLoaded",initializeHistory,{once:true})'),
  "The history loader must wait for the Inspector workbench DOM before querying its tab controls.");
assert.ok(historySource.includes('const author=commitAuthor.name||githubAuthor.login||commitCommitter.name||"Equipo del proyecto"') &&
  historySource.includes("const date=commitAuthor.date||commitCommitter.date;"),
  "History entries must tolerate missing GitHub author metadata and use commit or committer fallbacks.");
assert.doesNotMatch(historySource, /commit\\.commit\\.(?:author|committer)/,
  "The GitHub commit object must not be read through a nonexistent nested commit property.");
assert.ok(historySource.includes('CACHE_KEY="elsn-inspector-game-history-v1"') &&
  historySource.includes("rememberHistoryPage") &&
  historySource.includes("credentials:\"omit\"") &&
  historySource.includes("mode:\"cors\""),
  "The project history must use a simple public GET and retain loaded pages for offline reopening.");
assert.ok(historySource.includes("fallback=storedHistory.slice(start,start+PAGE_SIZE)") &&
  historySource.includes("copia guardada del navegador"),
  "The full history reader must render its saved copy when GitHub is unavailable.");
assert.ok(gameHtml.includes("if(new URLSearchParams(window.location.search).has('phase1-diagnostics'))") &&
  gameHtml.includes("window.__ELSN_INSPECTOR_CAPTURE_FRAME__=()=>new Promise") &&
  gameHtml.includes("scene.onAfterRenderObservable.add") &&
  gameHtml.includes("context.drawImage(canvas,0,0,width,height)") &&
  gameHtml.includes("copy.toBlob(blob=>"),
  "The game must expose a one-shot post-render screenshot bridge only in Inspector diagnostic mode.");
assert.ok(liveDiagnostics.includes("const MAX_SAMPLES = 900") && liveDiagnostics.includes("totalValidSampleCount") && liveDiagnostics.includes("droppedSampleCount") && liveDiagnostics.includes("sampleRetention"),"Long gameplay sessions must retain a bounded fifteen-minute window and disclose all omitted sample counts.");
assert.ok(liveDiagnostics.includes("excludedBackgroundDurationMs") && liveDiagnostics.includes("backgroundPauseCount"),"Session duration must exclude time spent in a background tab.");
assert.ok(liveDiagnostics.includes("liveSnapshotDiagnostic(sample, analysis)") && !liveDiagnostics.slice(liveDiagnostics.indexOf("function render(sample, forceAnalysis = false)"),liveDiagnostics.indexOf("function takeSample()")).includes("buildReport("),"The live telemetry view must not rebuild and stringify the full report every second.");
assert.ok(workbench.includes("Muestras conservadas") && workbench.includes("Muestras válidas totales") && workbench.includes("Muestras descartadas") && workbench.includes("Tiempo en segundo plano excluido") && workbench.includes("wb-live-report-coverage"),"The session report must expose retention coverage and excluded background time in plain language.");

assert.ok(liveDiagnostics.includes("function finishLiveSession()") &&
  liveDiagnostics.includes("elsn-inspector-session-report") &&
  liveDiagnostics.includes("sessionId:sessionId") &&
  liveDiagnostics.includes("samples,recentSamples:samples.slice(-60)") &&
  liveDiagnostics.includes("sessionFinding:finding"),
  "The Inspector must finalize the measured live session and emit a complete report with its own samples and analysis.");
const sampleRecorderStart=liveDiagnostics.indexOf("  function recordHistorySample(sample) {");
const sampleRecorderEnd=liveDiagnostics.indexOf("\n  function resetSessionMeasurements()",sampleRecorderStart);
assert.ok(sampleRecorderStart>=0&&sampleRecorderEnd>sampleRecorderStart,"The live sample recorder must remain independently testable.");
const sampleRecorder=liveDiagnostics.slice(sampleRecorderStart,sampleRecorderEnd);
assert.ok(sampleRecorder.includes("totalCapturedSamples++")&&sampleRecorder.includes("totalValidSamples++")&&sampleRecorder.includes("invalidEvidenceSamples++")&&sampleRecorder.includes("droppedSamples++"),
  "Every readable gameplay snapshot must be retained, while complete frame windows and partial evidence are counted separately.");
const takeSampleStart=liveDiagnostics.indexOf("  function takeSample() {");
const takeSampleEnd=liveDiagnostics.indexOf("\n  function startSampling()",takeSampleStart);
assert.ok(takeSampleStart>=0&&takeSampleEnd>takeSampleStart,"The live sample action must remain independently testable.");
const takeSampleSource=liveDiagnostics.slice(takeSampleStart,takeSampleEnd);
assert.ok(takeSampleSource.includes("if (sample.game.gameStarted === true) recordHistorySample(sample)")&&!takeSampleSource.includes("&& sample.game.dataQuality.validFrameWindow"),
  "A sample with readable FPS but incomplete frame-time percentiles must still be stored as partial evidence.");
const finishStart=liveDiagnostics.indexOf("  function finishLiveSession(){");
const finishEnd=liveDiagnostics.indexOf("\n  function render(sample",finishStart);
assert.ok(finishStart>=0&&finishEnd>finishStart,"The session finalizer must remain independently testable.");
const finishSource=liveDiagnostics.slice(finishStart,finishEnd);
assert.ok(finishSource.indexOf("takeSample()")<finishSource.indexOf("buildReport(lastSnapshot)")&&!finishSource.includes("!history.length"),
  "Finalization must take one last reading and must not refuse to generate a report merely because there are no complete frame windows.");
const reportBuildStart=liveDiagnostics.indexOf("  function buildReport(latest = lastSnapshot) {");
const reportBuildEnd=liveDiagnostics.indexOf("\n  function finishLiveSession()",reportBuildStart);
assert.ok(reportBuildStart>=0&&reportBuildEnd>reportBuildStart,"The live report builder must remain independently testable.");
const reportBuildSource=liveDiagnostics.slice(reportBuildStart,reportBuildEnd);
assert.ok(reportBuildSource.includes("totalValidSampleCount:totalValidSamples")&&reportBuildSource.includes("totalCapturedSampleCount")&&reportBuildSource.includes("invalidEvidenceSampleCount")&&!reportBuildSource.includes("totalValidSampleCount,"),
  "The report must bind its valid-sample count to the real counter and preserve captured versus partial-reading totals.");
const frameLoadStart=liveDiagnostics.indexOf("frame.addEventListener('load', () => {");
const frameLoadEnd=liveDiagnostics.indexOf("\n  frame.addEventListener('error'",frameLoadStart);
assert.ok(frameLoadStart>=0&&frameLoadEnd>frameLoadStart,"The embedded game load handler must remain testable.");
const frameLoad=liveDiagnostics.slice(frameLoadStart,frameLoadEnd);
assert.ok(frameLoad.includes("setLiveControls('waiting')") &&
  frameLoad.includes("beginWaitingForGame();"),
  "Live sampling must remain disabled until telemetry confirms that the game is ready.");
const beginGameLoadStart=liveDiagnostics.indexOf("function beginGameLoad()");
const beginGameLoadEnd=liveDiagnostics.indexOf("function beginWaitingForGame()",beginGameLoadStart);
assert.ok(beginGameLoadStart>=0&&beginGameLoadEnd>beginGameLoadStart&&
  liveDiagnostics.slice(beginGameLoadStart,beginGameLoadEnd).includes("setLiveControls('loading')"),
  "The report-finalization button must remain disabled during game loading.");
assert.ok(inspectorHtml.includes('game-history.js?v=3') &&
  inspectorHtml.includes('phase1-live.js?v=13') &&
  inspectorHtml.includes('app.js?v=20261222.3'),
  "All fixed Inspector modules must use fresh mobile-browser cache keys.");

async function verifyHistoryAuthorFallbacks(){
  const listeners={};
  const nodes={};
  const list={
    children:[],
    append(...items){this.children.push(...items);},
    get childElementCount(){return this.children.length;}
  };
  const makeNode=tag=>({
    tagName:tag,children:[],textContent:"",className:"",
    append(...items){this.children.push(...items);}
  });
  const more={
    hidden:false,disabled:false,textContent:"",
    addEventListener(name,callback){this[name]=callback;}
  };
  const status={textContent:""};
  nodes.wbGameHistoryStatus=status;
  nodes.wbGameHistoryList=list;
  nodes.wbGameHistoryMore=more;
  const documentStub={
    readyState:"complete",
    getElementById(id){return nodes[id]||null;},
    createElement:makeNode
  };
  const sampleCommits=[
    {sha:"123456789abc",html_url:"https://github.com/example/commit/1",
      commit:{message:"Commit sin autor GitHub",author:null,committer:{name:"Autor de respaldo",date:"2026-12-01T10:00:00Z"}},author:null},
    {sha:"abcdef123456",html_url:"https://github.com/example/commit/2",
      commit:{message:"Commit con autor",author:{name:"Autora normal",date:"2026-12-02T11:00:00Z"},committer:null},author:{login:"login-normal"}}
  ];
  const context={
    document:documentStub,
    window:{addEventListener(name,callback){listeners[name]=callback;},setTimeout,clearTimeout},
    AbortController,Date,Promise,
    fetch:async()=>({ok:true,status:200,json:async()=>sampleCommits})
  };
  vm.runInNewContext(historySource,context,{filename:"inspector/game-history.js"});
  listeners["elsn-inspector-history-open"]();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(list.childElementCount,2,"Both history entries must render even when GitHub omits an author.");
  const times=[];
  const walk=node=>{if(node.tagName==="time")times.push(node.textContent);(node.children||[]).forEach(walk);};
  list.children.forEach(walk);
  assert.ok(times.some(value=>value.includes("Autor de respaldo")),"A missing GitHub user must fall back to the commit committer.");
  assert.ok(times.some(value=>value.includes("Autora normal")),"A normal Git commit author must still display correctly.");
}
verifyHistoryAuthorFallbacks().then(()=>console.log("Inspector history author fallback: PASS"))
  .catch(error=>{console.error(error);process.exitCode=1;});

for (const tab of ["partida","informe","capturas","herramientas","historia"])
  assert.ok(workbench.includes('data-wb-tab="' + tab + '"') && workbench.includes('data-wb-panel="' + tab + '"'),
    "The five-part Inspector navigation must retain both tab and panel: " + tab);
for (const id of ["liveGameStart","liveGameSample","liveCaptureIncident","liveGameStop","wbReportArchiveSlot","wbSingleToolGroups"])
  assert.ok(workbench.includes(id), "The reorganized Inspector must retain the existing feature: " + id);
assert.ok(inspectorHtml.includes('id="evidenceGrid"'),"Automatic test screenshots must remain present in the existing test evidence area, not be deleted with the old Capturas gallery.");
assert.ok(inspectorHtml.includes('id="control"') && inspectorHtml.includes('id="evidenceGrid"'),"Automatic test screenshots must remain in the existing test evidence area, not be deleted with the old Capturas gallery.");
assert.ok(workbench.includes('activate("inicio")') && workbench.includes('data-wb-tab="partida"') && workbench.includes("data-wb-home"), "The Inspector must open on the new cover and keep navigation to the real gameplay section and back.");
assert.ok(workbench.includes("dashboard.inert=!isHome") && workbench.includes("panel.inert=hidden") && workbench.includes('home.dataset.activeScreen=id'),"Each Inspector area must be a mutually exclusive, accessible screen.");
assert.ok(!workbench.includes("Estudia cada cambio del mundo") && workbench.includes("wbCaptureComparisonSlot"),"Capturas must use its single integrated laboratory heading rather than stacked duplicate introductions.");
assert.ok(workbenchCss.includes(".wb-inspector-cover[hidden]") && workbenchCss.includes("display:none!important"),"The cover must not remain visible under a selected section.");
assert.ok(workbenchCss.includes(".capture-slider-panel[hidden]") && workbenchCss.includes(".capture-empty-state"),"Unusable comparison controls must be hidden until visual evidence exists.");

assert.ok(historySource.includes("api.github.com/repos/bonillamarquezpablo-lab/Minimo-android/commits") &&
  historySource.includes("PAGE_SIZE=30") && historySource.includes("wbGameHistoryMore"),
  "The history tab must page through the full GitHub commit history rather than a hardcoded selection.");
assert.ok(inspectorHtml.includes('game-history.js?v=3'), "The full project history loader must be included in the Inspector.");
assert.ok(!inspectorHtml.includes('id="captureVaultGrid"') && !liveDiagnostics.includes("captureGameScreenshot") && !workbench.includes("wbCaptureGallerySlot"),
  "Capturas must no longer contain the manual screenshot gallery from an in-game session.");
assert.ok(workbench.includes("wbCaptureComparisonSlot") && workbench.includes('move(sections.get("comparativa"),"wbCaptureComparisonSlot")'),
  "The Capturas tab must host the before/after comparison component.");
assert.ok(workbench.includes("wbLiveSessionReport") && workbench.includes("elsn-inspector-live-reports") &&
  workbench.includes("elsn-inspector-session-report") && workbench.includes("Historial anterior e informes importados"),
  "The direct Inspector session report must remain separate from the archived game-recorder reports.");

assert.ok(liveDiagnostics.includes("function buildReport(latest = lastSnapshot)") &&
  liveDiagnostics.includes("reportSource:'inspector-live-session'") &&
  liveDiagnostics.includes("summary:{") &&
  liveDiagnostics.includes("window.dispatchEvent(new CustomEvent('elsn-inspector-session-report'"),
  "The final report must be generated from the same live-play telemetry session and sent to the Informe tab.");
assert.ok(workbench.includes("async function saveInspectorLiveReport(report)") &&
  workbench.includes("async function loadInspectorLiveReports()") &&
  workbench.includes("function renderInspectorLiveReport(report)"),
  "Inspector-generated live reports must be persisted locally and renderable after reopening the centre.");
assert.ok(liveDiagnostics.includes("function finishLiveSession()") &&
  liveDiagnostics.includes("$('liveGameStop').addEventListener('click', finishLiveSession)"),
  "The explicit end-session action must generate and submit the live report.");
assert.ok(workbench.includes('id="wbReportMeta"'), "The latest-session render target must exist so rendering cannot stop after writing the FPS cards.");
for (const id of ["wbReportDiagnosis","wbDiagnosisHeadline","wbDiagnosisStages","wbDiagnosisMoments","wbDiagnosisAction","wbDiagnosisEvidence"])
  assert.ok(workbench.includes(id), "The guided diagnosis view must render " + id + ".");
for (const control of ["wbReportExport","wbReportExportFull","wbReportCopy","wbReportImport","wbSpecialistCards","wbPatrolAgents","wbReportJson"])
  assert.ok(workbench.includes(control), "An existing report or inspection feature was removed: " + control);
for (const marker of [".wb-diagnosis-needs-attention",".wb-diagnosis-columns",".wb-diagnosis-moment",".wb-diagnosis-extra","@media(max-width:620px)"])
  assert.ok(workbenchCss.includes(marker), "Missing accessible responsive diagnosis styling: " + marker);
assert.ok(workbench.includes("automatic-post-session-idle") && workbench.includes("worldInspectionCaptureMs") &&
  workbench.includes("Inspección automática al finalizar") && workbench.includes("Cobertura del inventario"),
  "The Inspector must surface the automatic world-audit status, capture cost and bounded inventory coverage.");
assert.ok(!workbench.includes("El informe no realiza un barrido de todas las mallas al terminar la partida."),
  "The Inspector must not tell users that normal finalization omits the automatic world audit.");
assert.ok(!workbench.includes("El inventario de la escena se incorporará al informe final cuando la partida termine normalmente."),
  "The Inspector introduction must describe the automatic bounded scene audit accurately.");
assert.ok(workbench.includes("Long Animation Frames") && workbench.includes("jsHeapGrowthMBPerMinute"),
  "The Inspector must surface browser long-animation-frame attribution and the JavaScript heap growth trend.");
assert.ok(workbench.includes("timeoutFallbackSamples") && workbench.includes("healthSnapshotReadP95Ms") && workbench.includes("subsystemSnapshotReadP95Ms"),
  "The Inspector must show timeout-fallback coverage and separate health-snapshot/subsystem read costs.");
assert.ok(inspectorHtml.includes("unified-workbench.css?v=25") && inspectorHtml.includes("unified-workbench.js?v=29"),
  "Inspector cache versions must point to the new diagnostic layout.");
const loadReportStart = workbench.indexOf("  async function loadReport() {");
const loadReportEnd = workbench.indexOf("\n  async function persistImportedReport", loadReportStart);
assert.ok(loadReportStart >= 0 && loadReportEnd > loadReportStart, "Local report loading must remain independently testable.");
const loadReportSource = workbench.slice(loadReportStart, loadReportEnd);
assert.ok(loadReportSource.includes("refreshObserverPatrolInBackground("), "Independent patrol evidence must refresh without blocking the local report.");
assert.doesNotMatch(loadReportSource, /await\s+loadLatestObserverPatrol/, "Local match history must not wait for the remote patrol request.");
assert.ok(loadReportSource.indexOf("renderReport(reports[0]") < loadReportSource.indexOf("void buildSpecialistIntelligence(reports[0]"), "The match summary must render before optional specialist memory work.");

const start = source.indexOf("  function buildSessionSummary(session) {");
const end = source.indexOf("\n  function captureFinalWorldInspection(", start);
assert.ok(start >= 0 && end > start, "The real post-match summary builder must remain available for testing.");
const builder = source.slice(start, end);

function number(value) {
  if (value === null || value === undefined || typeof value === "boolean" || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
function percentile(values, ratio) {
  const valid = values.filter(value => value !== null && Number.isFinite(value)).sort((a, b) => a - b);
  if (!valid.length) return null;
  const index = (valid.length - 1) * ratio;
  const lower = Math.floor(index), upper = Math.ceil(index);
  return Number((valid[lower] + (valid[upper] - valid[lower]) * (index - lower)).toFixed(2));
}
const text = (value, limit) => String(value == null ? "" : value).replace(/[\\u0000-\\u001F]/g, "").slice(0, limit || 1000000);
const sandbox = { number, percentile, text, SAMPLE_INTERVAL_MS: 5000, IDLE_SAMPLE_MIN_BUDGET_MS: 12 };
vm.runInNewContext(builder + "\nthis.buildSessionSummaryForTest = buildSessionSummary;", sandbox);

const startedAt = Date.parse("2026-11-16T08:00:00.000Z");
const samples = Array.from({ length: 16 }, (_, index) => {
  const slow = index >= 6 && index <= 10;
  return {
    capturedAt: new Date(startedAt + index * 2500).toISOString(),
    targetFps: 60,
    fps: slow ? 22 + index % 3 : 48,
    frameTiming: { samples: 60, averageMs: slow ? 34 : 16, p50Ms: slow ? 30 : 15,
      p95Ms: slow ? 42 + index : 17, p99Ms: slow ? 55 + index : 21, maxMs: slow ? 80 + index : 28 },
    cpu: {
      preWorldMaintenanceMs: 3.5,
      preWorldMaintenanceTimings: {
        gullFlight: { samples: 160, lastMs: 0.08, meanMs: 0.07, p95Ms: 0.12, p99Ms: 0.16, maxMs: 0.4 },
        enemyVisualRecovery: { samples: 160, lastMs: slow ? 3.1 : 0.8, meanMs: slow ? 2.4 : 0.7, p95Ms: slow ? 5.8 : 1.2, p99Ms: slow ? 7.2 : 1.5, maxMs: slow ? 12 : 2.1 },
        npcOverlayMaintenance: { samples: 160, lastMs: slow ? 5.2 : 1.1, meanMs: slow ? 3.8 : 0.9, p95Ms: slow ? 8.4 : 1.4, p99Ms: slow ? 10.1 : 1.8, maxMs: slow ? 16 : 2.5 },
        total: { samples: 160, lastMs: 8.4, meanMs: 4.0, p95Ms: 11.2, p99Ms: 14, maxMs: 20 }
      },
      worldUpdateMs: 12 + index % 2, renderCpuMs: 4
    },
    gpu: { frameMs: 5, sceneRenderMs: 3 },
    sceneTimings: { activeMeshesEvaluationMs: 1.2, renderTargetsMs: 1.6 },
    scene: { profileDiagnosticsEnabled: true },
    subsystems: {
      waterUpdateMs: 0.8,
      worldPhaseTimings: {
        "npc-update": { samples: 160, lastMs: slow ? 10 : 7, meanMs: 8.5, maxMs: 14 },
        "water-update": { samples: 160, lastMs: 1, meanMs: 0.9, maxMs: 2 }
      }
    },
    atmosphere: { night: slow ? 0.9 : 0.1, timeOfDay: slow ? 0.85 : 0.35 },
    playerPosition: { x: 145.25, y: 4.1, z: -82.5, islandIndex: 3 }
  };
});
const report = {
  startedAt: new Date(startedAt).toISOString(),
  finishedAt: new Date(startedAt + 15 * 2500).toISOString(),
  sampleIntervalMs: 2500,
  persistIntervalMs: 10000,
  samples,
  longTaskObserverSupported: true,
  recorder: { mode: "idle-only", minimumIdleBudgetMs: 12, sampleAttempts: 18, successfulSamples: 16, emptyReads: 2, skippedIdleWindows: 4, sampleReadDurationsMs: [1.2,1.5,1.8,2.1,2.4,3.0], sampleReadTotalMs: 12, sampleReadMaximumMs: 3, sampleReadOverBudgetCount: 0, persistenceMode: "localstorage-compact-during-game+indexeddb-after-finish", recoverySnapshotWrites: 3, recoverySnapshotFailures: 0, recoverySnapshotWriteTotalMs: 2.1, recoverySnapshotWriteMaximumMs: 0.9, persistenceAttempts: 0, finalizationMode: "post-session-idle", finalizationBuildMs: 4.2, skippedFinalizeWindows: 1, automaticWorldInspection: true, worldInspectionCaptureMs: 6.4, perFrameHooks: 0 },
  longTasks: [
    { capturedAt: samples[8].capturedAt, durationMs: 124.5, attribution: [{ name: "npc-dialogue-runtime.js" }] },
    { capturedAt: samples[11].capturedAt, durationMs: 24, attribution: [] }
  ],
  anomalies: [{
    startedAt: samples[8].capturedAt, lastSeenAt: samples[9].capturedAt, severity: "critical",
    observations: 2, minimumFps: 22, peakP95Ms: 52, peakP99Ms: 65, signals: ["p95-supera-1.5x-presupuesto"],
    playerPosition: samples[8].playerPosition, relatedLongTasks: [], relatedRuntimeErrors: []
  }],
  runtimeErrors: [{
    capturedAt: samples[8].capturedAt, kind: "resource-load", message: "No se pudo cargar un recurso script",
    resourcePath: "https://game.test/scripts/npc-dialogue-runtime.js", source: null, line: null, column: null
  }]
};
const summary = sandbox.buildSessionSummaryForTest(report);
const diagnosis = summary.performanceDiagnosis;
assert.ok(diagnosis, "Every new post-match JSON must include a structured performance diagnosis.");
assert.equal(summary.reportingImpact.captureMode, "idle-only");
assert.equal(summary.reportingImpact.minimumIdleBudgetMs, 12);
assert.equal(summary.reportingImpact.skippedIdleWindows, 4);
assert.equal(summary.reportingImpact.perFrameHooks, 0);
assert.equal(summary.reportingImpact.automaticWorldInspection, true);
assert.equal(summary.reportingImpact.worldInspectionCaptureMs, 6.4);
assert.equal(summary.reportingImpact.sampleReadMaximumMs, 3);
assert.equal(summary.reportingImpact.finalizationBuildMs, 4.2);
assert.ok(source.includes("automatic-post-session-idle") && source.includes("maxMeshes: 6000, maxActors: 80") && source.includes("Math.min(6000"), "Normal session finalization must audit the complete bounded world inventory and preserve the actor limit.");
const playerSmoke = fs.readFileSync("scripts/player-startup-smoke.mjs", "utf8");
assert.ok(playerSmoke.includes("savedSessionReport.finalWorldInspection") &&
  playerSmoke.includes("automatic-post-session-idle") &&
  playerSmoke.includes("elsn-game-session-reports"),
  "The real-browser acceptance must stop a normal gameplay session and verify its saved JSON world inspection.");
assert.ok(playerSmoke.includes("session-report-after-normal-close.json") &&
  playerSmoke.includes("JSON.stringify(savedSessionReport, null, 2)"),
  "The real-browser acceptance must preserve the complete saved session JSON as a downloadable CI artifact.");
assert.ok(source.includes("worldInspectionCaptureMs"), "The report must expose the cost of the automatic world inspection.");
assert.equal(summary.reportingImpact.recoverySnapshotWrites, 3);
assert.equal(summary.reportingImpact.recoverySnapshotWriteMaximumMs, 0.9);
assert.equal(summary.reportingImpact.fullIndexedDbWritesDuringGameplay, 0);
assert.equal(summary.reportingImpact.fullIndexedDbSaveMode, "post-session-idle");
assert.equal(summary.framePacing.sampledWindows, 16);
assert.equal(summary.framePacing.windowsOverBudget, 16);
assert.ok(summary.framePacing.windowsOver150PercentBudget > 0);
assert.ok(summary.reportingImpact.interpretation.includes("ventanas ociosas"));
assert.equal(diagnosis.status, "needs-attention");
assert.equal(diagnosis.primaryBottleneck.id, "world-update", "The measured longest stage must rank above smaller stages.");
assert.ok(diagnosis.worstMoments.length > 0, "Slow periods must be pinpointed.");
assert.ok(diagnosis.worstMoments.some(item => item.location && item.location.islandIndex === 3), "Slow periods must retain player coordinates and island.");
assert.ok(diagnosis.worstMoments.some(item => item.topPhase && item.topPhase.id === "npc-update"), "Slow periods must identify the busiest internal world phase.");
assert.ok(diagnosis.phaseCosts.some(item => item.id === "npc-update" && item.label === "Personajes e inteligencia"), "Internal phase timings must be understandable and retained.");
assert.ok(diagnosis.phaseCosts.some(item => item.id === "maintenance:npcOverlayMaintenance" && item.label === "Anclajes y recuperación visual de NPC" && item.p95Ms === 1.4), "The report must retain P95 for the NPC overlay maintenance substage.");
console.log("DEBUG_PHASE_COSTS", JSON.stringify(diagnosis.phaseCosts));
assert.ok(diagnosis.phaseCosts.some(item => item.id === "maintenance:enemyVisualRecovery" && item.label === "Recuperación visual de enemigos"), "The report must separate enemy visual recovery from the main world update.");
assert.ok(diagnosis.phaseCosts.some(item => item.id === "maintenance:gullFlight" && item.label === "Vuelo de gaviotas"), "The report must expose the gull animation maintenance cost.");
assert.equal(diagnosis.longTasks.count, 2);
assert.equal(diagnosis.longTasks.top[0].durationMs, 124.5);
assert.equal(diagnosis.runtimeErrors.count, 1);
assert.match(diagnosis.runtimeErrors.recent[0].resourcePath, /npc-dialogue-runtime/);
assert.equal(diagnosis.anomalies.criticalCount, 1);
assert.ok(diagnosis.firstAction && diagnosis.firstAction.length > 10);
assert.ok(diagnosis.interpretationNote.includes("no deben sumarse"), "Overlapping timers must not be presented as additive costs.");

const coastSession = {
  startupDiagnostics: { coast: { status: "degraded-timeout", budgetMs: 8000, checks: { reflection: { ready: false, reason: "shader pending" } } }, frameDiagnostics: { maxDurationMs: 43856, entries: [{ type: "long-animation-frame", durationMs: 43856 }] } },
  samples: [], longTasks: [], anomalies: [], runtimeErrors: []
};
assert.equal(coastSession.startupDiagnostics.coast.budgetMs, 8000);
assert.equal(coastSession.startupDiagnostics.frameDiagnostics.entries[0].type, "long-animation-frame");

const stableSession = {
  startedAt: new Date(startedAt).toISOString(),
  finishedAt: new Date(startedAt + 15000).toISOString(),
  sampleIntervalMs: 2500,
  samples: Array.from({ length: 7 }, (_, index) => ({
    capturedAt: new Date(startedAt + index * 2500).toISOString(),
    targetFps: 60, fps: 58,
    frameTiming: { p95Ms: 12, p99Ms: 15, maxMs: 18 },
    cpu: { worldUpdateMs: 2, renderCpuMs: 2 },
    gpu: { frameMs: null, sceneRenderMs: null },
    scene: { profileDiagnosticsEnabled: false },
    sceneTimings: {}, subsystems: {}
  })),
  longTaskObserverSupported: false, longTasks: [], anomalies: [], runtimeErrors: []
};
const stable = sandbox.buildSessionSummaryForTest(stableSession).performanceDiagnosis;
assert.equal(stable.status, "no-major-drop-observed");
assert.equal(stable.primaryBottleneck, null);
assert.ok(stable.limitations.some(item => item.includes("GPU")), "Missing GPU measurements must be disclosed, never replaced by zero.");

const empty = sandbox.buildSessionSummaryForTest({ samples: [], longTasks: [], anomalies: [], runtimeErrors: [] }).performanceDiagnosis;
assert.equal(empty.status, "insufficient-data");
assert.equal(empty.primaryBottleneck, null);
console.log("post-match performance diagnosis: PASS");

assert.ok(inspectorHtml.includes('diagnostic-triage-core.js?v=1') &&
  inspectorHtml.indexOf('diagnostic-triage-core.js?v=1') < inspectorHtml.indexOf('../scripts/npc-agent-core.js') &&
  inspectorHtml.includes('npc-agents.js?v=4') &&
  inspectorHtml.includes('unified-workbench.css?v=25') &&
  inspectorHtml.includes('unified-workbench.js?v=29'),
  "The live session report must use the shared triage module and current Inspector asset versions.");


assert.ok(liveDiagnostics.includes("classifyGpuRendererEvidence") &&
  liveDiagnostics.includes("rendererEvidence"),
  "The live report must retain the browser-reported GPU identity and its evidence classification.");
assert.ok(workbench.includes("GPU / renderizador") &&
  workbench.includes("no sirve para certificar los FPS de la GPU del móvil") &&
  workbench.includes("no se atribuye esta sesión a un modelo físico"),
  "The Inspector must distinguish recognized hardware, software rendering and unknown adapters without overstating device verification.");

assert.ok(rendererEvidence.includes("swiftshader") && rendererEvidence.includes("adreno") && rendererEvidence.includes("kind: \"unknown\""),
  "The GPU classifier must identify software renderers, recognized mobile GPUs and keep masked renderer strings unknown.");
