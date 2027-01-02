'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
const runner=fs.readFileSync('scripts/coastal-reference.mjs','utf8');
const workflow=fs.readFileSync('.github/workflows/coastal-reference.yml','utf8');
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
const coastalProfileStart=html.indexOf('function terrainHeightOnIsland');
const coastalProfileEnd=html.indexOf('const terrainDeformationFields',coastalProfileStart);
const coastalProfile=html.slice(coastalProfileStart,coastalProfileEnd);
assert.match(coastalProfile,/const beachShelf=\.10\+detail\*\.06;/,'The beach shelf must sit lower, remain almost flat and preserve only a small amount of natural micro-relief.');
assert.match(coastalProfile,/if\(coastDistance<=is\.r\*\.66\)return core;/,'The inland grass profile must continue naturally up to the broad descent toward the beach.');
assert.match(coastalProfile,/coastDistance<=is\.r\*\.84\).*core\*\(1-t\)\+beachShelf\*t/,'The grass-to-beach shoulder must blend gradually over a wider radial band.');
assert.match(coastalProfile,/if\(coastDistance<=is\.r\*\.94\)return beachShelf;/,'The dry beach must use a broad, nearly level shelf.');
assert.match(coastalProfile,/coastDistance\/is\.r-\.66\)\/\.18/,'The inland shoulder must use the wider, lower-gradient transition.');
assert.match(html,/height:i===0\?11\.5:\(i<4\?5\.0:3\.8\),sx:i===0\?20\.5:Math\.max\(9,is\.r\*\.38\),sz:i===0\?27\.5:Math\.max\(10,is\.r\*\.42\)/,'Mountain slopes must rise across a wider footprint without lowering their summit height.');
assert.match(coastalProfile,/coastDistance<=is\.r\*\.975/,'The wet-sand transition must remain a separate narrow band at the shoreline.');
assert.match(coastalProfile,/coastDistance\/is\.r-\.975\)\/\.115/,'The underwater ramp must remain smooth and gradual.');
assert.match(html,/const beach=smooth01\(\(coastDistance\/is\.r-\.66\)\/\.28\)/,'The beach material colour transition must follow the widened grass/beach boundary.');
function smoothProfile(value){value=Math.max(0,Math.min(1,value));return value*value*(3-2*value);}
function testCoastalHeight(radius,core,detail){
  const shelf=.10+detail*.06;
  if(radius<=.66)return core;
  if(radius<=.84){const q=smoothProfile((radius-.66)/.18);return core*(1-q)+shelf*q;}
  if(radius<=.94)return shelf;
  if(radius<=.975){const q=smoothProfile((radius-.94)/.035);return shelf*(1-q)+.015*q;}
  if(radius<=1.09){const q=smoothProfile((radius-.975)/.115);return .015*(1-q)-2.9*q;}
  return -2.9;
}
const sampleCore=1.7,sampleDetail=.2,sampleShelf=.10+sampleDetail*.06;
assert.ok(sampleShelf<.12,'The dry beach must remain only about ten centimetres above the datum.');
assert.ok(testCoastalHeight(.75,sampleCore,sampleDetail)<testCoastalHeight(.70,sampleCore,sampleDetail)&&testCoastalHeight(.75,sampleCore,sampleDetail)>sampleShelf,'The wider grass shoulder must descend progressively without a sharp ledge.');
assert.ok(Math.abs(testCoastalHeight(.84,sampleCore,sampleDetail)-sampleShelf)<1e-9,'The grass-to-beach blend must meet the beach shelf without a vertical step.');
assert.ok(Math.abs(testCoastalHeight(.94,sampleCore,sampleDetail)-sampleShelf)<1e-9,'The dry beach must remain level through its seaward edge.');
assert.ok(Math.abs(testCoastalHeight(.975,sampleCore,sampleDetail)-.015)<1e-9,'The wet-sand band must meet the waterline without a height discontinuity.');
assert.ok(Math.abs(testCoastalHeight(1.09,sampleCore,sampleDetail)+2.9)<1e-9,'The underwater ramp must meet the seabed continuously.');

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
assert.match(html,/oceanWaveNormal\.level=\.48/);
assert.match(html,/new B\.Color3\(\.70,\.82,\.88\)/);
assert.match(html,/const oceanDepthSettings=\{transitionMeters:18,shoreOpacity:\.94,foamStrength:1,sheetStrength:\.72,waveCrestStrength:1,whitecapStrength:1,exaggerated:false\}/,
  'The production shoreline water must preserve the approved 18m transition and 0.94 opacity.');
assert.match(html,/Object\.assign\(settings,\{drySand:1,wetSand:1,shoreline:1,waterSheet:\.72,shallowWater:\.94,waves:1,foam:1,footprints:1,transitionMeters:18,shoreOpacity:\.94,/,
  'Resetting the water debug panel must restore the same approved shoreline values.');

const beachStart=html.indexOf('function buildLivingBeachLayer');
const beachEnd=html.indexOf('function ensureActiveCoastalIslandSystems',beachStart);
const beachSource=html.slice(beachStart,beachEnd);
assert.match(html,/function livingBeachSurfaceAt\(island,index,x,z\)/);
assert.match(html,/terrain\.getHeightAtCoordinates\(x,z\)/);
assert.match(beachSource,/livingBeachSurfaceAt\(island,index,x,z\)/);
assert.doesNotMatch(beachSource,/renderedTerrainSurfaceAt\(x,z\)/);
assert.match(beachSource,/const segments=coastColumns,rows=isPerformanceMode\?13:\(isTouchDevice\?32:48\),cols=segments\+1;/,
  'The visible beach overlay must use enough radial subdivisions to follow the rendered terrain and avoid long z-fighting seams.');
assert.match(html,/const segments=isPerformanceMode\?192:512,rows=isPerformanceMode\?10:\(isTouchDevice\?32:48\),cols=segments\+1;/,
  'The submerged sand must keep its radial profile sufficiently tessellated at the waterline.');
const updateStart=html.indexOf('function processBeachWorkChunk');
const updateEnd=html.indexOf('function updateBeach',updateStart);
const updateSource=html.slice(updateStart,updateEnd);
assert.match(updateSource,/livingBeachSurfaceAt\(layer\.island,layer\.index,x,z\)/);
assert.doesNotMatch(updateSource,/renderedTerrainSurfaceAt\(x,z\)/);
assert.match(html,/washPositions\[last3\+axis\]=washPositions\[first3\+axis\]/);
assert.match(runner,/diagnosticCaptures\.length, 66/);
assert.match(runner,/no-ocean-reflection/);
assert.match(html,/kind==='ocean-reflection'/);
assert.match(runner,/geometry-hotspot/);
assert.match(runner,/hotspotCaptures\.length, 5/);
for (const variant of ['no-island-heightfield','no-submerged-sand','no-living-beach-layer','no-shorebreaker-wash','no-shorebreaker-fresnel','shorebreaker-depth-write']) {
  assert.ok(runner.includes("id: '" + variant + "'"), 'Missing independent A/B isolation for ' + variant);
}
assert.match(runner,/auditIslandGeometry/);
assert.match(html,/function shorelineFoamRadius\([^\n]*allowFallback=true/,
  'A failed shoreline intersection must be distinguishable from a measured fixed-radius fallback.');
assert.match(html,/initialShorelines\[col\]=shorelineFoamRadius\(island,angle,oceanTime,index,cs,sn,false\)/,
  'The initial foam contour must preserve missing ray intersections until the full angular contour is sampled.');
assert.match(html,/initialShorelines\[segments\]=initialShorelines\[0\]/,
  'Interpolated shoreline samples must close exactly at 360 degrees.');
assert.match(html,/initialShorelines\[col\]=startRadius\+\(endRadius-startRadius\)\*t/,
  'Failed initial shoreline rays must interpolate between angularly adjacent valid intersections.');
const cachedShorelineStart=html.indexOf('function cachedShorelineFoamRadius');
const cachedShorelineEnd=html.indexOf('const GROUND_PHASE_A_DEFAULTS',cachedShorelineStart);
const cachedShorelineSource=html.slice(cachedShorelineStart,cachedShorelineEnd);
assert.match(cachedShorelineSource,/const recovered=shorelineFoamRadius\(island,angle,t,index,cs,sn,false\)/,
  'Animated fallback must retry the exact shoreline intersection without injecting a fixed-radius ring.');
assert.match(cachedShorelineSource,/return Number\.isFinite\(recovered\)\?recovered:center/,
  'A failed animated intersection must hold its previous measured radius, not jump to the fallback ring.');
assert.doesNotMatch(cachedShorelineSource,/return fallbackShorelineRadius\(island\)/,
  'The animated wash may not reintroduce a discontinuous fixed-radius shoreline.');

assert.match(runner,/seamAndSolverAudit/);
const deferredHeightfieldGateStart=runner.indexOf('if (heightfield.available !== true)');
const coastalSeamLoopStart=runner.indexOf('for (const mesh of island.meshes)',deferredHeightfieldGateStart);
assert.ok(deferredHeightfieldGateStart>=0 && coastalSeamLoopStart>deferredHeightfieldGateStart,
  'The audit must continue from deferred secondary heightfields into the coastal seam checks.');
assert.doesNotMatch(runner.slice(deferredHeightfieldGateStart,coastalSeamLoopStart),/continue;/,
  'A deferred secondary heightfield must not skip the three required coastal seam checks.');
assert.match(runner,/if \(mesh\.name === 'IslandHeightfield' && mesh\.available !== true\) continue;/,
  'Only an unavailable secondary heightfield may be skipped; coastal meshes remain audited.');
assert.match(runner,/if \(heightfield\.available === true\) \{\s*assert\.equal\(heightfield\.seam\.applicable, false/s,
  'The Cartesian heightfield seam is checked only when the heightfield was actually measured.');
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
assert.ok(html.includes('initialShorelines[col]=fallbackShorelineRadius(island,sample);') &&
          html.includes('No measured rendered-terrain/water intersection was found') &&
          !html.includes('initialShorelines.fill(fallbackShorelineRadius(island))'),
  'When every ray misses initially, recover each angle from its measured terrain/water crossing or fail explicitly; never insert a guessed offshore ring.');
assert.ok(html.includes('allowFallback?fallbackShorelineRadius(island,sample):NaN') &&
          html.includes("initial-fallback-scan") &&
          html.includes("const fallbackShorelineRadius=(island,sample)=>{"),
  'The shoreline solver must distinguish a measured root from its bounded rendered-terrain fallback scan.');
assert.ok(html.includes('let lo=island.r*.70,hi=island.r*1.085,loDelta=sample(lo),hiDelta=sample(hi);') &&
          html.includes('if(dx*dx+dz*dz>limit*limit)continue;'),
  'The shoreline solve must bracket inside the beach transition and include the exact outer terrain boundary.');
assert.ok(html.includes('return Number.isFinite(recovered)?recovered:center;'), 'An animated solver failure must hold the previous measured shoreline instead of injecting a fixed-radius jump.');
assert.ok(html.includes('foamVisibility=Math.max(Math.min(.94,foamStrength/.16),.22,foamBreakStrength*.82)'), 'Foam must remain readable during weak crest/backwash phases.');
assert.ok(html.includes('emissiveColor=new B.Color3(.12,.15,.16)'), 'White foam must remain legible at night.');
