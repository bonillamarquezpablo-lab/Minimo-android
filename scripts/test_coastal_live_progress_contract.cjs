const assert = require('node:assert/strict');
const fs = require('node:fs');

const coastal = fs.readFileSync('scripts/coastal-reference.mjs', 'utf8');
const workflow = fs.readFileSync('.github/workflows/coastal-reference.yml', 'utf8');
const app = fs.readFileSync('inspector/app.js', 'utf8');
const css = fs.readFileSync('inspector/unified-workbench.css', 'utf8');

assert.match(coastal, /publishCoastalLiveProgress/);
assert.match(coastal, /COASTAL_PROGRESS_GITHUB_TOKEN/);
assert.match(coastal, /LIVE_PROGRESS_INDEX_PATH/);
assert.match(coastal, /LIVE_PROGRESS_PREVIEW_PATH/);
assert.match(coastal, /expected: 72/);
assert.match(workflow, /COASTAL_PROGRESS_GITHUB_TOKEN:/);
assert.match(workflow, /test_coastal_live_progress_contract\.cjs/);
assert.match(app, /fetchCoastalLiveProgress/);
assert.match(app, /coastalLiveProgressData/);
assert.match(app, /Generación en directo/);
assert.match(app, /coastal-live-preview/);
assert.match(css, /\.coastal-live-progress/);
assert.match(css, /\.coastal-live-preview/);

console.log('Coastal live progress contract: OK');
