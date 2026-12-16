# EL SIN NOMBRE — instrucciones del proyecto

## Arquitectura y flujo de trabajo

- `index.html` es el runtime web principal del juego. `scripts/build_site.py` prepara y transforma ese runtime y empaqueta los recursos; `dist/` es salida generada y no se edita directamente.
- Los sistemas Babylon.js y de mundo también están en `scripts/nordic/`; los sistemas de personajes/NPC viven en `scripts/npc-*.js`. Los GLB, texturas y demás recursos en `assets/` forman parte del contenido final.
- Antes de cambiar un sistema, sigue sus puntos de entrada, dependencias, contratos y pruebas existentes. No repitas auditorías ya documentadas en `artifacts/reparacion/` sin evidencia de que el código haya cambiado.
- Mantén cada parche acotado al área pedida. `index.html` y `scripts/build_site.py` son archivos compartidos: los especialistas pueden investigarlos en paralelo, pero el coordinador asigna y serializa cualquier edición. No asignes a dos agentes el mismo archivo.

## Invariantes de juego y gráficos

- Conserva todas las funciones, escenas, personajes, fauna, vegetación, edificios, recursos, densidad, distancia de visión, resolución/DPR, texturas, modelos, sombras, iluminación y agua existentes. No ocultes fallos eliminando pruebas, desactivando subsistemas o usando recursos provisionales.
- Calidad y Rendimiento son perfiles independientes. Mide, valida y guarda por separado sus resultados; no extrapoles el resultado de uno al otro. Calidad tiene objetivo de 60 FPS; el límite configurado de FPS no equivale a rendimiento medido.
- No presentes emulación, SwiftShader, pruebas contractuales ni una barrera de arranque como una medición de GPU física. Atribuye toda cifra a dispositivo, escena, duración, resolución y método. No afirmes 60 FPS estables en Adreno 840 sin medición física representativa.
- Conserva `.asset-cache/` y los datos de recursos existentes; no regeneres, borres ni limpies esa caché como parte de una tarea.

## Coordinación de agentes

- Usa primero una fase independiente de investigación con evidencias reproducibles (archivo, línea, escenario y prueba). Luego el coordinador asigna archivos exclusivos y coordina integración y revisión.
- Pueden trabajar en paralelo las investigaciones y los cambios en rutas claramente separadas. Serializa cambios en archivos compartidos, pruebas que mezclan perfiles, pipelines de build y workflows centrales.
- Los agentes especialistas no editan `index.html`, `scripts/build_site.py`, `dist/` ni archivos ajenos a su propiedad asignada. Envían una propuesta con evidencia al coordinador si la corrección requiere esos archivos.
- Distingue los agentes de Codex de los NPC/agentes que forman parte del juego.

## Pruebas y entrega

- Ejecuta las pruebas dirigidas por el cambio y las pruebas relacionadas ya existentes; para regresiones amplias usa los contratos `node scripts/test_*.cjs`/`*.mjs` y `python3 scripts/test_asset_cache_integrity.py` cuando corresponda.
- El build reproducible del sitio es `python3 scripts/build_site.py`. Revisa si descarga recursos y usa la caché antes de ejecutarlo; nunca borres `.asset-cache/`.
- No desactives, saltes ni debilites pruebas para lograr un verde. Separa fallos del runner (por ejemplo WebGL no disponible) de defectos del juego y adjunta registros nuevos del commit probado.
- Informa qué cambió, qué pruebas se ejecutaron y sus resultados; diferencia comprobaciones automatizadas, emulación y dispositivo físico.

## GitHub y límites de publicación

- Trabaja en una rama de tarea; no escribas directamente en `main`, no hagas reset, force-push ni sobrescribas cambios ajenos. No modifiques el PR #400 salvo instrucción explícita.
- Ningún agente puede hacer push, fusionar, publicar ni desplegar sin autorización explícita para esa acción. Las instrucciones del usuario tienen prioridad dentro de los permisos disponibles.
- Revisa `git status` antes y después; conserva cambios preexistentes y `.asset-cache/`. Incluye solo los archivos de la tarea en cualquier commit autorizado.
