'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const population=require('./npc-population-manager.js');

assert.equal(typeof population.createPopulationManager,'function');
const gameSource=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');

const builderSource=fs.readFileSync(path.join(__dirname,'..','scripts','build_site.py'),'utf8');
const populationSource=fs.readFileSync(path.join(__dirname,'npc-population-manager.js'),'utf8');
const patrolSource=fs.readFileSync(path.join(__dirname,'explorer-patrol.mjs'),'utf8');
const startupSmokeSource=fs.readFileSync(path.join(__dirname,'player-startup-smoke.mjs'),'utf8');
for(const marker of ['enemySimulation: runtime.enemySimulation ?? null','enemySimulation: runtime.enemySimulation ?? null,','drawCallsCumulativeRaw: runtime.drawCallsCumulativeRaw ?? null']) {
 assert.ok(patrolSource.includes(marker),'13-island patrol report must retain regional NPC and draw-call telemetry: '+marker);
}
assert.ok(startupSmokeSource.includes('enemySimulation: runtime.enemySimulation ?? null') && startupSmokeSource.includes('drawCallsCumulativeRaw: runtime.drawCallsCumulativeRaw ?? null'),
 'The 20-second runtime performance report must preserve regional NPC and draw-call telemetry.');
for(const marker of [
 'queryIsland(islandIndex,filter={})',
 'islands=new Map()',
 'islandQueryResultReuses',
 'function setIslandIndex(state,entity,nextIslandIndex)',
]) {
 assert.ok(populationSource.includes(marker),'NPC manager must maintain a direct index for every island: '+marker);
}
for(const marker of [
 'enemy_roster_marker = "const enemies=[...villages.flatMap(q=>q.guards)];"',
 "npcPopulationManager.queryIsland(islandIndex,{kind:'enemy',output:enemySimulationIslandScratch})",
 'refreshEnemySimulationRosters(enemyPlayerIslandIndex,npcAiNow);',
 'serviceRemoteEnemySimulation(npcAiNow);',
 'for(const e of enemySimulationActiveRoster){',
 'const ENEMY_SIMULATION_ROSTER_REFRESH_MS=360;',
 'const ENEMY_SIMULATION_REMOTE_BATCH_SIZE=isConstrainedMobile?4:8;',
 'enemySimulation:typeof window.__ELSN_ENEMY_SIMULATION_DIAGNOSTICS__',
]) {
 assert.ok(builderSource.includes(marker),'Release builder must preserve the indexed regional enemy simulation path: '+marker);
}

const visualDueStart=gameSource.indexOf('function worldEntityVisualDue(');
const visualDueEnd=gameSource.indexOf('function updateManagedWorldShadowCasters()',visualDueStart);
const visualDueSource=visualDueStart>=0&&visualDueEnd>visualDueStart?gameSource.slice(visualDueStart,visualDueEnd):'';
assert.ok(visualDueSource.includes('if(npcPopulationManager&&entity.parts?.root===root)'),
 'The NPC population scheduler must only index character entities, never trees or arbitrary world meshes.');
const rosterStart=gameSource.indexOf('function syncNpcPopulationRosters(');
const rosterEnd=gameSource.indexOf('window.__ELSN_NPC_POPULATION_SNAPSHOT__',rosterStart);
const rosterSource=rosterStart>=0&&rosterEnd>rosterStart?gameSource.slice(rosterStart,rosterEnd):'';
for(const marker of ["registerRoster(enemies,'enemy')","registerRoster(ambientPeople,'civilian')","registerRoster(companions,'ally')","registerRoster(campGuards,'ally')"]) {
 assert.ok(rosterSource.includes(marker),'NPC spatial index must retain character roster: '+marker);
}
assert.doesNotMatch(rosterSource,/registerRoster\(ambient(?:Fauna|Birds)/,
 'Wildlife and gulls must not pollute the character population index.');
const companionQueryStart=gameSource.indexOf('const nearbyEnemyCandidates=npcPopulationManager');
const companionQueryEnd=gameSource.indexOf('if(foe&&ally.followCooldown<=0)',companionQueryStart);
const companionQuerySource=companionQueryStart>=0&&companionQueryEnd>companionQueryStart?gameSource.slice(companionQueryStart,companionQueryEnd):'';
assert.ok(companionQuerySource.includes("queryRadius(allyPosition.x,allyPosition.z,4,{kind:'enemy',output:npcEnemyQueryScratch})") &&
 companionQuerySource.includes('distanceSquared<foeDistanceSquared') &&
 companionQuerySource.includes('foeDistanceSquared=16'),
 'Companions must use a reusable 4 m spatial query while preserving the strict melee radius.');
const islandCacheStart=gameSource.indexOf('function npcCurrentIslandIndex(');
const islandCacheEnd=gameSource.indexOf('function npcPopulationMetadata(',islandCacheStart);
const islandCacheSource=islandCacheStart>=0&&islandCacheEnd>islandCacheStart?gameSource.slice(islandCacheStart,islandCacheEnd):'';
assert.ok(islandCacheSource.includes('npcIslandCache.get(entity)') &&
 islandCacheSource.includes('island.r*.975') &&
 islandCacheSource.includes('landIslandIndex(x,z)') &&
 islandCacheSource.includes('npcIslandCacheHits++') &&
 islandCacheSource.includes('npcIslandCacheMisses++'),
 'NPC island ownership must be cached while the actor remains inside the same island, with a precise boundary recheck.');
const enemyAiStart=gameSource.indexOf('worldUpdatePhase=\'enemy AI and combat\'');
const enemyAiEnd=gameSource.indexOf('worldUpdatePhase=\'ambient NPCs, guards and companions\'',enemyAiStart);
const enemyAiSource=enemyAiStart>=0&&enemyAiEnd>enemyAiStart?gameSource.slice(enemyAiStart,enemyAiEnd):'';
assert.ok(enemyAiSource.includes('npcCurrentIslandIndex(e,root.position.x,root.position.z)') &&
 enemyAiSource.includes("trackNpcPopulation(e,root.position.x,root.position.z,npcAiNow,'enemy',enemyIslandIndex)") &&
 !enemyAiSource.includes('landIslandIndex(root.position.x,root.position.z)'),
 'Enemy AI and the NPC index must share one island lookup instead of scanning the 13-island layout twice.');
assert.doesNotMatch(companionQuerySource,/for\(const enemy of enemies\)/,
 'Companion combat must not rescan the complete enemy roster for every ally.');

assert.ok(gameSource.includes('const homeVillage=villages.find(village=>village.index===npc.villageIndex)||null;'),
 'Civilian NPCs must resolve their own village before choosing social behaviour.');
assert.ok(gameSource.includes('claimed:!!homeVillage?.claimed'),
 'Claimed village residents must receive the real ownership state so social routines can activate.');
const manager=population.createPopulationManager({
 cellSize:16,nearRadius:10,middleRadius:30,farRadius:60
});
manager.setFocus(0,0);
const near={id:'guard-near',position:{x:2,z:3}};
const mid={id:'villager-mid',position:{x:20,z:0}};
const far={id:'guard-far',position:{x:80,z:0}};
manager.register(near,{kind:'enemy',islandIndex:0,zoneKey:'island:0:garrison',now:0});
manager.register(mid,{kind:'civilian',islandIndex:1,zoneKey:'island:1:village',now:0});
manager.register(far,{kind:'enemy',islandIndex:12,zoneKey:'island:12:garrison',now:0});
assert.equal(manager.getState(near).tier,0);
assert.equal(manager.getState(mid).tier,1);
assert.equal(manager.getState(far).tier,3);
assert.deepEqual(manager.queryIsland(0,{kind:'enemy'}),[near]);
assert.deepEqual(manager.queryIsland(1,{kind:'civilian'}),[mid]);
assert.deepEqual(manager.queryIsland(12,{kind:'enemy'}),[far]);
assert.deepEqual(manager.queryRadius(0,0,8,{kind:'enemy'}),[near]);
assert.deepEqual(manager.queryRadius(20,0,10,{islandIndex:1}),[mid]);

far.position.x=24;
manager.track(far,24,0,25,{kind:'enemy',islandIndex:1,zoneKey:'island:1:garrison'});
assert.equal(manager.getState(far).cell,manager.getState(mid).cell);
assert.deepEqual(manager.queryRadius(24,0,1,{kind:'enemy'}),[far]);
assert.deepEqual(manager.queryIsland(12,{kind:'enemy'}),[],'Moving an actor must remove it from its previous island index.');
assert.deepEqual(manager.queryIsland(1,{kind:'enemy'}),[far],'Moving an actor must insert it in the new island index.');
const reusableIslandQuery=['stale-island-member'];
const islandQueryReturn=manager.queryIsland(1,{kind:'enemy',output:reusableIslandQuery});
assert.equal(islandQueryReturn,reusableIslandQuery,'Island queries must reuse the caller-owned roster buffer.');
assert.deepEqual(reusableIslandQuery,[far]);

const stagger=population.createPopulationManager({
 cellSize:32,nearRadius:8,middleRadius:40,farRadius:90
});
stagger.setFocus(0,0);
const agents=Array.from({length:120},(_,i)=>({id:'resident-'+i,position:{x:18,z:0}}));
agents.forEach((agent,i)=>stagger.register(agent,{id:agent.id,kind:'civilian',islandIndex:i%13,zoneKey:'island:'+(i%13),now:0}));
const dueByFrame=[];
for(let time=0;time<=110;time+=10){
 let due=0;
 for(const agent of agents){if(stagger.shouldRun(agent,'visual',time,100))due++;}
 dueByFrame.push(due);
}
assert.ok(dueByFrame.some(count=>count>0),'The scheduler must execute visual updates.');
assert.ok(Math.max(...dueByFrame)<50,'The initial visual work must be distributed instead of released in one burst.');
assert.ok(dueByFrame.reduce((sum,count)=>sum+count,0)>=agents.length,'Every resident must receive an initial visual update without starvation.');
assert.equal(stagger.queryRadius(18,0,2).length,agents.length);
const reusableQueryResults=['stale-result'];
const reusableQueryReturn=stagger.queryRadius(18,0,2,{kind:'civilian',output:reusableQueryResults});
assert.equal(reusableQueryReturn,reusableQueryResults,'Spatial queries must reuse the caller-owned candidate buffer.');
assert.equal(reusableQueryResults.length,agents.length,'A reused buffer must be fully repopulated.');
const emptyQueryReturn=stagger.queryRadius(18,0,2,{kind:'bird',output:reusableQueryResults});
assert.equal(emptyQueryReturn,reusableQueryResults);
assert.equal(reusableQueryResults.length,0,'A reused buffer must be cleared even when no candidates match.');
assert.equal(stagger.getSnapshot().counters.queryResultReuses,2,'Buffer reuse must be visible in spatial-query telemetry.');
assert.equal(stagger.getSnapshot().zoneCount,13);
const islandRosterScratch=[];
assert.equal(stagger.queryIsland(0,{kind:'civilian',output:islandRosterScratch}),islandRosterScratch);
assert.equal(islandRosterScratch.length,Math.ceil(agents.length/13),'Island ownership queries must return only the selected island roster.');
assert.equal(stagger.getSnapshot().islandCount,13,'The island index must retain all represented islands.');
assert.equal(stagger.getSnapshot().counters.islandQueryResultReuses,1,'Reusable island queries must be visible in telemetry.');
stagger.setFocus(18,0);
stagger.track(agents[0],18,0,200);
const immediate=stagger.shouldRun(agents[0],'ai',200,0);
assert.equal(immediate,true,'Near or zero-interval logic must remain immediately available.');
assert.equal(stagger.aiIntervalMs(agents[0]),0);
assert.equal(stagger.getSnapshot().counters.aiRuns,1,'AI telemetry must count due near-tier updates.');
assert.equal(stagger.shouldRun(agents[0],'remote-island-ai',210,50),true);
assert.equal(stagger.getSnapshot().counters.aiRuns,2,'Remote-island simulation must be included in AI telemetry.');
assert.equal(stagger.unregister(agents[0]),true);
assert.equal(stagger.has(agents[0]),false);
console.log('NPC POPULATION MANAGER: PASS (island index, regional rosters, spatial queries, cell reindexing and staggered scheduling).');
