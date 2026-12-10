import assert from 'node:assert/strict';
import fs from 'node:fs';
const source = fs.readFileSync(new URL('./build_site.py', import.meta.url), 'utf8');
assert.match(source, /profileDiagnosticsEnabled=\(\(\)=>\{const params=new URLSearchParams\(window\.location\.search\);return params\.get\('profile'\)==='1'\|\|params\.get\('phase1-diagnostics'\)==='1';\}\)\(\);/);
assert.ok(!source.includes('profileDiagnosticsEnabled=!!(testModeEnabled'), 'The heavyweight GPU and scene profilers must not be enabled by the general test mode.');
assert.match(source, /if\(!counter\|\|counter\.current===null\|\|counter\.current===undefined\)return null/);
assert.match(source, /engineGpuFrameMs:gpuTimerQueryAutoEnabled\?safePerfCounterValue\(engineInstrumentation&&engineInstrumentation\.gpuFrameTimeCounter,1e6\):null/);
assert.doesNotMatch(source, /const value=Number\(counter&&counter\.current\)/, 'Missing counters must never become false 0 ms readings.');
console.log('Phase 1 build-time instrumentation contracts: OK');
