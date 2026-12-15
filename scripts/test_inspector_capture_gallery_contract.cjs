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
const contactSheet=fs.readFileSync("scripts/create_scene_capture_contact_sheet.py","utf8");
const customCapture=fs.readFileSync("scripts/custom-scene-capture.mjs","utf8");

for(const id of ["compareZone","compareRange","beforeImage","afterImage","differenceImage","phaseName","phaseTime","phaseMeta","compareZoneCount","comparePhaseCount","compareZoneDelta","compareCaptureState","compareOverallStatus","compareChangedRatio","compareChangedPixels","compareCameraStatus","compareMeanDelta","compareEdgeDelta","compareCaptureStatus","compareVersionPair","compareFullscreen","compareReset"])
 assert.ok(html.includes('id="'+id+'"'),"Before/after comparator control missing: "+id);
assert.ok(workbench.includes("wbCaptureComparisonSlot") &&
 workbench.includes('move(sections.get("comparativa"),"wbCaptureComparisonSlot")'),
 "The Capturas main tab must receive the before/after comparison component.");
assert.ok(html.includes("<h3>Antes / después</h3>") && html.includes('id="compareDownloadBefore"') &&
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

for(const marker of ["expandCapturePlan","createZoneInspectionShots","api.setCamera(camera)","api.setWaterState({time:hour,tide})","api.sceneViewSnapshot()","cameraVerified","manifest.zones","phaseId"])
 assert.ok(hrafn.includes(marker),"The visual comparison runner must capture deterministic world zones: "+marker);
for(const marker of ["ImageChops.difference","zone_id","before_previews","after_previews","difference_previews","preview_dir","beforeEdgeEnergy","afterEdgeEnergy"])
 assert.ok(report.includes(marker),"The multi-zone before/after report is missing: "+marker);
for(const marker of ["runs/'+STATUS_RUN_ID+'/previews/","zoneId+'-'+kind+'.jpg'","comparisonManifest.zones","previews[zoneId]"])
 assert.ok(runner.includes(marker),"The unified Inspector must publish every zone's before/after preview: "+marker);

assert.ok(app.includes("activeCompareZone") &&
 app.includes("setCompareImageFrame") &&
 app.includes("compareZone") &&
 app.includes("width='400%'"),
 "The comparison viewer must switch zones and reveal a selected hour from the four-frame contact strip.");
assert.ok(app.includes("function toggleCompareFullscreen") && app.includes("data-compare-preset") && app.includes("compareChangedRatio") && app.includes("compareZoneDelta") && app.includes("pointerdown") && app.includes("function setComparePositionFromPointer"),
 "The visual lab must expose full-screen review, wipe presets and measured per-zone/per-phase comparison data.");
assert.ok(html.includes('id="compareDownloadBefore"') && html.includes("Mapa de diferencias") && html.includes("Ampliar"),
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
 /app\.js\?v=20261215\.3/.test(html),
 "The live report and zone comparison scripts must use fresh cache keys.");
console.log("Inspector live-session report + multi-zone before/after Capturas contract: PASS");

for(const id of ["compareDownloadBefore","compareDownloadAfter","compareDownloadDifference","compareRetry","compareSaveStatus","compareAssetStatus","compareEmptyTitle","compareEmptyMessage","compareArchiveLink"])
 assert.ok(html.includes('id="'+id+'"'),"Capturas must expose the saved-image control/state: "+id);
for(const marker of ["function safeComparisonUrl","function downloadCurrentCapture","function showCompareImageFailure","function setCompareEmpty","createImageBitmap","safeArchive","compareArchiveLink"])
 assert.ok(app.includes(marker),"Capture recovery/download contract missing: "+marker);
for(const marker of ["comparisonPreviewPersistence","previewPersistence","capturePersistence","GitHub no guardó","Guardar capturas en el historial del Inspector","status='published'"])
 assert.ok(runner.includes(marker),"Capture persistence must be explicit and fail closed: "+marker);
assert.ok(app.includes("image.onload") && app.includes("image.onerror") && app.includes("compareRetry"),"Remote capture loading must detect missing images and provide a retry.");
assert.ok(app.includes("link.download="),"Each captured image must have a direct local download filename.");
assert.ok(workbenchCss.includes(".capture-save-menu") && workbenchCss.includes(".capture-metrics") && workbenchCss.includes(".capture-asset-status"),"Capturas must use a compact viewer with save controls and collapsed measurements.");
for(const id of ["captureGalleryPanel","captureGalleryGrid","captureGalleryCategory","captureGalleryZone","captureGallerySort","captureGalleryLoadMore","captureImageDialog","captureDialogImage","captureDialogDownload"])
 assert.ok(html.includes('id="'+id+'"'),"The real capture gallery is missing UI control: "+id);
for(const marker of ["function renderCaptureGallery","function safeGalleryUrl","function openCaptureGalleryImage","captureGalleryDisplayManifest","renderCaptureGallery(displayManifest)"])
 assert.ok(app.includes(marker),"The gallery workflow is missing: "+marker);
for(const marker of ["publishSceneCaptureGallery","gallery-index.json","Git Data API","captureGalleryPersistence","gallery/"])
 assert.ok(runner.includes(marker),"Original capture gallery persistence is missing: "+marker);
assert.ok(workbenchCss.includes(".capture-gallery-grid") && workbenchCss.includes(".capture-gallery-thumb") && workbenchCss.includes(".capture-image-dialog"),"The gallery needs a responsive thumbnail grid and a full-size image viewer.");
assert.ok(workbenchCss.includes("aspect-ratio:var(--capture-frame-ratio,1.77778)!important") && workbenchCss.includes("--capture-side-ratio") && workbenchCss.includes("--gallery-ratio"),"The gallery and before/after viewer must preserve the actual captured image aspect ratio on phones.");
assert.ok(html.includes('data-compare-mode="wipe"') && html.includes('data-compare-mode="side"') && app.includes("function setCompareMode") && app.includes("compare-side-by-side"),"The comparison viewer must offer functional wipe and side-by-side modes.");
assert.ok(contactSheet.includes("THUMB_W, THUMB_H = 320, 180") && contactSheet.includes("COLUMNS = 3") && contactSheet.includes("gallery-index.json") && contactSheet.includes("gallery_items.append"),"The generated gallery must keep full-resolution files and a categorized index.");
assert.ok(contactSheet.includes("gallery/thumbs/") && contactSheet.includes("quality=78"),"The gallery must publish separate lightweight thumbnails instead of downloading all full-size images at once.");
assert.ok(runner.includes("GitHub Git Data API") && runner.includes("createImageBlob") && runner.includes("base_tree:parent.tree.sha"),"Gallery images and their index must be published in a single verified Git tree update.");
assert.ok(hrafn.includes("page.screenshot") && hrafn.includes("scale:'device'") && report.includes("preview_width = 1280"),"A/B previews must capture at device pixel density and use high-resolution contact strips.");
assert.ok(customCapture.includes("page.screenshot") && customCapture.includes("scale:'device'") && customCapture.includes("captureMethod") && customCapture.includes("pngWidth") && customCapture.includes("Math.abs(capturedAspect-sourceAspect)<0.02") && customCapture.includes("pngWidth>=640"),"Scene screenshots must use device-pixel capture and validate useful resolution and aspect ratio without rejecting internal render scaling.");
console.log("Full-resolution scene gallery, native-aspect A/B comparison and image publishing contracts: PASS");

console.log("Capturas image persistence, remote load recovery, per-image download and compact workspace contract: PASS");
