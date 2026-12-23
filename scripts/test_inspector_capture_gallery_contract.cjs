"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const html=fs.readFileSync("inspector/index.html","utf8");
const live=fs.readFileSync("inspector/phase1-live.js","utf8");
const app=fs.readFileSync("inspector/app.js","utf8");
const workbench=fs.readFileSync("inspector/unified-workbench.js","utf8");
const workbenchCss=fs.readFileSync("inspector/unified-workbench.css","utf8");
const css=fs.readFileSync("inspector/style.css","utf8");
const hrafn=fs.readFileSync("scripts/hrafn-before-after.mjs","utf8");
const report=fs.readFileSync("scripts/create_hrafn_ab_report.py","utf8");
const runner=fs.readFileSync("scripts/run-unified-inspector.mjs","utf8");
const publisher=fs.readFileSync("scripts/publish-inspector-status.mjs","utf8");
const workflow=fs.readFileSync(".github/workflows/coastal-reference.yml","utf8");

for(const id of ["compareZone","compareRange","beforeImage","afterImage","differenceImage","phaseName","phaseTime","phaseMeta","compareZoneCount","comparePhaseCount","compareZoneDelta","compareCaptureState","compareOverallStatus","compareChangedRatio","compareChangedPixels","compareCameraStatus","compareMeanDelta","compareEdgeDelta","compareCaptureStatus","compareVersionPair","compareFullscreen","compareReset"])
 assert.ok(html.includes('id="'+id+'"'),"Before/after comparator control missing: "+id);
assert.ok(workbench.includes("wbCaptureComparisonSlot") &&
 workbench.includes('move(sections.get("comparativa"),"wbCaptureComparisonSlot")'),
 "The Capturas main tab must receive the before/after comparison component.");
for(const id of ["captureIslandIndex","captureProfile","capturePhase","captureRunButton","captureRunStatus"])
 assert.ok(html.includes('id="'+id+'"'),"The one-view capture form is missing "+id);
assert.ok(app.includes("async function launchSingleCapture")&&app.includes("capture_only:true")&&
 app.includes("CAPTURE_BRANCH='feat/inspector-coastal-texture-ab-capture'")&&
 app.includes("CAPTURE_BASELINE='release/elsn-0.6.407-final'"),
 "The capture form must dispatch a one-view request against the correct candidate and baseline.");
assert.ok(html.includes("<h3>Visor de comparación: antes / después</h3>") && html.includes('id="compareDownloadBefore"') &&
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

for(const marker of ["expandCapturePlan","createZoneInspectionShots","api.setCamera(camera)","api.setWaterState({time:hour,tide,freeze:true})","window.__ELSN_CAMERA_CONTROL","active-babylon-render-camera","renderedCameraReadback","cameraVerified","manifest.zones","phaseId"])
 assert.ok(hrafn.includes(marker),"The visual comparison runner must capture deterministic world zones: "+marker);
for(const marker of ["ImageChops.difference","zone_id","phasePreviews","save_full_resolution_preview","preview_dir","beforeEdgeEnergy","afterEdgeEnergy"])
 assert.ok(report.includes(marker),"The multi-zone before/after report is missing: "+marker);
for(const marker of ["runs/'+STATUS_RUN_ID+'/previews/","phaseId+'-'+kind+'.jpg'","comparisonManifest.zones","previews[zoneId]"])
 assert.ok(runner.includes(marker),"The unified Inspector must publish every zone's before/after preview: "+marker);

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
 /app\.js\?v=20261223\.17/.test(html),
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

for(const marker of ["expectedFramesPerBuild: comparisonPlan.shots.length","selectedIndexes=captureScope==='single-coast-zone'?[0]",":['single-view','capture-batch','island-coast-40','island-coast-closeup-24','island-coast-smoke-4'].includes(captureScope)?selectedIslandNumbers.map(value=>value-1):expectedIndexes","requestedProfile=process.env.HRAFN_CAPTURE_PROFILE||'wet-dry-transition'","requestedPhase=process.env.HRAFN_CAPTURE_PHASE||'dawn'","sourceCoverageIslandCount:expectedIndexes.length","profilesPerIsland: comparisonPlan.profileCount","coast-island-","surf-foam","wet-dry-transition","cameraVerified","visualAudit","sha256:result.sha256","inspectCameraPair(row.before,row.after","clockReadback?.timeOfDay"])
 assert.ok(hrafn.includes(marker),"Coastal A/B capture must verify the same camera and capture complete texture views: "+marker);
for(const marker of ["def validate_capture_record","def validate_camera_pair","SHA-256 mismatch","PNG header dimensions mismatch","Camera mismatch on","Clock/tide mismatch"])
 assert.ok(report.includes(marker),"The comparison report must reject corrupted or mismatched A/B source images: "+marker);
console.log("Inspector live-session report + multi-zone full-resolution Capturas contract: PASS");

for(const id of ["compareDownloadBefore","compareDownloadAfter","compareDownloadDifference","compareRetry","compareSaveStatus","compareAssetStatus","compareEmptyTitle","compareEmptyMessage","compareArchiveLink"])
 assert.ok(html.includes('id="'+id+'"'),"Capturas must expose the saved-image control/state: "+id);
for(const marker of ["function safeComparisonUrl","function downloadCurrentCapture","function showCompareImageFailure","function setCompareEmpty","createImageBitmap","safeArchive","compareArchiveLink"])
 assert.ok(app.includes(marker),"Capture recovery/download contract missing: "+marker);
for(const marker of ["comparisonPreviewPersistence","previewPersistence","capturePersistence","GitHub no guardó","Guardar capturas en el historial del Inspector","status='published'"])
 assert.ok(runner.includes(marker),"Capture persistence must be explicit and fail closed: "+marker);
assert.ok(app.includes("image.onload") && app.includes("image.onerror") && app.includes("compareRetry"),"Remote capture loading must detect missing images and provide a retry.");
assert.ok(app.includes("link.download="),"Each captured image must have a direct local download filename.");
assert.ok(workbenchCss.includes(".capture-save-menu") && workbenchCss.includes(".capture-metrics") && workbenchCss.includes(".capture-asset-status"),"Capturas must use a compact viewer with save controls and collapsed measurements.");
console.log("Capturas image persistence, remote load recovery, per-image download and compact workspace contract: PASS");

assert.ok(app.includes("async function fetchComparisonProgress") &&
 app.includes("async function loadPublishedComparison") &&
 app.includes("function hasPublishedComparison") &&
 app.includes("publishedComparisonData"),
 "The mobile Inspector must request the small published comparison index before falling back to the full report.");
assert.ok(publisher.includes("function buildPublishedComparisonIndex") &&
 publisher.includes("runs/'+RUN_ID+'-comparison.json") &&
 publisher.includes("comparisonCatalogStatus") &&
 publisher.includes("comparison-catalog.json"),
 "The publisher must emit a compact camera-verified index with source capture URLs.");
assert.ok(css.includes("#comparativa .capture-compare-stage") &&
 css.includes("aspect-ratio:16/9") &&
 css.includes("max-height:none"),
 "The exact 16:9 override must win over legacy mobile stage-height rules.");
console.log("Compact history index and mobile 16:9 override contract: PASS");

assert.ok(html.includes('id="captureRecentGrid"')&&app.includes("function renderRecentCaptureViews"),
  "The recent-capture strip must be a view of verified A/B comparison pairs, not a second manual screenshot vault.");

assert.ok(app.includes("capture-island-card") && app.includes("data-island-index") && app.includes("DESPUÉS · v") && app.includes("capture-island-version") && app.includes("islands.values()"),
 "The capture gallery must group the verified comparison sets into one selectable card per island, with a real thumbnail and version pair.");
assert.ok(html.includes("capture-island-carousel") && html.includes("GALERÍA DEL ARCHIPIÉLAGO") && html.includes("Nueva captura rápida") && html.indexOf('id="compareStage"')<html.indexOf('id="captureRecentGrid"') && html.indexOf('id="captureRecentGrid"')<html.indexOf('class="capture-request-details"'),
 "The compact visual flow must show the selected comparison first, the horizontal island gallery beneath it, and optional capture tools collapsed.");

const viewerToolbarStart=html.indexOf('<div class="capture-viewer-toolbar">');
const viewerStageStart=html.indexOf('id="compareStage"');
const quickZoneStart=html.indexOf('class="capture-zone-quick-row"');
assert.ok(viewerToolbarStart>=0&&quickZoneStart>viewerToolbarStart&&quickZoneStart<viewerStageStart,
 "The zone selector must stay directly beside the comparison viewer, not inside the lower options panel.");
assert.ok(!html.includes('class="capture-zone-select" aria-labelledby="captureZoneTitle"'),
 "Only one live zone selector may exist; hidden duplicate controls are not allowed.");
assert.ok(workbenchCss.includes("#compareStage.capture-compare-stage") &&
 workbenchCss.includes("aspect-ratio:16/9!important") &&
 workbenchCss.includes("#compareEmpty[hidden]") &&
 css.includes(".capture-zone-quick-row"),
 "The mobile comparison must stay panoramic, collapse the hidden empty state and keep its zone selector compact.");

assert.ok(html.includes('class="capture-zone-quick-row"') &&
 html.indexOf('class="capture-zone-quick-row"')<html.indexOf('id="compareStage"'),
 "The single live zone selector must appear immediately above the comparison image.");
assert.ok(css.includes("#comparativa #compareStage.capture-compare-stage") &&
 css.includes("aspect-ratio:16/9!important") &&
 css.includes("object-fit:contain!important"),
 "The real mobile image frame must be forced to the landscape capture ratio without zoom cropping.");
assert.ok(app.includes("document.querySelector('.capture-viewer-copy strong')") &&
 app.includes("stage.style.setProperty('height',height+'px','important')") &&
 app.includes("stage.style.setProperty('max-height',maxHeight+'px','important')") &&
 app.includes("zoneRow.style.setProperty('display','grid','important')"),
 "The runtime must preserve the viewer label, calculate a bounded height and keep the zone selector visible.");
assert.ok(workbenchCss.includes("fixed stage, image geometry owned by app.js") &&
 workbenchCss.includes("height:230px!important") &&
 workbenchCss.includes("max-height:230px!important") &&
 app.includes("function fitCompareStage()") &&
 app.includes("const mobile=window.matchMedia('(max-width:700px)').matches;") &&
 app.includes("const maxHeight=mobile?230:360;") &&
 app.includes("scheduleCompareStageFit") &&
 app.includes("new MutationObserver"),
 "The comparison has one compact fixed frame rule; JavaScript owns the visible image layers.");
assert.ok(workbenchCss.includes("grid-template-columns:minmax(0,1fr)!important") &&
 workbenchCss.includes("#comparativa .capture-visual-column") &&
 workbenchCss.includes(".wb-capture-comparison-slot .capture-lab") &&
 workbenchCss.includes("#comparativa #compareStage.capture-compare-stage") &&
 workbenchCss.includes("min-width:0!important"),
 "The comparison card and its visual column must shrink to the phone width instead of expanding to the PNG intrinsic width.");
assert.ok(app.includes("const currentIslandZones=zones.filter(zone=>zone.islandIndex===selectedZone.islandIndex)") &&
 app.includes("const uniqueByCamera=new Map()") &&
 app.includes("option.textContent=[islandLabel,view,frame?frame+'/3':''].filter(Boolean).join(' · ')"),
 "The selector must show unique views for the selected island only.");
assert.ok(app.includes("const isDifferenceImage=image.id==='differenceImage'") &&
 app.includes("image.hidden=isDifferenceImage") &&
 app.includes("image.hidden=true") &&
 app.includes("image.dataset.captureState='failed'") &&
 app.includes("if(image.id==='differenceImage')updateCompareOverlay()"),
 "An optional difference image must stay hidden while loading and after failure, and only appear after successful validation.");
assert.ok(!app.includes("stage.querySelectorAll('img').forEach(image=>") &&
 workbenchCss.includes("#compareStage.capture-compare-stage:not([hidden]):not(:fullscreen) #differenceImage{") &&
 workbenchCss.includes("#compareStage.capture-compare-stage.show-difference:not([hidden]):not(:fullscreen) #differenceImage[data-capture-state=\"ready\"]") &&
 workbenchCss.includes("#beforeImage{z-index:1!important}") &&
 workbenchCss.includes("#afterImage{z-index:2!important}"),
 "The controls must never force an unavailable difference image back onto the screen; the two required images retain their correct order.");
assert.ok(app.includes("image.style.setProperty('width','400%','important')") &&
  app.includes("image.style.setProperty('left',(-phaseIndex*100)+'%','important')") &&
  app.includes("image.style.setProperty('object-fit','fill','important')") &&
  app.includes("image.dataset.captureStrip=isStrip?'1':'0'") &&
  app.includes("image.style.setProperty('clip-path',image.id==='afterImage'?'inset(0 0 0 '+comparePosition+'%)':'none','important')"),
  "The four-phase strip keeps its native width and phase offset, while the normal capture stays a single full-size PNG.");
assert.ok(!app.includes("stage.style.setProperty('height','auto','important');") &&
  !app.includes("stage.style.setProperty('aspect-ratio','16 / 9','important');") &&
  app.includes("image.style.setProperty('position','absolute','important')") &&
  app.includes("image.style.setProperty('z-index',image.id==='beforeImage'?'8':'9','important')") &&
  app.includes("image.style.setProperty('clip-path',sideBySide||index===0?'none':'inset(0 0 0 '+comparePosition+'%)','important')"),
  "The runtime positions both valid images explicitly, assigns their stacking order and applies the comparison wipe only to DESPUÉS.");
assert.ok(app.includes("const height=Math.max(minHeight,Math.min(maxHeight,Math.round(width*9/16)));") &&
 app.includes("const minHeight=mobile?150:220;") &&
 app.includes("const maxHeight=mobile?230:360;"),
 "The viewer height must be calculated from the rendered width and explicitly capped on phones.");
assert.ok(app.includes("const frame=frameMatch?String(Number(frameMatch[1])):'';"),
 "Zone labels must remove leading zeros from camera frame numbers.");
assert.ok(app.includes("async function generateDifferenceMap()") &&
 app.includes("beforeContext.getImageData(0,0,outputWidth,outputHeight).data") &&
 app.includes("afterContext.getImageData(0,0,outputWidth,outputHeight).data") &&
 app.includes("mapContext.putImageData(mapPixels,0,0)") &&
 app.includes("differenceImage.dataset.captureGenerated='true'"),
 "The Map of Differences control must generate a transparent pixel-difference overlay from the verified before/after images when no stored diff PNG exists.");
assert.ok(app.includes("difference.disabled=!enabled") &&
 app.includes("const generated=image?.dataset.captureGenerated==='true'") &&
 app.includes("if(generated){"),
 "The difference map must be enabled once the pair is verified and its generated PNG must be downloadable.");
assert.ok(app.includes("image.crossOrigin='anonymous'") &&
 app.includes("differenceImage.style.setProperty('z-index','10','important')") &&
 workbenchCss.includes("z-index:10!important"),
 "The source images must be canvas-readable and the generated difference overlay must sit above them.");
assert.ok(css.includes(".capture-recent-grid.capture-island-carousel") && css.includes("scroll-snap-type: x mandatory") && css.includes("overflow-x: auto") && css.includes(".capture-island-card.is-selected"),
 "The island gallery must behave as a horizontal touch carousel with a visible selected island.");
assert.ok(workbenchCss.includes("Mobile polish: readable title, compact metadata and lighter island cards.") &&
 workbenchCss.includes("grid-template-columns:minmax(0,1fr)!important;") &&
 workbenchCss.includes("text-wrap:balance!important") &&
 workbenchCss.includes(".capture-recent-card-copy .capture-island-source") &&
 workbenchCss.includes(".capture-recent-card-copy .capture-island-version"),
 "The mobile comparison header must use the full row and the island cards must omit secondary metadata on small screens.");

assert.ok(app.includes("Number(catalog.recent.pairCount)!==24") &&
 app.includes("catalog.recent.matchedCameras!==false") &&
 app.includes("recent.capturePlan?.scope!=='island-coast-closeup-24'") &&
 app.includes("countVerifiedComparisonPairs(recent)!==24"),
 "The Inspector must continue validating the 24-pair archive of independent close-ups.");
assert.ok(app.includes("const latestId=String(catalog?.latest?.runId||'')") &&
 app.includes("allowedLatestScopes=['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch']") &&
 app.includes("countVerifiedComparisonPairs(latest)!==Number(catalog.latest.pairCount)") &&
 app.includes("latest.capturePlan?.scope!==String(catalog.latest.captureScope)") &&
 app.includes("NUEVAS · ISLA 01"),
 "The Inspector must automatically load the latest verified capture batch even when it contains fewer than 24 pairs.");
assert.ok(app.includes("if(latestId&&latestId!==previousLatestId&&latest?.zones?.length)") &&
 app.includes("const defaultLatestZone=latest.zones.find(zone=>/wet-dry-transition/.test(String(zone.id||'')))||latest.zones[0]") &&
 app.includes("activeCompareZone=prefix+defaultLatestZone.id"),
 "A newly published batch must open on the latest Island 1 sand-transition view instead of leaving the user on an older image set.");
assert.ok(app.includes("RECIENTES · ENCUADRES INDEPENDIENTES") &&
 app.includes("recentIndependent:!!recent") &&
 app.includes("encuadre independiente; no emparejado con las cámaras antiguas"),
 "Recent close-ups must appear as a distinct, clearly-labelled catalogue group.");
assert.ok(publisher.includes("captureScope==='island-coast-closeup-24'") &&
 publisher.includes("existingCatalog?.recent") &&
 publisher.includes("Number(existingCatalog.original.pairCount)!==104") &&
 publisher.includes("Number(existingCatalog.focused.pairCount)!==16"),
 "The publisher must preserve the 104-image archive and matched 16-camera catalogue when publishing recent close-ups.");
assert.ok(app.includes("allowedLatestScopes=['island-coast-smoke-4','island-coast-closeup-24','island-coast-40','full','single-view','single-coast-zone','capture-batch']") &&
 publisher.includes("['full','single-view','single-coast-zone','capture-batch'].includes(captureScope)"),
 "Every supported single-view, single-zone, batch and full comparison must be added to the latest Inspector catalogue slot.");
assert.ok(workflow.includes("if: always() && github.event_name != 'pull_request' && (github.ref_name == 'main' || github.ref_name == 'feat/inspector-single-view-capture' || github.ref_name == 'feat/inspector-coastal-texture-ab-capture')") &&
 workflow.includes("run: node scripts/publish-inspector-status.mjs") &&
 workflow.includes("if: always() && steps.status_payload.outcome == 'success'"),
 "Verified capture artifacts must publish automatically from every supported run on the trusted Inspector branches; PR runs remain read-only.");
console.log("Original 104 + matched 16 + independent recent 24 catalogue contract: PASS");
