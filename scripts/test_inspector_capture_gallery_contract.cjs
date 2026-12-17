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

assert.ok(/phase1-live\\.js\\?v=12/.test(html) &&
 /app\\.js\\?v=20261217-capture-lab-1/.test(html) &&
 /style\\.css\\?v=20261217-capture-lab-1/.test(html),
 "The Inspector scripts and Capture Lab styles must use fresh cache keys.");
assert.ok(app.includes("function getPhaseCaptureUrl") && app.includes("evidence-zone-grid") && app.includes("evidence-card-state"),"The gallery must group full-resolution pairs by island and hour.");

for(const id of ["captureQuotaLabel","captureEvidenceGallery","captureGalleryStatus","captureNewButton","captureCompareButton","captureLaunchStatus","captureRendererLabel","captureBeforeFps","captureAfterFps"])
 assert.ok(html.includes('id="'+id+'"'),"Capture Lab UI control missing: "+id);
for(const tab of ["all","comparisons","evidence","performance"])
 assert.ok(html.includes('data-capture-tab="'+tab+'"'),"Capture Lab tab missing: "+tab);
assert.ok(app.includes("function setCaptureTab") && app.includes("function renderCaptureGallery") &&
 app.includes("function renderCapturePerformance"),"The Capture Lab tabs must control live gallery and performance data.");
assert.ok(app.includes("function updateCaptureGalleryLoadState") &&
 app.includes("data-asset-state") && app.includes("naturalWidth<640"),
 "Gallery pairs must report actual image load/size state, not count URLs as loaded evidence.");
assert.ok(app.includes("const bothReferenced") && app.includes("primary.every(image=>image.dataset.captureState==='ready')") &&
 app.includes("setCompareControlsEnabled(false,false)"),
 "The before/after wipe must remain disabled and hidden until both original images are fully loaded.");
assert.ok(app.includes("captureNewButton") && app.includes("setLevel('deep')") && app.includes("launchInspection()"),
 "Nueva captura must start the Deep comparison flow, not create a decorative screenshot.");
assert.ok(app.includes("cameraVerified") && app.includes("renderCaptureGallery"),
 "The evidence gallery must use the camera-verification result for each A/B pair.");
assert.ok(css.includes(".capture-tabs") && css.includes(".capture-evidence-zone-grid") &&
 css.includes(".capture-performance-grid") && css.includes(".capture-bottom-actions"),
 "The Capture Lab must have responsive styles for tabs, full-resolution gallery and performance.");
assert.ok(/style\.css\?v=20261217-capture-lab-1/.test(html) &&
 /app\.js\?v=20261217-capture-lab-1/.test(html),
 "Capture Lab assets must use fresh cache keys to prevent stale mobile UI.");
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
