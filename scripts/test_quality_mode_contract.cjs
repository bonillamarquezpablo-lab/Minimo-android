'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const qualityAdaptiveCode = builder.split('quality_adaptive_code = r"""')[1]?.split('"""')[0] || '';

assert.ok(builder.includes('const targetFrameRate=isPerformanceMode?30:60;'),
  'Quality must retain its independent 60 FPS target.');
assert.ok(builder.includes('qualityRuntimeAdaptiveActive=!isPerformanceMode;'),
  'Runtime adaptive quality must be enabled only for the Quality profile.');
assert.ok(builder.includes('const qualityDprAdaptiveFloor=Math.min(qualityDpr,Math.max(isTouchDevice?1.15:1.0,Number((qualityDpr*.72).toFixed(3))));'),
  'Quality must keep its bounded internal-resolution floor.');
assert.ok(qualityAdaptiveCode.includes('if(adaptiveEnabled&&document.visibilityState===\'visible\'&&!isPerformanceMode){'),
  'Quality adaptation must never run for the Performance profile.');
assert.ok(qualityAdaptiveCode.includes('gpu-pressure-inferred') &&
  qualityAdaptiveCode.includes('render-submission-pressure-inferred') &&
  qualityAdaptiveCode.includes('headroom-recovery'),
  'Quality must retain GPU/render-pressure response and gradual recovery paths.');
assert.ok(builder.includes('qualityScaleAdaptive:!!(qualityRuntimeAdaptiveActive||qualityLabAdaptiveActive)') &&
  builder.includes('physicalPixelCoveragePct'),
  'Quality diagnostics must distinguish active scaling and actual drawing-buffer coverage.');

console.log('QUALITY MODE CONTRACT: PASS (60 FPS target, bounded adaptive quality, render-pressure response, and physical-resolution reporting).');
