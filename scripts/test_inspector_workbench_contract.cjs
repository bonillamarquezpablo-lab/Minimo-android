"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const html=fs.readFileSync("inspector/index.html","utf8");
const js=fs.readFileSync("inspector/unified-workbench.js","utf8");
const app=fs.readFileSync("inspector/app.js","utf8");
const browserTest=fs.readFileSync("scripts/test_inspector_comparison_import.mjs","utf8");
const css=fs.readFileSync("inspector/unified-workbench.css","utf8");
const live=fs.readFileSync("inspector/phase1-live.js","utf8");
new Function(js);
new Function(app);
for(const id of ["diagnostico-en-vivo","telemetria","mundo","radar","comparativa","inteligencia-npc","patrulla-exploradores","control"])
  assert.ok(html.includes('id="'+id+'"'),"Existing Inspector capability must remain: "+id);
assert.ok(js.includes('id="wbReportSpecialists"'),"Unified report must include specialist findings.");
assert.ok(js.includes('id="wbPatrolReport"') && js.includes("loadLatestObserverPatrol"),"The unified report must load the independent 13-island patrol.");
assert.ok(js.includes("PATROL_REPORT_URL") && js.includes("rememberObserverPatrol"),"The latest patrol must enter the shared specialist memory.");
assert.ok(js.includes("patrol.cautions.map") && js.includes("wbPatrolCautions"),"The interface must display the provenance and renderer cautions produced by the patrol analyzer.");
assert.ok(js.includes("Agente de patrulla:") && js.includes("agent.specialization"),"Patrol roles must be shown as published rather than silently reassigned to session specialists.");

assert.ok(js.includes("function renderSpecialistIntelligence") && js.includes("function buildSpecialistIntelligence"),"Specialist findings must be rendered and hydrated from the shared memory.");
assert.ok(js.includes("api.remember") && js.includes("specialistIntelligence"),"The report must persist per-session specialist diagnoses and export them.");
assert.ok(js.includes("analyzeSessionIntelligence(report, memory, historicalReports)") && js.includes("reports[0], reports[0].status === \"completed\", reports"),"Eira must review multiple independent saved sessions to recognize recurring performance issues.");
assert.ok(js.includes("automaticCodeChanges: false") || js.includes("No cambian el mundo"),"Specialist analysis must remain read-only.");
for(const id of ["wbReportCopy","wbQuickRead","wbQuickReadTitle","wbQuickReadBody","wbReportMore","wbReportExportFull","wbReportMetrics","wbReportVerdict","wbReportIntegrity","wbReportActions","wbReportFindings","wbReportJson","wbReportImport","wbReportSpecialists","wbSpecialistSummary","wbSpecialistCards"])
  assert.ok(js.includes(id),"Unified report view missing: "+id);
for(const marker of ["workbench-tabs","workbench-deck","scroll-snap-type: x mandatory","overflow-x: auto","wb-report-metrics"])
  assert.ok(css.includes(marker),"Horizontal unified layout missing: "+marker);
for(const marker of ["sampleCoverage","gpuProfilerEnabled","drawCallsCounterSemantics","finalWorldInspection","longTasks","grassInstances","activeWorldShadowCasters"])
  assert.ok(js.includes(marker),"Advanced report analysis missing: "+marker);
assert.ok(js.includes("Copiar informe") && js.includes("navigator.clipboard.writeText"),"The short report must offer one-click copy of the complete evidence.");
assert.ok(js.includes("summary.lightingConditions") && js.includes("nightDropPercent"),"The summary must compare day and night FPS when both are measured.");
assert.ok(js.includes("summary.npcDialogue") && js.includes("dialogueEvidence.bubblesStarted"),"The short summary must reveal whether NPC dialogues were created and projected.");
assert.ok(js.includes('elsn-game-session-recovery-v1') && js.includes("function readRecoveryReport"),"The Inspector must detect a game session recovered from the pagehide journal.");
assert.ok(js.includes("function reconcileRecoveryReport") && js.includes("persistRecoveredReport"),"The Inspector must merge the emergency report into IndexedDB without deleting previous sessions.");
assert.ok(js.includes("function reportUpdatedAt") && js.includes("sortReportsNewestFirst"),"The latest report must be selected using its last update/finish time, not only its start time.");
assert.ok(js.includes("async function persistImportedReport") && js.includes("await persistImportedReport(candidate)"),"Imported reports must be persisted in the local IndexedDB archive, not only rendered temporarily.");
assert.ok(js.includes("Este historial pertenece a este navegador") || js.includes("no se sincroniza automáticamente entre móviles"),"The Inspector must clearly disclose that session history is local and not cross-device synchronized.");
assert.ok(js.includes("recoveredFromEmergency") && js.includes("Última partida recuperada del guardado de emergencia"),"Recovered sessions must be identified clearly in the report.");
const loadReportSource=js.slice(js.indexOf("async function loadReport"),js.indexOf("function bindReportActions"));
assert.ok(loadReportSource.includes("await reconcileRecoveryReport(reports)") && loadReportSource.includes("sortReportsNewestFirst(reports)"),"Recovery and timestamp ordering must run before rendering the latest session.");
assert.ok(css.includes(".wb-quick-read") && css.includes(".wb-report-full"),"The concise summary and collapsed technical report must have their own styles.");
assert.ok(js.includes("No se usa para decidir qué optimizar hasta calibrar el contador"),"Unverified draw-call counters must not guide optimization.");
assert.ok(js.includes("La mediana del percentil 95 por ventana"),"The report must explain frame-time percentiles in plain language.");
assert.ok(js.includes('activate("inicio")') && js.includes("Empezar por una tarea") && js.includes('data-wb-tab="partida"'),"The Inspector must open on its new cover while preserving the real-game card and previous task shortcuts inside the report.");
for(const marker of ['data-open-page="1"','data-open-page="2"','data-open-page="3"','data-open-page="4"','data-open-subview="patrulla-exploradores"','¿Va fluido?','¿Cómo está el mundo?','¿Funcionan personajes y animales?','¿Quieres comprobar un cambio?','label:"Rendimiento"','label:"Mundo y gráficos"','label:"Personajes y fauna"'])
  assert.ok(js.includes(marker),"The simplified home must expose the four unified task areas: "+marker);
assert.ok(js.includes('sections:[["mundo","Revisión 3D"],["radar","Islas"]]') && js.includes('move(sections.get("comparativa"),"wbCaptureComparisonSlot")'),"The visual before/after comparator must live in Capturas, separately from the world-tools accordion.");
assert.ok(!js.includes('data-open-page="5"') && !js.includes('wb-mode-card wb-mode-visual'),"Redundant fifth visual shortcut must be removed while the comparison subview remains available.");
for(const marker of ['function setUiMode(mode)','inspector-guided','inspector-expert','window.__ELSN_INSPECTOR_NAV__','data-ui-mode'])
  assert.ok(js.includes(marker),"The guided/expert mode controller is missing: "+marker);
for(const marker of ['.wb-mode-grid','.wb-mode-card','.workbench-modebar','@keyframes wb-section-in','prefers-reduced-motion'])
  assert.ok(css.includes(marker),"The dynamic all-in-one visual system is missing: "+marker);
assert.ok(js.includes('wbReportMore') && js.includes('Abrir todas las comprobaciones y herramientas avanzadas'),"Advanced reports, specialist evidence and raw data must remain available behind one disclosure.");

console.log("Five-area Inspector command center + complete advanced session report: PASS");

assert.ok(js.includes('id="wbIncidentQueue"') && js.includes("renderDiagnosticIncidentQueue"),"The workbench must show a short evidence-first incident queue before the specialist detail cards.");
assert.ok(js.includes("diagnosticTriage.tasks") && js.includes("acceptanceCriteria") && js.includes("requiredEvidence"),"Specialist tasks must be grounded in evidence and have explicit closure criteria.");
assert.ok(js.includes("api.submitTask") && js.includes("verificationRequired: true") && js.includes("bridgeStatus"),"Completed reports must dispatch idempotent investigative tasks and disclose whether an external agent is connected.");
console.log("Evidence-first triage queue and specialist task handoff: PASS");

assert.ok(js.includes("elsn-inspector-session-report") && live.includes("reportSource:'inspector-live-session'") && js.includes("saveInspectorLiveReport"),"The live Inspector session must generate and persist its own report, separately from old game-recorder sessions.");
assert.ok(js.includes("elsn-inspector-live-reports") && js.includes("loadInspectorLiveReports"),"Inspector-created reports must remain available locally between visits.");
assert.ok(js.includes("wbLiveReportExport") && js.includes("exportInspectorLiveReport"),"The live-session report must be exportable from the Informe tab.");
assert.ok(js.includes("move(sections.get(\"comparativa\"),\"wbCaptureComparisonSlot\")") && html.includes("<h3>Visor de comparación: antes / después</h3>") && html.includes('id="compareDownloadBefore"'),"Capturas must contain the single before/after laboratory and its comparison workspace.");
assert.ok(js.includes("wb-inspector-cover") && js.includes("wb-cover-primary") && js.includes("wb-cover-card-game") && js.includes("wb-cover-card-report") && js.includes("wb-cover-card-captures"),"The Inspector must open on the medieval cover with the three primary section cards.");
assert.ok(js.includes("wb-cover-tools") && js.includes("data-wb-open-group") && js.includes("wb-cover-history"),"The cover must retain expandable advanced tools and the separate project history entry.");
assert.ok(js.includes('activate("inicio")') && js.includes('buttons.forEach(button=>button.addEventListener("click",()=>activate(button.dataset.wbTab)))') && js.includes('data-wb-home'),"Primary cards and return controls must navigate without removing any of the five sections.");
assert.ok(js.includes('dashboard.hidden=!isHome') && js.includes('dashboard.inert=!isHome') && js.includes('panel.inert=hidden') && js.includes('home.dataset.activeScreen=id'),"Opening a section must hide and deactivate every other screen, including the cover.");
assert.ok(!js.includes("Estudia cada cambio del mundo"),"Capturas must not show a second long introduction above its own laboratory heading.");
assert.ok(css.includes(".wb-inspector-cover[hidden]") && css.includes("display:none!important"),"The cover must be explicitly hidden despite its display:flex visual style.");
assert.ok(css.includes("body.wb-inspector-immersive .app-shell") && css.includes("max-width:none"),"Inspector views must fill the mobile viewport without the old centered content gutter.");


assert.ok(!js.includes("wbCaptureGallerySlot") && !js.includes("wbCaptureEvidenceSlot") && !js.includes("data-wb-go-partida"),"Capturas must not contain the manual game gallery, automatic test evidence, or a button to open the game.");
assert.ok(!js.includes("closest(\".capture-vault\")"),"Manual in-game screenshot storage must not be moved into the Capturas tab.");

assert.ok(html.includes("unified-workbench.css?v=30") && html.includes("unified-workbench.js?v=30"),"The refreshed incident queue and live-report assets must not be hidden behind stale browser cache keys.");
assert.ok(js.includes("wb-live-report-coverage") && js.includes("Muestras descartadas"),"The live Inspector report must expose sample retention coverage and discarded readings.");


const incidentQueuePosition=js.indexOf('id="wbIncidentQueue"');
const longReportPosition=js.indexOf('id="wbReportMore"');
assert.ok(incidentQueuePosition>=0&&longReportPosition>incidentQueuePosition,"The short incident queue must appear before the long technical report disclosure.");
assert.ok(js.includes('["verified","needs-verification"].includes(task.status)')&&js.includes('task.queuedTaskId'),"The incident queue must preserve verified versus unverified task outcomes after reload.");
assert.ok(js.includes('triageStatus || specialist.status'),"The specialist card must show the diagnostic review state without overwriting its original evidence classification.");

assert.ok(js.includes("function legacyReportPage()") && js.includes("function reportPage()"),"The full diagnostic report must remain available inside the single-screen interface.");
for(const marker of ["wb-five-dashboard","wbGameSessionSlot","wbReportArchiveSlot","wbLiveSessionReport","wbLiveReportState","wbLiveReportContent","wbCaptureComparisonSlot","wbSingleToolGroups","wbToolsFooterSlot","Abrir partida real","Capturar muestra","Finalizar y guardar informe"])
  assert.ok(js.includes(marker),"The unified single-screen workflow is missing: "+marker);
assert.ok(js.includes("liveGameStart") && js.includes("liveCaptureIncident") && html.includes('id="liveIncidentDownload"'),"The single-screen flow must use the existing measurement, incident capture and export controls.");
assert.ok(js.includes("wb-live-primary-action") && js.includes("wb-live-secondary-actions") && js.includes("wb-live-options"),"The live controls must be grouped into a compact, touch-friendly action bar.");
assert.ok(js.includes("Entra al mundo: medimos automáticamente."),"The live session instructions must be concise and explain automatic sampling.");
assert.ok(css.includes(".wb-live-control-stack") && css.includes(".wb-live-secondary-actions") && css.includes(".wb-live-statusline"),"The live action bar must have dedicated mobile-first styling.");
assert.ok(js.includes("for(const group of groups)") && js.includes("wb-single-tool-group"),"Existing world, performance, character and test tools must remain accessible in one expandable tool area.");
for(const marker of [".wb-five-heading",".wb-primary-nav",".wb-primary-tab",".wb-primary-panel",".wb-game-advanced",".wb-history-entry"])
  assert.ok(css.includes(marker),"The compact single-screen Inspector styling is missing: "+marker);
assert.ok(html.includes("unified-workbench.css?v=30") && html.includes("unified-workbench.js?v=30"),"The simplified Inspector assets must use fresh cache keys.");
console.log("Five-tab Inspector navigation, expandable existing tools and full report preservation: PASS");

assert.ok(html.includes('id="liveGameFrameWrap" hidden') && css.includes(".wb-primary-panel[hidden]{display:none!important}"),"The game frame must remain collapsed until the player starts a measurement and inactive main tabs must stay hidden.");
assert.ok(css.includes(".topbar .guide-fab{display:none!important}"),"The old long guided tour must not crowd the new simple home screen.");

assert.ok(html.includes('role="tablist" aria-label="Secciones de capturas"')&&html.includes('data-capture-tab="evidencias"')&&html.includes('data-capture-tab="rendimiento"'),"Capturas must use working tabs for evidence and performance, not stale links to another screen.");
const captureStatusPosition=html.indexOf('id="compareImportStatus"');
const captureBackupPosition=html.indexOf('<details class="capture-selection-details">');
assert.ok(captureStatusPosition>=0&&captureBackupPosition>captureStatusPosition,"The automatic capture status must stay visible above the collapsed optional ZIP backup.");
assert.ok(html.includes("Las comparaciones nuevas se guardan automáticamente aquí. No tienes que importar archivos."),"The Capturas introduction must explain that new comparisons are loaded automatically, not taken manually.");
assert.ok(app.includes("const automaticStatus=$('compareImportStatus')")&&app.includes("publishedReady"),"The visible capture status must be updated from the verified published comparison.");

assert.ok(html.includes('data-capture-tab="all"')&&html.includes('data-capture-tab="comparativas"')&&html.includes('data-capture-tab="evidencias"')&&html.includes('data-capture-tab="rendimiento"'),"Capturas must expose the four compact workspace tabs.");
for(const marker of ["captureAllLiveSlot","captureQuickCaptureSlot","captureComparisonSlot","captureEvidenceSlot","capturePerformanceSlot"])
  assert.ok(html.includes('id="'+marker+'"'),"Capture workspace slot missing: "+marker);
assert.ok(js.includes("function node(")&&js.includes('captureSection.querySelector(".capture-request-details")')&&js.includes('move(sections.get("telemetria"),captureTarget("capturePerformanceSlot"))')&&!js.includes('move(captureSection.querySelector("#captureRecentViews")'),"The capture request and performance tools must be moved without separating the island carousel from its comparison viewer.");
assert.ok(js.includes('window.__ELSN_CAPTURE_NAV__=id=>setCaptureView(id)')&&app.includes('window.__ELSN_CAPTURE_NAV__?.("comparativas")')&&app.includes("comparePanel.scrollTop=0"),"Selecting a saved island must return to the comparison tab without scrolling the document.");
assert.ok(js.includes('document.documentElement.classList.toggle("elsn-capture-screen-lock",id==="capturas")')&&js.includes("document.body.dataset.inspectorCaptureView=id")&&js.includes("if(!hidden)panel.scrollTop=0"),"Opening Capturas must lock the document, switch one inner screen at a time and reset only the active screen.");
assert.ok(css.includes("html.elsn-capture-screen-lock")&&css.includes("#comparativa .capture-workbench-view[hidden]")&&css.includes("overflow-y:auto"),"Capturas must use a fixed-height application shell with one active internal screen, not a long document.");
assert.ok(browserTest.includes("Each Capturas tab must replace the visible screen")&&browserTest.includes("Switching Capturas tabs must not scroll the page")&&browserTest.includes("Capturas must occupy one fixed app screen"),"The mobile browser test must click every tab and verify true screen switching without document scrolling.");
assert.ok(css.includes("#comparativa>.capture-nav-tabs button[aria-selected=true]")&&css.includes("#comparativa .capture-workbench-view[hidden]"),"The capture workspace tabs must have a clear active state and hide inactive panels.");
assert.ok(css.includes("#comparativa #capturePerformanceSlot>#telemetria")&&css.includes("#comparativa #captureComparisonSlot .capture-island-gallery"),"Performance metrics must remain in their tab and the island carousel must stay directly below the comparison viewer.");

// Capture workspace regression coverage includes navigation, moved existing views and retained tools.
