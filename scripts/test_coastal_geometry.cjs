'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const runner=fs.readFileSync('scripts/coastal-reference.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
assert.ok(html.includes("const sandModes=['sand-only','sand-no-cull','sand-alpha-blend','sand-legacy-material']") &&
  html.includes("const allowed=['restore','all',...sandModes,'no-shadow-receiver','no-shore-foundation','no-terrain','no-submerged-sand','no-water','no-foam','no-footprints','no-trails']") &&
  html.includes("const terrain=islandTerrainMeshes[islandIndex]||null,seabed=coastalSeabedMeshes[islandIndex]||null,shoreFoundation=shoreFoundationMeshes[islandIndex]||null") &&
  html.includes("mode==='no-shore-foundation'") &&
  html.includes("meshIsland!==islandIndex") &&
  html.includes("mode==='no-terrain'") &&
  html.includes("mode==='no-submerged-sand'"),
  'Beach layer isolation must target only the active island and separate its hidden shore foundation, heightfield, seabed, shadow, water, foam and footprints.');
assert.ok(html.includes('function auditBeachRenderingConfiguration()'));
assert.ok(html.includes('shoreFoundation:{') && html.includes('visible:shoreFoundation?.isVisible===true') && html.includes('minimumWorldY:shoreFoundation?.getBoundingInfo?.()?.boundingBox?.minimumWorld?.y??null'),
  'The runtime beach audit must report the hidden island shore foundation bounds and visibility.');
assert.ok(html.includes('polarSeams:{') &&
  html.includes("foam:activeFoam?inspectPolarSeam") &&
  html.includes("breaker:activeFoam?inspectPolarSeam") &&
  html.includes("wash:activeFoam?inspectPolarSeam"),
  'The runtime audit must expose independent seam measurements for every visible coastal mesh.');
assert.ok(html.includes("normalRebuildThresholdMeters:.0025") &&
  html.includes("thresholdMeters:Number(layer.normalRebuildThresholdMeters)||.0025") &&
  !html.includes("thresholdMeters:BEACH_NORMAL_REBUILD_THRESHOLD_METERS"),
  'The beach audit must read the dynamic-normal threshold from the active layer and never reference a local update-function constant.');
assert.ok(html.includes('beachRenderingAudit:()=>auditBeachRenderingConfiguration()'));
assert.ok(html.includes('periodicU:texture?.wrapU===B.Texture.WRAP_ADDRESSMODE'));
assert.ok(html.includes('alphaTestAndBlend:material?.transparencyMode===B.Material.MATERIAL_ALPHATESTANDBLEND'));
assert.ok(html.includes('backFaceCulling:material?.backFaceCulling===true'));
assert.ok(html.includes('if(madeBeach){const layer=livingBeachLayers[index];if(layer){try{layer.shadowReceiver?.dispose(false,false);}catch(_){}try{layer.shadowMaterial?.dispose(false,false);}catch(_){}') ,
  'Temporary all-island geometry audits must dispose the beach shadow receiver and its material.');
assert.ok(html.includes('polarSeamNormalsSmoothed:true') &&
  html.includes('normals[first]=normals[last]=nx') &&
  html.includes('maxSeamNormalDelta'),
  'The duplicate polar endpoints must share their averaged normals and expose the seam error.');
assert.match(html,/function auditIslandGeometry\(\)/);
for(const mesh of ['IslandHeightfield','NordicSubmergedSand','LivingCoastalSand','ShoreBreakerWash']) assert.ok(html.includes("'"+mesh+"'"),'Missing '+mesh);
assert.match(html,/maxConsecutiveNullColumns/);
assert.match(html,/maxPositionGapMeters/);
assert.match(html,/longEdgeThreshold=Math\.max\(1\.25,p50Length\*2\.0\)/);
assert.match(html,/coastalAuditProfile\(island,index,'NordicSubmergedSand'/);
assert.match(html,/coastalAuditProfile\(island,index,'LivingCoastalSand'/);
assert.match(html,/island-heightfield/);
assert.match(html,/function findLevelHutFooting\(cx,cz,scale,preferredIslandIndex=-1\)/);
assert.match(html,/maxCenterRadius=island\.r\*\.76-footprintRadius-1\.25/);
assert.doesNotMatch(html,/safeVillageRadius=/);
assert.match(html,/g\.position=v\(houseX,footing\.centerY-\.02\*scale,houseZ\)/);
assert.match(html,/type:'rect',x:houseX,z:houseZ/);
assert.match(html,/const cx=vl\.x,cz=vl\.z\+15/);
assert.match(html,/const scoutX=vl\.x-8,scoutZ=vl\.z\+18/);
assert.match(html,/settlementCampGrounding:/);
assert.doesNotMatch(html,/const settlementRise=1\.55\*\(1-flat\)/,'A broad settlement terrain uplift must not change the surface outside individual hut footings.');
assert.match(html,/const core=\.92\+\(relief\+ridge\)\*edge\*flat\+detail/,'The original island height profile must remain unchanged outside hut base anchoring.');
assert.match(html,/terrain\.getHeightAtCoordinates\(x,z\)/);
assert.match(html,/expects WORLD X\/Z here and transforms them internally/);
assert.match(html,/footingCorners=\[\[-2\.01,-2\.64\],\[2\.01,-2\.64\],\[-2\.01,2\.64\],\[2\.01,2\.64\]\]/);
assert.match(html,/maximumFootingGapMeters/);
assert.match(html,/outpostGroundY=renderedTerrainSurfaceAt\(island\.x,island\.z\)/);
assert.match(html,/gy=renderedTerrainSurfaceAt\(gx,gz\)/);
assert.match(html,/flagY=renderedTerrainSurfaceAt\(flagX,flagZ\)/);
assert.match(html,/py=renderedTerrainSurfaceAt\(px,pz\)/);
assert.match(html,/garrisonGrounding:\(\)=>/);
assert.match(html,/amplitude:\.365/);
assert.match(html,/amplitude:\.275/);
assert.match(html,/crossCrestLift:\.072/);
assert.match(html,/shortCrestLift:\.044/);
assert.match(html,/oceanWaveNormal\.level=\.43/);
assert.match(html,/new B\.Color3\(\.70,\.82,\.88\)/);
assert.match(html,/const oceanDepthSettings=\{transitionMeters:18,shoreOpacity:\.94,foamStrength:1,sheetStrength:\.72,waveCrestStrength:1,exaggerated:false\}/,
  'The production shoreline water must preserve the approved 18m transition and 0.94 opacity.');
assert.match(html,/Object\.assign\(settings,\{drySand:1,wetSand:1,shoreline:1,waterSheet:\.72,shallowWater:\.94,waves:1,foam:1,footprints:1,transitionMeters:18,shoreOpacity:\.94,/,
  'Resetting the water debug panel must restore the same approved shoreline values.');

const beachStart=html.indexOf('function buildLivingBeachLayer');
const beachEnd=html.indexOf('function ensureActiveCoastalIslandSystems',beachStart);
const beachSource=html.slice(beachStart,beachEnd);
assert.match(html,/function livingBeachSurfaceAt\(island,index,x,z\)/);
const beachMeshSource=html.slice(beachStart,beachEnd);
assert.match(beachMeshSource,/NorseBeachState\.closePolarMeshSeam\(\{positions,normals,colors,rows,segments,cols\}\)/,
  'The visible sand mesh must close duplicated angular positions and average its endpoint normals.');
assert.match(beachMeshSource,/polarSeamMaxPositionGapBeforeRepair:polarSeam\.maxPositionGapBeforeRepairMeters/,
  'The visible beach must retain the measured pre-repair seam gap for diagnostics.');
assert.match(beachMeshSource,/material\.zOffsetUnits=-1;/,
  'The visible sand must keep its own stable depth bias without moving the shoreline geometry.');
assert.match(beachMeshSource,/shadowMaterial\.zOffsetUnits=-2;/,
  'The coplanar shadow-only receiver must use a distinct raster depth bias to avoid z-fighting with visible sand.');
assert.doesNotMatch(beachMeshSource,/shadowMaterial\.zOffsetUnits=-1;/,
  'The visible sand and shadow-only receiver must never share the same coplanar depth bias.');
const foamStart=html.indexOf('function buildTidalFoam');
const foamEnd=html.indexOf('function syncActiveTidalFoamIsland',foamStart);
const foamSource=html.slice(foamStart,foamEnd);
for(const token of [
  'NorseBeachState.closePolarMeshSeam({positions,normals,colors,uvs:foamUvs',
  'NorseBeachState.closePolarMeshSeam({positions:waveBodyPositions',
  'NorseBeachState.closePolarMeshSeam({positions:washPositions'
])assert.ok(foamSource.includes(token),'Missing seam closure for a coastal sub-mesh: '+token);
const foamUpdaterStart=html.indexOf('function animateWater(dt)');
const foamUpdaterEnd=html.indexOf('function rand(a,b)',foamUpdaterStart);
const foamUpdater=html.slice(foamUpdaterStart,foamUpdaterEnd);
assert.match(foamUpdater,/waveBodyPositions\[last3\+axis\]=waveBodyPositions\[first3\+axis\]/,
  'The moving breaker must re-close its polar positions before each GPU upload.');
assert.match(foamUpdater,/NorseBeachState\.closePolarMeshSeam\(\{positions:waveBodyPositions,normals:waveBodyNormals/,
  'Refreshed breaker normals must be re-averaged at the angular seam.');
assert.match(foamUpdater,/foamPattern\[last\]=foamPattern\[first\]/,
  'Animated foam masks must match at U=0/1 to avoid a visible stripe.');
assert.match(html,/terrain\.getHeightAtCoordinates\(x,z\)/);
assert.match(beachSource,/livingBeachSurfaceAt\(island,index,x,z\)/);
assert.doesNotMatch(beachSource,/renderedTerrainSurfaceAt\(x,z\)/);
const updateStart=html.indexOf('function processBeachWorkChunk');
const updateEnd=html.indexOf('function updateBeach',updateStart);
const updateSource=html.slice(updateStart,updateEnd);
assert.match(updateSource,/livingBeachSurfaceAt\(layer\.island,layer\.index,x,z\)/);
assert.doesNotMatch(updateSource,/renderedTerrainSurfaceAt\(x,z\)/);
assert.match(html,/washPositions\[last3\+axis\]=washPositions\[first3\+axis\]/);
assert.match(runner,/diagnosticCaptures\.length, 54/);
assert.match(runner,/geometry-hotspot/);
assert.match(runner,/hotspotCaptures\.length, 5/);
for (const variant of ['no-island-heightfield','no-submerged-sand','no-living-beach-layer','no-shorebreaker-wash']) {
  assert.ok(runner.includes("id: '" + variant + "'"), 'Missing independent A/B isolation for ' + variant);
}
assert.match(runner,/auditIslandGeometry/);
assert.match(runner,/seamAndSolverAudit/);
assert.match(runner,/geometry-outliers\.json/);
assert.match(runner,/neighbor-height-jump/);
assert.match(runner,/slope-over-45-deg/);
assert.match(runner,/long-triangle-edge/);
assert.match(runner,/settlementGrounding/);
assert.match(runner,/settlementGrounding\.length, 12/);
assert.match(runner,/groundingErrorMeters/);
assert.match(runner,/maximumFootingGapMeters/);
assert.match(runner,/garrisonGrounding/);
assert.match(runner,/garrisonGrounding\.length, 9/);
assert.match(runner,/maximumAnchorErrorMeters/);
assert.match(runner,/house\.maximumFootingGapMeters < \.02/);
assert.match(runner,/house\.dryLandFootprintMarginMeters >= 1\.25/);
assert.match(runner,/settlementCampGrounding/);
assert.match(runner,/settlementCamps\.length, 8/);
assert.match(runner,/camp\.withinDryLandBand, true/);
assert.match(workflow,/node scripts\/test_coastal_geometry\.cjs/);
console.log('COASTAL GEOMETRY CONTRACT OK: 13 islands, four coastal meshes, rendered-ground cabins, nine anchored garrisons and multi-scale ocean waves.');

assert.match(html,/function registerHabitableStructure\(root,kind,options=\{\}\)/,'Every roofed structure must register in the shared grounding audit.');
assert.match(html,/function evaluateHabitableStructure\(entry\)/,'The auditor must measure world position, rendered ground, footprint and dry-land margin.');
assert.match(html,/function auditHabitableStructures\(applyRepairs=true\)/,'The live structure audit must be able to hide an unsafe root.');
assert.match(html,/const roofedRootPattern=\/\^\(\?:WeatheredNorseHut/,'The live audit must discover named hut and settlement roots even if registration was skipped.');
assert.match(html,/auto-discovered-root/,'A discovered structure must enter the shared audit registry.');
assert.match(html,/repairAndAuditHabitableStructures:\(\)=>auditHabitableStructures\(true\)/,'Playwright must be able to run a real repair pass, not only inspect.');
assert.match(html,/probeFloatingHutAudit:\(\)=>/,'The browser suite must exercise an unregistered hut placed in open water.');
assert.match(runner,/probeFloatingHutAudit\(\)/,'The browser suite must verify the floating-hut probe is discovered and hidden.');
assert.match(runner,/repairAndAuditHabitableStructures\(\)/,'The browser audit must apply repairs before checking the final visible scene.');
assert.match(html,/habitableAuditInterval=onShip \? \.5 : 1\.5/,'While sailing, the floating-structure audit must run twice per second.');
assert.match(html,/habitableStructureAudit:\(\)=>auditHabitableStructures\(false\)/,'The audit snapshot must be available to Playwright.');
assert.match(html,/habitableAuditAccumulator>=habitableAuditInterval/,'The audit must run at the active land/boat cadence.');
assert.match(html,/boatVisibleDistance:Math\.max\(30,Number\(options\.boatVisibleDistance\)\|\|55\)/,'Boat mode must use a shorter building visibility distance than land mode.');
assert.match(html,/limit=onShip\?entry\.boatVisibleDistance:entry\.maxVisibleDistance/,'Offshore roofs must be culled before their island terrain becomes a distant speck.');
assert.match(html,/registerHabitableStructure\(hall,'NorseGreatHall'/);
assert.match(html,/registerHabitableStructure\(camp,'IslandOutpostCamp'/);
assert.match(html,/registerHabitableStructure\(scout,'IslandScoutCamp'/);
assert.match(html,/registerHabitableStructure\(starterCamp,'StarterCastawayCamp'/);
assert.match(html,/registerHabitableStructure\(forge,'NorseBlacksmithForge'/);
assert.match(html,/registerHabitableStructure\(outpostRoot,'IslandGarrisonOutpost'/);
assert.match(html,/registerHabitableStructure\(tower,'NorseWatchTower'/,'Village watchtowers must also be included in the dry-land audit.');
assert.match(html,/towerSafeRadius=watchIsland\.r\*\.76-1\.35-1\.25/,'Village watchtowers must be projected inside the dry-land margin.');
assert.match(html,/root\.setEnabled\(false\);entry\.hiddenByAudit=true/,'An invalid building must stop rendering.');
assert.match(html,/if\(entry\.collider\)entry\.collider\.active=false/,'A hidden building must not leave an invisible collision wall.');
assert.match(html,/if\(ref&&ref\.active===false\)continue/,'Inactive hidden-structure colliders must be ignored by movement queries.');
assert.match(html,/if\(c\.active===false\)continue/,'Inactive hidden-structure colliders must be ignored by world movement and melee.');

assert.equal(html.split('worldColliders.push({').length-1, 0, 'No structure collider may bypass registerWorldCollider.');
assert.ok(html.includes('habitableColliderBackfillCount'), 'Habitable roots missing explicit colliders must receive a spatial footprint.');
assert.ok(html.includes('return fallbackShorelineRadius(island);'), 'A failed shoreline solver must preserve a visible coast anchor.');
assert.ok(html.includes('foamVisibility=Math.max(Math.min(.94,foamStrength/.16),.22,foamBreakStrength*.82)'), 'Foam must remain readable during weak crest/backwash phases.');
assert.ok(html.includes('emissiveColor=new B.Color3(.12,.15,.16)'), 'White foam must remain legible at night.');
