'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('inspector/index.html','utf8');
const app=fs.readFileSync('inspector/app.js','utf8');
const css=fs.readFileSync('inspector/unified-workbench.css','utf8');

assert.ok(html.includes('id="compareZoneTrigger"')&&html.includes('id="compareZoneMenu"'),
  'The comparison picker must use an in-page trigger and compact menu.');
assert.ok(html.includes('id="compareZoneSearch"')&&html.includes('id="compareZoneOptions"'),
  'The picker must have search and a grouped list of zones.');
assert.ok(html.includes('id="compareZone" class="capture-zone-native-select"')&&html.includes('hidden'),
  'The legacy select may remain only as a hidden compatibility control.');
assert.ok(!html.includes('<select id="compareZone" aria-label="Zona del mundo para comparar">'),
  'Do not expose Android’s full-screen native select dialog.');
assert.ok(/app\.js\?v=20261226\.4/.test(html)&&/unified-workbench\.css\?v=36/.test(html),
  'The mobile browser must fetch the new scripts and styles instead of cached copies.');

assert.ok(html.indexOf('id="compareStage"')<html.indexOf('id="captureRecentGrid"') &&
 html.indexOf('id="captureRecentGrid"')<html.indexOf('class="capture-selection-details"'),
 'The mobile reading order must be viewer, island carousel, then folded secondary controls.');
assert.ok(css.includes('#comparativa .capture-compare-stage') &&
 css.includes('aspect-ratio:var(--capture-image-ratio,1.777778)!important') &&
 css.includes('object-fit:contain!important') &&
 css.includes('.capture-compare-stage[data-capture-orientation="landscape"] img') &&
 css.includes('object-fit:cover!important') &&
 app.includes('function syncCompareStageAspectRatio()') &&
 app.includes("stage.style.setProperty('width',Math.round(width)+'px','important')"),
 'The mobile viewer must show each capture at its native orientation without cropping.');

assert.ok(css.includes('details.capture-selection-details:not([open]) > :not(summary)') &&
 css.includes('details.capture-request-details:not([open]) > :not(summary)') &&
 css.includes('details.capture-metrics:not([open]) > :not(summary)') &&
 css.includes('display:none !important') &&
 css.includes('aspect-ratio:16/9 !important') &&
 css.includes('height:auto !important'),
 'Closed capture panels must stay folded while the viewer preserves the original portrait or landscape frame.');
assert.ok(css.includes('position:static !important') &&
 css.includes('overflow-x:clip') &&
 css.includes('capture-selection-details'),
 'The mobile navigation must not stick over the content and the page must not overflow horizontally.');


assert.ok(app.includes("Costa general · vista panorámica") && app.includes("/costa desde mar abierto/i"),
  'The offshore scene must be labeled as a general coastal panorama, not as a sand close-up.');

for(const marker of [
  'function zonePickerGroup(zone)',
  "id.startsWith('recent:')",
  "id.startsWith('latest:')",
  "id.startsWith('focus:')",
  "label:'NUEVAS CAPTURAS'",
  "label:'PRIMEROS PLANOS ENLAZADOS'",
  "label:'ARCHIVO ORIGINAL'",
  "function renderZonePicker(zones,selectedZone)",
  "renderZonePicker(zones,selectedZone)",
  "function filterZonePickerOptions()",
  "id.startsWith('latest:')",
  "id.startsWith('recent:')",
  "const preferredZone=",
  "const newestAvailable=availableLatest||availableRecent",
  "const defaultLatestZone=newestAvailable.zones.find(zone=>/wet-dry-transition/.test(String(zone.id||'')))",
  "compareZoneTrigger",
  "compareZoneSearch",
  "compareZoneOptions",
  "event.key==='Escape'"
]) assert.ok(app.includes(marker),'Missing new comparison picker behavior: '+marker);

assert.ok(app.indexOf("label:'NUEVAS CAPTURAS'")<app.indexOf("label:'PRIMEROS PLANOS ENLAZADOS'")&&
 app.indexOf("label:'PRIMEROS PLANOS ENLAZADOS'")<app.indexOf("label:'ARCHIVO ORIGINAL'"),
 'Picker groups must show the newest captures first, then linked views, then the original archive.');
assert.ok(app.includes("comparisonCatalogWarning=")&&
 app.includes("const availableRecent=recentValid?recent:null")&&
 app.includes("const availableLatest=latestValid?latest:null")&&
 !app.includes("if(recentId&&(!hasPublishedComparison(recent)")&&
 !app.includes("if(latestId&&(!hasPublishedComparison(latest)"),
 'An unavailable latest index must not hide the original and linked comparison archives.');
assert.ok(css.includes('.capture-zone-menu{position:absolute')&&
 css.includes('max-height:min(340px,42vh)')&&
 css.includes('overflow:auto')&&
 css.includes('.capture-zone-menu[hidden]{display:none}')&&
 css.includes('.capture-zone-option-group[hidden]{display:none}'),
 'The picker must be a compact, scrollable panel inside the page, not a full-screen overlay.');
assert.ok(!/\.capture-zone-menu\s*\{[^}]*position:\s*fixed/s.test(css),
 'The picker must never become a full-screen fixed dialog.');
assert.ok(app.includes('function enableGalleryDrag(grid)') &&
 app.includes("grid.setPointerCapture(e.pointerId)") &&
 app.includes("grid.scrollLeft=drag.left-dx") &&
 app.includes("grid.classList.add('is-mouse-dragging')"),
 'The photo carousel must support continuous pointer-captured mouse dragging.');
assert.ok(app.includes("grid.addEventListener('click',e=>{if(suppress)") &&
 app.includes("e.stopImmediatePropagation()"),
 'A drag must not trigger an accidental island-card click.');
assert.ok(app.includes("compareStagePointer.setPointerCapture(event.pointerId)") &&
 app.includes("comparePointerId===event.pointerId") &&
 app.includes("setComparePositionFromPointer(event)"),
 'The before/after comparison must track the pointer while the mouse is held.');
assert.ok(css.includes('cursor:grab') && css.includes('cursor:grabbing') &&
 css.includes('capture-island-carousel img{pointer-events:none;-webkit-user-drag:none}') &&
 css.includes('.capture-compare-stage img{pointer-events:none;-webkit-user-drag:none}'),
 'Mouse drag cursors and native image-drag prevention must be present.');
assert.ok(css.includes('#comparativa .capture-compare-stage{touch-action:pan-y pinch-zoom}'), 'Touch comparison must allow horizontal dragging while preserving vertical scroll and pinch zoom.');
console.log('PASS: new Island 1 comparisons are prioritized and the mobile zone picker is compact, searchable and grouped.');
