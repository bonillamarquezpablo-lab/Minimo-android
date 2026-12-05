"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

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

assert.ok(game.includes("dimensions:animal.renderedDimensions||animal.dimensions") && game.includes("sourceDimensions:animal.dimensions") && game.includes("expectedHeightMeters:animal.expectedHeightMeters") && game.includes("normalizationScale:animal.normalizationScale"),"The exported health report must show final rendered animal dimensions separately from source GLB dimensions.");
console.log("WILDLIFE RIG CONTRACT: PASS (single skinning pass, one bounds scan, correct scale/grounding, honest rendered-vs-source dimensions and mobile frustum culling).");

const builder = fs.readFileSync("scripts/build_site.py", "utf8");
const validatorMatch = builder.match(/glb_validator_required = r"""([\s\S]*?)"""/);
assert.ok(validatorMatch, "The builder must embed the runtime GLB cache validator.");
assert.ok(builder.includes("const WILDLIFE_MODEL_CACHE='el-sin-nombre-models-wildlife-0128ca51-v2-animalarmature'") &&
  builder.includes("async function isValidGLB(blob)") &&
  builder.includes("async function isValidWildlifeGLB(blob,kind)") &&
  builder.includes("isValidWildlifeGLB(loaded.value,kind)") &&
  builder.includes("isValidWildlifeGLB(blob,kind)") &&
  !builder.includes("async function isValidGLB(blob,kind)"),
  "The new cache key and strict species-aware validator must guard wildlife without replacing the generic validator used by the protagonist.");
const validatorSandbox = {
  Blob, DataView, Uint8Array, Int32Array, Set, Number, Math, JSON,
  performance, setTimeout, clearTimeout
};
vm.runInNewContext(validatorMatch[1] + "\nthis.__validateGLB=isValidGLB;this.__validateWildlifeGLB=isValidWildlifeGLB;", validatorSandbox);
const validateGLB = validatorSandbox.__validateGLB;
const validateWildlifeGLB = validatorSandbox.__validateWildlifeGLB;
function makeWildlifeGlb({kind="deer",skeletonRoot=1,includeRepair=true,includeCoat=true,rootName="AnimalArmature",coatCoverage=1}={}) {
  const rootMeta=includeRepair?{
    algorithm:"animal-armature-root-v1",species:kind,rootNode:1,rootName:"AnimalArmature",repairs:[]
  }:undefined;
  const skinRepair=includeRepair?{
    elsnSkeletonRootRepair:{algorithm:"animal-armature-root-v1",rootName:"AnimalArmature",rootNode:1}
  }:undefined;
  const coat=includeCoat?{
    algorithm:"procedural-vertex-coat-v3-skeleton-root-v1",species:kind,
    vertices:Math.round(600*coatCoverage),skinnedVertices:600,coverage:coatCoverage
  }:undefined;
  const jointIndices=Array.from({length:12},(_,index)=>index+2);
  const jointNodes=jointIndices.map((index)=>({name:index===2?"Body":(index===3?"IKBackLeg.L":(index===4?"IKFrontLeg.R":"AnimalJoint"+index))}));
  const document={
    asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],
    nodes:[
      {name:"RootNode",children:[1]},
      {name:rootName,children:[...jointIndices,14]},
      ...jointNodes,
      {name:"DeerMesh",mesh:0,skin:0}
    ],
    meshes:[{name:"BodyMesh",primitives:[{attributes:{POSITION:0,JOINTS_0:1,WEIGHTS_0:2},indices:3}]}],
    skins:[{name:"AnimalSkin",skeleton:skeletonRoot,joints:jointIndices,...(skinRepair?{extras:skinRepair}:{})}],
    animations:["Idle","Walk","Gallop"].map(name=>({
      name,samplers:[{input:0,output:0}],channels:[{sampler:0,target:{node:2,path:"rotation"}}]
    })),
    buffers:[{byteLength:500000}],
    bufferViews:[
      {buffer:0,byteOffset:0,byteLength:7200,target:34962},
      {buffer:0,byteOffset:7200,byteLength:4800,target:34962},
      {buffer:0,byteOffset:12000,byteLength:9600,target:34962},
      {buffer:0,byteOffset:21600,byteLength:600,target:34963}
    ],
    accessors:[
      {bufferView:0,componentType:5126,count:600,type:"VEC3"},
      {bufferView:1,componentType:5123,count:600,type:"VEC4"},
      {bufferView:2,componentType:5126,count:600,type:"VEC4"},
      {bufferView:3,componentType:5123,count:300,type:"SCALAR"}
    ],
    ...(rootMeta||includeCoat?{extras:{...(rootMeta?{elsnAnimalSkinRoot:rootMeta}:{}),...(coat?{elsnAnimalCoat:coat}:{})}}:{})
  };
  const json=Buffer.from(JSON.stringify(document),"utf8");
  const jsonLength=Math.ceil(json.length/4)*4;
  const jsonPadded=Buffer.alloc(jsonLength,0x20);json.copy(jsonPadded);
  const bin=Buffer.alloc(500000);
  const total=12+8+jsonPadded.length+8+bin.length;
  const glb=Buffer.alloc(total);
  glb.writeUInt32LE(0x46546c67,0);glb.writeUInt32LE(2,4);glb.writeUInt32LE(total,8);
  glb.writeUInt32LE(jsonPadded.length,12);glb.writeUInt32LE(0x4e4f534a,16);jsonPadded.copy(glb,20);
  const binaryHeader=20+jsonPadded.length;
  glb.writeUInt32LE(bin.length,binaryHeader);glb.writeUInt32LE(0x004e4942,binaryHeader+4);bin.copy(glb,binaryHeader+8);
  return new Blob([glb],{type:"model/gltf-binary"});
}
(async()=>{
  const validProtagonistGlb=makeWildlifeGlb({kind:"human",skeletonRoot:1,includeRepair:false,includeCoat:false,rootName:"HumanArmature"});
  assert.equal(await validateGLB(validProtagonistGlb),true,
    "The generic GLB validator must accept a structurally valid protagonist model without wildlife-only metadata.");
  assert.equal(await validateWildlifeGLB(validProtagonistGlb,"human"),false,
    "The strict wildlife validator must reject non-wildlife species without affecting the generic protagonist validator.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb(),"deer"),true,
    "A processed Deer GLB with the full AnimalArmature root and complete coat data must be accepted.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({kind:"stag"}),"stag"),true,
    "The Stag cache validator must accept the matching species metadata.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({kind:"wolf"}),"wolf"),true,
    "The Wolf cache validator must accept the matching species metadata.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({skeletonRoot:2}),"deer"),false,
    "The original malformed GLB that names Body, not AnimalArmature, as the skin root must be rejected.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({includeRepair:false}),"deer"),false,
    "A legacy Cache API entry without the repair metadata must be rejected.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({includeCoat:false}),"deer"),false,
    "A GLB missing the required coat/transform version must be rejected.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({coatCoverage:.70}),"deer"),false,
    "A partially processed GLB with less than 90 percent skinned-vertex coat coverage must be rejected.");
  assert.equal(await validateWildlifeGLB(makeWildlifeGlb({kind:"stag"}),"deer"),false,
    "A model cached under a different species must be rejected.");
  console.log("WILDLIFE CACHE CONTRACT: PASS (repaired GLBs accepted; malformed/legacy cache entries rejected).");
})().catch(error=>{console.error(error);process.exitCode=1;});

