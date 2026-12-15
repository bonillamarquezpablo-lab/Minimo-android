# Informe multiagente y candidata reparada

## Hallazgos iniciales
- Rendimiento/vegetación: sin defecto confirmado. El umbral 18.5 ms es histéresis intencional; no reducir resolución sin telemetría. Falta cobertura sintética de la frontera 16.67–18.5 ms.
- Personajes/NPC: riesgo reproducible de recursos GLB retenidos en fallo de attachment y reintento; se reparó cleanup de grupos, esqueletos, pivotes y raíces con idempotencia.
- Fauna/aves/agua/islas: sin defecto funcional confirmado; controles de carga/cadencia y contratos presentes.
- Arranque/estabilidad: puertas de preparación y 60 FPS cubiertas por contratos; aceptación de runtime local bloqueada antes de la escena por WebGL unavailable en runner ARM64.

## Verificación posterior
- Build: PASS, 38 recursos, 83,562,286 bytes.
- Contratos: 56/56 PASS; log en `regression-multiagent-final.log`.
- Cleanup GLB: `node scripts/test_glb_loading.cjs` PASS; test cubre doble llamada, referencias repetidas y fallback preservado.
- Geometría costera: `node scripts/test_coastal_geometry.cjs` PASS.
- `git diff --check`: PASS.
- Smoke Chromium: no certificado; el runner reportó `WebGL not supported`, evidencia en `player-startup/manifest.json`.
- Sin publicación, merge ni actualización de `main`.
