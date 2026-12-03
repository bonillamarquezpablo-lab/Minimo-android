'use strict';
const assert=require('node:assert/strict');
const worldLayout=require('./world-layout-config.js');

const base=worldLayout.createWorldLayout('base');
assert.equal(base.islands.length,13);
assert.equal(base.oceanWidth,1050);
assert.equal(base.navigationBounds,455);
assert.equal(base.islands[9].x,470);
assert.equal(base.islands[12].z,-465);

const expanded=worldLayout.createWorldLayout('expanded');
assert.equal(expanded.islands.length,13);
assert.equal(expanded.spacingScale,1.6);
assert.equal(expanded.islandRadiusScale,1.45);
assert.equal(expanded.oceanWidth,1900);
assert.equal(expanded.navigationBounds,880);
assert.ok(expanded.islands[9].x>base.islands[9].x);
assert.ok(expanded.islands[0].r>base.islands[0].r);
assert.ok(expanded.minShorelineGap>base.minShorelineGap,'Expanded islands must preserve and widen navigable sea channels.');
assert.ok(expanded.oceanBorderMeters>base.oceanBorderMeters,'The expanded ocean must preserve a safety margin beyond every shoreline.');
assert.ok(expanded.maxExtentX<expanded.navigationBounds&&expanded.maxExtentZ<expanded.navigationBounds,'Navigation bounds must contain the entire expanded archipelago.');
assert.throws(()=>worldLayout.createWorldLayout('expanded',{oceanWidth:1500}),/margen suficiente|corta la envolvente/);
assert.throws(()=>worldLayout.createWorldLayout('unknown'),/desconocido/);
console.log('WORLD LAYOUT CONFIG: PASS (13 islands, base/expanded profiles, sea channels and ocean/navigation margins).');
