const SOFTWARE_RENDERER = /swiftshader|llvmpipe|lavapipe|software[ -]renderer|software raster|microsoft basic render|warp rasterizer/i;
const HARDWARE_RENDERER = /adreno\\s*\\d{3,4}|mali[-\\s]?(?:g\\d+|t\\d+|\\d+)|powervr|apple\\s+(?:m\\d+\\s+)?gpu|geforce|nvidia|radeon|amd\\s+radeon|intel.*(?:iris|uhd|arc)/i;

/**
 * Classify only the adapter string the browser actually reports.
 * Unknown or masked strings are never promoted to a physical-GPU claim.
 */
export function classifyGpuRendererEvidence(value) {
  const renderer = String(value == null ? "" : value).replace(/\\s+/g, " ").trim().slice(0, 180);
  if (!renderer) {
    return { kind: "unknown", label: "GPU no identificada", renderer: null, source: "WebGL renderer string" };
  }
  if (SOFTWARE_RENDERER.test(renderer)) {
    return { kind: "software", label: "Emulación o renderizado por software", renderer, source: "WebGL renderer string" };
  }
  if (HARDWARE_RENDERER.test(renderer)) {
    return { kind: "hardware", label: "GPU de hardware reconocida", renderer, source: "WebGL renderer string" };
  }
  return { kind: "unknown", label: "Renderizador sin identificar", renderer, source: "WebGL renderer string" };
}
