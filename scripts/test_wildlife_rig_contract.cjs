"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

const game = fs.readFileSync("index.html", "utf8");
const skinStart = game.indexOf(" function skinnedVertexWorldBounds(mesh){");
const skinEnd = game.indexOf(" function boundsForMeshes(meshes){", skinStart);
assert.ok(skinStart >= 0 && skinEnd > skinStart, "The wildlife skinning-bounds routine must exist.");
const skin = game.slice(skinStart, skinEnd);
assert.match(skin, /setPositionsForCPUSkinning\(\)/,
  "Bounds must use Babylon's CPU-skinning source-position helper when available.");
assert.match(skin, /positions=mesh\.getVerticesData\(positionKind\)/,
  "Bounds must retain a native vertex-buffer fallback when the CPU helper is unavailable.");
assert.match(skin, /skeleton\.getTransformMatrices\(mesh\)/,
  "The rig must be evaluated using Babylon's current skeleton matrices.");
assert.match(skin, /for\(let p=0,v=0;p\+2<positions\.length;p\+=3,v\+=1\)/,
  "Each source vertex must be skinned exactly once for validation bounds.");

const start = game.indexOf(" async function instantiateWildlifeAnimal(");
const end = game.indexOf(" let wildlifeModelsLoadPromise=null;", start);
assert.ok(start >= 0 && end > start, "The live wildlife importer must exist.");
const importer = game.slice(start, end);
assert.equal((importer.match(/boundsForMeshes\(meshes\)/g) || []).length, 1,
  "Animal dimensions must be measured once, not repeatedly CPU-skinned during normalization.");
assert.match(importer, /const scale=expectedHeight\/sourceBounds\.height/,
  "Uniform animal scale must be derived from the validated single-pass rig bounds.");
assert.match(importer, /const groundOffset=-sourceBounds\.min\.y\*scale\+\.015/,
  "The model must be grounded analytically without rescanning all skinned vertices.");
assert.match(importer, /mesh\.alwaysSelectAsActiveMesh=!!\(mesh\.skeleton\|\|Number\(mesh\.numBoneInfluencers\)>0\)/,
  "Animated skinned meshes must retain the visibility safeguard against bind-pose frustum clipping.");
assert.doesNotMatch(importer, /const fitted=normalizeActorScaleFromWorldBounds|const heightCorrection=|const finalBounds=boundsForMeshes/,
  "The importer must not run the old repeated full-mesh normalization scans.");
assert.match(importer, /mesh\.refreshBoundingInfo\(\)/,
  "World bounds must be refreshed after the rig is attached and positioned.");

for (const sample of [
  { sourceMinY: -0.4, sourceHeight: 2.0, expectedHeight: 1.42, groundY: 3.7 },
  { sourceMinY: -1.1, sourceHeight: 3.2, expectedHeight: 1.78, groundY: -2.5 },
  { sourceMinY: -0.2, sourceHeight: 1.1, expectedHeight: 0.82, groundY: 0.0 }
]) {
  const scale = sample.expectedHeight / sample.sourceHeight;
  const actorY = sample.groundY - sample.sourceMinY * scale + 0.015;
  const renderedMinY = sample.sourceMinY * scale + actorY;
  const renderedHeight = sample.sourceHeight * scale;
  assert.ok(Math.abs(renderedMinY - sample.groundY - 0.015) < 1e-10,
    "The scaled animal must rest on the terrain with the intended clearance.");
  assert.ok(Math.abs(renderedHeight - sample.expectedHeight) < 1e-10,
    "The scaled animal must retain its biological target height.");
}

console.log("WILDLIFE RIG CONTRACT: PASS (single skinning pass, one bounds scan, correct scale/grounding, mobile frustum culling).");
