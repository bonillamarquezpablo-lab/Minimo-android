---
name: startup-repair
description: Trace and repair EL SIN NOMBRE startup, readiness barriers, and essential-resource loading without admitting an incomplete world.
---

# Startup repair

Use this skill when the game hangs during boot, enters before resources are ready, or has startup races.

- Trace the real dependency chain among engine, scene/world, player model, essential assets, and UI readiness states. Identify who resolves each promise and every failure/timeout path before editing.
- Read current startup contracts and prior reports first; reproduce the named failure instead of repeating a general audit.
- Keep readiness truthful: an unavailable render loop, timeout, or fallback measurement must not be reported as a successful render or as stable 60 FPS. Essential definitive models and resources must be loaded before world entry; never substitute placeholders.
- Make asynchronous paths bounded and observable, propagate actionable errors, and preserve retry/recovery behavior where supported. Fix the dependency or missed resolution rather than suppressing a test or swallowing errors.
- Preserve all functions, assets, world content, and graphics settings. Do not edit generated `dist/`; `scripts/build_site.py` transforms the browser runtime from `index.html`. Shared runtime edits to those central files require coordinator ownership and serialization.
- Run the startup-specific automated checks and relevant resource/build checks. Distinguish browser-runner or WebGL environment failures from game defects and report any physical-device validation still needed.
- Do not publish, merge, or deploy unless the user explicitly authorizes that action.
