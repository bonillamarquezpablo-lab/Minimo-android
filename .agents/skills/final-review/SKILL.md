---
name: final-review
description: Perform a defect-first, read-only review of EL SIN NOMBRE changes and verify scope, evidence, and regression coverage before delivery.
---

# Final review

Use this skill before presenting or integrating a repair, configuration change, or release candidate.

- Read applicable `AGENTS.md`, inspect the complete requested diff against the correct base, and check nearby call sites, tests, and generated-file boundaries. Do not review only the latest hunk.
- Report actionable defects first, with severity, file, and line. Distinguish introduced defects from pre-existing findings and runner/environment limitations.
- Confirm the change preserves gameplay functions, content, assets, and graphics quality; does not modify `main`, overwrite `.asset-cache`, or touch PR #400; and has no unapproved publication, merge, or deployment action.
- Check that Calidad and Rendimiento tests and measurements remain distinct. Verify FPS claims cite actual device/build/workload data; a cap, fallback, browser emulation, or SwiftShader run is not proof of achieved 60 FPS on Adreno 840.
- Run or inspect the relevant current tests and build results when available. Tie logs and reports to the exact commit reviewed; identify stale evidence and anything not physically verified.
- Keep the review read-only. Do not edit files, commit, push, merge, publish, or deploy as part of review.
