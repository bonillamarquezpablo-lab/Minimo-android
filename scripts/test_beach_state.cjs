"use strict";
const assert = require("node:assert/strict");
const { createCoastalGrid, createFootprintAtlas } = require("./nordic/beach-state.js");

const radii = [60,31,33,33,25,27,33,31,36,31,34,34,32];
for (const radius of radii) {
  const columns = require("./nordic/beach-state.js").coastalColumnCount(radius, false, false);
  const arcCell = Math.PI * 2 * radius * 0.92 / columns;
  assert.ok(Math.abs(arcCell - 0.30) <= 0.025, `coastal arc cell out of tolerance for r=${radius}: ${arcCell}`);
}
assert.equal(require("./nordic/beach-state.js").coastalColumnCount(60, false, false), 1152);
assert.equal(require("./nordic/beach-state.js").coastalColumnCount(60, true, true), 256);
assert.equal(require("./nordic/beach-state.js").coastalColumnCount(60, true, false), 512);

const coast = createCoastalGrid({ radius: 60, columns: 1152, rows: 64 });
assert.equal(coast.size, 73728);
assert.ok(Math.abs(coast.metersPerCell(32).tangential - 0.301) < 0.003);
assert.ok(Math.abs(coast.metersPerCell(32).radial - 0.3143) < 0.002);
const untouched = coast.index(20, 20);
assert.equal(coast.stepCell(untouched, 0, 1).wetness, 0);
assert.equal(coast.reachedWater[untouched], 0);
const wet = coast.index(20, 21);
coast.stepCell(wet, 1, 0.8, { drySeconds: 32, foamSeconds: 6 });
assert.equal(coast.reachedWater[wet], 1);
assert.ok(coast.wetness[wet] > 235);
const retreat = coast.stepCell(wet, 0, 0.1, { drySeconds: 32, foamSeconds: 6 });
assert.equal(retreat.retreated, true);
assert.ok(retreat.foam > 0);
const beforeDry = coast.wetness[wet];
coast.stepCell(wet, 0, 10, { drySeconds: 32, foamSeconds: 6 });
assert.ok(coast.wetness[wet] < beforeDry);
assert.equal(coast.wetness[untouched], 0);
assert.equal(coast.reachedWater[untouched], 0);


const interpolation = createCoastalGrid({ radius: 60, columns: 360, rows: 12 });
const row = 5, col = 40;
interpolation.wetness[interpolation.index(row,col)] = 0;
interpolation.wetness[interpolation.index(row,col+1)] = 255;
interpolation.wetness[interpolation.index(row+1,col)] = 0;
interpolation.wetness[interpolation.index(row+1,col+1)] = 255;
const radial = interpolation.innerRadius + (row + 0.5) * interpolation.radialStep;
const theta = ((col + 0.5) / interpolation.columns) * Math.PI * 2;
const sampled = interpolation.sampleWetnessBilinear(
  Math.cos(theta) * radial, Math.sin(theta) * radial, 0, 0
);
assert.ok(sampled > 0.40 && sampled < 0.60, `bilinear sample should blend neighbouring coastal cells, got ${sampled}`);

// The polar texture is periodic. Reads immediately to either side of U=0/1
// must interpolate through the last and first columns instead of falling to zero.
const seamGrid = createCoastalGrid({ radius: 30, columns: 360, rows: 12 });
const seamRow = 5, seamRadius = seamGrid.innerRadius + seamRow * seamGrid.radialStep;
for (const rowIndex of [seamRow, seamRow + 1]) {
  seamGrid.wetness[seamGrid.index(rowIndex, 359)] = 200;
  seamGrid.wetness[seamGrid.index(rowIndex, 0)] = 210;
  seamGrid.wetness[seamGrid.index(rowIndex, 1)] = 220;
}
const sampleAtAngle = angle => seamGrid.sampleWetnessBilinear(
  Math.cos(angle) * seamRadius, Math.sin(angle) * seamRadius, 0, 0
);
const seamBefore = sampleAtAngle(Math.PI * 2 - 1e-6);
const seamAfter = sampleAtAngle(1e-6);
assert.ok(seamBefore > 0.78 && seamAfter > 0.78, "the angular seam must retain wet sand data");
assert.ok(Math.abs(seamBefore - seamAfter) < 0.01,
  `wetness must be continuous across the polar seam, got ${seamBefore} vs ${seamAfter}`);

const atlas = createFootprintAtlas({ size: 512, worldSize: 16 });
assert.ok(Math.abs(atlas.pixelSize - 0.03125) < 1e-12);
atlas.recenter(0, 0);
assert.equal(atlas.stamp(0, 0, 0, 0.9, 400), true);
assert.ok(atlas.sample(0, 0) > 0);
assert.equal(atlas.sampleTick(0, 0), 400);
// Footprints should taper at the heel, narrow through the arch and widen into toe pads.
assert.ok(atlas.sample(0.075, -0.20) > 0, "heel should be present");
assert.equal(atlas.sample(0.115, -0.20), 0, "heel edge should stay narrow");
assert.equal(atlas.sample(0.105, 0.0), 0, "the arch should be narrower than the forefoot");
assert.ok(atlas.sample(0.102, 0.19) > 0, "outer toe pad should be present");
const before = atlas.sample(0, 0);
const storage = atlas.values;
atlas.recenter(0.1, 0);
assert.equal(atlas.values, storage, "toroidal recenter must reuse the same backing array");
assert.ok(Math.abs(atlas.sample(0, 0) - before) < 0.02, "recenter must preserve the same world-space footprint");
assert.ok(atlas.activePixels() > 0);
assert.notEqual(atlas.ringOffsetX, 0);
atlas.eraseRect(0, 0, 0.35, 0.35);
assert.equal(atlas.sample(0, 0), 0);
assert.equal(atlas.activePixels(), 0);
atlas.stamp(0.2, 0.2, 0.3, 0.8, 800);
assert.ok(atlas.sample(0.2, 0.2) > 0);
assert.equal(typeof atlas.decay, "undefined", "atlas lifetime fade must not mutate/upload the texture each frame");
const atlasBytes = atlas.textureData();
assert.equal(atlasBytes.length, 512 * 512 * 4);
assert.equal(atlas.sampleTick(0.2, 0.2), 800);

const {
  closePolarMeshSeam
} = require("./nordic/beach-state.js");
{
  const rows = 3, segments = 8, cols = segments + 1, count = rows * cols;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  const uvs = new Float32Array(count * 2);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col <= segments; col++) {
      const v = row * cols + col;
      positions[v * 3] = Math.cos(col / segments * Math.PI * 2) * (4 + row);
      positions[v * 3 + 1] = row * .1;
      positions[v * 3 + 2] = Math.sin(col / segments * Math.PI * 2) * (4 + row);
      normals[v * 3] = col === segments ? .2 : .1;
      normals[v * 3 + 1] = 1;
      normals[v * 3 + 2] = 0;
      colors[v * 4] = col / segments;
      colors[v * 4 + 1] = .5;
      colors[v * 4 + 2] = .25;
      colors[v * 4 + 3] = 1;
      uvs[v * 2] = col / segments;
      uvs[v * 2 + 1] = row / (rows - 1);
    }
  }
  positions[(segments) * 3] += .15;
  const metrics = closePolarMeshSeam({positions,normals,colors,uvs,rows,segments,cols});
  assert.ok(metrics.maxPositionGapBeforeRepairMeters > .1, "test fixture must contain a measurable position seam");
  assert.ok(metrics.maxPositionGapMeters < .0001, "polar positions must close exactly");
  assert.ok(metrics.maxNormalDeltaBefore > 0, "test fixture must contain a normal seam");
  assert.ok(metrics.normalsContinuous, "polar endpoint normals must be identical after averaging");
  assert.equal(metrics.finitePositions, true);
  assert.equal(metrics.finiteNormals, true);
  for (let row = 0; row < rows; row++) {
    const first = row * cols, last = first + segments;
    for (let axis = 0; axis < 3; axis++) assert.equal(positions[last * 3 + axis], positions[first * 3 + axis]);
    for (let channel = 0; channel < 4; channel++) assert.equal(colors[last * 4 + channel], colors[first * 4 + channel]);
    assert.equal(normals[last * 3], normals[first * 3]);
    assert.equal(normals[last * 3 + 1], normals[first * 3 + 1]);
    assert.equal(normals[last * 3 + 2], normals[first * 3 + 2]);
    assert.equal(uvs[last * 2], 1, "periodic beach UV must preserve U=1 for WRAP_ADDRESSMODE");
  }
  closePolarMeshSeam({positions,normals,uvs,rows,segments,cols,copyUV:true});
  for (let row = 0; row < rows; row++) {
    const first = row * cols, last = first + segments;
    assert.equal(uvs[last * 2], uvs[first * 2], "world-periodic UVs may opt into endpoint copying");
  }
}

console.log("BeachState tests passed.");
