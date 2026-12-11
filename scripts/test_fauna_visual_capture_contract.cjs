'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');

const workflow = fs.readFileSync('.github/workflows/coastal-reference.yml', 'utf8');
const releaseWorkflow = fs.readFileSync('.github/workflows/deploy-pages.yml', 'utf8');
const runner = fs.readFileSync('scripts/run-unified-inspector.mjs', 'utf8');
const capture = fs.readFileSync('scripts/fauna-visual-capture.mjs', 'utf8');
const game = fs.readFileSync('index.html', 'utf8');
const startupSmoke = fs.readFileSync('scripts/player-startup-smoke.mjs', 'utf8');
const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const sheet = fs.readFileSync('scripts/create_fauna_contact_sheet.py', 'utf8');

assert.match(workflow, /^  push:/m, 'Fauna visual inspection must run automatically after relevant main pushes.');
assert.ok(workflow.includes("'scripts/fauna-visual-capture.mjs'"));
assert.ok(workflow.includes("'scripts/create_fauna_contact_sheet.py'"));
assert.ok(workflow.includes("github.event_name == 'push' && 'complete'"));
assert.ok(workflow.includes('artifacts/fauna-visual-captures/'));
assert.ok(runner.includes('Capturas visuales y diagnóstico de fauna terrestre'));
assert.ok(runner.includes('scripts/fauna-visual-capture.mjs'));
assert.ok(runner.includes('scripts/create_fauna_contact_sheet.py'));
assert.ok(runner.includes('results:{player,texture,grounding,coastal,custom,fauna,beforeAfter}'));
const primaryFaunaStart=releaseWorkflow.indexOf('- name: Verify mobile fauna rigs on CPU skinning, animations, textures and four-view visuals before publish');
const primaryFaunaEnd=releaseWorkflow.indexOf('- name: Validate GPU-skinned fauna rendering before publication',primaryFaunaStart);
assert.ok(primaryFaunaStart>=0&&primaryFaunaEnd>primaryFaunaStart&&releaseWorkflow.slice(primaryFaunaStart,primaryFaunaEnd).includes('FAUNA_SKINNING_MODE: cpu')&&releaseWorkflow.slice(primaryFaunaStart,primaryFaunaEnd).includes('timeout-minutes: 25') && releaseWorkflow.slice(primaryFaunaStart,primaryFaunaEnd).includes('python scripts/create_fauna_contact_sheet.py'),
  'Release acceptance must validate all fauna using the stable CPU skinning path with enough time for the full four-view capture.');
assert.ok(releaseWorkflow.includes('timeout-minutes: 30') && releaseWorkflow.includes('# The capture script has a 22-minute global deadline and per-evaluation watchdogs.'),
  'The complete fauna job and its main capture step must have hard upper time bounds.');
assert.ok(capture.includes('const FAUNA_CAPTURE_MAX_RUNTIME_MS = 22 * 60 * 1000') &&
  capture.includes('async function evaluateWithTimeout') && capture.includes('[FAUNA_EVALUATE_TIMEOUT]') &&
  capture.includes('[FAUNA_PROGRESS]') && capture.includes('manifest.currentCapture'),
  'Fauna capture must publish incremental progress and fail with a diagnostic instead of waiting indefinitely in a Playwright evaluation.');
assert.ok(capture.includes('waitForRenderFrames=(requiredFrames=2,timeoutMs=900)') &&
  capture.includes("finish('timer-fallback')") &&
  capture.includes("renderFrameWaits.push(await waitForRenderFrames(2,900))") &&
  !/new Promise\\(resolve=>requestAnimationFrame\\(\\(\\)=>requestAnimationFrame\\(resolve\\)\\)\\)/.test(capture),
  'Camera and bind-pose frame waits must be explicitly bounded and report timer fallback instead of hanging on throttled RAF.');
assert.ok(capture.includes('scene.resetCachedMaterial?.();') &&
  (capture.includes('scene.getEngine?.()?.wipeCaches?.(true);') || capture.includes('engine?.wipeCaches?.(true);')) &&
  capture.includes('engine?._gl?.finish?.();'),
  'Isolated fauna readbacks must invalidate Babylon material/GPU caches and flush the actual rendered frame before raster comparison.');
assert.ok(capture.includes('const FAUNA_PAGE_EVALUATE_TIMEOUT_MS = 150000') &&
  capture.includes('const sceneMeshVisibility=(scene.meshes||[]).map(mesh=>({') &&
  capture.includes('const allGullMeshes=new Set(gullActorRoots.flatMap(node=>node.getChildMeshes?.(false)||[]))') &&
  capture.includes('const faunaCaptureMeshes=new Set([...allGullMeshes,...meshes])') &&
  capture.includes('if(!faunaCaptureMeshes.has(entry.mesh))') &&
  capture.includes('isAnInstance:mesh.isAnInstance===true') && capture.includes('geometryUsers:mesh.geometry?.meshes?.length??null') &&
  capture.includes('entry.mesh.isVisible=false') && capture.includes('entry.mesh.visibility=0') &&
  capture.includes('entry.mesh.isVisible=entry.isVisible') && capture.includes('entry.mesh.visibility=entry.visibility'),
  'Each fauna view must keep all gull source meshes and the selected animal meshes visible, hide unrelated world meshes, isolate the target with a same-frame hidden-subject raster diff, and restore every original scene-mesh visibility flag afterwards.');
assert.ok(capture.includes('const capturePinResults=actors.map(root=>') &&
  capture.includes('const failedPins=capturePinResults.filter(item=>!item.pinned)') &&
  capture.includes('const canonicalWorldBounds=isBird?captureControl?.getBounds?.(String(root.name||\'\')):null;') &&
  capture.includes('min={...canonicalWorldBounds.min}') &&
  capture.includes('const actorDelta={x:liveActorPosition.x-initial.x,y:liveActorPosition.y-initial.y,z:liveActorPosition.z-initial.z}') &&
  capture.includes('const liveBounds={') &&
  capture.includes('min.x+actorDelta.x') &&
  capture.includes('const boundsMin=liveBounds.min,boundsMax=liveBounds.max;') &&
  capture.includes('for(const x of [boundsMin.x,boundsMax.x])for(const y of [boundsMin.y,boundsMax.y])for(const z of [boundsMin.z,boundsMax.z]){'),
  'Every actor must be pinned before measuring; gulls use the canonical world-transformed nine-frame envelope and all actors are reframed from translated live world-space bounds.');
assert.ok(capture.includes('const radius=Math.max(isBird?2.5:2.8,isBird?width*2.6:width*1.8,isBird?depth*2.6:depth*1.8,isBird?height*2.6:height*2.0);'),
  'Las capturas de gaviotas deben mantener distancia suficiente para evitar que el modelo atraviese el plano cercano de la cámara; no se rebaja la validación raster.');
assert.ok(capture.includes('const rearBirdView=isBird&&angleDegrees===180;') &&
  capture.includes('const frontBirdView=isBird&&angleDegrees===0;') &&
  capture.includes('const sideBirdView=isBird&&(angleDegrees===90||angleDegrees===270);') &&
  capture.includes('angleDegrees===90?-.18:.18') &&
  capture.includes('rearBirdView?Math.max(.56,height*.85):Math.max(.35,height*.36)') &&
  capture.includes('rasterFillRatio>=.015'),
  'Las cuatro vistas de gaviota usan pequeños ángulos de tres cuartos para evitar siluetas de canto sin relajar el umbral de silueta.');
const cpuDiagnosticStart=releaseWorkflow.indexOf('- name: Validate GPU-skinned fauna rendering before publication');
const cpuDiagnosticEnd=releaseWorkflow.indexOf('- name: Preserve GPU skinning fallback diagnostic evidence',cpuDiagnosticStart);
assert.ok(releaseWorkflow.includes("id: playwright_install"), 'Playwright installation must be identifiable before optional diagnostic captures.');
assert.ok(cpuDiagnosticStart>=0&&cpuDiagnosticEnd>cpuDiagnosticStart&&releaseWorkflow.slice(cpuDiagnosticStart,cpuDiagnosticEnd).includes('FAUNA_SKINNING_MODE: gpu')&&releaseWorkflow.slice(cpuDiagnosticStart,cpuDiagnosticEnd).includes("if: always() && steps.playwright_install.outcome == 'success'")&&!releaseWorkflow.slice(cpuDiagnosticStart,cpuDiagnosticEnd).includes('continue-on-error: true'),
  'GPU skinning must be visually validated as a required release gate, not a non-blocking optional comparison.');
assert.ok(capture.includes("code:animal.role==='ambient-bird'?'gull-skinning-mode-mismatch':'terrestrial-skinning-mode-mismatch'") &&
  capture.includes("manifest.failures.push({") && capture.includes('const wrongSkinningMeshes=(animal.meshes||[])'),
  'Both terrestrial animals and gulls must fail visual acceptance when the actual mesh skinning mode differs from the requested CPU/GPU path.');
assert.ok(capture.includes('__ELSN_FAUNA_CAPTURE_SCENE__'));
assert.ok(capture.includes('const number=value=>Number.isFinite(Number(value))?Number(Number(value).toFixed(4)):null;\n          const ancestorsContain='),
  'Every isolated Playwright page.evaluate callback must define its own numeric formatter; helpers in prior evaluate contexts are not shared.');
assert.ok(capture.includes("'view '+animal.id+'/'+angle.id+' attempt '+(captureAttempt+1),FAUNA_PAGE_EVALUATE_TIMEOUT_MS") &&
  capture.includes("logProgress('view-capture-retry'") &&
  capture.includes("logProgress('view-capture-complete'"),
  'Every fauna camera view and retry must have its own bounded timeout and visible progress markers.');
assert.ok(capture.includes("const SKINNING_MODE = String(process.env.FAUNA_SKINNING_MODE || 'cpu').toLowerCase()") && capture.includes("process.env.FAUNA_CAPTURE_OUTPUT"),
  'Fauna captures must support an explicit CPU/GPU diagnostic mode and isolated output folders.');
assert.ok(capture.includes("window.__ELSN_FORCE_CPU_SKINNING__=mode==='cpu'") && capture.includes("window.__ELSN_FORCE_GPU_SKINNING__=mode==='gpu'") && capture.includes('{mode:SKINNING_MODE}') && capture.includes('hasTouch:true'),
  'The visual inspector must force exactly one requested skinning path before game scripts execute.');
assert.ok(capture.indexOf('window.__ELSN_FORCE_GPU_SKINNING__=mode===\'gpu\'')<capture.indexOf("await page.goto(BASE_URL+'?test=1&fauna-inspector=1'"),
  'Both skinning overrides must be set before the game loads.');
assert.ok(capture.includes('computeBonesUsingShaders:mesh.computeBonesUsingShaders===true') &&
  capture.includes("const expectedCpuSkinning=SKINNING_MODE==='cpu'") &&
  capture.includes("code:animal.role==='ambient-bird'?'gull-skinning-mode-mismatch':'terrestrial-skinning-mode-mismatch'") &&
  capture.includes('manifest.failures.push({') && capture.includes('materialState:mesh.materialState'),
  'CPU/GPU acceptance must check real gull and terrestrial meshes and fail when their actual shader mode is wrong.');
assert.ok(capture.includes("animal.id+'-'+angle.id+(view.imageIntegrity?.valid===true?'':'-rejected')+'.png'") &&
  capture.includes("code:'fauna-raster-silhouette-invalid'"),
  'A rejected animal frame must still be preserved as raw evidence for diagnosis.');
assert.ok(capture.includes('WildlifeActor_'));
assert.ok(capture.includes('RealSeagullActor_'), 'Visual capture must include real gull actors, not only terrestrial animals.');
assert.ok(capture.includes('flightRig'), 'Gull reports must include articulated flight rig evidence.');
assert.ok(capture.includes('gull-flight-rig-incomplete') && capture.includes('gull-flight-animation-stopped'));
assert.ok(capture.includes('gull-native-flight-clip-missing') && capture.includes('gull-native-flight-tracks-incomplete'),
  'The Inspector must reject the former partial wing-only animation when the full native Fly clip is not active.');
assert.ok(capture.includes("Number(animal.flightRig?.targetedAnimations)<100"),
  'The visual report must require the complete native gull animation track set.');
assert.ok(capture.includes('getGameWorldInspectionSnapshot'), 'Capture must cross-check the live Inspector wildlife inventory.');
assert.ok(capture.includes("expectedTerrestrialKinds=['deer','stag','wolf']") &&
  capture.includes("root.rootName==='RootNode'") &&
  capture.includes("animal.skeletons||[]") &&
  capture.includes("terrestrial-skin-root-rejected"),
  'Four-view fauna acceptance must reject the old AnimalArmature parent root and require neutral identity RootNode in both the packaged GLB metadata and the live Babylon skeleton.');
assert.ok(capture.includes('startupDiagnostic') && capture.includes('startup-stalled-before-fauna-actors'),
  'The fauna inspector must preserve partial world/fauna diagnostics when the startup barrier never reaches worldReady.');
assert.ok(capture.includes('temporaryCamera=previousCamera;') &&
  capture.includes('temporaryCamera.position.set(camera.x,camera.y,camera.z);') &&
  capture.includes('activeMeshesWereFrozen=scene._activeMeshesFrozen===true') &&
  capture.includes('scene.unfreezeActiveMeshes?.();') &&
  capture.includes('scene.updateTransformMatrix?.(true);') &&
  capture.includes('scene.render();') &&
  capture.includes('engine?._gl?.finish?.();') &&
  capture.includes('activeMeshesWereFrozen=scene._activeMeshesFrozen===true') &&
  capture.includes('if(activeMeshesWereFrozen)scene.unfreezeActiveMeshes?.();') &&
  capture.includes('if(activeMeshesWereFrozen&&scene._activeMeshesFrozen!==true)scene.freezeActiveMeshes?.();') &&
  capture.includes('previousCameraState.rotationQuaternion') &&
  capture.includes("manifest.captureMode=captureCapabilities.apiReady?'existing-game-camera-test-mode':'unsupported-game-camera';") &&
  !capture.includes("new B.UniversalCamera('FaunaInspectorTemporaryCamera'"),
  'Required fauna views must use and restore the existing gameplay Babylon camera, not a separate diagnostic camera.');
assert.ok(capture.includes("if(!scene||!root)throw new Error("),
  'The capture must still reject missing live actors rather than fabricate an image.');
assert.ok(capture.includes("for(let captureAttempt=0;captureAttempt<3;captureAttempt++)") &&
  capture.includes('if(view.imageIntegrity?.valid===true)break') &&
  capture.includes("logProgress('view-capture-retry'"),
  'Transient blank readbacks must be retried up to three times without lowering the raster threshold.');
assert.ok(capture.includes("code:'fauna-raster-silhouette-invalid'") &&
  capture.includes("logProgress('view-capture-rejected'") &&
  capture.includes("manifest.captures.push({") &&
  capture.includes('accepted:false') &&
  capture.includes('continue;'),
  'A rejected frame must be preserved while the runner continues through the remaining actors and views before failing the gate.');
assert.ok(capture.includes('parentChain:(()=>{const rows=[];let node=mesh;while(node&&rows.length<12)') &&
  capture.includes('enabled,visible:node.isVisible!==false,visibility:number(node.visibility??1)'),
  'A blank animal capture must preserve the enabled/visible state of every node in its parent hierarchy.');
assert.ok(startupSmoke.includes('getGameNpcVisualDiagnostics') &&
  startupSmoke.includes('warrior-game-camera-live.png') &&
  startupSmoke.includes('invisibleWarriors') &&
  startupSmoke.includes('realModelVisible'),
  'The real gameplay startup acceptance must preserve the current-camera warrior screenshot and inspect all nearby human actor bodies.');
assert.ok(capture.includes('window.__ELSN_FAUNA_CAPTURE_SCENE__||window.BABYLON?.EngineStore?.LastCreatedScene'),
  'The inspector must resolve the live scene even when the render hook has not captured it yet.');
assert.ok(capture.includes('faunaWaitStarted') && capture.includes('actorRoots'));
assert.ok(capture.includes("const state=window.__elSinNombreBackgroundModelTasks?.fauna;")&&
  capture.includes("return state==='ready-before-entry'||state==='required-failed'||state==='optional-failed';")&&
  capture.includes("backgroundFauna.state!=='ready-before-entry'")&&
  capture.includes("backgroundFauna.terrestrial!==3||backgroundFauna.gulls!==5")&&
  capture.includes("const FAUNA_ROSTER_TIMEOUT_MS = 15000;")&&
  capture.includes("verifying-preloaded-fauna-after-entry"),
  'Visual acceptance must verify that all three terrestrial species and five real gulls were ready before entry and remain mounted after the player enters; it must not wait for a deferred post-entry load.');

assert.ok(capture.includes("return window.__elSinNombreStartupSmoke?.worldReady===true||") &&
  capture.includes("document.body.classList.contains('boot-failed')") &&
  !capture.includes("document.body.classList.contains('boot-failed')||land>=3||birds>=1") &&
  capture.includes("if(!manifest.startup.worldReady||manifest.startup.bootFailed||manifest.startupDiagnostic.resourceGate?.ready===false)"),
  'Fauna capture must first wait for the full worldReady resource barrier, not actor roots.');
assert.ok(capture.includes("if(!manifest.startup.worldReady||manifest.startup.bootFailed||manifest.startupDiagnostic.resourceGate?.ready===false)") &&
  capture.includes("manifest.verdict='startup-stalled-before-world-ready'") &&
  capture.includes("No se permite aceptar fauna ni capturas mientras el juego siga en booting"),
  'Fauna visual acceptance must fail before taking animal captures when the full game startup/resource gate is not ready.');
assert.ok(capture.includes("previousActiveCameras=scene.activeCameras") &&
  capture.includes("scene.activeCameras=[]") &&
  capture.includes("scene.activeCamera=temporaryCamera") &&
  capture.includes("scene.activeCamera===temporaryCamera") &&
  capture.includes("scene.activeCameras=previousActiveCameras") &&
  capture.includes("const activeCamera=scene.activeCamera") &&
  capture.includes("activeCamera?.getTarget?.()") &&
  capture.includes("source:'active-babylon-camera'") &&
  !capture.includes("readback=api.sceneViewSnapshot?.()||null"),
  'Temporary fauna captures must verify the actual Babylon render camera rather than the unrelated player-camera snapshot, then restore the prior camera configuration.');
assert.ok(capture.includes('const FAUNA_STARTUP_TIMEOUT_MS = 240000;') &&
  capture.includes('timeout:FAUNA_STARTUP_TIMEOUT_MS') &&
  capture.includes('const FAUNA_ROSTER_TIMEOUT_MS = 15000;') &&
  capture.includes('timeout:FAUNA_ROSTER_TIMEOUT_MS') &&
  capture.includes("return state==='ready-before-entry'||state==='required-failed'||state==='optional-failed';"),
  'The complete worldReady startup keeps its 240 s budget; only the already-preloaded fauna state check after entry uses the 15 s consistency timeout.');
assert.ok(capture.includes('getChildMeshes'));
assert.ok(capture.includes('const subjectMaterials=[...new Set(meshes.flatMap(mesh=>') &&
  capture.includes('state.material.backFaceCulling=false') &&
  capture.includes('state.material.twoSidedLighting=true') &&
  capture.includes('state.material.backFaceCulling=state.backFaceCulling') &&
  capture.includes('state.material.twoSidedLighting=state.twoSidedLighting'),
  'Wolf side-view diagnosis must test two-sided rendering and restore all material flags without changing the game runtime.');
assert.ok(capture.includes('const allGullMeshes=new Set(gullActorRoots.flatMap(node=>node.getChildMeshes?.(false)||[]))') &&
  capture.includes('const sceneMeshVisibility=(scene.meshes||[]).map(mesh=>({') &&
  capture.includes('const faunaCaptureMeshes=new Set([...allGullMeshes,...meshes])') &&
  capture.includes('if(!faunaCaptureMeshes.has(entry.mesh))') &&
  capture.includes('entry.mesh.isVisible=false') &&
  capture.includes('entry.mesh.visibility=0') &&
  capture.includes('root.setEnabled(false)') &&
  capture.includes('backgroundPng=captureFrame();') &&
  capture.includes('entry.mesh.isVisible=entry.isVisible') &&
  capture.includes('entry.mesh.visibility=entry.visibility'),
  'Per-animal captures must preserve every cloned gull and its source geometry, isolate the photographed bird through the same-frame hidden-root diff, hide unrelated world meshes, and restore every original scene visibility flag.');
assert.ok(capture.includes('minimumWorld') || capture.includes('maximumWorld'));
assert.ok(capture.includes('let visual=null,visualBounds=null;') && capture.includes('box?.minimumWorld||null') && capture.includes('box?.maximumWorld||null') && capture.includes('visualBounds={min:{x:minimum.x'),
  'Gull movement acceptance must compare the rendered mesh world AABB centre and retain measured bounds, never a fixed or animated rig pivot.');
assert.ok(capture.includes("mesh.skeleton?.getTransformMatrices?.(mesh)") && capture.includes("boundsBasis='babylon-bone-matrices-world'") &&
  capture.includes("typeof mesh.setPositionsForCPUSkinning==='function'") && capture.includes('mesh.setPositionsForCPUSkinning()'),
  'Skinned fauna acceptance must measure original vertices through Babylon bone matrices exactly once, not stale GPU bind-pose bounds or double-skinned CPU vertices.');
assert.ok(capture.includes('Math.min(d.width,d.depth)') && capture.includes('d.height*.27') && capture.includes('minimumBodyDepth'),
  'Fauna visual acceptance must reject limb/antler-only actors while allowing the measured slender deer body proportions.');
assert.ok(capture.includes('skinnedVertices'));
assert.ok(capture.includes("const skinned=!!mesh.skeleton&&Number(mesh.numBoneInfluencers)>0;"),
  'Rigid accessory meshes that only carry a skeleton reference but have no bone-weight influences must retain native bounds instead of requiring skinning buffers.');
assert.ok(capture.includes('alwaysSelectAsActiveMesh') && capture.includes("code:'skinned-mesh-frustum-culling-enabled'"), 'Fauna acceptance must inspect the final Babylon frustum-protection flag and reject any skinned animal mesh that remains cullable against stale bind-pose bounds.');
assert.ok(capture.includes('maxExtent>.1&&maxExtent<=1.35'), 'A real gull with a measured 1.29 m live wingspan must pass the 1.35 m species envelope while giant outliers remain rejected.');
assert.ok(game.includes("m.alwaysSelectAsActiveMesh=!!(m.skeleton||Number(m.numBoneInfluencers)>0)"), 'The real coastal gull loader must protect imported skinned body meshes from frustum culling against stale bounds.');
assert.ok(builder.includes('gull_motion_start_marker = """  // Coast gulls circle above the water, with a slow wing beat.') &&
  builder.includes('gull_motion_end_marker = """') &&
  builder.includes('gull_motion_source.rstrip().endswith("});")') &&
  builder.includes('html = html[:gull_motion_start] + gull_motion_replacement + html[gull_motion_end:]'),
  'El empaquetador debe retirar el bloque de vuelo heredado mediante límites multilínea estables, no mediante una cadena antigua de una sola línea.');
const generatedFlightPin=builder.indexOf('if(b.capturePinned!==true){');
const generatedFlightResume=builder.indexOf('const flight=b.flightRig&&b.flightRig.animationGroup||b.animation||null;',generatedFlightPin);
const generatedFlightPinBlock=builder.slice(generatedFlightPin,generatedFlightResume);
assert.ok(generatedFlightPin>=0&&generatedFlightResume>generatedFlightPin &&
  generatedFlightPinBlock.includes('b.root.position.set(currentX,currentY,currentZ)') &&
  generatedFlightPinBlock.includes('b.root.rotation.set(pitch,heading,bank)') &&
  !generatedFlightPinBlock.includes('flight.speedRatio='),
  'El controlador Babylon generado debe fijar solo la trayectoria y la orientación durante la captura; el clip esquelético se actualiza fuera de la barrera.');
assert.ok(game.includes("if(new URLSearchParams(location.search).get('test')==='1')") &&
  game.includes('window.__ELSN_FAUNA_CAPTURE_CONTROL__={') &&
  game.includes('const findCaptureActor=actorId=>[...ambientFauna,...ambientBirds].find(entry=>') &&
  game.includes('setPinned(actorId,pinned)') &&
  game.includes('actor.capturePinned=pinned===true;return true;') &&
  game.includes("if(animal.capturePinned===true){") &&
  game.includes("playWildlifeAnimation(animal,animal.activeMode||'idle');") &&
  builder.includes('fauna_pin_api_marker') &&
  builder.includes('ambientFauna.find(entry=>entry?.root?.name===actorId)') &&
  builder.includes('animal.capturePinned=pinned===true') &&
  builder.includes('if(animal.capturePinned===true)continue;'),
  'El pin temporal, disponible solo en ?test=1, debe fijar también la fauna terrestre sin detener sus clips esqueléticos ni alterar el runtime normal.');
assert.ok(game.includes('setWalking(actorId,enabled)') &&
  game.includes('probeDistances=Array.from({length:14},(_,index)=>(index+1)*.15)') &&
   game.includes('const startPointClear=isSafeIslandGroundPoint(home,startX,startZ,Infinity,1.05,.52)&&canWildlifeMoveForAnimal(animal,startX,startZ)') &&
  game.includes('isSafeIslandGroundPoint(home,x,z,Infinity,1.05,.52)&&canWildlifeMoveForAnimal(animal,x,z)') &&
  game.includes('const anchors=[{x:home.x,z:home.z},{x:startX,z:startZ}]') &&
  game.includes('const radii=[4,7,10,14,18,22,26,30,34,38,42]') &&
  game.includes('animal.wandering=true;animal.wanderTimer=120;animal.turnTimer=120'),
  'The test-only wildlife control must choose a genuinely collision-free 2.1 m walking corridor, relocating only the isolated capture actor when its spawn is enclosed.');
assert.ok(capture.includes('const wildlifeMotionBaseline=await evaluateWithTimeout') &&
  capture.includes('const WILDLIFE_MOTION_OBSERVATION_MS = 45000') &&
  capture.includes('await page.waitForTimeout(WILDLIFE_MOTION_OBSERVATION_MS)') &&
  capture.includes('minimumDisplacementMeters:.20') &&
  capture.includes('const wildlifeMotionFinal=await evaluateWithTimeout') &&
  capture.includes("playingWalk=ownGroups.filter(group=>group.isPlaying&&/walk/i.test(String(group.name||'')))") &&
  capture.includes('displacementMeters:round(displacement,3)') &&
  capture.includes('row.displacementMeters<.20||!row.playingWalk.length') &&
  capture.includes('terrestrial-wildlife-motion-or-walk-clip-failed'),
  'Acceptance must measure actual root displacement and a live Walk clip for all three terrestrial animals before visual capture pinning.');
assert.ok(game.includes('optionalFaunaScheduleFallback=setTimeout(dispatchOptionalFaunaSchedule,250)') &&
  game.includes('requestAnimationFrame(()=>requestAnimationFrame(dispatchOptionalFaunaSchedule))') &&
  game.includes('if(optionalFaunaScheduleDispatched)return;') &&
  !game.includes('requestAnimationFrame(()=>requestAnimationFrame(scheduleOptionalFauna));'),
  'Deferred fauna scheduling must have a finite timer fallback if the page is backgrounded or RAF is throttled.');
assert.ok(capture.includes('const unpinnedBirds=await page.evaluate(ids=>') &&
  capture.includes('control?.setPinned?.(id,false)') &&
  capture.includes('const failedUnpins=unpinnedBirds.filter(item=>!item.unpinned)') &&
  capture.includes('const repinnedBirds=await page.evaluate(ids=>') &&
  capture.includes('control?.setPinned?.(id,true)') &&
  capture.includes('const failedRepins=repinnedBirds.filter(item=>!item.pinned)'),
  'The five gulls must be temporarily unpinned while flight translation is measured, then repinned before visual captures continue.');
assert.ok(capture.includes('assert.equal(manifest.failures.length,0') &&
  capture.includes('La aceptación de fauna no puede pasar con fallos'),
  'Any recorded fauna, gull-flight, geometry, animation or loading failure must fail the capture job instead of returning captured.');
assert.ok(capture.includes('const finalAnimationAudit=await evaluateWithTimeout') &&
  capture.includes('manifest.animationContinuity=finalAnimationAudit') &&
  capture.includes('actorsWithoutLiveAnimations=finalAnimationAudit.actors.filter(actor=>!actor.present||!actor.playingGroups.length)') &&
  capture.includes('flight.wingUpdateTicks<1') &&
  capture.includes("code:'fauna-animation-continuity-failed'"),
  'After all visual captures, every terrestrial animal and gull must still have a live skeletal animation group and the gull flight/wing controller must still be updating.');
const birdMotionStart=game.indexOf('ambientBirds.forEach(b=>{');
const birdMotionEnd=game.indexOf('updateIslandInvasion(dt);',birdMotionStart);
const birdMotion=game.slice(birdMotionStart,birdMotionEnd);
assert.ok(birdMotionStart>=0&&birdMotionEnd>birdMotionStart &&
  birdMotion.includes('if(b.capturePinned!==true){') &&
  birdMotion.includes('const gullFocus=onShip?ship.position:player.root.position,anchorBlend=Math.min(1,Math.max(0,dt||0)*2.8);') &&
  birdMotion.includes('b.root.position.x=b.centerX+Math.cos(a)*b.radius;') &&
  birdMotion.includes('b.root.position.z=b.centerZ+Math.sin(a)*b.radius;') &&
  birdMotion.includes('else if(b.animation)b.animation.speedRatio=.90+.18*Math.sin(elapsed*1.5+b.phase);') &&
  birdMotion.indexOf('else if(b.animation)')>birdMotion.indexOf('if(b.capturePinned!==true){'),
  'La trayectoria de las gaviotas debe seguir al jugador; fijar el pivote de captura nunca debe detener el clip esquelético de las alas.');
assert.ok(builder.includes('flightCenterX:initialGullFocus.x,flightCenterZ:initialGullFocus.z') &&
  builder.includes('const gullFocus=onShip?ship.position:player.root.position;') &&
  builder.includes('const anchorBlend=b.capturePinned===true?0:Math.min(1,Math.max(0,frameDelta)*2.8);') &&
  builder.includes('b.flightCenterX=homeCenterX;b.flightCenterZ=homeCenterZ;') &&
  builder.includes('if(flight){') && builder.includes('if(!flight.isPlaying)flight.start(true,1,flight.from,flight.to);'),
  'El controlador final de Babylon debe mantener el flock sobre el área jugable y el grupo Fly activo incluso mientras el harness fija la trayectoria.');
const faunaCapturePinStart=capture.indexOf("const shouldPinActor=true;");
const faunaCapturePinEnd=capture.indexOf("logProgress('actor-capture-complete',animal.id);",faunaCapturePinStart);
const faunaCapturePinBlock=capture.slice(faunaCapturePinStart,faunaCapturePinEnd);
assert.ok(faunaCapturePinStart>=0&&faunaCapturePinEnd>faunaCapturePinStart &&
  faunaCapturePinBlock.includes("setPinned(animalId,true)") &&
  faunaCapturePinBlock.includes("}finally{") &&
  faunaCapturePinBlock.includes("setPinned(animalId,false)") &&
  faunaCapturePinBlock.includes("'restore-fauna-motion '+animal.id"),
  'Las cuatro vistas de cada animal deben mantener estable su trayectoria y restaurar el movimiento incluso cuando una captura sea rechazada.');
assert.ok(capture.includes("const sampleGullWorldPositions=()=>page.evaluate") &&
  capture.includes("const readGullFlightDiagnostics=()=>page.evaluate") &&
  capture.includes("return Number(flight?.frameTicks)>=start+4") &&
  capture.includes("Number(flight?.registeredBirds)===expectedBirds") &&
  capture.includes("Number(flight?.updatedBirds)===expectedBirds") &&
  capture.includes("Number(flight?.updateErrors)===0") &&
  capture.includes("timeout:15000,polling:100") &&
  capture.includes("code:'gull-flight-controller-no-frame'") &&
  capture.includes("manifest.gullFlightStartupDiagnostic=controllerBefore") &&
  capture.includes("gull-flight-controller-not-started.png") &&
  capture.includes("gull-flight-controller-stalled-after-first-frame") &&
  capture.includes("manifest.gullFlightStallDiagnostic=diagnostics") &&
  capture.includes("gull-flight-controller-stalled.png") &&
  capture.includes("renderLoopFallbackTicks") &&
  capture.includes("wingUpdateTicks") &&
  capture.includes("wingUpdateErrors") &&
  capture.includes("lastWingError") &&
  capture.includes("lastUpdateSource") &&
  capture.includes("lastSkipReason") &&
  capture.includes("await Promise.all([") &&
  capture.includes("new Promise(resolve=>setTimeout(resolve,2200))") &&
  capture.includes("visualMeshDisplacementMeters") &&
  capture.includes("code:'gull-flight-translation-stalled'") &&
  capture.includes("requiredDisplacementMeters:.35") &&
  capture.includes("manifest.gullFlightController={") &&
  capture.includes("code:'gull-flight-controller-incomplete'"),
  'Fauna acceptance must distinguish an empty roster from a stalled render loop, preserve engine/scene diagnostics when no first tick arrives, require all five registered and updated gulls, and still prove real world-space translation; wing animation alone is insufficient.');
assert.ok(capture.includes("const postEntryLoaded=Number(manifest.startup.deferredFauna?.terrestrial)") &&
  capture.includes("Number.isFinite(postEntryLoaded)?postEntryLoaded"),
  'The post-worldReady fauna acceptance must count the live deferred roster, not the intentionally empty pre-entry snapshot.');
assert.ok(capture.includes('animationGroups'));
assert.ok(capture.includes('if(angleDegrees===0||imageIntegrity?.valid===false){') &&
  capture.includes("if(view.bindPosePng&&(angle.id==='front'||view.imageIntegrity?.valid!==true)){"),
  'Cada vista de fauna rechazada debe guardar una captura diagnóstica adicional sin skinning, sin alterar el veredicto visual estricto.');
assert.ok(capture.includes('if(angleDegrees===0||imageIntegrity?.valid===false){') &&
  capture.includes("angle:'bindpose-no-skinning'") &&
  capture.includes('captureDiagnostics:window.__ELSN_FAUNA_FAILED_CAPTURE__') &&
  capture.includes('captureDiagnostics:view.captureDiagnostics'),
  'A front-view failure must still export the gull bind pose and per-mesh render diagnostics before rejection.');
assert.ok(capture.includes('captureCanvas'));
assert.ok(capture.includes('api.prepareStaticCaptureFrame()') &&
  capture.includes('result?.renderLoopStopped!==true') &&
  capture.includes('result?.manualFrameRendered!==true') &&
  capture.indexOf('const staticCaptureState=await evaluateWithTimeout')>=0 &&
  capture.indexOf('const staticCaptureState=await evaluateWithTimeout')<capture.indexOf("setStage('capturing-four-verified-views'"),
  'The fauna harness must stop the live render loop and establish one manual frame before changing cameras or capturing the isolated animals.');
const rasterCaptureStart=capture.indexOf('const actorWasEnabled=root.isEnabled?.()!==false;');
const rasterCaptureEnd=capture.indexOf('if(backgroundPng){',rasterCaptureStart);
const rasterCaptureBlock=capture.slice(rasterCaptureStart,rasterCaptureEnd);
assert.ok(capture.includes("source:'same-frame-projected-animal-bounds-raster-diff'") &&
  capture.includes('changedPixels>=140') && capture.includes('rasterFillRatio>=.015') && capture.includes('projectedFillRatio:number(projectedFillRatio)') && capture.includes('rasterBoundsSamples') &&
  capture.includes('B.Vector3.Project') && capture.includes('backgroundPng=captureFrame();') &&
  capture.includes('const subjectMeshVisibility=meshes.map(mesh=>({') &&
  capture.includes('state.mesh.isVisible=false;') && capture.includes('state.mesh.visibility=0;') &&
  capture.includes('state.mesh.isVisible=state.isVisible;') && capture.includes('state.mesh.visibility=state.visibility;') &&
  capture.includes('scene.incrementRenderId?.();') &&
  rasterCaptureStart>=0 && rasterCaptureEnd>rasterCaptureStart &&
  !rasterCaptureBlock.includes('requestAnimationFrame') &&
  capture.includes('view.imageIntegrity?.valid===true'),
  'Four-view fauna captures must hide the actor and every selected skinned mesh for a manual same-frame control render, restore exact visibility flags, validate raster silhouette density, and reject empty captures.');
assert.ok(capture.includes('measuredBounds:animal.bounds') &&
  capture.includes('initialPosition:animal.position') &&
  !capture.includes('initialPosition:animal.spawnPosition||animal.position') &&
  capture.includes('const min=measuredBounds?.min,max=measuredBounds?.max'),
  'The capture camera must anchor measured skinned world bounds to the exact same live-position snapshot, then apply only subsequent actor movement; stale readiness spawn coordinates must never shift the framing.');

assert.ok(capture.includes('const visualCaptureCount=manifest.captures.filter(capture=>ANGLES.some(angle=>angle.id===capture.angle)).length') &&
  capture.includes("capture.angle==='bindpose-no-skinning'"),
  'Four cardinal camera views must be counted separately from optional bind-pose diagnostic images.');
assert.ok(capture.includes('assert.equal(manifest.warnings.length,0'),
  'Fauna visual acceptance must fail on unresolved count, geometry, rig, animation, material or texture anomalies.');
assert.ok(capture.includes("if(expected!==landAnimals.length||(manifest.startup.worldReady&&expected!==loaded))"),
  'A timed-out startup recorder must not override the number of actors actually mounted in the live scene.');
assert.ok(capture.includes("if(animal.textures.some(texture=>texture.ready===false||texture.ready===null))") &&
  capture.includes("code:'missing-materials'"),
  'Material-only GLBs must not be reported as missing textures; pending textures and missing materials must remain visible.');
assert.ok(sheet.includes('fauna-contact-sheet.jpg'));
assert.ok(sheet.includes('fauna-inspection-report.md'));
assert.ok(sheet.includes('raster_invalid') && sheet.includes('Capturas sin evidencia raster suficiente') &&
  sheet.includes('rasterVerifiedCount'),
  'The contact sheet must preserve incomplete images and explicitly report their missing visual evidence rather than silently treating them as verified.');

assert.ok(capture.includes("flightObserverTicks:Number(flight?.observerTicks)") &&
  capture.includes("flightRenderLoopTicks:Number(flight?.renderLoopTicks)") &&
  capture.includes("flightRenderLoopFallbackTicks:Number(flight?.renderLoopFallbackTicks)") &&
  capture.includes("flightRegisteredBirdIds:Array.isArray(flight?.registeredBirdIds)") &&
  capture.includes("flightLastSkipReason:flight?.lastSkipReason") &&
  capture.includes("gullFlightStartupDiagnostic=controllerBefore") &&
  capture.includes("gullFlightStallDiagnostic=diagnostics"),
  'The visual gate must retain scene-observer and render-loop fallback counters, registered bird identities, skip reasons and both startup/stall snapshots so future flight regressions are attributable.');
assert.ok(capture.includes("timeout:15000,polling:100") &&
  capture.includes("gull-flight-controller-no-frame") &&
  capture.includes("gull-flight-controller-stalled-after-first-frame") &&
  capture.includes("minimumFlightFrameTicks:4") &&
  capture.includes("requiredDisplacementMeters:.35"),
  'The flight gate must distinguish delayed first frame from a later stall, preserve evidence for each and still require real displacement.');
assert.ok(capture.includes("window.__ELSN_GAMEPLAY_ENTRY_WARMUP__") &&
  capture.includes("await page.waitForFunction(()=>window.__ELSN_GAMEPLAY_ENTRY_WARMUP__&&window.__ELSN_GAMEPLAY_ENTRY_WARMUP__.active!==true") &&
  capture.includes("timeout:45000,polling:100") &&
  capture.includes("manifest.startup.gameplayEntryWarmup"),
  'Fauna motion/camera capture must wait for the gameplay-camera warm-up to release its cover, with enough test-only allowance for the slow software GPU.');
assert.ok(capture.includes("api.setNormalWander(String(root.name),true)") &&
  capture.includes('WILDLIFE_NORMAL_AI_OBSERVATION_MS') &&
  capture.includes("normalAiMotion") &&
  capture.includes("row.movementAccepted") &&
  capture.includes("row.displacementMeters<.10"),
  'The acceptance must measure displacement from the normal gameplay wildlife AI, not only a forced capture corridor.');
assert.ok(capture.includes("const WILDLIFE_NORMAL_AI_OBSERVATION_MS = SKINNING_MODE === 'cpu' ? 45000 : 6500;") &&
  capture.includes('CPU skinning under headless SwiftShader can spend several seconds in a single frame.') &&
  capture.includes("row.displacementMeters<.10"),
  'The CPU skinning diagnostic must allow enough real render-loop frames for AI observation without weakening the required movement or locomotion checks; the GPU path retains its shorter observation window.');
assert.ok(capture.includes('// sampledBodyCenter is therefore already in world space at the current position; adding') &&
  capture.includes('const bodyCenter=sampledBodyCenter;') &&
  capture.includes('const horizontalOffset=rawMeasuredOffset;') &&
  !capture.includes('sampledBodyCenter.x+actorDelta.x'),
  'Wildlife pivot acceptance must compare current world-space body bounds directly to the live actor pivot; it must never add the spawn-to-current displacement a second time.');
assert.ok(capture.includes('manifest.wildlifePivotAlignment') &&
  capture.includes('horizontalOffsetMeters>1.0') &&
  capture.includes('manifest.wildlifePlayerCollision') &&
  capture.includes('api.blocksPlayerAt(rig.position.x,rig.position.z,.75)') &&
  capture.includes("row.blocked"),
  'The visual acceptance must reject misaligned animal pivots and missing player-versus-animal collision.');
assert.ok(builder.includes("setNormalWander:(actorId,enabled)=>") &&
  builder.includes("if(!testModeEnabled)return {ok:false,reason:'test-mode-required'};") &&
  builder.includes("animal._wildlifeNextDecisionAt=0;animal._wildlifeLastDecisionAt=elapsed;"),
  'The movement test hook must activate the normal gameplay AI only in test mode and preserve the production controller path.');
console.log('Fauna visual capture contract: PASS (live animal inventory, rig, texture and animation diagnostics, plus four camera-verified views per animal).');

assert.ok(capture.includes('actorWorldMatrix') && capture.includes('actorPosition:diagnosticVector') &&
  capture.includes('renderCamera:{') && capture.includes('viewMatrix:diagnosticMatrix') &&
  capture.includes('alwaysSelectAsActiveMesh:mesh.alwaysSelectAsActiveMesh') &&
  capture.includes('minimumWorld:diagnosticVector(box.minimumWorld)'),
  'A rejected fauna silhouette must preserve the exact actor, camera, mesh-transform and world-bounds state needed to distinguish a runtime visibility defect from a capture-camera mismatch.');
