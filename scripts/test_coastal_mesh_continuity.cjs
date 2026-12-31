'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const build=fs.readFileSync('scripts/build_site.py','utf8');
const release=fs.readFileSync('scripts/validate_release.py','utf8');
const runner=fs.readFileSync('scripts/coastal-reference.mjs','utf8');
const runtime=fs.readFileSync('index.html','utf8');
assert.ok(runtime.includes('coastalStateTexture.wrapU=B.Texture.WRAP_ADDRESSMODE;') &&
  runtime.includes('coastalStateTexture.wrapV=B.Texture.CLAMP_ADDRESSMODE;'),
  'The circular beach-state texture must wrap angular U and clamp radial V; CLAMP/CLAMP can expose a dark shoreline seam.');
const deploy=fs.readFileSync('.github/workflows/deploy-pages.yml','utf8');
const validate=fs.readFileSync('.github/workflows/validate-pr.yml','utf8');

assert.ok(build.includes('const y=shoreHeight;'),
  'NordicSubmergedSand must reuse terrainHeightOnIsland; it must not apply seabedHeight twice.');
assert.ok(build.includes('const seabedY=analyticalHeight-.003;'),
  'IslandHeightfield skirt must sit under the same once-evaluated seabed profile.');
assert.ok(build.includes('rows=isPerformanceMode?10:(isTouchDevice?32:48)'),
  'Quality radial density must be increased while Performance keeps its established budget.');
assert.ok(build.includes('const segments=coastColumns,rows=isPerformanceMode?15:(isTouchDevice?64:96),cols=segments+1;')===false,
  'Build patch must not silently change the established low-memory performance beach budget.');
assert.ok(build.includes('const segments=coastColumns,rows=isPerformanceMode?13:(isTouchDevice?32:48),cols=segments+1;'),
  'Quality beach radial density must match the corresponding 64/96-row submerged seabed and avoid triangulation gaps.');
assert.ok(build.includes('async function auditCoastalMeshContinuity(onlyIslandIndex=null)'),
  'The runtime must expose the cross-mesh continuity audit.');
assert.ok(build.includes("probe.position=v(land[0].x,.42,land[0].z+land[0].r*1.40);"),
  'The synthetic offshore-hut probe must remain inside the test camera visibility radius after safe-ground relocation.');
assert.ok(build.includes('thresholdMeters=.05'),
  'Cross-mesh seam tolerance must be fixed at 5 cm.');
assert.ok(build.includes('auditCoastalMeshContinuity:(islandIndex=null)=>auditCoastalMeshContinuity(islandIndex)'),
  'The browser test API must expose the cross-mesh audit.');
assert.ok(release.includes('VERSION_FILE = ROOT / "VERSION"') &&
  release.includes('EXPECTED_VERSION = VERSION_FILE.read_text(encoding="utf-8").strip()'));
assert.ok(release.includes('rows=isPerformanceMode?13:(isTouchDevice?32:48)'),
  'Release validation must require the high-detail coast resolution while retaining the low-memory profile.');
assert.ok(build.includes('VERSION_TOKEN = "__ELSN_GAME_VERSION__"') &&
  build.includes('html = html.replace(VERSION_TOKEN, GAME_VERSION)'));
assert.ok(release.includes('SAGA DEL NORTE · CAPÍTULO I'));
assert.ok(release.includes('if f"<title>EL SIN NOMBRE · Capítulo I: Un hombre sin tierra · {EXPECTED_VERSION}</title>" not in index_html:'));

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

assert.ok(runtime.includes('function renderedIslandHeightAt(index,x,z){') &&
  runtime.includes('triangleHeight(bottomRight,topRight,topLeft)') &&
  runtime.includes('triangleHeight(bottomLeft,bottomRight,topLeft)'),
  'The runtime must sample the exact two triangles of its live, deformable GroundMesh.');
assert.ok(runtime.includes('const exactHeight=renderedIslandHeightAt(index,x,z);'),
  'The living beach and shoreline must prefer the actual heightfield triangle buffer.');
assert.ok(build.includes('const direct=renderedIslandHeightAt(index,x,z);') &&
  build.includes('missingHeightA:0,missingHeightB:0') &&
  build.includes('pair.missingHeightA++') && build.includes('pair.missingHeightB++'),
  'The coastal audit must use the exact heightfield and report which side of a sample is missing.');

assert.ok(runtime.includes('const skirtBlend=smooth01((coastDistance/is.r-1.04)/.045);'),
  'The submerged IslandHeightfield skirt must blend gradually across the coastal transition instead of switching at one radial threshold.');
assert.ok(runtime.includes('const submergedTarget=Math.min(analyticalHeight,seabedY-underwaterSkirtClearanceMeters);') &&
  runtime.includes('const h=analyticalHeight+(submergedTarget-analyticalHeight)*skirtBlend;'),
  'Only the underwater skirt may move toward the seabed, with a continuous blend that preserves the dry terrain.');
assert.ok(!runtime.includes('const underwaterSkirt=coastDistance>is.r*1.085;'),
  'A binary 1.085R height switch can create a camera-facing wall or black shoreline seam.');
const smooth01=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};
const skirtBlendAt=ratio=>smooth01((ratio-1.04)/.045);
assert.equal(skirtBlendAt(1.04),0,'The skirt blend must begin at 1.04R with no terrain displacement.');
assert.ok(skirtBlendAt(1.0625)>0&&skirtBlendAt(1.0625)<1,'The skirt blend must interpolate continuously inside its transition band.');
assert.equal(skirtBlendAt(1.085),1,'The seabed clearance must be fully applied by 1.085R.');
console.log('COASTAL MESH CONTINUITY CONTRACT OK: single seabed profile, 5 cm seam audit, GPU ocean and centralized release version.');
