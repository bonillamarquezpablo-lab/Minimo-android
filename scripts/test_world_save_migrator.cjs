'use strict';
const assert=require('node:assert/strict');
const layout=require('./world-layout-config.js');
const migrator=require('./world-save-migrator.js');

const source={
 version:1,
 player:{x:135+12,z:14-5,yaw:1.2},
 checkpoint:{x:28+8,z:143+4},
 onShip:false,
 ship:{x:320,z:-210,yaw:.7,hp:90},
 ships:[{x:430,z:80,yaw:2,hp:40}],
 structures:{starterShelter:{built:true,x:12,z:-8}},
 islandInvasion:{targetIndex:2,ships:[{
  targetIndex:2,approachX:-132+11,approachZ:45+4,
  crew:[{targetIndex:2,x:-132+7,z:45-3,landed:true,alive:true}]
 }]}
};
const migrated=migrator.migrateCampaignSave(source,'base','expanded',layout);
assert.equal(migrated.changed,true);
assert.equal(migrated.data.worldProfile,'expanded');
assert.equal(migrated.sourceProfile,'base');
assert.equal(migrated.targetProfile,'expanded');
assert.equal(migrated.globalScale,1.6);
assert.deepEqual(source.player,{x:147,z:9,yaw:1.2},'The source save must not be mutated.');
assert.ok(Math.abs(migrated.data.player.x-(135*1.6+12*1.45))<1e-9);
assert.ok(Math.abs(migrated.data.player.z-(14*1.6-5*1.45))<1e-9);
assert.ok(Math.abs(migrated.data.ship.x-320*1.6)<1e-9);
assert.ok(Math.abs(migrated.data.ship.z+210*1.6)<1e-9);
assert.ok(Math.abs(migrated.data.structures.starterShelter.x-12*1.45)<1e-9);
assert.ok(Math.abs(migrated.data.structures.starterShelter.z+8*1.45)<1e-9);
assert.ok(Math.abs(migrated.data.islandInvasion.ships[0].approachX-(-132*1.6+11*1.45))<1e-9);
assert.ok(Math.abs(migrated.data.islandInvasion.ships[0].crew[0].z-(45*1.6-3*1.45))<1e-9);

const toBase=migrator.migrateCampaignSave(migrated.data,'expanded','base',layout);
assert.ok(Math.abs(toBase.data.player.x-source.player.x)<1e-9);
assert.ok(Math.abs(toBase.data.player.z-source.player.z)<1e-9);
assert.ok(Math.abs(toBase.data.ship.x-source.ship.x)<1e-9);
assert.equal(toBase.data.worldProfile,'base');

const idempotent=migrator.migrateCampaignSave(migrated.data,'expanded','expanded',layout);
assert.equal(idempotent.changed,false);
assert.equal(idempotent.data.worldProfile,'expanded');
assert.ok(Math.abs(idempotent.data.player.x-migrated.data.player.x)<1e-9);

console.log('WORLD SAVE MIGRATOR: PASS (land-relative coordinates, sea lanes, invasion crew, reversibility and idempotence).');
