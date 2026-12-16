---
name: performance-analysis
description: Measure and diagnose CPU, GPU, memory, and frame-time bottlenecks in EL SIN NOMBRE while preserving the full scene and graphics quality.
---

# Performance analysis

Use this skill when profiling the game, investigating frame drops, or evaluating an optimization.

- Start from the requested commit and existing measurements; do not repeat a completed audit without a specific unanswered question.
- Separate results for Calidad, Rendimiento, and physical Adreno 840 runs. Keep corresponding reports under `artifacts/performance/quality/`, `artifacts/performance/performance/`, and `artifacts/performance/adreno840/` respectively.
- Record device/browser/GPU, build or commit, scene and test conditions, sample duration, frame-time distribution (including percentiles and missed-frame count), and whether data came from hardware, emulation, or automation. Never present a frame cap, fallback, or emulator result as achieved physical-device FPS.
- Diagnose CPU and GPU contributors with evidence before changing code. Consider draw submission, scene updates, allocations/GC, animation work, shader cost, shadows, vegetation, water, and memory without removing content or quality.
- Preserve geometry, density, draw distance, resolution/DPR, texture/model quality, lighting, shadows, water, and all gameplay systems. Propose changes to shared `index.html` or `scripts/build_site.py` to the coordinator before editing.
- Validate the same workload before and after the change. If the required device is unavailable, state what remains unmeasured; do not infer stable 60 FPS.
- Do not publish, merge, or deploy unless the user explicitly authorizes that action.
