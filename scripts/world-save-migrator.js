(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.ELSN_WORLD_SAVE_MIGRATOR=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
 "use strict";
 const finite=value=>typeof value==="number"&&Number.isFinite(value);
 const PROFILE_NAMES=Object.freeze(["base","expanded"]);
 function cloneSave(data){
  if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("La partida guardada no tiene un objeto raíz válido.");
  return JSON.parse(JSON.stringify(data));
 }
 function nearestIslandIndex(point,layout,maxMultiplier=1.35){
  if(!point||!finite(Number(point.x))||!finite(Number(point.z)))return -1;
  let closest=-1,closestDistance=Infinity;
  for(let i=0;i<layout.islands.length;i++){
   const island=layout.islands[i],distance=Math.hypot(Number(point.x)-island.x,Number(point.z)-island.z);
   if(distance<closestDistance){closestDistance=distance;closest=i;}
  }
  if(closest<0)return -1;
  return closestDistance<=layout.islands[closest].r*maxMultiplier?closest:-1;
 }
 function mapPoint(point,sourceLayout,targetLayout,ratio,islandIndex=null,preferLand=false){
  if(!point||!finite(Number(point.x))||!finite(Number(point.z)))return false;
  const index=Number.isInteger(islandIndex)&&islandIndex>=0&&islandIndex<sourceLayout.islands.length
   ?islandIndex:(preferLand?nearestIslandIndex(point,sourceLayout):-1);
  const x=Number(point.x),z=Number(point.z);
  if(index>=0){
   const source=sourceLayout.islands[index],target=targetLayout.islands[index];
   const localScale=target.r/source.r;
   point.x=target.x+(x-source.x)*localScale;
   point.z=target.z+(z-source.z)*localScale;
   return true;
  }
  point.x=x*ratio;point.z=z*ratio;
  return true;
 }
 function migrateCampaignSave(input,sourceProfile,targetProfile,layoutApi){
  if(!layoutApi||typeof layoutApi.createWorldLayout!=="function")throw new Error("Falta el servicio de configuración territorial.");
  const sourceName=PROFILE_NAMES.includes(sourceProfile)?sourceProfile:"base";
  const targetName=PROFILE_NAMES.includes(targetProfile)?targetProfile:"base";
  const data=cloneSave(input);
  const sourceLayout=layoutApi.createWorldLayout(sourceName),targetLayout=layoutApi.createWorldLayout(targetName);
  const ratio=targetLayout.spacingScale/sourceLayout.spacingScale;
  const changed=sourceName!==targetName&&Math.abs(ratio-1)>1e-8;
  if(!changed){
   data.worldProfile=targetName;
   return {data,changed:false,sourceProfile:sourceName,targetProfile:targetName,globalScale:1,localIslandMigrations:0};
  }
  let localIslandMigrations=0;
  const map=(point,islandIndex=null,preferLand=false)=>{
   const moved=mapPoint(point,sourceLayout,targetLayout,ratio,islandIndex,preferLand);
   if(moved&&((Number.isInteger(islandIndex)&&islandIndex>=0)||preferLand&&nearestIslandIndex(point,targetLayout)>=0))
    localIslandMigrations++;
   return moved;
  };
  if(data.player)map(data.player,null,data.onShip!==true);
  if(data.checkpoint)map(data.checkpoint,null,true);
  // Boats and enemy drakkars move with sea lanes, rather than being squeezed
  // toward a shoreline merely because they happen to be near an island.
  if(data.ship)map(data.ship);
  if(Array.isArray(data.ships))for(const ship of data.ships)map(ship);
  const shelter=data.structures&&data.structures.starterShelter;
  if(shelter)map(shelter,0,false);
  const invasion=data.islandInvasion;
  if(invasion&&Array.isArray(invasion.ships)){
   const fallbackTarget=Number.isInteger(invasion.targetIndex)?invasion.targetIndex:-1;
   for(const ship of invasion.ships){
    if(!ship||typeof ship!=="object")continue;
    const target=Number.isInteger(ship.targetIndex)&&ship.targetIndex>=0?ship.targetIndex:fallbackTarget;
    if(finite(Number(ship.approachX))&&finite(Number(ship.approachZ))){
     const approach={x:Number(ship.approachX),z:Number(ship.approachZ)};
     map(approach,target>=0?target:null,target>=0);
     ship.approachX=approach.x;ship.approachZ=approach.z;
    }
    if(Array.isArray(ship.crew))for(const crew of ship.crew){
     if(!crew||typeof crew!=="object")continue;
     const crewTarget=Number.isInteger(crew.targetIndex)&&crew.targetIndex>=0?crew.targetIndex:target;
     map(crew,crewTarget>=0?crewTarget:null,crewTarget>=0);
    }
   }
  }
  data.worldProfile=targetName;
  data.worldProfileMigratedAt=Date.now();
  return {data,changed:true,sourceProfile:sourceName,targetProfile:targetName,
   globalScale:ratio,localIslandMigrations};
 }
 return Object.freeze({migrateCampaignSave,nearestIslandIndex});
});
