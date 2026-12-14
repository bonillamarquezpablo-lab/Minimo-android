"use strict";
const fs=require("node:fs");
const assert=require("node:assert/strict");
const html=fs.readFileSync("inspector/index.html","utf8");
const live=fs.readFileSync("inspector/phase1-live.js","utf8");
const css=fs.readFileSync("inspector/style.css","utf8");
const game=fs.readFileSync("index.html","utf8");
for(const id of ["captureGameScreenshot","captureVaultStatus","captureVaultGrid"])
 assert.ok(html.includes('id="'+id+'"'),"Screenshot gallery control missing: "+id);
for(const marker of ["elsn-inspector-capture-vault","indexedDB.open","saveScreenshotBlob","listScreenshots","deleteScreenshot","renderScreenshotVault","__ELSN_INSPECTOR_CAPTURE_FRAME__","sample.game.gameStarted!==true","No se ha guardado ninguna imagen"])
 assert.ok(live.includes(marker),"Screenshot persistence contract missing: "+marker);
for(const marker of [".capture-vault",".capture-vault-grid",".capture-vault-card",".capture-vault-empty"])
 assert.ok(css.includes(marker),"Screenshot gallery styling missing: "+marker);
assert.ok(/style\.css\?v=phase1-live-6/.test(html),"Screenshot gallery CSS must use a fresh cache version.");
assert.ok(/phase1-live\.js\?v=8/.test(html),"Screenshot gallery script must use a fresh cache version.");
assert.ok(live.includes("await new Promise((resolve,reject) =>") && live.includes("tx.oncomplete = () => { db.close(); resolve(items); }"),
 "Screenshot reads must resolve only after the IndexedDB transaction completes and the database is closed.");
assert.ok(game.includes("if(new URLSearchParams(window.location.search).has('phase1-diagnostics'))") &&
 game.includes("scene.onAfterRenderObservable.add") && game.includes("context.drawImage(canvas,0,0,width,height)") &&
 game.includes("copy.toBlob(blob=>") && game.includes("image/png"),
 "The game must expose a one-shot post-render image copy for Inspector captures without enabling preserveDrawingBuffer in normal gameplay.");
assert.ok(live.includes("beginWaitingForGame") && live.includes("$('captureGameScreenshot').disabled = true") &&
 live.includes("$('captureGameScreenshot').disabled = false"),
 "The capture control must remain disabled until a real active game is detected.");
console.log("Inspector persistent screenshot gallery contract: PASS");
