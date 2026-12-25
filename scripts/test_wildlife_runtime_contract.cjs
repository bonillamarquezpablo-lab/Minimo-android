'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
const validator=fs.readFileSync('scripts/validate_release.py','utf8');
const html=fs.readFileSync('index.html','utf8');
const worldInspection=fs.readFileSync('scripts/nordic/world-inspection.js','utf8');
const worldInspectionCore=fs.readFileSync('scripts/phase2-world-inspection-core.mjs','utf8');
for(const marker of [
  "if(wildlifeSpawnSpecs.length!==3)",
  "async function inspectGLBContainer(blob)",
  "async function waitForAnimalTextures(meshes,kind,timeoutMs=30000",
  "const beforeMeshes=new Set(scene.meshes||[])",
  "beforeNodes=new Set(scene.transformNodes||[])",
  "beforeSkeletons=new Set(scene.skeletons||[])",
  "sourceJson.skins",
  "sourceJson.animations",
  "const textureReadiness=await waitForAnimalTextures(meshes,kind)",
  "partialGroups=Array.from(scene.animationGroups||[]).filter(group=>!beforeGroups.has(group))",
  "partialMeshes=Array.from(scene.meshes||[]).filter(mesh=>!beforeMeshes.has(mesh))",
  "partialNodes=Array.from(scene.transformNodes||[]).filter(node=>!beforeNodes.has(node))",
  "partialSkeletons=Array.from(scene.skeletons||[]).filter(skeleton=>!beforeSkeletons.has(skeleton))",
  "window.__ELSN_WILDLIFE_DIAGNOSTICS__",
  "wildlifeReadinessRecords=[]",
  "const rigs=ambientFauna.map(animal=>({",
  "skinningMode:animal.skinningMode||'unknown'",
  "playingGroups:(animal.groups||[]).filter(group=>group&&group.isPlaying).length",
  "readiness:wildlifeReadinessRecords.slice()",
  "wildlifeReadinessRecords.push({kind:spec.kind,state:'ready'",
  "loadWildlifeModelsOnce().catch(error=>",
  "complete:ambientFauna.length===wildlifeSpawnSpecs.length",
  "if(animal.captureWalkTest===true){",
  "const step=Math.max(.0005,speed*frameDt);",
  "for(const offset of wildlifeSteeringOffsets){",
  "if(!canWildlifeMoveForAnimal(animal,nx,nz))continue;",
  "animal._wildlifeLastMoveAccepted=true;",
  "selectedHeading=candidateHeading;break;",
  "animal._wildlifeVelocityX=Math.sin(heading)*speed;animal._wildlifeVelocityZ=Math.cos(heading)*speed;",
 ]) assert.ok(builder.includes(marker),'Builder is missing animal-integrity requirement: '+marker);
assert.ok(html.includes("animal._wildlifeNextDecisionAt=0;animal._wildlifeLastDecisionAt=elapsed") &&
  html.includes("animal._wildlifeVelocityX=0;animal._wildlifeVelocityZ=0;"),
  "The read-only capture control must start on the next AI tick and clear residual root velocity when restoring the actor.");
assert.ok(builder.includes('def bake_procedural_animal_vertex_colors(path: Path, label: str) -> int:') &&
  builder.includes('primitive.setdefault("attributes", {})["COLOR_0"] = accessor_index') &&
  builder.includes('coat.get("algorithm") != ASSET_CACHE_TRANSFORM_VERSION') &&
  builder.includes('coverage < 0.90'),
  'Every terrestrial animal must ship with a valid, sufficiently complete vertex-colour coat stream; a technically loaded but flat unshaded GLB must fail release validation.');
assert.match(html,/WILDLIFE_MODEL_DEFS=\{deer:/);
assert.match(html,/file:'Deer\.glb'/);
assert.match(html,/file:'Wolf\.glb'/);
assert.match(html,/file:'Stag\.glb'/);
assert.match(html,/function updateWildlife\(dt\)/);
const faunaStart=html.indexOf('const startOptionalFauna=async()=>{');
const gullLoad=html.indexOf('await loadRiggedCoastalGulls()',faunaStart);
const faunaLoad=html.indexOf('const loaded=await loadWildlifeModels();',faunaStart);
assert.ok(faunaStart>=0&&gullLoad>faunaStart&&faunaLoad>gullLoad&&html.slice(faunaStart,faunaLoad).includes('prepareWildlifeSpawnSpecsNearPlayer()'), 'The five-gull flock must be prioritized before terrestrial GLB imports so slow quadruped imports cannot starve the flock acceptance gate.');
assert.ok(html.includes('prepareWildlifeSpawnSpecsNearPlayer') && html.includes('spawn-points-ready'), 'Wildlife must be placed near the active player with an explicit placement trace.');
for(const marker of ['visualIntegrity','playingAnimationGroups','textureReadiness','maxExtentMeters','result.meshes'])assert.ok(worldInspection.includes(marker),'Inspector per-animal capture is missing '+marker);
assert.ok(worldInspection.includes('function skinnedVertexWorldBounds(mesh)') &&
  worldInspection.includes("'skinned-vertex-world'") &&
  worldInspection.includes("const positions = safeCall(() => typeof mesh.setPositionsForCPUSkinning === 'function'") &&
  worldInspection.includes('setPositionsForCPUSkinning()') &&
  worldInspection.includes('skeleton.getTransformMatrices(mesh)') &&
  worldInspection.includes('skinIndices && skinWeights') &&
  !worldInspection.includes('mesh.refreshBoundingInfo(true)'),
  'The inspector must use Babylon\'s original CPU-skinning source positions before applying current bone matrices.');
assert.ok(html.includes('function skinnedVertexWorldBounds(mesh)') &&
  html.includes('mesh.setPositionsForCPUSkinning()') &&
  html.includes('skeleton.getTransformMatrices(mesh)'),
  'Production fauna bounds must use Babylon\'s original CPU-skinning source positions before applying current bone matrices.');
const wildlifeImporter=html.slice(html.indexOf(' async function instantiateWildlifeAnimal('),html.indexOf(' let wildlifeModelsLoadPromise=null;'));
const wildlifeMovementStart=html.indexOf('function updateWildlife(dt){');
const wildlifeMovementEnd=html.indexOf('// 0.6.195:',wildlifeMovementStart);
const wildlifeMovement=wildlifeMovementStart>=0&&wildlifeMovementEnd>wildlifeMovementStart?html.slice(wildlifeMovementStart,wildlifeMovementEnd):'';
assert.ok(wildlifeMovement.includes('canWildlifeMoveForAnimal(animal,nx,nz)') &&
  !wildlifeMovement.includes('canWildlifeMove(nx,nz,animal.collisionRadius)'),
  'Live wildlife movement must ignore its own collider while retaining world, terrain, tree, rock and other-animal collision checks.');
assert.ok(html.includes('wildlifeMoveIgnoreActor=animal||null') &&
  html.includes('finally{wildlifeMoveIgnoreActor=previousIgnore;}'),
  'The per-animal collision ignore must be scoped to one movement check and restored immediately.');
assert.ok(wildlifeImporter.includes('const skinnedRigAncestors=new Set();') &&
  wildlifeImporter.includes("node.__elsnSpatialDynamicReason='skinned-rig-ancestor';") &&
  wildlifeImporter.includes('node.unfreezeWorldMatrix?.();') &&
  builder.includes("if(node.__elsnSpatialDynamicReason==='skinned-rig-ancestor')return 'skinned-rig-ancestor';"),
  'Empty GLB mesh ancestors of skinned wildlife must remain dynamic and unfrozen; freezing __root__ matrices makes animal pivots move while rendered meshes remain at spawn.');
assert.ok(html.includes('sourceDimensions:animal.dimensions') && html.includes('dimensions:animal.renderedDimensions||null') && html.includes('expectedHeightMeters:animal.expectedHeightMeters||null') && html.includes('normalizationScale:animal.normalizationScale||null'), 'Wildlife health reports must distinguish raw GLB bounds from final biological dimensions after normalization.');
assert.ok(html.includes('function normalizeActorScaleFromWorldBounds(actor,meshes,expectedHeight)') &&
  html.includes('const correction=expectedHeight/measured;') &&
  html.includes('actor.scaling.scaleInPlace(correction)') &&
  (wildlifeImporter.match(/boundsForMeshes\(meshes\)/g)||[]).length===1 &&
  wildlifeImporter.includes('const scale=expectedHeight/sourceBounds.height') &&
  wildlifeImporter.includes('const groundOffset=-sourceBounds.min.y*scale+.015'),
  'Wildlife scale and ground placement must use one validated rig-bounds scan, without repeated full-mesh CPU measurements.');
const boundsStart=html.indexOf(' function normalizeActorScaleFromWorldBounds(actor,meshes,expectedHeight){');
const boundsEnd=html.indexOf('function makeHeldEnemySword',boundsStart);
assert.ok(boundsStart>=0&&boundsEnd>boundsStart,'Production wildlife bounds functions must be available for deterministic scale regression.');
class Vec3 { constructor(x,y,z){this.x=x;this.y=y;this.z=z;} clone(){return new Vec3(this.x,this.y,this.z);} }
const VertexBuffer={PositionKind:'position',MatricesIndicesKind:'matricesIndices',MatricesWeightsKind:'matricesWeights',
 MatricesIndicesExtraKind:'matricesIndicesExtra',MatricesWeightsExtraKind:'matricesWeightsExtra'};
const boundsSandbox={B:{Vector3:Vec3,VertexBuffer},scene:{incrementRenderId(){}},mesh:null};
const corners=[];for(const x of [-.5,.5])for(const y of [0,1])for(const z of [-.4,.4])corners.push(x,y,z);
const jointIndices=Array.from({length:8*4},(_,i)=>0),jointWeights=Array.from({length:8*4},(_,i)=>i%4===0?1:0);
const boneMatrix=[.8,0,0,0,0,1.42,0,0,0,0,.9,0,0,0,0,1];
const regressionBox={minimum:{x:-.01,y:-.01,z:-.01},maximum:{x:.01,y:.015,z:.01},
 minimumWorld:{x:-80,y:-2,z:-30},maximumWorld:{x:80,y:142,z:30}};
let originalPositionsRequested=false;
boundsSandbox.mesh={skeleton:{name:'DeerRig',prepare(){},getTransformMatrices(){return boneMatrix;}},
 numBoneInfluencers:4,computeWorldMatrix(){},
 setPositionsForCPUSkinning(){originalPositionsRequested=true;return corners;},
 getVerticesData(kind){if(kind==='position')return new Array(24).fill(.001);if(kind==='matricesIndices')return jointIndices;if(kind==='matricesWeights')return jointWeights;return null;},
 refreshBoundingInfo(){throw new Error('CPU skeleton refresh must not be used for anatomical bounds.');},
 getWorldMatrix(){return {m:[1,0,0,0,0,1,0,0,0,0,1,0,12,1.25,-3,1]};},
 getBoundingInfo(){return {boundingBox:regressionBox};}};
vm.runInNewContext(html.slice(boundsStart,boundsEnd)+String.fromCharCode(10)+'this.__measured=boundsForMeshes([mesh]);',boundsSandbox);
assert.equal(originalPositionsRequested,true,'Bounds must use Babylon\'s dedicated API for original vertices on the software-skinning path.');
assert.equal(Number(boundsSandbox.__measured.height.toFixed(3)),1.42,'The CPU and GPU path must apply the current bone transform exactly once.');
assert.equal(Number(boundsSandbox.__measured.width.toFixed(3)),.8);
assert.equal(Number(boundsSandbox.__measured.depth.toFixed(3)),.72);
const invalidZeroWeights=[...jointWeights];invalidZeroWeights.splice(0,4,0,0,0,0);
const malformedZeroWeightSandbox={...boundsSandbox,mesh:{...boundsSandbox.mesh,getVerticesData(kind){
 if(kind==='position')return new Array(24).fill(.001);
 if(kind==='matricesIndices')return jointIndices;
 if(kind==='matricesWeights')return invalidZeroWeights;
 return null;
}}};
assert.throws(()=>vm.runInNewContext(html.slice(boundsStart,boundsEnd)+String.fromCharCode(10)+'this.__measured=boundsForMeshes([mesh]);',malformedZeroWeightSandbox),/no tiene ninguna influencia ósea válida/,'A skinned vertex with no bone weights must not be silently omitted from anatomical bounds.');
const nonUnitWeights=jointWeights.map(weight=>weight*.5);
const malformedSumSandbox={...boundsSandbox,mesh:{...boundsSandbox.mesh,getVerticesData(kind){
 if(kind==='position')return new Array(24).fill(.001);
 if(kind==='matricesIndices')return jointIndices;
 if(kind==='matricesWeights')return nonUnitWeights;
 return null;
}}};
assert.throws(()=>vm.runInNewContext(html.slice(boundsStart,boundsEnd)+String.fromCharCode(10)+'this.__measured=boundsForMeshes([mesh]);',malformedSumSandbox),/La suma de pesos óseos .* no es 1/,'Non-normalized bone weights must not be hidden by dividing the vertex position by their sum.');
assert.equal(Number(boundsSandbox.__measured.min.y.toFixed(3)),1.25);
const emptySkinnedNode={name:'SkinRootWithoutGeometry',skeleton:{name:'Rig'},numBoneInfluencers:4,
 setPositionsForCPUSkinning(){return null;},getVerticesData(){return null;},getBoundingInfo(){return {boundingBox:null};}};
const emptyNodeSandbox={B:{Vector3:Vec3,VertexBuffer},scene:{incrementRenderId(){}},mesh:boundsSandbox.mesh,emptyNode:emptySkinnedNode};
vm.runInNewContext(html.slice(boundsStart,boundsEnd)+String.fromCharCode(10)+'this.__withEmpty=boundsForMeshes([mesh,emptyNode]);',emptyNodeSandbox);
assert.equal(Number(emptyNodeSandbox.__withEmpty.height.toFixed(3)),1.42,
 'Empty glTF skeleton attachment nodes must be ignored without aborting valid mesh bounds.');
const dynamicActor={
 scaling:{x:1,y:1,z:1,scaleInPlace(factor){this.x*=factor;this.y*=factor;this.z*=factor;},asArray(){return [this.x,this.y,this.z];}},
 computeWorldMatrix(){}
};
const dynamicBox={minimum:{x:-.5,y:0,z:-.4},maximum:{x:.5,y:1,z:.4},
 minimumWorld:{x:-50,y:-10,z:-30},maximumWorld:{x:50,y:90,z:30}};
const dynamicCorners=[];for(const x of [0,1])for(const y of [0,1])for(const z of [0,1])dynamicCorners.push(x,y,z);
const dynamicIndices=Array.from({length:8*4},()=>0),dynamicWeights=Array.from({length:8*4},(_,i)=>i%4===0?1:0);
const dynamicMesh={
 parent:dynamicActor,skeleton:{name:'DynamicRig',prepare(){},getTransformMatrices(){return [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];}},numBoneInfluencers:4,computeWorldMatrix(){},
 setPositionsForCPUSkinning(){return dynamicCorners;},
 getVerticesData(kind){return kind==='position'?new Array(24).fill(0):kind==='matricesIndices'?dynamicIndices:kind==='matricesWeights'?dynamicWeights:null;},
 getWorldMatrix(){return {m:[dynamicActor.scaling.x,0,0,0,0,dynamicActor.scaling.y,0,0,0,0,dynamicActor.scaling.z,0,0,0,0,1]};},
 refreshBoundingInfo(){throw new Error('CPU skeleton refresh must not be used for anatomical bounds.');},
 getBoundingInfo(){return {boundingBox:dynamicBox};}
};
const fittingSandbox={B:{Vector3:Vec3},scene:{incrementRenderId(){}},mesh:null,actor:dynamicActor,meshes:[dynamicMesh]};
vm.runInNewContext(html.slice(boundsStart,boundsEnd)+String.fromCharCode(10)+
 'this.__fit=normalizeActorScaleFromWorldBounds(actor,meshes,1.42);',fittingSandbox);
assert.equal(Number(fittingSandbox.__fit.factor.toFixed(3)),1.42);
assert.equal(Number(fittingSandbox.__fit.bounds.height.toFixed(3)),1.42);
assert.equal(Number(dynamicActor.scaling.y.toFixed(3)),1.42);
const unskinnedSandbox={B:{Vector3:Vec3,VertexBuffer},scene:{incrementRenderId(){}},mesh:{
  // Vegetation can carry Babylon skeleton metadata / influence count without actual skin buffers.
  skeleton:{name:'DecorationMetadataOnly'},numBoneInfluencers:4,getVerticesData(){return null;},
  computeWorldMatrix(){},getBoundingInfo(){return {boundingBox:{minimum:{x:0,y:0,z:0},maximum:{x:1,y:1,z:1},
    minimumWorld:{x:2,y:3,z:4},maximumWorld:{x:4,y:6,z:8}}};}
}};
vm.runInNewContext(html.slice(boundsStart,boundsEnd)+String.fromCharCode(10)+'this.__measured=boundsForMeshes([mesh]);',unskinnedSandbox);
assert.equal(unskinnedSandbox.__measured.width,2,'Unskinned meshes must retain Babylon native world bounds.');
assert.equal(unskinnedSandbox.__measured.height,3);
assert.ok(html.includes('skinIndices&&skinWeights'),
 'Meshes require real bone attribute buffers before using the skinning bounds path.');
assert.ok(html.includes('for(let parent=mesh&&mesh.parent;parent;parent=parent.parent)ancestors.unshift(parent)') &&
  worldInspection.includes('for (let parent = mesh && mesh.parent; parent; parent = parent.parent) ancestors.unshift(parent)'),
  'Runtime and inspection bounds must refresh every ancestor matrix before measuring skinned children.');
assert.ok(!html.slice(boundsStart,boundsEnd).includes('mesh.refreshBoundingInfo(true)'),
  'The wildlife bounds helper must not reapply CPU skeletal deformation.');
assert.ok(html.includes("root.setParent(actor,true,true)") &&
  (wildlifeImporter.match(/boundsForMeshes\(meshes\)/g)||[]).length===1 &&
  wildlifeImporter.includes("const scale=expectedHeight/sourceBounds.height") &&
  wildlifeImporter.includes("const groundOffset=-sourceBounds.min.y*scale+.015") &&
  wildlifeImporter.includes("renderedDimensions:{width:Number(finalBounds.width.toFixed(3))"),
  'Wildlife import must preserve the GLB hierarchy and derive biological scale and ground placement from one measured rig envelope.');
for(const marker of ['wildlife-species-missing','wildlife-animation-not-playing','wildlife-animation-clips-missing','wildlife-textures-not-ready'])assert.ok(worldInspectionCore.includes(marker),'Wildlife analysis is missing '+marker);
assert.match(html,/const animalCount=isPerformanceMode\?0:\(idx===0\?3:0\);/);
assert.ok(builder.includes('wildlife_spawn_count_marker = "const animalCount=isPerformanceMode?0:(idx===0?3:0);"') &&
  builder.includes('wildlife_spawn_count_replacement = "const animalCount=idx===0?3:0;"'),
  'The release builder must retain the three terrestrial animals in Performance without reducing their visual models.');
assert.match(validator,/wildlife/i);
assert.ok(html.includes("if(!coastalReferenceMode){")&&!html.includes("if(!coastalReferenceMode&&!isPerformanceMode){"),
  'Terrestrial fauna and the five high-detail gulls must load in both Quality and Performance before entry.');
assert.ok(html.includes("if(realBirds.length===5)")&&
  html.includes("if(i<4)await yieldStartupFrame()")&&
  html.includes("El GLB debe crear cinco gaviotas completas")&&
  builder.includes("if(realGulls!==5)throw new Error('La bandada GLB no está completa:")&&
  builder.includes('await loadRiggedCoastalGulls();'),
  'The five-gull flock is required and fully mounted behind the loading screen before the first playable view.');
assert.ok(html.includes("for(let i=0;i<5;i++)") &&
  html.includes("scheduleOptionalFauna") &&
  html.includes("loadWildlifeModels()") &&
  html.includes("loadRiggedCoastalGulls()"),
  'All three terrestrial species and all five real gulls remain in the runtime roster; their GLB imports finish before the campaign selector is released.');
const wildlifeGateStart=builder.indexOf('startup_gate_code = """');
const wildlifeGateEnd=builder.indexOf('\n"""',wildlifeGateStart+'startup_gate_code = """'.length);
const wildlifeGate=wildlifeGateStart>=0&&wildlifeGateEnd>wildlifeGateStart?builder.slice(wildlifeGateStart,wildlifeGateEnd):'';
const wildlifeGateBarrierEnd=wildlifeGate.indexOf("window.__ELSN_STARTUP_RESOURCE_GATE__=");
const wildlifeStartupBarrier=wildlifeGateBarrierEnd>=0?wildlifeGate.slice(0,wildlifeGateBarrierEnd):'';
assert.ok(wildlifeGate.includes("id:'initial-coast'")&&wildlifeGate.includes("id:'initial-view'")&&
  wildlifeGate.includes("fauna:{required:!coastalReferenceMode")&&wildlifeGate.includes("complete:coastalReferenceMode===true||(window.__elSinNombreBackgroundModelTasks?.fauna==='ready-before-entry'")&&wildlifeGate.includes("audioRequiredForEntry:false")&&
  !wildlifeStartupBarrier.includes("await loadWildlifeModels()")&&!wildlifeStartupBarrier.includes("await loadRiggedCoastalGulls()")&&
  wildlifeStartupBarrier.includes("await buildSpatialSelectionOctree()"),
  'The final startup resource gate requires the full preloaded fauna roster and completes spatial indexing under the loading screen; audio and remote coast work remain outside the critical path.');
assert.ok(builder.includes('fauna_status_replacement =')&&
  builder.includes("fauna:'loading-before-entry'")&&
  builder.includes("task.fauna='ready-before-entry'")&&
  builder.includes('await loadRiggedCoastalGulls();')&&
  builder.includes('await loadWildlifeModels();')&&
  builder.includes("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry'")&&
  builder.includes("npc:'queued-after-entry'")&&
  builder.includes("if(window.__ELSN_OPTIONAL_NPC_MODELS__?.state==='queued-after-entry'&&typeof scheduleOptionalNpcModels==='function')scheduleOptionalNpcModels();")&&
  builder.includes("startupStable=samples.length>=12&&averageFps>=48")&&
  builder.includes("startupFallbackMs=6500"),
  'Three land animals and five gulls must finish before entry; NPC GLB upgrades run after entry only when mobile startup stability allows it.');
assert.ok(html.includes('prepareWildlifeSpawnSpecsNearPlayer')&&html.includes('spawn-points-ready')&&
  html.includes('const distance=11+((attempt*5+kindIndex*3)%13)*1.45')&&
  html.includes('canWildlifeMove(x,z,definition.collisionRadius)'),
  'Wildlife spawns must be selected on safe terrain near the active player and pass the body collision check.');
assert.ok(html.includes('centerX:initialGullFocus.x')&&
  html.includes('b.root.position.x=b.centerX+Math.cos(a)*b.radius')&&
  html.includes('b.root.position.z=b.centerZ+Math.sin(a)*b.radius'),
  'The gull flock must remain anchored to the active player area.');
assert.ok(html.includes('function scheduleNearbyNpcVisualUpgrades(delayMs=0)')&&
  html.includes('window.__ELSN_NPC_VISUAL_DIAGNOSTICS__=nearbyNpcVisualSnapshot')&&
  html.includes('nearbyNpcVisualUpgradeStats.upgraded++'),
  'NPC fallback bodies must be upgraded one at a time near the player and expose the result to telemetry.');
const faunaScheduler=html.slice(html.indexOf("const scheduleOptionalFauna=()=>{"),html.indexOf("let optionalFaunaScheduleDispatched"));
assert.ok(faunaScheduler.includes("idleFallbackTimer=setTimeout(dispatchStart,6000)")&&
  faunaScheduler.includes("let idleDispatchStarted=false")&&
  faunaScheduler.includes("if(idleDispatchStarted)return"),
  'The guarded fauna recovery queue must have a one-shot timer fallback when requestIdleCallback is starved.');
assert.ok(builder.includes("const softwareSkinningRenderer=/SwiftShader|llvmpipe|software/i.test(graphicsRenderer)") && builder.includes("const forceCpuSkinning=window.__ELSN_FORCE_CPU_SKINNING__===true,forceGpuSkinning=window.__ELSN_FORCE_GPU_SKINNING__===true") && builder.includes("if(forceCpuSkinning&&forceGpuSkinning)throw new Error") && builder.includes("const useCpuSkinning=forceCpuSkinning") && builder.includes("mesh.computeBonesUsingShaders=!useCpuSkinning") && builder.includes("mesh.makeGeometryUnique()") && builder.includes("geometryUsers!==1") && builder.includes("geometryIsolation:gullGeometryIsolation") && builder.includes("mesh.alwaysSelectAsActiveMesh=true") && builder.includes("skeleton.prepare()"), "GPU skinning is the runtime default on every renderer; CPU skinning is opt-in diagnostics only. Mutually exclusive CPU/GPU overrides exist and skinned meshes avoid stale-bounds frustum culling.");
assert.ok(builder.includes("const useCpuSkinning=forceCpuSkinning||(!forceGpuSkinning&&softwareSkinningRenderer)") && !builder.includes("const useCpuSkinning=forceCpuSkinning||(!forceGpuSkinning&&(isTouchDevice||softwareSkinningRenderer))"), "Hardware mobile devices must use GPU skinning by default; CPU skinning remains an explicit diagnostic override and a software-renderer fallback only.");
assert.ok(builder.includes('wildlife_clearance_marker =') && builder.includes('naturalShrubs.some(b=>Math.hypot(x-b.x,z-b.z)<(b.radius||.9)+3.0)') && builder.includes('rocks.some(r=>Math.hypot(x-r.x,z-r.z)<(r.radius||.8)+2.2)'), 'Animal spawn points must not be hidden inside broadleaf shrubs or resource rocks.');
assert.ok(wildlifeImporter.includes("mesh.alwaysSelectAsActiveMesh=!!(mesh.skeleton||Number(mesh.numBoneInfluencers)>0);"), "The final fauna mesh setup must preserve alwaysSelectAsActiveMesh for every skinned mesh so animated bodies cannot disappear behind bind-pose bounding boxes.");
assert.ok(builder.includes("clips.walk===clips.idle||clips.run===clips.walk||clips.run===clips.idle"), "Animals must not silently substitute idle for walking or walking for galloping.");
assert.ok(builder.includes("nativeFlightClip.goToFrame(nativeFlightClip.from+(nativeFlightClip.to-nativeFlightClip.from)*.5)") &&
  builder.includes("alignment:{source:'native-Fly-midpoint'") &&
  builder.includes("alignmentDot<.995"),
  "The gull body axis must be aligned from the evaluated native Fly pose, then rejected if residual pitch is not horizontal.");
assert.ok(builder.includes('("idle", "walk", "gallop")'), "Every terrestrial species must provide the real Idle, Walk and Gallop GLB clips.");
assert.ok(builder.includes('def repair_terrestrial_animal_skin_roots(document: dict, label: str) -> list[dict]:') &&
  builder.includes('scene_roots = [') &&
  builder.includes('if len(scene_roots) != 1:') &&
  builder.includes('str(node.get("name") or "") == "RootNode"') &&
  builder.includes('not near_identity(root.get("scale", [1, 1, 1]), [1, 1, 1])') &&
  builder.includes('outside = [joint for joint in joints if not descends_from(joint, root_index)]') &&
  builder.includes('neutral RootNode does not contain every skin joint') &&
  builder.includes('skin["skeleton"] = root_index') &&
  builder.includes('"algorithm": "animal-neutral-scene-root-v4"') &&
  builder.includes('ASSET_CACHE_TRANSFORM_VERSION = "procedural-vertex-coat-v6-neutral-scene-root-v4"') &&
  builder.includes("el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root") &&
  builder.includes("rootMeta.rootName!=='RootNode'"),
  'Wildlife GLBs must use the identity RootNode containing every weighted joint, and the Babylon loader must reject any different live skeleton root.');
assert.ok(builder.includes("wildlifeAiDecisionTicks++") &&
  builder.includes("wildlifeGroundChecks++") &&
  builder.includes("wildlifeCollisionChecks++") &&
  builder.includes("near?.10:(mid?.18:.32)") &&
  builder.includes("decisionsPerSecond") &&
  builder.includes("const nextX=root.position.x+vx*frameDt,nextZ=root.position.z+vz*frameDt;") &&
  builder.includes("tryLandSegment(root.position.x,root.position.z,nextX,nextZ,animal.collisionRadius,animal)") &&
  builder.includes("root.position.x=nextX;root.position.z=nextZ;"),
  'Expensive AI decisions must run at a bounded cadence while every frame integrates only a terrain- and collision-validated fauna movement step.');
assert.ok(builder.includes("skinRoots:(sourceJson.skins||[]).map") &&
  builder.includes("skinRoots:animal.skinRoots||[]"),
  'Each loaded terrestrial animal must expose the actual source GLB skin root used by Babylon.');
const glbValidatorMarker = 'glb_validator_required = r"""';
const glbValidatorStart = builder.indexOf(glbValidatorMarker);
const glbValidatorBodyStart = glbValidatorStart + glbValidatorMarker.length;
const glbValidatorBodyEnd = builder.indexOf('"""', glbValidatorBodyStart);
const glbValidatorBody = glbValidatorStart >= 0 && glbValidatorBodyEnd > glbValidatorBodyStart
  ? builder.slice(glbValidatorBodyStart, glbValidatorBodyEnd)
  : '';
const wildlifeValidatorStart = glbValidatorBody.indexOf('async function isValidWildlifeGLB(blob,kind)');
const genericGlbValidator = wildlifeValidatorStart >= 0 ? glbValidatorBody.slice(0, wildlifeValidatorStart) : glbValidatorBody;
const wildlifeGlbValidator = wildlifeValidatorStart >= 0 ? glbValidatorBody.slice(wildlifeValidatorStart) : '';
assert.ok(glbValidatorStart >= 0 && wildlifeValidatorStart > 0 &&
  !genericGlbValidator.includes('elsnAnimalSkinRoot') &&
  !genericGlbValidator.includes('animal-neutral-scene-root-v4') &&
  !genericGlbValidator.includes('skin.skeleton!==rootIndex') &&
  wildlifeGlbValidator.includes("rootMeta.algorithm!=='animal-neutral-scene-root-v4'") &&
  wildlifeGlbValidator.includes("rootMeta.species!==expectedSpecies") &&
  wildlifeGlbValidator.includes("skin.skeleton!==rootIndex"),
  'Generic GLB validation must accept protagonist/NPC rigs; neutral-root and coat constraints belong exclusively to terrestrial wildlife validation.');

assert.ok(builder.includes("el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root") &&
  builder.includes("async function isValidGLB(blob)") &&
  builder.includes("return !!(await inspectGLBContainer(blob));") &&
  builder.includes("async function isValidWildlifeGLB(blob,kind)") &&
  builder.includes("isValidWildlifeGLB(loaded.value,kind)") &&
  builder.includes("isValidWildlifeGLB(blob,kind)") &&
  !builder.includes("async function isValidGLB(blob,kind)") &&
  builder.includes("rootMeta.algorithm!=='animal-neutral-scene-root-v4'") &&
  builder.includes("String(nodes[rootIndex]?.name||'')!=='RootNode'") &&
  builder.includes("rootMeta.species!==expectedSpecies") &&
  builder.includes("skin.skeleton!==rootIndex") &&
  builder.includes("repair.algorithm!=='animal-neutral-scene-root-v4'") &&
  builder.includes("repair.rootName!=='RootNode'") &&
  builder.includes("coat.algorithm!=='procedural-vertex-coat-v6-neutral-scene-root-v4'") &&
  builder.includes("coatCoverage<.90"),
  'The persistent fauna cache must reject stale original GLBs, wrong species, incorrect skeleton roots, missing coat bake and incomplete skinned vertex coverage.');
assert.ok(fs.readFileSync('scripts/fauna-visual-capture.mjs','utf8').includes("typeof mesh.setPositionsForCPUSkinning==='function'") && fs.readFileSync('scripts/fauna-visual-capture.mjs','utf8').includes('weightSum') && fs.readFileSync('scripts/fauna-visual-capture.mjs','utf8').includes('Math.abs(weightSum-1)>.015'),
  'The fauna capture diagnostic must use original vertices and reject missing/non-normalized skin weights.');
assert.ok(worldInspection.includes('weightSum') && worldInspection.includes('Math.abs(weightSum - 1) > 0.015'),
  'Inspector bounds must reject malformed skin weights rather than silently omit or normalize vertices.');
assert.ok(html.slice(boundsStart,boundsEnd).includes('weightSum') && html.slice(boundsStart,boundsEnd).includes('Math.abs(weightSum-1)>.015'),
  'Runtime animal scaling must reject malformed skin weights instead of producing misleading physical bounds.');

// Regression: the visual animal pivot must be centred over the measured GLB body bounds.
assert.ok(html.includes('const sourceBodyCenterX=(sourceBounds.min.x+sourceBounds.max.x)*.5,sourceBodyCenterZ=(sourceBounds.min.z+sourceBounds.max.z)*.5;') &&
  html.includes('root.position.x-=sourceBodyCenterX;root.position.z-=sourceBodyCenterZ;') &&
  html.includes('bodyCenterOffset:{x:Number((sourceBodyCenterX*scale).toFixed(3)),z:Number((sourceBodyCenterZ*scale).toFixed(3))}'),
  'Terrestrial GLB bodies must be centred over the actor pivot used by navigation and collision.');
// Regression: walking/running clips are only enabled after a collision-free step has been found.
assert.ok(builder.includes('const wildlifeSteeringOffsets=[0,.22,-.22,.44,-.44,.70,-.70,1.0,-1.0,1.42,-1.42,Math.PI];') &&
  builder.includes('canWildlifeMoveForAnimal(animal,nx,nz)') &&
  builder.includes('animal._wildlifeLastMoveAccepted=true;') &&
  builder.includes("playWildlifeAnimation(animal,'idle');") &&
  builder.includes("playWildlifeAnimation(animal,animal.flee>0?'run':'walk');") &&
  builder.includes("blockedReason:animal._wildlifeLastMoveBlockedReason||null"),
  'Normal fauna AI must find an alternate free heading, stop its gait when blocked and report real root displacement.');
// Exercise the real world-collision predicates with a small deterministic scene.
const canMoveStart=html.indexOf(' function canWildlifeMove(');
const canMoveEnd=html.indexOf(' function spawnNaturalVegetationAndFauna()',canMoveStart);
assert.ok(canMoveStart>=0&&canMoveEnd>canMoveStart,'The animal path collision predicate must remain a standalone function.');
const animalA={root:{position:{x:0,y:0,z:0},isDisposed(){return false;}},collisionRadius:1.28};
const animalB={root:{position:{x:12,y:0,z:0},isDisposed(){return false;}},collisionRadius:1.28};
const pathSandbox={isLand:()=>true,isVegetationTrailClearance:()=>false,wildlifeMoveIgnoreActor:null,settlements:[],trees:[],rocks:[],worldColliders:[],ambientFauna:[animalA,animalB]};
vm.runInNewContext(html.slice(canMoveStart,canMoveEnd)+'\nthis.__canWildlifeMove=canWildlifeMove;',pathSandbox);
assert.equal(pathSandbox.__canWildlifeMove(.5,0,.8,animalA),true,'An animal must not collide with its own pivot when validating its next step.');
assert.equal(pathSandbox.__canWildlifeMove(11.5,0,.8,animalA),false,'Two terrestrial animals must not occupy the same body space.');
const playerBlockStart=html.indexOf(' function wildlifeBlocksPlayerAt(');
const playerBlockEnd=html.indexOf(' function tryLandMove(',playerBlockStart);
assert.ok(playerBlockStart>=0&&playerBlockEnd>playerBlockStart,'The live player-versus-fauna collision predicate must remain available.');
const playerCollisionSandbox={ambientFauna:[animalA],wildlifePlayerCollisionChecks:0,wildlifePlayerCollisionBlocks:0};
vm.runInNewContext(html.slice(playerBlockStart,playerBlockEnd)+'\nthis.__blocksPlayerAt=wildlifeBlocksPlayerAt;',playerCollisionSandbox);
assert.equal(playerCollisionSandbox.__blocksPlayerAt(0,0,.75),true,'A player position inside the animal body must be blocked.');
assert.equal(playerCollisionSandbox.__blocksPlayerAt(8,0,.75),false,'The player must remain free to move outside the animal collision radius.');
assert.equal(playerCollisionSandbox.wildlifePlayerCollisionBlocks,1,'Blocked player-animal contacts must be recorded.');
assert.ok(html.includes('if(!isLand(x,z)||wildlifeBlocksActorAt(x,z,radius,movingAnimal,fromX,fromZ))return false;') &&
  builder.includes('playerCollisionChecks:wildlifePlayerCollisionChecks') &&
  builder.includes('playerCollisionBlocks:wildlifePlayerCollisionBlocks'),
  'Player locomotion must query real terrestrial bodies and expose collision telemetry.');


const actorBlockStart=html.indexOf(' function wildlifeBlocksActorAt(');
const actorBlockEnd=html.indexOf(' function canWildlifeMoveForAnimal(',actorBlockStart);
assert.ok(actorBlockStart>=0&&actorBlockEnd>actorBlockStart,'The shared wildlife/player movement collision gate must remain independently testable.');
const movingAnimal={root:{position:{x:1,y:0,z:0},isDisposed(){return false;},isEnabled(){return true;}},collisionRadius:1.28};
const actorCollisionSandbox={
 ambientFauna:[movingAnimal],onShip:false,ship:{position:{x:0,z:0}},
 player:{root:{position:{x:0,z:0}}},wildlifePlayerCollisionChecks:0,wildlifePlayerCollisionBlocks:0
};
vm.runInNewContext(html.slice(playerBlockStart,actorBlockEnd)+'\nthis.__blocksActorAt=wildlifeBlocksActorAt;',actorCollisionSandbox);
assert.equal(actorCollisionSandbox.__blocksActorAt(1,0,1.28,movingAnimal,1,0),true,'An animal must not move farther into the player collision volume.');
assert.equal(actorCollisionSandbox.__blocksActorAt(1.5,0,1.28,movingAnimal,1,0),false,'An animal already overlapping the player must be allowed to move out.');
assert.ok(html.includes('function tryLandMove(x,z,radius=.75,fromX=null,fromZ=null,movingAnimal=null){') &&
  html.includes('function tryLandSegment(fromX,fromZ,toX,toZ,radius=.72,movingAnimal=null){') &&
  html.includes('tryLandMove(x,z,radius,px,pz,movingAnimal)'), 'Every point of a fauna movement segment must use the shared collision resolver and ignore only the moving animal itself.');
const integrationStart=builder.indexOf('const vx=Number(animal._wildlifeVelocityX)||0,vz=Number(animal._wildlifeVelocityZ)||0;');
const integrationEnd=builder.indexOf('// Heading rotation is written only',integrationStart);
const integration=integrationStart>=0&&integrationEnd>integrationStart?builder.slice(integrationStart,integrationEnd):'';
assert.ok(integration.includes('tryLandSegment(root.position.x,root.position.z,nextX,nextZ,animal.collisionRadius,animal)') &&
  integration.includes('for(const offset of wildlifeSteeringOffsets.slice(1))') &&
  integration.includes('const candidateX=root.position.x+Math.sin(candidateHeading)*recoverySpeed*frameDt;') &&
  integration.includes('tryLandSegment(root.position.x,root.position.z,candidateX,candidateZ,animal.collisionRadius,animal)') &&
  integration.includes('animal._wildlifeLastMoveAccepted=true;') &&
  integration.includes("animal._wildlifeLastMoveBlockedReason='replanned-after-integration-block';") &&
  integration.includes('animal._wildlifeLastMoveAccepted=false;') &&
  integration.includes("playWildlifeAnimation(animal,'idle');") &&
  integration.includes("animal._wildlifeLastMoveBlockedReason=groundSafe?'blocked-during-integration':'unsafe-ground-during-integration';") &&
  !integration.includes('root.position.x+=vx*frameDt'),
  'Wildlife integration must re-check the full movement path, immediately try alternate collision-free headings after a block, and only stop when no safe route exists.');

assert.ok(builder.includes('const frameProbeX=root.position.x+Math.sin(candidateHeading)*speed*frameDt;') &&
  builder.includes('const frameProbeZ=root.position.z+Math.cos(candidateHeading)*speed*frameDt;') &&
  builder.includes('tryLandSegment(root.position.x,root.position.z,frameProbeX,frameProbeZ,animal.collisionRadius,animal)'),
  'Normal fauna steering must validate candidate steps with the same full collision resolver used during live integration.');

assert.ok(html.includes('gameplayEntryWarmup:window.__ELSN_GAMEPLAY_ENTRY_WARMUP__||null') &&
  html.includes("wildlifeRuntimeDiagnostics:typeof window.__ELSN_WILDLIFE_DIAGNOSTICS__?.getSnapshot==='function'?window.__ELSN_WILDLIFE_DIAGNOSTICS__.getSnapshot():null") &&
  builder.includes('gameplayEntryWarmup:health?.gameplayEntryWarmup??null') &&
  builder.includes('wildlifeRuntime:health?.wildlifeRuntimeDiagnostics??null'),
  'The complete game-health and Inspector bridge must export gameplay-entry stability and per-animal movement/collision telemetry.');
assert.ok(worldInspection.includes('gameplayEntryWarmup: runtime.gameplayEntryWarmup') &&
  worldInspection.includes('wildlifeRuntime: runtime.wildlifeRuntime') &&
  worldInspection.includes('playerCollisionBlocks') &&
  worldInspection.includes('movementAccepted'),
  'The Inspector JSON must expose camera warm-up status, shader readiness, per-animal velocity and player collision blocks.');
console.log('WILDLIFE RUNTIME CONTRACT: PASS (3 complete terrestrial species, 5 real gulls, GLB integrity, skeletons, clips, textures, transactional cleanup and pre-entry loading).');
