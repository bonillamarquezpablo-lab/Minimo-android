"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const html=fs.readFileSync("inspector/index.html","utf8");
const js=fs.readFileSync("inspector/unified-workbench.js","utf8");
const app=fs.readFileSync("inspector/app.js","utf8");
new Function(app);
const css=fs.readFileSync("inspector/unified-workbench.css","utf8");
const live=fs.readFileSync("inspector/phase1-live.js","utf8");
new Function(js);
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
assert.ok(js.includes("move(sections.get(\"comparativa\"),\"wbCaptureComparisonSlot\")") && html.includes("<h3>Comparar versiones</h3>") && html.includes('id="compareDownloadBefore"'),"Capturas must contain the single before/after laboratory and its comparison workspace.");
assert.ok(js.includes("wb-inspector-cover") && js.includes("wb-cover-primary") && js.includes("wb-cover-card-game") && js.includes("wb-cover-card-report") && js.includes("wb-cover-card-captures"),"The Inspector must open on the medieval cover with the three primary section cards.");
assert.ok(js.includes("wb-cover-tools") && js.includes("data-wb-open-group") && js.includes("wb-cover-history"),"The cover must retain expandable advanced tools and the separate project history entry.");
assert.ok(js.includes('activate("inicio")') && js.includes('buttons.forEach(button=>button.addEventListener("click",()=>activate(button.dataset.wbTab)))') && js.includes('data-wb-home'),"Primary cards and return controls must navigate without removing any of the five sections.");
assert.ok(js.includes('dashboard.hidden=!isHome') && js.includes('dashboard.inert=!isHome') && js.includes('panel.inert=hidden') && js.includes('home.dataset.activeScreen=id'),"Opening a section must hide and deactivate every other screen, including the cover.");
assert.ok(!js.includes("Estudia cada cambio del mundo"),"Capturas must not show a second long introduction above its own laboratory heading.");
assert.ok(css.includes(".wb-inspector-cover[hidden]") && css.includes("display:none!important"),"The cover must be explicitly hidden despite its display:flex visual style.");
assert.ok(css.includes("body.wb-inspector-immersive .app-shell") && css.includes("max-width:none"),"Inspector views must fill the mobile viewport without the old centered content gutter.");


assert.ok(!js.includes("wbCaptureGallerySlot") && !js.includes("wbCaptureEvidenceSlot") && !js.includes("data-wb-go-partida"),"Capturas must not contain the manual game gallery, automatic test evidence, or a button to open the game.");
assert.ok(!js.includes("closest(\".capture-vault\")"),"Manual in-game screenshot storage must not be moved into the Capturas tab.");

assert.ok(html.includes("unified-workbench.css?v=38") && html.includes("unified-workbench.js?v=31"),"The refreshed incident queue and live-report assets must not be hidden behind stale browser cache keys.");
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
assert.ok(html.includes("unified-workbench.css?v=38") && html.includes("unified-workbench.js?v=31"),"The installed-app shortcut and touch controls must use fresh cache keys.");

const pwaManifest=JSON.parse(fs.readFileSync("manifest.webmanifest","utf8"));
assert.ok(pwaManifest.scope==="https://bonillamarquezpablo-lab.github.io/Minimo-android/" && pwaManifest.start_url==="https://bonillamarquezpablo-lab.github.io/Minimo-android/","The game and Inspector must remain in the same canonical root PWA scope.");
assert.ok(html.includes('<link rel="manifest" href="../manifest.webmanifest">'),"The Inspector must reuse the same installed-app manifest as the game.");
assert.ok(pwaManifest.shortcuts.some(shortcut=>shortcut.name==="Centro de Inspección"&&shortcut.url==="https://bonillamarquezpablo-lab.github.io/Minimo-android/inspector/"),"The installed app must expose a direct shortcut to the Inspector.");
assert.ok(!pwaManifest.shortcuts.some(shortcut=>shortcut.name==="Abrir juego"),"Do not add a separate game-launch action to the Inspector correction.");
assert.ok(pwaManifest.launch_handler?.client_mode==="navigate-existing","Incoming in-scope links must navigate the existing installed app window when supported.");
assert.ok(!Object.prototype.hasOwnProperty.call(pwaManifest,"handle_links"),"Do not rely on the unsupported handle_links manifest proposal for Android WebAPK routing.");
const requiredPwaIcons = [
  {src:"./icon-192.png",size:192},
  {src:"./icon-512.png",size:512}
];
for (const required of requiredPwaIcons) {
  const declaration=pwaManifest.icons.find(icon=>icon.src===required.src && icon.type==="image/png" && icon.sizes===required.size+"x"+required.size);
  assert.ok(declaration,"The PWA manifest must declare its "+required.size+"x"+required.size+" PNG app icon for reliable Android WebAPK installation.");
  const bytes=fs.readFileSync(required.src.replace(/^\.\//,""));
  assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),"PWA app icon must be a real PNG: "+required.src);
  assert.equal(bytes.readUInt32BE(16),required.size,"PWA app icon width must match the declared size: "+required.src);
  assert.equal(bytes.readUInt32BE(20),required.size,"PWA app icon height must match the declared size: "+required.src);
}

assert.ok(js.includes("data-wb-home") && !js.includes("wb-open-installed-game"),"All five Inspector screens must keep their original back navigation without injecting a separate game link.");
assert.ok(css.includes("position:sticky!important;top:0!important;z-index:25!important") && css.includes("min-height:52px") && css.includes("min-height:44px"),"The comparison action bar must remain easy to reach in DeX and on mobile.");
assert.ok(css.includes(".capture-viewer-toolbar{\n  position:sticky;") && css.includes(".capture-tool-button{\n  flex:0 0 auto;\n  min-height:44px"),"The comparison toolbar must also be sticky and touch-friendly on wide screens.");

console.log("Five-tab Inspector navigation, expandable existing tools and full report preservation: PASS");

assert.ok(html.includes('id="liveGameFrameWrap" hidden') && css.includes(".wb-primary-panel[hidden]{display:none!important}"),"The game frame must remain collapsed until the player starts a measurement and inactive main tabs must stay hidden.");
assert.ok(css.includes(".topbar .guide-fab{display:none!important}"),"The old long guided tour must not crowd the new simple home screen.");

assert.ok(css.includes("grid-template-columns:minmax(0,1fr) minmax(300px,340px)!important") && css.includes(".capture-side-controls{\n    grid-column:2!important;grid-row:2!important"),"Desktop Inspector must place the complete control rail beside the comparison image.");
assert.ok(css.includes(".capture-island-gallery{\n    grid-column:1/-1!important;grid-row:3!important") && css.includes("display:block!important;width:100%!important"),"The island photo carousel must remain below the comparison across the full width.");
assert.ok(css.includes("width:min(100%,var(--capture-stage-fit-width,100%))!important") && css.includes("aspect-ratio:16/9!important"),"The DeX comparison must use the responsive app-window width while preserving its landscape aspect ratio.");
assert.ok(css.includes("#compareStage.is-zoomed>img") && css.includes("object-fit:contain!important") &&
  css.includes("transform:none!important") && css.includes("width:100%!important;height:100%!important"),
  "Full-screen comparison must fill the viewport with the complete original capture, without magnification or crop.");
assert.ok(css.includes("var(--capture-stage-fit-width,100%)") &&
  css.includes("object-fit:contain!important") &&
  !css.includes("width:min(100%,117.3333dvh,1200px)!important"),
  "Maximized app layout must size the stage from the real visual column and preserve the entire landscape capture without cover-cropping.");
assert.ok(app.includes("new ResizeObserver(scheduleCompareStageFit)") &&
  app.includes("window.visualViewport?.addEventListener('resize',scheduleCompareStageFit") &&
  app.includes("compareVisualColumn.style.setProperty('--capture-stage-fit-width'"),
  "The comparison must recalculate its fitted width when the application window is maximized, restored, rotated or resized.");
assert.ok(html.includes('id="compareZoomExit"') && app.includes("fullscreenExit?.addEventListener('click',toggleCompareFullscreen)") &&
  app.includes("if(!active&&stage.classList.contains('is-zoomed'))setCompareFullscreenState(false)"),
  "The full-screen comparison must offer an on-image exit control and restore correctly on system exit.");
const sideRailStart=html.indexOf('<aside class="capture-side-controls"');
const sideRailEnd=html.indexOf("</aside>",sideRailStart);
assert.ok(sideRailStart>=0&&sideRailEnd>sideRailStart,"The comparison must have one dedicated right-hand control rail.");
for(const controlId of ["compareDownloadMenu","compareSideBySide","compareFullscreen","compareRange","compareZoneTrigger","capturePhaseTitle"])
  assert.ok(html.indexOf('id="'+controlId+'"')>sideRailStart&&html.indexOf('id="'+controlId+'"')<sideRailEnd,"The right-hand rail must contain "+controlId+".");
assert.ok(html.indexOf('id="compareStage"')<html.indexOf('id="captureRecentViews"'),"The island photo carousel must follow the comparison viewer in document order.");

const appLaunch = fs.readFileSync("inspector/app-launch.js","utf8");
assert.ok(html.includes('id="inspectorOpenApp"') && html.includes('src="app-launch.js?v=1"'),
  "The Inspector must expose its Android app handoff control and load the dedicated launcher.");
assert.ok(appLaunch.includes('matchMedia("(display-mode: standalone)")') &&
  appLaunch.includes('matchMedia("(display-mode: fullscreen)")') &&
  appLaunch.includes('navigator.standalone === true'),
  "The handoff control must stay hidden when the Inspector is already running as an installed app.");
assert.ok(appLaunch.includes("intent://") &&
  appLaunch.includes("android.intent.action.VIEW") &&
  appLaunch.includes("android.intent.category.BROWSABLE") &&
  appLaunch.includes("S.browser_fallback_url="),
  "The handoff must ask Android to resolve the Inspector's same-scope HTTPS URL, with a safe browser fallback.");
assert.ok(appLaunch.includes("/Android/i.test(navigator.userAgent || \"\")"),
  "The app handoff control must only appear on Android browsers.");
console.log("Android installed-app handoff contract: PASS");
