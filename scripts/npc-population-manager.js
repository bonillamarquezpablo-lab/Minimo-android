(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.ELSN_NPC_POPULATION=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
 "use strict";
 const finite=value=>typeof value==="number"&&Number.isFinite(value);
 const hashText=value=>{let hash=2166136261;for(const char of String(value||"")){hash^=char.charCodeAt(0);hash=Math.imul(hash,16777619);}return hash>>>0;};
 const phaseFor=(id,zone,lane)=>((hashText(String(id)+"|"+String(zone)+"|"+String(lane))%1000003)/1000003);
 const DEFAULTS=Object.freeze({
  cellSize:48,
  nearRadius:44,
  middleRadius:132,
  farRadius:280,
  aiIntervalsMs:Object.freeze([0,120,420,1050])
 });
 function createPopulationManager(options={}){
  const cellSize=Math.max(8,Number(options.cellSize)||DEFAULTS.cellSize);
  const nearRadius=Math.max(1,Number(options.nearRadius)||DEFAULTS.nearRadius);
  const middleRadius=Math.max(nearRadius+1,Number(options.middleRadius)||DEFAULTS.middleRadius);
  const farRadius=Math.max(middleRadius+1,Number(options.farRadius)||DEFAULTS.farRadius);
  const aiIntervals=Array.isArray(options.aiIntervalsMs)&&options.aiIntervalsMs.length===4
   ?options.aiIntervalsMs.map(value=>Math.max(0,Number(value)||0))
   :DEFAULTS.aiIntervalsMs.slice();
  const resolvePosition=typeof options.getPosition==="function"?options.getPosition:entity=>{
   const root=entity&&((entity.parts&&entity.parts.root)||(entity.root&&entity.root.position?entity.root:null));
   const position=root&&root.position?root.position:(entity&&entity.position?entity.position:entity);
   return position&&finite(Number(position.x))&&finite(Number(position.z))
    ?{x:Number(position.x),z:Number(position.z)}:null;
  };
  const entities=new Map(),cells=new Map(),zones=new Map(),islands=new Map(),idUse=new Map();
  let focusX=0,focusZ=0,nextSequence=0;
  const counters={registered:0,unregistered:0,cellMoves:0,tracked:0,visualRuns:0,aiRuns:0,queries:0,queryCandidates:0,queryResultReuses:0,islandQueries:0,islandQueryCandidates:0,islandQueryResultReuses:0};
  const cellKey=(x,z)=>Math.floor(x/cellSize)+":"+Math.floor(z/cellSize);
  const tierAt=(x,z)=>{
   const dx=x-focusX,dz=z-focusZ,d2=dx*dx+dz*dz;
   if(d2<nearRadius*nearRadius)return 0;
   if(d2<middleRadius*middleRadius)return 1;
   if(d2<farRadius*farRadius)return 2;
   return 3;
  };
  function addToSetMap(map,key,entity){
   let set=map.get(key);if(!set){set=new Set();map.set(key,set);}set.add(entity);
  }
  function removeFromSetMap(map,key,entity){
   const set=map.get(key);if(!set)return;
   set.delete(entity);if(!set.size)map.delete(key);
  }
  function setIslandIndex(state,entity,nextIslandIndex){
   if(!Number.isInteger(nextIslandIndex)||nextIslandIndex===state.islandIndex)return;
   if(state.islandIndex>=0)removeFromSetMap(islands,state.islandIndex,entity);
   state.islandIndex=nextIslandIndex;
   if(state.islandIndex>=0)addToSetMap(islands,state.islandIndex,entity);
  }
  function uniqueId(entity,metadata){
   const raw=metadata.id||entity.id||(entity.parts&&entity.parts.name)||(entity.root&&entity.root.name)||entity.name;
   const base=String(raw||("npc-"+(++nextSequence)));
   const used=idUse.get(base)||0;idUse.set(base,used+1);
   return used?base+"#"+used:base;
  }
  function register(entity,metadata={}){
   if(!entity||typeof entity!=="object")return null;
   let state=entities.get(entity);
   if(state){
    if(metadata.kind)state.kind=String(metadata.kind);
    if(metadata.islandIndex!==undefined&&Number.isInteger(metadata.islandIndex))setIslandIndex(state,entity,metadata.islandIndex);
    if(metadata.zoneKey&&String(metadata.zoneKey)!==state.zoneKey){
     removeFromSetMap(zones,state.zoneKey,entity);
     state.zoneKey=String(metadata.zoneKey);
     addToSetMap(zones,state.zoneKey,entity);
    }
    return state;
   }
   const position=metadata.position||resolvePosition(entity)||{x:Number(metadata.x)||0,z:Number(metadata.z)||0};
   const x=finite(Number(metadata.x))?Number(metadata.x):Number(position.x)||0;
   const z=finite(Number(metadata.z))?Number(metadata.z):Number(position.z)||0;
   const islandIndex=Number.isInteger(metadata.islandIndex)?metadata.islandIndex:-1;
   const zoneKey=String(metadata.zoneKey||(islandIndex>=0?"island:"+islandIndex:"unassigned"));
   const id=uniqueId(entity,metadata),cell=cellKey(x,z),now=finite(Number(metadata.now))?Number(metadata.now):0;
   state={
    id,kind:String(metadata.kind||"npc"),islandIndex,zoneKey,
    x,z,cell,lastTrackedAt:now,tier:tierAt(x,z),tierChanges:0,
    schedules:new Map(),lastAiAt:null,trackedCount:0
   };
   entities.set(entity,state);addToSetMap(cells,cell,entity);addToSetMap(zones,zoneKey,entity);if(islandIndex>=0)addToSetMap(islands,islandIndex,entity);
   counters.registered++;
   return state;
  }
  function track(entity,x,z,now=0,metadata={}){
   if(!finite(Number(x))||!finite(Number(z)))return null;
   let state=entities.get(entity);
   if(!state)state=register(entity,{...metadata,x:Number(x),z:Number(z),now});
   if(!state)return null;
   if(metadata.kind)state.kind=String(metadata.kind);
   if(Number.isInteger(metadata.islandIndex))setIslandIndex(state,entity,metadata.islandIndex);
   if(metadata.zoneKey&&String(metadata.zoneKey)!==state.zoneKey){
    removeFromSetMap(zones,state.zoneKey,entity);state.zoneKey=String(metadata.zoneKey);addToSetMap(zones,state.zoneKey,entity);
   }
   const nextCell=cellKey(Number(x),Number(z));
   if(nextCell!==state.cell){
    removeFromSetMap(cells,state.cell,entity);addToSetMap(cells,nextCell,entity);
    state.cell=nextCell;counters.cellMoves++;
   }
   const previousTier=state.tier;
   state.x=Number(x);state.z=Number(z);state.lastTrackedAt=Number(now)||0;
   state.tier=tierAt(state.x,state.z);state.trackedCount++;counters.tracked++;
   if(state.tier!==previousTier){
    state.tierChanges++;
    if(state.tier===0){
     for(const schedule of state.schedules.values())schedule.nextAt=Number(now)||0;
    }else{
     for(const schedule of state.schedules.values())schedule.nextAt=null;
    }
   }
   return state;
  }
  function setFocus(x,z){
   if(!finite(Number(x))||!finite(Number(z)))return false;
   focusX=Number(x);focusZ=Number(z);return true;
  }
  function shouldRun(entity,lane,now,intervalMs,immediate=false){
   let state=entities.get(entity);
   if(!state){
    const p=resolvePosition(entity);if(!p)return true;
    state=register(entity,{x:p.x,z:p.z,now,kind:"npc"});
   }
   const current=Number(now)||0,interval=Math.max(0,Number(intervalMs)||0),name=String(lane||"default");
   let schedule=state.schedules.get(name);
   if(!schedule){
    schedule={intervalMs:-1,tier:-1,nextAt:null};state.schedules.set(name,schedule);
   }
   if(immediate){
    schedule.intervalMs=interval;schedule.tier=state.tier;schedule.nextAt=current+interval;
    if(name==="visual")counters.visualRuns++;if(name==="ai"||name==="remote-island-ai")counters.aiRuns++;
    return true;
   }
   if(schedule.intervalMs!==interval||schedule.tier!==state.tier||schedule.nextAt===null){
    schedule.intervalMs=interval;schedule.tier=state.tier;
    const phase=state.tier===0?0:phaseFor(state.id,state.zoneKey,name);
    schedule.nextAt=current+phase*interval;
   }
   if(interval<=0||current+0.001>=schedule.nextAt){
    schedule.nextAt=current+interval;
    if(name==="visual")counters.visualRuns++;if(name==="ai"||name==="remote-island-ai")counters.aiRuns++;
    return true;
   }
   return false;
  }
  function aiIntervalMs(entity){
   const state=entities.get(entity);return state?aiIntervals[state.tier]:aiIntervals[3];
  }
  function queryRadius(x,z,radius,filter={}){
   if(!finite(Number(x))||!finite(Number(z))||!finite(Number(radius))||Number(radius)<0)return [];
   counters.queries++;
   const cx0=Math.floor((Number(x)-radius)/cellSize),cx1=Math.floor((Number(x)+radius)/cellSize);
   const cz0=Math.floor((Number(z)-radius)/cellSize),cz1=Math.floor((Number(z)+radius)/cellSize);
   const options=typeof filter==="function"?null:(filter&&typeof filter==="object"?filter:{});
   const radiusSq=Number(radius)*Number(radius);
   const results=options&&Array.isArray(options.output)?options.output:[];
   if(options&&Array.isArray(options.output))counters.queryResultReuses++;
   results.length=0;
   const predicate=typeof filter==="function"?filter:options&&options.predicate;
   for(let cx=cx0;cx<=cx1;cx++)for(let cz=cz0;cz<=cz1;cz++){
    const bucket=cells.get(cx+":"+cz);if(!bucket)continue;
    for(const entity of bucket){
     // Cada entidad solo puede pertenecer a una celda; no hace falta crear un Set por consulta.
     const state=entities.get(entity);if(!state)continue;
     counters.queryCandidates++;
     if(options&&options.kind&&state.kind!==options.kind)continue;
     if(options&&Number.isInteger(options.islandIndex)&&state.islandIndex!==options.islandIndex)continue;
     if(options&&options.zoneKey&&state.zoneKey!==options.zoneKey)continue;
     const p=resolvePosition(entity),px=p?p.x:state.x,pz=p?p.z:state.z,dx=px-Number(x),dz=pz-Number(z);
     if(dx*dx+dz*dz>radiusSq)continue;
     if(predicate&&!predicate(entity,state))continue;
     results.push(entity);
    }
   }
   return results;
  }
  function queryIsland(islandIndex,filter={}){
   if(!Number.isInteger(islandIndex)||islandIndex<0)return [];
   counters.islandQueries++;
   const options=typeof filter==="function"?null:(filter&&typeof filter==="object"?filter:{});
   const results=options&&Array.isArray(options.output)?options.output:[];
   if(options&&Array.isArray(options.output))counters.islandQueryResultReuses++;
   results.length=0;
   const predicate=typeof filter==="function"?filter:options&&options.predicate;
   const bucket=islands.get(islandIndex);
   if(!bucket)return results;
   for(const entity of bucket){
    const state=entities.get(entity);if(!state)continue;
    counters.islandQueryCandidates++;
    if(options&&options.kind&&state.kind!==options.kind)continue;
    if(options&&options.zoneKey&&state.zoneKey!==options.zoneKey)continue;
    if(predicate&&!predicate(entity,state))continue;
    results.push(entity);
   }
   return results;
  }
  function unregister(entity){
   const state=entities.get(entity);if(!state)return false;
   removeFromSetMap(cells,state.cell,entity);removeFromSetMap(zones,state.zoneKey,entity);if(state.islandIndex>=0)removeFromSetMap(islands,state.islandIndex,entity);
   entities.delete(entity);counters.unregistered++;return true;
  }
  function getState(entity){
   const state=entities.get(entity);if(!state)return null;
   return {id:state.id,kind:state.kind,islandIndex:state.islandIndex,zoneKey:state.zoneKey,
    x:state.x,z:state.z,cell:state.cell,tier:state.tier,tierChanges:state.tierChanges,
    trackedCount:state.trackedCount,lastTrackedAt:state.lastTrackedAt};
  }
  function getSnapshot(){
   const byKind={},byTier=[0,0,0,0],byZone={};
   for(const state of entities.values()){
    byKind[state.kind]=(byKind[state.kind]||0)+1;
    byTier[state.tier]=(byTier[state.tier]||0)+1;
    byZone[state.zoneKey]=(byZone[state.zoneKey]||0)+1;
   }
   return {
    schema:"elsn-npc-population-v2",total:entities.size,cellCount:cells.size,zoneCount:zones.size,islandCount:islands.size,
    cellSizeMeters:cellSize,focus:{x:focusX,z:focusZ},byKind,byTier,byZone,counters:{...counters}
   };
  }
  return {
   register,track,setFocus,shouldRun,aiIntervalMs,queryRadius,queryIsland,unregister,getState,getSnapshot,
   has:entity=>entities.has(entity),
   get size(){return entities.size;}
  };
 }
 return Object.freeze({createPopulationManager,DEFAULTS});
});
