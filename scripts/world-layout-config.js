(function(root,factory){
 "use strict";
 const api=factory();
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(root)root.ELSN_WORLD_LAYOUT=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
 "use strict";
 const SHORELINE_FACTOR=1.085;
 const BASE_ISLANDS=Object.freeze([
  Object.freeze({x:0,z:0,r:60,name:'Isla del Cuervo'}),
  Object.freeze({x:135,z:14,r:31,name:'Costa de Skall'}),
  Object.freeze({x:-132,z:45,r:33,name:'Isla de los Pinos'}),
  Object.freeze({x:28,z:143,r:33,name:'Bahía de Hrafn'}),
  Object.freeze({x:146,z:-132,r:25,name:'Islote del Hielo'}),
  Object.freeze({x:-145,z:-126,r:27,name:'Isla de las Cenizas'}),
  Object.freeze({x:286,z:154,r:33,name:'Cabo de Bruma'}),
  Object.freeze({x:-286,z:232,r:31,name:'Isla del Cuerno'}),
  Object.freeze({x:292,z:-264,r:36,name:'Costa de las Tormentas'}),
  Object.freeze({x:470,z:100,r:31,name:'Skjoldheim'}),
  Object.freeze({x:-470,z:-310,r:34,name:'Isla de los Juramentos'}),
  Object.freeze({x:60,z:465,r:34,name:'Isla del Altar'}),
  Object.freeze({x:-45,z:-465,r:32,name:'Cabo del Vigía'})
 ]);
 const PROFILES=Object.freeze({
  base:Object.freeze({spacingScale:1,islandRadiusScale:1,oceanWidth:1050,navigationMargin:70,minimumOceanBorder:15}),
  expanded:Object.freeze({spacingScale:1.6,islandRadiusScale:1.45,oceanWidth:1900,navigationMargin:70,minimumOceanBorder:60,requireNavigationContainment:true})
 });
 function createWorldLayout(profileName='base',overrides={}){
  const name=typeof profileName==='string'?profileName:'custom';
  const base=typeof profileName==='string'?PROFILES[profileName]:profileName;
  if(!base)throw new Error('Perfil territorial desconocido: '+String(profileName));
  const config={...base,...(overrides||{})};
  const spacingScale=Number(config.spacingScale),islandRadiusScale=Number(config.islandRadiusScale);
  const oceanWidth=Number(config.oceanWidth),navigationMargin=Number(config.navigationMargin);
  if(![spacingScale,islandRadiusScale,oceanWidth,navigationMargin].every(Number.isFinite)||
     spacingScale<=0||islandRadiusScale<=0||oceanWidth<=0||navigationMargin<0)
   throw new Error('La configuración territorial contiene dimensiones no válidas.');
  const islands=BASE_ISLANDS.map(island=>({
   x:island.x*spacingScale,z:island.z*spacingScale,
   r:island.r*islandRadiusScale,name:island.name
  }));
  let maxExtentX=0,maxExtentZ=0,minShorelineGap=Infinity;
  for(const island of islands){
   maxExtentX=Math.max(maxExtentX,Math.abs(island.x)+island.r*SHORELINE_FACTOR);
   maxExtentZ=Math.max(maxExtentZ,Math.abs(island.z)+island.r*SHORELINE_FACTOR);
  }
  for(let a=0;a<islands.length;a++)for(let b=a+1;b<islands.length;b++){
   const first=islands[a],second=islands[b],distance=Math.hypot(first.x-second.x,first.z-second.z);
   minShorelineGap=Math.min(minShorelineGap,distance-(first.r+second.r)*SHORELINE_FACTOR);
  }
  const oceanBorderMeters=oceanWidth*.5-Math.max(maxExtentX,maxExtentZ);
  const navigationBounds=oceanWidth*.5-navigationMargin;
  if(minShorelineGap<=0)throw new Error('El perfil territorial solapa las zonas de costa de dos islas.');
  if(oceanBorderMeters<Number(config.minimumOceanBorder||0))
   throw new Error('El océano no deja margen suficiente alrededor del archipiélago: '+oceanBorderMeters.toFixed(2)+' m.');
  const navigationContainsArchipelago=navigationBounds>Math.max(maxExtentX,maxExtentZ);
  if(config.requireNavigationContainment===true&&!navigationContainsArchipelago)
   throw new Error('El límite de navegación corta la envolvente costera de una isla.');
  return Object.freeze({
   name,spacingScale,islandRadiusScale,oceanWidth,navigationBounds,navigationContainsArchipelago,
   maxExtentX,maxExtentZ,oceanBorderMeters,minShorelineGap,
   islands:Object.freeze(islands.map(island=>Object.freeze(island)))
  });
 }
 return Object.freeze({createWorldLayout,PROFILES,SHORELINE_FACTOR,BASE_ISLANDS});
});
