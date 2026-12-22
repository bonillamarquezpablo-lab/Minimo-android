import assert from "node:assert/strict";
import { classifyGpuRendererEvidence } from "./renderer-evidence.mjs";

const adreno = classifyGpuRendererEvidence("ANGLE (Qualcomm, Adreno 840, OpenGL ES 3.2)");
assert.equal(adreno.kind, "hardware");
assert.equal(adreno.label, "GPU de hardware reconocida");

const swiftshader = classifyGpuRendererEvidence("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))");
assert.equal(swiftshader.kind, "software");
assert.equal(swiftshader.label, "Emulación o renderizado por software");

const generic = classifyGpuRendererEvidence("ANGLE (Generic OpenGL ES)");
assert.equal(generic.kind, "unknown");

const missing = classifyGpuRendererEvidence(null);
assert.equal(missing.kind, "unknown");
assert.equal(missing.renderer, null);

console.log("GPU renderer evidence classification: PASS");
