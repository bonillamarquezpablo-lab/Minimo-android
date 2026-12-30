"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const html=fs.readFileSync("inspector/index.html","utf8");
const publisher=fs.readFileSync("scripts/publish-inspector-status.mjs","utf8");
const live=fs.readFileSync("inspector/phase1-live.js","utf8");
const app=fs.readFileSync("inspector/app.js","utf8");
const workbench=fs.readFileSync("inspector/unified-workbench.js","utf8");
const workbenchCss=fs.readFileSync("inspector/unified-workbench.css","utf8");
const compactJs=fs.readFileSync("inspector/compact-advanced.js","utf8");
const compactCss=fs.readFileSync("inspector/compact-advanced.css","utf8");
const css=fs.readFileSync("inspector/style.css","utf8");

for(const id of ["compareZone","compareRange","beforeImage","afterImage","differenceImage","phaseName","phaseTime","phaseMeta","compareZoneCount","comparePhaseCount","compareZoneDelta","compareCaptureState","compareOverallStatus","compareChangedRatio","compareChangedPixels","compareCameraStatus","compareMeanDelta","compareEdgeDelta","compareCaptureStatus","compareVersionPair","compareFullscreen","compareReset"])
 assert.ok(html.includes('id="'+id+'"'),"Before/after comparator control missing: "+id);
assert.ok(workbench.includes("wbCaptureComparisonSlot") &&
 workbench.includes('move(sections.get("comparativa"),"wbCaptureComparisonSlot")'),
 "The Capturas main tab must receive the before/after comparison component.");
for(const id of ["captureIslandIndex","captureProfile","capturePhase","captureRunButton","captureRunStatus"])
 assert.ok(html.includes('id="'+id+'"'),"The one-view capture form is missing "+id);
assert.ok(app.includes("async function launchSingleCapture")&&app.includes("capture_only:true")&&
 app.includes("CAPTURE_BRANCH='feat/arena-cinematic-06409'")&&
 app.includes("CAPTURE_BASELINE='main'"),
 "The capture form must dispatch a one-view request against the correct candidate and baseline.");
assert.ok(html.includes("<h3>Comparar versiones</h3>") && html.includes('id="compareDownloadBefore"') &&
 workbench.includes("wbCaptureComparisonSlot") &&
 html.includes("compareZone") && html.includes("compareRange"),
 "Capturas must retain one clear visual-lab heading and its real zone/time comparison controls.");
assert.ok(workbench.includes('dashboard.hidden=!isHome') && workbench.includes('panel.inert=hidden') && !workbench.includes("Estudia cada cambio del mundo"),
 "Capturas must open as a separate screen and contain only one visual-lab introduction.");
assert.ok(app.includes("fullscreen.hidden=!enabled") && app.includes("La vista se activará cuando haya capturas verificadas."), "The empty viewer must not offer inactive full-screen actions.");
assert.ok(app.indexOf("setCompareControlsEnabled(false);")<app.indexOf("function renderCompare(manifest,forceRetry=false)"), "The comparison controls must start disabled before the first evidence manifest is available.");
assert.ok(app.includes("function setCompareControlsEnabled") && app.includes("if(sliderPanel)sliderPanel.hidden=!enabled") && app.includes("setCompareControlsEnabled(false)"),
 "The comparison slider and presets must disappear while images are unavailable and return when verified evidence exists.");
assert.ok(workbenchCss.includes(".wb-inspector-cover[hidden]") && workbenchCss.includes("body.wb-inspector-immersive .app-shell") && workbenchCss.includes("max-width:none"),
 "The cover must truly disappear and the mobile work area must use the available screen width.");
assert.ok(workbenchCss.includes(".capture-empty-state{") && workbenchCss.includes("min-height:185px") && workbenchCss.includes(".capture-phase-tabs"),
 "The waiting state and time-of-day controls must be compact on mobile.");

assert.ok(!html.includes('id="captureGameScreenshot"') &&
 !html.includes('id="captureVaultGrid"') &&
 !live.includes("captureGameScreenshot") &&
 !workbench.includes("wbCaptureGallerySlot") &&
 !workbench.includes("data-wb-go-partida"),
 "Capturas must not offer a manual in-game gallery or a button to open the game.");
assert.ok(!workbench.includes("wbCaptureEvidenceSlot"),
 "Automatic test evidence must remain with the test tools and not be mixed into version comparison.");

for(const marker of ["elsn-inspector-session-report","function finishLiveSession()","reportSource:'inspector-live-session'","summary:{","samples,recentSamples:samples.slice(-60)"])
 assert.ok(live.includes(marker),"The live gameplay report pipeline is missing: "+marker);
assert.ok(workbench.includes("elsn-inspector-live-reports") &&
 workbench.includes("saveInspectorLiveReport") &&
 workbench.includes("renderInspectorLiveReport"),
 "The session report generated from Partida must be saved and displayed in Informe.");


assert.ok(app.includes("activeCompareZone") &&
 app.includes("setCompareImageFrame") &&
 app.includes("compareZone") &&
 app.includes("comparisonMode==='side-by-side'") &&
 app.includes("function getPhaseCaptureUrl") && app.includes("getPhaseCaptureUrl(selectedPreviews,'before',activePhase)") && app.includes("getPhaseCaptureUrl(selectedPreviews,'after',activePhase)"),
 "The comparison viewer must switch zones and reveal a selected hour from the four-frame contact strip.");
assert.ok(app.includes("function toggleCompareFullscreen") && app.includes("data-compare-preset") && app.includes("compareChangedRatio") && app.includes("compareZoneDelta") && app.includes("pointerdown") && app.includes("function setComparePositionFromPointer"),
 "The visual lab must expose full-screen review, wipe presets and measured per-zone/per-phase comparison data.");
assert.ok(app.includes("inset(0 0 0 '+comparePosition+'%)") && !app.includes("inset(0 '+(100-comparePosition)+'% 0 0)"),"The DESPUÉS image must remain on the right of the divider to match the ANTES/DESPUÉS labels.");
assert.ok(html.includes('id="compareDownloadBefore"') && html.includes('id="compareSideBySide"') && html.includes("Mapa de diferencias") && html.includes("Ampliar"),
 "Capturas must render as a dedicated visual laboratory rather than a basic single-slider panel.");

assert.ok(css.includes(".compare-selectors") &&
 css.includes(".compare-zone-meta") &&
 css.includes(".compare-stage"),
 "The zone selector and slider must retain a responsive mobile layout.");
assert.ok(workbenchCss.includes(".wb-live-session-report") &&
 workbenchCss.includes(".wb-live-report-grid") &&
 workbenchCss.includes(".wb-capture-comparison-slot"),
 "The generated session report and comparison workspace must be styled as separate areas.");
assert.ok(workbenchCss.includes(".capture-lab-hero") &&
 workbenchCss.includes(".capture-overview-grid") &&
 workbenchCss.includes(".capture-zone-select") &&
 workbenchCss.includes(".capture-phase-card") &&
 workbenchCss.includes(".capture-compare-stage") &&
 workbenchCss.includes(".capture-inspector-panel") && workbenchCss.includes("touch-action:pan-y"),
 "The comparison workspace must have a distinct responsive visual-lab layout.");

assert.ok(/phase1-live\.js\?v=12/.test(html) &&
 /app\.js\?v=20261230\.1/.test(html),
 "The live report and zone comparison scripts must use fresh cache keys.");
assert.ok(app.includes("function getPhaseCaptureUrl") && app.includes("evidence-zone-grid") && app.includes("evidence-card-state"),"The gallery must group full-resolution pairs by island and hour.");

for(const marker of ["data-evidence-image","data-evidence-key","image.onerror","naturalWidth>=640","naturalHeight>=360","ready.length===2&&verified","is-image-invalid","pares verificados"])
 assert.ok(app.includes(marker),"The gallery must verify real image loads and camera metadata before counting evidence: "+marker);
assert.ok(app.includes("grid.querySelectorAll('[data-evidence-pair]')") &&
 app.includes("grid.querySelectorAll('img[data-evidence-image]')"),
 "The gallery must keep pair cards separate from their two image elements while updating asynchronous load status.");
assert.ok(app.includes("COMPARACIÓN VERIFICADA") &&
 app.includes("setCompareControlsEnabled(false);") &&
 app.includes("Comprobando integridad de las imágenes originales"),
 "The before/after viewer must keep its controls disabled until both original images are successfully decoded.");

for(const marker of ["expectedFramesPerBuild: comparisonPlan.shots.length","selectedIndexes=captureScope==='single-coast-zone'?[0]",":['single-view','capture-batch'].includes(captureScope)?selectedIslandNumbers.map(value=>value-1):expectedIndexes","requestedProfile=process.env.HRAFN_CAPTURE_PROFILE||'wet-dry-transition'","requestedPhase=process.env.HRAFN_CAPTURE_PHASE||'dawn'","sourceCoverageIslandCount:expectedIndexes.length","profilesPerIsland: comparisonPlan.profileCount","coast-island-","surf-foam","wet-dry-transition","cameraVerified","visualAudit","sha256:result.sha256","inspectCameraPair(row.before,row.after","clockReadback?.timeOfDay"])
console.log("Inspector live-session report + Capturas UI contract: PASS");

function matchingTagEnd(source, start, tag) {
  const pattern = new RegExp(`<\\/?${tag}\\b[^>]*>`, "ig");
  pattern.lastIndex = start;
  let depth = 0;
  let match;
  while ((match = pattern.exec(source))) {
    if (match[0].startsWith("</")) depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (depth === 0) return pattern.lastIndex;
  }
  return -1;
}
const comparePanelStart = html.indexOf('<article class="panel compare-panel capture-lab">');
const comparePanelEnd = matchingTagEnd(html, comparePanelStart, "article");
const quickCaptureStart = html.indexOf('<article class="panel capture-request-panel"');
const quickCaptureEnd = matchingTagEnd(html, quickCaptureStart, "article");
assert.ok(comparePanelStart >= 0 && comparePanelEnd > comparePanelStart &&
  quickCaptureStart > comparePanelEnd && quickCaptureEnd > quickCaptureStart,
  "Quick capture must be a separate sibling panel after the complete comparator, never nested in its measurements.");


for(const id of ["compareDownloadBefore","compareDownloadAfter","compareDownloadDifference","compareRetry","compareSaveStatus","compareAssetStatus","compareEmptyTitle","compareEmptyMessage","compareArchiveLink"])
 assert.ok(html.includes('id="'+id+'"'),"Capturas must expose the saved-image control/state: "+id);
for(const marker of ["function safeComparisonUrl","function downloadCurrentCapture","function showCompareImageFailure","function setCompareEmpty","createImageBitmap","safeArchive","compareArchiveLink"])
 assert.ok(app.includes(marker),"Capture recovery/download contract missing: "+marker);
assert.ok(app.includes("image.onload") && app.includes("image.onerror") && app.includes("compareRetry"),"Remote capture loading must detect missing images and provide a retry.");
assert.ok(app.includes("link.download="),"Each captured image must have a direct local download filename.");
assert.ok(workbenchCss.includes(".capture-save-menu") && workbenchCss.includes(".capture-metrics") && workbenchCss.includes(".capture-asset-status"),"Capturas must use a compact viewer with save controls and collapsed measurements.");
console.log("Capturas image persistence, remote load recovery, per-image download and compact workspace contract: PASS");

assert.ok(app.includes("async function fetchComparisonProgress") &&
 app.includes("async function loadPublishedComparison") &&
 app.includes("function hasPublishedComparison") &&
 app.includes("publishedComparisonData"),
 "The mobile Inspector must request the small published comparison index before falling back to the full report.");
assert.ok(app.includes("RAW+'/comparison-catalog.json?cache='+Date.now()") &&
 app.includes("Number(catalog?.original?.pairCount)!==104") &&
 app.includes("Number(catalog?.focused?.pairCount)!==16") &&
 app.includes("countVerifiedComparisonPairs(original)!==104") &&
 app.includes("countVerifiedComparisonPairs(focused)!==16"),
 "The public Inspector must preserve the complete 104-pair original archive and the 16-pair matched close-up catalog.");
assert.ok(app.includes("const allowedScopes=['capture-batch','island-coast-closeup-24','island-coast-40','island-coast-smoke-4','single-view','single-coast-zone','full','matched-original-16']") &&
 app.includes("if(catalog?.recent&&!isValidCatalogEntry(catalog.recent))return false") &&
 app.includes("recent.capturePlan?.scope===String(catalog.recent?.captureScope||'')") &&
 app.includes("const recentValid=!!(") &&
 app.includes("const availableRecent=recentValid?recent:null") &&
 app.includes("countVerifiedComparisonPairs(recent)===Number(catalog.recent?.pairCount)") &&
 app.includes("const historyEntries=Array.isArray(catalog?.history)?catalog.history.filter(isValidCatalogEntry):[]") &&
 app.includes("historyComparisonData=validHistory") &&
 app.includes("historyPairCount"),
 "The Inspector must validate independent recent batches and append the previously hidden complete history without hiding the original archive.");
assert.ok(app.includes("namespace(recent,'recent','TANDA RECIENTE')") &&
 app.includes("recentIndependent:!!recent") &&
 app.includes("id.startsWith('history-')") &&
 app.includes("HISTORIAL DE TANDAS ANTERIORES"),
 "Recent and older independent batches must appear as distinct catalogue groups.");
assert.ok(app.includes("const latestId=String(catalog?.latest?.runId||'')") &&
 app.includes("if(catalog?.latest&&!isValidCatalogEntry(catalog.latest))return false") &&
 app.includes("countVerifiedComparisonPairs(latest)===Number(catalog.latest?.pairCount)") &&
 app.includes("latest.capturePlan?.scope===String(catalog.latest?.captureScope||'')") &&
 app.includes("const latestValid=!!(") &&
 app.includes("const availableLatest=latestValid?latest:null") &&
 app.includes("ÚLTIMA TANDA PUBLICADA"),
 "The Inspector must load the latest complete batch without replacing the original or earlier verified history.");
assert.ok(app.includes("if(newestAvailable?.zones?.length&&String(newestAvailable.runId)!==previousLatestId)") &&
 app.includes("const defaultLatestZone=newestAvailable.zones.find(zone=>/wet-dry-transition/.test(String(zone.id||'')))||newestAvailable.zones[0]") && app.includes("activeCompareZone=prefix+defaultLatestZone.id;"),
 "A newly published capture batch must become the selected gallery view automatically.");
assert.ok(publisher.includes("async function readPublishedJson") &&
 publisher.includes("captureScope==='matched-original-16'") &&
 publisher.includes("['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch'].includes(captureScope)") &&
 publisher.includes("latestRunId:catalog.latest.runId"),
 "The publisher must preserve the catalogue and automatically register complete verified coastal batches.");
assert.ok(css.includes("#comparativa .capture-compare-stage") &&
 css.includes("aspect-ratio:16/9") &&
 css.includes("max-height:none"),
 "The exact 16:9 override must win over legacy mobile stage-height rules.");
console.log("Compact history index and mobile 16:9 override contract: PASS");

assert.ok(html.includes('compact-advanced.css?v=3') && html.includes('compact-advanced.js?v=6'),
 "The compact advanced workbench assets must load with the capture screen.");
assert.doesNotThrow(()=>new Function(compactJs),"The additive precision controls must remain valid JavaScript.");
assert.ok(compactJs.includes("document.addEventListener('pointerdown',e=>") &&
  compactJs.includes("document.addEventListener('pointermove',e=>") &&
  compactJs.includes("e.clientX>=rect.left&&e.clientX<=rect.right") &&
  compactJs.includes("stage.setPointerCapture(e.pointerId)") &&
  compactJs.includes("panX+=e.clientX-panPointer.x") &&
  compactJs.includes("applyZoom();"),
  "Pan mode must capture gestures inside the comparison hitbox and move both synchronized images for mouse, touch and pen.");
for(const feature of ["capture-precision-tools","Zoom sincronizado","Lupa A/B","Opacidad DESPUÉS","data-zoom-reset","preloadNear","capture-ab-loupe","setPointerCapture"])
 assert.ok(compactJs.includes(feature),"Advanced compact interaction missing: "+feature);
assert.ok(compactCss.includes(".capture-precision-body") && compactCss.includes(".capture-ab-loupe") &&
 compactCss.includes("content-visibility:auto") && compactCss.includes("prefers-reduced-motion"),
 "Advanced tools must stay folded into the existing layout, virtualize offscreen thumbnails and respect reduced motion.");



assert.ok(html.indexOf('<article class="panel compare-panel capture-lab">')>=0 &&
  html.indexOf('<article class="panel compare-panel capture-lab">')<html.indexOf('<article class="panel capture-request-panel"'),
  "The verified before/after comparator must be the first workspace panel; quick capture follows it.");
const workbenchCssVersion = Number(html.match(/unified-workbench\.css\?v=(\d+)/)?.[1] || 0);
assert.ok(workbenchCssVersion >= 40 &&
  workbenchCss.includes('#comparativa .capture-compact-selectors') &&
  workbenchCss.includes('@media(max-width:760px)') &&
  workbenchCss.includes('#comparativa .capture-phase-tabs'),
  "The compact mobile-first capture layout must ship with a versioned CSS cache key and its responsive selectors.");

const captureAuditPosition=html.indexOf('<details class="capture-import-status capture-auto-status capture-auto-details" id="captureAutoDetails">');
const compareViewPosition=html.indexOf('id="captureViewCompare"');
const compareSlotPosition=html.indexOf('<div id="captureComparisonSlot"></div>',compareViewPosition);
assert.ok(captureAuditPosition>compareSlotPosition &&
  html.indexOf('id="compareImportStatus"')>compareSlotPosition &&
  html.includes('id="compareImportDetails"') &&
  html.includes('<h2 class="capture-screen-reader-title">Capturas</h2>'),
  "The live archive count and expandable audit must sit after the comparison and island gallery, not above the tabs.");
assert.ok(!html.includes('CAPTURAS GUARDADAS') &&
  !html.includes('Elige una isla y una hora para comparar.') &&
  !html.includes('class="section-heading capture-page-heading"'),
  "Capturas must not spend the top of the screen on a redundant title or instruction.");
assert.ok(workbenchCss.includes('#comparativa #captureComparisonSlot>details.capture-auto-details>summary') &&
  workbenchCss.includes('text-overflow:ellipsis!important') &&
  workbenchCss.includes('>p#compareImportDetails'),
  "The relocated audit summary must stay compact and its full details remain readable.");


assert.ok(html.includes('id="captureRecentGrid"') &&
 html.includes('capture-island-carousel') &&
 html.includes('Galería de islas'),
 "Capturas must expose the horizontal island-first gallery directly beneath the selected comparison.");
assert.ok(app.includes("function renderIslandGallery(data)") &&
 app.includes("const groups=new Map()") &&
 app.includes("data-island-index") &&
 app.includes("capture-island-version") &&
 app.includes("DESPUÉS · v"),
 "The island gallery must group the verified archive into per-island cards with their own thumbnail and exact build pair.");
assert.ok(app.includes("sourceRank=id=>id.startsWith('latest:')?5:id.startsWith('recent:')?4:id.startsWith('focus:')?3:id.startsWith('history-')?2:1") &&
 app.includes("renderIslandGallery(data)") &&
 app.includes("data-recent-zone"),
 "The carousel must prefer the latest Island 1 images, keep linked close-ups ahead of the old archive where available, and change the viewer when a card is tapped.");
assert.ok(workbenchCss.includes(".capture-recent-grid.capture-island-carousel") &&
 workbenchCss.includes("scroll-snap-type: x mandatory") &&
 workbenchCss.includes("overflow-x: auto") &&
 workbenchCss.includes(".capture-island-card.is-selected"),
 "The island cards must be an actual horizontal touch carousel with a visible selected state.");
assert.ok(html.indexOf('id="compareStage"')<html.indexOf('id="captureRecentGrid"') &&
 html.indexOf('id="captureRecentGrid"')<html.indexOf('class="capture-request-details"') &&
 html.includes("Nueva captura rápida"),
 "The phone layout must show the selected comparison first, the island carousel beneath it, and keep the optional quick-capture form collapsed.");

const captureSideStart=html.indexOf('<aside class="capture-side-controls"');
const captureSideEnd=html.indexOf("</aside>",captureSideStart);
assert.ok(html.indexOf('id="compareStage"')<html.indexOf('id="captureRecentGrid"') &&
 html.indexOf('id="captureRecentGrid"')<html.indexOf('class="capture-selection-details"') &&
 captureSideStart>=0&&captureSideEnd>captureSideStart &&
 html.indexOf('id="compareZoneTrigger"')>captureSideStart&&html.indexOf('id="compareZoneTrigger"')<captureSideEnd &&
 html.indexOf('capture-phase-compact')>captureSideStart&&html.indexOf('capture-phase-compact')<captureSideEnd &&
 html.indexOf('id="compareDownloadMenu"')>captureSideStart&&html.indexOf('id="compareDownloadMenu"')<captureSideEnd &&
 html.includes('CAMBIAR ZONA') && html.includes('Archivo de capturas original'),
 "The zone, time and viewer actions must share the side rail; the archive remains below the full-width island gallery.");
assert.ok(workbenchCss.includes("height:auto") &&
 workbenchCss.includes("aspect-ratio:16/9") &&
 workbenchCss.includes("object-fit:contain !important") &&
 workbenchCss.includes("min-height:0") &&
 workbenchCss.includes("position:static !important") &&
 workbenchCss.includes("overflow-x:clip"),
 "Mobile captures must show the full landscape image at a compact 16:9 height without sticky-tab overlap or horizontal page overflow.");

assert.ok(workbenchCss.includes("details.capture-selection-details:not([open]) > :not(summary)") &&
 workbenchCss.includes("details.capture-request-details:not([open]) > :not(summary)") &&
 workbenchCss.includes("details.capture-metrics:not([open]) > :not(summary)") &&
 workbenchCss.includes("display:none !important"),
 "Closed mobile capture accordions must actually hide their controls and metrics instead of expanding the page.");
assert.ok(workbenchCss.includes("height:auto !important") &&
 workbenchCss.includes("aspect-ratio:16/9 !important") &&
 workbenchCss.includes("min-height:0 !important") &&
 workbenchCss.includes("max-height:none !important"),
 "The mobile comparison must remain a compact landscape frame, never a tall portrait panel.");


assert.ok(app.includes("stage.dataset.ready!=='true'") && app.includes("comparisonMode!=='wipe'") && app.includes("grid.addEventListener('pointerleave'"),"El deslizador solo debe arrastrarse con imágenes verificadas y el carrusel debe recuperarse al soltar el ratón fuera.");
assert.ok(workbenchCss.includes("scroll-snap-type:none;scroll-behavior:auto") && workbenchCss.includes("touch-action:pan-x pan-y") && workbenchCss.includes("cursor:ew-resize"),"El carrusel y el comparador deben conservar el gesto de arrastre sin bloquear el desplazamiento vertical táctil.");
assert.ok(html.includes("unified-workbench.css?v=40&drag=2&touch=2&header=clean-v2&quiet=v4&windowfit=2"),"La hoja de estilos responsive debe cargarse con una clave de caché nueva.");
assert.ok(workbenchCss.includes("width:100%!important;") && workbenchCss.includes("max-height:none!important;") &&
 workbenchCss.includes("aspect-ratio:16/9!important;") && workbenchCss.includes("object-fit:contain!important;") &&
 workbenchCss.includes("object-position:center center!important;") &&
 workbenchCss.includes("max-width:1400px!important"),
 "Desktop and DeX window resizing must use the full comparison-column width, preserve 16:9, and show the whole capture without crop.");
assert.ok(workbenchCss.includes("@media(min-width:900px)") &&
 workbenchCss.includes("not(:fullscreen):not(.is-zoomed)")===false,
 "The fit must apply to the normal maximized application window, not only to the viewer's own fullscreen button.");

const comparisonHeadingStart=html.indexOf('<div class="capture-lab-heading">');
const comparisonHeadingEnd=html.indexOf('</div>',comparisonHeadingStart);
const comparisonHeading=html.slice(comparisonHeadingStart,comparisonHeadingEnd);
assert.ok(comparisonHeading.includes('<span class="capture-lab-kicker">COMPARACIÓN</span>') &&
  comparisonHeading.includes('<h3>Comparar versiones</h3>') && workbenchCss.includes(".capture-lab-heading h3{"),
  "The comparison header must collapse its two visible title lines into one quiet label while keeping an accessible heading.");
assert.ok(html.includes('<h3 id="captureRecentTitle">Galería de islas</h3>') &&
  !html.includes('GALERÍA DEL ARCHIPIÉLAGO') && !html.includes('>Elige una isla</h3>'),
  "The island gallery must use one unified heading instead of a kicker plus a second line.");
assert.ok(workbenchCss.includes('min-height:24px!important') &&
  workbenchCss.includes('min-height:26px!important') &&
  workbenchCss.includes('.capture-visually-hidden') &&
  workbenchCss.includes('.capture-island-gallery-hint{'),
  "The back action, tabs and capture labels must be visually compact without removing accessible names or controls.");


assert.ok(app.includes("const zones=[...latestSet.zones,...recentSet.zones,...historySets.flatMap(set=>set.zones),...detail.zones,...archive.zones]") &&
 app.includes("const historyEntries=Array.isArray(catalog?.history)?catalog.history.filter(isValidCatalogEntry):[]") &&
 app.includes("const uniqueHistoryEntries=historyEntries.filter") &&
 app.includes("historyComparisonData=validHistory") &&
 app.includes("historyPairCount:") &&
 app.includes("countVerifiedComparisonPairs(recent)===Number(catalog.recent?.pairCount)"),
 "The gallery must merge the original archive, linked close-ups, recent/latest captures and every validated historical batch.");

const coastalStatusPublisher=fs.readFileSync("scripts/publish-inspector-status.mjs","utf8");
const unifiedRunner=fs.readFileSync("scripts/run-unified-inspector.mjs","utf8");
assert.ok(html.includes('id="coastalDiagnosticGallery"') &&
  html.includes('id="coastalDiagnosticCameras"') &&
  html.includes('id="coastalDiagnosticIndexLink"'),
  "Inspector Center must provide a dedicated coastal diagnostic gallery and index link.");
assert.ok(app.includes("fetchCoastalDiagnosticIndex") &&
  app.includes("runs/'+runId+'-coastal.json") &&
  app.includes("renderCoastalDiagnosticGallery") &&
  app.includes("shoreline-macro"),
  "Inspector Center must load the selected run coastal index and expose the 55 cm macro camera.");
assert.ok(app.includes("startsWith(RAW+'/runs/'+runId+'/coastal-diagnostics/')") &&
  app.includes("url.toLowerCase().endsWith('.png')"),
  "Coastal gallery images must be restricted to the selected run published PNG paths.");
assert.ok(coastalStatusPublisher.includes("const hasVerifiedCaptureState=") &&
  coastalStatusPublisher.includes("row.validationError") &&
  coastalStatusPublisher.includes("stateVerified,") &&
  coastalStatusPublisher.includes("recoveryFrameCount") &&
  coastalStatusPublisher.includes("published.every(item=>item.stateVerified)"),
  "The published coastal index must count only captures with valid isolation state and no validation error.");
assert.ok(coastalStatusPublisher.includes("const diagnosticValidationFailures=") &&
  coastalStatusPublisher.includes("const atmosphereFailures=") &&
  coastalStatusPublisher.includes("diagnosticValidationFailures.length===0&&atmosphereFailures.length===0") &&
  coastalStatusPublisher.includes("const complete=pngsComplete&&checksComplete") &&
  coastalStatusPublisher.includes("status:complete?'complete':published.length?'partial':'failed'"),
  "A full PNG set must remain partial whenever any coastal, atmospheric or PNG validation fails.");
const coastalWorkflow=fs.readFileSync(".github/workflows/coastal-reference.yml","utf8");
assert.ok(coastalWorkflow.includes("  unified-inspector:" + String.fromCharCode(10) + "    needs: [coastal-evidence]" + String.fromCharCode(10) + "    if: always() && !cancelled()"),
  "The unified Inspector must wait for the independent coastal publisher to prevent concurrent writes to inspector-status.");
assert.ok(app.includes("recoveryFrameCount") && app.includes("stateVerified!==false") &&
  app.includes("capturas de recuperación no verificadas"),
  "Inspector Center must label recovered PNGs and never present them as verified A/B evidence.");
assert.ok(coastalStatusPublisher.includes("publishCoastalDiagnosticCaptures") &&
  coastalStatusPublisher.includes("expectedDiagnosticCount:72") &&
  coastalStatusPublisher.includes("'-coastal.json'") &&
  coastalStatusPublisher.includes("coastal-diagnostics/"),
  "The status publisher must save the coastal diagnostic index and image assets.");
assert.ok(unifiedRunner.includes("scripts/publish-inspector-status.mjs"),
  "The unified Inspector must invoke the status publisher after generating captures.");
