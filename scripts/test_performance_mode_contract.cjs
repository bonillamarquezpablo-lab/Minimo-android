'use strict';

const fs = require('node:fs');
const assert = require('node:assert/strict');

const builder = fs.readFileSync('scripts/build_site.py', 'utf8');
const qualityAdaptiveCode = builder.split('quality_adaptive_code = r"""')[1]?.split('"""')[0] || '';

assert.ok(builder.includes('const targetFrameRate=isPerformanceMode?30:60;'),
  'Performance must retain its independent 30 FPS target.');
assert.ok(builder.includes('qualityRuntimeAdaptiveActive=!isPerformanceMode;') &&
  qualityAdaptiveCode.includes('if(adaptiveEnabled&&document.visibilityState===\'visible\'&&!isPerformanceMode){'),
  'Quality adaptive resolution changes must remain disabled while Performance is selected.');
assert.ok(builder.includes('const qualityDprDefault=isPerformanceMode?Math.min(deviceDpr,isUltraLowEndMobile?.52:(isGalaxyA12NachoPerformance?.54:(isGalaxyA12LowEndMobile?.58:(isConstrainedMobile?.62:(constrainedHardware?.78:(isTouchDevice?1.0:1.35)))))):Math.min(deviceDpr,isTouchDevice?(highHeadroomQualityMobile?deviceDpr:1.45):1.65);'),
  'Performance and Quality must keep separately selected render-DPR policies.');
assert.ok(builder.includes('const performanceDensity=isConstrainedMobile?(isUltraLowEndMobile?.22:(isGalaxyA12NachoPerformance?.18:.26)):(isTouchDevice?.46:.58);') &&
  builder.includes('const qualityGrassDensity=isTouchDevice?(isConstrainedMobile?(islandIndex===0?8.8:5.8):(islandIndex===0?10.4:7.0)):(islandIndex===0?8.8:6.2);') &&
  builder.includes('const want=Math.max(1,Math.round(baseWant*(isPerformanceMode?performanceDensity:qualityGrassDensity)*areaFraction));'),
  'Performance must use its own vegetation budget while retaining its vegetation system.');

console.log('PERFORMANCE MODE CONTRACT: PASS (30 FPS target, independent render policy, isolated adaptive behavior, and retained vegetation system).');
