'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const html=fs.readFileSync('index.html','utf8');
const builder=fs.readFileSync('scripts/build_site.py','utf8');
assert.ok(html.includes('env(safe-area-inset-top,0px)')&&html.includes('env(safe-area-inset-bottom,0px)'),
  'Campaign overlay must respect mobile safe areas.');
assert.ok(html.includes('@media(max-width:560px)')&&/#intro\\s+\\.campaignOptions\\s*\\{[^}]*grid-template-columns\\s*:\\s*(?:1fr|minmax\\(0,1fr\\))/s.test(html),
  'Campaign choices must stack cleanly on narrow mobile screens.');
assert.ok(html.includes('#intro .campaignCard:focus-visible')&&html.includes('touch-action:manipulation'),
  'Campaign actions must remain keyboard-visible and touch responsive.');
assert.ok(html.includes('id="loading"')&&html.includes('id="intro"')&&html.includes('id="newGameChoice"')&&html.includes('id="loadGameChoice"'),
  'The loading → campaign selection → new/load flow must remain intact.');
assert.ok(builder.includes('startupProgressSteps')&&builder.includes('elsnStartupProgressPanel'),
  'The cinematic loading progress HUD must remain part of the generated release.');
console.log('Campaign screen responsiveness: PASS');
