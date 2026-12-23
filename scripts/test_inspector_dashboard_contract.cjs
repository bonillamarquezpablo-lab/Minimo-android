'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('inspector/index.html','utf8');
const app=fs.readFileSync('inspector/app.js','utf8');
const css=fs.readFileSync('inspector/style.css','utf8');
const runner=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const sampler=fs.readFileSync('scripts/hrafn-before-after.mjs','utf8');
const previewReport=fs.readFileSync('scripts/create_hrafn_ab_report.py','utf8');
const statusPublisher=fs.readFileSync('scripts/publish-inspector-status.mjs','utf8');
const unifiedRunner=fs.readFileSync('scripts/run-unified-inspector.mjs','utf8');
const liveDiagnostics=fs.readFileSync('inspector/phase1-live.js','utf8');
new vm.Script(app,{filename:'inspector/app.js'});
const sectionOrder=['control','telemetria','radar','comparativa'].map(id=>html.indexOf('<section class="section" id="'+id+'">'));
assert.ok(sectionOrder.every((position,index)=>position>=0&&(index===0||position>sectionOrder[index-1])),'The actual page sections must follow the guided-tour order: operations, graphs, island radar, comparison.');
for(const [id,label] of [['control','PRUEBAS DEL JUEGO'],['telemetria','HISTORIAL DE MEDICIONES'],['radar','MAPA DEL ARCHIPIÉLAGO'],['comparativa','CAPTURAS GUARDADAS']]){
 const start=html.indexOf('<section class="section" id="'+id+'">');
 const next=html.indexOf('</section>',start);
 assert.ok(html.slice(start,next).includes(label),'Incorrect visual section number for '+id);
}
const referencedIds=app.split("$('").slice(1).map(part=>part.split("'")[0]);
for(const id of new Set(referencedIds))assert.ok(html.includes('id=\"'+id+'\"'),'Missing DOM element referenced by app.js: '+id);
for(const marker of [
 'Rápido','Completo','Profundo','data-level="quick" aria-pressed="true"','data-level="deep" aria-pressed="false"','id="launchButton"','id="githubToken"',
 'id="compareRange"','id="differenceToggle"','id="radarSvg"','id="telemetryGrid"',
 'id="technicalJson"','id="guideFab"','id="lastGoodNotice"','id="lastGoodTitle"','id="lastGoodDescription"','id="lastGoodRun"','id="tokenSettingsButton"','id="fpsGaugeArc"','id="fpsGaugeNeedle"','id="frameGaugeArc"','id="worldCpuGaugeArc"','id="renderCpuGaugeArc"','id="guidePanel"','id="guideStepTitle"','id="guideNext"','id="guidePrev"','id="guideClose"','id="guideFinish"','id="runPhaseStatus"','id="evidenceGrid"','id="evidenceStatus"','id="performanceChart"','id="memoryChart"','id="performanceSummary"','id="memorySummary"','style.css','app.js'
])assert.ok(html.includes(marker),'Missing Inspector Center UI element: '+marker);
for(const marker of [
 "actions/workflows/'+WORKFLOW+'/dispatches","workflow_dispatch","sessionStorage.setItem",
 "inspector-status","clip-path","differenceImage","medianFps","medianWorldUpdateCpuMs","GITHUB_WORKFLOW","openGithubWorkflow","renderEvidence","evidenceGrid","safeEvidenceUrl","phaseGuide",
 "renderRadar","custom?.structures","bottomAboveTerrainMeters","habitableStructures",
 "Amanecer","Mediodía","Atardecer","Noche","renderPerformanceGraph","renderMemoryGraph","heapUsedMB","structures.length+' edificios · '+candidates.length+' candidatos'"
])assert.ok(app.includes(marker),'Missing Inspector Center application feature: '+marker);
assert.ok(app.includes("let chosenLevel='quick'")&&app.includes("setLevel('quick');bindEvents()"),'Quick must be the default inspection depth.');
assert.ok(app.includes("const listUrl=API+'/actions/runs?per_page=100'") && app.includes("(list.workflow_runs||[]).filter(isInspectorRun)"),'The dashboard must read the public repository run list and filter the Inspector workflow locally.');
assert.ok(app.includes("function readApiCache(url)") && app.includes("function writeApiCache(url,data)") && app.includes("API_CACHE_PREFIX='elsn-inspector-public-api:'"),'Public run data must survive a tab refresh without storing credentials.');
const apiGetStart=app.indexOf("async function apiGet(url){");
const apiGetEnd=app.indexOf("\n  async function fetchProgress",apiGetStart);
assert.ok(apiGetStart>=0&&apiGetEnd>apiGetStart,'The public GitHub read helper must remain independently testable.');
const apiGetSource=app.slice(apiGetStart,apiGetEnd);
assert.ok(apiGetSource.includes("method:'GET'")&&apiGetSource.includes("mode:'cors'")&&apiGetSource.includes("credentials:'omit'"),'GitHub reads must use a simple anonymous CORS GET without triggering credentialed preflight.');
for(const forbidden of ["Authorization","If-None-Match","X-GitHub-Api-Version"])assert.ok(!apiGetSource.includes(forbidden),'Public GitHub reads must not send custom preflight headers: '+forbidden);
assert.ok(apiGetSource.includes("setTimeout(()=>controller.abort(),9000)")&&apiGetSource.includes("usedCachedApiResponse=true"),'Public API reads must have a bounded timeout and return the last valid response when GitHub is unavailable.');
assert.ok(app.includes("setConnection(offline?'Sin internet':'GitHub no disponible'") && app.includes("No se pudo consultar la lista de ejecuciones"),'The connection badge must distinguish a device without Internet from an unavailable GitHub API and expose the cause.');
assert.ok(app.includes("if(fetchBusy){if(force)refreshQueued=true;return;}") && app.includes("if(refreshQueued){refreshQueued=false;window.setTimeout(()=>refreshDashboard(true),0);}"),'Forced refreshes must be coalesced instead of racing and overwriting a newer dashboard state.');
assert.ok(app.includes("const progressInterval=run.status==='in_progress'?15000:run.status==='queued'?45000:180000;") && app.includes("progressRunStatus!==run.status"),'Progress-manifest polling must adapt to the selected run state and fetch immediately when its state changes.');
assert.ok(app.includes("const DASHBOARD_REFRESH_INTERVAL_MS=15000;") && app.includes("if(document.visibilityState==='visible')refreshDashboard(false);"),'Background tabs must stop polling while visible dashboards remain responsive.');
assert.ok(app.includes("window.addEventListener('pageshow',()=>{if(document.visibilityState==='visible')refreshDashboard(true);});"),'The dashboard must resume after browser back-forward cache restoration.');


assert.ok(app.includes("function readApiCache(url)")&&app.includes("sessionStorage.setItem(API_CACHE_PREFIX+url"),'A recent public run list must be reusable after a page reload.');
assert.ok(app.includes("const metadataInterval=activeRun?.status==='in_progress'?(listCache?45000:60000):activeRun?.status==='queued'?90000:(listCache?120000:180000)")&&app.includes("const jobsInterval=run.status==='in_progress'?(jobsCache?45000:60000):run.status==='queued'?90000:180000"),'Run metadata and job details must use state-aware refresh intervals to limit public API traffic.');
assert.ok(app.includes("setTimeout(()=>controller.abort(),6000)")&&app.includes("const candidates=(latestRuns||[]).filter")&&app.includes(".slice(0,5)"),'Progress-manifest fallbacks must be bounded and must not stall the dashboard refresh.');
assert.ok(html.includes('app.js?v=20261223.16'),'The dashboard JavaScript cache key must advance when the Inspector comparison metrics change.');
assert.ok(app.includes("const sandRegion=phaseComparison.sandRegion||{}") && app.includes("setCompareText('compareSandDelta'") && app.includes("setCompareText('compareSandCoverage'"),'The Inspector must show the measured sand-only change and the share of the image classified as sand.');
assert.ok(html.includes('id="compareSandDelta"') && html.includes('id="compareSandCoverage"'),'The Inspector must expose the sand-only measurements beside the scene-wide metrics.');
assert.ok(app.includes("$('progressValue').textContent=queued?'—':indeterminate?'↻':percent===null?'—':percent+'%'"),'The progress ring must distinguish queued, indeterminate and measured progress without showing a false zero.');
assert.ok(app.includes("runningGuide.title")&&app.includes("runningGuide.detail")&&app.includes('Tiempo en esta fase'),'The status panel must explain the active phase and elapsed time.');
assert.ok(app.includes("v!==null&&v!==undefined&&v!==''")&&app.includes("raw===null||raw===undefined||raw===''"),'Missing telemetry values must remain unavailable, never be plotted as zero.');
assert.ok(app.includes("activeRun?.status==='in_progress'&&done===0"),'An active run with no completed phases must use indeterminate progress, not a misleading percentage.');
assert.ok(app.includes("step.conclusion==='failure'||step.conclusion==='cancelled'"),'Cancelled GitHub steps must not be rendered as successful.');
assert.ok(app.includes('GitHub aún no ha publicado el detalle de sus pasos')&&app.includes('No hay pasos disponibles para esta ejecución'),'Missing job data must be explained without inventing progress.');
assert.ok(css.includes('.progress-track span.indeterminate'),'The dashboard needs a visible indeterminate progress animation.');
assert.ok(html.includes('id="activeRunsList"')&&html.includes('id="activeRunCount"')&&html.includes('id="overviewRunning"')&&html.includes('id="overviewQueued"'),'The dashboard must show all active runs and separate running from queued counts.');
assert.ok(app.includes('function renderActiveRuns()')&&app.includes('function selectActiveRun(id)'),'Every active execution must be visible and selectable from the dashboard.');
assert.ok(app.includes("['in_progress','queued','waiting','requested'].includes(run.status)"),'The live list must include both running and waiting executions.');
assert.ok(css.includes('.active-run-card.selected')&&css.includes('.active-run-track.is-running'),'Active executions need clear selection and a live visual state.');
for(const marker of ['@media(max-width:720px)','evidence-inline','evidence-pair','progress-ring strong.is-spinning','guide-panel','guide-focus','guide-fab','phase-placeholder','compare-stage','radar-map','metric-card','chart-card','chart-target','chart-help','prefers-reduced-motion'])assert.ok(css.includes(marker),'Missing responsive visual system: '+marker);
assert.ok(runner.includes('publishComparisonPreviews'),'Unified inspector must publish web-readable A/B previews.');
assert.ok(runner.includes("comparisonPreviewPersistence") && runner.includes("previewPersistence") && runner.includes("capturePersistence"),'The run manifest must state where its comparison images were saved.');
assert.ok(runner.includes("GitHub no guardó") && runner.includes("Guardar capturas en el historial del Inspector") && runner.includes("status='published'"),'Failed preview uploads must remain visible as failed evidence and block a false success report.');
assert.ok(runner.includes('m.islands||[]'),'The 13-island inventory must be included in the published run manifest.');
assert.ok(runner.includes('m.habitableStructures||[]'),'The radar needs measured structure grounding details.');
assert.ok(runner.includes('m.initialPhysicalAudit?.structuralCandidates||[]'),'The radar needs the scene inventory of structural candidates.');
assert.ok(previewReport.includes('phase_previews = {"before": {}, "after": {}, "difference": {}, "sandDifference": {}, "sandMask": {}}') && previewReport.includes('save_full_resolution_preview') && previewReport.includes('quality=preview_jpeg_quality, subsampling=0') && previewReport.includes('for zone in zones'),'Missing per-zone full-resolution before/after/difference and sand-only images.');
assert.ok(previewReport.includes('analyze_sand_region') && previewReport.includes('phase_previews["sandDifference"][phase_id]') && previewReport.includes('phase_previews["sandMask"][phase_id]'),'The report must measure and save the sand-only difference and its diagnostic mask.');
assert.ok(statusPublisher.includes("['before','after','difference','sandDifference','sandMask']") && unifiedRunner.includes("['before','after','difference','sandDifference','sandMask']"),'Both publication paths must save the full-resolution sand-only images into the persistent Inspector history.');
assert.ok(app.includes("getPhaseCaptureUrl(selectedPreviews,'sandDifference',activePhase)") && app.includes("[data-difference-scope]") && app.includes("differenceScope==='sand'"),'The Inspector must allow switching the visible difference map to the sand-only image.');
assert.ok(html.includes('data-difference-scope="sand"') && html.includes('Solo arena'),'The comparison UI must expose a dedicated sand-only difference control.');
assert.ok(previewReport.includes('phase_previews["before"][phase_id]') && previewReport.includes('phase_previews["after"][phase_id]') && previewReport.includes('phase_previews["difference"][phase_id]'),'Every zone must retain all four synchronized time-of-day captures as separate original-resolution files.');
assert.ok(previewReport.includes('zone["phasePreviews"] = phase_previews'),'The comparison manifest must publish the preview URLs per zone.');
assert.ok(previewReport.includes('contact_sheet_width = 480') && previewReport.includes('make_contact_preview'),'Only the contact sheet may be reduced; gallery images must keep their source dimensions.');
assert.ok(!/gh[pousr]_[A-Za-z0-9_]{20,}/.test(html+app),'No GitHub credential may be embedded in the static dashboard.');
assert.ok(sampler.includes('heapUsedMB')&&sampler.includes('heapInitialMB')&&sampler.includes('heapPeakMB'),'Performance sampling must capture entry and post-entry JavaScript heap readings.');
assert.ok(sampler.includes('__ELSN_INSPECTOR_HEAP_TRACE')&&sampler.includes('setInterval(capture, 250)'),'The heap chart must sample the entry transition as well as the stable play window.');
assert.ok(sampler.includes('performance.memory'),'Heap memory must be measured only through Chromium performance.memory.');
assert.ok(sampler.includes("value!==null&&value!==undefined&&value!==''"),'Missing heap samples must not be converted to zero.');
const guideStart=app.indexOf('  const GUIDE_STEPS=['),guideEnd=app.indexOf('\n  ];',guideStart);
const guideTargets=[...app.slice(guideStart,guideEnd).matchAll(/target:'([^']+)'/g)].map(match=>match[1]);
assert.deepEqual(guideTargets,['#workbench-home','#diagnostico-en-vivo','#mundo','#comparativa','#patrulla-exploradores','#control'],'The guide must follow the new guided all-in-one task flow.');
const guideModes=[...app.slice(guideStart,guideEnd).matchAll(/mode:'([^']+)'/g)].map(match=>match[1]);
assert.deepEqual(guideModes,['performance','world','world','people','tests'],'The guide must open four areas; World may appear twice because it contains separate world-inspection and visual-comparison steps.');
assert.ok(app.includes("window.__ELSN_INSPECTOR_NAV__") && app.includes("step.mode") && app.includes("step.subview"),'The guide must open the correct integrated tool before highlighting it.');
assert.ok(html.includes('<header class="topbar">')&&html.indexOf('id="guideFab"')<html.indexOf('</header>'),'Help must be opened from the top header.');
assert.ok(!html.includes('id="guideStart"')&&!app.includes("$('guideStart').addEventListener"),'The page must not show a guide launch card.');
assert.ok(app.includes("activeRun?.status==='in_progress'?'La prueba aún está trabajando."),'Empty performance charts must explain that the inspection is still running.');
assert.ok(app.includes("activeRun?.status==='in_progress'") && app.includes("La inspección sigue en curso.") && app.includes("La inspección terminó sin imágenes publicadas."),'An empty comparison must distinguish waiting from a finished run without captures.');
assert.ok(app.includes("activeRun?.status==='in_progress'?'El inspector aún no ha llegado al inventario del mundo."),'The radar must explain when its data is still being collected.');
assert.ok(app.includes('function hasUsableReport(manifest)')&&app.includes('function loadLastGoodManifest')&&app.includes('function composeDisplayManifest'),'The dashboard must keep the latest finished report while a new run is active.');
assert.ok(app.includes('renderLastGoodNotice')&&html.includes('id="lastGoodNotice"'),'The dashboard must identify the source of retained data.');
assert.ok(app.includes('function renderGauge')&&app.includes('function animateChartLines')&&app.includes('function animateCounter'),'The dashboard must animate the measured gauges, lines and counters.');
assert.ok(app.includes("item.category==='structure'")&&app.includes("item.category==='unidentified-structure'"),'Confirmed structures and unknown geometry candidates must be separated.');
assert.ok(css.includes('.radar-map.is-scanning:before')&&css.includes('.island-contour')&&css.includes('.sky-art'),'The radar and day/night cards must have live vector visuals.');
console.log('Inspector Center ordered guide, last-good state, live gauges, chart animation and radar visuals: OK');


assert.ok(html.includes('id="liveCaptureIncident"') && html.includes('id="liveIncidentStatus"') && html.includes('id="liveIncidentDownload"'),"Live FPS inspection must expose a recoverable incident capture and export.");
assert.ok(html.includes("diagnostic-triage-core.js?v=1"),"The Inspector must load the shared triage core before specialist agents.");
assert.ok(liveDiagnostics.includes("elsn-inspector-incident-vault") && liveDiagnostics.includes("loadLatestIncident") && liveDiagnostics.includes("persistIncident"),"Live incident captures must persist in IndexedDB and be restored on a later Inspector visit.");
assert.ok(liveDiagnostics.includes("liveIncidentHistory") && liveDiagnostics.includes("renderIncidentHistory") && liveDiagnostics.includes("INCIDENT_LIMIT = 20"),"The Inspector must retain a bounded local incident history that can be reopened and exported.");
assert.ok(liveDiagnostics.includes("recentSamples:report.samples") && liveDiagnostics.includes("triageCore.analyzeReport"),"Incident exports must retain recent telemetry context and use the same structured diagnosis as post-match reports.");

assert.ok(app.includes("COMPARISON_CACHE_DB='elsn-inspector-coastal-comparison'")&&app.includes('indexedDB.open(COMPARISON_CACHE_DB,1)'),
  'Verified original comparison images must persist in IndexedDB on this device.');
assert.ok(app.includes('async function restoreSavedComparison()')&&app.includes('restoreSavedComparison();'),
  'The Inspector must restore the verified comparison automatically after reopening the page.');
assert.ok(app.includes('sourceArchiveName:file.name')&&app.includes('storagePersisted')&&app.includes('deleteSavedComparison()'),
  'The comparison archive must retain its source, report storage status and support explicit removal.');
assert.ok(app.includes('checkedDiffs!==16')&&app.includes('previews[pair.zoneId].difference[pair.phase]=captures.difference'),
  'The comparison must load and validate all 16 difference maps as well as both capture sides.');
assert.ok(app.includes('archiveHashesVerified!==104')&&app.includes('sha256Hex')&&app.includes('validateImageBlob'),
  'The import must check the 104-image archive declaration and verify imported image hashes and dimensions.');
assert.ok(app.includes('navigator.storage?.estimate?.()')&&app.includes('storageBytes*1.15'),
  'The Inspector must check available device storage before saving the 48 full-resolution images.');

console.log("Recoverable live incident capture and shared triage integration: PASS");

assert.ok(liveDiagnostics.includes("samples:(()=>{const context=history.slice(-14)") && liveDiagnostics.includes("context.push(snapshot)"),"The manual incident export must include the exact current reading even when it is not a valid frame window.");

assert.ok(app.includes("function renderRecentCaptureViews")&&app.includes("getPhaseCaptureUrl(zonePreviews,'after',row.id)")&&app.includes("item?.before?.cameraVerified===true&&item?.after?.cameraVerified===true"),
  "Recent view cards must be built only from before/after image pairs with verified cameras.");
assert.ok(app.includes("data-recent-zone")&&app.includes("activeCompareZone=button.dataset.recentZone"),
  "Selecting a recent view must open that same verified camera and hour in the main comparison slider.");
assert.ok(app.includes("data-capture-phase-choice")&&app.includes("capturePhaseSelect.dispatchEvent(new Event('change'"),
  "Quick capture time buttons must continue to drive the original selector used by the GitHub workflow.");
