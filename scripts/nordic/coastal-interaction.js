(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.NorseCoastalInteraction = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const clamp01 = value => Math.max(0, Math.min(1, Number(value) || 0));
  const smooth01 = value => {
    const t = clamp01(value);
    return t * t * (3 - 2 * t);
  };

  // The visible shore keeps its analytical height. Seaward of the tide line,
  // the bottom descends continuously to a broad, stable sandy seabed.
  function seabedHeight(distance, islandRadius, shoreHeight) {
    const radius = Math.max(0.001, Number(islandRadius) || 0.001);
    const ratio = Math.max(0, Number(distance) || 0) / radius;
    const shore = Number.isFinite(Number(shoreHeight)) ? Number(shoreHeight) : 0;
    if (ratio <= 1.085) return shore;
    const descent = smooth01((ratio - 1.085) / 0.375);
    return shore + (-6.2 - shore) * descent;
  }

  // Shallow water must remain visibly a continuous water sheet. The previous curve
  // stayed almost transparent over the first metre, exposing the seabed as a broad oval
  // patch instead of reading as water. Build opacity in three continuous depth bands:
  // a narrow shoreline entry, a clear intertidal body, and deeper water absorption.
  // The sand remains readable under the film; no hard alpha step is introduced.
  // Physical water depth is the vertical gap between mean sea level and the seabed.
  // Radial distance from an island centre is not a depth measurement and produces
  // broad oval alpha masks when interpolated across the ocean vertex grid.
  function waterDepth(waterlineY, seabedY) {
    const waterline = Number.isFinite(Number(waterlineY)) ? Number(waterlineY) : 0;
    const seabed = Number.isFinite(Number(seabedY)) ? Number(seabedY) : waterline;
    return Math.max(0, Math.min(18, waterline - seabed));
  }

  // R05 optical pass: channel-dependent Beer-Lambert attenuation with a non-zero volume-scattering floor.
  // Red is absorbed fastest; blue persists longest. The floor prevents deep water from
  // collapsing to black while retaining the cold Nordic blue-green body.
  const waterOpticalProfile = Object.freeze({
    model: "beer-lambert-with-volume-scattering",
    maxDepthMeters: 18,
    absorptionPerMeter: Object.freeze([0.09, 0.045, 0.02]),
    surfaceColor: Object.freeze([0.98, 0.995, 1]),
    volumeScatteringColor: Object.freeze([0.52, 0.68, 0.78])
  });

  function writeWaterOpticalTint(depthMeters, target, offset = 0, transitionMeters = waterOpticalProfile.maxDepthMeters) {
    if (!target || !Number.isInteger(offset) || offset < 0 || target.length < offset + 3) {
      throw new RangeError("writeWaterOpticalTint requires a three-channel target and valid offset.");
    }
    const inputDepth = Number(depthMeters);
    const depth = Number.isFinite(inputDepth) ? Math.max(0, Math.min(waterOpticalProfile.maxDepthMeters, inputDepth)) : 0;
    const transition = Math.max(2, Number(transitionMeters) || waterOpticalProfile.maxDepthMeters);
    const opticalDepth = Math.min(waterOpticalProfile.maxDepthMeters, depth / transition * waterOpticalProfile.maxDepthMeters);
    const absorption = waterOpticalProfile.absorptionPerMeter;
    const surface = waterOpticalProfile.surfaceColor;
    const scattering = waterOpticalProfile.volumeScatteringColor;
    target[offset] = scattering[0] + (surface[0] - scattering[0]) * Math.exp(-absorption[0] * opticalDepth);
    target[offset + 1] = scattering[1] + (surface[1] - scattering[1]) * Math.exp(-absorption[1] * opticalDepth);
    target[offset + 2] = scattering[2] + (surface[2] - scattering[2]) * Math.exp(-absorption[2] * opticalDepth);
    return target;
  }

  function waterOpacity(depthMeters) {
    const depth = Math.max(0, Number(depthMeters) || 0);
    if (depth <= 0) return 0;
    const shorelineEntry = 0.24 * smooth01(depth / 0.30);
    const shallowBody = 0.28 * smooth01(depth / 1.65);
    const depthBody = 0.75 * smooth01(depth / 5.5);
    // Deep water should absorb the submerged sand almost completely, avoiding a visible
    // hard oval at the edge of the finite seabed mesh while preserving clear shallows.
    return Math.min(0.99, shorelineEntry + shallowBody + depthBody);
  }

  // The moving sheet always floats just above both the sloping sand and sea.
  // A bounded ripple avoids cracks and prevents any displacement of the soil.
  function filmSurfaceHeight(groundY, waterY, waveOffset) {
    const ground = Number.isFinite(Number(groundY)) ? Number(groundY) : 0;
    const water = Number.isFinite(Number(waterY)) ? Number(waterY) : 0;
    const wave = Math.max(-0.005, Math.min(0.018, Number(waveOffset) || 0));
    return Math.max(ground, water) + 0.012 + wave;
  }

  // Fade the film at its landward/seaward edges and break it into soft cells.
  // The separate whitewater mesh handles the bright foam crest and residue.
  function filmCoverage(fraction, pattern) {
    const f = Number(fraction) || 0;
    const landward = smooth01((0.99 - f) / 0.18);
    const seaward = smooth01((f + 0.14) / 0.18);
    const breakup = 0.68 + 0.32 * clamp01(pattern);
    return clamp01(landward * seaward * breakup);
  }

  return Object.freeze({ seabedHeight, waterDepth, waterOpacity, waterOpticalProfile, writeWaterOpticalTint, filmSurfaceHeight, filmCoverage });
});
