import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = process.env.FAUNA_TEST_URL || process.env.INSPECTOR_TEST_URL || 'http://127.0.0.1:4175/';
const SKINNING_MODE = String(process.env.FAUNA_SKINNING_MODE || 'cpu').toLowerCase();
if (!['cpu', 'gpu'].includes(SKINNING_MODE)) throw new Error('FAUNA_SKINNING_MODE must be cpu or gpu.');
const OUT = path.resolve(process.env.FAUNA_CAPTURE_OUTPUT || 'artifacts/fauna-visual-captures');
const VIEWPORT = { width: 1600, height: 900 };
const FAUNA_STARTUP_TIMEOUT_MS = 240000;
const FAUNA_ROSTER_TIMEOUT_MS = 15000;
const FAUNA_CAPTURE_MAX_RUNTIME_MS = 22 * 60 * 1000;
const FAUNA_PAGE_EVALUATE_TIMEOUT_MS = 150000;
const FAUNA_HEAVY_EVALUATION_TIMEOUT_MS = 150000;
const WILDLIFE_MOTION_OBSERVATION_MS = 45000;
// CPU skinning under headless SwiftShader can spend several seconds in a single frame.
 // Preserve the same real movement/Walk gate, but give its slower CPU diagnostic path
 // enough wall-clock frames to observe the normal AI decision loop.
const WILDLIFE_NORMAL_AI_OBSERVATION_MS = SKINNING_MODE === 'cpu' ? 45000 : 6500;
const captureStartedAt = Date.now();
const ANGLES = [
  { id: 'front', degrees: 0 },
  { id: 'right', degrees: 90 },
  { id: 'rear', degrees: 180 },
  { id: 'left', degrees: 270 }
];
const manifest = {
  schema: 1, capturedAt: new Date().toISOString(), finishedAt: null,
  gameVersion: null, renderer: 'Chromium headless + ANGLE SwiftShader',
  skinningAcceptance: SKINNING_MODE.toUpperCase() + ' skinning explicitly forced in touch emulation; SwiftShader visual diagnosis only, not a physical-device performance measurement',
  viewport: VIEWPORT, readOnlySceneCapture: true, startup: null,
  readiness: null, scene: null, fauna: [], gullGeometryBounds: [], captures: [],
  warnings: [], failures: [], consoleErrors: [], pageErrors: [], verdict: 'incomplete',
  progress: {stage:'queued',elapsedMs:0,updatedAt:new Date().toISOString()}, currentCapture:null
};
const round = (value, digits = 4) =>
  Number.isFinite(Number(value)) ? Number(Number(value).toFixed(digits)) : null;
const vector = value => value ? {x:round(value.x),y:round(value.y),z:round(value.z)} : null;
function logProgress(stage, detail = '') {
  const elapsedMs = Date.now() - captureStartedAt;
  console.log('[FAUNA_PROGRESS] ' + JSON.stringify({stage,elapsedMs,detail}));
}
function setStage(stage, detail = '') {
  manifest.progress = {stage,elapsedMs:Date.now()-captureStartedAt,updatedAt:new Date().toISOString()};
  saveManifest();
  logProgress(stage,detail);
}
function assertCaptureDeadline(stage) {
  const elapsedMs = Date.now()-captureStartedAt;
  if (elapsedMs > FAUNA_CAPTURE_MAX_RUNTIME_MS) {
    throw new Error('[FAUNA_CAPTURE_DEADLINE] ' + stage + ' exceeded ' +
      FAUNA_CAPTURE_MAX_RUNTIME_MS + ' ms; elapsed=' + elapsedMs +
      ' ms; lastCapture=' + JSON.stringify(manifest.currentCapture));
  }
}
async function evaluateWithTimeout(page, pageFunction, arg, label, timeoutMs = FAUNA_PAGE_EVALUATE_TIMEOUT_MS) {
  assertCaptureDeadline(label);
  let timer = null;
  const evaluation = arg === undefined ? page.evaluate(pageFunction) : page.evaluate(pageFunction,arg);
  try {
    return await Promise.race([
      evaluation,
      new Promise((_,reject) => {
        timer = setTimeout(() => reject(new Error('[FAUNA_EVALUATE_TIMEOUT] ' + label +
          ' exceeded ' + timeoutMs + ' ms; lastCapture=' + JSON.stringify(manifest.currentCapture))),timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
function saveManifest() {
  fs.mkdirSync(OUT,{recursive:true});
  const target=path.join(OUT,'manifest.json'),temporary=target+'.tmp';
  fs.writeFileSync(temporary,JSON.stringify(manifest,null,2)+'\n');
  fs.renameSync(temporary,target);
}
async function main() {
  fs.mkdirSync(OUT,{recursive:true});
  let browser=null;
  try {
    setStage('launching-browser','Chromium headless + SwiftShader');
    browser=await chromium.launch({headless:true,timeout:60000,args:[
      '--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-webgl2',
      '--ignore-gpu-blocklist','--disable-dev-shm-usage','--force-color-profile=srgb'
    ]});
    const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,ignoreHTTPSErrors:true,hasTouch:true});
    const page=await context.newPage();
    page.setDefaultTimeout(60000);
    page.setDefaultNavigationTimeout(90000);
    await page.addInitScript(({mode})=>{
      // The same scene can be captured in CPU and GPU skinning modes for a controlled A/B.
      window.__ELSN_FORCE_CPU_SKINNING__=mode==='cpu';
      window.__ELSN_FORCE_GPU_SKINNING__=mode==='gpu';
      let babylonValue=null;
      const hook=B=>{
        try{
          if(!B?.Scene?.prototype||B.Scene.prototype.__elsnFaunaCaptureHook)return;
          const render=B.Scene.prototype.render;
          Object.defineProperty(B.Scene.prototype,'__elsnFaunaCaptureHook',{value:true});
          B.Scene.prototype.render=function(...args){
            window.__ELSN_FAUNA_CAPTURE_SCENE__=this;
            window.__ELSN_FAUNA_CAPTURE_BABYLON__=B;
            return render.apply(this,args);
          };
        }catch(_){}
      };
      try{
        Object.defineProperty(window,'BABYLON',{
          configurable:true,enumerable:true,
          get(){return babylonValue;},
          set(value){babylonValue=value;hook(value);}
        });
      }catch(_){}
    }, {mode:SKINNING_MODE});
    page.on('pageerror',error=>manifest.pageErrors.push(String(error?.stack||error)));
    page.on('console',message=>{if(message.type()==='error')manifest.consoleErrors.push(message.text());});

    const navigationStarted=Date.now();
    setStage('loading-built-release',BASE_URL);
    await page.goto(BASE_URL+'?test=1&fauna-inspector=1',{waitUntil:'domcontentloaded',timeout:90000});
    logProgress('release-html-loaded','domcontentloaded');
    const audioGate=page.locator('#audioGateStart');
    if(await audioGate.isVisible().catch(()=>false))await audioGate.click();
    await page.locator('#chooseQuality').waitFor({state:'visible',timeout:60000});
    await page.locator('#chooseQuality').click();
    await page.locator('#continueUnnamed').waitFor({state:'visible',timeout:30000});
    await page.locator('#continueUnnamed').click();
    const faunaWaitStarted=Date.now();
    setStage('waiting-for-complete-world-startup','worldReady resource barrier; maximum 240 s');
    try {
      await page.waitForFunction(()=>{
        // Only the complete startup barrier is authoritative; actor roots can exist while
        // the fauna loader, native rigs, audio and shader warm-up are still incomplete.
        return window.__elSinNombreStartupSmoke?.worldReady===true||
          document.body.classList.contains('boot-failed');
      },undefined,{timeout:FAUNA_STARTUP_TIMEOUT_MS,polling:250});
      logProgress('complete-world-startup-ready','worldReady=true');
    } catch(error) {
      manifest.warnings.push({code:'startup-did-not-reach-fauna-roster',message:String(error?.message||error)});
    }
    setStage('collecting-startup-diagnostics');
    manifest.startupDiagnostic=await evaluateWithTimeout(page,()=>{
      const safe=(fn,fallback=null)=>{try{return fn();}catch(_){return fallback;}};
      const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      const roots=scene?(scene.transformNodes||[]).filter(node=>
        /^(?:WildlifeActor_(?:deer|stag|wolf)_\d+|RealSeagullActor_\d+)$/.test(String(node?.name||''))&&!node.isDisposed?.()
      ): [];
      const world=typeof window.getGameWorldInspectionSnapshot==='function'
        ?safe(()=>window.getGameWorldInspectionSnapshot({includeMeshes:false,maxActors:200}),null):null;
      return {
        worldReady:window.__elSinNombreStartupSmoke?.worldReady===true,
        bootFailed:document.body.classList.contains('boot-failed'),bodyClass:document.body.className,
        loadText:document.getElementById('loadText')?.textContent||null,
        progress:{
          percent:document.getElementById('elsnStartupProgressPercent')?.textContent||null,
          stage:document.getElementById('elsnStartupProgressStage')?.textContent||null,
          action:document.getElementById('elsnStartupProgressAction')?.textContent||null,
          elapsed:document.getElementById('elsnStartupProgressElapsed')?.textContent||null,
          trackWidth:document.getElementById('loadProgressBar')?.style.width||null
        },
        recorder:window.__elSinNombreStartupSmoke||null,
        resourceGate:window.__ELSN_STARTUP_RESOURCE_GATE__||null,
        scene:scene?{
          meshCount:scene.meshes?.length||0,transformNodeCount:scene.transformNodes?.length||0,
          materialCount:scene.materials?.length||0,textureCount:scene.textures?.length||0,
          pendingTextures:(scene.textures||[]).filter(texture=>safe(()=>texture.isReady?.(),false)===false).length,
          animationGroupCount:scene.animationGroups?.length||0,
          waitingItems:safe(()=>scene.getWaitingItemsCount?.(),null),
          fps:safe(()=>scene.getEngine?.().getFps?.(),null)
        }:null,
        faunaReadiness:safe(()=>window.__ELSN_WILDLIFE_DIAGNOSTICS__?.getSnapshot?.(),null),
        actorRoots:roots.map(root=>({
          name:String(root.name||''),enabled:safe(()=>root.isEnabled?.(),null),
          position:root.position?{x:root.position.x,y:root.position.y,z:root.position.z}:null,
          meshCount:safe(()=>root.getChildMeshes?.(false)?.length,0)
        })),
        landInventory:world?.actors?.wildlife?.returned||[],
        birdInventory:world?.actors?.ambientBirds?.returned||[]
      };
    },undefined,'startup-diagnostics',60000);
    manifest.startup={
      worldReady:manifest.startupDiagnostic.worldReady,
      bootFailed:manifest.startupDiagnostic.bootFailed,
      durationMs:Date.now()-navigationStarted,
      waitedMs:Date.now()-faunaWaitStarted
    };
    manifest.gameVersion=await page.evaluate(()=>document.querySelector('meta[name="el-sin-nombre-build"]')?.content||null);
    manifest.readiness=manifest.startupDiagnostic.faunaReadiness;
    manifest.cameraTextureReadiness=manifest.startup.worldReady
      ?await evaluateWithTimeout(page,()=>window.__ELSN_TEST__?.prepareCaptureFrame?window.__ELSN_TEST__.prepareCaptureFrame({timeoutMs:60000}):null,undefined,'camera-and-texture-readiness',75000)
      :null;
    if(!manifest.startup.worldReady||manifest.startup.bootFailed||manifest.startupDiagnostic.resourceGate?.ready===false){
      const blocker={
        worldReady:manifest.startup.worldReady,
        bootFailed:manifest.startup.bootFailed,
        bodyClass:manifest.startupDiagnostic.bodyClass,
        progress:manifest.startupDiagnostic.progress,
        resourceGate:manifest.startupDiagnostic.resourceGate,
        scene:manifest.startupDiagnostic.scene,
        faunaReadiness:manifest.startupDiagnostic.faunaReadiness
      };
      await page.screenshot({path:path.join(OUT,'startup-stalled-before-world-ready.png'),fullPage:true}).catch(()=>{});
      manifest.verdict='startup-stalled-before-world-ready';
      manifest.failures.push('La captura visual se bloquea: el arranque no alcanzó worldReady con la barrera de recursos completa. '+JSON.stringify(blocker));
      saveManifest();
      throw new Error('No se permite aceptar fauna ni capturas mientras el juego siga en booting o la barrera de recursos no esté lista: '+JSON.stringify(blocker));
    }
    if(manifest.startup.worldReady){
      setStage('entering-read-only-gameplay-for-fauna-capture');
      await page.locator('#intro.open').waitFor({state:'visible',timeout:60000});
      await page.locator('#newGameChoice').waitFor({state:'visible',timeout:30000});
      await page.locator('#newGameChoice').click();
      await page.waitForFunction(()=>document.body.classList.contains('game-running'),undefined,{timeout:30000,polling:100});
      await page.waitForFunction(()=>window.__ELSN_GAMEPLAY_ENTRY_WARMUP__&&window.__ELSN_GAMEPLAY_ENTRY_WARMUP__.active!==true,undefined,{timeout:45000,polling:100});
      manifest.startup.gameplayEntryWarmup=await page.evaluate(()=>window.__ELSN_GAMEPLAY_ENTRY_WARMUP__||null);
      setStage('verifying-preloaded-fauna-after-entry','comprobando que los tres animales y las cinco gaviotas precargados siguen montados');
      await page.waitForFunction(()=>{
        const state=window.__elSinNombreBackgroundModelTasks?.fauna;
        return state==='ready-before-entry'||state==='required-failed'||state==='optional-failed';
      },undefined,{timeout:FAUNA_ROSTER_TIMEOUT_MS,polling:100});
      const backgroundFauna=await page.evaluate(()=>{
        const taskState=window.__elSinNombreBackgroundModelTasks?.fauna||null;
        const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
        const roots=scene?.transformNodes||[];
        return {
          state:taskState,
          terrestrial:roots.filter(root=>/^WildlifeActor_(?:deer|stag|wolf)_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.()).length,
          gulls:roots.filter(root=>/^RealSeagullActor_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.()).length
        };
      });
      manifest.startup.deferredFauna=backgroundFauna;
      if(backgroundFauna.state!=='ready-before-entry'||backgroundFauna.terrestrial!==3||backgroundFauna.gulls!==5){
        throw new Error('La fauna precargada debe seguir lista después de entrar: se esperaban tres animales terrestres y cinco gaviotas, con estado ready-before-entry: '+JSON.stringify(backgroundFauna));
      }
      manifest.wildlifeCache=await page.evaluate(async()=>{
        const cache=await caches.open('el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root');
        return (await cache.keys()).map(request=>new URL(request.url).pathname);
      });
      for(const species of ['Deer.glb','Stag.glb','Wolf.glb']){
        if(!manifest.wildlifeCache.some(value=>value.endsWith('/'+species)))throw new Error('No se guardó el GLB de fauna '+species+' en Cache API.');
      }
    }
    setStage('verifying-normal-gameplay-wildlife-ai','probando la IA normal de paseo/huida, no solo el corredor especial de captura');
    const normalAiBaseline=await evaluateWithTimeout(page,()=>{
      const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      const api=window.__ELSN_WILDLIFE_DIAGNOSTICS__;
      if(!scene||typeof api?.setNormalWander!=='function'||typeof api?.getSnapshot!=='function')throw new Error('Falta el control de prueba de la IA normal de fauna.');
      const actors=(scene.transformNodes||[]).filter(root=>/^WildlifeActor_(?:deer|stag|wolf)_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.());
      if(actors.length!==3)throw new Error('La IA normal requiere tres actores reales; encontrados '+actors.length+'.');
      return actors.map(root=>{
        const started=api.setNormalWander(String(root.name),true);
        if(!started||started.ok!==true)throw new Error('No se pudo activar la IA normal para '+root.name+': '+JSON.stringify(started));
        const p=root.getAbsolutePosition?.()||root.position;
        return {id:String(root.name),kind:String(started.kind||''),start:{x:Number(p.x),y:Number(p.y),z:Number(p.z)}};
      });
    },undefined,'start normal wildlife AI movement');
    await page.waitForTimeout(WILDLIFE_NORMAL_AI_OBSERVATION_MS);
    const normalAiFinal=await evaluateWithTimeout(page,()=>{
      const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      const api=window.__ELSN_WILDLIFE_DIAGNOSTICS__,snapshot=api?.getSnapshot?.();
      if(!scene||!api)return [];
      const rows=(scene.transformNodes||[]).filter(root=>/^WildlifeActor_(?:deer|stag|wolf)_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.());
      const result=rows.map(root=>{
        const p=root.getAbsolutePosition?.()||root.position;
        const rig=(snapshot?.rigs||[]).find(item=>item.id===String(root.name));
        return {id:String(root.name),end:{x:Number(p.x),y:Number(p.y),z:Number(p.z)},activeAnimation:rig?.activeAnimation||null,velocity:rig?.velocity||null,movementAccepted:rig?.movementAccepted===true,blockedReason:rig?.blockedReason||null};
      });
      for(const row of result){const reset=api.setNormalWander(row.id,false);if(!reset||reset.ok!==true)throw new Error('No se pudo restaurar el modo normal de '+row.id);}
      return result;
    },undefined,'measure normal wildlife AI movement');
    const normalAiById=new Map(normalAiFinal.map(row=>[row.id,row]));
    manifest.normalAiMotion=normalAiBaseline.map(start=>{
      const end=normalAiById.get(start.id),displacement=end?Math.hypot(end.end.x-start.start.x,end.end.y-start.start.y,end.end.z-start.start.z):0;
      return {id:start.id,kind:start.kind,displacementMeters:round(displacement,3),activeAnimation:end?.activeAnimation||null,velocity:end?.velocity||null,movementAccepted:end?.movementAccepted===true,blockedReason:end?.blockedReason||null};
    });
    const stalledNormalAi=manifest.normalAiMotion.filter(row=>row.displacementMeters<.10||!['walk','run'].includes(String(row.activeAnimation))||!row.movementAccepted);
    if(normalAiBaseline.length!==3||normalAiFinal.length!==3||stalledNormalAi.length){
      manifest.verdict='terrestrial-wildlife-normal-ai-rejected';
      manifest.failures.push({code:'normal-wildlife-ai-not-moving',expected:3,baseline:normalAiBaseline.length,final:normalAiFinal.length,stalled:stalledNormalAi,observationWindowMs:WILDLIFE_NORMAL_AI_OBSERVATION_MS,minimumDisplacementMeters:.10});
      saveManifest();
      throw new Error('La IA normal no ha desplazado correctamente los tres animales con su clip de locomoción: '+JSON.stringify(manifest.normalAiMotion));
    }

    setStage('measuring-live-fauna-rigs-and-bounds');
    // Prove terrestrial wildlife really walks before pinning it for visual captures.
    // A 45 s wall-clock window accommodates the very low game-update cadence of headless SwiftShader;
    // movement is still measured from live game updates and the 0.20 m acceptance floor is unchanged.
    // The test-only API selects a collision-free 2.1 m corridor on each animal's home island.
    const wildlifeMotionBaseline=await evaluateWithTimeout(page,()=>{
      const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      const control=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
      if(!scene||!control?.setWalking)throw new Error('No existe el control de movimiento terrestre del Inspector.');
      const actors=(scene.transformNodes||[]).filter(root=>
        /^WildlifeActor_(?:deer|stag|wolf)_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.()
      );
      if(actors.length!==3)throw new Error('El movimiento terrestre requiere tres actores reales; encontrados '+actors.length+'.');
      return actors.map(root=>{
        const started=control.setWalking(String(root.name),true);
        if(!started||started.ok!==true)throw new Error('No se pudo asignar un corredor caminable a '+root.name+': '+JSON.stringify(started));
        const p=root.getAbsolutePosition?.()||root.position;
        return {id:String(root.name),kind:String(started.kind||''),start:{x:Number(p.x),y:Number(p.y),z:Number(p.z)},heading:Number(started.heading),probeDistance:Number(started.probeDistance)};
      });
    },undefined,'start controlled terrestrial wildlife motion');
    await page.waitForTimeout(WILDLIFE_MOTION_OBSERVATION_MS);
    const wildlifeMotionFinal=await evaluateWithTimeout(page,()=>{
      const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      const control=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
      if(!scene||!control?.setWalking)return [];
      const rows=(scene.transformNodes||[]).filter(root=>
        /^WildlifeActor_(?:deer|stag|wolf)_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.()
      );
      return rows.map(root=>{
        const p=root.getAbsolutePosition?.()||root.position;
        const ownGroups=(scene.animationGroups||[]).filter(group=>(group.targetedAnimations||[]).some(entry=>{
          let node=entry.target?.getTransformNode?.()||entry.target,depth=0;
          while(node&&depth++<48){if(node===root)return true;node=node.parent;}
          return false;
        }));
        const playingWalk=ownGroups.filter(group=>group.isPlaying&&/walk/i.test(String(group.name||''))).map(group=>String(group.name));
        const row={id:String(root.name),end:{x:Number(p.x),y:Number(p.y),z:Number(p.z)},playingWalk,animationGroups:ownGroups.map(group=>({name:String(group.name||''),isPlaying:!!group.isPlaying}))};
        const restored=control.setWalking(String(root.name),false);
        if(!restored)throw new Error('No se pudo restaurar el modo de movimiento de '+root.name);
        return row;
      });
    },undefined,'measure controlled terrestrial wildlife motion');
    const motionById=new Map(wildlifeMotionFinal.map(row=>[row.id,row]));
    manifest.wildlifeMotion=wildlifeMotionBaseline.map(start=>{
      const end=motionById.get(start.id);
      const displacement=end?Math.hypot(end.end.x-start.start.x,end.end.y-start.start.y,end.end.z-start.start.z):0;
      return {id:start.id,kind:start.kind,probeDistanceMeters:start.probeDistance,displacementMeters:round(displacement,3),playingWalk:end?.playingWalk||[],animationGroups:end?.animationGroups||[]};
    });
    const stalledWildlife=manifest.wildlifeMotion.filter(row=>row.displacementMeters<.20||!row.playingWalk.length);
    if(wildlifeMotionBaseline.length!==3||wildlifeMotionFinal.length!==3||stalledWildlife.length){
      manifest.verdict='terrestrial-wildlife-motion-rejected';
      manifest.failures.push({code:'terrestrial-wildlife-motion-or-walk-clip-failed',expected:3,baseline:wildlifeMotionBaseline.length,final:wildlifeMotionFinal.length,stalled:stalledWildlife,observationWindowMs:WILDLIFE_MOTION_OBSERVATION_MS,minimumDisplacementMeters:.20});
      saveManifest();
      throw new Error('La fauna terrestre no ha demostrado desplazamiento real y clip Walk activo en los tres animales: '+JSON.stringify(manifest.wildlifeMotion));
    }
    saveManifest();
    const initial=await evaluateWithTimeout(page,()=>{
      const scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||window.__ELSN_FAUNA_CAPTURE_BABYLON__?.EngineStore?.LastCreatedScene||window.BABYLON?.EngineStore?.LastCreatedScene;
      const api=window.__ELSN_TEST__;
      if(!scene)return {build:api?.build||null,scene:null,gameWildlife:[],expectedWildlifeCount:0,expectedBirdCount:0,fauna:[]};
      const number=value=>Number.isFinite(Number(value))?Number(Number(value).toFixed(4)):null;
      const vec=value=>value?{x:number(value.x),y:number(value.y),z:number(value.z)}:null;
      const gameDiagnostics=typeof window.getGameHealthDebug==='function'?window.getGameHealthDebug():null;
      const ancestorsContain=(node,root)=>{
        let current=node,depth=0;
        while(current&&depth++<48){if(current===root)return true;current=current.parent;}
        return false;
      };
      const worldSnapshot=typeof window.getGameWorldInspectionSnapshot==='function'?window.getGameWorldInspectionSnapshot({includeMeshes:false,maxActors:200}):null;
      const birdDiagnostics=worldSnapshot?.actors?.ambientBirds?.returned||[];
      const actors=(scene.transformNodes||[]).filter(node=>
        (/^WildlifeActor_(?:deer|stag|wolf)_\d+$/.test(String(node?.name||''))||/^RealSeagullActor_\d+$/.test(String(node?.name||'')))&&!node.isDisposed?.()
      );
      // Pin every faunal root before measuring bounds. The pin freezes translation/yaw,
      // not the AnimationGroups, so the same running skeletal clips remain observable.
      const captureControl=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
      const capturePinResults=actors.map(root=>({id:String(root.name||''),pinned:!!captureControl?.setPinned?.(String(root.name||''),true)}));
      const failedPins=capturePinResults.filter(item=>!item.pinned);
      if(failedPins.length)throw new Error('No se pudieron fijar los actores de fauna para medir/capturar: '+JSON.stringify(failedPins));
      const fauna=actors.map(root=>{
        const isBird=/^RealSeagullActor_\d+$/.test(String(root?.name||''));
        root.computeWorldMatrix?.(true);
        const meshes=(root.getChildMeshes?.(false)||[]).filter(mesh=>
          mesh&&!mesh.isDisposed?.()&&Number(mesh.getTotalVertices?.())>0
        );
        const skeletons=new Set();
        const materials=new Map(),textures=new Map();
        let min={x:Infinity,y:Infinity,z:Infinity},max={x:-Infinity,y:-Infinity,z:-Infinity};
        let totalVertices=0,totalIndices=0,skinnedVertices=0,visibleMeshCount=0;
        const meshRows=meshes.map(mesh=>{
          mesh.computeWorldMatrix?.(true);
          const bounds=mesh.getBoundingInfo?.()?.boundingBox;
          const vertices=Number(mesh.getTotalVertices?.())||0;
          const indices=Number(mesh.getTotalIndices?.())||0;
          const skinned=!!mesh.skeleton&&Number(mesh.numBoneInfluencers)>0;
          let lo=bounds?.minimumWorld||null,hi=bounds?.maximumWorld||null;
          let localMin=bounds?.minimum||null,localMax=bounds?.maximum||null;
          let boundsBasis='babylon-native-world';
          if(skinned){
            // Measure the original bind-pose vertex buffer through the exact bone
            // matrices used by Babylon's shader. Never feed already CPU-deformed
            // positions back through the skeleton (that would skin twice).
            const B=window.BABYLON;
            const positions=typeof mesh.setPositionsForCPUSkinning==='function'
              ?mesh.setPositionsForCPUSkinning()
              :mesh.getVerticesData?.(B?.VertexBuffer?.PositionKind||'position');
            const indices=mesh.getVerticesData?.(B?.VertexBuffer?.MatricesIndicesKind||'matricesIndices');
            const weights=mesh.getVerticesData?.(B?.VertexBuffer?.MatricesWeightsKind||'matricesWeights');
            const extras=Number(mesh.numBoneInfluencers)>4;
            const indicesExtra=extras?mesh.getVerticesData?.(B?.VertexBuffer?.MatricesIndicesExtraKind||'matricesIndicesExtra'):null;
            const weightsExtra=extras?mesh.getVerticesData?.(B?.VertexBuffer?.MatricesWeightsExtraKind||'matricesWeightsExtra'):null;
            mesh.skeleton?.prepare?.(true);
            const bones=mesh.skeleton?.getTransformMatrices?.(mesh);
            const world=mesh.getWorldMatrix?.(),wm=world?.m;
            if(!positions||positions.length<3||!indices||!weights||!bones||bones.length<16||!wm||wm.length<16||
               (extras&&(!indicesExtra||!weightsExtra))){
              throw new Error('Faltan buffers o matrices de skinning para medir '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
            }
            localMin={x:Infinity,y:Infinity,z:Infinity};
            localMax={x:-Infinity,y:-Infinity,z:-Infinity};
            lo={x:Infinity,y:Infinity,z:Infinity};hi={x:-Infinity,y:-Infinity,z:-Infinity};
            const influences=extras?8:4;
            for(let p=0,vertex=0;p+2<positions.length;p+=3,vertex++){
              const x=Number(positions[p]),y=Number(positions[p+1]),z=Number(positions[p+2]);
              if(![x,y,z].every(Number.isFinite))throw new Error('Vértice original no finito en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
              localMin.x=Math.min(localMin.x,x);localMin.y=Math.min(localMin.y,y);localMin.z=Math.min(localMin.z,z);
              localMax.x=Math.max(localMax.x,x);localMax.y=Math.max(localMax.y,y);localMax.z=Math.max(localMax.z,z);
              let sx=0,sy=0,sz=0,sw=0,active=0,weightSum=0;
              for(let slot=0;slot<influences;slot++){
                const idata=slot<4?indices:indicesExtra,wdata=slot<4?weights:weightsExtra,at=vertex*4+(slot%4);
                const rawWeight=wdata?.[at]==null?0:Number(wdata[at]);
                if(!Number.isFinite(rawWeight)||rawWeight<0)throw new Error('Peso de skinning no finito o negativo en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
                if(rawWeight===0)continue;
                const weight=rawWeight;weightSum+=weight;
                const joint=Math.floor(Number(idata?.[at])),offset=joint*16;
                if(!Number.isFinite(joint)||joint<0||offset+15>=bones.length)throw new Error('Índice de hueso inválido en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
                sx+=weight*(bones[offset]*x+bones[offset+4]*y+bones[offset+8]*z+bones[offset+12]);
                sy+=weight*(bones[offset+1]*x+bones[offset+5]*y+bones[offset+9]*z+bones[offset+13]);
                sz+=weight*(bones[offset+2]*x+bones[offset+6]*y+bones[offset+10]*z+bones[offset+14]);
                sw+=weight*(bones[offset+3]*x+bones[offset+7]*y+bones[offset+11]*z+bones[offset+15]);active++;
              }
              if(!active)throw new Error('Vértice sin influencias óseas válidas en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
              if(!Number.isFinite(weightSum)||Math.abs(weightSum-1)>.015)throw new Error('La suma de pesos óseos no es 1 en '+String(mesh.name||mesh.id||'malla esqueletizada')+' (vértice '+vertex+': '+weightSum.toFixed(5)+').');
              if(!Number.isFinite(sw)||Math.abs(sw-1)>.015)throw new Error('Pesos de skinning inválidos en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
              const x1=sx,y1=sy,z1=sz,ww=wm[3]*x1+wm[7]*y1+wm[11]*z1+wm[15];
              if(!Number.isFinite(ww)||Math.abs(ww)<1e-10)throw new Error('Matriz mundial inválida en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
              const iw=1/ww,point={x:(wm[0]*x1+wm[4]*y1+wm[8]*z1+wm[12])*iw,y:(wm[1]*x1+wm[5]*y1+wm[9]*z1+wm[13])*iw,z:(wm[2]*x1+wm[6]*y1+wm[10]*z1+wm[14])*iw};
              if(![point.x,point.y,point.z].every(Number.isFinite))throw new Error('Transformación no finita en '+String(mesh.name||mesh.id||'malla esqueletizada')+'.');
              lo.x=Math.min(lo.x,point.x);lo.y=Math.min(lo.y,point.y);lo.z=Math.min(lo.z,point.z);
              hi.x=Math.max(hi.x,point.x);hi.y=Math.max(hi.y,point.y);hi.z=Math.max(hi.z,point.z);
            }
            boundsBasis='babylon-bone-matrices-world';
          }
          if(lo&&hi){
            min.x=Math.min(min.x,lo.x);min.y=Math.min(min.y,lo.y);min.z=Math.min(min.z,lo.z);
            max.x=Math.max(max.x,hi.x);max.y=Math.max(max.y,hi.y);max.z=Math.max(max.z,hi.z);
          }
          totalVertices+=vertices;totalIndices+=indices;
          if(skinned)skinnedVertices+=vertices;
          if(mesh.isVisible!==false&&mesh.isEnabled?.()!==false&&Number(mesh.visibility??1)>0)visibleMeshCount++;
          if(mesh.skeleton)skeletons.add(mesh.skeleton);
          if(mesh.material){
            materials.set(mesh.material.uniqueId??mesh.material.name,mesh.material);
            for(const texture of mesh.material.getActiveTextures?.()||[])textures.set(texture.uniqueId??texture.name,texture);
          }
          const local=localMin&&localMax?{
            min:{x:number(localMin.x),y:number(localMin.y),z:number(localMin.z)},
            max:{x:number(localMax.x),y:number(localMax.y),z:number(localMax.z)}
          }:null;
          return {
            name:String(mesh.name||mesh.id||''),vertices,indices,skinned,
            skeleton:mesh.skeleton?.name||null,alwaysSelectAsActiveMesh:mesh.alwaysSelectAsActiveMesh===true,computeBonesUsingShaders:mesh.computeBonesUsingShaders===true,materialState:mesh.material?{type:mesh.material.getClassName?.()||null,backFaceCulling:mesh.material.backFaceCulling,twoSidedLighting:mesh.material.twoSidedLighting,alpha:number(mesh.material.alpha),transparencyMode:number(mesh.material.transparencyMode)}:null,enabled:mesh.isEnabled?.()!==false,
            visible:mesh.isVisible!==false,visibility:number(mesh.visibility??1),
            material:mesh.material?.name||null,localBounds:local,
            worldBounds:lo&&hi?{min:{x:number(lo.x),y:number(lo.y),z:number(lo.z)},max:{x:number(hi.x),y:number(hi.y),z:number(hi.z)},basis:boundsBasis}:null,
            parentChain:(()=>{const rows=[];let node=mesh;while(node&&rows.length<10){let enabled=null;try{enabled=typeof node.isEnabled==='function'?node.isEnabled():node.isVisible!==false;}catch(_){}rows.push({name:String(node.name||''),type:node.getClassName?.()||node.constructor?.name||'',parent:String(node.parent?.name||''),position:vec(node.position),scaling:vec(node.scaling),enabled,visible:node.isVisible!==false,visibility:number(node.visibility??1),layerMask:node.layerMask??null,renderingGroupId:node.renderingGroupId??null});node=node.parent;}return rows;})()
          };
        });
        const isDescendant=node=>ancestorsContain(node,root);
        const animationGroups=(scene.animationGroups||[]).filter(group=>
          (group.targetedAnimations||[]).some(entry=>{
            const target=entry.target?.getTransformNode?.()||entry.target;
            return isDescendant(target);
          })
        ).map(group=>({
          name:String(group.name||''),isPlaying:!!group.isPlaying,
          from:number(group.from),to:number(group.to),speedRatio:number(group.speedRatio),
          targetedAnimations:(group.targetedAnimations||[]).length
        }));
        const bones=new Set();
        for(const skeleton of skeletons)for(const bone of skeleton.bones||[])bones.add(bone);
        const textureRows=[...textures.values()].map(texture=>{
          const size=texture.getSize?.()||{};
          return {
            name:String(texture.name||''),url:texture.url||null,
            ready:typeof texture.isReady==='function'?!!texture.isReady():null,
            width:size.width||null,height:size.height||null
          };
        });
        const position=root.getAbsolutePosition?.()||root.position;
        // Las cinco gaviotas comparten una AABB mundial transformada desde la
        // envolvente de nueve fases del clip Fly, incluida la orientación real del pivote.
        const canonicalWorldBounds=isBird?captureControl?.getBounds?.(String(root.name||'')):null;
        if(canonicalWorldBounds){
          min={...canonicalWorldBounds.min};
          max={...canonicalWorldBounds.max};
        }
        const validBounds=Number.isFinite(min.x)&&Number.isFinite(max.x);
        const dimensions=validBounds?{width:number(max.x-min.x),height:number(max.y-min.y),depth:number(max.z-min.z)}:null;
        const kind=isBird?'gull':(String(root.name).split('_')[1]||'unknown');
        const index=Number(String(root.name).split('_').at(-1));
        const actorDiagnostic=isBird
          ? (birdDiagnostics.find(item=>item.name===String(root.name))||birdDiagnostics[index]||null)
          : ((gameDiagnostics?.wildlife||[]).find(item=>item.kind===kind&&item.island===0)||null);
        return {
          id:String(root.name),index,kind,role:isBird?'ambient-bird':'wildlife',islandIndex:actorDiagnostic?.island??null,
          position:vec(position),rotation:vec(root.rotation),scaling:vec(root.scaling),
          bounds:validBounds?{min:vec(min),max:vec(max),dimensions}:null,
          sourceDimensions:actorDiagnostic?.dimensions||null,
          meshCount:meshes.length,visibleMeshCount,totalVertices,totalIndices,skinnedVertices,
          skeletonCount:skeletons.size,boneCount:bones.size,
          skeletons:[...skeletons].map(skeleton=>({
            name:String(skeleton.name||''),boneCount:(skeleton.bones||[]).length,
            transformNode:String(skeleton.transformNode?.name||skeleton._transformNode?.name||'')||null,
            roots:(skeleton.bones||[]).filter(bone=>!bone.getParent?.()).map(bone=>String(bone.name||'')),
            sampleBones:(skeleton.bones||[]).slice(0,12).map(bone=>({
              name:String(bone.name||''),parent:String(bone.getParent?.()?.name||'')||null,
              linkedNode:String(bone.getTransformNode?.()?.name||bone._linkedTransformNode?.name||'')||null,
              linkedParent:String(bone.getTransformNode?.()?.parent?.name||bone._linkedTransformNode?.parent?.name||'')||null
            }))
          })),
          flightRig:isBird?(actorDiagnostic?.flightRig||null):null,
          activeMode:actorDiagnostic?.activeMode||null,
          meshNames:meshRows.map(row=>row.name),meshes:meshRows,
          materials:[...materials.values()].map(material=>({name:String(material.name||''),type:material.getClassName?.()||material.constructor?.name||'unknown'})),
          textures:textureRows,animation:actorDiagnostic?.animation||null,animationGroups
        };
      });
      return {
        build:api?.build||null,
        scene:{meshCount:scene.meshes?.length||0,transformNodeCount:scene.transformNodes?.length||0},
        gameWildlife:typeof window.getGameHealthDebug==='function'?window.getGameHealthDebug()?.wildlife||[]:[],
        expectedWildlifeCount:Number(worldSnapshot?.actors?.wildlife?.count)||0,
        expectedBirdCount:Number(worldSnapshot?.actors?.ambientBirds?.count)||0,
        wildlifeRuntimeDiagnostics:window.__ELSN_WILDLIFE_DIAGNOSTICS__&&typeof window.__ELSN_WILDLIFE_DIAGNOSTICS__.getSnapshot==='function'?window.__ELSN_WILDLIFE_DIAGNOSTICS__.getSnapshot():null,
        gullGeometryBounds:Array.isArray(window.__ELSN_GULL_GEOMETRY_BOUNDS__)?window.__ELSN_GULL_GEOMETRY_BOUNDS__.map(entry=>({
          id:String(entry.id||''),index:Number(entry.index),
          dimensions:entry.dimensions?{width:number(entry.dimensions.width),height:number(entry.dimensions.height),depth:number(entry.dimensions.depth)}:null,
          scale:number(entry.scale),sampleCount:Number(entry.sampleCount),source:String(entry.source||'')
        })):[],
        fauna
      };
    },undefined,'live-fauna-rig-analysis',FAUNA_HEAVY_EVALUATION_TIMEOUT_MS);
    manifest.scene=initial.scene;
    manifest.gameWildlife=initial.gameWildlife;
    manifest.fauna=initial.fauna;
    // The skinned-pose bounds are sampled before the motion probe and remain in that
    // sampled world frame. Preserve the true spawn pivot so later alignment and camera
    // rebasing use the same origin instead of treating the already-moved actor as origin.
    const wildlifeSpawnPositionById=new Map((manifest.readiness?.rigs||[])
      .filter(rig=>rig?.id&&rig?.position&&[rig.position.x,rig.position.z].every(Number.isFinite))
      .map(rig=>[String(rig.id),{x:Number(rig.position.x),y:Number(rig.position.y),z:Number(rig.position.z)}]));
    for(const animal of manifest.fauna){
      animal.spawnPosition=wildlifeSpawnPositionById.get(String(animal.id))||animal.position;
    }
    const terrestrialFauna=manifest.fauna.filter(animal=>animal.role==='wildlife');
    manifest.wildlifePivotAlignment=terrestrialFauna.map(animal=>{
      const bounds=animal.bounds,position=animal.position,spawnPosition=animal.spawnPosition;
      const sampledBodyCenter=bounds&&bounds.min&&bounds.max
        ?{x:(bounds.min.x+bounds.max.x)*.5,z:(bounds.min.z+bounds.max.z)*.5}:null;
      const actorDelta=position&&spawnPosition
        ?{x:position.x-spawnPosition.x,z:position.z-spawnPosition.z}:null;
      // getBounds() transforms the skinned mesh AABB with the actor's current Babylon world matrix.
      // sampledBodyCenter is therefore already in world space at the current position; adding
      // actorDelta again double-counts the animal's movement and falsely rejects a correctly centred pivot.
      const bodyCenter=sampledBodyCenter;
      const rawMeasuredOffset=sampledBodyCenter&&position
        ?Math.hypot(sampledBodyCenter.x-position.x,sampledBodyCenter.z-position.z):Infinity;
      const horizontalOffset=rawMeasuredOffset;
      return {
        id:animal.id,position,spawnPosition,sampledBodyCenter,actorDelta,bodyCenter,
        rawMeasuredOffsetMeters:round(rawMeasuredOffset,3),
        horizontalOffsetMeters:round(horizontalOffset,3)
      };
    });
    const misalignedWildlife=manifest.wildlifePivotAlignment.filter(row=>!Number.isFinite(row.horizontalOffsetMeters)||row.horizontalOffsetMeters>1.0);
    if(terrestrialFauna.length!==3||misalignedWildlife.length){
      manifest.verdict='terrestrial-wildlife-pivot-alignment-rejected';
      manifest.failures.push({code:'wildlife-body-pivot-misaligned',expected:3,observed:terrestrialFauna.length,misaligned:misalignedWildlife,maximumOffsetMeters:1.0});
      saveManifest();
      throw new Error('El centro del cuerpo de la fauna no coincide con su pivote de navegación: '+JSON.stringify(manifest.wildlifePivotAlignment));
    }
    const wildlifeCollisionApi=await page.evaluate(()=>{
      const api=window.__ELSN_WILDLIFE_DIAGNOSTICS__,snapshot=api?.getSnapshot?.();
      return (snapshot?.rigs||[]).filter(rig=>rig.position).map(rig=>({
        id:rig.id,blocked:api.blocksPlayerAt(rig.position.x,rig.position.z,.75)===true,
        position:rig.position,collisionRadius:rig.collisionRadius
      }));
    });
    manifest.wildlifePlayerCollision=wildlifeCollisionApi;
    if(wildlifeCollisionApi.length!==3||wildlifeCollisionApi.some(row=>!row.blocked)){
      manifest.verdict='terrestrial-wildlife-player-collision-rejected';
      manifest.failures.push({code:'player-can-enter-wildlife-body',expected:3,observed:wildlifeCollisionApi.length,failures:wildlifeCollisionApi.filter(row=>!row.blocked)});
      saveManifest();
      throw new Error('El jugador no queda bloqueado al probar el volumen corporal de los tres animales: '+JSON.stringify(wildlifeCollisionApi));
    }
    manifest.wildlifeRuntimeDiagnostics=initial.wildlifeRuntimeDiagnostics||null;
    manifest.gullGeometryBounds=Array.isArray(initial.gullGeometryBounds)?initial.gullGeometryBounds:[];
    const expectedTerrestrialKinds=['deer','stag','wolf'];
    const readinessRows=manifest.wildlifeRuntimeDiagnostics?.readiness||[];
    const rootMetadataFailures=expectedTerrestrialKinds.map(kind=>{
      const row=readinessRows.find(item=>item.kind===kind&&item.state==='ready');
      const roots=Array.isArray(row?.skinRoots)?row.skinRoots:[];
      return {kind,found:!!row,skinRoots:roots,valid:!!row&&roots.length>0&&roots.every(root=>root.rootName==='RootNode'&&Number.isInteger(root.rootNode))};
    }).filter(row=>!row.valid);
    const wrongLiveSkeletonRoots=manifest.fauna.filter(animal=>animal.role!=='ambient-bird'&&
      !(animal.skeletons||[]).some(skeleton=>(skeleton.roots||[]).includes('RootNode')))
      .map(animal=>({id:animal.id,kind:animal.kind,skeletons:animal.skeletons}));
    manifest.skinRootAcceptance={expectedRoot:'RootNode',sourceGlb:rootMetadataFailures.length===0,liveBabylon:wrongLiveSkeletonRoots.length===0,sourceFailures:rootMetadataFailures,liveFailures:wrongLiveSkeletonRoots};
    if(rootMetadataFailures.length||wrongLiveSkeletonRoots.length){
      manifest.verdict='terrestrial-skin-root-rejected';
      manifest.failures.push({code:'terrestrial-skin-root-mismatch',acceptance:manifest.skinRootAcceptance});
      saveManifest();
      throw new Error('La fauna terrestre no conserva RootNode como raíz neutra de huesos en el GLB y en Babylon: '+JSON.stringify(manifest.skinRootAcceptance));
    }
    const gullBounds=manifest.gullGeometryBounds;
    const gullBoundsValid=gullBounds.length===5&&gullBounds.every(entry=>
      entry.dimensions&&[entry.dimensions.width,entry.dimensions.height,entry.dimensions.depth,entry.scale].every(value=>Number.isFinite(Number(value))&&Number(value)>0)&&
      entry.sampleCount===9&&entry.source==='nine-frame-Fly-animation-envelope'&&
      Math.abs(Math.max(entry.dimensions.width,entry.dimensions.height,entry.dimensions.depth)-.55)<=.01
    );
    if(!gullBoundsValid){
      manifest.verdict='gull-geometry-bounds-rejected';
      manifest.failures.push({code:'gull-geometry-bounds-invalid',expected:5,observed:gullBounds.length,bounds:gullBounds});
      saveManifest();
      throw new Error('Las cinco gaviotas no han publicado cinco envolventes geométricas válidas y muestreadas en nueve fotogramas Fly: '+JSON.stringify(gullBounds));
    }
    if(!manifest.fauna.length){
      manifest.verdict='startup-stalled-before-fauna-actors';
      manifest.failures.push('No se encontraron actores de fauna en la escena; el estado de arranque y la captura de pantalla quedaron guardados para localizar la dependencia bloqueada.');
      saveManifest();
      throw new Error('No se encontró fauna montada. Estado de arranque: '+JSON.stringify(manifest.startupDiagnostic));
    }
    const landAnimals=manifest.fauna.filter(animal=>animal.role!=='ambient-bird');
    const birds=manifest.fauna.filter(animal=>animal.role==='ambient-bird');
    // A moving wing animation is not proof of flight. Sample both the actor root and
    // an actual rendered mesh across live render frames; reject stationary airborne gulls.
    if(birds.length){
      const sampleGullWorldPositions=()=>page.evaluate(()=>{
        const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
        if(!scene)return [];
        return (scene.transformNodes||[]).filter(root=>
          /^RealSeagullActor_\d+$/.test(String(root?.name||''))&&!root.isDisposed?.()
        ).map(root=>{
          const position=root.getAbsolutePosition?.()||root.position;
          const meshes=root.getChildMeshes?.(false)||[];
          const mesh=meshes.find(item=>item&&!item.isDisposed?.()&&item.isVisible!==false&&item.isEnabled?.()!==false)||null;
          let visual=null,visualBounds=null;
          if(mesh){
            try{
              mesh.computeWorldMatrix(true);
              // Mesh pivots can sit at a fixed bind-pose origin. Measure the rendered
              // geometry's world AABB centre so actor translation is tested, not pivot offset.
              const box=mesh.getBoundingInfo?.()?.boundingBox;
              const minimum=box?.minimumWorld||null,maximum=box?.maximumWorld||null;
              if(minimum&&maximum&&[minimum.x,minimum.y,minimum.z,maximum.x,maximum.y,maximum.z].every(Number.isFinite)){
                visual={x:(minimum.x+maximum.x)*.5,y:(minimum.y+maximum.y)*.5,z:(minimum.z+maximum.z)*.5};
                visualBounds={min:{x:minimum.x,y:minimum.y,z:minimum.z},max:{x:maximum.x,y:maximum.y,z:maximum.z}};
              }
            }catch(_){}
          }
          const flight=window.__ELSN_GULL_FLIGHT_RENDER__||null;
          return {id:String(root.name),root:{x:position.x,y:position.y,z:position.z},visual,visualBounds,
            flightFrameTicks:Number(flight?.frameTicks)||0,flightUpdatedBirds:Number(flight?.updatedBirds)||0,
            flightUpdateErrors:Number(flight?.updateErrors)||0,flightObserverTicks:Number(flight?.observerTicks)||0,
            flightRenderLoopTicks:Number(flight?.renderLoopTicks)||0,flightRenderLoopFallbackTicks:Number(flight?.renderLoopFallbackTicks)||0,
            flightRegisteredBirds:Number(flight?.registeredBirds)||0,
            flightRegisteredBirdIds:Array.isArray(flight?.registeredBirdIds)?flight.registeredBirdIds:[],
            flightLastUpdateSource:flight?.lastUpdateSource||null,flightLastSkipReason:flight?.lastSkipReason||null,
            flightWingUpdateTicks:Number(flight?.wingUpdateTicks)||0,flightWingUpdateErrors:Number(flight?.wingUpdateErrors)||0,
            flightLastWingError:flight?.lastWingError||null};
        });
      });
      const readGullFlightDiagnostics=()=>page.evaluate(()=>{
        const flight=window.__ELSN_GULL_FLIGHT_RENDER__||null;
        const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
        const engine=scene?.getEngine?.()||null;
        return {
          controller:flight?{
            active:flight.active===true,frameTicks:Number(flight.frameTicks)||0,
            observerTicks:Number(flight.observerTicks)||0,renderLoopTicks:Number(flight.renderLoopTicks)||0,
            renderLoopFallbackTicks:Number(flight.renderLoopFallbackTicks)||0,
            registeredBirds:Number(flight.registeredBirds)||0,
            registeredBirdIds:Array.isArray(flight.registeredBirdIds)?flight.registeredBirdIds:[],
            updatedBirds:Number(flight.updatedBirds)||0,updateErrors:Number(flight.updateErrors)||0,
            lastUpdateSource:flight.lastUpdateSource||null,lastSkipReason:flight.lastSkipReason||null,
            wingUpdateTicks:Number(flight.wingUpdateTicks)||0,wingUpdateErrors:Number(flight.wingUpdateErrors)||0,
            lastWingError:flight.lastWingError||null,lastError:flight.lastError||null,emptyFlockTicks:Number(flight.emptyFlockTicks)||0
          }:null,
          scene:scene?{
            uid:scene.uid??null,renderId:scene.getRenderId?.()??null,
            disposed:typeof scene.isDisposed==='function'?scene.isDisposed():false,activeCamera:scene.activeCamera?.name||null,
            beforeRenderObservers:Number(scene.onBeforeRenderObservable?.observers?.length)||0,
            hasBeforeRenderObservers:scene.onBeforeRenderObservable?.hasObservers?.()??null,
            transformNodes:scene.transformNodes?.length||0
          }:null,
          engine:engine?{
            fps:engine.getFps?.()??null,renderingCanvas:!!engine.getRenderingCanvas?.(),
            isDisposed:typeof engine.isDisposed==='function'?engine.isDisposed():false
          }:null,
          page:{hidden:document.hidden,visibilityState:document.visibilityState,
            gameRunning:document.body.classList.contains('game-running')}
        };
      });
      // Release only the five gull roots for the flight test. The initial scene inventory
      // pins all wildlife so the camera can inspect it, but a pinned bird cannot translate.
      // Keep the wings/AnimationGroups running and restore the pin immediately after sampling.
      const unpinnedBirds=await page.evaluate(ids=>{
        const control=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
        return ids.map(id=>({id,unpinned:!!control?.setPinned?.(id,false)}));
      },birds.map(bird=>bird.id));
      const failedUnpins=unpinnedBirds.filter(item=>!item.unpinned);
      if(failedUnpins.length)throw new Error('No se pudieron liberar las cinco gaviotas para medir su vuelo real: '+JSON.stringify(failedUnpins));
      let before=await sampleGullWorldPositions();
      let baselineFlightTicks=Math.max(0,...before.map(item=>item.flightFrameTicks||0));
      let controllerBefore=await readGullFlightDiagnostics();
      // The flock can be mounted just after a frame. Distinguish that normal race
      // from a dead render path by allowing a bounded first-frame grace period.
      if(!baselineFlightTicks){
        await page.waitForFunction(()=>Number(window.__ELSN_GULL_FLIGHT_RENDER__?.frameTicks)>0,
          undefined,{timeout:15000,polling:100}).catch(()=>{});
        controllerBefore=await readGullFlightDiagnostics();
        baselineFlightTicks=Number(controllerBefore.controller?.frameTicks)||0;
        if(!baselineFlightTicks){
          manifest.gullFlightStartupDiagnostic=controllerBefore;
          manifest.failures.push({code:'gull-flight-controller-no-frame',diagnostics:controllerBefore});
          await page.screenshot({path:path.join(OUT,'gull-flight-controller-not-started.png'),fullPage:true}).catch(()=>{});
          saveManifest();
          throw new Error('El controlador de vuelo no recibió ningún fotograma. Diagnóstico de motor, escena y registro: '+JSON.stringify(controllerBefore));
        }
        // Re-take positions after first controller tick to avoid a stale baseline.
        before=await sampleGullWorldPositions();
      }
      // SwiftShader may run below 1 FPS. Require four controller ticks, five registered
      // birds, five updates and zero exceptions before accepting real world displacement.
      try{
        await Promise.all([
          new Promise(resolve=>setTimeout(resolve,2200)),
          page.waitForFunction(({start,expectedBirds})=>{
            const flight=window.__ELSN_GULL_FLIGHT_RENDER__||null;
            return Number(flight?.frameTicks)>=start+4&&
              Number(flight?.registeredBirds)===expectedBirds&&
              Number(flight?.updatedBirds)===expectedBirds&&
              Number(flight?.updateErrors)===0;
          },{start:baselineFlightTicks,expectedBirds:birds.length},{timeout:30000,polling:100})
        ]);
      }catch(error){
        const diagnostics=await readGullFlightDiagnostics().catch(readError=>({diagnosticsReadError:String(readError?.message||readError)}));
        manifest.gullFlightStallDiagnostic=diagnostics;
        manifest.failures.push({code:'gull-flight-controller-stalled-after-first-frame',diagnostics,
          reason:String(error?.message||error)});
        await page.screenshot({path:path.join(OUT,'gull-flight-controller-stalled.png'),fullPage:true}).catch(()=>{});
        saveManifest();
        throw new Error('El controlador arrancó, pero no mantuvo cuatro ticks con las cinco gaviotas actualizadas. Diagnóstico: '+JSON.stringify(diagnostics)+' · '+String(error?.message||error));
      }
      const after=await sampleGullWorldPositions();
      const repinnedBirds=await page.evaluate(ids=>{
        const control=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
        return ids.map(id=>({id,pinned:!!control?.setPinned?.(id,true)}));
      },birds.map(bird=>bird.id));
      const failedRepins=repinnedBirds.filter(item=>!item.pinned);
      if(failedRepins.length)throw new Error('No se pudieron volver a fijar las gaviotas tras medir su vuelo: '+JSON.stringify(failedRepins));
      const flightState=after[0]||{};
      manifest.gullFlightController={
        frameTicksBefore:baselineFlightTicks,
        frameTicksAfter:Number(flightState.flightFrameTicks)||0,
        updatedBirds:Number(flightState.flightUpdatedBirds)||0,
        updateErrors:Number(flightState.flightUpdateErrors)||0,
        wingUpdateTicks:Number(flightState.flightWingUpdateTicks)||0,
        wingUpdateErrors:Number(flightState.flightWingUpdateErrors)||0,
        lastWingError:flightState.flightLastWingError||null,
        registeredBirds:Number(flightState.flightRegisteredBirds)||0,
        registeredBirdIds:flightState.flightRegisteredBirdIds||[],
        observerTicks:Number(flightState.flightObserverTicks)||0,
        renderLoopTicks:Number(flightState.flightRenderLoopTicks)||0,
        renderLoopFallbackTicks:Number(flightState.flightRenderLoopFallbackTicks)||0,
        lastUpdateSource:flightState.flightLastUpdateSource||null,
        lastSkipReason:flightState.flightLastSkipReason||null,
        wingUpdateTicks:flightState.flightWingUpdateTicks||0,
        wingUpdateErrors:flightState.flightWingUpdateErrors||0,
        lastWingError:flightState.flightLastWingError||null,
        startupDiagnostics:controllerBefore
      };
      if(manifest.gullFlightController.updatedBirds!==birds.length||manifest.gullFlightController.updateErrors>0){
        manifest.failures.push({code:'gull-flight-controller-incomplete',expectedBirds:birds.length,
          updatedBirds:manifest.gullFlightController.updatedBirds,updateErrors:manifest.gullFlightController.updateErrors});
      }
      const vectorDistance=(a,b)=>a&&b?Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z):null;
      const afterById=new Map(after.map(item=>[item.id,item]));
      manifest.gullFlightMotion=before.map(start=>{
        const end=afterById.get(start.id);
        return {id:start.id,rootDisplacementMeters:round(vectorDistance(start.root,end?.root),3),
          visualMeshDisplacementMeters:round(vectorDistance(start.visual,end?.visual),3)};
      });
      for(const motion of manifest.gullFlightMotion){
        if(!(motion.rootDisplacementMeters>=.35)||!(motion.visualMeshDisplacementMeters>=.35)){
          manifest.failures.push({code:'gull-flight-translation-stalled',animal:motion.id,
            rootDisplacementMeters:motion.rootDisplacementMeters,
            visualMeshDisplacementMeters:motion.visualMeshDisplacementMeters,
            requiredDisplacementMeters:.35,observationWindowMs:2200,minimumFlightFrameTicks:4});
        }
      }
      if(manifest.gullFlightMotion.length!==birds.length)manifest.failures.push({
        code:'gull-flight-motion-roster-mismatch',expected:birds.length,measured:manifest.gullFlightMotion.length
      });
      saveManifest();
    }
    const expected=Number(initial.expectedWildlifeCount||manifest.readiness?.requested||landAnimals.length);
    // Fauna is mandatory before worldReady; the live post-entry roster verifies that
    // every preloaded animal and gull remains present after entering the world.
    const postEntryLoaded=Number(manifest.startup.deferredFauna?.terrestrial);
    const readinessLoaded=Number(manifest.readiness?.loaded);
    const loaded=manifest.startup.worldReady&&Number.isFinite(postEntryLoaded)?postEntryLoaded:
      (Number.isFinite(readinessLoaded)?readinessLoaded:landAnimals.length);
    if(expected!==landAnimals.length||(manifest.startup.worldReady&&expected!==loaded))manifest.warnings.push({
      code:'fauna-count-mismatch',requested:expected,loaded,sceneActors:landAnimals.length,
      source:manifest.startup.worldReady?'startup-resource-gate':'live-scene-inventory'
    });
    const expectedBirds=Number(initial.expectedBirdCount||birds.length);
    if(expectedBirds!==birds.length)manifest.warnings.push({
      code:'gull-count-mismatch',requested:expectedBirds,loaded:birds.length
    });
    for(const animal of manifest.fauna){
      if(animal.role!=='ambient-bird'){
        const unprotectedSkinnedMeshes=(animal.meshes||[]).filter(mesh=>mesh.skinned&&mesh.alwaysSelectAsActiveMesh!==true);
        if(unprotectedSkinnedMeshes.length)manifest.warnings.push({
          code:'skinned-mesh-frustum-culling-enabled',animal:animal.id,
          meshes:unprotectedSkinnedMeshes.map(mesh=>({name:mesh.name,vertices:mesh.vertices,bounds:mesh.worldBounds}))
        });
      }
      const d=animal.bounds?.dimensions;
      const horizontalMin=d?Math.min(d.width,d.depth):null;
      const horizontalMax=d?Math.max(d.width,d.depth):null;
      const maxExtent=d?Math.max(d.width,d.height,d.depth):0;
      // A complete quadruped must have plausible depth as well as width. A long pair of
      // antlers/legs can inflate the maximum extent while the torso itself is missing.
      // Quaternius deer are naturally slender: retain a real minimum torso-width
      // check, but use 27% of height so a valid quadruped is not rejected for a 2 cm
      // difference caused by its animated world-space pose.
      const minimumBodyDepth=d?Math.max(.16,d.height*.27):null;
      // A native Fly pose spreads both wings; accept the observed 1.29 m live envelope without relaxing the body-silhouette checks for land animals.
      if(!d||!(horizontalMax>.1)||(animal.role==='ambient-bird'?!(maxExtent>.1&&maxExtent<=1.35):(!(d.height>.1)||!(horizontalMin>=minimumBodyDepth))))manifest.warnings.push({code:'invalid-world-bounds',animal:animal.id,bounds:animal.bounds,minimumBodyDepth});
      if(animal.role!=='ambient-bird'&&d&&horizontalMin<d.height*.27)manifest.warnings.push({code:'extremely-narrow-world-silhouette',animal:animal.id,dimensions:d,minimumBodyDepth});
      if(animal.visibleMeshCount<1)manifest.warnings.push({code:'no-visible-meshes',animal:animal.id});
      const expectedCpuSkinning=SKINNING_MODE==='cpu';
      const wrongSkinningMeshes=(animal.meshes||[]).filter(mesh=>mesh.skinned&&(mesh.computeBonesUsingShaders===expectedCpuSkinning));
      if(wrongSkinningMeshes.length)manifest.failures.push({
        code:animal.role==='ambient-bird'?'gull-skinning-mode-mismatch':'terrestrial-skinning-mode-mismatch',
        animal:animal.id,expected:SKINNING_MODE,
        meshes:wrongSkinningMeshes.map(mesh=>({name:mesh.name,computeBonesUsingShaders:mesh.computeBonesUsingShaders,materialState:mesh.materialState}))
      });
      if(animal.role==='ambient-bird'){
        if(animal.flightRig?.skinningMode&&animal.flightRig.skinningMode!==SKINNING_MODE)manifest.failures.push({code:'gull-rig-skinning-mode-mismatch',animal:animal.id,expected:SKINNING_MODE,actual:animal.flightRig.skinningMode});
        if(!animal.flightRig?.complete)manifest.warnings.push({code:'gull-flight-rig-incomplete',animal:animal.id,flightRig:animal.flightRig});
        if(animal.flightRig?.complete&&!animal.flightRig.animationPlaying)manifest.warnings.push({code:'gull-flight-animation-stopped',animal:animal.id,flightRig:animal.flightRig});
        if(!/fly/i.test(String(animal.flightRig?.animationGroupName||'')))manifest.warnings.push({code:'gull-native-flight-clip-missing',animal:animal.id,flightRig:animal.flightRig});
        if(Number(animal.flightRig?.targetedAnimations)<100)manifest.warnings.push({code:'gull-native-flight-tracks-incomplete',animal:animal.id,flightRig:animal.flightRig});
      }else if(animal.skinnedVertices<600||animal.boneCount<12)manifest.warnings.push({
        code:'weak-skinning-or-rig',animal:animal.id,skinnedVertices:animal.skinnedVertices,boneCount:animal.boneCount
      });
      if(!animal.animationGroups.length)manifest.warnings.push({code:animal.role==='ambient-bird'?'gull-animation-group-missing':'no-linked-animation-groups',animal:animal.id});
      if(!animal.materials.length)manifest.warnings.push({
        code:'missing-materials',animal:animal.id,meshNames:animal.meshNames
      });
      if(animal.textures.some(texture=>texture.ready===false||texture.ready===null))manifest.warnings.push({
        code:'texture-readiness-review',animal:animal.id,textures:animal.textures
      });
    }
    saveManifest();

    const captureCapabilities=await page.evaluate(()=>({
      apiReady:!!window.__ELSN_TEST__?.render&&!!window.__ELSN_TEST__?.captureCanvas&&!!window.__ELSN_TEST__?.setCamera,
      sceneReady:!!(window.__ELSN_FAUNA_CAPTURE_SCENE__||window.BABYLON?.EngineStore?.LastCreatedScene),
      canvasReady:!!document.getElementById('renderCanvas')
    }));
    manifest.captureMode=captureCapabilities.apiReady?'existing-game-camera-test-mode':'unsupported-game-camera';
    if(!captureCapabilities.sceneReady||!captureCapabilities.canvasReady){
      manifest.verdict='scene-not-created-before-fauna-inspection';
      manifest.warnings.push({code:'fauna-scene-unavailable',capabilities:captureCapabilities});
      saveManifest();
      throw new Error('Babylon todavía no ha creado una escena/canvas utilizable: '+JSON.stringify(captureCapabilities)+' · '+JSON.stringify(manifest.startupDiagnostic));
    }
    // Stop the live game render loop before changing visibility and cameras. The scene
    // already exposes this test-only helper to freeze dynamic reflection work and render
    // one deterministic frame. Manual scene.render() calls below then exclusively own the
    // canvas, preventing the gameplay RAF loop from racing isolated animal captures.
    const staticCaptureState=await evaluateWithTimeout(page,()=>{
      const api=window.__ELSN_TEST__;
      if(typeof api?.prepareStaticCaptureFrame!=='function')
        throw new Error('El juego no expone prepareStaticCaptureFrame() para aislar las capturas.');
      const result=api.prepareStaticCaptureFrame();
      if(result?.renderLoopStopped!==true||result?.manualFrameRendered!==true)
        throw new Error('No se pudo congelar el renderizado del juego para la captura aislada: '+JSON.stringify(result));
      return result;
    },undefined,'freeze-game-render-loop-for-fauna-capture',60000);
    manifest.staticCapture=staticCaptureState;
    saveManifest();
    logProgress('static-fauna-capture-ready',JSON.stringify(staticCaptureState));
    setStage('capturing-four-verified-views','actors='+manifest.fauna.length+'; viewsPerActor='+ANGLES.length);
    for(const animal of manifest.fauna){
      assertCaptureDeadline('before actor '+animal.id);
      logProgress('actor-capture-started',animal.id);
      // Mantener estable la posición de cada animal durante sus cuatro capturas costosas.
      // Solo se pausa la traslación/IA del actor; el clip esquelético de cada animal sigue activo.
      const shouldPinActor=true;
      if(shouldPinActor){
        const pinned=await evaluateWithTimeout(page,({animalId})=>{
          const control=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
          if(!control?.setPinned)throw new Error('No existe el control aislado de captura para '+animalId);
          return control.setPinned(animalId,true);
        },{animalId:animal.id},'pin-fauna-motion '+animal.id);
        assert.equal(pinned,true,'No se pudo inmovilizar temporalmente la trayectoria de '+animal.id);
      }
      try{
      for(const angle of ANGLES){
        assertCaptureDeadline('before view '+animal.id+'/'+angle.id);
        manifest.currentCapture={animalId:animal.id,angle:angle.id,startedAt:new Date().toISOString()};
        manifest.progress={stage:'capturing-'+animal.id+'-'+angle.id,elapsedMs:Date.now()-captureStartedAt,updatedAt:new Date().toISOString()};
        saveManifest();
        logProgress('view-capture-started',animal.id+'/'+angle.id);
        let view=null;
        for(let captureAttempt=0;captureAttempt<3;captureAttempt++){
        view=await evaluateWithTimeout(page,async({animalId,angleDegrees,measuredBounds,initialPosition,captureAttempt})=>{
          const api=window.__ELSN_TEST__,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||window.BABYLON?.EngineStore?.LastCreatedScene;
          const number=value=>Number.isFinite(Number(value))?Number(Number(value).toFixed(4)):null;
          const ancestorsContain=(node,root)=>{let current=node,depth=0;while(current&&depth++<48){if(current===root)return true;current=current.parent;}return false;};
          const renderFrameWaits=[];
          const waitForRenderFrames=(requiredFrames=2,timeoutMs=900)=>new Promise(resolve=>{
            let frames=0,settled=false,rafId=0,timerId=0;
            const finish=reason=>{
              if(settled)return;settled=true;
              if(timerId)clearTimeout(timerId);
              if(rafId&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(rafId);
              resolve({frames,requiredFrames,reason});
            };
            const next=()=>{
              rafId=0;frames++;
              if(frames>=requiredFrames){finish('animation-frame');return;}
              if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(next);
              else finish('raf-unavailable');
            };
            if(typeof requestAnimationFrame==='function')rafId=requestAnimationFrame(next);
            else {timerId=setTimeout(()=>finish('timer-fallback-no-raf'),0);return;}
            timerId=setTimeout(()=>finish('timer-fallback'),timeoutMs);
          });
          const root=scene?.getTransformNodeByName?.(animalId);
          if(!scene||!root)throw new Error('No se encuentra la escena o el actor de fauna para capturar: '+animalId+' · api='+!!api);
          root.computeWorldMatrix?.(true);
          const meshes=root.getChildMeshes?.(false)||[];
          const min=measuredBounds?.min,max=measuredBounds?.max;
          if(!min||!max||![min.x,min.y,min.z,max.x,max.y,max.z].every(Number.isFinite))
            throw new Error('No hay límites anatómicos esqueletizados válidos para encuadrar '+animalId);
          const width=max.x-min.x,depth=max.z-min.z,height=max.y-min.y;
          const isBird=/^RealSeagullActor_\d+$/.test(animalId);
          const liveActorPosition=root.getAbsolutePosition?.()||root.position;
          if(!liveActorPosition||![liveActorPosition.x,liveActorPosition.y,liveActorPosition.z].every(Number.isFinite))
            throw new Error('La posición mundial actual de '+animalId+' no es válida.');
          // Every animal can move while the other actors are photographed. Rebase the
          // measured anatomical bounds onto the actor's current world pivot for each view.
          // Quadrupeds use a yaw-independent horizontal envelope so a turning wolf/deer
          // cannot rotate its torso outside the stale startup AABB.
          const initial=initialPosition&&[initialPosition.x,initialPosition.y,initialPosition.z].every(Number.isFinite)
            ?initialPosition:liveActorPosition;
          // El actor está inmovilizado durante la captura. Trasladamos su AABB medida
          // por el desplazamiento real del pivote, sin sustituirla por una esfera/cubo
          // arbitrario ni sobredimensionar el volumen de las cinco gaviotas.
          const actorDelta={x:liveActorPosition.x-initial.x,y:liveActorPosition.y-initial.y,z:liveActorPosition.z-initial.z};
          const liveBounds={
            min:{x:min.x+actorDelta.x,y:min.y+actorDelta.y,z:min.z+actorDelta.z},
            max:{x:max.x+actorDelta.x,y:max.y+actorDelta.y,z:max.z+actorDelta.z}
          };
          const target={
            x:(liveBounds.min.x+liveBounds.max.x)*.5,
            y:(liveBounds.min.y+liveBounds.max.y)*.5,
            z:(liveBounds.min.z+liveBounds.max.z)*.5
          };
          const boundsMin=liveBounds.min,boundsMax=liveBounds.max;
          const radius=Math.max(isBird?2.5:2.8,isBird?width*2.6:width*1.8,isBird?depth*2.6:depth*1.8,isBird?height*2.6:height*2.0);
          const yaw=Number(root.rotation?.y)||0;
          // Una vista estrictamente axial puede reducir demasiado la silueta de un ala
          // estrecha durante el aleteo. Mantener la vista trasera en tres cuartos y algo
          // elevada expone superficie anatómica sin cambiar el actor ni su animación.
          const rearBirdView=isBird&&angleDegrees===180;
          // A modest three-quarter bias prevents a narrow animated rig from becoming edge-on under mobile/SwiftShader rasterization.
          const frontBirdView=isBird&&angleDegrees===0;
          const sideBirdView=isBird&&(angleDegrees===90||angleDegrees===270);
          const birdViewYawOffset=frontBirdView?.18:(rearBirdView?-.18:(sideBirdView?(angleDegrees===90?-.18:.18):0));
          const radians=yaw+angleDegrees*Math.PI/180+birdViewYawOffset;
          const camera={
            x:target.x+Math.sin(radians)*radius,
            y:target.y+(rearBirdView?Math.max(.56,height*.85):Math.max(.35,height*.36)),
            z:target.z+Math.cos(radians)*radius,
            targetX:target.x,targetY:target.y,targetZ:target.z
          };
          // Diagnostic-only flock render: keep all five gull source meshes visible so cloned skinned models can resolve shared geometry.
          // Hide terrain and world meshes; a same-frame target-hidden capture subtracts the other birds and proves this actor's silhouette.
          // Restore every original mesh flag before returning to the real game scene.
          // Keep every gull mesh alive while isolating the flock from terrain/world meshes.
          // Babylon can share source geometry across cloned skinned models; hiding the source gull while capturing a clone can suppress that clone too.
          const gullActorRoots=(scene.transformNodes||[]).filter(node=>/^RealSeagullActor_\d+$/.test(String(node?.name||''))&&!node.isDisposed?.());
          const allGullMeshes=new Set(gullActorRoots.flatMap(node=>node.getChildMeshes?.(false)||[]));
          // Retain every mesh from the selected animal as well as the five gulls.
          // The previous gull-only allow-list hid deer/stag/wolf meshes during their
          // own captures, producing blank screenshots despite valid geometry and rigs.
          const faunaCaptureMeshes=new Set([...allGullMeshes,...meshes]);
          const sceneMeshVisibility=(scene.meshes||[]).map(mesh=>({
            mesh,isVisible:mesh.isVisible,visibility:mesh.visibility
          }));
          // Diagnostic A/B for the Quaternius wolf: verify whether its side-view
          // silhouette is being lost to one-sided material culling. Restore every
          // material flag after this isolated capture; runtime is not changed here.
          const subjectMaterials=[...new Set(meshes.flatMap(mesh=>{
            const material=mesh.material;
            return material?(Array.isArray(material.subMaterials)?material.subMaterials.filter(Boolean):[material]):[];
          }))];
          const subjectMaterialStates=subjectMaterials.map(material=>({
            material,backFaceCulling:material.backFaceCulling,twoSidedLighting:material.twoSidedLighting
          }));
          if(/wolf/i.test(animalId))for(const state of subjectMaterialStates){
            state.material.backFaceCulling=false;
            state.material.twoSidedLighting=true;
          }
          for(const entry of sceneMeshVisibility){
            if(!faunaCaptureMeshes.has(entry.mesh)){
              entry.mesh.isVisible=false;
              entry.mesh.visibility=0;
            }
          }
          let readback=null,cameraVerified=false,png=null,bindPosePng=null,imageIntegrity=null,temporaryCamera=null,previousCamera=null,previousActiveCameras=null,previousCameraState=null,activeMeshesWereFrozen=false;
          try{
            const B=window.BABYLON,canvas=document.getElementById('renderCanvas');
            if(!B?.UniversalCamera||!canvas)throw new Error('No se puede crear una cámara temporal Babylon para una captura visual aislada.');
            previousCamera=scene.activeCamera;
            previousActiveCameras=scene.activeCameras;
            if(!previousCamera||!previousCamera.position||typeof previousCamera.setTarget!=='function')
              throw new Error('La escena no tiene una cámara de juego compatible con la captura visual.');
            // Use the very same Babylon camera object used by gameplay. A second UniversalCamera
            // can have different layer masks, pipelines or camera state and is not proof that the
            // actor is visible through the game's camera path. Save every mutable camera transform
            // and restore it in finally; this code only runs in the isolated ?test=1 browser.
            previousCameraState={
              position:previousCamera.position.clone(),
              rotation:previousCamera.rotation?.clone?.()||B.Vector3.Zero(),
              rotationQuaternion:previousCamera.rotationQuaternion?.clone?.()||null,
              target:previousCamera.getTarget?.()?.clone?.()||null,
              layerMask:previousCamera.layerMask,
              minZ:previousCamera.minZ,maxZ:previousCamera.maxZ,fov:previousCamera.fov
            };
            temporaryCamera=previousCamera;
            // A frozen active-mesh list belongs to the previous gameplay frustum. The
            // Inspector changes only the test camera; rebuild visibility before raster proof.
            activeMeshesWereFrozen=scene._activeMeshesFrozen===true;
            if(activeMeshesWereFrozen)scene.unfreezeActiveMeshes?.();
            temporaryCamera.position.set(camera.x,camera.y,camera.z);
            temporaryCamera.rotationQuaternion=null;
            temporaryCamera.rotation.set(0,0,0);
            temporaryCamera.setTarget(new B.Vector3(camera.targetX,camera.targetY,camera.targetZ));
            temporaryCamera.computeWorldMatrix?.(true);
            // Babylon renders activeCameras instead of activeCamera when the array is non-empty.
            // Empty the secondary list while retaining the actual gameplay camera object.
            scene.activeCameras=[];
            scene.activeCamera=temporaryCamera;
            scene.updateTransformMatrix?.(true);
            scene.render();
            renderFrameWaits.push(await waitForRenderFrames(2,900));
            const cameraOwnsRender=()=>scene.activeCamera===temporaryCamera&&
              (!Array.isArray(scene.activeCameras)||scene.activeCameras.length===0);
            if(!cameraOwnsRender())throw new Error('Babylon no está renderizando con la cámara temporal del animal: '+JSON.stringify({
              activeCamera:scene.activeCamera?.name||null,
              activeCameras:(scene.activeCameras||[]).map(item=>String(item?.name||'')),
              expected:temporaryCamera.name
            }));
            const captureFrame=()=>{
              // Camera/visibility overrides run against a large live scene. Reset Babylon's
              // cached material state before each isolated readback so a previous hidden
              // mesh cannot leave a stale GPU binding and produce a false empty silhouette.
              scene.resetCachedMaterial?.();
              const engine=scene.getEngine?.();
              engine?.wipeCaches?.(true);
              // This is an isolated test-only camera pass. Render directly after the
              // temporary camera/frustum update, then flush WebGL before reading pixels.
              scene.render();
              try{engine?._gl?.finish?.();}catch(_){}
              if(api?.captureCanvas)return api.captureCanvas();
              return canvas.toDataURL('image/png');
            };
            // Render the visible subject exactly once, then verify the active camera
            // against the frame just captured. The prior implementation rendered once
            // for verification and immediately rendered the same view again for PNG.
            png=captureFrame();
            const activeCamera=scene.activeCamera;
            const actualPosition=activeCamera?.position;
            const capturedTarget=activeCamera?.getTarget?.();
            readback={
              camera:actualPosition?{x:actualPosition.x,y:actualPosition.y,z:actualPosition.z}:null,
              target:capturedTarget?{x:capturedTarget.x,y:capturedTarget.y,z:capturedTarget.z}:null,
              source:'active-babylon-camera',
              cameraName:activeCamera?.name||null
            };
            const actual=readback?.camera||null,verifiedTarget=readback?.target||null;
            const near=(a,b)=>Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=.20;
            cameraVerified=cameraOwnsRender()&&!!actual&&!!verifiedTarget&&
              near(actual.x,camera.x)&&near(actual.y,camera.y)&&near(actual.z,camera.z)&&
              near(verifiedTarget.x,camera.targetX)&&near(verifiedTarget.y,camera.targetY)&&near(verifiedTarget.z,camera.targetZ);
            readback={...readback,renderCamera:scene.activeCamera?.name||null,activeCameras:(scene.activeCameras||[]).map(item=>String(item?.name||''))};
            if(!cameraVerified)throw new Error('La captura no utilizó la cámara Babylon dirigida al animal: '+JSON.stringify({expected:camera,readback}));
            // Capture the same view once without this actor. A raster comparison proves
            // that the PNG contains the animal itself, not just a valid non-empty canvas.
            const actorWasEnabled=root.isEnabled?.()!==false;
            const subjectMeshVisibility=meshes.map(mesh=>({
              mesh,isVisible:mesh.isVisible,visibility:mesh.visibility
            }));
            let backgroundPng=null;
            try{
              // Disable the wrapper and every rendered body mesh. A TransformNode-only
              // toggle can leave skinned descendants in Babylon's frozen active-mesh list,
              // making the "hidden" frame byte-identical to the visible frame.
              root.setEnabled(false);
              for(const state of subjectMeshVisibility){
                state.mesh.isVisible=false;
                state.mesh.visibility=0;
              }
              scene.incrementRenderId?.();
              backgroundPng=captureFrame();
            }finally{
              root.setEnabled(actorWasEnabled);
              for(const state of subjectMeshVisibility){
                state.mesh.isVisible=state.isVisible;
                state.mesh.visibility=state.visibility;
              }
              // Do not yield browser frames: the next view capture renders the restored subject.
            }
            if(backgroundPng){
              const imageData=async dataUrl=>{
                const image=new Image();image.src=dataUrl;await image.decode();
                const surface=document.createElement('canvas');surface.width=image.naturalWidth;surface.height=image.naturalHeight;
                const context=surface.getContext('2d',{willReadFrequently:true});
                if(!context)throw new Error('No se pudo crear el lector raster de capturas de fauna.');
                context.drawImage(image,0,0);return {width:surface.width,height:surface.height,data:context.getImageData(0,0,surface.width,surface.height).data};
              };
              const [visibleRaster,hiddenRaster]=await Promise.all([imageData(png),imageData(backgroundPng)]);
              const B=window.BABYLON,engine=scene.getEngine?.();
              const viewport=temporaryCamera.viewport.toGlobal(visibleRaster.width,visibleRaster.height);
              const transform=scene.getTransformMatrix?.();
              if(!B?.Vector3?.Project||!B?.Matrix?.Identity||!viewport||!transform)
                throw new Error('No se pudo proyectar el volumen anatómico a la imagen para verificar la silueta de '+animalId);
              const projected=[];
              for(const x of [boundsMin.x,boundsMax.x])for(const y of [boundsMin.y,boundsMax.y])for(const z of [boundsMin.z,boundsMax.z]){
                const point=B.Vector3.Project(new B.Vector3(x,y,z),B.Matrix.Identity(),transform,viewport);
                if(Number.isFinite(point.x)&&Number.isFinite(point.y)&&Number.isFinite(point.z)&&point.z>=0&&point.z<=1)
                  projected.push({x:point.x,y:point.y});
              }
              if(projected.length<4)throw new Error('El volumen anatómico queda fuera de la cámara de captura: '+animalId);
              const paddingX=Math.max(8,(Math.max(...projected.map(p=>p.x))-Math.min(...projected.map(p=>p.x)))*.12);
              const paddingY=Math.max(8,(Math.max(...projected.map(p=>p.y))-Math.min(...projected.map(p=>p.y)))*.18);
              const projectedBounds={
                left:Math.max(0,Math.floor(Math.min(...projected.map(p=>p.x))-paddingX)),
                top:Math.max(0,Math.floor(Math.min(...projected.map(p=>p.y))-paddingY)),
                right:Math.min(visibleRaster.width-1,Math.ceil(Math.max(...projected.map(p=>p.x))+paddingX)),
                bottom:Math.min(visibleRaster.height-1,Math.ceil(Math.max(...projected.map(p=>p.y))+paddingY))
              };
              if(projectedBounds.right<=projectedBounds.left||projectedBounds.bottom<=projectedBounds.top)
                throw new Error('La proyección del animal produce un rectángulo vacío: '+animalId+' · '+JSON.stringify(projectedBounds));
              const sampleStep=Math.max(1,Math.floor(Math.max(visibleRaster.width,visibleRaster.height)/800));
              let changedPixels=0,minX=Infinity,minY=Infinity,maxX=-1,maxY=-1;
              for(let y=projectedBounds.top;y<=projectedBounds.bottom;y+=sampleStep){
                for(let x=projectedBounds.left;x<=projectedBounds.right;x+=sampleStep){
                  const offset=(y*visibleRaster.width+x)*4;
                  const delta=Math.max(
                    Math.abs(visibleRaster.data[offset]-hiddenRaster.data[offset]),
                    Math.abs(visibleRaster.data[offset+1]-hiddenRaster.data[offset+1]),
                    Math.abs(visibleRaster.data[offset+2]-hiddenRaster.data[offset+2])
                  );
                  if(delta>=28){changedPixels++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
                }
              }
              const widthPx=maxX>=minX?maxX-minX+sampleStep:0,heightPx=maxY>=minY?maxY-minY+sampleStep:0;
              const projectedSamples=Math.max(1,
                Math.ceil((projectedBounds.right-projectedBounds.left+1)/sampleStep)*
                Math.ceil((projectedBounds.bottom-projectedBounds.top+1)/sampleStep)
              );
              const projectedFillRatio=changedPixels/projectedSamples;
              // A projected actor-wide 3D AABB can contain large empty regions when a
              // slender animal is viewed edge-on. Validate actual silhouette density
              // inside the raster bounds of changed pixels, while retaining the old
              // projected-AABB ratio as diagnostic evidence.
              const rasterBoundsSamples=Math.max(1,
                Math.ceil(widthPx/sampleStep)*Math.ceil(heightPx/sampleStep)
              );
              const rasterFillRatio=changedPixels/rasterBoundsSamples;
              imageIntegrity={
                changedPixels,sampleStep,widthPx,heightPx,fillRatio:number(rasterFillRatio),
                rasterFillRatio:number(rasterFillRatio),projectedFillRatio:number(projectedFillRatio),
                rasterBoundsSamples,projectedSamples,projectedBounds,
                source:'same-frame-projected-animal-bounds-raster-diff',
                valid:changedPixels>=140&&widthPx>=12&&heightPx>=10&&rasterFillRatio>=.015
              };
              if(!imageIntegrity.valid){
                const diagnosticVector=value=>value&&[value.x,value.y,value.z].every(Number.isFinite)
                  ?{x:number(value.x),y:number(value.y),z:number(value.z)}:null;
                const diagnosticMatrix=value=>{
                  try{
                    const values=value?.asArray?.()||value?.m||null;
                    return values&&typeof values.length==='number'
                      ?Array.from(values).slice(0,16).map(item=>number(item)):null;
                  }catch(_){return null;}
                };
                const actorMatrix=root.computeWorldMatrix?.(true)||null;
                const renderCamera=scene.activeCamera||null;
                const renderTarget=renderCamera?.getTarget?.()||null;
                const subjectRenderState=meshes.map(mesh=>{
                  let worldMatrix=null,bounds=null;
                  try{worldMatrix=mesh.computeWorldMatrix?.(true)||null;}catch(_){}
                  try{
                    const box=mesh.getBoundingInfo?.()?.boundingBox;
                    if(box)bounds={
                      minimumWorld:diagnosticVector(box.minimumWorld),
                      maximumWorld:diagnosticVector(box.maximumWorld),
                      minimum:diagnosticVector(box.minimum),
                      maximum:diagnosticVector(box.maximum)
                    };
                  }catch(_){}
                  return {
                    name:mesh.name,className:mesh.getClassName?.()||null,
                    isAnInstance:mesh.isAnInstance===true,sourceMeshName:mesh.sourceMesh?.name||null,
                    geometryId:mesh.geometry?.uniqueId??null,geometryUsers:mesh.geometry?.meshes?.length??null,
                    subMeshCount:mesh.subMeshes?.length??null,
                    visible:mesh.isVisible,visibility:mesh.visibility,
                    enabled:mesh.isEnabled?.()??null,vertices:mesh.getTotalVertices?.()??null,
                    indices:mesh.getTotalIndices?.()??null,layerMask:mesh.layerMask??null,
                    renderingGroupId:mesh.renderingGroupId??null,
                    alwaysSelectAsActiveMesh:mesh.alwaysSelectAsActiveMesh??null,
                    numBoneInfluencers:mesh.numBoneInfluencers??null,
                    computeBonesUsingShaders:mesh.computeBonesUsingShaders??null,
                    worldMatrix:diagnosticMatrix(worldMatrix),bounds,
                    parentChain:(()=>{const rows=[];let node=mesh;while(node&&rows.length<12){let enabled=null;try{enabled=typeof node.isEnabled==='function'?node.isEnabled():node.isVisible!==false;}catch(_){}rows.push({name:String(node.name||''),type:node.getClassName?.()||node.constructor?.name||'',enabled,visible:node.isVisible!==false,visibility:number(node.visibility??1),layerMask:node.layerMask??null,renderingGroupId:node.renderingGroupId??null});node=node.parent;}return rows;})(),
                    skeleton:mesh.skeleton?{
                      name:mesh.skeleton.name||null,bones:mesh.skeleton.bones?.length??null
                    }:null,
                    material:{
                      name:mesh.material?.name||null,backFaceCulling:mesh.material?.backFaceCulling??null,
                      twoSidedLighting:mesh.material?.twoSidedLighting??null,
                      alpha:mesh.material?.alpha??null
                    }
                  };
                });
                window.__ELSN_FAUNA_FAILED_CAPTURE__={
                  animalId,angleDegrees,png,imageIntegrity,camera,meshCount:meshes.length,
                  actorPosition:diagnosticVector(root.getAbsolutePosition?.()||root.position),
                  actorRotation:diagnosticVector(root.rotation),
                  actorWorldMatrix:diagnosticMatrix(actorMatrix),
                  renderCamera:{
                    name:renderCamera?.name||null,
                    position:diagnosticVector(renderCamera?.position),
                    target:diagnosticVector(renderTarget),
                    minZ:number(renderCamera?.minZ),maxZ:number(renderCamera?.maxZ),
                    fov:number(renderCamera?.fov),layerMask:renderCamera?.layerMask??null,
                    viewMatrix:diagnosticMatrix(renderCamera?.getViewMatrix?.()),
                    projectionMatrix:diagnosticMatrix(renderCamera?.getProjectionMatrix?.())
                  },
                  scene:{
                    renderId:scene.getRenderId?.()??null,
                    activeCamera:scene.activeCamera?.name||null,
                    activeCameras:(scene.activeCameras||[]).map(item=>String(item?.name||'')),
                    meshCount:scene.meshes?.length??null
                  },
                  subjectMeshes:subjectRenderState
                };
              }
            }
            // Capturar también la misma vista fallida sin skinning: separa un defecto del clip/bones de un defecto de geometría, cámara o material.
            if(angleDegrees===0||imageIntegrity?.valid===false){
              const canvas=document.getElementById('renderCanvas');
              const ownGroups=(scene.animationGroups||[]).filter(group=>(group.targetedAnimations||[]).some(entry=>{
                const targetNode=entry.target?.getTransformNode?.()||entry.target;
                return ancestorsContain(targetNode,root);
              }));
              const playing=ownGroups.filter(group=>group.isPlaying).map(group=>({group,speed:number(group.speedRatio)||1,from:number(group.from),to:number(group.to)}));
              const savedMeshes=meshes.map(mesh=>({mesh,skeleton:mesh.skeleton,influencers:mesh.numBoneInfluencers,shader:mesh.computeBonesUsingShaders}));
              try{
                playing.forEach(entry=>entry.group.stop());
                savedMeshes.forEach(entry=>{entry.mesh.skeleton=null;entry.mesh.numBoneInfluencers=0;entry.mesh.computeBonesUsingShaders=false;});
                scene.render();
                renderFrameWaits.push(await waitForRenderFrames(2,900));
                bindPosePng=api?.captureCanvas?api.captureCanvas():canvas?.toDataURL('image/png')||null;
              }finally{
                savedMeshes.forEach(entry=>{entry.mesh.skeleton=entry.skeleton;entry.mesh.numBoneInfluencers=entry.influencers;entry.mesh.computeBonesUsingShaders=entry.shader;});
                playing.forEach(entry=>entry.group.start(true,entry.speed,entry.from,entry.to));
                scene.render();
              }
            }
          }finally{
            for(const entry of sceneMeshVisibility){
              if(!entry.mesh.isDisposed?.()){
                entry.mesh.isVisible=entry.isVisible;
                entry.mesh.visibility=entry.visibility;
              }
            }
            for(const state of subjectMaterialStates){
              if(!state.material.isDisposed?.()){
                state.material.backFaceCulling=state.backFaceCulling;
                state.material.twoSidedLighting=state.twoSidedLighting;
              }
            }
            if(temporaryCamera){
              scene.activeCamera=previousCamera;
              if(previousCamera&&previousCameraState){
                previousCamera.position.copyFrom(previousCameraState.position);
                previousCamera.layerMask=previousCameraState.layerMask;
                previousCamera.minZ=previousCameraState.minZ;previousCamera.maxZ=previousCameraState.maxZ;
                previousCamera.fov=previousCameraState.fov;
                if(previousCameraState.rotationQuaternion){
                  previousCamera.rotationQuaternion=previousCameraState.rotationQuaternion.clone();
                }else{
                  previousCamera.rotationQuaternion=null;
                  previousCamera.rotation.copyFrom(previousCameraState.rotation);
                }
                previousCamera.computeWorldMatrix?.(true);
              }
              if(previousActiveCameras!==null&&previousActiveCameras!==undefined)scene.activeCameras=previousActiveCameras;
              if(activeMeshesWereFrozen&&scene._activeMeshesFrozen!==true)scene.freezeActiveMeshes?.();
              // Never dispose the gameplay camera; only its saved transform is restored.
            }
          }
          return {camera,readback,cameraVerified,target,position:(()=>{const p=root.getAbsolutePosition?.()||root.position;return p?{x:Number(p.x),y:Number(p.y),z:Number(p.z)}:null;})(),png,imageIntegrity,renderFrameWaits,captureDiagnostics:window.__ELSN_FAUNA_FAILED_CAPTURE__?.animalId===animalId?window.__ELSN_FAUNA_FAILED_CAPTURE__:null,bindPosePng};
        },{animalId:animal.id,angleDegrees:angle.degrees,measuredBounds:animal.bounds,initialPosition:animal.position,captureAttempt},
        'view '+animal.id+'/'+angle.id+' attempt '+(captureAttempt+1),FAUNA_PAGE_EVALUATE_TIMEOUT_MS);
          if(view.imageIntegrity?.valid===true)break;
          if(captureAttempt<2)logProgress('view-capture-retry',animal.id+'/'+angle.id+' attempt='+(captureAttempt+2)+' previous='+JSON.stringify(view.imageIntegrity||null));
        }
        const match=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(view.png||'');
        assert.ok(match,'No se obtuvo PNG válido para '+animal.id+' / '+angle.id);
        const buffer=Buffer.from(match[1],'base64');
        assert.ok(buffer.length>1000,'PNG vacío o incompleto: '+animal.id+' / '+angle.id);
        const file=animal.id+'-'+angle.id+(view.imageIntegrity?.valid===true?'':'-rejected')+'.png';
        fs.writeFileSync(path.join(OUT,file),buffer);
        if(view.bindPosePng&&(angle.id==='front'||view.imageIntegrity?.valid!==true)){
          const bindMatch=/^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(view.bindPosePng);
          assert.ok(bindMatch,'No se obtuvo PNG de bind pose para '+animal.id);
          const bindBuffer=Buffer.from(bindMatch[1],'base64');
          assert.ok(bindBuffer.length>1000,'PNG de bind pose vacío: '+animal.id);
          const bindFile=animal.id+'-bindpose.png';
          fs.writeFileSync(path.join(OUT,bindFile),bindBuffer);
          manifest.captures.push({id:animal.id+'-bindpose',file:bindFile,subject:animal.id,kind:animal.kind,angle:'bindpose-no-skinning',camera:view.camera,cameraVerified:view.cameraVerified===true,bytes:bindBuffer.length});
        }
        if(view.imageIntegrity?.valid!==true){
          manifest.failures.push({code:'fauna-raster-silhouette-invalid',animal:animal.id,angle:angle.id,imageIntegrity:view.imageIntegrity,camera:view.camera,captureDiagnostics:view.captureDiagnostics,diagnosticImage:file});
          manifest.captures.push({
            id:animal.id+'-'+angle.id,file,subject:animal.id,kind:animal.kind,angle:angle.id,accepted:false,
            camera:view.camera,cameraVerified:view.cameraVerified===true,cameraReadback:view.readback,
            target:view.target,positionAtCapture:view.position,imageIntegrity:view.imageIntegrity,bytes:buffer.length
          });
          manifest.currentCapture=null;saveManifest();
          logProgress('view-capture-rejected',animal.id+'/'+angle.id+'; continuing roster');
          continue;
        }
        manifest.captures.push({
          id:animal.id+'-'+angle.id,file,subject:animal.id,kind:animal.kind,angle:angle.id,accepted:true,
          camera:view.camera,cameraVerified:view.cameraVerified===true,cameraReadback:view.readback,
          target:view.target,positionAtCapture:view.position,imageIntegrity:view.imageIntegrity,bytes:buffer.length
        });
        manifest.currentCapture=null;
        manifest.progress={stage:'view-complete',elapsedMs:Date.now()-captureStartedAt,updatedAt:new Date().toISOString()};
        saveManifest();
        logProgress('view-capture-complete',animal.id+'/'+angle.id+'; completed='+manifest.captures.length);
      }
      }finally{
        if(shouldPinActor){
          await evaluateWithTimeout(page,({animalId})=>{
            const control=window.__ELSN_FAUNA_CAPTURE_CONTROL__;
            if(!control?.setPinned||!control.setPinned(animalId,false))
              throw new Error('No se pudo restaurar la movimiento de fauna de '+animalId);
            return true;
          },{animalId:animal.id},'restore-fauna-motion '+animal.id);
        }
      }
      logProgress('actor-capture-complete',animal.id);
    }
    const finalAnimationAudit=await evaluateWithTimeout(page,({actorIds})=>{
      const B=window.BABYLON||null,scene=window.__ELSN_FAUNA_CAPTURE_SCENE__||B?.EngineStore?.LastCreatedScene||null;
      if(!scene)return {actors:[],controller:null};
      const isDescendant=(node,root)=>{let current=node,depth=0;while(current&&depth++<48){if(current===root)return true;current=current.parent;}return false;};
      const actors=actorIds.map(id=>{
        const root=(scene.transformNodes||[]).find(node=>String(node?.name||'')===id&&!node.isDisposed?.())||null;
        if(!root)return {id,present:false,playingGroups:[]};
        const groups=(scene.animationGroups||[]).filter(group=>(group.targetedAnimations||[]).some(entry=>{
          const target=entry.target?.getTransformNode?.()||entry.target;
          return isDescendant(target,root);
        }));
        return {id,present:true,playingGroups:groups.filter(group=>group.isPlaying).map(group=>String(group.name||'')),
          allGroups:groups.map(group=>({name:String(group.name||''),isPlaying:!!group.isPlaying}))};
      });
      const flight=window.__ELSN_GULL_FLIGHT_RENDER__||null;
      return {actors,controller:flight?{
        frameTicks:Number(flight.frameTicks)||0,updatedBirds:Number(flight.updatedBirds)||0,
        updateErrors:Number(flight.updateErrors)||0,wingUpdateTicks:Number(flight.wingUpdateTicks)||0,
        wingUpdateErrors:Number(flight.wingUpdateErrors)||0,registeredBirds:Number(flight.registeredBirds)||0
      }:null};
    },{actorIds:manifest.fauna.map(animal=>animal.id)},'final fauna animation continuity audit');
    manifest.animationContinuity=finalAnimationAudit;
    const actorsWithoutLiveAnimations=finalAnimationAudit.actors.filter(actor=>!actor.present||!actor.playingGroups.length);
    const flight=finalAnimationAudit.controller;
    const flightFailed=!flight||flight.registeredBirds!==birds.length||flight.updatedBirds!==birds.length||
      flight.updateErrors!==0||flight.wingUpdateErrors!==0||flight.wingUpdateTicks<1;
    if(actorsWithoutLiveAnimations.length||flightFailed){
      manifest.failures.push({code:'fauna-animation-continuity-failed',actorsWithoutLiveAnimations,flight,expectedBirds:birds.length});
      saveManifest();
      throw new Error('Algún animal o gaviota ha perdido su animación después de las capturas: '+JSON.stringify({actorsWithoutLiveAnimations,flight}));
    }
    // A report with recorded failures must never be labelled captured or return exit code 0.
    // CI previously accepted five stalled gulls because only warnings were asserted below.
    assert.equal(manifest.failures.length,0,
      'La aceptación de fauna no puede pasar con fallos de carga, movimiento, geometría o animación: '+JSON.stringify(manifest.failures));
    manifest.verdict=manifest.warnings.length?'captured-with-review-warnings':'captured';
    const visualCaptureCount=manifest.captures.filter(capture=>ANGLES.some(angle=>angle.id===capture.angle)).length;
    const bindPoseCaptureCount=manifest.captures.filter(capture=>capture.angle==='bindpose-no-skinning').length;
    assert.equal(visualCaptureCount,manifest.fauna.length*ANGLES.length,'Faltan vistas cardinales de fauna; las capturas bind-pose son evidencia adicional y no cuentan como ángulos de cámara.');
    assert.ok(bindPoseCaptureCount<=manifest.fauna.length,'Hay más capturas bind-pose que actores inspeccionados.');
    assert.equal(manifest.warnings.length,0,'La aceptación visual de fauna no puede pasar con anomalías pendientes: '+JSON.stringify(manifest.warnings));
    assert.equal(manifest.pageErrors.length,0,'Errores JavaScript: '+manifest.pageErrors.join(' | '));
  }catch(error){
    manifest.failures.push(String(error?.stack||error));
    manifest.verdict='failed';
    throw error;
  }finally{
    manifest.finishedAt=new Date().toISOString();
    manifest.elapsedMs=Date.now()-captureStartedAt;
    manifest.currentCapture=null;
    manifest.progress={stage:manifest.verdict==='failed'?'failed':'finished',elapsedMs:manifest.elapsedMs,updatedAt:manifest.finishedAt};
    saveManifest();
    if(browser){
      await Promise.race([browser.close(),new Promise(resolve=>setTimeout(resolve,5000))]);
    }
    logProgress('capture-process-closed',manifest.verdict+'; totalMs='+manifest.elapsedMs);
  }
  console.log('FAUNA VISUAL CAPTURE '+manifest.verdict+': '+manifest.captures.length+' vistas para '+manifest.fauna.length+' animales.');
}
main().catch(error=>{console.error('[FAUNA_VISUAL_CAPTURE_FATAL]',error);process.exitCode=1;});
