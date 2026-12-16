---
name: graphics-validation
description: Validate visual fidelity, rendering resources, and independent Calidad and Rendimiento profiles in EL SIN NOMBRE.
---

# Graphics validation

Use this skill for graphics regressions, rendering changes, scene-content checks, or profile-specific validation.

- Validate Calidad and Rendimiento as independent configurations and workloads. Store their tests, measurements, and reports separately under `artifacts/performance/quality/` and `artifacts/performance/performance/`; do not combine profile results.
- Check that the full world and definitive assets remain present, including vegetation, buildings, characters, fauna, birds, islands, water, shadows, lighting, and required textures/materials. A successful load/build alone does not establish visual equivalence.
- Compare the same camera, scene, device, resolution, and quality settings before and after a rendering change. Inspect screenshots or image comparisons when available and record capture conditions.
- Never improve a benchmark by lowering density, draw distance, resolution/DPR, asset quality, shadows, lighting, water quality, or by disabling systems. Do not accept placeholder models.
- Treat emulation and software rendering as automated compatibility checks, not as evidence of Adreno 840 performance. Report hardware measurements only when actually captured on the named device/GPU.
- Shared changes to `index.html` and `scripts/build_site.py` are coordinated and serialized; do not edit `dist/` directly. Preserve unrelated work and existing tests.
- Do not publish, merge, or deploy unless the user explicitly authorizes that action.
