# EL SIN NOMBRE — Laboratorio autónomo y NPC especialistas

## Objetivo

Permitir que el proyecto inspeccione y mida una compilación sin que el jugador tenga que abrir el juego. GitHub Actions construye el juego en un runner aislado, arranca Chromium, ejecuta el Inspector unificado y conserva los resultados como artefactos. Los NPC especialistas analizan los manifiestos y convierten las observaciones en tareas priorizadas.

Esto es una ejecución de laboratorio en la nube. No mantiene abierto el navegador del móvil ni reproduce la GPU Adreno física del Galaxy S26 Ultra.

## Rutina prevista

- Cada noche a las 02:17 en \`Europe/Madrid\`: inspección completa de arranque, texturas, cimentación, estructuras, costa, agua, inventario y capturas.
- Cada domingo a las 02:47 en \`Europe/Madrid\`: inspección profunda con comparación antes/después y rendimiento cuando el baseline es válido.
- Se conserva también la ejecución manual rápida/completa/profunda del Inspector.

Los eventos programados de GitHub Actions solo se ejecutan desde la rama predeterminada. Por tanto, esta rutina empieza cuando el cambio esté incorporado a \`main\`; una PR abierta no activa todavía el horario.

## NPC especialistas

| NPC | Responsabilidad | Entradas |
|---|---|---|
| Eira — Rendimiento | FPS, frame time, etapas CPU/JavaScript, GPU si está disponible, draw calls y arranque | Hrafn, Player Startup, telemetría del juego |
| Sól — Calidad visual | Agua, espuma, sombras, iluminación, materiales, texturas y regresiones de captura; valida que el actor produzca píxeles en el encuadre del juego | Capturas CPU/GPU de cuatro vistas, PNG rechazados, integridad raster y láminas |
| Ulf — Mundo y geometría | Islas, terreno, orillas, cimentación, edificios flotantes/intersecciones y jerarquía visual de guerreros/aldeanos | Auditoría de estructuras, grounding, raíces Babylon, cuerpos GLB/fallback, mallas, materiales, texturas y distancias al jugador |
| Týr — Pruebas y validación | Arranque, contratos, fases fallidas/omitidas, artefactos y regresiones; impide que una fase omitida o un actor invisible se declare aprobado | Manifiesto unificado, salida de Player Startup, aceptación raster, capturas del juego y artefactos CI |
| Coordinador | Une las conclusiones, elimina duplicados y crea una lista priorizada de tareas | Todos los informes |

## Contrato de evidencia

- Cada conclusión debe enlazar con un dato o artefacto concreto.
- \`null\`, ausente y no medido nunca equivalen a cero.
- Una fase omitida no cuenta como aprobada. Los estados desconocidos tampoco se convierten en fallos ni en aprobaciones: quedan como evidencia incompleta.
- Los especialistas solo clasifican fallos con estados explícitos (`failed`, `failure`, `error`, `timed_out` o `cancelled`). Las fases nuevas o no reconocidas se contabilizan aparte.
- La extracción de FPS y frame time usa nombres de campos normalizados; si el objeto de rendimiento existe pero no contiene una métrica reconocible, el informe lo marca como no utilizable.
- Chromium/SwiftShader se marca como entorno de emulación, nunca como resultado de Adreno.
- La comparación de píxeles es evidencia, no un juicio automático de calidad.
- No se inventa CPU total, RAM Android, VRAM ni temperatura cuando el navegador no los expone.
- Las regresiones de FPS requieren baseline comparable, misma semilla y mismo perfil.
- Ningún diagnóstico visual o geométrico puede justificar por sí solo borrar contenido o bajar calidad gráfica.

## Autonomía y límites de reparación

La rutina publica el informe de cada ejecución y un puntero estable en `inspector-status/latest-agents.json`. El Inspector Center lee ese informe y entrega cada tarea una sola vez a Eira, Sól, Ulf o Týr mediante la memoria y la cola persistente de `npc-agent-runtime.js`. Las tareas automáticas se crean con acción `investigate`; si no hay puente HTTPS autenticado, quedan pendientes en la cola local y se muestran en el panel. Si el puente está conectado, el runtime puede sincronizarlas con el agente externo.

Las pruebas de los especialistas son una barrera obligatoria del workflow: si el análisis o sus contratos fallan, la ejecución no puede aparecer como correcta. Esta conexión automatiza la recepción de evidencias, el diagnóstico y la asignación; no concede permiso para modificar código, fusionar ni desplegar reparaciones sin validación y supervisión.

## Inspección visual de fauna y personajes

La aceptación visual distingue tres capas que no se pueden sustituir entre sí:

1. Integridad del recurso: GLB, geometría, índices, skinning, esqueleto, materiales, texturas y clips.
2. Representación real: el actor debe generar una silueta raster no vacía dentro del encuadre de la cámara del propio juego. La captura debe demostrar el píxel del actor comparando el mismo frame con el actor oculto y guardar el PNG y el estado de su jerarquía cuando falla.
3. Comportamiento: el cuerpo visible debe desplazarse con su raíz y los huesos/alas deben cambiar de pose; un nombre de clip `Fly` o un contador de actualizaciones no sustituye esta comprobación.

La inspección de fauna usa la cámara Babylon de la partida de prueba y restaura sus transformaciones al terminar. Un encuadre rechazado queda guardado como evidencia y la inspección continúa con el resto del roster; el gate final sigue fallando si queda cualquier vista inválida. El resumen de fauna se entrega a Sól y Týr.

La inspección de personajes solicita `getGameNpcVisualDiagnostics()` solo durante la prueba o cuando el Inspector lo pide. Devuelve cada guerrero y aldeano con modelo GLB o cuerpo provisional, estado de raíz/cuerpo, jerarquía padre, mallas visibles, límites, materiales, texturas y animaciones. Se conserva además una captura de la cámara de juego para correlacionar el inventario con la imagen que realmente se renderiza. Ulf recibe los casos incompletos y sus coordenadas/jerarquías.

Estas comprobaciones no añaden observadores por fotograma ni recorren el roster durante el juego normal. Se ejecutan desde el runner aislado del Inspector o a demanda; no crean modelos, colisionadores, cámaras permanentes ni trabajo continuo en el bucle de render.

Las capturas y sus diferencias son evidencia, no una calificación artística automática. Los agentes no pueden aprobar un actor solo porque el rig exista, ni modificar automáticamente el juego a partir de un porcentaje de píxeles. Cada tarea debe enlazar actor, vista, métricas e imagen. La detección geométrica y estructural se apoya en datos Babylon.js, sin servicios externos de visión ni credenciales de proveedor.

## Artefactos

Cada ejecución produce:

- \`artifacts/unified-inspector/manifest.json\` y \`inspection-report.md\`.
- Informes originales de arranque, texturas, geometría, costa, capturas y comparación Hrafn.
- \`artifacts/autonomous-agents/report.json\` y \`report.md\`, con el estado de cada especialista y sus tareas.
- Una copia JSON del informe de especialistas en la rama \`inspector-status\`, asociada al ID de la ejecución.

## Fase 2 — Validación aislada de reparaciones existentes

La propuesta se implementa mediante `scripts/autonomous-repair.mjs` y `.github/workflows/autonomous-repair.yml`. El workflow manual valida un parche explícito en un runner efímero, ejecuta las regresiones del juego, construye el paquete y conserva evidencias.

La ejecución no crea ramas, no hace commits, no abre pull requests, no fusiona cambios ni despliega. Si una comprobación falla, el parche solo queda como artefacto de diagnóstico y nunca modifica el repositorio. Solo admite `index.html` y `scripts/nordic/*.js`, limita el tamaño y rechaza rutas o construcciones de riesgo.

La validación no sustituye la revisión del cambio. No demuestra equivalencia visual ni el rendimiento de la GPU Adreno física.
