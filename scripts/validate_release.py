#!/usr/bin/env python3
"""Release integrity checks for the generated EL SIN NOMBRE website."""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
VERSION_FILE = ROOT / "VERSION"
EXPECTED_VERSION = VERSION_FILE.read_text(encoding="utf-8").strip()
if not re.fullmatch(r"\d+\.\d+\.\d+", EXPECTED_VERSION):
    raise SystemExit(f"VERSION debe contener una versión semántica X.Y.Z; recibida: {EXPECTED_VERSION!r}")

VISUAL_ACCEPTANCE_MARKERS = (
    "window.__ELSN_RENDER_RESOLUTION=()=>{",
    "window.getGamePerformanceSnapshot=(options={})=>{",
    "gpuTimerQueryStatus",
    "const gpuTimerQueryExtensionName=profileDiagnosticsEnabled?",
        "params.get('phase1-diagnostics')==='1'",
    "gpuContextCanvas.addEventListener('webglcontextlost'",
    "window.__ELSN_GPU_CONTEXT_LIFECYCLE=gpuContextLifecycle;",
    "renderPipelineDiagnostics:(()=>{try{const pipeline=renderPipeline||null;",
    "if(perfAuditScenario==='sin seleccionar')return null;",
    "if(perfAuditScenario==='sin seleccionar')return;",
    "if(performanceAuditActive){endPerfGpuQuery(perfGpuQuery);recordPerformanceAuditFrame(rawFrameMs);}",
    "performanceAuditActive=perfAuditScenario!=='sin seleccionar'",
    "perfGpuPending.length=0;perfGpuActiveQuery=null;perfGpuExtension=null;perfGpuMode='unavailable';perfGpuDisjoint=false;",
    "const gpuTimerQueryAutoEnabled=profileDiagnosticsEnabled&&!!gpuTimerQueryExtensionName;",
    "physicalPixelCoveragePct",
    "physicalPixelWidth",
    "physicalPixelHeight",
    "window.getGameVisualActorDiagnostics=()=>{",
    "window.getGameNpcVisualDiagnostics=()=>{",
    "window.__ELSN_GET_NPC_VISUAL_DIAGNOSTICS__=()=>({capturedAt:new Date().toISOString()",
    "const describeNpcVisual=(parts,role)=>{",
    "const npcHierarchy=node=>{",
    "source:'bone-local-matrix'",
    "flightCurrentFrame:flight&&typeof flight.getCurrentFrame==='function'?Number(flight.getCurrentFrame()):null",
    "RealCastawayStickBranch",
    "const forwardCarryAxis=modelForward.clone().scale(.62).add(worldUp.scale(.78)).normalize();",
    "capsule('RealCastawayStickShaft',club,[0,.68,0],1.34,.078,M.woodLight,[.025,0,.015]);",
    "function ensureNpcOverlayAnchor(parts,force=false){",
    "parts.overlayHealthMeshes=[",
    "maintainNpcOverlayAnchors(now);",
    "function updateAmbientGullFlight(nowSeconds,updateSource='scene-observer'){",
    "gullWingFlapObserver=scene.onBeforeRenderObservable.add",
    "function maintainActiveEnemyVisuals(nowMs){",
    "maintainActiveEnemyVisuals(now);",
    "class NordicWaterGpuPlugin extends B.MaterialPluginBase",
    "ground.setVerticesData('norseWaterCoastalCap',waterCoastalCapStrength,false,1)",
    "positionUpdated.y=mix(nwHeight,min(nwHeight,nwCap),nwCoast)",
    "normalUpdated=normalize(vec3(-nwSlopeX,1.0,-nwSlopeZ))",
    "window.__ELSN_WATER_GPU__={",
    "cpuMeshVertexEvaluations:0,dynamicPositionUploads:0,dynamicNormalUploads:0,dynamicColorUploads:0",
    "syncNordicWaterReflectionIsland()",
    "if(foamWorkDue){",
    "M.water.diffuseTexture.uOffset=(oceanTime*.010)%1",
    "const holderParent=equippedWeapon==='club'?realPlayerModelPivot:(socket||realPlayerModelPivot);",
    "realWeaponHolder.parent=socket||realPlayerModelPivot;",
    "window.__ELSN_GULL_FLIGHT_RENDER__={active:true,frameTicks:0,updatedBirds:0,updateErrors:0,worldMatrixRecoveries:0,stalledBirds:0,lastTimestamp:null,lastError:null};",
    "updateAmbientGullFlight(now,'scene-observer');",
    "function updateAmbientGullFlight(nowSeconds,updateSource='scene-observer'){",
    "function updateGullWingFlapPoseSafe(now,source='scene-observer'){",
    "observerTicks:0,renderLoopTicks:0,renderLoopFallbackTicks:0",
    "registeredBirds:0,registeredBirdIds:[],emptyFlockTicks:0",
    "lastSkipReason:'awaiting-first-frame'",
    "try{scene.render();}finally{",
    "updateAmbientGullFlight(fallbackAt,'engine-render-loop-fallback')",
    "updateGullWingFlapPoseSafe(fallbackAt,'engine-render-loop-fallback')",
    "flightAfterRender.renderLoopFallbackTicks++",
    "flightController:{",
    "renderLoopFallbackTicks:Number(gullFlightRenderState.renderLoopFallbackTicks)||0",
    "lastWingError:gullFlightRenderState.lastWingError||null",
    "gullFlightRenderState=window.__ELSN_GULL_FLIGHT_RENDER__",
    "if(node._isWorldMatrixFrozen&&typeof node.unfreezeWorldMatrix==='function')",
    "node.unfreezeWorldMatrix();gullFlightRenderState.ancestorMatrixRecoveries++;",
    "mesh.computeWorldMatrix(true)",
    "if(importedRoot.parent!==visualRoot)",
    "function evaluateCoastalGullFlightPoint(angle,phase,radius,altitude,centerX,centerZ){",
    "const angularRate=baseAngularSpeed+.08*.47*Math.cos(flightElapsed*.47+phase*.37)+.025*.19*Math.cos(gustPhase);",
    "if(!Number.isFinite(b.flightClockOrigin))b.flightClockOrigin=nowSeconds;",
    "flightElapsed=Math.max(0,nowSeconds-b.flightClockOrigin)",
    "flightDistanceMeters",
    "flightVisualStallSeconds",
    "b.root.position.set(currentX,currentY,currentZ);",
    "b.root.rotation.set(pitch,heading,bank);",
    "recoverGullWorldHierarchy(b)",
    "flightLastVisualStepMeters",
    "GULL_HIERARCHY_REPAIR_INTERVAL_SECONDS=3",
    "GULL_VISUAL_SAMPLE_INTERVAL_SECONDS=.25",
    "b.__elsnGullHierarchyCache",
    "visualSampleDue",
    "const vxAngle=-major*sinA-major*.15*sin2",
    "const axAngle=-major*cosA-major*.3*cos2",
    "worldCenter:B.Vector3.Zero()",
    "const center=group.worldCenter;center.x=group.center.x*m[0]+group.center.y*m[4]+group.center.z*m[8]+m[12];",
    "frustumPlanes=scene.frustumPlanes",
    "activeCamera=scene.activeCamera",
    "base.data[appendIndex++]=mesh",
    "base.length=appendIndex",
    "renderedMeshPosition",
    "b.flightUpdateTicks=(Number(b.flightUpdateTicks)||0)+1;",
    "if(!flight.isPlaying)flight.start(true,1,flight.from,flight.to);",
)

HTML_PAGES = (
    "index.html",
    "guest.html",
    "guest/index.html",
    "invitado/index.html",
)
MANIFESTS = (
    "manifest.webmanifest",
    "guest-manifest.webmanifest",
    "invitado-manifest.webmanifest",
    "guest-file-manifest.webmanifest",
)
REQUIRED_FILES = (
    "index.html",
    f"assets/runtime/el-sin-nombre-runtime-{EXPECTED_VERSION}.js",
    "guest.html",
    "guest/index.html",
    "invitado/index.html",
    "sw.js",
    "scripts/nordic/coastal-interaction.js",
    "scripts/nordic/navigation-suite.js",
    "scripts/nordic/atmosphere-system.js",
    "scripts/nordic/world-inspection.js",
    "scripts/world-startup-coordinator.js",
    "scripts/npc-agent-core.js",
    "scripts/npc-agent-runtime.js",
    "scripts/game-session-recorder.js",
    "scripts/npc-dialogue-core.js",
    "scripts/npc-dialogue-runtime.js",
    "scripts/npc-village-brain-core.js",
    "scripts/npc-dialogue.css",
    *MANIFESTS,
    "icon.svg",
    "assets/asset-manifest.json",
    "assets/cover/1797294211002.jpg",
    "assets/environmentSpecular.env",
    "assets/textures/sand-color.jpg",
    "assets/textures/sand-normal-gl.jpg",
    "assets/textures/sand-roughness.jpg",
    "assets/vendor/babylon.js",
    "assets/vendor/babylonjs.loaders.min.js",
    "assets/vendor/meshopt_decoder.js",
    "assets/models/viking-rigged.glb",
    "assets/models/armored-knight-rigged.glb",
    "assets/models/man-base-character-rigged.glb",
    "assets/models/Seagull.glb",
    "assets/models/forest/mature-scots-pine-tree.glb",
    "assets/models/forest/mature-norway-spruce-tree.glb",
    "assets/models/forest/oak-textured.glb",
    "assets/models/wildlife/Deer.glb",
    "assets/models/wildlife/Stag.glb",
    "assets/models/wildlife/Wolf.glb",
    "assets/audio/menu/winter_s_final_toll.mp3",
    "assets/audio/gameplay/the_weight_of_empire.mp3",
)
REQUIRED_ASSETS = tuple(
    path for path in REQUIRED_FILES
    if path.startswith("assets/") and path != "assets/asset-manifest.json"
)

def fail(message: str) -> None:
    raise SystemExit(f"RELEASE VALIDATION FAILED: {message}")

def read_text(relative: str) -> str:
    try:
        return (DIST / relative).read_text(encoding="utf-8")
    except (OSError, UnicodeError) as exc:
        fail(f"No se pudo leer {relative}: {exc}")

def main() -> None:
    index_document = read_text("index.html")
    runtime_relative = f"assets/runtime/el-sin-nombre-runtime-{EXPECTED_VERSION}.js"
    runtime_source = read_text(runtime_relative)
    deferred_runtime_tag = f'<script defer src="./{runtime_relative}" fetchpriority="high"></script>'
    runtime_preload_tag = f'<link rel="preload" as="script" href="./{runtime_relative}" fetchpriority="high">'
    if index_document.count(deferred_runtime_tag) != 1 or index_document.count(runtime_preload_tag) != 1:
        fail("El runtime principal debe cargarse una vez como script externo diferido y precargado.")
    if len(runtime_source) < 900_000:
        fail("El runtime externo principal está truncado o inesperadamente pequeño.")
    inline_script_bodies = re.findall(r"<script[^>]*>(.*?)</script>", index_document, flags=re.IGNORECASE | re.DOTALL)
    if not inline_script_bodies or max(map(len, inline_script_bodies)) > 100_000:
        fail("El documento no debe volver a incrustar el megascript principal; los bloques inline deben seguir siendo ligeros.")
    for page in HTML_PAGES:
        page_document = read_text(page)
        if page_document.count(deferred_runtime_tag) != 1 or page_document.count(runtime_preload_tag) != 1:
            fail(f"La ruta {page} no carga y precarga una sola vez el runtime externo diferido.")
    service_worker_document = read_text("sw.js")
    if f'"./{runtime_relative}"' not in service_worker_document:
        fail("El Service Worker no precachea el runtime principal diferido para el arranque offline.")
    if f'"./scripts/game-session-recorder.js?v={EXPECTED_VERSION}-session-audit1"' not in service_worker_document:
        fail("El Service Worker no precachea la URL exacta versionada del registrador de sesiones para el reinicio offline.")

    # Keep source-level release checks over the complete runtime while validating the
    # document separately for its actual deferred-script/preload references.
    index_html = index_document + "\n" + runtime_source
    for marker in VISUAL_ACCEPTANCE_MARKERS:
        if marker not in index_html:
            fail("El paquete visual no contiene el arreglo obligatorio: " + marker)

    for marker in ("getGameNpcVisualDiagnostics", "warriors:(humanEnemyParts||[])", "civilians:(humanCivilianParts||[])", "source:'bone-local-matrix'"):
        if marker not in index_html:
            fail("El paquete no contiene diagnóstico bajo demanda de cuerpos humanos y matrices de alas: " + marker)
    npc_diagnostic_source = index_html[index_html.find("const npcHierarchy=node=>"):index_html.find("const hostiles=(enemies||[])")]
    if "requestAnimationFrame" in npc_diagnostic_source or "scene.onBeforeRenderObservable" in npc_diagnostic_source:
        fail("El diagnóstico de cuerpos NPC no puede introducir un bucle por fotograma en la partida.")

    missing = [relative for relative in REQUIRED_FILES if not (DIST / relative).is_file()]
    if missing:
        fail("Faltan archivos requeridos: " + ", ".join(missing))
    empty = [relative for relative in REQUIRED_FILES if (DIST / relative).stat().st_size == 0]
    if empty:
        fail("Hay archivos requeridos vacíos: " + ", ".join(empty))
    loading_markers = (
        "elsnStartupProgressPanel",
        "elsnStartupProgressElapsed",
        "startupProgressSteps",
        "elsnStartupProgressTrack",
        "elsnStartupProgressFill",
        "elsn-sp-segments",
    )
    if any(marker not in index_html for marker in loading_markers):
        fail("La pantalla de carga debe incluir el HUD cinematográfico único, su barra real y los seis hitos.")
    if "#elsnStartupProgressPanel{position:fixed;inset:0" not in index_html or "#loading .loadBottom{display:none!important}" not in index_html or "document.body.appendChild(panel)" not in index_html:
        fail("El HUD debe cubrir el viewport, ocultar la interfaz antigua duplicada y vivir fuera del contenedor de carga.")
    if any(marker in index_html for marker in (".elsn-sp-grid", ".elsn-sp-step", "En esta fase:")):
        fail("La pantalla no debe recuperar tarjetas de fases ni duplicar el texto/temporizador antiguo.")
    atmosphere_source = read_text("scripts/nordic/atmosphere-system.js")
    world_inspection_source = read_text("scripts/nordic/world-inspection.js")
    inspector_html = (ROOT / "inspector/index.html").read_text(encoding="utf-8")
    inspector_live_source = (ROOT / "inspector/phase1-live.js").read_text(encoding="utf-8")
    inspector_style_source = (ROOT / "inspector/style.css").read_text(encoding="utf-8")
    if "root.ELSNWorldInspection" not in world_inspection_source or "capture(context" not in world_inspection_source or "visualIntegrity" not in world_inspection_source or "playingAnimationGroups" not in world_inspection_source or "textureReadiness" not in world_inspection_source:
        raise SystemExit("World inspection runtime is missing its individual wildlife rig, animation and texture evidence.")
    if "./scripts/nordic/world-inspection.js" not in index_html:
        raise SystemExit("index.html is missing the world inspection runtime script.")
    atmosphere_markers = (
        "class AtmosphereSystem",
        "static computeSolarState(value, target)",
        "static computeLightingProfile(value)",
        "setTime(value)",
        "setDayDuration(seconds)",
        "setSpeed(value)",
        "VolumetricLightScatteringPostProcess",
        "CascadedShadowGenerator",
        "NorseNightHearthPool_",
        "norseAtmosphereFragmentShader",
        "auroraStrength",
        "this.highHeadroomQualityMobile = !!o.highHeadroomQualityMobile;",
        "this.quality === 'mobile-high'",
        "pipeline.fxaaEnabled = !mobileHigh;",
        "this.quality === 'high' && !this.isTouchDevice",
        "this.quality === 'low' || this.isTouchDevice",
    )
    comparison_capture_source = (ROOT / "scripts" / "hrafn-before-after.mjs").read_text(encoding="utf-8")
    comparison_report_source = (ROOT / "scripts" / "create_hrafn_ab_report.py").read_text(encoding="utf-8")
    if (
        "wildlifeInspectionGrid" not in inspector_html
        or "renderWildlifeInspection" not in inspector_live_source
        or "visualIntegrity" not in inspector_live_source
        or "wildlife-inspection-card" not in inspector_style_source
        or "function finishLiveSession()" not in inspector_live_source
        or "elsn-inspector-session-report" not in inspector_live_source
        or "captureZoneFrame" not in comparison_capture_source
        or "manifest.zones" not in comparison_capture_source
        or 'zone["phasePreviews"] = phase_previews' not in comparison_report_source
    ):
        raise SystemExit("Inspector Center is missing wildlife inspection evidence, the live-session report or the multi-zone before/after comparison pipeline.")
    missing_atmosphere_markers = [marker for marker in atmosphere_markers if marker not in atmosphere_source]
    if missing_atmosphere_markers:
        fail("El sistema atmosférico unificado está incompleto: " + ", ".join(missing_atmosphere_markers))
    atmosphere_tag = '<script src="./scripts/nordic/atmosphere-system.js"></script>'
    game_runtime_marker = deferred_runtime_tag
    if atmosphere_tag not in index_html:
        fail("La página principal no carga el sistema atmosférico unificado.")
    if index_html.count(game_runtime_marker) != 1 or index_html.index(atmosphere_tag) > index_html.index(game_runtime_marker):
        fail("El sistema atmosférico debe cargarse antes del runtime principal.")
    for marker in ("sparkDx*sparkDx+sparkDz*sparkDz>140*140", "smokeDx*smokeDx+smokeDz*smokeDz>180*180", "f.light.isEnabled==='function'&&!f.light.isEnabled()"):
        if marker not in index_html:
            fail("El runtime ambiental debe evitar trabajo redundante de luces y efectos transparentes lejanos: " + marker)
    if "window.__ELSN_ATMOSPHERE_CONTROLS" not in index_html or "atmosphereSystem.update(dt)" not in index_html:
        fail("El reloj atmosférico no está conectado al bucle de juego y a sus controles.")
    session_recorder_source = read_text("scripts/game-session-recorder.js")
    recorder_script_url = f"./scripts/game-session-recorder.js?v={EXPECTED_VERSION}-session-audit1"
    if f'<script src="{recorder_script_url}" defer></script>' not in index_html:
        fail("El juego no carga la URL versionada del registrador ligero de informes de sesión.")
    if f'"{recorder_script_url}"' not in service_worker_document:
        fail("El Service Worker no precachea la URL versionada del registrador para el reinicio offline.")
    if "function isInspectorCenterPath()" not in read_text("scripts/npc-agent-runtime.js"):
        fail("El runtime de especialistas debe quedar aislado del modo juego y ejecutarse solo en Inspector Center.")
    if "const SPECIALISTS = Object.freeze([" not in read_text("scripts/npc-agent-core.js") or "function analyzeSessionReports(reports)" not in read_text("scripts/npc-agent-core.js"):
        fail("Falta el catálogo de especialistas o el análisis conservador de informes.")
    for marker in ("elsn-game-session-reports", "SAMPLE_INTERVAL_MS = 5000", "PERSIST_INTERVAL_MS = 15000", "MAX_SAMPLES_PER_SESSION = 1440", "MAX_ANOMALIES_PER_SESSION = 120", "MAX_STORED_SESSIONS = 20", "IDLE_SAMPLE_MIN_BUDGET_MS = 12", "IDLE_PERSIST_MIN_BUDGET_MS = 8", "IDLE_FINALIZE_MIN_BUDGET_MS = 16", "perFrameHooks: 0", "localstorage-compact-during-game+indexeddb-after-finish", 'classList.contains("game-running")', "window.top !== window.self"):
        if marker not in session_recorder_source:
            fail("El registrador de sesiones no conserva su contrato de almacenamiento acotado y modo juego: " + marker)
    for marker in ("function queueIdleSample()", "function queueIdlePersist()", "function cancelQueuedIdlePersist()", 'persistenceMode: "idle"', "state.prunedForSession", "sceneInventory", "state.sessionStartedPerformanceAt", "transaction.objectStore(STORE).put(current)", "requestIdleCallback", "new window.PerformanceObserver", '"longtask"', "drawCallsObservedDelta", "semantics-unverified", "longTaskObserverSupported", "diagnosticsReadMs", "recordPerformanceAnomaly", "runtimeErrors", "persistSession", "sampleCoverage", "relatedLongTasks", "relatedRuntimeErrors", "usedJSHeapSizeBytes"):
        if marker not in session_recorder_source:
            fail("El registrador debe medir y diferir las tareas de telemetría: " + marker)
    npc_agent_core_source = read_text("scripts/npc-agent-core.js")
    npc_agent_runtime_source = read_text("scripts/npc-agent-runtime.js")
    dialogue_core_source = read_text("scripts/npc-dialogue-core.js")
    dialogue_runtime_source = read_text("scripts/npc-dialogue-runtime.js")
    village_brain_source = read_text("scripts/npc-village-brain-core.js")
    dialogue_style_source = read_text("scripts/npc-dialogue.css")
    for marker in (
        '<link rel="stylesheet" href="./scripts/npc-dialogue.css">',
        '<script src="./scripts/npc-dialogue-core.js" defer></script>',
        '<script src="./scripts/npc-dialogue-runtime.js" defer></script>',
        "window.__ELSN_GAME_DIALOGUE_BRIDGE__",
        "maxVisibleBubbles:4",
    ):
        if marker not in index_html:
            fail("El juego no integra correctamente los diálogos ambientales: " + marker)
    brain_script_tags = (
        f'<script src="./scripts/npc-village-brain-core.js?v={EXPECTED_VERSION}"></script>',
        f'<script src="./scripts/npc-village-brain-core.js?v={EXPECTED_VERSION}" defer></script>',
    )
    if not any(tag in index_html for tag in brain_script_tags):
        fail("El juego debe cargar una sola copia versionada del cerebro NPC antes del runtime de campaña.")
    if "const MAX_VISIBLE_BUBBLES=4" not in dialogue_core_source or "MAX_RANGE_METERS=26" not in dialogue_core_source:
        fail("El núcleo de diálogos debe mantener cuatro bocadillos como máximo y un radio de 18 metros.")
    if "slot.texture.update(true);slot.lastUploadInvertY=true;" not in dialogue_runtime_source or "uploadInvertY:slot.lastUploadInvertY===true" not in dialogue_runtime_source:
        fail("La textura de diálogo NPC debe invertir el canvas al subirlo para mantener el texto vertical en el plano Babylon.")
    if "root.ELSN_NPC_VILLAGE_BRAIN=api" not in village_brain_source or any(marker not in village_brain_source for marker in ("function createState(", "function chooseMode(", "function chooseGoal(", "function chooseStep(", "function smoothAngle(", "function computeLocomotion(", "function evaluateThreat(", "function chooseCombatIntent(", "function formationOffset(", "function attackTelegraph(")):
        fail("El cerebro NPC debe incluir locomoción avanzada, percepción de amenazas, intención táctica, formaciones y telegráficos de ataque.")
    if any(marker not in index_html for marker in ("npcVillageBrain.chooseMode(", "npcVillageBrain.chooseGoal(", "npcVillageBrain.chooseStep(", "npcVillageBrain.computeLocomotion(", "tryLandMove(x,z,.43)", "worldEntityVisualDue(npc,npcPosition.x,npcPosition.z)")):
        fail("La IA NPC debe integrar locomoción con aceleración y giro, LOD existente y colisión del mundo.")
    if "ambientUpdateAccumulator>=(isConstrainedMobile?1/10:(isPerformanceMode?1/30:1/60))" not in index_html:
        fail("La IA de aldeanos no puede aumentar la frecuencia de actualización ni alterar el presupuesto móvil.")
    if "ambientUpdateAccumulator>=(isConstrainedMobile?1/10:(isPerformanceMode?1/30:1/60))" not in index_html:
        fail("La IA de aldeanos no puede aumentar la frecuencia de actualización ni alterar el presupuesto móvil.")
    if "dialogueAmbientByRoot=new Map()" not in index_html or "actualParts=ambientActor&&ambientActor.parts" not in index_html:
        fail("Los diálogos deben reutilizar la identidad y profesión reales del aldeano, no inventar variantes.")
    for marker in ("function liveHeadNode(parts,scene)", "function positionBubbleAtLiveAnchor(slot,npc,scene)", "slot.mesh.parent=null", "positionBubbleAtLiveAnchor(slot,npc,s.scene)", "scene.onBeforeRenderObservable.add", "slot.mesh.billboardMode=BABYLON.Mesh.BILLBOARDMODE_ALL", "Core.POSITION_UPDATE_MS", "Core.SCHEDULER_INTERVAL_MS", "for(let i=0;i<MAX_BUBBLES;i++)slots.push(makeSlot(i))"):
        if marker not in dialogue_runtime_source:
            fail("El runtime de diálogos ha perdido la proyección o los límites de actualización: " + marker)
    enemy_entity_contract = {
        "civilian_only_dialogue_bridge": r"const match=/^Villager_(\d+)_(\d+)$/.exec(name);" in index_html,
        "combatants_rejected_by_dialogue": "function dialogueEligibleNpc(npc)" in dialogue_runtime_source and 'parts.faction==="enemy"' in dialogue_runtime_source and 'role==="warrior"' in dialogue_runtime_source,
        "combat_root_world_detach": "rootDetachRepairs" in index_html and "worldMatrix.decompose(worldScale,worldRotation,worldPosition)" in index_html,
        "visual_body_reparent": "visualBody.parent!==root" in index_html and "visualBodyLocalPosition:visualBody.position.clone()" in index_html,
        "model_root_reparent": "modelRoot.parent!==visualBody" in index_html and "modelRootLocalPosition:modelRoot.position.clone()" in index_html,
        "imported_roots_reparent": "importedRoot.parent!==modelRoot" in index_html,
        "dead_combat_entity_cannot_hit": "attacker.parts.alive===false" in index_html and "e.parts&&e.parts.alive===false" in index_html,
    }
    if not all(enemy_entity_contract.values()):
        fail("Contrato de sincronización entre combate, cuerpo 3D y diálogos incompleto: " + json.dumps(enemy_entity_contract, ensure_ascii=False))
    dialogue_matrix_contract = {"rootForced": "root.computeWorldMatrix(true)" in dialogue_runtime_source, "fullLocalBounds": "for(let corner=0;corner<8;corner++)" in index_html and "B.Vector3.TransformCoordinates(worldPoint,inverse)" in index_html, "nearbyInvisibleActorRecovery": "function recoverNpcActorVisuals(parts,nowMs)" in index_html and "lastVisualRecoveryMeshes" in index_html, "npcVisualRecoveryCache": "__elsnVisualAuditAt" in index_html and "visualAuditCacheHits++" in index_html and "npcVisualRecoveryAudit" in index_html, "enemyMeshAuditCadence": "nowMs-(parts.__elsnEnemyMeshAuditAt||0)>=1200" in index_html and "enemyMeshVisibilityAudit" in index_html and "enemyFallbackMeshAudit" in index_html, "boundedRange": "RANGE_SQUARED" in dialogue_runtime_source, "worldSpacePlane": "BABYLON.MeshBuilder.CreatePlane" in dialogue_runtime_source, "dynamicTexture": "new BABYLON.DynamicTexture" in dialogue_runtime_source, "worldSpaceDetachedCard": "slot.mesh.parent=null" in dialogue_runtime_source, "liveHeadLookup": "function liveHeadNode(parts,scene)" in dialogue_runtime_source, "liveWorldPositioning": "function positionBubbleAtLiveAnchor(slot,npc,scene)" in dialogue_runtime_source and "slot.mesh.position.copyFrom(position)" in dialogue_runtime_source, "perFrameAttachment": "scene.onBeforeRenderObservable.add" in dialogue_runtime_source and "positionBubbleAtLiveAnchor(slot,npc,scene)" in dialogue_runtime_source, "nearbyLodRecovery": "restoreNearbyNpcVisibility" in dialogue_runtime_source, "billboardCameraFacing": "BABYLON.Mesh.BILLBOARDMODE_ALL" in dialogue_runtime_source, "distanceOnlyScheduling": "Core.selectVisibleBubbles(nearby.map" in dialogue_runtime_source, "noScreenProjection": "BABYLON.Vector3.Project" not in dialogue_runtime_source}
    if not all(dialogue_matrix_contract.values()):
        fail("Contrato de proyección de diálogos incompleto en el paquete: " + json.dumps(dialogue_matrix_contract, ensure_ascii=False))
    for marker in ("updateWorldBubble(slot,s)", "outside-dialogue-range", "function positionBubbleAtLiveAnchor(slot,npc,scene)", "slot.mesh.parent=null", "positionBubbleAtLiveAnchor(slot,npc,s.scene)", "restoreNearbyNpcVisibility", "Core.selectVisibleBubbles(nearby.map"):
        if marker not in dialogue_runtime_source:
            fail("Los diálogos deben permanecer anclados al NPC y quedar ocluidos por el bosque: " + marker)
    if "occluders:trees,naturalOccluders:naturalShrubs" not in index_html:
        fail("El puente de diálogos no publica la geometría de oclusión del bosque y los arbustos.")
    if "scene.meshes" in dialogue_runtime_source or "for(const npc of allNpcs)" in dialogue_runtime_source:
        fail("El diálogo no debe recorrer todas las mallas o todos los NPC cada fotograma.")
    if "document.createElement" in dialogue_runtime_source or "elsn-npc-dialogue-layer" in dialogue_runtime_source or "slot.node.style.left" in dialogue_runtime_source or "requestAnimationFrame" in dialogue_runtime_source:
        fail("El runtime de diálogos no debe crear overlays DOM ni añadir trabajo permanente por fotograma.")
    if "pointer-events:none" not in dialogue_style_source or "function bubbleLimit()" not in dialogue_runtime_source or "window.__ELSN_NPC_DIALOGUES_RUNTIME_ACTIVE__" not in dialogue_runtime_source or "?1:MAX_BUBBLES" not in dialogue_runtime_source or "slice(0,69)" not in dialogue_runtime_source or "Math.min(1000,125+bootstrapAttempts*25)" not in dialogue_runtime_source or "window.__ELSN_NPC_DIALOGUE_BOOTSTRAP__" not in dialogue_runtime_source or "bootstrapState.status=\"ready\"" not in dialogue_runtime_source or "bootstrapAttempts++<80" in dialogue_runtime_source or "projectionFailures" not in dialogue_runtime_source or "MAX_RANGE_METERS=26" not in dialogue_core_source:
        fail("El diálogo ambiental debe reintentar el puente, limitar las tarjetas, admitir NPC cercanos y exponer fallos de proyección.")
    if "worldColliders.push({" in index_html or "registerWorldCollider({" not in index_html or "habitableColliderBackfillCount" not in index_html:
        fail("Todos los colisionadores de estructuras deben incorporarse a la rejilla espacial activa.")
    if "const fallbackShorelineRadius=(island,sample)=>{" not in index_html or "initialShorelines[col]=fallbackShorelineRadius(island,sample);" not in index_html or "const radius=island.r*(.70+.385*step/48),delta=sample(radius);" not in index_html or "emissiveColor=new B.Color3(.12,.15,.16)" not in index_html or "foamVisibility=Math.max(Math.min(.96,foamStrength/.14),.52,foamBreakStrength*.92)" not in index_html:
        fail("La espuma debe seguir el cruce medido de terreno/agua en cada ángulo y seguir siendo visible por la noche; no debe usar un radio fijo mar adentro.")
    game_specialist_markers = (
        "window.__ELSN_NPC_AGENT_CONTEXT__",
        "getCivilianRoster:()=>ambientPeople.slice()",
        '<script src="./scripts/npc-agent-core.js" defer></script>',
        '<script src="./scripts/npc-agent-runtime.js" defer></script>',
    )
    if any(marker in index_html for marker in game_specialist_markers):
        fail("El juego no debe cargar ni inicializar especialistas; su runtime pertenece exclusivamente al Inspector Center.")
    for required_npc_marker in (
        "function isEligibleCivilian(npc)",
        'parts.role !== "civilian"',
        "npc.recruited === true",
        "const SPECIALISTS = Object.freeze([",
        "function analyzeSessionReports(reports)",
        "function normalizeBridgeEndpoint(value)",
        'url.protocol !== "https:"',
    ):
        if required_npc_marker not in npc_agent_core_source:
            fail("El núcleo de especialistas NPC no mantiene las restricciones de identidad y HTTPS: " + required_npc_marker)
    if "function isInspectorCenterPath()" not in npc_agent_runtime_source or "Core.SPECIALISTS.map" not in npc_agent_runtime_source:
        fail("El runtime de especialistas debe ejecutarse solo en Inspector Center y usar identidades de especialista independientes.")
    if "context.getCivilianRoster" in npc_agent_runtime_source or "npc.aiAgent" in npc_agent_runtime_source:
        fail("El runtime del Inspector no debe etiquetar personajes civiles de la partida.")
    for required_bridge_marker in (
        'credentials: "include"',
        '"X-CSRF-Token": state.bridge.csrfToken',
        "new BroadcastChannel(",
        "cursorAvailable: Boolean(state.bridge.cursor)",
    ):
        if required_bridge_marker not in npc_agent_runtime_source:
            fail("El puente de especialistas NPC no conserva su contrato de sesión, CSRF y memoria: " + required_bridge_marker)
    if "bridge: Object.assign({}, state.bridge" in npc_agent_runtime_source:
        fail("La instantánea exportable no debe exponer el token CSRF privado del puente.")
    if 'id="game-build-version"' not in index_html or f'v{EXPECTED_VERSION}</span>' not in index_html:
        fail("La pantalla no muestra la versión exacta en una etiqueta discreta.")
    if 'font:600 7px/1.2 system-ui,sans-serif' not in index_html or 'color:rgba(226,196,135,.58)' not in index_html:
        fail("La etiqueta de versión no conserva el tamaño mínimo y el acabado dorado discreto.")
    coastal_continuity_markers = (
        "async function auditCoastalMeshContinuity(onlyIslandIndex=null)",
        "function renderedIslandHeightAt(index,x,z){",
        "const direct=renderedIslandHeightAt(index,x,z);",
        "auditCoastalMeshContinuity:(islandIndex=null)=>auditCoastalMeshContinuity(islandIndex)",
        "thresholdMeters=.05",
        "rows=isPerformanceMode?10:(isTouchDevice?32:48)",
    )
    missing_coastal_continuity_markers = [
        marker for marker in coastal_continuity_markers if marker not in index_html
    ]
    if missing_coastal_continuity_markers:
        fail(
            "La geometría costera no incluye la reparación submarina y la auditoría de uniones de 5 cm. "
            "Señales ausentes en dist/index.html: "
            + ", ".join(repr(marker) for marker in missing_coastal_continuity_markers)
        )

    for required_garrison_parent in (
        "IslandGarrisonFlagpole_'+islandIndex,outpostRoot",
        "IslandGarrisonStandard_'+islandIndex,outpostRoot",
        "IslandGarrisonStake_'+islandIndex+'_'+stake,outpostRoot",
    ):
        if required_garrison_parent not in index_html:
            fail("Las banderas y estacas de cada guarnición deben heredar la visibilidad y el movimiento de su puesto.")
    if "IslandGarrisonFlagpole_'+islandIndex,null" in index_html or "IslandGarrisonStandard_'+islandIndex,null" in index_html:
        fail("Se ha detectado una bandera de guarnición independiente que puede quedar flotando sobre el mar.")
    for required_garrison_link in (
        "flagPole.parent=outpostRoot",
        "flagGroup.parent=outpostRoot",
        "stakeMesh.parent=outpostRoot",
        "garrisonWorldToLocal=(x,y,z)=>",
        "flagGroup.position.copyFrom(flagGroupLocal)",
        "const flagPoleMesh=scene.getMeshByName('IslandGarrisonFlagpole_'+village.landIndex)",
        "flagPoleMesh?.getAbsolutePosition?.()",
        "const outpostRoot=village.outpostRoot||null",
        "const detachedPropCount=[flagPoleMesh,flagGroupMesh,...stakeMeshes].filter(prop=>!prop||prop.parent!==outpostRoot).length",
        "outpostX:root?Number(root.x.toFixed(2)):null",
    ):
        if required_garrison_link not in index_html:
            fail(f"Las piezas de guarnición deben usar transformaciones reales de mundo/local y comprobar su apoyo y parentesco. Marcador ausente: {required_garrison_link}")

    for required_garrison_animation in (
        "flagBaseY:flagY+3.55-outpostGroundY",
        "vl.flagGroup.position.y=vl.flagBaseY??(terrainSurfaceAt(vl.x,vl.z)+4.65)",
        "village.flagGroup.position.y=(village.islandGarrison?2.15-(village.outpostRoot?.position?.y||0):2.15)+2.5*ease",
        "garrison.flagBaseY=garrisonFlagGroup.position.y",
    ):
        if required_garrison_animation not in index_html:
            fail("La bandera de guarnición debe conservar su altura correcta al capturar, perder o reiniciar un puesto.")
    for required_outer_landmark in (
        "NorseThingstead_",
        "NorseCoastalPier_",
        "NorseCoastalBeacon_",
        "outerLandmarkGrounding:()=>",
        "renderedTerrainSurfaceAt(x,z),circle=newGroup('NorseThingstead_'",
        "renderedTerrainSurfaceAt(startX,startZ)+.10",
        "renderedTerrainSurfaceAt(x,z),tower=newGroup('NorseCoastalBeacon_'",
    ):
        if required_outer_landmark not in index_html:
            fail("Los tres hitos de las islas exteriores deben usar la altura del terreno realmente dibujado y exponer su auditoría.")

    navigation_js = read_text("scripts/nordic/navigation-suite.js")
    if "./scripts/nordic/navigation-suite.js" not in index_html:
        fail("Las entradas del juego no cargan el sistema unificado de mapas y cámaras.")
    for required_navigation_feature in ("originalMap", "applyMode", '"follow"', "cameraModeBtn", "mountMenu", "gameMenuPanel", "gameMenuToggle"):
        if required_navigation_feature not in navigation_js:
            fail(f"Falta una función esencial de navegación integrada: {required_navigation_feature}")
    if 'id="map"' not in index_html or 'id="mapCoords"' not in index_html:
        fail("El mapa original y sus coordenadas no están presentes en la interfaz.")
    if "rangeX=145" not in index_html or "mg.rotate(heading-Math.PI)" not in index_html:
        fail("El minimapa local no contiene la escala detallada y la orientación del jugador.")
    if "mg.rotate(heading-Math.PI)" not in index_html or "mg.rotate(Math.PI-heading)" in index_html:
        fail("El minimapa local debe girar el mundo con el rumbo y mantener fijo el marcador del jugador.")
    if "cameraFocus=focus" not in index_html or "onShip?2.12:1" not in index_html:
        fail("La cámara naval no está centrada en el jugador o no tiene la distancia ampliada.")
    expanded_map_heading = re.search(
        r"function drawMap\(\)\{\s*if\(!map\.classList\.contains\('expanded'\)\)\{drawLocalMap\(\);return;\}\s*// La carta ampliada comparte el rumbo suavizado del minimapa local\.\s*const heading=smoothLocalMapHeading\(onShip\?ship\.rotation\.y:yaw\);",
        index_html,
    )
    if not expanded_map_heading:
        fail("La carta ampliada debe declarar el rumbo antes de girar la brújula.")
    for marker in (
        "renderedTerrainSurfaceAt(wantX,wantZ)",
        "desiredGroundLimit=cameraGroundY+1.70",
        "cameraGroundLimitFiltered+=(desiredGroundLimit-cameraGroundLimitFiltered)*(1-Math.exp(-safeDt*7.0))",
    ):
        if marker not in index_html:
            fail("La cámara terrestre debe conservar una separación mínima respecto al terreno renderizado.")
    for obsolete_civilian_prop in (
        "CivilianWorkApron_",
        "CivilianApronHem_",
        "_ApronFront",
        "_ApronHem",
        "SmithHammer_",
    ):
        if obsolete_civilian_prop in index_html:
            fail("Se ha reintroducido un accesorio rígido que invade la silueta o las manos de un aldeano.")
    forest_markers = (
        "forestTreeAssetSpecs",
        "mature-scots-pine-tree.glb",
        "mature-norway-spruce-tree.glb",
        "oak-textured.glb",
        "mergeStaticDecorByMaterial(templateRoot,'NorseForestTemplate_'",
        "container.addAllToScene()",
        "sourceMesh.createInstance(",
        "await loadForestTreeTemplates()",
        "requiresTexture:true",
        "targetGullMaxExtentMeters=.55",
        "templateMeshes.forEach(mesh=>{mesh.isVisible=true;mesh.visibility=1;",
        "templateRoot.position.y=-100000;templateRoot.computeWorldMatrix(true);templateMeshes.forEach(mesh=>mesh.computeWorldMatrix(true));",
        "sourceVisibilityStrategy:'offscreen-template-roots'",
        "sourceVisibilityStrategy:'offscreen-source-geometry'",
        "source.position.y=-100000;source.computeWorldMatrix(true)",
        "instance.parent=visualRoot;instance.setEnabled(true);instance.isVisible=true;",
        "sourceMaxExtent=Math.max(envelopeWidth,envelopeHeight,envelopeDepth)",
        "const sampleCount=9",
        "let flightEnvelope=null",
        "const targetGullMaxExtentMeters=.55",
        "fittedMaxExtent<.53||fittedMaxExtent>.57",
        "source:'nine-frame-Fly-animation-envelope'",
        "geometryBoundsLocal",
        "fittedMaxExtent>.57",
        "visualRoot.position.copyFrom(sourceCenter.scale(-1))",
        "const requiredFlightParts=[leftWing,rightWing,tail,head,neck,leftHindUpLeg,rightHindUpLeg,leftHindLeg,rightHindLeg]",
        "const gullGeneratedIndices=[];for(const mesh of meshes",
        "if(vertexCount>0&&indexCount===0&&vertexCount%3===0)",
        "mesh.setIndices(generatedIndices,vertexCount,false)",
        "generatedIdentityIndices:gullGeneratedIndices",
        "const gullSkinningMeshes=meshes.filter(mesh=>mesh&&mesh.skeleton&&Number(mesh.numBoneInfluencers)>0)",
        "mesh.computeBonesUsingShaders=!useCpuSkinning",
        "mesh.makeGeometryUnique()",
        "geometryUsers!==1",
        "geometryIsolation:gullGeometryIsolation",
        "const softwareSkinningRenderer=/SwiftShader|llvmpipe|software/i.test(graphicsRenderer)",
        "gullSkeletons.forEach(skeleton=>{try{if(typeof skeleton.prepare==='function')skeleton.prepare();}",
        "mesh.material.backFaceCulling=false",
        "mesh.material.twoSidedLighting=true",
        "flightRig={actor,visualRoot,importedRoots:roots,hierarchyNodes:rigNodes,meshes,geometryIsolation:gullGeometryIsolation,generatedIdentityIndices:gullGeneratedIndices,skinningMode:useCpuSkinning?'cpu':'gpu',skinnedMeshCount:gullSkinningMeshes.length,skeletonCount:gullSkeletons.length,firstFlightMesh",
        "alignAxis=(from,to)",
        "visualRoot.rotationQuaternion=alignAxis(bodyAxis,new B.Vector3(0,0,1))",
        "const groups=inst.animationGroups||[],nativeFlightClip=groups.find(group=>/fly/i.test(String(group.name||'')))||null,fly=nativeFlightClip;",
        "rightHindLeg:{node:rightHindLeg},animationGroup:nativeFlightClip",
        "nativeFlightClip.start(true,1,nativeFlightClip.from,nativeFlightClip.to);",
        "flight.speedRatio=.96+.08*Math.sin(flightElapsed*.7+phase)",
        "if(!flight.isPlaying)flight.start(true,1,flight.from,flight.to);",
        "scene.setRenderingAutoClearDepthStencil(1,false,false,false)",
        "height:spec.spec.targetHeight*scale",
        "height:.95*size",
        "function findForestTreePlacement(x,z,canopyRadius)",
        "const conifer=kind==='pine'||kind==='spruce'",
        "Math.min(conifer?5.2:4.6,horizontalSpan*(conifer?0.70:0.62))",
        "Math.max(forestTreeSpacingStats.minGapMeters,(canopyRadius+otherRadius)*1.12)",
        "minGapMeters:6.5",
        "ring<=16",
        "overlapPairs",
    )
    missing_forest_markers = [marker for marker in forest_markers if marker not in index_html]
    if missing_forest_markers:
        fail("El bosque GLB o la escala física de las gaviotas están incompletos: " + ", ".join(missing_forest_markers))
    wildlife_runtime_markers = (
        "async function inspectGLBContainer(blob)",
        "async function waitForAnimalTextures(meshes,kind,timeoutMs=30000",
        "const beforeMeshes=new Set(scene.meshes||[])",
        "beforeSkeletons=new Set(scene.skeletons||[])",
        "sourceJson.skins",
        "sourceJson.animations",
        "const textureReadiness=await waitForAnimalTextures(meshes,kind)",
        "partialMeshes=Array.from(scene.meshes||[]).filter(mesh=>!beforeMeshes.has(mesh))",
        "partialSkeletons=Array.from(scene.skeletons||[]).filter(skeleton=>!beforeSkeletons.has(skeleton))",
        "window.__ELSN_WILDLIFE_DIAGNOSTICS__",
        "wildlifeReadinessRecords=[]",
        "readiness:wildlifeReadinessRecords.slice()",
        "wildlifeReadinessRecords.push({kind:spec.kind,state:'ready'",
        "loadWildlifeModelsOnce().catch(error=>",
        "complete:ambientFauna.length===wildlifeSpawnSpecs.length",
        "const animalCount=idx===0?3:0",
    )
    missing_wildlife_runtime = [marker for marker in wildlife_runtime_markers if marker not in index_html]
    if missing_wildlife_runtime:
        fail("La carga de fauna terrestre no verifica cuerpos, rigs, animaciones, texturas y limpieza transaccional: " + ", ".join(missing_wildlife_runtime))
    if "naturalShrubs.some(b=>Math.hypot(x-b.x,z-b.z)<(b.radius||.9)+3.0)" not in index_html or "rocks.some(r=>Math.hypot(x-r.x,z-r.z)<(r.radius||.8)+2.2)" not in index_html:
        fail("Los puntos de aparición de fauna deben estar despejados de arbustos voluminosos y rocas.")
    if "window.__ELSN_ROCK_PLACEMENT__" not in index_html or "mineableRockPlacementStats" not in index_html:
        fail("La colocación de rocas debe rechazar intersecciones con troncos y exponer su auditoría.")
    rock_instancing_markers = ("MineableRockGeometryTemplate", "MineableRockCapGeometryTemplate", "mineableRockGeometryTemplate.createInstance(", "mineableRockCapGeometryTemplate.createInstance(", "window.__ELSN_ROCK_INSTANCING__")
    if any(marker not in index_html for marker in rock_instancing_markers) or "CreateIcoSphere('graniteBoulder'" in index_html or "CreateIcoSphere('rockFacet'" in index_html:
        fail("Las rocas minables deben compartir geometría fuente e instanciar cada depósito sin duplicar buffers.")
    if "for(const rock of rocks)" not in index_html or "rockOverlapPairs" not in index_html or "minRockTreeClearanceMeters" not in index_html:
        fail("La colocación incremental debe comprobar rocas previas al plantar árboles y auditar ambos sentidos de solapamiento.")
    subsystem_diagnostic_markers = (
        "subsystems:{worldPhases:getWorldPhaseTimingSnapshot()",
        "npcDialogue:window.__ELSN_NPC_DIALOGUES__",
        "wildlife:window.__ELSN_WILDLIFE_DIAGNOSTICS__",
        "atmosphere:window.__ELSN_ATMOSPHERE",
    )
    missing_subsystem_diagnostics = [marker for marker in subsystem_diagnostic_markers if marker not in index_html]
    if missing_subsystem_diagnostics:
        fail("El runtime del juego no conecta los diagnósticos de subsistema: " + ", ".join(missing_subsystem_diagnostics))
    environment_phase_markers = (
        "setWorldUpdatePhase('environment / island streaming')",
        "setWorldUpdatePhase('environment / grass streaming')",
        "setWorldUpdatePhase('environment / shadow caster maintenance')",
        "setWorldUpdatePhase('environment / settlement integrity')",
        "setWorldUpdatePhase('environment / atmosphere')",
        "setWorldUpdatePhase('environment / water simulation')",
        "setWorldUpdatePhase('environment / wildlife simulation')",
    )
    missing_environment_phases = [marker for marker in environment_phase_markers if marker not in index_html]
    if missing_environment_phases:
        fail("La fase ambiental debe atribuir por separado streaming, hierba completa, sombras, asentamientos, atmósfera, agua y fauna: " + ", ".join(missing_environment_phases))

    recorder_subsystem_markers = (
        "npcDialoguePositioningCpu",
        "atmosphereVisualUpdateCpu",
        "atmosphereDirectLightingCpu",
        "atmosphereSkyCloudCpu",
        "atmosphereWaterMaterialCpu",
        "atmospherePostProcessingCpu",
        "atmosphereHearthSelectionCpu",
        "wildlifeUpdateCpu",
        "positioningP99Ms",
        "readiness: Array.isArray(state.readiness)",
    )
    missing_recorder_diagnostics = [marker for marker in recorder_subsystem_markers if marker not in session_recorder_source]
    if missing_recorder_diagnostics:
        fail("El registrador de sesiones no incluye el perfil de CPU por subsistema: " + ", ".join(missing_recorder_diagnostics))

    atmosphere_profiler_markers = (
        "directLighting: summarize('directLight')",
        "skyAndCloudUniforms: summarize('sky')",
        "waterMaterial: summarize('water')",
        "postProcessing: summarize('post')",
        "hearthSelection: summarize('fire')",
        "p99Ms: percentile(.99)",
        "rayleighTransmittance",
        "airMass",
        "aerosolPath",
        "sunsetAlignment",
        "mieG",
        "sunAirMass",
        "rayleighBeta",
        "sunTransmittance",
    )
    missing_atmosphere_profiler = [marker for marker in atmosphere_profiler_markers if marker not in atmosphere_source]
    if missing_atmosphere_profiler:
        fail("El módulo atmosférico no incluye dispersión realista y perfil por optimizador: " + ", ".join(missing_atmosphere_profiler))

    dialogue_profiler_markers = (
        "positioningSamples",
        "positioningP50Ms:at(.50)",
        "positioningP95Ms:at(.95)",
        "positioningP99Ms:at(.99)",
    )
    missing_dialogue_profiler = [marker for marker in dialogue_profiler_markers if marker not in dialogue_runtime_source]
    if missing_dialogue_profiler:
        fail("El runtime de diálogos no incluye medición del anclaje en pantalla: " + ", ".join(missing_dialogue_profiler))

    tree_start = index_html.find("function createTree(x,z,scale=1){")
    tree_end = index_html.find("function isSafeShrubGroundPoint(is,x,z){", tree_start)
    if tree_start < 0 or tree_end <= tree_start or "appendLeaf" in index_html[tree_start:tree_end]:
        fail("El generador antiguo de hojas triangulares sigue activo o el bosque GLB está incompleto.")
    version_match = re.search(
        r'<meta\s+name=["\']el-sin-nombre-build["\']\s+content=["\']([^"\']+)["\']',
        index_html,
        re.IGNORECASE,
    )
    if not version_match:
        fail("index.html no declara la versión del juego.")
    version = version_match.group(1)
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        fail(f"Formato de versión no válido: {version!r}")
    if version != EXPECTED_VERSION:
        fail(f"Se esperaba la versión {EXPECTED_VERSION}, se encontró {version}.")

    sw = read_text("sw.js")
    if not all(marker in sw for marker in ('"./assets/vendor/babylon.js"', '"./assets/vendor/babylonjs.loaders.min.js"', '"./assets/vendor/meshopt_decoder.js"')):
        fail("El motor Babylon, el cargador glTF y meshopt deben quedar precargados para el arranque offline.")
    if 'url.pathname.endsWith("/assets/vendor/babylon.js")' not in sw or "cacheFirst(request, SHELL_CACHE)" not in sw:
        fail("Los recursos centrales de Babylon deben servirse desde la caché de shell en el reinicio offline.")
    if f'el-sin-nombre-shell-{version}' not in sw:
        fail("La caché de shell del service worker no coincide con la versión.")
    if not re.search(r'const ASSET_CACHE = "el-sin-nombre-assets-[0-9a-f]{16}";', sw):
        fail("La caché de recursos no contiene la huella SHA-256 generada en build.")
    if "const WILDLIFE_MODEL_CACHE='el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root';" not in index_html or 'const WILDLIFE_MODEL_CACHE = "el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root";' not in sw:
        fail("Los tres GLB de fauna deben tener una caché persistente que sobreviva a las actualizaciones del service worker.")
    startup_smoke_source = (ROOT / "scripts" / "player-startup-smoke.mjs").read_text(encoding="utf-8")
    fauna_visual_source = (ROOT / "scripts" / "fauna-visual-capture.mjs").read_text(encoding="utf-8")
    if ("manifest.wildlifeCache={status:'preloaded-before-entry'};" not in startup_smoke_source or
        "const preEntryCompletion=await page.evaluate" not in startup_smoke_source or
        "tasks?.fauna,'ready-before-entry'" not in startup_smoke_source or
        "preEntryCompletion.roster?.gameplayReady,true" not in startup_smoke_source or
        "preEntryCompletion.npcVisuals?.gameplayActorsReady,true" not in startup_smoke_source or
        "preEntryCompletion.fauna?.complete,true" not in startup_smoke_source or
        "const postEntryFaunaWork={" not in startup_smoke_source or
        "assert.deepEqual(postEntryFaunaWork,{calls:[],network:[],resources:[]}" not in startup_smoke_source or
        "manifest.postEntryAudit.postEntryNpcVisualUpgradeWork=postEntryOptionalWork;" not in startup_smoke_source or
        "assert.equal(npcUpgradeState,'ready-after-entry'" not in startup_smoke_source or
        "postEntryNpcMountTimings.length>=2" not in startup_smoke_source or
        "assert.equal(unexpectedPostEntry.calls.length,0" not in startup_smoke_source or
        "assert.equal(unexpectedPostEntry.network.length,0" not in startup_smoke_source or
        "assert.equal(unexpectedPostEntry.resources.length,0" not in startup_smoke_source):
        fail("El smoke debe probar NPC jugables antes de entrar, fauna y gaviotas completas sin recargas posteriores, y mejoras GLB NPC asíncronas completadas sin bloquear la entrada.")
    if ("caches.open('el-sin-nombre-models-wildlife-0128ca5105-v4-neutral-scene-root')" not in fauna_visual_source
            or "for(const species of ['Deer.glb','Stag.glb','Wolf.glb'])" not in fauna_visual_source):
        fail("La aceptación visual posterior debe inspeccionar la caché v4 de fauna y sus tres especies terrestres.")
    if "WILDLIFE_MODEL_CACHE].includes(key)" not in sw:
        fail("El service worker no conserva la caché persistente de fauna al activarse.")
    if "return cached || response;" not in sw:
        fail("El service worker no contiene fallback de caché para errores HTTP.")
    if "Network first: never launch a saved shell" not in sw or "await isValidGameNavigation(fresh)" not in sw or "controller.abort(), 5000" not in sw or "getVerifiedCachedNavigation(cache, request, fallback)" not in sw:
        fail("La navegación PWA debe comprobar red primero y aceptar la copia local solo tras validar su estructura.")

    asset_manifest = json.loads(read_text("assets/asset-manifest.json"))
    if asset_manifest.get("game") != "EL SIN NOMBRE" or asset_manifest.get("version") != version:
        fail("El manifiesto de recursos no corresponde al juego y versión publicados.")
    engine_manifest = asset_manifest.get("engine")
    if not isinstance(engine_manifest, dict):
        fail("El manifiesto no declara el motor gráfico.")
    if engine_manifest.get("name") != "Babylon.js" or engine_manifest.get("version") != "9.35.0" or engine_manifest.get("loaderVersion") != "9.35.0":
        fail("El motor Babylon y el cargador glTF no están fijados a la misma versión 9.35.0.")
    if engine_manifest.get("distribution") != "UMD" or engine_manifest.get("defaultBackend") != "WebGL2-preferred":
        fail("La distribución Babylon o el backend validado no corresponden a producción.")
    entries = asset_manifest.get("assets")
    if not isinstance(entries, list) or not entries:
        fail("El manifiesto no contiene una lista válida de recursos.")
    entries_by_path = {
        item.get("path"): item for item in entries if isinstance(item, dict)
    }
    for relative in REQUIRED_ASSETS:
        item = entries_by_path.get(relative)
        if not item:
            fail(f"El manifiesto no registra el recurso {relative}.")
        raw = (DIST / relative).read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        if item.get("bytes") != len(raw) or item.get("sha256") != digest:
            fail(f"Tamaño o SHA-256 incorrecto para {relative}.")

    if (DIST / "assets/environmentSpecular.env").stat().st_size != 131395:
        fail("El entorno de iluminación nórdico no tiene los 131.395 bytes esperados.")
    if "./assets/environmentSpecular.env" not in index_html:
        fail("index.html no referencia el entorno de iluminación local.")
    if "onShip?'sail'" not in index_html or "function updateRealRigGait" not in index_html:
        fail("Falta el controlador de postura de navegación del protagonista.")
    if "club-local-player-anchor" not in index_html:
        fail("Falta el socket visible del palo anclado a la palma en espacio del jugador.")
    if "function findRightGripBones" not in index_html or "applyRealPlayerClubGripPose" not in index_html:
        fail("Falta la detección y pose procedural de agarre de la mano derecha.")
    graphics_quality_markers = (
        "window.__ELSN_RENDER_RESOLUTION=()=>{",
        "physicalPixelCoveragePct",
        "physicalPixelWidth",
        "physicalPixelHeight",
        "Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65)",
        "highTierGpuMatch=",
        "highHeadroomQualityMobile=",
        "qualityDprCurrent=qualityDpr",
        "qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)",
        "const targetFrameRate=isPerformanceMode?30:60;",
        "fpsHudTime+=rawFrameMs/1000;fpsHudFrames++",
        "renderedFps=measured",
        "renderedFps||engine.getFps()",
        "EL SIN NOMBRE: estabilidad por debajo del objetivo de 60 FPS.",
        "renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples))",
        "renderPipeline.sharpen.edgeAmount=.34",
        "style='grain',size=highHeadroomQualityMobile?1024:512",
        "const texCoastalSandFallback=makeLivingCoastalSandTexture()",
        "const size=isPerformanceMode?(isConstrainedMobile?512:768):(highHeadroomQualityMobile?2048:1024)",
        "const size=highHeadroomQualityMobile?512:256",
    )
    missing_graphics_quality = [marker for marker in graphics_quality_markers if marker not in index_html]
    if missing_graphics_quality:
        fail("El perfil nativo de gama alta, la resolución protegida o las texturas de calidad están incompletos: " + ", ".join(missing_graphics_quality))
    if "qualityRuntimeAdaptiveActive=!isPerformanceMode;" not in index_html or "const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));" not in index_html or "qualityScaleFixed:!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)" not in index_html or "physicalPixelCoveragePct" not in index_html:
        fail("El perfil Calidad debe informar la escala adaptativa y el porcentaje real de píxeles físicos.")
    adaptive_markers = ("function adaptRenderQuality(dt,rawFrameMs){", "qualityRuntimeAdaptiveActive=!isPerformanceMode;", "const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));", "qualityRenderWindow=new Float32Array(120)", "renderP95Ms", "renderBound", "frameP95>18.5", "cpuP95<Math.max(12,frameP95*.68)", "cpu-bound-native-resolution-preserved", "render-submission-pressure-inferred", "gpu-pressure-inferred", "headroom-recovery", "window.__ELSN_ADAPTIVE_RESOLUTION_TEST__=()=>{")
    missing_adaptive_markers = [marker for marker in adaptive_markers if marker not in index_html]
    if missing_adaptive_markers:
        fail("Calidad debe activar el escalado interno adaptativo, respetar el suelo de resolución y conservar la telemetría CPU/GPU: " + ", ".join(missing_adaptive_markers))
    mobile_gpu_budget_markers = (
        "Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65)",
        "const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024",
        "nordicWaterMirror.refreshRate=isTouchDevice?12:8",
        "shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:(highHeadroomQualityMobile?10:4))",
        "const meshSnapshot=scene.meshes.slice();",
        "const batchSize=isTouchDevice?24:40;",
        "await yieldWaterReflectionBuildFrame();",
        "const MAX_WATER_REFLECTION_MESHES=180;",
        "const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc,window.__ELSN_ATMOSPHERE?.moonDisc,window.__ELSN_ATMOSPHERE?.moonHalo].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);",
        "const nextRenderList=essentialReflectionMeshes.slice();",
        "const candidateReflectionMeshes=[];",
        "const reflectionFocus=camera&&camera.position?camera.position:(island||{x:0,z:0});",
        "candidateReflectionMeshes.sort((a,b)=>a.distanceSquared-b.distanceSquared||a.order-b.order);",
        "const availableSlots=Math.max(0,MAX_WATER_REFLECTION_MESHES-nextRenderList.length);",
        "mode:'time-sliced-180-mesh-cap-essential-sky-nearest-camera'",
        "nordicWaterMirror.renderList=nextRenderList",
    )
    missing_mobile_gpu_budget = [marker for marker in mobile_gpu_budget_markers if marker not in index_html]
    if missing_mobile_gpu_budget:
        fail("El presupuesto móvil de sombras, reflejos y resolución no está integrado: " + ", ".join(missing_mobile_gpu_budget))

    if "const TERRAIN_HASH_CACHE_LIMIT=65536;" not in index_html or "terrainHashCacheSlots" not in index_html or "terrainHashCacheEntries:terrainHashCache.size" not in index_html:
        fail("La caché determinista de ruido del terreno debe estar acotada y diagnosticada.")
    if "const GROUND_RELAX_INTERVAL=1/30;" not in index_html or "groundRelaxAccumulator>=GROUND_RELAX_INTERVAL" not in index_html:
        fail("La relajación del terreno debe acumular el tiempo completo y ejecutarse a 30 Hz.")
    if "const enemyAiInterval=isTouchDevice?(isConstrainedMobile?.05:(1/30)):(1/60);" not in index_html or "const companionAiInterval=isTouchDevice?(isConstrainedMobile?.0667:(1/30)):(1/60);" not in index_html:
        fail("La IA debe limitar las pasadas costosas de móviles a 30 Hz sin alterar los límites de dispositivos restringidos ni escritorio.")
    for dynamic_texture_guard in ("__elsnSafeOwnerEngine", "__elsnSafeUpdate", "__ELSN_DYNAMIC_TEXTURE_ENGINE_RECOVERIES", "textureEngine===engine"):
        if dynamic_texture_guard not in index_html:
            fail("La actualización de DynamicTexture debe recuperar el motor vivo o descartar de forma segura una textura huérfana: " + dynamic_texture_guard)
    spatial_selection_markers = (
        "scene.createOrUpdateSelectionOctree(64,3)",
        "scene.selectionOctree!==octree",
        "typeof octree.select!=='function'",
        "await yieldSpatialWorkFrame()",
        "babylonOctreeBuildMs",
        "dynamicClassificationMs",
        "await freezeSpatialStaticWorldMatrices()",
        "await buildSpatialSelectionOctree()",
        "waitForInitialViewReadiness",
        "worldPreparationCoordinator.run([",
        "spatialOctreeExclusionComplete!==true",
        "spatialIndex:spatialResult",
        "startupResourceSnapshot.scene.initialViewReady",
        "window.__ELSN_STARTUP_SCENE_READINESS__",
        "criticalMeshesReady",
        "notReadyCriticalMeshes",
        "Number(criticalReadiness.stableReadySamples)>=3",
        "scene.onNewMeshAddedObservable.add",
        "scene.onMeshRemovedObservable.add",
        "async function buildSpatialSelectionOctree()",
        "const spatialBuildProgress=window.__ELSN_SPATIAL_BUILD_PROGRESS__",
        "timer=setTimeout(finish,20)",
        "phase='native-octree-build'",
        "phase='tracking-initial-dynamic'",
        "phase='classifying-dynamic-meshes'",
        "phase='freezing-static-matrices'",
        "phase='complete'",
        "window.__ELSN_STARTUP_HANDOFF__={phase:'entered'",
        "window.__ELSN_STARTUP_HANDOFF__.phase='world-ready'",

        "await buildSpatialSelectionOctree()",
        "waitForInitialViewReadiness",
        "window.__ELSN_STARTUP_RESOURCE_GATE__={ready:startupResourceFailures.length===0",
        "const installSpatialDynamicCandidateFilter=()=>{",
        "scene.getActiveMeshCandidates=()=>{",
        "spatialSelectionStats.dynamicFilterEnabled=installSpatialDynamicCandidateFilter();",
        "mesh.isInFrustum(frustumPlanes)",
        "mesh.alwaysSelectAsActiveMesh",
        "const buildSpatialActorBoundsGroups=async()=>{",
        "const spatialVegetationRootPattern=/^mixedForestTree$/i;",
        "const isActor=reason==='actor-or-vehicle',isVegetation=reason==='vegetation-motion';",
        "kind:isVegetation?'vegetation':'actor'",
        "meshSelectionVegetationBoundsGroupCount:spatialSelectionStats.vegetationBoundsGroupCount",
        "for(let node=mesh;node&&node!==scene;node=node.parent)",
        "animatedTransformTargets.has(node)",
        "actorBoundsNestedGroupedMeshes",
        "const spatialDynamicUngroupedMeshSet=new Set()",
        "const spatialActorBoundsGroups=[]",
        "octree.dynamicContent=spatialEmptyDynamicContent",
        "for(const group of spatialActorBoundsGroups)",
        "for(const mesh of spatialDynamicUngroupedMeshSet)",
        "dynamicFilterMode=dynamicProviderSuppressed?(spatialOctreeExclusionComplete?'static-octree-excluded-dynamics-plus-root-groups'",
        "const stageSpatialDynamicMeshForOctree=",
        "Object.defineProperty(mesh,'isBlocked'",
        "const restoreSpatialOctreeBlockedOverrides=",
        "spatialOctreePreclassificationActive=true;",
        "Promise.resolve().then(()=>{",
        "spatialSelectionStats.dynamicOctreeExclusionComplete=spatialOctreeExclusionComplete&&restored.errors===0",
        "meshSelectionDynamicProviderSuppressed:!!spatialSelectionStats.dynamicProviderSuppressed",
        "mesh.__elsnSpatialActorBoundsGroup=group;",
        "group.lastRenderId!==currentRenderId||group.lastCamera!==activeCamera",
        "plane.normal.x*center.x+plane.normal.y*center.y+plane.normal.z*center.z+plane.d",
        "delete mesh.__elsnSpatialActorBoundsGroup",
        "meshSelectionOctreeEnabled:spatialSelectionStats.enabled",
        "meshSelectionStaticIndexedMeshCount:spatialSelectionStats.staticIndexedMeshCount",
        "meshSelectionBabylonOctreeBuildMs:spatialSelectionStats.babylonOctreeBuildMs",
        "meshSelectionDynamicClassificationMs:spatialSelectionStats.dynamicClassificationMs",
        "meshSelectionDynamicContentRatio:spatialSelectionStats.dynamicContentRatio",
        "meshSelectionDynamicSamplesByReason:spatialSelectionStats.dynamicSampleNamesByReason",
        "meshSelectionDynamicFrustumEnabled:spatialSelectionStats.dynamicFilterEnabled",
        "meshSelectionStaticWorldMatricesFrozen:spatialSelectionStats.staticWorldMatricesFrozen",
        "meshSelectionStaticWorldMatrixFreezeErrors:spatialSelectionStats.staticWorldMatrixFreezeErrors",
    )
    missing_spatial_selection = [marker for marker in spatial_selection_markers if marker not in index_html]
    if missing_spatial_selection:
        fail("La selección espacial segura de Babylon está incompleta: " + ", ".join(missing_spatial_selection))
    coast_reflection_fallback_markers = (
        "coastReport.shaderCompile.status==='deferred'",
        "!coastReport.reflectionTemporarilyDisabled",
        "shaderWarmupComplete:false",
        "runtimeFallback:'Babylon native compilation'",
    )
    missing_coast_reflection_fallback = [marker for marker in coast_reflection_fallback_markers if marker not in index_html]
    if missing_coast_reflection_fallback:
        fail("El espejo de agua debe seguir operativo cuando el calentamiento de shaders se difiere a Babylon: " + ", ".join(missing_coast_reflection_fallback))
    fps_pacing_markers = (
        "const targetFrameRate=isPerformanceMode?30:60;",
        "fpsHudTime+=rawFrameMs/1000;fpsHudFrames++",
        "renderedFps=measured",
        "renderedFps||engine.getFps()",
    )
    missing_fps_pacing = [marker for marker in fps_pacing_markers if marker not in index_html]
    if missing_fps_pacing:
        fail("La medición de fotogramas renderizados y la referencia de pantallas de alta frecuencia están incompletas: " + ", ".join(missing_fps_pacing))
    if "nextRenderAt" in index_html or "frameIntervalMs" in index_html:
        fail("El perfil Calidad no puede limitar el bucle de renderizado a 60 Hz; debe seguir la frecuencia real de la pantalla.")
    startup_entry_warmup_markers = (
        "targetFps:60,minimumPlayableFps:50",
        "targetFrameBudgetMs:1000/60,minimumPlayableFrameBudgetMs:1000/50,frameBudgetMs:1000/50",
        "const minimumPlayableFps=Number(entryWarmup.minimumPlayableFps)||50,stabilityFrameBudgetMs=1000/minimumPlayableFps,targetFrameBudgetMs=1000/(Number(entryWarmup.targetFps)||60);",
        "requiredStableFrames:120,targetStableFrames:0,requiredTargetStableFrames:120",
        "entryWarmup.targetStableFrames>=entryWarmup.requiredTargetStableFrames",
        "entryWarmup.stableFrames>=entryWarmup.requiredStableFrames&&entryWarmup.lastObservedFps>=minimumPlayableFps",
        "finishGameplayEntryWarmup('stable-playable-fps')",
        "finishGameplayEntryWarmup('stable-playable-floor')",
        "maxTotalWaitMs:12000",
        "hardTimeoutMs:30000",
        "finishGameplayEntryWarmup('bounded-timeout-below-target')",
        "finishGameplayEntryWarmup('render-stalled-timeout')",
        "state.targetReached=reason==='stable-playable-fps'&&state.targetStableFrames>=state.requiredTargetStableFrames",
        "if(window.__ELSN_STARTUP_FPS_GATE__?.status==='bypassed-test-renderer'){",
        "finishGameplayEntryWarmup('bypassed-test-renderer')",
        "entryWarmup.stableFrames>=entryWarmup.requiredStableFrames",
    )
    missing_startup_entry_warmup = [marker for marker in startup_entry_warmup_markers if marker not in index_html]
    if missing_startup_entry_warmup:
        fail("La segunda barrera debe separar 120 fotogramas estrictos de objetivo a 60 FPS del suelo jugable de 50 FPS y disponer de salidas limitadas para ritmo lento y ausencia de render.")
    startup_fps_gate_markers = (
        "const targetFps=60;",
        "const minimumPlayableFps=50;",
        "const playableFrameBudgetMs=1000/minimumPlayableFps;",
        "const performanceWithinPlayableFloor=samples.length>=sampleFloor&&averageFps>=minimumPlayableFps*.995",
        "const performanceStable=performanceWithinPlayableFloor",
        "const entryAllowed=ready&&performanceWithinPlayableFloor;",
        "Esperando un render estable de al menos 50 FPS (objetivo 60) antes de continuar…",
        "const startupFpsGateMaxAttempts=4;",
        "startupFpsGateAttempts<startupFpsGateMaxAttempts",
        "status:'bounded-entry-below-50fps'",
        "degradedEntry:true",
        "targetReached:performanceWithinTarget",
        "const startupFpsGateProbeHistory=[]",
        "startupFpsGateProbeHistory.push({...startupFpsGate})",
        "startupFpsGate.probeHistory=startupFpsGateProbeHistory",
    )
    missing_startup_fps_gate = [marker for marker in startup_fps_gate_markers if marker not in index_html]
    if missing_startup_fps_gate:
        fail("La preparación previa al menú debe permitir 50 FPS estables como mínimo y conservar el objetivo de 60 FPS.")

    if "meshSelectionStaticWorldMatrixFreezeMs:spatialSelectionStats.staticWorldMatrixFreezeMs" not in index_html or "meshSelectionStaticWorldMatrixFreezeErrors:spatialSelectionStats.staticWorldMatrixFreezeErrors" not in index_html or "meshSelectionActorBoundsGroupCount:spatialSelectionStats.actorBoundsGroupCount" not in index_html or "meshSelectionActorBoundsGroupsCulled:spatialSelectionStats.actorBoundsGroupsCulled" not in index_html:
        fail("La telemetría de congelación de matrices estáticas debe registrar coste y errores.")
    if "fpsFrameSamples.fill(0);fpsFrameSampleCount=0;fpsFrameSampleCursor=0;" not in index_html or "gameplayAgeSeconds:startupTimeline.gameStartedAt?" not in index_html or "gameplaySamples:fpsFrameSampleCount" not in index_html or "gameplaySampleWarmup:fpsFrameSampleCount<90" not in index_html:
        fail("Las métricas de rendimiento deben reiniciarse al comenzar la partida y declarar edad/número de muestras de juego.")
    if f"reportVersion:'79',build:'{EXPECTED_VERSION}'" not in index_html or "enemyAiRateCapHz:isConstrainedMobile?20:(isTouchDevice?30:60)" not in index_html or "performanceAssessment:{targetFps:targetFrameRate" not in index_html or "preWorldMaintenanceMs:Number(lastPreWorldMaintenanceMs.toFixed(3))" not in index_html or "preWorldMaintenanceTimings:getFrameMaintenanceTimingSnapshot()" not in index_html or "worldPhaseTimings:getWorldPhaseTimingSnapshot()" not in index_html or "finishWorldPhaseTiming();" not in index_html or "mapDrawMaxMs" not in index_html or "playerGroundNormalSampling:window.__ELSN_PLAYER_GROUND_NORMAL_DIAGNOSTICS__" not in index_html or "window.__elSinNombreWaterTelemetrySnapshot=()=>({" not in index_html or "auditHabitableStructures.discoveryQueue" not in index_html or "evaluateHabitableStructureCached" not in index_html or "habitableAuditLastMs" not in index_html or "habitableAuditLastCacheHits" not in index_html or "gpuTimerQuery:'not measured; scene.render duration is CPU wall-clock only'" not in index_html:
        fail("El diagnóstico de rendimiento debe exponer el nuevo build, caché y límites de frecuencia.")
    beach_diagnostic_markers = (
        "cpuUpdateLastMs:Number(beachUpdateCpuMs.toFixed(3))",
        "elapsedUpdateLastMs:Number(beachUpdateLastMs.toFixed(3))",
        "elapsedUpdateP95Ms:beachElapsedP95",
        "beachWorkProgress:{active:!!beachWorkLayer",
        "vertexCursor:beachWorkVertexCursor",
        "renderDiagnostics:beachRenderDiagnostics",
        "materialReady,effectReady,compilationError",
        "textures:{albedo:beachTextureStatus(texCoastalSand)",
    )
    mobile_memory_markers = (
        "isMobilePeakMemorySensitive=!!(isIOSDevice",
        "let playerHumanLoadPromise=Promise.resolve(null)",
        "playerHumanLoadPromise=loadHumanViking()",
        "syncActiveBeachIsland();",
        "syncActiveTidalFoamIsland();",
        "recordStartupTask('Costa de la isla inicial'",
        "syncNordicWaterReflectionIsland();",
        "const GLB_IDENTITY_COMPARE_CHUNK_BYTES=256*1024",
        "civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive",
        "wildlifeBlobs.delete(kind)",
        "let npcStartupPromise=Promise.resolve(0);",
        "window.__ELSN_OPTIONAL_NPC_MODELS__={state:'queued-after-entry'",
        "scheduleOptionalNpcModels();",
        "preloadNearbyNpcVisualUpgradesBeforeEntry(timeoutMs=120000)",
        "window.__ELSN_PREENTRY_NPC_VISUALS__",
        "nearbyFallbackCount",
        "fauna:'loading-before-entry'",
        "await loadRiggedCoastalGulls();",
        "await loadWildlifeModels();",
        "task.npc='queued-after-entry';task.fauna='ready-before-entry'",
        "wildlifeCompressedBytesReleased:startupWildlifeCompressedBytes",
        "browserHeap:startupHeapMemory",
        "startupMemoryEstimate:window.__elSinNombreStartupMemoryEstimate||null",
        "memoryPolicy:{mobilePeakMemorySensitive:isMobilePeakMemorySensitive",
        "identityStartupTriggered=false",
        "async function prepareAmbientSmokePuffs()",
        "window.__ELSN_STARTUP_DEFERRED_MAINTENANCE__={state:'building-during-loading'",
        "structureAudit:'runtime-cadence'",
        "waterReflection:'render-loop'",
        "const smokeWarmupPromise=prepareAmbientSmokePuffs()",
        "Promise.resolve(smokeWarmupPromise).then(",
        "recordStartupTask('Piscinas de humo ambiental'",
        "const reflectionWarmupPromise=syncNordicWaterReflectionIsland()",
        "recordStartupTask('Lista inicial de reflejos nórdicos'",
        "Promise.resolve(reflectionWarmupPromise).then(",
        "habitableAuditAccumulator=0",
        "if(!source.puffs)createAmbientSmokePuffs(source,si);",
        "continueUnnamedButton.addEventListener('pointerup',startUnnamedIdentity,{once:true})",
    )
    missing_mobile_memory = [marker for marker in mobile_memory_markers if marker not in index_html]
    if missing_mobile_memory:
        fail("La versión móvil debe escalonar GLB, liberar fuentes ya importadas y registrar memoria sin alterar Calidad: " + ", ".join(missing_mobile_memory))
    if "if(elapsedSinceEntry<30000||!frameBudgetReady||!spatialReady||!faunaReady)" in index_html:
        fail("La carga GLB de NPC no puede depender circularmente de FPS, fauna o índice espacial.")
    if ("startupStable=samples.length>=12&&averageFps>=48&&Number.isFinite(p95)&&p95<=22" not in index_html or
        "startupGraceMs=2500,spatialWaitMs=4500,startupFallbackMs=6500" not in index_html or
        "elapsedSinceEntry<spatialWaitMs" not in index_html or
        "const initialNpcBudget=typeof getInitialNpcVisualBudget==='function'?getInitialNpcVisualBudget():1;" not in index_html or
        "function scheduleNearbyNpcVisualUpgrades(delayMs=0)" not in index_html):
        fail("La carga de modelos NPC debe esperar estabilidad inicial, conservar un límite temporal y completar los NPC cercanos progresivamente.")
    if "modelLoading" not in read_text("scripts/game-session-recorder.js") or "wildlifeStartup" not in read_text("scripts/game-session-recorder.js") or "npcVisuals" not in read_text("scripts/game-session-recorder.js"):
        fail("Los informes deben conservar la evidencia de carga de NPC, fauna y gaviotas.")
    if ("spatialIndexBuilt=await buildSpatialSelectionOctree()" not in index_html or
        "state:'building-before-entry'" not in index_html or
        "spatialIndexState.state='failed-before-entry'" not in index_html or
        "deferred:false" not in index_html or
        "const scheduleSpatialIndex" in index_html or
        "setTimeout(scheduleSpatialIndex,300)" in index_html):
        fail("El índice espacial debe completarse y validarse durante la carga, sin dejar una construcción pesada programada al entrar.")
    if "prepareWildlifeSpawnSpecsNearPlayer" not in index_html or "spawn-points-ready" not in index_html or "flightCenterX:initialGullFocus.x,flightCenterZ:initialGullFocus.z" not in index_html or "const targetCenterX=Number.isFinite(gullFocus?.x)?gullFocus.x:0" not in index_html or "b.flightCenterX=homeCenterX;b.flightCenterZ=homeCenterZ;" not in index_html:
        fail("La fauna y las gaviotas deben aparecer cerca de la isla activa y conservar una traza de colocación.")
    if "const centerX=island.x,centerZ=island.z" not in index_html or "const radius=safeLandRadius;" not in index_html or "const areaFraction=1;" not in index_html or "grassDistribution:grassDebugIslandStats.map" not in index_html:
        fail("La hierba debe cubrir el disco seguro completo de cada isla desde su centro y exponer objetivos, colocación y porcentaje real.")
    for marker in ("totalSliceCpuMs:Number(beachWorkCpuTotalMs.toFixed(2))", "lastSliceCpuMs:Number(beachWorkLastSliceMs.toFixed(3))", "maxSliceCpuMs:Number(beachWorkMaxSliceMs.toFixed(3))", "progressPct:"):
        if marker not in index_html: fail("La costa debe distinguir CPU acumulada, coste por fragmento y progreso: " + marker)
    if "const qualityDprDefault=isPerformanceMode" not in index_html or "const qualityDpr=(!isPerformanceMode&&qualityLabEnabled" not in index_html or "engine.setHardwareScalingLevel(renderScale)" not in index_html:
        fail("La política de memoria no debe sustituir la escala gráfica seleccionada ni el selector de depuración.")
    missing_beach_diagnostics = [marker for marker in beach_diagnostic_markers if marker not in index_html]
    if missing_beach_diagnostics:
        fail("El informe debe separar CPU de tiempo transcurrido y medir el material/texturas de arena: " + ", ".join(missing_beach_diagnostics))
    for marker in (
        "babylonEngineVersion:String(B.Engine.Version||'unknown')",
        "engineBackend:graphicsContext&&",
        "webGpuApiAvailable:typeof navigator.gpu!=='undefined'",
        "new B.EngineInstrumentation(engine)",
        "new B.SceneInstrumentation(scene)",
        "profileDiagnosticsEnabled",
    ):
        if marker not in index_html:
            fail("Falta instrumentación/diagnóstico real de Babylon: " + marker)
    if "if(false){" in index_html or "if(fsr1Candidate){" not in index_html or "qualityLabFsr1Requested" not in index_html:
        fail("FSR1 debe estar disponible solo con debug=1 y fsr1=1.")
    if "Prueba de nitidez" not in index_html or "BENCHMARK_MS=15000" not in index_html:
        fail("Falta el laboratorio gráfico con la prueba de 15 segundos.")
    if "const PLAYER_MOVEMENT_LOCKED_ACTIONS=new Set(" not in index_html or "PLAYER_MOVEMENT_LOCKED_ACTIONS.has(playerAction)" not in index_html:
        fail("El bucle de movimiento debe reutilizar el conjunto de acciones bloqueadas.")
    if (
        "function refreshPlayerGroundNormal(x,z)" not in index_html
        or "const PLAYER_GROUND_NORMAL_REFRESH_INTERVAL_MS=75;" not in index_html
        or "const PLAYER_GROUND_NORMAL_REFRESH_DISTANCE_SQ=.32*.32;" not in index_html
        or "function getPlayerGroundNormal(x,z)" not in index_html
        or "playerGroundNormalSampleFrame!==playerGroundNormalUpdateFrame" not in index_html
        or "playerGroundNormalUpdateFrame++;" not in index_html
        or "else getPlayerGroundNormal(player.root.position.x,player.root.position.z);" not in index_html
        or "const normal=getPlayerGroundNormal(player.root.position.x,player.root.position.z);" not in index_html
        or "playerGroundNormalForMovement=playerGroundNormalCache" not in index_html
        or "refreshPlayerGroundNormal(player.root.position.x,player.root.position.z);" not in index_html
        or "const normal=refreshPlayerGroundNormal(player.root.position.x,player.root.position.z);" in index_html
    ):
        fail("La normal del terreno debe reutilizarse y muestrearse con límites de tiempo/distancia, una vez por fotograma como máximo; las colisiones y la altura del suelo siguen independientes.")
    if "const focus=onShip?player.root.getAbsolutePosition():player.root.position;" not in index_html or "cameraTargetSmoothed.x+=(targetX-cameraTargetSmoothed.x)*targetAlpha;" not in index_html:
        fail("La cámara debe evitar vectores temporales sin perder el foco absoluto al navegar.")
    if "scale.x=.025+(target.x-.025)*k" not in index_html or "PLAYER_BOAT_FLOAT_OPTIONS" not in index_html:
        fail("Las animaciones y la flotación deben reutilizar valores sin asignaciones por fotograma.")
    if "frameTimingMs:{samples:frameTimes.length,average:frameAverage,p50:frameAt(.50),p95:frameAt(.95),p99:frameAt(.99)" not in index_html:
        fail("El diagnóstico debe exponer percentiles de tiempo de fotograma.")
    grass_update_section = index_html[index_html.find("function updateActiveIslandGrass(dt)"):index_html.find("spawnNaturalVegetationAndFauna(initialTerrainIslandIndex);")]
    if "function updateActiveIslandGrass(dt)" not in index_html or "if(isPerformanceMode)return;" in grass_update_section or "qualityGrassLodBatches.push" not in index_html or "updateActiveIslandGrass(dt);" not in index_html or "const show=batch.islandIndex===visibleGrassIslandIndex;" not in index_html:
        fail("La hierba instanciada debe actualizarse en ambos perfiles y limitarse a la isla activa.")
    if "function syncNordicWaterReflectionIsland()" not in index_html or "syncNordicWaterReflectionIsland();" not in index_html or "activeWaterReflectionIslandIndex" not in index_html:
        fail("El espejo del agua debe actualizarse solo con la isla activa.")
    if "const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024" not in index_html or "nordicWaterMirror.updateSamplingMode(B.Texture.TRILINEAR_SAMPLINGMODE)" not in index_html or "anisotropicFilteringLevel=Math.min(8,maxAnisotropy)" not in index_html or "const meshSnapshot=scene.meshes.slice();" not in index_html or "const batchSize=isTouchDevice?24:40;" not in index_html or "await yieldWaterReflectionBuildFrame();" not in index_html or "const MAX_WATER_REFLECTION_MESHES=180;" not in index_html or "const essentialReflectionMeshes=[skyDome,sunHalo,sunDisc,window.__ELSN_ATMOSPHERE?.moonDisc,window.__ELSN_ATMOSPHERE?.moonHalo].filter(mesh=>mesh&&mesh.isVisible!==false&&mesh.visibility!==0);" not in index_html or "candidateReflectionMeshes.sort((a,b)=>a.distanceSquared-b.distanceSquared||a.order-b.order);" not in index_html or "mode:'time-sliced-180-mesh-cap-essential-sky-nearest-camera'" not in index_html or "nordicWaterMirror.renderList=nextRenderList" not in index_html or "nordicWaterMirror.refreshRate=isTouchDevice?12:8" not in index_html:
        fail("El reflejo de Calidad debe conservar la resolución, el presupuesto visual y la cadencia originales.")
    if "renderPipeline.samples=Math.max(1,Math.min(qualityLabEnabled?qualityLabRequestedMsaa:(isTouchDevice?(highHeadroomQualityMobile?2:1):4),maxSamples))" not in index_html or "renderPipeline.sharpen.edgeAmount=.34" not in index_html or "shadowMap.refreshRate=isConstrainedMobile?14:(isPerformanceMode?10:(highHeadroomQualityMobile?10:4))" not in index_html:
        fail("El perfil móvil de gama alta debe usar MSAA nativo, nitidez moderada, sombras cacheadas y reflejos filtrados.")
    wildlife_import_start = index_html.find("async function instantiateWildlifeAnimal(")
    wildlife_import_end = index_html.find("let wildlifeModelsLoadPromise=null;", wildlife_import_start)
    wildlife_importer = index_html[wildlife_import_start:wildlife_import_end]
    if (
        "const boneCount=skeletons.reduce" not in index_html
        or "skinnedVertexCount<600" not in index_html
        or "root.setParent(actor,true,true)" not in index_html
        or "function skinnedVertexWorldBounds(mesh)" not in index_html
        or "mesh.setPositionsForCPUSkinning()" not in index_html
        or "skeleton.getTransformMatrices(mesh)" not in index_html
        or "const sourceBounds=boundsForMeshes(meshes);" not in wildlife_importer
        or wildlife_importer.count("boundsForMeshes(meshes)") != 1
        or "const scale=expectedHeight/sourceBounds.height;" not in wildlife_importer
        or "const groundOffset=-sourceBounds.min.y*scale+.015;" not in wildlife_importer
        or "mesh.alwaysSelectAsActiveMesh=!!(mesh.skeleton||Number(mesh.numBoneInfluencers)>0);" not in wildlife_importer
    ):
        fail("La fauna debe conservar el rig y la visibilidad de sus mallas animadas, y medir una sola vez el sobre esqueletizado para calcular escala y apoyo.")
    if "const normalized=group=>" not in index_html or "const pickExact=name=>playable.find(group=>normalized(group)===name)||null;" not in index_html or "pickExact('animalarmature'+name)" not in index_html:
        fail("La fauna debe priorizar los clips canónicos Idle/Walk/Gallop y usar AnimalArmature como respaldo.")
    if "const VESSEL_SPRAY_COUNT=isPerformanceMode?0:" not in index_html:
        fail("Rendimiento debe desactivar la espuma/rociado del barco.")
    if "const waterSubdivisions=isPerformanceMode?(isGalaxyA12NachoPerformance?32:(isConstrainedMobile?40:(isTouchDevice?160:112))):(isTouchDevice?(isConstrainedMobile?192:256):320)" not in index_html:
        fail("El aumento de teselación del agua debe limitarse al perfil Calidad; Rendimiento conserva su presupuesto.")
    animate_start = index_html.find("function animateWater(dt)")
    animate_end = index_html.find("function rand(a,b)", animate_start)
    animate_body = index_html[animate_start:animate_end]
    if animate_start < 0 or animate_end <= animate_start or "window.__ELSN_WATER_GPU__" not in index_html or "class NordicWaterGpuPlugin extends B.MaterialPluginBase" not in index_html or "waterHeight(x,z,t=oceanTime,detailFade)" not in index_html:
        fail("La animación base del oleaje debe conservar la superficie GPU y el muestreador analítico de física.")
    if "beachStateSampler" not in index_html or "foam=clamp(state.g,0.0,1.0)" not in index_html or "float laceNoise=fineFoam*.62+broadFoam*.38" not in index_html or "foamMask=clamp(foam*lace*broken*foamPulse*shoreFoamStrength" not in index_html:
        fail("La espuma de la orilla debe proceder del canal Foam de BeachState y de su encaje de shader.")
    if "for(const foam of tidalFoamMeshes)" not in index_html or "function buildTidalFoam(" not in index_html or "syncActiveTidalFoamIsland();" not in index_html:
        fail("La rompiente dinámica debe acompañar al estado BeachState y seguir la isla activa.")
    if "if(B.MirrorTexture&&B.Plane&&(!isPerformanceMode||(isTouchDevice&&!isConstrainedMobile)))" not in index_html:
        fail("El reflejo filtrado debe mantenerse en Calidad y en móviles potentes; solo los móviles limitados omiten ese pase en Rendimiento.")
    if "const MAX_WATER_REFLECTION_MESHES=180;" not in index_html or "const mirrorSize=isTouchDevice?(isConstrainedMobile?384:640):1024;" not in index_html or "nordicWaterMirror.refreshRate=isTouchDevice?12:8;" not in index_html:
        fail("Los reflejos del agua deben conservar el presupuesto de 180 mallas, resolución móvil limitada y actualización espaciada.")
    if "const oceanWaveNormal=isPerformanceMode&&isConstrainedMobile?null:makeOceanWaveNormal()" not in index_html:
        fail("Los móviles de gama alta conservan el normal de oleaje; solo perfiles limitados mantienen la reserva.")
    if "await playerHumanLoadPromise;" not in index_html or "function startNpcHumanModels()" not in index_html or "const requiredWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);" not in index_html or "const requiredCivilians=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);" not in index_html or "window.__ELSN_DEFERRED_WARRIOR_PARTS__=deferredWarriors;" not in index_html or "if(!gameplayReady)throw new Error('El roster de juego inicial no tiene cuerpos, IA y colisiones disponibles:" not in index_html or "window.__ELSN_OPTIONAL_NPC_MODELS__={state:'queued-after-entry'" not in index_html:
        fail("El protagonista y los actores NPC funcionales deben estar listos antes de entrar; los GLB secundarios se mejoran después de la entrada y se transmiten por proximidad.")
    if "const WILDLIFE_ASSET_ROOT=new URL('./assets/models/wildlife/',document.baseURI).href;" not in index_html or "https://raw.githubusercontent.com/nishit47/Blender-Pre-vis-Pipeline" in index_html:
        fail("Los GLB de ciervo, ciervo macho y lobo deben servirse desde el paquete local, no desde GitHub Raw.")
    wildlife_prefetch_marker = "const startupCriticalModelPrefetchEntries=["
    wildlife_prefetch_launch_marker = "startupCriticalModelPrefetchEntries.forEach(([url,label])=>{void prefetchStartupCriticalModel(url,label);});"
    wildlife_import_marker = "for(const kind of kinds)await instantiateKind(kind);"
    wildlife_importer_marker = "const instantiateKind=async kind=>{"
    wildlife_release_marker = "wildlifeBlobs.delete(kind);"
    wildlife_importer_start = index_html.find(wildlife_importer_marker)
    wildlife_importer_end = index_html.find("\n  };", wildlife_importer_start)
    wildlife_import_start = index_html.find(wildlife_import_marker, wildlife_importer_end)
    wildlife_importer = index_html[wildlife_importer_start:wildlife_importer_end] if wildlife_importer_start >= 0 and wildlife_importer_end > wildlife_importer_start else ""
    wildlife_download_pos = wildlife_importer.find("const blob=await downloadWildlifeBlob(kind);")
    wildlife_store_pos = wildlife_importer.find("wildlifeBlobs.set(kind,blob);")
    wildlife_scene_import_pos = wildlife_importer.find("instantiateWildlifeAnimal(")
    if (wildlife_prefetch_marker not in index_html or wildlife_prefetch_launch_marker not in index_html or
        wildlife_importer_start < 0 or wildlife_importer_end <= wildlife_importer_start or
        wildlife_import_start <= wildlife_importer_end or wildlife_release_marker not in wildlife_importer or
        wildlife_download_pos < 0 or wildlife_store_pos <= wildlife_download_pos or
        wildlife_scene_import_pos <= wildlife_store_pos or "finally{" not in wildlife_importer or
        wildlife_import_marker not in index_html or "RECURSO OBLIGATORIO: fauna " not in index_html):
        fail("Los GLB deben precargarse durante el arranque; después cada rig se descarga/consume, se monta y libera su Blob antes de continuar con la siguiente especie.")
    if "if(realBirds.length===5)" not in index_html or "Fauna obligatoria: las gaviotas GLB no se pudieron completar antes de entrar" not in index_html or "throw err;" not in index_html or "await loadRiggedCoastalGulls();" not in index_html or "fauna:'loading-before-entry'" not in index_html:
        fail("El cargador debe completar las cinco gaviotas antes de entrar y propagar cualquier fallo para no iniciar una partida incompleta.")
    if "startupResourceGate" in index_html or "window.__ELSN_STARTUP_RESOURCE_GATE__" not in index_html or "startupResourceFailures.length" not in index_html:
        fail("La barrera final debe publicar una lectura de recursos observados y bloquear la entrada si falta alguno.")
    startup_handoff = index_html.find("primer fotograma confirmado después de la barrera integral del mundo")
    startup_world_ready = index_html.find("window.__elSinNombreStartupSmoke.worldReady=true;", startup_handoff)
    handoff_body = index_html[startup_handoff-900:startup_world_ready] if startup_handoff >= 0 and startup_world_ready >= startup_handoff else ""
    if startup_handoff < 0 or startup_world_ready < startup_handoff or "scene.render();" not in handoff_body or "window.__ELSN_STARTUP_RESOURCE_GATE__.ready!==true" not in handoff_body or "window.__ELSN_WORLD_PREPARATION__.status!=='ready'" not in handoff_body:
        fail("El selector solo puede aparecer después de la primera vista jugable y de una barrera inicial válida.")
    if "Promise.resolve().then(()=>buildSpatialSelectionOctree())" in handoff_body or "window.__ELSN_SPATIAL_BUILD_PROMISE__=spatialBuildPromise" in handoff_body:
        fail("El octree no debe colarse en el handoff síncrono de entrada.")
    if "MenuMusic.preload()" not in index_html or "GameplayMusic.preload()" not in index_html or "waitForPlayableAudio" not in index_html or "decodedToAudioBuffer:false" not in index_html:
        fail("Las dos pistas de música deben conservar su reproducción HTMLAudio en streaming.")
    gate_start = index_html.find("const worldPreparationCoordinator=window.ELSNWorldStartupCoordinator;")
    gate_end = index_html.find("setLoadingProgress(98,'Comprobando que todo está listo…');", gate_start)
    gate_body = index_html[gate_start:gate_end] if gate_start >= 0 and gate_end > gate_start else ""
    if not gate_body or "id:'initial-coast'" not in gate_body or "id:'initial-view'" not in gate_body or "fauna:{required:!coastalReferenceMode" not in gate_body or "npcVisuals:window.__ELSN_PREENTRY_NPC_VISUALS__" not in gate_body or "audioRequiredForEntry:false" not in gate_body:
        fail("La barrera de entrada debe comprobar costa, NPC visibles, fauna y primera vista; solo el audio sigue siendo opcional.")
    # NPC, gull and terrestrial-fauna GLBs are mounted in the loading stage.
    # The validated spatial index is also completed before the resource snapshot;
    # only optional audio and remote-island coast work remain outside that gate.
    blocking_gate_body = gate_body.split("window.__ELSN_STARTUP_RESOURCE_GATE__=", 1)[0]
    if any(marker in blocking_gate_body for marker in ("await loadWildlifeModels()", "await loadRiggedCoastalGulls()", "await startupAudioPreload", "await startupMusicPreload", "forceCompilationAsync")):
        fail("Los GLB y shaders deben terminar antes del coordinador de entrada; el audio y las costas remotas siguen fuera de la barrera.")
    if "await buildSpatialSelectionOctree()" not in blocking_gate_body:
        fail("El índice espacial validado debe completarse antes de mostrar la partida.")
    if "startupResourceSnapshot.fauna.complete!==true" not in gate_body or "startupResourceSnapshot.npcRoster.gameplayReady!==true" not in gate_body or "startupResourceSnapshot.npcVisuals.gameplayActorsReady!==true" not in gate_body:
        fail("La entrada debe exigir fauna completa y cero NPC provisionales en el radio inicial.")
    pre_entry_fauna_start = index_html.find("const preEntryContentStartedAt=performance.now();")
    pre_entry_fauna_end = index_html.find("setLoadingProgress(97,coastalReferenceMode?", pre_entry_fauna_start)
    pre_entry_fauna_body = index_html[pre_entry_fauna_start:pre_entry_fauna_end] if pre_entry_fauna_start >= 0 and pre_entry_fauna_end > pre_entry_fauna_start else ""
    if (pre_entry_fauna_start < 0 or pre_entry_fauna_end <= pre_entry_fauna_start or
        "window.__elSinNombreStartupNpcRoster={state:'queued-after-entry',gameplayReady:true" not in pre_entry_fauna_body or
        "window.__ELSN_PREENTRY_NPC_VISUALS__=Object.assign({state:'queued-after-entry',gameplayActorsReady,modelsReady:false},npcSnapshot)" not in pre_entry_fauna_body or
        "await loadRiggedCoastalGulls()" not in pre_entry_fauna_body or
        "await loadWildlifeModels()" not in pre_entry_fauna_body or
        "task.npc='queued-after-entry';task.fauna='ready-before-entry'" not in pre_entry_fauna_body or
        "if(realGulls!==5)" not in pre_entry_fauna_body or
        "requestedWildlife!==3" not in pre_entry_fauna_body):
        fail("La entrada debe exigir actores NPC funcionales, las cinco gaviotas y los tres animales terrestres; las mejoras visuales GLB de NPC secundarios se cargan después de entrar.")
    if "if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks?.fauna!=='ready-before-entry')" not in index_html:
        fail("La ruta de recuperación no debe volver a iniciar descargas de fauna tras una precarga correcta.");
    if ("if(!coastalReferenceMode && window.__elSinNombreBackgroundModelTasks && window.__elSinNombreBackgroundModelTasks.fauna!=='ready-before-entry')" not in index_html or
        "faunaBackgroundLoad:window.__elSinNombreBackgroundModelTasks&&window.__elSinNombreBackgroundModelTasks.fauna||'not-started'" not in index_html):
        fail("La carga diferida no puede borrar el estado de fauna preparada antes de entrar; el informe debe mostrar el estado real.")
    if "ready-after-entry" not in index_html or "loading-after-entry" not in index_html:
        fail("La fauna diferida debe publicar estados de carga y finalización.")
    if "window.__ELSN_STARTUP_RESOURCE_GATE__" not in index_html or "startupResourceFailures.length" not in index_html or "startupTimeline:getStartupTimelineSnapshot()" not in index_html:
        fail("La barrera inicial debe publicar su estado, fallos y cronología.")
    recovery_recorder_source = read_text("scripts/game-session-recorder.js")
    for marker in ("modelLoading", "wildlifeStartup", "gullStartup", "npcVisuals", "startupDiagnostics: report.startupDiagnostics || null", "startupScriptLoads: Array.isArray(report.startupScriptLoads)", "runtimeErrors: Array.isArray(report.runtimeErrors)"):
        if marker not in recovery_recorder_source:
            fail("El informe de emergencia debe conservar evidencia de carga de fauna, gaviotas y NPC: " + marker)
    if "startupResourceSnapshot.world.islands!==13" not in gate_body or "startupResourceSnapshot.world.terrainPreparedIslandCount<1" not in gate_body or "startupResourceSnapshot.world.terrainReadyForInitialIsland!==true" not in gate_body or "startupResourceSnapshot.world.terrainStreamingMode!=='active-island-plus-nearby-streaming'" not in gate_body or "startupResourceSnapshot.world.grassClumps<=0" not in gate_body or "startupResourceSnapshot.world.grassCoverageIslandCount<1" not in gate_body or "startupResourceSnapshot.world.grassPreloadedIslands<1" not in gate_body or "startupResourceSnapshot.world.grassStreamingReady!==true" not in gate_body:
        fail("La entrada debe confirmar terreno y vegetación preparados en la isla inicial, sin exigir los 13 terrenos residentes.")
    if "startupResourceSnapshot.world.coastalIslandCount<1" not in gate_body or "startupResourceSnapshot.world.coastalReadyForActiveIsland!==true" not in gate_body or "coastalLoadMode:'active-island-plus-nearby-streaming'" not in gate_body or "id:'active-island-coast'" not in gate_body:
        fail("La entrada debe confirmar playa, fondo marino y espuma de la isla activa.")
    if "status:'queued-after-entry'" not in index_html or "heavyTasksFinished" not in index_html or "window.requestIdleCallback(run,{timeout:12000})" not in index_html or "await yieldMemorySlice()" not in index_html or "const startupMemoryTextures=new Set()" in index_html:
        fail("La estimación completa de memoria debe ejecutarse en fragmentos idle después de las tareas pesadas, no antes de entrar.")
    if "sceneReadyTasks=[scene.whenReadyAsync(true)" in runtime_source:
        fail("El runtime no debe esperar a que todas las mallas del mundo estén listas antes del selector; solo debe bloquear por la vista inicial.")
    # All currently registered world material/vertex-feature variants must compile
    # beneath the loading screen; CI must reject any post-entry shader queue.
    shader_warmup_markers = (
        "const sceneReadyTasks=[waitForInitialViewReadiness()];",
        "const compileStartupViewMaterialVariants=async()=>{",
        "const variants=[],seen=new Map(),deferredVariants=new Set();",
        "forceCompilationAsync(item.mesh,{useInstances:item.useInstances})",
        "completeBeforeMenu:true",
        "deferredMaterialVariants:deferredVariants.size",
        "pendingMaterialVariants:0",
        "scope:'active island and initial camera frustum material vertex-feature variants'",
        "for(let index=0;index<startupCriticalMeshes.length;index++)",
    )
    if any(marker not in runtime_source for marker in shader_warmup_markers) or "scene.compileMaterialsAsync()" in runtime_source:
        fail("El runtime debe compilar y verificar las variantes de shaders de la isla activa y la vista inicial antes del selector; las islas lejanas se preparan al aproximarse.")
    if "__ELSN_DEFERRED_WORLD_SHADER_WARMUP__" in runtime_source or "__ELSN_DEFERRED_WORLD_SHADER_WARMUP__" in index_html or "startDeferredShaderWarmup" in runtime_source:
        fail("No se permite ninguna cola de compilación de shaders después de entrar en la partida.")

    if ("window.__ELSN_SPATIAL_INDEX_BACKGROUND__" not in gate_body or
        "state:'building-before-entry'" not in gate_body or
        "spatialIndexState.state='failed-before-entry'" not in gate_body or
        "spatialOctreeExclusionComplete!==true" not in gate_body or
        "spatialSelectionStats.dynamicOctreeExclusionComplete!==true" not in gate_body or
        "spatialResult={ready:spatialIndexState.state==='ready',deferred:false" not in gate_body):
        fail("El índice espacial debe conservar su validación y finalizar bajo la pantalla de carga, con fallback seguro.")
    audio_gate_checks = {
        "readiness-publisher": "publishStartupAudioReadiness" in gate_body,
        "audio-does-not-block-entry": "audioRequiredForEntry:false" in gate_body,
        "no-audio-error-gate": "startupResourceFailures.push('efectos de sonido')" not in gate_body and "startupResourceFailures.push('bandas sonoras')" not in gate_body,
        "background-sfx-preload": "startupAudioPreload.then(async result=>" in index_html,
        "background-music-preload": "startupMusicPreload.then(outcome=>" in index_html,
        "global-audio-readiness": "window.__ELSN_AUDIO_READINESS__" in index_html,
    }
    if not all(audio_gate_checks.values()):
        missing_audio_checks = [name for name, passed in audio_gate_checks.items() if not passed]
        fail("La precarga de audio debe continuar en segundo plano sin formar parte de la barrera inicial: " + ", ".join(missing_audio_checks))

    if "RECURSO OBLIGATORIO: Vikingo protagonista" not in index_html or "await playerHumanLoadPromise;" not in index_html:
        fail("El GLB protagonista no puede sustituirse por un cuerpo provisional para entrar.")
    if "sceneWarmupStatus='completed-with-errors'" not in index_html or "blocking:true,warmupFrames:2" not in index_html:
        fail("Los errores de warm-up no esencial deben registrarse y no cancelar el arranque.")
    if "GLB protagonist pipeline timing" not in index_html:
        fail("Falta telemetría de importación y montaje del GLB protagonista.")
    if "rightGripBones:realRightGripBones.length" not in index_html:
        fail("Falta telemetría del número de huesos de agarre detectados.")
    # Master idle pose is represented only by per-bone local rotations.
    if "const REAL_PLAYER_MASTER_POSE_DEFAULTS=Object.freeze(" not in index_html:
        fail("Falta el bloque de rotaciones maestras locales por articulación.")
    if index_html.count("quaternion:[") < 38:
        fail("La pose maestra de fábrica no contiene las 38 rotaciones capturadas.")
    for master_joint in ("leftShoulder","leftUpperArm","leftForearm","leftHand","rightShoulder","rightUpperArm","rightForearm","rightHand","leftFinger_lefthandthumb1","rightFinger_righthandpinky3"):
        if '"' + master_joint + '":{quaternion:' not in index_html:
            fail(f"Falta una rotación maestra capturada: {master_joint}")
    if "initializeRealPlayerMasterPose();" not in index_html:
        fail("La pose maestra no se inicializa después de capturar el bind pose del GLB.")
    if "add('leftShoulder'" not in index_html or "add('rightShoulder'" not in index_html:
        fail("La pose maestra no incluye ambos hombros.")
    for joint in ("leftUpperArm", "rightUpperArm", "leftForearm", "rightForearm", "leftHand", "rightHand"):
        if f"add('{joint}'" not in index_html:
            fail(f"La pose maestra no incluye {joint}.")
    if "addFingers(realLeftGripBones,'left','free');" not in index_html:
        fail("La pose maestra no incluye los dedos de la mano izquierda.")
    if "addFingers(realRightGripBones,'right','weapon');" not in index_html:
        fail("La pose maestra no incluye los dedos de la mano derecha.")
    if "const base=realBoneRest.get(entry.node);" not in index_html:
        fail("No se conserva una rotación base local por hueso.")
    if "restoreRigNodePose(node,base);" not in index_html or "applyRealPlayerMasterPoseValue(node,target);" not in index_html:
        fail("El reposo no restaura la base local y aplica directamente la rotación maestra.")
    if "function captureRealPlayerMasterTransition()" not in index_html or "return {startedAt:elapsed,duration:.22,poses};" not in index_html:
        fail("La entrada en reposo no usa una mezcla fija de 0,22 segundos.")
    pose_start = index_html.find("function applyRealPlayerArmPoseAfterAnimations(){")
    pose_end = index_html.find("function buildRealPlayerMasterPoseControls()", pose_start)
    pose_body = index_html[pose_start:pose_end]
    if pose_start < 0 or pose_end <= pose_start:
        fail("Falta el aplicador de la pose maestra después de las animaciones.")
    if "realPlayerMode!=='idle'" not in pose_body or "playerAction!=='idle'" not in pose_body:
        fail("La pose maestra no está limitada al reposo normal.")
    for forbidden in ("getRealPlayerSkeletonBodyFrame(", "getRealPlayerBodyFrame(", "getRealPlayerHeadingBodyFrame(", "joystick"):
        if forbidden in pose_body:
            fail(f"La pose maestra depende indebidamente de {forbidden}.")
    if "relaxRealPlayerFreeArm(" in pose_body or "relaxRealPlayerWeaponArm(" in pose_body:
        fail("La pose maestra todavía calcula direcciones anatómicas.")
    if "function sampleRealPlayerArmDeviation()" not in index_html:
        fail("Falta el detector de desviación local.")
    detector_start = index_html.find("function sampleRealPlayerArmDeviation(){")
    detector_end = index_html.find("function armDebugFormatYaw", detector_start)
    detector_body = index_html[detector_start:detector_end]
    if detector_start < 0 or detector_end <= detector_start:
        fail("El detector local de desviación no está completo.")
    if "realPlayerLocalRotationQuaternion(node)" not in detector_body or "if(degrees<=1)continue;" not in detector_body:
        fail("El detector no compara rotaciones locales reales con tolerancia de 1 grado.")
    if "toleranceDeg:1" not in detector_body:
        fail("El informe del detector no registra la tolerancia de 1 grado.")
    if "getRealPlayerSkeletonBodyFrame(" in detector_body or "getRealPlayerBodyFrame(" in detector_body:
        fail("El detector local sigue dependiendo de rumbo, pies o caderas.")
    if "slider.type='range';" not in index_html or "slider.addEventListener('input'" not in index_html:
        fail("Faltan los deslizadores locales por articulación.")
    if "slider.dataset.masterPoseAxis=axis;" not in index_html or "output.textContent=Number(euler[axis]).toFixed(3);" not in index_html:
        fail("Los deslizadores no muestran los valores locales de cada eje.")
    if "CAPTURAR POSE ACTUAL" not in index_html or "captureRealPlayerMasterPoseText()" not in index_html:
        fail("Falta la captura copiable de las rotaciones locales actuales.")
    if "node.rotationQuaternion?{quaternion:[" not in index_html or ":{rotation:[node.rotation.x,node.rotation.y,node.rotation.z]}" not in index_html:
        fail("La captura no exporta las rotaciones locales reales como quaternion o Euler.")
    if "navigator.clipboard.writeText(output.value)" not in index_html:
        fail("Falta la copia directa del código de pose maestra.")
    if "REAL_PLAYER_MASTER_POSE_STORAGE_KEY='el-sin-nombre-master-local-pose-v1'" not in index_html:
        fail("Falta la clave de guardado local de la postura maestra.")
    if "function readRealPlayerMasterPoseStorage()" not in index_html or "function restoreRealPlayerMasterPoseStoredValue(raw)" not in index_html:
        fail("Falta la restauración validada de la pose guardada.")
    if "function saveRealPlayerMasterPoseLocally()" not in index_html or "localStorage.setItem(REAL_PLAYER_MASTER_POSE_STORAGE_KEY" not in index_html:
        fail("Falta el guardado persistente de las rotaciones.")
    if "realPlayerMasterPoseSave" not in index_html or "GUARDAR Y FIJAR POSE EN ESTE DISPOSITIVO" not in index_html:
        fail("Falta el botón visible para guardar y fijar la pose.")
    if "localStorage.removeItem(REAL_PLAYER_MASTER_POSE_STORAGE_KEY)" not in index_html:
        fail("RESTABLECER no elimina la configuración persistida.")
    if "realPlayerArmTuneMove" not in index_html or "pointerdown" not in index_html or "pointermove" not in index_html:
        fail("El panel de ajuste no ofrece reubicación táctil.")
    if "el-sin-nombre-arm-tune-dock-position-v1" not in index_html:
        fail("La posición del panel no se conserva en el navegador.")
    if "z-index:100001" not in index_html:
        fail("El editor no queda por encima de los paneles de diagnóstico.")
    if "realPlayerArmTuneSavePosition" not in index_html or "GUARDAR POSICIÓN DEL PANEL" not in index_html:
        fail("Falta el botón explícito para guardar la posición del editor.")
    if "persistArmTuneDockPosition" not in index_html or "armTuneSavePosition.addEventListener('click',persistArmTuneDockPosition)" not in index_html:
        fail("El botón de posición no guarda las coordenadas del panel.")
    if "width:min(48vw,260px)" not in index_html or "left:7px;right:auto" not in index_html:
        fail("El panel móvil no está desplazado al lateral para dejar libre el centro.")
    if "new URLSearchParams(window.location.search).get('debug')==='1'" not in index_html:
        fail("El panel de pose no está condicionado por ?debug=1.")
    if "if(!realPlayerArmDebugEnabled)return;" not in index_html or "if(realPlayerArmDebugEnabled){\n  const armTuneStyle=document.createElement('style');" not in index_html:
        fail("Los controles de la pose maestra no están reservados a ?debug=1.")
    if "armTuneDock.appendChild(armTuneToggle);" not in index_html or "realPlayerArmTuneReset" not in index_html:
        fail("Faltan el menú de pose maestra o RESTABLECER.")
    if "realPlayerMasterIdleTransition=mode==='idle'?captureRealPlayerMasterTransition():null;" not in index_html:
        fail("La transición a reposo no captura el último estado local para mezclarlo.")
    if "if(walking&&!realPlayerManualLocomotion)return;" not in index_html:
        fail("El gait procedural todavía puede competir con la locomoción GLB.")
    if "group=realPlayerAnimations.run||realPlayerAnimations.walk;" not in index_html or "group=realPlayerAnimations.walk||realPlayerAnimations.run;" not in index_html:
        fail("No se seleccionan los clips originales Walk/Run del GLB.")
    club_start = index_html.find("function applyRealPlayerClubGripPose(){")
    club_end = index_html.find("function restoreRealPlayerArmBindPose(nodes)", club_start)
    club_body = index_html[club_start:club_end]
    if club_start < 0 or club_end <= club_start:
        fail("Falta la rutina original de agarre.")
    if "const holding=!!realWeaponGroups[equippedWeapon];" not in club_body:
        fail("La rutina original de agarre no conserva la selección de arma.")
    callback_start = index_html.find("scene.onAfterAnimationsObservable.add(()=>{")
    callback_end = index_html.find("\n });", callback_start)
    callback_body = index_html[callback_start:callback_end]
    if callback_start < 0 or callback_end <= callback_start:
        fail("Falta el callback posterior a las animaciones.")
    if "const masterOrNativeOwnsFingers=" not in callback_body or "if(!masterOrNativeOwnsFingers)applyRealPlayerClubGripPose();" not in callback_body:
        fail("La propiedad de dedos no está separada entre GLB, pose maestra y acciones.")
    if "syncRealWeaponAnchor(0,realWeaponPoseOverride);" not in callback_body:
        fail("El callback no conserva el seguimiento normal del anclaje del palo.")
    gait_start = index_html.find("function updateRealRigGait(")
    gait_end = index_html.find("function createRealWeapon(", gait_start)
    gait_body = index_html[gait_start:gait_end]
    if gait_start < 0 or gait_end <= gait_start or "relaxRealPlayerFreeArm(" in gait_body or "relaxRealPlayerWeaponArm(" in gait_body:
        fail("El gait del cuerpo no debe recalcular la dirección de los brazos.")
    idle_start = gait_body.find("Reposo estable: sin respiración, balanceo ni variaciones sinusoidales.")
    idle_end = gait_body.find("\n  }\n }", idle_start)
    if idle_start < 0 or idle_end <= idle_start:
        fail("No se encontró la rama de reposo estático.")
    idle_body = gait_body[idle_start:idle_end]
    if "Math.sin(" in idle_body or "Math.cos(" in idle_body or "elapsed" in idle_body:
        fail("El reposo contiene balanceo o respiración variable.")
    if "Object.values(rig).forEach(rememberRigRest);" not in index_html:
        fail("No se captura el bind pose de los huesos del rig.")
    if "function findRightGripBones" not in index_html or "applyRealPlayerClubGripPose" not in index_html:
        fail("Falta la detección y la gestión del agarre del palo.")
    if "rightGripBones:realRightGripBones.length" not in index_html:
        fail("Falta la telemetría de los huesos de agarre.")
    if "club-local-player-anchor" not in index_html or "function syncRealWeaponAnchor(" not in index_html:
        fail("Falta el anclaje del palo al jugador.")
    weapon_anchor_start = index_html.find("function syncRealWeaponAnchor(")
    weapon_anchor_end = index_html.find("function updateRealWeaponPose(", weapon_anchor_start)
    weapon_anchor_source = index_html[weapon_anchor_start:weapon_anchor_end]
    if weapon_anchor_start < 0 or weapon_anchor_end <= weapon_anchor_start or "const holderParent=equippedWeapon==='club'?realPlayerModelPivot:(socket||realPlayerModelPivot);" not in weapon_anchor_source or "if(realWeaponHolder.parent!==holderParent)realWeaponHolder.parent=holderParent;" not in weapon_anchor_source or "holderParent.getWorldMatrix().clone()" not in weapon_anchor_source or "const inverseParent=realPlayerModelPivot.getWorldMatrix().clone()" in weapon_anchor_source:
        fail("El palo inicial debe usar el espacio del pivote del modelo y recalcular su pose desde la mano animada; las demás armas conservan el socket.")
    if "e.parts.alive=false;" not in index_html or "guard.parts.alive=true;" not in index_html or "setFactionBadge(guard.parts,'friendly');" not in index_html or "hideFactionBadge(parts);crewman.landed=false;" not in index_html:
        fail("Los indicadores de guerreros deben seguir el estado de muerte, reclutamiento y embarque de cada entidad.")
    if "gripWorld.addInPlace(modelForward.scale(.075))" not in index_html or "const localGrip=B.Vector3.TransformCoordinates(gripWorld,inverseParent);" not in index_html or "const localAxis=B.Vector3.TransformNormal(stickAxis,inverseParent).normalize();" not in index_html or "B.Vector3.Distance(gripWorld,pivotPosition)>2.25" not in index_html:
        fail("El palo no conserva el desplazamiento frontal y el anclaje local de la palma.")
    if "RealCastawayStickGrip',club,[0,0,.025]" not in index_html:
        fail("La empuñadura del palo no está centrada en la palma.")
    if "const forwardCarryAxis=modelForward.clone().scale(.62).add(worldUp.scale(.78)).normalize()" not in index_html:
        fail("El palo no conserva la orientación frontal e inclinación fijadas.")
    if "distal.scale(.025)" not in index_html:
        fail("El anclaje del palo no sigue el eje muñeca-palma.")
    if "window.setInterval(updateRealPlayerArmDebugPanel,500);\n  window.setInterval(sampleRealPlayerArmDeviation,100);\n }\n // Panel de ajuste permanente" not in index_html:
        fail("La estructura del diagnóstico de brazos debug=1 ha cambiado inesperadamente.")
    if "FPS EN VIVO '+liveFps+' · MATAS '+grassDebugClumpCount.toLocaleString('es-ES')+' · LOTES '+grassDebugBatchCount" not in index_html:
        fail("Faltan FPS en vivo y el recuento de matas en el panel debug=1.")
    if "grassDebugClumpCount=count;grassDebugBatchCount=grassBatches.size;" not in index_html:
        fail("El contador de hierba no recibe el número real de matas creadas.")
    if "const liveFps=Number.isFinite(engine.getFps())?Math.round(engine.getFps()):0;" not in index_html:
        fail("El panel debug=1 no mide los FPS actuales.")
    if "const grassDebugEnabled=groundDebugEnabled||new URLSearchParams(window.location.search).get('grassdebug')==='1';" not in index_html:
        fail("Falta el acceso independiente al diagnóstico de hierba ?grassdebug=1.")
    if "function updateGrassDebugPanel()" not in index_html or "buildGrassIslandStats.push({" not in index_html or "grassDebugIslandStats.push(...buildGrassIslandStats)" not in index_html:
        fail("Faltan las métricas por isla del diagnóstico de hierba.")
    if "const STARTUP_PERF_DEBUG_ENABLED=new URLSearchParams(window.location.search).get('debug')==='1';" not in index_html:
        fail("La medición de etapas de carga debe estar limitada a ?debug=1.")
    if "const realPlayerArmDebugEnabled=new URLSearchParams(window.location.search).get('armdebug')==='1';" not in index_html or "const groundDebugEnabled=new URLSearchParams(window.location.search).get('grounddebug')==='1';" not in index_html:
        fail("El diagnóstico del suelo debe estar separado del diagnóstico anatómico de brazos.")
    for metric in ("estimateDebugTextureMemoryMB()", "activeTriangles", "drawCalls", "averageFps", "p95FrameMs", "p5Fps", "TIEMPOS POR TRAMO DE PROGRESO DE CARGA:"):
        if metric not in index_html:
            fail("Falta una métrica del panel debug=1: " + metric)
    if "const GROUND_PHASE_A_DEFAULTS=Object.freeze({textureRepeat:9.5,relief:.70,roughness:.97});" not in index_html:
        fail("La Fase A no conserva los valores por defecto actuales del suelo.")
    if "function createGroundPhaseAPanel()" not in index_html or "if(!groundDebugEnabled)return;" not in index_html or "RESTABLECER VALORES INICIALES" not in index_html:
        fail("Faltan los deslizadores en vivo y el restablecimiento de la Fase A.")
    if "new B.DynamicTexture('NordicTerrainAlbedo',{width:size,height:size},scene,true)" not in index_html or "new B.DynamicTexture('LivingCoastalSandAlbedoV2',{width:size,height:size},scene,true)" not in index_html:
        fail("Las texturas procedurales principales del suelo deben generar mipmaps.")
    if "const packedTrailTexture=makePatternTexture('Packed Norse trail earth','#a18a63',['#d0b68a','#8c7450','#ddc79e','#a58b60'],'sand',512,true);" not in index_html:
        fail("La textura procedural de los caminos también debe generar mipmaps.")
    procedural_texture_signature = re.search(
        r"function\s+makePatternTexture\s*\(\s*name\s*,\s*base\s*,\s*accents\s*,\s*style='grain'\s*,\s*size\s*=\s*highHeadroomQualityMobile\s*\?\s*1024\s*:\s*512\s*,\s*generateMipMaps\s*=\s*false\s*\)",
        index_html,
    )
    if not procedural_texture_signature:
        fail("La textura procedural debe usar resolución adaptativa de 1K y conservar la generación selectiva de mipmaps.")
    if "mesh.material.diffuseTexture.anisotropicFilteringLevel=maxAnisotropy" not in index_html or "tex.anisotropicFilteringLevel=maxAnisotropy" not in index_html:
        fail("No se conserva el filtrado anisotrópico de las texturas procedurales.")
    if "const qualityGrassDensity=isTouchDevice?(isConstrainedMobile?(islandIndex===0?8.8:5.8):(islandIndex===0?10.4:7.0)):(islandIndex===0?8.8:6.2);" not in index_html:
        fail("La densidad principal de vegetación no conserva su cobertura.")
    if "window.__ELSN_GRASS_WIND__" not in index_html or "class NordicGrassWindPlugin" not in index_html or "CUSTOM_VERTEX_UPDATE_POSITION" not in index_html or "hardBindForSubMesh(uniformBuffer)" not in index_html:
        fail("La hierba debe animarse en GPU mediante el shader compartido, sin deformar cada mata desde CPU.")
    if "const leavesPerClump=isPerformanceMode?8:12;" not in index_html or "tipTint=tip.tint*1.06" not in index_html or "grassWindFlex=grassWindHeight*grassWindHeight" not in index_html:
        fail("La nueva mata de hierba debe conservar hojas adicionales y puntas afiladas con viento ponderado por altura.")
    if "const want=Math.max(1,Math.round(baseWant*(isPerformanceMode?performanceDensity:qualityGrassDensity)*areaFraction));" not in index_html:
        fail("El perfil Rendimiento debe conservar hierba instanciada con un presupuesto reducido, no desactivar el sistema.")
    grass_start = index_html.find("async function createRealGrass(")
    grass_end = index_html.find("async function streamActiveIslandGrass(", grass_start)
    grass_runtime = index_html[grass_start:grass_end] if grass_start >= 0 and grass_end > grass_start else ""
    if not grass_runtime or "const grassRandom=()=>{" not in grass_runtime or "grassRandomState=(grassIslandSeed^Math.imul(islandIndex+1,0x9e3779b1))>>>0;" not in grass_runtime or "Math.random(" in grass_runtime or "rand(" in grass_runtime:
        fail("La distribución de hierba debe usar una semilla reproducible por isla; no se aceptan posiciones aleatorias distintas en cada arranque.")
    if "const grassLodLeafCounts=[leavesPerClump,Math.max(4,Math.floor(leavesPerClump*.42)),Math.max(2,Math.floor(leavesPerClump*.20))];" not in index_html or "const selectGrassLod=" not in index_html:
        fail("La hierba debe usar tres geometrías LOD por distancia sin eliminar posiciones.")
    if "batch.selectLod(batch.x,batch.z,viewFocus.x,viewFocus.z,batch.lod)" not in index_html or "batch.lodVertexData[nextLod].applyToMesh(batch.mesh)" not in index_html:
        fail("Los lotes de hierba deben cambiar de geometría LOD según la distancia a cámara.")
    spacing_declaration = "const minSpacing=hasCentralSettlement?spacingReferenceCellSize*.24:cellSize*.30;"
    spacing_declaration_at = index_html.find(spacing_declaration)
    try_place_at = index_html.find("const tryPlaceGrass=(x,z)=>", max(0, spacing_declaration_at))
    if spacing_declaration_at < 0 or try_place_at <= spacing_declaration_at or "minSpacingMeters:Number(minSpacing.toFixed(3))" not in index_html:
        fail("La separación mínima de hierba debe definirse una sola vez por isla, antes del colocador, y compartirse con el informe.")
    # Quality grass may use a wider safe radius only on islands with a central settlement.
    # The per-candidate heightfield still enforces the dry-land boundary, minimum elevation
    # and both base/deformed slope limits; do not regress to a literal .70-only radius check.
    if (
        "function isSafeGroundCoverPoint(is,x,z)" not in index_html
        or "const grassGroundSample=(x,z)=>{" not in index_html
        or "const hasCentralSettlement=settlements.some(point=>Math.hypot(point[0]-island.x,point[1]-island.z)<=island.r*.15);" not in index_html
        or "const safeLandRadius=island.r*(hasCentralSettlement?.88:.70);" not in index_html
        or "const landLimitSq=(island.r*.975)**2;" not in index_html
        or "groundY<.82||groundY>12.5" not in index_html
        or "surfaceSlopeX*surfaceSlopeX+surfaceSlopeZ*surfaceSlopeZ>.82*.82" not in index_html
    ):
        fail("La hierba debe respetar el disco seguro por isla, la franja seca, la altura y la pendiente; la expansión de asentamientos no puede alcanzar la costa.")
    if "terrainDeformationAt(islandIndex,xP,z)" not in index_html or "surfaceSlopeX" not in index_html:
        fail("El muestreo optimizado de hierba no conserva la pendiente del terreno deformable.")
    if "function updateHearthFlooding(dt)" not in index_html or "updateHearthFlooding(ambientDt)" not in index_html:
        fail("Las hogueras no reaccionan a la altura del oleaje.")
    coastal_pbr_required_markers = (
        "const texCoastalSandFallback=makeLivingCoastalSandTexture();",
        "makeCoastalSandNormalMap(texCoastalSandFallback)",
        "makeCoastalSandRoughnessMap(texCoastalSandFallback)",
        "function loadCoastalPbrTexture(url,name,gammaSpace)",
        "source:'ambientCG Ground 060 2K JPG'",
        "new B.Texture(url,scene,false,true,B.Texture.TRILINEAR_SAMPLINGMODE",
        "size.width<1024||size.height<1024",
        "const coastalPbrTexturesPromise=Promise.allSettled",
        "coastalPbrTextureState.status='ready'",
        "coastalPbrTextureState.status='error'",
        "function bindCoastalPbrShaderTextures(material)",
        "function applyCoastalPbrTexturesToScene()",
        "coastalWorkState=()=>({pending:!!beachWorkLayer",
        "resetCoastalWorkForInspection",
        "processCoastalWorkChunkForInspection",
        "return {update,reset,cancelBeachWorkForIsland:index=>",
        "GroundDynamics.cancelBeachWorkForIsland(previousIndex)",
        "workState=GroundDynamics.coastalWorkState()",
        "while(workState.pending&&workState.islandIndex===islandIndex",
        "GroundDynamics.processCoastalWorkChunkForInspection()",
        "const coastalPbrRuntimeTargets={seabedMaterial:null,beachLayers:null}",
        "coastalPbrRuntimeTargets.seabedMaterial=coastalSeabedMaterial",
        "coastalPbrRuntimeTargets.beachLayers=livingBeachLayers",
        "const seabed=coastalPbrRuntimeTargets.seabedMaterial",
        "const layers=coastalPbrRuntimeTargets.beachLayers",
        "M.sand.diffuseTexture=texCoastalSand",
        "M.sand.bumpTexture=texCoastalSandNormalPbr;",
        "M.sand.bumpTexture.level=.42;",
        "coastalSeabedMaterial.albedoTexture=texCoastalSand",
        "coastalSeabedMaterial.bumpTexture=texCoastalSandNormalPbr",
        "bindCoastalPbrShaderTextures(layer.material)",
        "textureMapsReady&&typeof material?.hasTexture==='function'",
        "prepareCoastalPbrTextures:(options)=>prepareCoastalPbrTextures(options)",
        "sandRoughSampler",
    )
    coastal_pbr_required_files = (
        "./assets/textures/sand-color.jpg",
        "./assets/textures/sand-normal-gl.jpg",
        "./assets/textures/sand-roughness.jpg",
    )
    if (
        "LivingCoastalSandAlbedoV2" not in index_html
        or "ctx.fillStyle='#a4927b'" not in index_html
        or "repeatingWaveBands:false" not in index_html
        or "blendCc0CoastalSand" in index_html
        or any(marker not in index_html for marker in coastal_pbr_required_markers)
        or any(asset not in index_html for asset in coastal_pbr_required_files)
    ):
        fail("La arena V2 debe conservar el albedo mineral sin bandas y cargar, conectar y verificar los tres mapas PBR oficiales en la playa y el fondo costero.")
    if "function buildLivingBeachLayer(island,index)" not in index_html or "function updateBeach(dt,focusX,focusZ)" not in index_html:
        fail("Falta la capa de playa con humedad y espuma residual dinámica.")
    if "redmi8aHardwareMatch" not in index_html or "M2006C3L" not in index_html:
        fail("El Redmi 8A debe entrar en el perfil de hardware extremo del modo Rendimiento.")
    if "ultraLowEndIslandStreaming=!!(isPerformanceMode&&(isUltraLowEndMobile||isGalaxyA12NachoPerformance))" not in index_html or "function islandStreamBuildGroups()" not in index_html or "updatePerformanceIslandStreaming(dt)" not in index_html:
        fail("El streaming de islas debe activarse solo en Rendimiento extremo y seguir al jugador/barco.")
    if "mesh.isVisible=keep?state.visible:false" not in index_html or "mesh.visibility=keep?state.opacity:0" not in index_html:
        fail("Las islas lejanas deben quedar fuera del render sin destruir sus entidades o estado de juego.")
    if "sphere.centerWorld?sphere.centerWorld" not in index_html or "const islandChanged=wantedIndex!==islandStreamActiveIndex" not in index_html:
        fail("El streaming debe clasificar geometría por centro real y mantener ocultos los NPC remotos.")
    if "landIslandIndex(focus.x,focus.z)" not in index_html or "islandStreamIslandAt(focus.x,focus.z)" not in index_html:
        fail("El cambio de isla renderizada debe seguir al jugador en tierra y al drakkar en navegación.")
    beach_start = index_html.find("function buildLivingBeachLayer(island,index)")
    beach_end = index_html.find("function ensureActiveCoastalIslandSystems", beach_start)
    beach_source = index_html[beach_start:beach_end] if beach_start >= 0 and beach_end > beach_start else ""
    work_start = index_html.find("function processBeachWorkChunk()")
    work_end = index_html.find("function update(dt,x,z,distance,heading,running,onShip,airborne)", work_start)
    beach_update_source = index_html[work_start:work_end] if work_start >= 0 and work_end > work_start else ""
    beach_surface_start = index_html.find("function livingBeachSurfaceAt(island,index,x,z)")
    beach_surface_end = index_html.find("function buildLivingBeachLayer(island,index)", beach_surface_start)
    beach_surface_source = index_html[beach_surface_start:beach_surface_end] if beach_surface_start >= 0 and beach_surface_end > beach_surface_start else ""
    if ("island.r*(1.085-coastNoise)" not in beach_source
            or "positions.push(x,livingBeachSurfaceAt(island,index,x,z),z)" not in beach_source
            or "layer.positions[offset+1]=livingBeachSurfaceAt(layer.island,layer.index,x,z);" not in beach_update_source
            or "terrain.getHeightAtCoordinates(x,z)" not in beach_surface_source
            or "return terrainHeightOnIsland(island,x,z)+terrainDeformationAt(index,x,z)+.018;" not in beach_surface_source
            or "renderedTerrainSurfaceAt(x,z)" in beach_source
            or "renderedTerrainSurfaceAt(x,z)" in beach_update_source):
        fail("La superficie de playa debe coincidir con la altura interpolada de su propia malla y prolongarse con su perfil analítico, sin usar el sentinel de terreno exterior.")
    if "inlandDistance<4.8" in index_html or "wetSandCol=" in index_html or "wetBlend=wetSand" in index_html:
        fail("La arena seca no puede contener un tinte húmedo ni una franja artificial.")
    if "NorseBeachState.createCoastalGrid" not in index_html or "state.stepCell(cell,coverage,elapsed,BEACH_STATE_DEFAULTS)" not in index_html:
        fail("La humedad debe proceder del contacto real entre agua y terreno.")
    if "coastalColumnCount(island.r,isPerformanceMode,isConstrainedMobile)" not in index_html:
        fail("Calidad debe dimensionar columnas según perímetro; Rendimiento conserva 256/512.")
    if "const layer=livingBeachLayers[activeBeachIslandIndex]||null" not in index_html or "beachUpdateCellsLast=beachWorkCellsProcessed" not in index_html or "cpuUpdateP95Ms:beachCpuP95" not in index_html or "BEACH_WORK_BUDGET_MS=isTouchDevice?0.75:1.4" not in index_html or "BEACH_CELL_BUDGET_MS=BEACH_WORK_BUDGET_MS*.68" not in index_html:
        fail("La actualización costera debe respetar su presupuesto reducido por fotograma.")
    if "TIDAL_FOAM_UPDATE_STEP=isTouchDevice?(isPerformanceMode?1/18:1/15):1/30" not in index_html or "const foamWorkDue=tidalFoamWorkPending,foamElapsed=foamWorkDue?tidalFoamWorkElapsed:0" not in index_html or "Math.exp(-foamElapsed/3.4)" not in index_html or "for(let step=0;step<5;step++)" not in index_html or "const span=hi-lo,secant=lo+span*loDelta/(loDelta-hiDelta),guard=span*.04" not in index_html or "const waterDepth=water-terrainY" not in index_html or "const foamWaterDepth=water-terrainY" not in index_html or "performance.now()-sliceStarted<2.65" in index_html or "performance.now()-sliceStarted<3.55" in index_html:
        fail("La rompiente debe reutilizar alturas de agua y terreno y resolver la costa con menos evaluaciones.")
    coastal_interaction = (ROOT / "scripts" / "nordic" / "coastal-interaction.js").read_text(encoding="utf-8")
    if ("const shorelineEntry = 0.24 * smooth01(depth / 0.30);" not in coastal_interaction
            or "const shallowBody = 0.28 * smooth01(depth / 1.65);" not in coastal_interaction
            or "const depthBody = 0.75 * smooth01(depth / 5.5);" not in coastal_interaction
            or "return Math.min(0.99, shorelineEntry + shallowBody + depthBody);" not in coastal_interaction
            or "function waterDepth(waterlineY, seabedY)" not in coastal_interaction
            or "return Math.max(0, Math.min(18, waterline - seabed));" not in coastal_interaction):
        fail("La opacidad del agua debe transicionar suavemente y derivarse de la profundidad vertical real.")
    if "const physicalDepth=window.NorseCoastalInteraction.waterDepth(waterlineY,seabedY);" not in index_html or "Math.max(depth,bathymetry)" in index_html:
        fail("El alpha del agua debe usar profundidad vertical sobre el lecho y no producir óvalos por distancia radial.")
    if "foamActiveSegments" not in index_html or "foamValidIntersections" not in index_html or "foamMaxOffshoreDistanceMeters" not in index_html or "foamVerticesOutsideBand" not in index_html or "foamUpdateLastMs" not in index_html or "foamBackwashPeakVelocityMetersPerSecond" not in index_html:
        fail("El diagnóstico de resaca debe medir segmentos, cruces, distancia mar adentro, vértices fuera de banda y CPU.")
    if "SAGA DEL NORTE · CAPÍTULO I" not in index_html or f"reportVersion:'79',build:'{EXPECTED_VERSION}'" not in index_html:
        fail("El HUD y los mensajes de runtime deben identificar la versión real del juego.")
    if "const segments=coastColumns" not in index_html or "rows=isPerformanceMode?13:(isTouchDevice?32:48)" not in index_html:
        fail("La malla costera debe compartir la resolución proporcional del estado intermareal.")
    if "const isFarLod=options?.far===true;const subdivisions=isFarLod?28:Math.min(360,Math.max(112,Math.ceil(is.r*2/(isTouchDevice?.42:.36))));" not in index_html:
        fail("La costa necesita un heightfield más fino para evitar escalones visibles.")
    if "Math.max(512,Math.min(2048,Math.ceil(Math.PI*2*island.r/.30)))" not in index_html:
        fail("Calidad debe mantener segmentos de rompiente de unos 30 cm y Rendimiento una malla ligera.")
    if "(terrainValueNoise(x*.12+17.2,z*.12-8.4)-.5)*.008+Math.sin(x*.17+z*.11)*.0018+(terrainValueNoise(x*.44+3.7,z*.44-8.1)-.5)*.002" not in index_html:
        fail("El perfil costero debe evitar dientes exagerados sin perder las calas naturales.")
    if "beachStateSampler" not in index_html or "float laceNoise=fineFoam*.62+broadFoam*.38" not in index_html or "float foamMask=clamp(foam*lace*broken*foamPulse*shoreFoamStrength" not in index_html:
        fail("La espuma costera debe utilizar detalle de encaje de alta frecuencia en el shader.")
    if "function syncActiveBeachIsland()" not in index_html or "activeBeachIslandIndex=nextIndex;" not in index_html or "syncActiveTidalFoamIsland();" not in index_html:
        fail("La isla activa debe sincronizar el estado de playa y la rompiente de espuma.")
    # buildTidalFoam is the restored moving breaker mesh; its legacy mesh label is retained intentionally.
    if "function buildTidalFoam(" not in index_html or "for(const foam of tidalFoamMeshes)" not in index_html:
        fail("La rompiente costera debe mantener su malla activa y su ciclo de actualización.")
    if "const livingBeachLayers=new Array(land.length)" not in index_html or "land.forEach(buildLivingBeachLayer)" in index_html or "buildCoastalSeabed(is,i);" in index_html:
        fail("Las capas de playa y el fondo submarino no deben reservar mallas/texturas de las trece islas al arrancar.")
    if "function ensureActiveCoastalIslandSystems(index)" not in index_html or "function disposeActiveCoastalIslandSystems(index)" not in index_html or "if(nextIndex>=0)ensureActiveCoastalIslandSystems(nextIndex)" not in index_html or "disposeActiveCoastalIslandSystems(previousIndex)" not in index_html:
        fail("La costa dinámica debe crearse únicamente para la isla ocupada y liberar la anterior al cambiar de isla.")
    if "const nextIndex=activeBeachIslandIndex;" not in index_html or "const waterDepth=water-terrainY,waterContact=smooth01((waterDepth-.002)/.08)" not in index_html or "waveBodyPositions[offset+1]=waterDepth>0?water+.018+lift:terrainY-.045;" not in index_html or "const dryFoamResidue=terrainY<=(Number(ground.position.y)||0)+.42?" not in index_html or "foamTerrainContact" not in index_html:
        fail("La rompiente debe seguir una única isla activa y quedar oculta bajo terreno seco o elevado.")
    if "function coastalWaterHeight(x,z,t=oceanTime)" not in index_html or "meanSeaLevel+.38" not in index_html or "waveBodyMesh.renderingGroupId=0;" not in index_html or "washMesh.hasVertexAlpha=true;washMesh.renderingGroupId=0;" not in index_html:
        fail("La rompiente transparente debe respetar la profundidad del terreno y limitar el run-up a la cota física de la marea.")
    wave_update_body=index_html[index_html.find("function animateWater(dt)"):index_html.find("function rand(a,b)")]
    if "B.VertexData.ComputeNormals(waveBodyPositions,waveBodyIndices,waveBodyNormals)" not in wave_update_body or "if(foam.waveBodyNormalRefreshCounter>=(isTouchDevice?4:2))" not in wave_update_body:
        fail("La normal geométrica de la rompiente debe actualizarse de forma periódica y acotada.")
    if "state.stepCell(cell,coverage,elapsed,BEACH_STATE_DEFAULTS)" not in index_html or "foamValue = Math.max(foamValue, leadingLace)" not in read_text("scripts/nordic/beach-state.js"):
        fail("La espuma de avance y retirada debe pertenecer al mismo estado RGBA costero.")
    shoreline_body = index_html[index_html.find("function shorelineFoamRadius("):index_html.find("const GROUND_PHASE_A_DEFAULTS",index_html.find("function shorelineFoamRadius("))]
    if "const terrainY=renderedTerrainSurfaceAt(x,z);" not in shoreline_body or "return terrainY-coastalWaterHeight(x,z,t);" not in shoreline_body or "for(let step=0;step<5;step++)" not in shoreline_body or "const span=hi-lo,secant=" not in shoreline_body or ".42;" in shoreline_body:
        fail("El cruce agua/arena debe usar el terreno renderizado y un solver secante acotado.")
    if "terrainProfile[col*FOAM_TERRAIN_PROFILE_ROWS+profileRow]=renderedTerrainSurfaceAt(profileX,profileZ)-terrainDeformationAt(index,profileX,profileZ);" not in index_html or "return renderedTerrainSurfaceAt(x,z)-terrainDeformationAt(foam.index,x,z);" not in index_html:
        fail("El perfil de costa cacheado debe conservar la misma interpolación del heightfield renderizado.")
    if "const radius=Number.isFinite(shoreline)?shoreline:island.r*1.09" in index_html:
        fail("La espuma no puede usar el borde exterior de la isla como posición de reserva.")
    if "function terrainDeformationAt(islandIndex,x,z)" not in index_html or "terrainDeformationFields[index]=deformationField;" not in index_html:
        fail("El heightfield no conserva el estado físico de deformación del terreno.")
    if "const deformationField={island:is,index,subdivisions,gridSize," not in index_html:
        fail("El campo de deformación del terreno debe enlazar la isla local sin referencias globales indefinidas.")
    if "const deformationPositions=Float32Array.from(positions),deformationNormals=Float32Array.from(normals);" not in index_html or "positions:deformationPositions,normals:deformationNormals" not in index_html:
        fail("Los buffers editables del heightfield deben ser Float32Array, no arrays JavaScript normales.")
    if "const source=data instanceof Float32Array?data:Float32Array.from(data);" not in index_html or "source.subarray(start,end)" not in index_html:
        fail("La subida parcial de vértices debe tolerar arrays normales y usar subarrays tipados.")
    if "function pressGround(x,z,islandIndex,wet,beach,heading)" not in index_html or "pressGround(x,z,islandIndex,wet,beach,heading)" not in index_html or "toeOffsets=[-.108,-.054,0,.054,.108]" not in index_html:
        fail("Las pisadas no presionan la geometría real del terreno.")
    if "function clamp01(value){return Math.max(0,Math.min(1,Number(value)||0));}" not in index_html or "target=-depth*clamp01(" not in index_html:
        fail("La deformación de pisadas debe disponer de clamp01 en el ámbito global del juego.")
    if "window.NorseCoastalInteraction.waterOpacity(physicalDepth)" not in index_html or "oceanDepthVertexColors[index+3]=Math.max(0,Math.min(1,shallowAlpha*shoreOpacity));" not in index_html:
        fail("El agua somera debe tener opacidad controlada sobre un lecho submarino arenoso independiente.")
    if "const alpha=.985*smooth01(t/.045);colors.push(1,.94,.82,alpha);" not in index_html or "const alpha=.88*edgeFade" in index_html:
        fail("La arena debe mantener continuidad opaca bajo el agua y no revelar el heightfield terrestre por el borde exterior.")
    if "function buildCoastalSeabed(island,index)" not in index_html or "norseSubmergedSandyBottom:true" not in index_html or "coastalSeabedMaterial.bumpTexture=texCoastalSandNormalPbr" not in index_html or "return window.NorseCoastalInteraction.seabedHeight(d,is.r,-2.9);" not in index_html:
        fail("El fondo submarino debe ser una malla de arena independiente con relieve propio.")
    if ("const mountainProfiles=land.map((is,i)=>({x:is.x+(i===0?-25:i===1?15:i===2?-12:i===3?10:0),z:is.z+(i===0?-22:i===1?-10:i===2?8:i===3?15:-4),height:i===0?11.5:(i<4?5.0:3.8),sx:i===0?20.5:Math.max(9,is.r*.38),sz:i===0?27.5:Math.max(10,is.r*.42)}));" not in index_html
            or "const beachShelf=.10+detail*.06;" not in index_html
            or "if(coastDistance<=is.r*.66)return core;" not in index_html
            or "if(coastDistance<=is.r*.84){const t=smooth01((coastDistance/is.r-.66)/.18);" not in index_html
            or "if(coastDistance<=is.r*.94)return beachShelf;" not in index_html
            or "coastDistance/is.r-.94)/.035" not in index_html
            or "coastDistance/is.r-.975)/.115" not in index_html):
        fail("La playa debe conservar una plataforma arenosa casi plana y una transición continua desde la hierba hasta el fondo, sin añadir mallas ni pasadas de renderizado.")
    if "window.NorseCoastalInteraction.filmSurfaceHeight(terrainY,water,filmWave)" not in index_html or "washFilmCoverage[vertex]=window.NorseCoastalInteraction.filmCoverage(washFractions[row],washPattern[vertex])" not in index_html or "washMaterial.bumpTexture=M.water.bumpTexture||albedoNormalWater" not in index_html:
        fail("La lámina de agua debe ser una superficie independiente, animada y con normales/reflejos.")
    if "const filmAlpha=filmCoverage*(.22+.40*breakStrength)*flowPulse*filmStrength*shallowWashContact;" not in index_html or "const shallowWashContact=smooth01((waterDepth+.12)/.12)*(1-smooth01((waterDepth-.24)/.28));" not in index_html or "const lace=.30+.70*smooth01((foamPattern[vertex]-.20)/.40);" not in index_html or "const exposedSandContact=1-smooth01((waterDepth+.018)/.12);" not in index_html or "foamBreakStrength*.92" not in index_html or "material.bumpTexture=M.water.bumpTexture||albedoNormalWater;" not in index_html or "data.uvs=foamUvs;" not in index_html or "washUvs[uv]=x/24+.5;washUvs[uv+1]=z/24+.5;" not in index_html or "colors,foamPattern,angleValues,angleCos,angleSin,index,waveBodyMesh" not in index_html or "VolumetricShoreBreaker_" not in index_html or "const lift=(.025+.22*crest+.065*rearShoulder)" not in index_html or "const breakerTravel=.24*Math.sin(oceanTime*1.08" not in index_html or "waveBodyMesh.updateVerticesData(B.VertexBuffer.NormalKind,waveBodyNormals,false,false)" not in index_html or ("const completedFoam={mesh,positions,foamUvs,colors,foamPattern" not in index_html or "closeTidalFoamPolarSeam(completedFoam)" not in index_html or "tidalFoamMeshes.push(completedFoam)" not in index_html or "closeTidalFoamPolarSeam(foam)" not in index_html) or "coastalSeabedMaterial.environmentIntensity=.18;" not in index_html or "function sampleRadialProfile(offsets,values,target)" not in index_html or "waveBodyTerrainSamples[waveRow]=terrainY;waveBodyWaterSamples[waveRow]=water;" not in index_html or "const terrainY=sampleRadialProfile(waveBodyOffsets,waveBodyTerrainSamples,profileOffset)" not in index_html or "foamPattern[vertex]=" in index_html[index_html.find("function animateWater(dt)"):index_html.find("function rand(a,b)")] or "washMesh.updateVerticesData(B.VertexBuffer.UVKind,washUvs,false,false)" in index_html[index_html.find("function animateWater(dt)"):index_html.find("function rand(a,b)")] or "foam.mesh.updateVerticesData(B.VertexBuffer.UVKind,foamUvs,false,false)" in index_html[index_html.find("function animateWater(dt)"):index_html.find("function rand(a,b)")] or "const dryFoamResidue=terrainY<=(Number(ground.position.y)||0)+.42?" not in index_html:
        fail("La rompiente debe conservar volumen y textura sin recalcular normales completas ni mostrar geometría sobre la tierra.")
    if "retreatResidue=new Float32Array(segments+1),backwashVelocity=new Float32Array(segments+1)" not in index_html or "const measuredBackwashVelocity=Number.isFinite(previousShore)?retreat/Math.max(.001,foamElapsed):0" not in index_html or "const shorelineBandFade=smooth01((radialOffsetFromShore+1.50)/.18)*(1-smooth01((radialOffsetFromShore-.58)/.22))" not in index_html or "physicalBackwashVelocity:{implemented:true,unit:'m/s'" not in index_html:
        fail("La espuma debe mantenerse en la banda de costa y medir/usar la velocidad real de retroceso en m/s.")
    if "M.water.needDepthPrePass=false;M.water.disableDepthWrite=true;" not in index_html or "washMaterial.emissiveColor=new B.Color3(0,0,0);" not in index_html or "washData.uvs=washUvs;" not in index_html or "washMesh.updateVerticesData(B.VertexBuffer.UVKind,washUvs,false,false);" in index_html[index_html.find("function animateWater(dt)"):index_html.find("function rand(a,b)")]:
        fail("El agua transparente no debe escribir profundidad opaca ni generar bandas; la lámina debe reutilizar normales con UV mundiales.")
    if "mesh.receiveShadows=false;mesh.castShadows=false;mesh.hasVertexAlpha=true;" not in index_html or "shore.receiveShadows=false;shore.castShadows=false;" not in index_html:
        fail("Las capas auxiliares de costa no deben proyectar ni recibir sombras duras en forma de franjas.")
    if ("applyTexture(M.water,texWater,17.5);" not in index_html or "oceanWaveNormal.uScale=8.25;oceanWaveNormal.vScale=11.4;" not in index_html or "oceanWaveNormal.level=.48;" not in index_html or "tertiaryU=3*warpU-2*warpW" not in index_html or "return primary*.66+secondary*.22+tertiary*.12" not in index_html or "crossCrestLift:.072" not in index_html or "shortCrestLift:.044" not in index_html):
        fail("El mar debe mantener normales direccionales de varias escalas, crestas de volumen y microondulación visible desde la cámara del jugador.")
    if "M.water.specularColor=reducedWaterProfile?new B.Color3(.24,.34,.38):new B.Color3(.70,.82,.88);" not in index_html or "M.water.specularPower=reducedWaterProfile?34:52;" not in index_html or "M.water.diffuseFresnelParameters.power=2.3;" not in index_html or "M.water.reflectionTexture.level=.78;" not in index_html:
        fail("El material de agua en Calidad debe conservar reflejos rasantes legibles sin añadir pasadas de renderizado.")
    if "float sheetFront=" in index_html or "color=mix(color,whitewater,swashMask*.56)" in index_html or "shoreSheetStrength" in index_html:
        fail("El avance del agua no puede simularse pintando el suelo de la playa.")
    if "function clamp01(value)" in index_html and index_html.find("updateOceanDepthGradient();",index_html.find("function smooth01")) < index_html.find("const terrainHashCache="):
        fail("El mapa de profundidad no puede inicializarse antes de las funciones y datos del terreno.")
    if "mediumGrain=noise21(worldXZ*2.15" not in index_html or "microGrain=noise21(worldXZ*17.5" not in index_html:
        fail("La arena debe conservar variación de grano a tres escalas en coordenadas mundiales.")
    if "function relaxGround(dt)" not in index_html or "relaxGround(relaxStep);" not in index_html:
        fail("El terreno deformado no recupera su forma gradualmente.")
    if "GroundDynamics.update(dt,audioPos.x,audioPos.z,playerStepDistance,yaw,running&&stamina>0,onShip,playerAirborne);" not in index_html:
        fail("La dinámica del suelo no recibe los pasos reales del jugador.")
    if "norseDeformableGround:true" not in index_html or "updateDeformedNormals(field,changed)" not in index_html:
        fail("El heightfield no actualiza los normales al deformarse.")
    shoreline_start = index_html.find("function shorelineFoamRadius(")
    shoreline_end = index_html.find("const GROUND_PHASE_A_DEFAULTS", shoreline_start)
    shoreline_body = index_html[shoreline_start:shoreline_end]
    if shoreline_start < 0 or shoreline_end <= shoreline_start or "const terrainY=renderedTerrainSurfaceAt(x,z);" not in shoreline_body or "return terrainY-coastalWaterHeight(x,z,t);" not in shoreline_body or "surfaceLimitSq=(island.r*1.09)**2" in shoreline_body or ".42;" in shoreline_body:
        fail("La espuma de orilla debe cruzar el heightfield renderizado y mantener el límite de tierra firme.")
    if "class NordicWaterGpuPlugin extends B.MaterialPluginBase" not in index_html or "CUSTOM_VERTEX_UPDATE_POSITION" not in index_html or "CUSTOM_VERTEX_UPDATE_NORMAL" not in index_html or "analyticGameplaySampler:'waterHeight'" not in index_html or "cpuMeshVertexEvaluations:0" not in index_html:
        fail("El oleaje debe conservar las mismas ondas en GPU y mantener waterHeight como referencia analítica de costa y flotación.")
    if "const FOOTPRINT_ATLAS_SIZE=512,FOOTPRINT_WORLD_SIZE=16;" not in index_html or "createFootprintAtlas({size:FOOTPRINT_ATLAS_SIZE,worldSize:FOOTPRINT_WORLD_SIZE})" not in index_html or "NorseMovingFootprints" not in index_html:
        fail("Las huellas deben usar un atlas cartesiano móvil de 16x16m a 512x512.")
    if "footprintAtlas.stamp(x,z,heading,strength,currentTick)" not in index_html or "footprintAtlas.recenter(x,z)" not in index_html:
        fail("Las pisadas deben marcarse en coordenadas mundiales y seguir al jugador.")
    if "const wrap = value => ((value % size) + size) % size;" not in read_text("scripts/nordic/beach-state.js") or "ringOffsetX = wrap(ringOffsetX + shiftX)" not in read_text("scripts/nordic/beach-state.js"):
        fail("El atlas de huellas debe desplazarse mediante direccionamiento toroidal sin copiar su buffer.")
    if "footprintMaterial.setFloat('footprintTick'" not in index_html or "if(footprintAtlasDirty&&footprintAtlasClock>=1/12)uploadFootprintAtlas();" not in index_html:
        fail("La textura de huellas debe actualizarse por eventos y no cada fotograma.")
    if "footprintMaterial.setVector2('footprintUvOffset',footprintUvOffset)" not in index_html or "fract(vUV+footprintUvOffset)" not in index_html:
        fail("El shader de huellas debe muestrear el atlas toroidal con el offset de anillo.")
    if "transition.flooded" not in index_html or "footprintAtlas.eraseRect(x,z" not in index_html:
        fail("El agua costera debe borrar las huellas de las celdas que acaba de inundar.")
    if "NorseBootImprintBatch" in index_html or "imprintPositionBuffer" in index_html:
        fail("No debe permanecer el antiguo lote de decals polares de huellas.")
    if "GroundSplashParticleBatch" not in index_html or "thinInstanceSetBuffer('color',grainColors,4,true)" not in index_html or "grainMesh.thinInstanceBufferUpdated('matrix')" not in index_html:
        fail("Las salpicaduras deben utilizar el pool de partículas instanciadas.")
    if "const count=wet?(running?8:6):(running?6:4)" not in index_html or "particles[particleCursor++%maxParticles]" not in index_html:
        fail("La emisión de arena/agua debe mantener partículas reutilizables y visibles.")
    if "function footstepShorelineRadius(island,angle,t=oceanTime)" not in index_html or "for(let step=0;step<13;step++)" not in index_html or "return ground-waterHeight(x,z,t);" not in index_html:
        fail("Las pisadas deben usar el cruce real y sin recorte del oleaje, con el solucionador de costa original.")
    if "function footstepIslandIndex(x,z)" not in index_html or "const islandIndex=footstepIslandIndex(x,z)" not in index_html or "ratio<=1.09&&ratio<nearestRatio" not in index_html:
        fail("Las pisadas de costa deben poder resolverse en la franja intermareal hasta 1.09R, sin reutilizar el límite de huellas.")
    if "const ratio=d/island.r,beach=ratio>.748&&ratio<1.09;" not in index_html or "if(ratio<=.975){pressGround" not in index_html:
        fail("La detección de salpicaduras debe cubrir la arena mojada y el borde de agua sin deformar el fondo submarino.")
    if "const shoreRadius=beach?footstepShorelineRadius(island,Math.atan2(dz,dx),oceanTime):null;" not in index_html or "Number.isFinite(shoreRadius)&&shoreDistance<2.6" not in index_html or "waterHeight(x,z,oceanTime)>groundY-.48" not in index_html or "wetness>.035" not in index_html:
        fail("Las salpicaduras deben reconocer la franja de arena mojada y el contacto próximo al oleaje.")
    if "waterParticlesEmitted+=count" not in index_html or "footstepOutsideLand,beachSteps,footstepsWaterSide,wetSteps,shorelineSolveMisses,waterParticlesEmitted" not in index_html:
        fail("El diagnóstico debe distinguir pisadas descartadas, pasos de playa, borde de agua, pisadas húmedas y partículas de agua emitidas.")
    if "groundDynamics:GroundDynamics.counts()" not in index_html or "setInterval(refreshDiagnostics,1000)" not in index_html:
        fail("El panel debe refrescar y exponer los contadores de pisadas y partículas durante la prueba real.")
    if "GroundSplashParticleBatch" not in index_html or "mesh.alwaysSelectAsActiveMesh=true" not in index_html or "spatialEffectMotionPattern=/^(?:GroundSplashParticleBatch|" not in index_html:
        fail("El lote instanciado de salpicaduras debe permanecer dinámico y no ser descartado por el frustum de su malla base.")
    if "grainMaterial.diffuseTexture=null" not in index_html or "particle.size=wet?rand(.12,.18)" not in index_html or "particle.life=particle.maxLife=wet?rand(.72,1.02)" not in index_html or "particle.r=wet?.72:.78;particle.g=wet?.94:.61;particle.b=wet?1:.40;particle.a=wet?.98:.82;" not in index_html:
        fail("Las gotas de agua deben ser suficientemente grandes y contrastadas sobre la textura marina.")
    if "RENDIMIENTO: '+(assessment.bottleneckHint" not in index_html or "runtime.gpuRenderer" not in index_html or "runtime.renderDpr" not in index_html:
        fail("El panel de costa debe mostrar la hipótesis de cuello de botella y el perfil real de renderizado.")
    if "function getGroundDebugDrawer()" not in index_html or "id='groundDebugDrawer'" not in index_html or "max-height:min(34dvh,360px)" not in index_html or "overflow-y:auto" not in index_html:
        fail("Los diagnósticos deben compartir un único cajón móvil de altura limitada y desplazamiento interno.")
    if "if(panel.id==='grassDebugPanel')" not in index_html or "section.appendChild(summary);section.appendChild(panel)" not in index_html:
        fail("El informe secundario de vegetación debe permanecer plegado hasta que el usuario lo abra.")
    if "getGroundDebugDrawer().style.display=open?'block':'none'" not in index_html or "id='groundDebugToggle'" not in index_html or "aria-expanded" not in index_html:
        fail("El control DIAG debe abrir y cerrar el cajón único sin reiniciar la partida.")
    if "TIDAL_FOAM_WORK_SLICE_MS=isTouchDevice?1.35:2.0" not in index_html or "foam._norseUpdateColumn" not in index_html or "if(foamWorkComplete){tidalFoamWorkPending=false;tidalFoamWorkElapsed=0;}" not in index_html:
        fail("La rompiente de resolución completa debe repartirse en fragmentos acotados sin perder columnas ni buffers.")
    if "return {update,reset,cancelBeachWorkForIsland:index=>" not in index_html or "GroundDynamics.cancelBeachWorkForIsland(previousIndex);" not in index_html or "if(beachWorkLayer&&beachWorkLayer.index===previousIndex)" in index_html:
        fail("La cancelación del trabajo costero debe permanecer dentro de GroundDynamics y no acceder a sus variables privadas desde el exterior.")
    if "const groundRecoveryRetryState=new WeakMap()" not in index_html or "GROUND_RECOVERY_RETRY_MS=900" not in index_html or "candidates.sort((a,b)=>a.score-b.score)" not in index_html or "groundRecovery:{...groundRecoveryDiagnostics" not in index_html:
        fail("La recuperación de terreno debe evitar búsquedas repetidas por fotograma, elegir el aterrizaje válido más cercano y registrar su coste.")
    if "function scheduleBeachWorkChunk(){if(beachWorkScheduled||!beachWorkLayer)return;beachWorkScheduled=true;}" not in index_html or "if(beachWorkScheduled)processBeachWorkChunk();" not in index_html:
        fail("La simulación de playa debe compartir el bucle principal, sin competir con un segundo requestAnimationFrame.")
    if "lastStepX=x;lastStepZ=z;hasLastStepPosition=true" not in index_html or "stepX=lastStepX+segmentX*t,stepZ=lastStepZ+segmentZ*t" not in index_html:
        fail("Cada pisada debe interpolarse en su posición real a lo largo del desplazamiento, sin apilar varias huellas al final del fotograma.")
    if "segmentLength>Math.max(4,distance*2+1)" not in index_html or "hasLastStepPosition=false" not in index_html:
        fail("Los saltos de posición, teletransportes y estados a bordo/en el aire deben reiniciar el trazado de huellas.")
    if "pendingStepDistance:Number(stepDistance.toFixed(3))" not in index_html or "footstepsEmitted" not in index_html:
        fail("El diagnóstico debe exponer la distancia pendiente y el contador de huellas emitidas.")
    if "source.fire&&source.extinguished" not in index_html or "flame.hearth=hearth" not in index_html:
        fail("Las hogueras inundadas no apagan sus llamas y humo.")
    if "parts.root.getAbsolutePosition().y" not in index_html or "rootWorldY-bounds.min.y+.008" not in index_html:
        fail("Los guerreros montados no se alinean usando coordenadas mundiales.")
    if "mount.position=v(side*.66,.967,1.65-i*2.25);" not in index_html:
        fail("La tripulación enemiga no está montada a la altura superior de la cubierta.")
    if "const starterCampX=-40.0,starterCampZ=15.5" not in index_html:
        fail("El campamento inicial sigue en la franja de rompiente.")
    if "guard.parts.realHuman?.role ? .972 : .995" not in index_html:
        fail("Los guardias del drakkar no ajustan la altura según el rig GLB.")
    if f"<title>EL SIN NOMBRE · Capítulo I: Un hombre sin tierra · {EXPECTED_VERSION}</title>" not in index_html:
        fail("El título de la página no coincide con la versión publicada.")
    if "IslandGarrisonStoneFoot_" not in index_html or "IslandGarrisonSupplyCrate_" not in index_html or "outpostRoot" not in index_html:
        fail("Las nueve guarniciones exteriores deben conservar su base de piedra y caja de suministros.")
    if "for(let islandIndex=4;islandIndex<land.length;islandIndex++)makeIslandGarrison(islandIndex);" not in index_html or "islandGarrison:true" not in index_html:
        fail("Las nueve islas restantes deben tener un puesto conquistable con defensor y estandarte.")
    if "const discoveredIslands=land.map((_,index)=>index===0);" not in index_html or "discoveredIslands:discoveredIslands.slice()" not in index_html:
        fail("El descubrimiento de cada isla debe persistir en el guardado.")
    if "captured+'/'+land.length" not in index_html or "claimed>=land.length" not in index_html:
        fail("La conquista debe medir las trece islas y no las cuatro aldeas antiguas.")
    if '<b id="captured">0/13</b>' not in index_html or '<b id="captured">0/4</b>' in index_html:
        fail("El HUD inicial debe mostrar 0/13 desde el primer fotograma.")
    if "function updateIslandInvasion(dt)" not in index_html or "updateIslandInvasion(dt);" not in index_html or "islandInvasion:snapshotIslandInvasion()" not in index_html or "restoreIslandInvasion(d.islandInvasion)" not in index_html or "invasionDisembark(raider,invasionTarget)" not in index_html:
        fail("La defensa naval debe estar conectada al bucle, al desembarco y al guardado.")
    if "float humidity=clamp(max(wet*.82,wetEdge*.86)*wetSandStrength,0.0,.90)" not in index_html or "vec3 wetColor=dryColor*vec3(.76,.78,.79)" not in index_html or "color=mix(color,wrackTint,wrackZone*wrackFragments*.045)" not in index_html:
        fail("La arena húmeda debe quedar más oscura y neutra-fría; los restos de arribazón no pueden formar una banda oscura.")
    if ("washMaterial.emissiveColor=new B.Color3(0,0,0)" not in index_html
            or "const alpha=Math.min(.80,filmAlpha+whitewater*.76+trailingFoam*.70);" not in index_html
            or "washLeadingCellular[vertex]=Math.exp(-Math.pow((washFractions[row]-.16)/.14,2))*(.22+.78*cellular);" not in index_html
            or "const foamWaterDepth=water-terrainY,foamSubmerged=smooth01((foamWaterDepth-.004)/.065),foamShoreContact=smooth01((foamWaterDepth+.18)/.12)*(1-smooth01((foamWaterDepth-.18)/.18));" not in index_html
            or "const foamTerrainContact=Math.max(foamSubmerged,foamShoreContact,dryFoamResidue);" not in index_html
            or "const whitewater=breakStrength*leadingCellular*.92*shallowWashContact;" not in index_html
            or "const trailingFoam=residual*washTrailingProfile[vertex]*(.18+.30*backwashStrength)*exposedSandContact;" not in index_html
            or "const cellular=Math.pow(smooth01((washPattern[vertex]-.34)/.54),2.0)" not in index_html
            or "const crossBreakerPhase=(foamWaveX*.31-foamWaveZ)*.041+oceanTime*.79+angle*1.2;" not in index_html
            or "const foamWaveCrest=smooth01(primaryBreakerCrest*.78+crossBreakerCrest*.22);" not in index_html):
        fail("La lámina debe ser neutra, con espuma fragmentada, resaca persistente y cresta multidireccional.")
    if "const runup=.28+.82*Math.pow(waveCrest,1.15)" not in index_html:
        fail("La lámina de espuma debe conservar una anchura de run-up contenida.")
    if "navalDefensePhaseUnlocked" not in index_html or "villages.every(entry=>entry.claimed)&&discoveredIslands.every(Boolean)" not in index_html:
        fail("El hito de defensa naval solo se desbloquea al explorar y conquistar todo el archipiélago.")
    if "if(vl.islandGarrison)return;" not in index_html:
        fail("Los puestos insulares no deben añadir civiles de relleno y exceder el presupuesto móvil.")
    if "new URLSearchParams(location.search).get('guest')==='1'" not in index_html:
        fail("La vista de prueba debe admitir el parámetro ?guest=1.")
    if "el-sin-nombre-campaign-guest-v8" not in index_html or "el-sin-nombre-campaign-v1" not in index_html:
        fail("La prueba de invitado debe usar una clave independiente y preservar la clave real de campaña.")
    if "const PLAYER_IDENTITY_KEY='el-sin-nombre-identity-'+(SHARE_NEW_GAME?'guest-v8':'main-v1');" not in index_html:
        fail("La identidad de invitado debe permanecer aislada de la identidad de la campaña real.")
    if "function buildShoreFoam(" in index_html or "const shorelineWaves=[]" in index_html:
        fail("El helper buildShoreFoam sin uso debe desaparecer únicamente en el último hito.")
    scene_readiness_start = runtime_source.find("const waitForInitialViewReadiness=async()=>{")
    scene_readiness_end = runtime_source.find("const sceneReadyTasks=[waitForInitialViewReadiness()];", scene_readiness_start)
    scene_readiness_body = runtime_source[scene_readiness_start:scene_readiness_end] if scene_readiness_start >= 0 and scene_readiness_end > scene_readiness_start else ""
    if (not scene_readiness_body or
        "while(performance.now()-started<600000)" not in scene_readiness_body or
        "mesh.isReady(true)" not in scene_readiness_body or
        "stableReadySamples" not in scene_readiness_body or
        "readinessSampleIntervalMs:500" not in scene_readiness_body or
        "startupCriticalMeshes.length" not in scene_readiness_body or
        "for(let index=0;index<startupCriticalMeshes.length;index++)" not in scene_readiness_body or
        "checkedStartupMeshes:checkedMeshes" not in scene_readiness_body or
        "scope:'active island and initial camera view'" not in scene_readiness_body or
        "activeData[index]" in scene_readiness_body or
        "sceneReadyTimeout" in scene_readiness_body or
        "requestAnimationFrame(()=>requestAnimationFrame(resolve))" in scene_readiness_body):
        fail("La preparación debe comprobar en muestras estables las mallas de la isla activa y de la vista inicial antes de mostrar el selector.");
    if "const grassStartupSliceBudgetMs=isConstrainedMobile?8:12;" not in index_html or "const grassBuildSliceBudgetMs=staging?(isTouchDevice?3.5:6):grassStartupSliceBudgetMs;" not in index_html or "await yieldGrassStartupIfNeeded(islandIndex,placed,want);" not in index_html:
        fail("La generación de vegetación debe ceder el control según tiempo real de CPU.")
    if "const occupiedGridCells=new Uint8Array(gridSide*gridSide)" not in index_html or "const terrainHashCache=new Map()," not in index_html:
        fail("La generación del terreno y la hierba debe reutilizar buffers compactos y hashes deterministas.")
    if "await ensureIslandTerrain(initialTerrainIslandIndex)" not in index_html or "createIslandTerrain(is,i);" in index_html or "releaseDistantIslandTerrain(focus)" not in index_html or "scheduleIslandContentStreaming(nextIndex)" not in index_html or "await plantForestForIsland(initialForestIslandIndex,true)" not in index_html:
        fail("El mundo debe construir el terreno y el bosque completos de la isla inicial, transmitir las islas cercanas y liberar el terreno lejano sin precargar las 13 islas.")
    if "const initialGrassIslandIndex=landIslandIndex(player.root.position.x,player.root.position.z);" not in index_html or "await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);" not in index_html or "async function createRealGrass(onlyIslandIndex=null,focusX=null,focusZ=null,staging=false)" not in index_html or "if(onlyIslandIndex!==null&&islandIndex!==onlyIslandIndex)continue;" not in index_html or "const centerX=island.x,centerZ=island.z" not in index_html or "const radius=safeLandRadius;" not in index_html or "const areaFraction=1;" not in index_html or "qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)" not in index_html or "window.__ELSN_GRASS_WIND__" not in index_html or "mode:'gpu-vertex-displacement'" not in index_html or "class NordicGrassWindPlugin" not in index_html or "grassInitialIslandComplete:grassDebugIslandStats.some" not in index_html or "grassCoverageMode:'full-usable-island'" not in index_html:
        fail("La isla inicial debe recibir cobertura completa de hierba dentro del terreno seguro, mantener densidad/viento y transmitir las demás islas por proximidad.")
    grass_update_start=index_html.index("function updateActiveIslandGrass(dt){")
    grass_update_end=index_html.index("spawnNaturalVegetationAndFauna(initialTerrainIslandIndex);",grass_update_start)
    grass_update_body=index_html[grass_update_start:grass_update_end]
    if "async function streamActiveIslandGrass(index,focusX,focusZ,force=false)" not in index_html or "streamActiveIslandGrass(" not in grass_update_body or "if(!sameIsland&&!grassStreamPromise)" not in grass_update_body or "if(sameIsland&&!force)" not in index_html or "if(!force&&qualityGrassBatchesByIsland.has(index))" not in index_html or "if(islandIndex!==grassStreamActiveIslandIndex)await streamActiveIslandGrass(islandIndex,island.x,island.z);" not in index_html or "qualityGrassBatchesByIsland.get(visibleGrassIslandIndex)" not in grass_update_body or "residentIslandCount:typeof qualityGrassBatchesByIsland!=='undefined'?qualityGrassBatchesByIsland.size:0" not in index_html or "grassStream:{activeIslandIndex:grassStreamActiveIslandIndex,pending:!!grassStreamPromise,builds:grassStreamBuildCount,sameIslandSkips:grassSameIslandSkipCount}" not in index_html or "activeBeachIslandNearestRatioSquared<=grassIslandLimitSquared?activeBeachIslandNearestIndex:-1;" not in index_html:
        fail("La patrulla debe verificar y alternar la visibilidad de las 13 islas residentes sin reconstruir su hierba.")
    grass_placement_start=index_html.find("function grassPlacementBlocked(x,z){")
    grass_placement_end=index_html.find("for(let islandIndex=0;islandIndex<land.length;islandIndex++){",grass_placement_start)
    grass_placement_body=index_html[grass_placement_start:grass_placement_end] if grass_placement_start>=0 and grass_placement_end>grass_placement_start else ""
    if "addGrassPlacement('trail',segment," not in index_html or "addGrassPlacement('settlement',point," not in index_html or "entry.kind==='trail'" not in grass_placement_body or "entry.kind==='settlement'" not in grass_placement_body or "isVegetationTrailClearance(x,z,1.35)" in grass_placement_body or "settlements.some(" in grass_placement_body:
        fail("La colocación de hierba debe resolver senderos y asentamientos mediante la rejilla espacial, no con recorridos completos por candidato.")
    grass_ground_start=index_html.find("const grassGroundSample=(x,z)=>{")
    grass_ground_end=index_html.find("const tryPlaceGrass=",grass_ground_start)
    grass_ground_body=index_html[grass_ground_start:grass_ground_end] if grass_ground_start>=0 and grass_ground_end>grass_ground_start else ""
    if "slopeX*slopeX+slopeZ*slopeZ>.82*.82" not in grass_ground_body or "surfaceSlopeX*surfaceSlopeX+surfaceSlopeZ*surfaceSlopeZ>.82*.82" not in grass_ground_body or "Math.hypot(" in grass_ground_body or "Math.hypot(" in grass_placement_body:
        fail("La aceptación de hierba debe comprobar pendiente y radios mediante distancias al cuadrado, sin raíces repetidas.")
    if "leavesPerClump=isPerformanceMode?8:12" not in index_html or "const show=batch.islandIndex===visibleGrassIslandIndex;" not in index_html or "const chunkSize=32,grassBatches=new Map();" not in index_html or "const centerX=island.x,centerZ=island.z" not in index_html or "const radius=safeLandRadius;" not in index_html or "const areaFraction=1;" not in index_html:
        fail("La hierba debe conservar 12 hojas por mata, lotes, densidad por superficie y cobertura de toda la zona segura en la isla activa.")
    if "await createRealGrass(initialGrassIslandIndex,grassStreamCenterX,grassStreamCenterZ);" not in index_html or "recordStartupTask('Hierba 3D de isla inicial'" not in index_html or "await playerHumanLoadPromise;" not in index_html:
        fail("El parche de hierba de la isla inicial y los GLB iniciales deben estar listos antes de entrar.")
    if "publishStartupAudioReadiness" not in index_html or "audioRequiredForEntry:false" not in index_html or "startupAudioPreload.then(async result=>" not in index_html or "startupMusicPreload.then(outcome=>" not in index_html:
        fail("Los efectos y bandas sonoras deben seguir precargándose en segundo plano, sin bloquear la entrada.")
    if "antialias:activeGraphicsProfile!=='performance'" not in index_html or "(isTouchDevice?2048:" not in index_html:
        fail("El perfil de calidad en iPhone debe conservar antialiasing y sombras de alta resolución.")
    if "const leavesPerClump=isPerformanceMode?8:12;" not in index_html or "gm.twoSidedLighting=true;" not in index_html:
        fail("Los penachos o su iluminación de doble cara están incompletos.")
    if "isUltraLowEndMobile?.52:(isGalaxyA12NachoPerformance?.54:(isGalaxyA12LowEndMobile?.58:" not in index_html or "performanceDensity=isConstrainedMobile?(isUltraLowEndMobile?.22:(isGalaxyA12NachoPerformance?.18:.26))" not in index_html:
        fail("El perfil A10/A12 Nacho no conserva el presupuesto específico de resolución y vegetación.")
    if "const isGalaxyA12NachoPerformance=!!(isPerformanceMode&&isTouchDevice&&(galaxyA12NachoHardwareMatch||galaxyA12NachoGpuMatch));" not in index_html:
        fail("El Galaxy A12 Nacho SM-A127 / Exynos 850 no tiene un perfil de Rendimiento específico.")
    if "ultraLowEndIslandStreaming=!!(isPerformanceMode&&(isUltraLowEndMobile||isGalaxyA12NachoPerformance))" not in index_html:
        fail("El Galaxy A12 Nacho no activa el streaming visual de la isla ocupada.")
    if "isGalaxyA12NachoPerformance?32:" not in index_html or "WATER_DETAIL_RADIUS=isPerformanceMode?(isConstrainedMobile?90:" not in index_html or "uniform float norseWaterDetailRadius" not in index_html:
        fail("El perfil A12 Nacho debe conservar su malla de 32 subdivisiones y limitar el detalle próximo del shader GPU.")
    if "shadowGen=(!isConstrainedMobile||isUltraLowEndMobile||isGalaxyA12LowEndMobile)" not in index_html or "const enterRadius=isConstrainedMobile?58:175" not in index_html:
        fail("El perfil A10/A12 no activa sombras dinámicas acotadas por distancia.")
    if "function getInitialNpcVisualBudget()" not in index_html or "return isTouchDevice||isUltraLowEndMobile||isGalaxyA12LowEndMobile||isGalaxyA12NachoPerformance?1:3;" not in index_html or "const initialNpcBudget=getInitialNpcVisualBudget();" not in index_html or "const warriorPartsToLoad=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);" not in index_html or "const civilianPartsToLoad=humanCivilianParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex).slice(0,initialNpcBudget);" not in index_html or "const requiredWarriors=humanEnemyParts.filter(p=>p.root&&landIslandIndex(p.root.position.x,p.root.position.z)===initialTerrainIslandIndex&&/^VillageGuard/.test(String(p.name||''))).slice(0,initialNpcBudget);" not in index_html or "const requiredReady=loadedWarriors===warriorTotal&&loadedCivilians===civilianTotal" not in index_html or "window.__ELSN_DEFERRED_WARRIOR_PARTS__=deferredWarriors;" not in index_html or "function scheduleNearbyNpcVisualUpgrades(delayMs=0)" not in index_html:
        fail("El arranque debe montar un grupo pequeño de NPC de la isla inicial y completar los cercanos progresivamente.")
    if "const candidateGridFactor=hasCentralSettlement?2.40:2.50;" not in index_html or "const gridSide=Math.ceil(Math.sqrt(want*candidateGridFactor)),cellSize=(radius*2)/gridSide;" not in index_html or "const minSpacing=hasCentralSettlement?spacingReferenceCellSize*.24:cellSize*.30;" not in index_html or "const minSpacingSq=minSpacing*minSpacing;" not in index_html:
        fail("La distribución debe conservar la separación física y adaptar la cuadrícula a islas con asentamientos.")
    settlement_grass_markers = (
        "const hasCentralSettlement=settlements.some(point=>Math.hypot(point[0]-island.x,point[1]-island.z)<=island.r*.15);",
        "const safeLandRadius=island.r*(hasCentralSettlement?.88:.70);",
        "const candidateGridFactor=hasCentralSettlement?2.40:2.50;",
        "const spacingReferenceCellSize=(radius*2)/Math.ceil(Math.sqrt(want*1.60));",
        "const minSpacing=hasCentralSettlement?spacingReferenceCellSize*.24:cellSize*.30;",
        "const minSpacingSq=minSpacing*minSpacing;",
        "const attemptLimit=want*(hasCentralSettlement?16:8);",
        "attemptsExhausted:tries>=attemptLimit&&placed<want",
        "highHeadroomQualityMobile?22:48",
        "highHeadroomQualityMobile?64:136",
    )
    missing_settlement_grass = [marker for marker in settlement_grass_markers if marker not in index_html]
    if missing_settlement_grass:
        fail("La hierba de islas con asentamientos debe conservar radio seguro ampliado, separación física, presupuesto de intentos y LOD flagship: " + ", ".join(missing_settlement_grass))
    if "const grids=[grid(4,4),grid(10,10),grid(24,24),grid(60,60),grid(144,144),grid(288,288)];" not in index_html:
        fail("El suelo no utiliza escalas orgánicas de textura.")
    if "for(let i=0;i<8200;i++)" not in index_html or "terrainPBR.bumpTexture.level=GROUND_PHASE_A_DEFAULTS.relief;" not in index_html:
        fail("Falta el detalle fino de suelo o su relieve PBR.")
    if "for(const sample of candidateCells)" not in index_html or "if(occupiedGridCells[sample])continue;" not in index_html or "for(let attempt=0;attempt<4&&placed<want;attempt++)" not in index_html:
        fail("La distribución no rellena las celdas vacías con el buffer tipado y el segundo barrido.")
    if "function createShrub(" in index_html or "IslandShrubBatch_" in index_html or "NorseShrubsIsland_" in index_html:
        fail("Siguen presentes los arbustos decorativos low-poly aislados.")
    trail_clearance_original = "if(dx*dx+dz*dz<ref.limitSquared)return true;" in index_html
    trail_clearance_instrumented = (
        "if(dx*dx+dz*dz<ref.limitSquared){" in index_html
        and "activeGrassPlacementRejects.trailClearance++" in index_html
        and "return true;" in index_html
    )
    if "vegetationTrailPaths.push(" not in index_html or "const grassPlacementCellSize=12,grassPlacementGrid=new Map();" not in index_html or "const limit=path.width*.5+1.35,limitSquared=limit*limit;" not in index_html or "addGrassPlacement('trail',segment," not in index_html or not (trail_clearance_original or trail_clearance_instrumented) or "if(grassPlacementBlocked(x,z))return false;" not in index_html:
        fail("La hierba debe conservar el margen de 1,35 m de los caminos y registrar rechazos sin alterar el despeje.")
    if "function createNaturalShrub(" not in index_html or "function spawnNaturalVegetationAndFauna(onlyIslandIndex=null)" not in index_html:
        fail("Falta la vegetación natural de sotobosque.")
    if "function loadWildlifeModels()" not in index_html or "function updateWildlife(dt)" not in index_html or "updateWildlife(dt);" not in index_html:
        fail("Falta el cargador y el controlador de la fauna salvaje rigged.")
    if "function createWildlifeAnimal(" in index_html or "FaunaTorso" in index_html or "BoarSnout" in index_html:
        fail("Siguen presentes los animales provisionales construidos con primitivas.")
    if "function loadWildlifeModels()" not in index_html or "function playWildlifeAnimation(" not in index_html or "ImportMeshAsync(" not in index_html or "numBoneInfluencers>0" not in index_html or "Deer.glb" not in index_html or "Stag.glb" not in index_html or "Wolf.glb" not in index_html:
        fail("Falta la importación GLB con esqueleto de ciervo, venado y lobo.")
    if "const animalCount=idx===0?3:0;" not in index_html:
        fail("Los tres animales terrestres deben estar presentes en ambos perfiles; Rendimiento debe conservar su cadencia y LOD.")
    if "const performanceDensity=isConstrainedMobile?" not in index_html or "leavesPerClump=isPerformanceMode?8:12" not in index_html or "audioRequiredForEntry:false" not in index_html or "await playerHumanLoadPromise;" not in index_html:
        fail("El presupuesto de hierba de Rendimiento y la fauna completa deben conservarse; el audio se publica en segundo plano y no bloquea worldReady.")
    if "const civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive?" not in index_html or "const warmed=await civilianWarmupPromise" not in index_html or "if(!civilianBlob){" not in index_html:
        fail("La preparación de aldeanos debe reutilizar la promesa compartida cuando hay margen y cargarla en serie en móviles sensibles a memoria.")
    if ("await playerHumanLoadPromise;" not in index_html or
        "let npcStartupPromise=Promise.resolve(0);" not in index_html or
        "window.__ELSN_OPTIONAL_NPC_MODELS__={state:'queued-after-entry'" not in index_html or
        "if(window.__ELSN_OPTIONAL_NPC_MODELS__?.state==='queued-after-entry'&&typeof scheduleOptionalNpcModels==='function')scheduleOptionalNpcModels();" not in index_html or
        "const civilianWarmupPromise=civilianTotal&&!isMobilePeakMemorySensitive?" not in index_html):
        fail("El GLB del protagonista debe bloquear la entrada; las mejoras GLB NPC se programan después y la precarga paralela de aldeanos queda desactivada en móviles sensibles a memoria.")
    if "const useCpuSkinning=forceCpuSkinning||(!forceGpuSkinning&&softwareSkinningRenderer)" not in index_html or "skinningMode:useCpuSkinning?'cpu':'gpu'" not in index_html:
        fail("La fauna debe usar GPU skinning en hardware móvil y reservar CPU para diagnóstico explícito o renderizadores software.")
    wildlife_import_start = index_html.find("async function instantiateWildlifeAnimal(")
    wildlife_import_end = index_html.find("let wildlifeModelsLoadPromise=null;", wildlife_import_start)
    wildlife_importer = index_html[wildlife_import_start:wildlife_import_end]
    if "mesh.alwaysSelectAsActiveMesh=!!(mesh.skeleton||Number(mesh.numBoneInfluencers)>0);" not in wildlife_importer:
        fail("Las mallas riggeadas de fauna deben conservar alwaysSelectAsActiveMesh después de la configuración final para evitar que Babylon las oculte con límites de pose obsoletos.")
    if "Plantación inicial de bosque" not in index_html or "forestPlantingStartedAt" not in index_html:
        fail("La plantación del bosque debe ceder fotogramas y registrar su tiempo de arranque.")
    if "WILDLIFE_SOURCE_COMMIT='0128ca510d653bb04d6d1e4885bd8890b5050b4f'" not in index_html or "function loadWildlifeModels()" not in index_html:
        fail("Los modelos de fauna de Calidad deben conservar su fuente inmutable y su cargador.")
    if "function isSafeIslandGroundPoint(" not in index_html or "return null;" not in index_html[index_html.find("function sampleGroundPoint("):index_html.find("land.forEach((is,idx)=>{", index_html.find("function sampleGroundPoint("))]:
        fail("La vegetación no valida tierra firme o todavía utiliza ubicaciones de reserva.")
    if "homeIslandIndex" not in index_html or "isSafeIslandGroundPoint(homeIsland,nx,nz,Infinity,1.05,.52)" not in index_html:
        fail("La fauna GLB no conserva su isla de origen o puede caminar hacia el mar.")
    wildlife_import_start = index_html.find("async function instantiateWildlifeAnimal(")
    wildlife_import_end = index_html.find("let wildlifeModelsLoadPromise=null;", wildlife_import_start)
    wildlife_importer = index_html[wildlife_import_start:wildlife_import_end]
    if (
        "const groundOffset=-sourceBounds.min.y*scale+.015;" not in wildlife_importer
        or "actor.position=v(x,groundY+groundOffset,z);" not in wildlife_importer
        or "const finalBounds={width:sourceBounds.width*scale,height:sourceBounds.height*scale" not in wildlife_importer
    ):
        fail("La fauna GLB debe calcular y verificar el apoyo del cuerpo a partir del único sobre anatómico medido después de montar las raíces en el actor.")
    if "animal.groundOffset" not in index_html or "+animal.groundOffset;" not in index_html:
        fail("El bucle de fauna vuelve a sobrescribir la altura de apoyo de los modelos.")
    if (
        "collisionRadius:definition.collisionRadius*size" not in index_html
        or "canWildlifeMove(nx,nz,animal.collisionRadius)" not in index_html
        or "function wildlifeBlocksActorAt(" not in index_html
        or "function tryLandSegment(fromX,fromZ,toX,toZ,radius=.72,movingAnimal=null)" not in index_html
        or "tryLandMove(x,z,radius,px,pz,movingAnimal)" not in index_html
        or "tryLandSegment(root.position.x,root.position.z,nextX,nextZ,animal.collisionRadius,animal)" not in index_html
        or "blocked-during-integration" not in index_html
    ):
        fail("La fauna no revalida cada tramo de movimiento con sus colisiones reales antes de aplicar el desplazamiento.")
    if "wildlifeSpawnSpecs.some(other=>Math.hypot(x-other.x,z-other.z)<5.6)" not in index_html:
        fail("La generación permite que dos animales se solapen.")
    if "trees.some(t=>Math.hypot(x-t.x,z-t.z)<(t.radius||.6)+3.0)" not in index_html:
        fail("Los animales pueden aparecer demasiado cerca de los troncos.")
    if "RaiderCrewMount_" not in index_html or "if(parts.vesselMount)" not in index_html:
        fail("La tripulación del drakkar no está anclada a la cubierta.")
    if "p.rotationQuaternion=null;" not in index_html or "p.position.set(seat.x,guard.parts.realHuman?.role ? .972 : .995,seat.z)" not in index_html:
        fail("La tripulación no limpia la rotación heredada ni fija coordenadas locales de cubierta.")
    shore_start = index_html.find("function placeShipAllyOnShore(")
    shore_end = index_html.find("function animateViking(", shore_start)
    shore_body = index_html[shore_start:shore_end]
    if shore_start < 0 or shore_end <= shore_start or "root.getAbsolutePosition().clone()" not in shore_body or "root.position.copyFrom(worldPosition)" not in shore_body:
        fail("El desembarque no conserva la transformación mundial del tripulante.")
    if "function isSafeShrubGroundPoint(" not in index_html or "groundY<.82" not in index_html or "Math.hypot(sx,sz)<=.48" not in index_html:
        fail("Los arbustos no validan altura mínima, costa y pendiente del terreno.")
    shrub_start = index_html.find("function createNaturalShrub(")
    shrub_end = index_html.find("// Quaternius Ultimate Animated Animals", shrub_start)
    shrub_body = index_html[shrub_start:shrub_end]
    if shrub_start < 0 or shrub_end <= shrub_start or shrub_body.find("mergeStaticDecorByMaterial(root,'NaturalBroadleafShrub')") > shrub_body.find("root.position.set(x,groundY+.012,z)"):
        fail("La geometría de arbustos se fusiona después de transformar el pivote y puede desplazarse.")
    if "if(!isSafeShrubGroundPoint(island,x,z)||" not in index_html or "naturalShrubs.some(b=>" not in index_html:
        fail("La generación de arbustos no valida el terreno ni evita solapamientos.")
    if "function removeStrayDebugGeometry(targetScene)" not in index_html or "removeStrayDebugGeometry(scene);" not in index_html:
        fail("Falta la limpieza segura de mallas de depuración residuales.")
    if "HutTimberCore" in index_html or "HutEndWallPlank_" not in index_html or "HutSideWallPlank_" not in index_html:
        fail("La cabaña todavía contiene el bloque macizo en vez de paredes de tablones.")
    if "PierSupportPile_" not in index_html:
        fail("El muelle no tiene pilotes de soporte hasta el lecho marino.")
    if "FACTION_BADGE_MAX_DISTANCE=28" not in index_html or "parts.factionBadge.isVisible=distanceSq<maxSq" not in index_html:
        fail("Las insignias lejanas siguen apareciendo como puntos rojos.")
    if "mesh.receiveShadows=false;mesh.castShadows=false;" not in index_html or "mesh.material=packedTrailMaterial;" not in index_html:
        fail("El camino no utiliza tierra compactada sin recepción de sombras.")
    if "indices.push(a,b,a+1,a+1,b,b+1);" not in index_html or "packedTrailTexture" not in index_html:
        fail("La malla o la textura independiente del camino están incompletas.")

    expected_guest = {
        "guest.html": "guest-file-manifest.webmanifest",
        "guest/index.html": "guest-manifest.webmanifest",
        "invitado/index.html": "invitado-manifest.webmanifest",
    }
    guest_runtime_markers = (
        "const SHARE_NEW_GAME=!!document.querySelector",
        "el-sin-nombre-campaign-guest-v8",
        "el-sin-nombre-campaign-v1",
        "const PLAYER_IDENTITY_KEY='el-sin-nombre-identity-'+(SHARE_NEW_GAME?'guest-v8':'main-v1');",
    )
    for marker in guest_runtime_markers:
        if marker not in runtime_source:
            fail("El runtime compartido no implementa el aislamiento de invitados: " + marker)
    for page, manifest_name in expected_guest.items():
        html = read_text(page)
        if 'name="el-sin-nombre-guest-entry" content="true"' not in html:
            fail(f"{page} no está marcado como entrada independiente de invitado.")
        if html.count(deferred_runtime_tag) != 1 or html.count(runtime_preload_tag) != 1:
            fail(f"{page} no carga y precarga el runtime compartido de forma diferida.")
        if f'./{manifest_name}' not in html:
            fail(f"{page} no enlaza con su manifiesto PWA específico.")

    expected_start_urls = {
        "guest-manifest.webmanifest": f"./guest/index.html?newgame=1&v={version}",
        "invitado-manifest.webmanifest": f"./invitado/index.html?newgame=1&v={version}",
        "guest-file-manifest.webmanifest": f"./guest.html?v={version}",
    }
    for manifest_name, start_url in expected_start_urls.items():
        manifest = json.loads(read_text(manifest_name))
        if manifest.get("start_url") != start_url:
            fail(f"start_url desactualizada en {manifest_name}: {manifest.get('start_url')!r}")
        if not manifest.get("scope"):
            fail(f"Falta scope en {manifest_name}.")

    node = shutil.which("node")
    if not node:
        fail("Node.js es necesario para validar la sintaxis JavaScript publicada.")
    beach_state_test = ROOT / "scripts" / "test_beach_state.cjs"
    if not beach_state_test.is_file():
        fail("Falta la suite de comportamiento de BeachState.")
    beach_test = subprocess.run(
        [node, str(beach_state_test)],
        capture_output=True,
        text=True,
    )
    if beach_test.returncode:
        fail("Fallaron las pruebas de BeachState:\\n" + beach_test.stdout + beach_test.stderr)
    print("OK BeachState: humectación, secado, espuma, escala y atlas de huellas.")
    startup_guard_test = ROOT / "scripts" / "test_startup_guard.cjs"
    if not startup_guard_test.is_file():
        fail("Falta la prueba de barrera de arranque antes de abrir la partida.")
    startup_guard = subprocess.run(
        [node, str(startup_guard_test)],
        capture_output=True,
        text=True,
        cwd=ROOT,
    )
    if startup_guard.returncode:
        fail("Falló la barrera de carga completa previa a la partida:\\n" + startup_guard.stdout + startup_guard.stderr)
    print("OK Startup: protagonista, NPC, fauna, shaders y mundo completo listos antes de worldReady.")
    with tempfile.TemporaryDirectory(prefix="eln-release-check-") as temp_dir:
        temp = Path(temp_dir)
        sw_check = subprocess.run(
            [node, "--check", str(DIST / "sw.js")],
            capture_output=True,
            text=True,
        )
        if sw_check.returncode:
            fail("Sintaxis inválida en sw.js:\n" + sw_check.stderr)

        for number, page in enumerate(HTML_PAGES):
            html = read_text(page)
            blocks = re.findall(
                r"<script\b[^>]*>(.*?)</script\s*>",
                html,
                re.IGNORECASE | re.DOTALL,
            )
            inline = [block for block in blocks if block.strip()]
            if not inline:
                fail(f"No se encontraron scripts inline en {page}.")
            check_file = temp / f"inline-{number}.js"
            check_file.write_text("\n".join(inline), encoding="utf-8")
            check = subprocess.run(
                [node, "--check", str(check_file)],
                capture_output=True,
                text=True,
            )
            if check.returncode:
                fail(f"Sintaxis JavaScript inválida en {page}:\n{check.stderr}")

    print(
        f"OK EL SIN NOMBRE {version}: páginas, rutas de invitado, manifiestos, "
        "caché, hashes y JavaScript verificados."
    )
    print(
        f"OK {len(entries)} recursos registrados; entorno nórdico local "
        "y service worker validados."
    )

if __name__ == "__main__":
    main()
