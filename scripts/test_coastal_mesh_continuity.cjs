'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const build=fs.readFileSync('scripts/build_site.py','utf8');
const release=fs.readFileSync('scripts/validate_release.py','utf8');
const runner=fs.readFileSync('scripts/coastal-reference.mjs','utf8');
const html=fs.readFileSync('index.html','utf8');
const deploy=fs.readFileSync('.github/workflows/deploy-pages.yml','utf8');
const validate=fs.readFileSync('.github/workflows/validate-pr.yml','utf8');

assert.ok(fs.readFileSync('scripts/nordic/beach-state.js','utf8').includes('function closePolarMeshSeam(options)'),
  'The common polar seam repair utility must remain in the project-owned beach-state module.');
assert.ok(html.includes('NorseBeachState.closePolarMeshSeam({positions,normals,colors,rows,segments,cols})') &&
  html.includes('shadowMaterial.backFaceCulling=true;'),
  'The rendered beach must average its duplicated seam normals and use one-sided shadow reception.');
assert.ok(html.includes('coastalStateTexture.wrapU=B.Texture.WRAP_ADDRESSMODE;') &&
  html.includes('coastalStateTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;'),
  'The polar wetness/foam texture must repeat around U=0/1 and remain clamped radially.');
assert.ok(html.includes('material.backFaceCulling=true;material.alpha=1;material.transparencyMode=B.Material.MATERIAL_ALPHATESTANDBLEND;') &&
  html.includes('shadowMaterial.backFaceCulling=true;'),
  'The single-sided beach and its shadow receiver must use front-face rendering with alpha-test-plus-blend.');

assert.ok(release.includes('closePolarMeshSeam') &&
  release.includes('beach_state_module = DIST / "scripts" / "nordic" / "beach-state.js"'),
  'Release validation must verify that the reusable seam repair is present in the published coastal runtime.');
assert.ok(build.includes('"./scripts/nordic/beach-state.js"') &&
  build.includes('shutil.copy2(beach_state_source, beach_state_target)'),
  'The project-owned beach-state module and seam repair must be copied into every generated package.');
assert.ok(build.includes('beach_state_source = ROOT / "scripts" / "nordic" / "beach-state.js"'),
  'The build must load the single canonical beach-state module rather than a duplicated generated copy.');
assert.ok(build.includes('const y=shoreHeight;'),
  'NordicSubmergedSand must reuse terrainHeightOnIsland; it must not apply seabedHeight twice.');
assert.ok(build.includes('const seabedY=analyticalHeight-.003;'),
  'IslandHeightfield skirt must sit under the same once-evaluated seabed profile.');
assert.ok(build.includes('rows=isPerformanceMode?10:(isTouchDevice?32:48)'),
  'Quality radial density must be increased while Performance keeps its established budget.');
assert.ok(build.includes('const segments=coastColumns,rows=isPerformanceMode?15:(isTouchDevice?64:96),cols=segments+1;')===false,
  'Build patch must not silently change the established low-memory performance beach budget.');
assert.ok(!build.includes('const segments=coastColumns,rows=isPerformanceMode?13:(isTouchDevice?32:48),cols=segments+1;') &&
 html.includes('const beachBandWidthMeters=Math.max(.1,island.r*(1.085-.755))') &&
 html.includes('const targetRadialStepMeters=isPerformanceMode ? .68 : (isTouchDevice ? .42 : .36)') &&
 html.includes('const indexSafeRows=Math.max(2,Math.floor(65535/cols))') &&
 html.includes('const rows=Math.min(63,indexSafeRows,Math.max(minimumRadialRows'),
 'LivingCoastalSand must use one adaptive sub-metre radial spacing rule in both source and release, bounded to 63 rows and the 16-bit index limit.');
assert.ok(html.includes('const BEACH_NORMAL_REBUILD_THRESHOLD_METERS=.0025') &&
 html.includes('function refreshLivingBeachNormals(layer)') &&
 html.includes('B.VertexData.ComputeNormals(layer.positions,layer.mesh.getIndices(),rebuiltNormals)') &&
 html.includes('layer.mesh.updateVerticesData(B.VertexBuffer.NormalKind,layer.normals,false,false)'),
 'Dynamic deformation must refresh beach normals only after meaningful movement, preserve the polar seam and record its cost.');
assert.ok(html.includes('shadowMaterial.shadowLevel=.72;') &&
 html.includes('shadowMaterial.alpha=.24;'),
 'The beach shadow-only receiver must keep real shadows subtle and must not stamp a near-black band across the intertidal mesh.');
assert.ok(html.includes('shadowMaterial.zOffsetUnits=-2;') &&
 !html.includes('shadowReceiver.position.y+=.014'),
 'The shadow-only overlay must use a stable material depth bias rather than a detached world-space lift.');
assert.ok(build.includes('function auditCoastalMeshContinuity(onlyIslandIndex=null)'),
  'The runtime must expose the cross-mesh continuity audit.');
assert.ok(build.includes("probe.position=v(land[0].x,.42,land[0].z+land[0].r*1.40);"),
  'The synthetic offshore-hut probe must remain inside the test camera visibility radius after safe-ground relocation.');
assert.ok(build.includes('thresholdMeters=.05'),
  'Cross-mesh seam tolerance must be fixed at 5 cm.');
assert.ok(html.includes("material.zOffset=0;") &&
 html.includes("material.zOffsetUnits=-1;") &&
 html.includes("coastalSandDepthBiasUnits:-1") &&
 html.includes("sandDepthBias:{") &&
 html.includes("worldSpaceLiftMeters:0"),
 "The render-visible sand must use a controlled raster depth bias against its coplanar heightfield without creating a physical shoreline step.");
assert.ok(build.includes('auditCoastalMeshContinuity:(islandIndex=null)=>auditCoastalMeshContinuity(islandIndex)'),
  'The browser test API must expose the cross-mesh audit.');
assert.ok(release.includes('VERSION_FILE = ROOT / "VERSION"') &&
  release.includes('EXPECTED_VERSION = VERSION_FILE.read_text(encoding="utf-8").strip()'));
assert.ok(release.includes('adaptive_beach_tessellation = (') &&
  release.includes('"const targetRadialStepMeters=isPerformanceMode ? .68 : (isTouchDevice ? .42 : .36)"') &&
  release.includes('"const rows=Math.min(63,indexSafeRows,Math.max(minimumRadialRows"'),
  'Release validation must require adaptive high-detail coast resolution while retaining the bounded low-memory profile.');

assert.ok(release.includes('function auditCoastalMeshContinuity(onlyIslandIndex=null)'));
assert.ok(runner.includes("auditCoastalMeshContinuity()"));
assert.ok(runner.includes("meshContinuityAudit?.thresholdMeters, .05"));
assert.ok(runner.includes("meshContinuityAudit?.passed, true"));
assert.ok(deploy.includes('node scripts/test_coastal_mesh_continuity.cjs'));
assert.ok(validate.includes('node scripts/test_coastal_mesh_continuity.cjs'));
assert.ok(build.includes('class NordicWaterGpuPlugin extends B.MaterialPluginBase') &&
  build.includes("ground.setVerticesData('norseWaterCoastalCap',waterCoastalCapStrength,false,1)") &&
  build.includes('positionUpdated.y=mix(nwHeight,min(nwHeight,nwCap),nwCoast)') &&
  build.includes('normalUpdated=normalize(vec3(-nwSlopeX,1.0,-nwSlopeZ))'),
  'The visible ocean geometry must use GPU wave displacement and matching GPU normals.');
assert.ok(build.includes('function waterHeight(x,z,t=oceanTime,detailFade)') &&
  build.includes("analyticGameplaySampler:'waterHeight'"),
  'The coast and vessel simulation must retain its canonical analytical wave sampler.');

const beachAuditStart = html.indexOf("function auditBeachRenderingConfiguration(){");
const beachAuditEnd = html.indexOf("window.__ELSN_TEST__={",beachAuditStart);
assert.ok(beachAuditStart>=0 && beachAuditEnd>beachAuditStart);
const beachAudit = html.slice(beachAuditStart,beachAuditEnd);
assert.ok(beachAudit.includes("meshState:{") &&
  beachAudit.includes("enabled:typeof layer.mesh?.isEnabled==='function'?layer.mesh.isEnabled():null") &&
  beachAudit.includes("materialReady:typeof material?.isReady==='function'?!!material.isReady(layer.mesh):null") &&
  beachAudit.includes("minimumWorldY:layer.mesh?.getBoundingInfo?.()?.boundingBox?.minimumWorld?.y??null"),
  "The beach audit must report actual enablement, shader readiness and world bounds, not only isVisible.");
assert.ok(beachAudit.includes("backFaceCulling:material?.backFaceCulling===true") &&
  beachAudit.includes("transparencyMode:material?.transparencyMode??null"),
  "The beach audit must expose the actual face-culling and alpha pipeline used for the shoreline material.");
const diagnosticStart=html.indexOf("function setBeachDiagnosticLayers(mode='restore')");
const diagnosticEnd=html.indexOf("function auditBeachRenderingConfiguration(){",diagnosticStart);
assert.ok(diagnosticStart>=0 && diagnosticEnd>diagnosticStart);
const diagnostic=html.slice(diagnosticStart,diagnosticEnd);
assert.ok(diagnostic.includes("sand-no-cull") && diagnostic.includes("sand-alpha-blend") && diagnostic.includes("sand-legacy-material"),
  "The visual lab must compare normal culling and legacy alpha blend render modes independently and together.");
assert.ok(diagnostic.includes("mesh.setEnabled(show)") &&
  diagnostic.includes("typeof mesh.isEnabled==='function'?mesh.isEnabled():true") &&
  diagnostic.includes("mesh.setEnabled(enabled)"),
  "Layer isolation must enable the sand mesh for inspection and restore each mesh's previous enabled state.");
assert.ok(diagnostic.includes("backFaceCulling:layer.material?.backFaceCulling") &&
  diagnostic.includes("transparencyMode:layer.material?.transparencyMode") &&
  diagnostic.includes("material.backFaceCulling=backFaceCulling;material.transparencyMode=transparencyMode"),
  "Temporary material diagnostic overrides must be restored between capture modes.");


assert.ok(beachAudit.includes("const work=GroundDynamics.counts();") &&
  beachAudit.includes("lastSliceMs:work.beachWorkLastSliceMs") &&
  beachAudit.includes("maxSliceMs:work.beachWorkMaxSliceMs") &&
  beachAudit.includes("workBudgetMs:work.beachWorkBudgetMs"),
  "The beach audit must read slice timings through GroundDynamics.counts(), not through variables private to its child closure.");
assert.doesNotMatch(beachAudit,/lastSliceMs:beachWorkLastSliceMs|maxSliceMs:beachWorkMaxSliceMs/,
  "The beach audit must not reference inaccessible child-closure variables that crash sand-only isolation.");

const livingBeachSectionStart=html.indexOf("function buildLivingBeachLayer(island,index)");
const livingBeachSectionEnd=html.indexOf("function buildTidalFoam(island,index)",livingBeachSectionStart);
assert.ok(livingBeachSectionStart>=0 && livingBeachSectionEnd>livingBeachSectionStart,
  "The active beach mesh builder must remain available for the render-winding contract.");
const livingBeachSection=html.slice(livingBeachSectionStart,livingBeachSectionEnd);
assert.ok(livingBeachSection.includes("indices.push(a,c,b,b,c,d);") &&
  !livingBeachSection.includes("indices.push(a,b,c,b,d,c);"),
  "The beach annulus must use Babylon's front-facing left-handed GroundBuilder winding before backFaceCulling is enabled.");
function babylonFaceNormalY(p1,p2,p3){
  return (p1.z-p2.z)*(p3.x-p2.x)-(p1.x-p2.x)*(p3.z-p2.z);
}
const innerStart={x:1,z:0},outerStart={x:2,z:0};
const innerNext={x:Math.cos(.1),z:Math.sin(.1)},outerNext={x:2*Math.cos(.1),z:2*Math.sin(.1)};
assert.ok(babylonFaceNormalY(innerStart,outerStart,innerNext)>0 &&
  babylonFaceNormalY(innerNext,outerStart,outerNext)>0,
  "Both annulus triangles must face the same positive-Y direction as Babylon's native ground mesh.");
assert.ok(babylonFaceNormalY(innerStart,innerNext,outerStart)<0 &&
  babylonFaceNormalY(innerNext,outerNext,outerStart)<0,
  "The previous triangle order is verified as back-facing and must not be reintroduced.");
assert.ok(beachAudit.includes("frontFaceWinding:{") &&
  beachAudit.includes("allFacesUpward:sampledFaces>0&&positiveFaceNormalY===sampledFaces"),
  "The runtime audit must record whether sampled beach faces use the expected upward-facing winding.");

console.log("COASTAL AUDIT SCOPE CONTRACT OK: isolated beach diagnostics read timing through GroundDynamics.");
console.log('COASTAL MESH CONTINUITY CONTRACT OK: single seabed profile, 5 cm seam audit, GPU ocean and centralized release version.');
