"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const serviceWorker = fs.readFileSync("sw.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const buildScript = fs.readFileSync("scripts/build_site.py", "utf8");
const navigationSource = fs.readFileSync("scripts/nordic/navigation-suite.js", "utf8");

assert.ok(serviceWorker.includes('"./scripts/nordic/navigation-suite.js"'),
  "The navigation suite must be part of the initial offline shell cache.");
assert.ok(html.includes('id="quickActions"') && html.includes('id="map"'),
  "The navigation suite must mount into the original quick actions and retain the original map.");
assert.ok(html.includes("function smoothLocalMapHeading(target,now=performance.now())"),
  "The minimap heading must be smoothed using elapsed frame time.");
assert.ok(html.includes("Math.atan2(Math.sin(target-localMapHeading),Math.cos(target-localMapHeading))"),
  "Heading smoothing must interpolate across the shortest angular path at the yaw wrap boundary.");
assert.ok(html.includes("const blend=1-Math.exp(-elapsed/.075)"),
  "Heading smoothing must use frame-rate-independent exponential interpolation.");
assert.ok(html.includes("mapClock+=dt;const mapRefreshInterval=document.body.classList.contains('map-open') ? .42 : (isTouchDevice ? .10 : .066)"),
  "The local minimap must use a bounded 10 Hz touch / 15 Hz desktop refresh while the expanded world map keeps its lower refresh rate.");
assert.ok(html.includes("mg.translate(cx,cy);mg.rotate(heading-Math.PI);mg.translate(-cx,-cy);"),
  "The local minimap must rotate its world around a fixed player marker.");
assert.ok(html.includes("mg.save();mg.translate(cx,cy);mg.shadowColor="),
  "The player marker must stay fixed at the centre and face the top of the rotating minimap.");
assert.ok(html.includes("mg.rotate(heading-Math.PI);mg.fillStyle='rgba(11,28,31,.8)';"),
  "The north compass must rotate with the map.");
assert.ok(buildScript.includes('navigation_source = ROOT / "scripts" / "nordic" / "navigation-suite.js"') &&
  buildScript.includes("shutil.copy2(navigation_source, navigation_target)"),
  "The website build must package the project-owned navigation runtime.");
assert.ok(buildScript.includes('navigation_tag = \'<script src="./scripts/nordic/navigation-suite.js" defer></script>\'') &&
  buildScript.includes('html = html.replace("</body>", navigation_tag + "\\n</body>", 1)'),
  "The website build must inject the navigation module once into the generated game entry point.");

class Element {
  constructor(tagName) {
    this.tagName=String(tagName).toUpperCase();this.id="";this.type="";this.textContent="";this.hidden=false;this.attributes={};
    this.children=[];this.parentElement=null;this.listeners={};
    const values=new Set();
    this.classList={add:name=>values.add(name),remove:name=>values.delete(name),contains:name=>values.has(name),toggle:(name,force)=>{const on=force===undefined?!values.has(name):!!force;if(on)values.add(name);else values.delete(name);return on;}};
  }
  appendChild(child){if(child.parentElement){const prior=child.parentElement.children.indexOf(child);if(prior>=0)child.parentElement.children.splice(prior,1);}this.children.push(child);child.parentElement=this;return child;}
  addEventListener(type,handler){(this.listeners[type] ||= []).push(handler);}
  setAttribute(name,value){this.attributes[name]=String(value);}
  getAttribute(name){return this.attributes[name]??null;}
  closest(selector){return selector==="button"&&this.tagName==="BUTTON"?this:null;}
}
const calls=[];
const host=new Element("div");host.id="quickActions";
const existingIds=["progressBtn","saveBtn","audioToggle","rotateScreenBtn","buildCabinBtn","villagerModelBtn"];
for(const id of existingIds){const item=new Element("button");item.id=id;item.type="button";item.textContent=id;item.addEventListener("click",()=>calls.push(id));if(id==="villagerModelBtn")item.hidden=true;host.appendChild(item);}
const head=new Element("head");
let readyHandler=null;
const body={classList:{contains:()=>false}};
const windowListeners={};
const documentListeners={};
const contextWindow={BABYLON:{Engine:{Instances:[{scenes:[{isDisposed:false,activeCamera:{}}]}]}},__ELSN_CAMERA_CONTROL:{setMode(mode){calls.push(mode);return true;}},addEventListener(type,handler){(windowListeners[type] ||= []).push(handler);},performance:{now:()=>0},setTimeout(){throw new Error("Unexpected retry timer when the scene is available.");},clearTimeout(){}};
const contextDocument={readyState:"loading",hidden:false,body,head,addEventListener(type,handler){(documentListeners[type] ||= []).push(handler);if(type==="DOMContentLoaded")readyHandler=handler;},getElementById(id){if(id==="quickActions")return host;if(id==="map")return {};if(id==="norse-single-menu-styles")return head.children.find(x=>x.id===id)||null;return null;},createElement(tag){return new Element(tag);}};
class MockMutationObserver{constructor(callback){this.callback=callback;this.disconnected=false;}observe(){}disconnect(){this.disconnected=true;}}
const sandbox={window:contextWindow,document:contextDocument,MutationObserver:MockMutationObserver,console};

vm.runInNewContext(navigationSource,sandbox,{filename:"navigation-suite.js"});
assert.equal(typeof readyHandler,"function","The module must wait for DOM readiness.");
readyHandler();
assert.deepEqual(calls,["follow"],"The navigation suite must start in follow mode.");
assert.equal(host.children.length,2,"The quick-actions strip must become one menu trigger and one menu panel.");
const menuButton=host.children.find(x=>x.id==="gameMenuToggle");
const menuPanel=host.children.find(x=>x.id==="gameMenuPanel");
assert.ok(menuButton&&menuPanel,"The single MENÚ trigger and its panel must be mounted.");
assert.equal(menuButton.textContent,"☰  MENÚ");
assert.equal(menuButton.getAttribute("aria-expanded"),"false");
assert.equal(menuPanel.hidden,true);
assert.deepEqual(menuPanel.children.map(x=>x.id),[...existingIds,"cameraModeBtn"],"All original quick actions and the camera mode must remain inside the menu.");
assert.equal(menuPanel.children.find(x=>x.id==="audioToggle").listeners.click.length,1,"Moving existing controls must preserve their event handlers.");
assert.equal(menuPanel.children.find(x=>x.id==="villagerModelBtn").hidden,true,"Originally hidden controls must remain hidden.");

menuButton.listeners.click[0]();
assert.equal(menuPanel.hidden,false,"Tapping MENÚ must expand its options.");
assert.equal(menuButton.getAttribute("aria-expanded"),"true");
menuPanel.children[0].listeners.click[0]();
menuPanel.listeners.click[0]({target:menuPanel.children[0]});
assert.equal(menuPanel.hidden,true,"Choosing an option must close the menu.");
assert.deepEqual(calls,["follow","progressBtn"]);

const cameraButton=menuPanel.children.find(x=>x.id==="cameraModeBtn");
assert.equal(cameraButton.textContent,"CÁMARA: SEGUIR");
const expected=[["free","CÁMARA: LIBRE"],["ship","CÁMARA: NÁUTICA"],["orbit","CÁMARA: ORBITAL"],["follow","CÁMARA: SEGUIR"]];
for(const [mode,label] of expected){cameraButton.listeners.click[0]();assert.equal(contextWindow.__NorseNavigationSuite.state.mode,mode);assert.equal(cameraButton.textContent,label);}
assert.deepEqual(calls,["follow","progressBtn","free","ship","orbit","follow"]);
assert.equal(contextWindow.__NorseNavigationSuite.setMode("invalid"),false);
assert.deepEqual(JSON.parse(JSON.stringify(contextWindow.__NorseNavigationSuite.getStatus())),{mode:"follow",worldReady:true,retryCount:0,retryExpired:false,originalMap:true,duplicateMap:false,menuMounted:true,menuControls:7});
vm.runInNewContext(navigationSource,sandbox,{filename:"navigation-suite-second-load.js"});
assert.equal(host.children.length,2,"Repeated module evaluation must not create duplicate controls.");

// Simulate Babylon becoming available only after a delayed startup. Retries must back off,
// stop after the bounded wait, and resume once the visible page retries world discovery.
function createRetryHarness(){
  let clock=0,nextId=1;
  const timers=new Map(),windowEvents={},documentEvents={};
  const retryHost=new Element("div");retryHost.id="quickActions";
  const retryHead=new Element("head");
  const engine={scenes:[]};
  const retryWindow={
    BABYLON:{Engine:{Instances:[engine]}},
    __ELSN_CAMERA_CONTROL:{setMode(){return true;}},
    performance:{now:()=>clock},
    addEventListener(type,handler){(windowEvents[type] ||= []).push(handler);},
    setTimeout(callback,delay){const id=nextId++;timers.set(id,{callback,delay:Number(delay),active:true});return id;},
    clearTimeout(id){const timer=timers.get(id);if(timer)timer.active=false;}
  };
  const retryDocument={
    readyState:"complete",hidden:false,body:{classList:{contains:()=>false}},head:retryHead,
    addEventListener(type,handler){(documentEvents[type] ||= []).push(handler);},
    getElementById(id){if(id==="quickActions")return retryHost;if(id==="map")return {};if(id==="norse-single-menu-styles")return retryHead.children.find(x=>x.id===id)||null;return null;},
    createElement(tag){return new Element(tag);}
  };
  const retrySandbox={window:retryWindow,document:retryDocument,MutationObserver:MockMutationObserver,console};
  vm.runInNewContext(navigationSource,retrySandbox,{filename:"navigation-suite-retry.js"});
  const pending=()=>[...timers.values()].filter(timer=>timer.active);
  const fireNext=()=>{
    const entry=[...timers.entries()].find(([,timer])=>timer.active);
    assert.ok(entry,"A bounded discovery retry should be scheduled.");
    const [id,timer]=entry;timer.active=false;clock+=timer.delay;timer.callback();return timer.delay;
  };
  return {clock:()=>clock,pending,fireNext,engine,retryWindow,retryDocument,windowEvents,documentEvents,retryHost,timers};
}
const retryHarness=createRetryHarness();
assert.equal(retryHarness.pending().length,1,"A missing Babylon scene must schedule a single retry.");
assert.equal(retryHarness.pending()[0].delay,500,"The first discovery retry must preserve the short initial delay.");
assert.deepEqual([retryHarness.fireNext(),retryHarness.fireNext(),retryHarness.fireNext(),retryHarness.fireNext(),retryHarness.fireNext()],[500,1000,2000,4000,5000],
  "World discovery retries must use capped exponential backoff.");
let safety=0;
while(retryHarness.pending().length&&safety++<200)retryHarness.fireNext();
assert.ok(safety<200,"The startup retry budget must be finite.");
assert.equal(retryHarness.pending().length,0,"The retry loop must stop scheduling timers after its maximum wait.");
let retryStatus=retryHarness.retryWindow.__NorseNavigationSuite.getStatus();
assert.equal(retryStatus.worldReady,false);
assert.equal(retryStatus.retryExpired,true,"The status must expose an exhausted scene-discovery budget.");
assert.ok(retryStatus.retryCount>5);

// When the browser becomes visible again, a fresh bounded attempt is allowed and succeeds.
retryHarness.engine.scenes.push({isDisposed:false,activeCamera:{}});
retryHarness.retryDocument.hidden=false;
retryHarness.documentEvents.visibilitychange[0]();
retryStatus=retryHarness.retryWindow.__NorseNavigationSuite.getStatus();
assert.equal(retryStatus.worldReady,true,"A late Babylon scene must mount navigation after a visibility retry.");
assert.equal(retryStatus.retryExpired,false);
assert.equal(retryHarness.retryHost.children.length,2);

const pagehideHarness=createRetryHarness();
const pendingTimer=pagehideHarness.pending()[0];
pagehideHarness.windowEvents.pagehide[0]();
assert.equal(pendingTimer.active,false,"Leaving the page must clear the pending retry timeout.");
assert.equal(pagehideHarness.retryWindow.__NorseNavigationSuite.state.disposed,true);
assert.equal(pagehideHarness.pending().length,0);

console.log("NAVIGATION SUITE TESTS PASSED: preserved menu/camera controls, bounded scene retry, visibility recovery and pagehide cleanup.");
