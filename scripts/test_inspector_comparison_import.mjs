import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT=process.cwd();
const TMP=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP||'/tmp','elsn-comparison-browser-'));
const ZIP=path.join(TMP,'ELSN-comparativa-16-parejas-fixture.zip');
let server=null,browser=null;
const pageErrors=[];

function crc32(buffer){
  let crc=0xffffffff;
  for(const byte of buffer){
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return (crc^0xffffffff)>>>0;
}
function makeZip(entries){
  const local=[],central=[];
  let offset=0;
  for(const entry of entries){
    const name=Buffer.from(entry.name,'utf8'),data=Buffer.from(entry.data),crc=crc32(data);
    const header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50,0);header.writeUInt16LE(20,4);
    header.writeUInt16LE(0,6);header.writeUInt16LE(0,8);
    header.writeUInt32LE(crc,14);header.writeUInt32LE(data.length,18);
    header.writeUInt32LE(data.length,22);header.writeUInt16LE(name.length,26);
    local.push(header,name,data);
    const record=Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50,0);record.writeUInt16LE(20,4);record.writeUInt16LE(20,6);
    record.writeUInt16LE(0,8);record.writeUInt16LE(0,10);record.writeUInt32LE(crc,16);
    record.writeUInt32LE(data.length,20);record.writeUInt32LE(data.length,24);
    record.writeUInt16LE(name.length,28);record.writeUInt16LE(0,30);record.writeUInt16LE(0,32);
    record.writeUInt16LE(0,34);record.writeUInt16LE(0,36);record.writeUInt32LE(0,38);
    record.writeUInt32LE(offset,42);
    central.push(record,name);
    offset+=header.length+name.length+data.length;
  }
  const centralBytes=Buffer.concat(central),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(0,4);end.writeUInt16LE(0,6);
  end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(centralBytes.length,12);end.writeUInt32LE(offset,16);end.writeUInt16LE(0,20);
  return Buffer.concat([...local,centralBytes,end]);
}
const py=[
'import sys',
'from pathlib import Path',
'from PIL import Image,ImageDraw',
'out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)',
'for seed in range(32):',
' im=Image.new("RGB",(1704,960),(16+seed*3,45+seed*2,62+seed))',
' d=ImageDraw.Draw(im)',
' d.rectangle((0,470,1704,960),fill=(156+seed,131+seed//2,92+seed//3))',
' for i in range(18):',
'  y=480+i*24+(seed%5)*3',
'  d.arc((-200,y-70,1850,y+130),180,360,fill=(220-seed,220-seed,210-seed),width=2+(i%3))',
' d.ellipse((1180-seed*4,100+seed*2,1320-seed*4,240+seed*2),fill=(238,194,124))',
' d.text((40,40),"COASTAL FIXTURE "+str(seed),fill=(255,255,255))',
' im.save(out/("capture-"+str(seed)+".png"),format="PNG",optimize=True)',
'for seed in range(16):',
' im=Image.new("RGB",(1704,960),(28+seed*4,18+seed*2,30+seed*3))',
' d=ImageDraw.Draw(im);d.rectangle((0,0,1703,959),outline=(255,220,100),width=10)',
' d.text((40,40),"DIFFERENCE "+str(seed),fill=(255,255,255))',
' im.save(out/("difference-"+str(seed)+".jpg"),format="JPEG",quality=82,optimize=True)'
].join('\n');

try{
  const process=spawn('python3',['-c',py,TMP],{stdio:'inherit'});
  const exitCode=await new Promise((resolve,reject)=>{process.on('error',reject);process.on('exit',resolve);});
  if(exitCode!==0)throw new Error('Python fixture image generation failed: '+exitCode);
  const entries=[],phases=[['dawn',6],['noon',12],['dusk',18],['midnight',0]];
  const zones=[
    ['coast-island-01-surf-foam','Isla 01 — Espuma y rompiente',1,'surf-foam'],
    ['coast-island-01-wet-dry-transition','Isla 01 — Arena húmeda y seca',1,'wet-dry-transition'],
    ['coast-island-02-surf-foam','Isla 02 — Espuma y rompiente',2,'surf-foam'],
    ['coast-island-02-wet-dry-transition','Isla 02 — Arena húmeda y seca',2,'wet-dry-transition']
  ];
  const pairs=[],zoneRecords=[];
  let imageIndex=0,differenceIndex=0;
  for(let zi=0;zi<zones.length;zi++){
    const [zoneId,label,island,profile]=zones[zi],phaseRecords=[];
    for(let pi=0;pi<phases.length;pi++){
      const [phase,hour]=phases[pi];
      const beforePath='before/'+zoneId+'/'+phase+'.png';
      const afterPath='after/'+zoneId+'/'+phase+'.png';
      const before=fs.readFileSync(path.join(TMP,'capture-'+imageIndex+'.png'));imageIndex++;
      const after=fs.readFileSync(path.join(TMP,'capture-'+imageIndex+'.png'));imageIndex++;
      const diffPath='previews/'+zoneId+'-'+phase+'-difference.jpg';
      const difference=fs.readFileSync(path.join(TMP,'difference-'+differenceIndex+'.jpg'));differenceIndex++;
      const camera={x:10+island,y:3.4,z:20+zi,targetX:0,targetY:0.16,targetZ:0};
      function capture(file,buffer){
        return {file,bytes:buffer.length,sha256:crypto.createHash('sha256').update(buffer).digest('hex'),
          width:1704,height:960,camera,cameraVerified:true,hour,tide:'natural',
          waterReadback:{oceanTime:hour,tide:{mode:'natural'}}};
      }
      const bcap=capture(beforePath,before),acap=capture(afterPath,after);
      phaseRecords.push({id:phase,hour,before:bcap,after:acap,
        comparison:{changedPixelRatio:0.12+pi*0.01,meanAbsoluteRgbDelta:2.5+pi}});
      pairs.push({zoneId,zoneLabel:label,island,profile,phase,hour,before:beforePath,after:afterPath,
        cameraVerified:true,resolution:'1704×960',changedPixelRatio:0.12+pi*0.01,meanAbsoluteRgbDelta:2.5+pi});
      entries.push({name:'elsn-comparativa-16-parejas/'+beforePath,data:before});
      entries.push({name:'elsn-comparativa-16-parejas/'+afterPath,data:after});
      entries.push({name:'elsn-comparativa-16-parejas/'+diffPath,data:difference});
    }
    zoneRecords.push({id:zoneId,label,islandIndex:island-1,capturePurpose:profile,phases:phaseRecords});
  }
  const manifest={schema:3,builds:{before:{build:'0.6.407'},after:{build:'0.6.409'}},
    capturePlan:{scope:'capture-batch',selectedIslands:[1,2]},zones:zoneRecords,
    captureValidation:{status:'passed',verifiedPairs:16,verifiedImages:32,sha256VerifiedImages:32,
      sourceArchiveVerifiedImages:104,cameraSynchronizedPairs:16,resolution:'1704x960'}};
  const viewer={title:'EL SIN NOMBRE · Arena costera · Antes / Después',
    beforeBuild:'0.6.407 · Capturas originales',afterBuild:'0.6.409 · Capturas nuevas',
    resolution:'1704 × 960',pairs};
  const verification={status:'passed',archiveImages:104,archiveHashesVerified:104,
    selectedPairs:16,selectedImages:32,cameraMatches:16,resolution:'1704x960',
    beforeBuild:'0.6.407',afterBuild:'0.6.409'};
  entries.push({name:'elsn-comparativa-16-parejas/manifest.json',data:Buffer.from(JSON.stringify(manifest))});
  entries.push({name:'elsn-comparativa-16-parejas/viewer-data.json',data:Buffer.from(JSON.stringify(viewer))});
  entries.push({name:'elsn-comparativa-16-parejas/verification.json',data:Buffer.from(JSON.stringify(verification))});
  entries.push({name:'elsn-comparativa-16-parejas/fixture-padding.bin',data:crypto.randomBytes(512000)});
  fs.writeFileSync(ZIP,makeZip(entries));

  server=http.createServer((req,res)=>{
    let pathname;
    try{pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);}catch(_){res.writeHead(400).end();return;}
    const relative=pathname.replace(/^\/+/,'');
    const target=path.resolve(ROOT,relative||'index.html');
    if(!target.startsWith(ROOT+path.sep)&&target!==ROOT){res.writeHead(403).end();return;}
    fs.readFile(target,(error,data)=>{
      if(error){res.writeHead(404).end('Not found');return;}
      const ext=path.extname(target).toLowerCase();
      const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
        '.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml',
        '.png':'image/png','.jpg':'image/jpeg'};
      res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream','Cache-Control':'no-store'});
      res.end(data);
    });
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1536,height:864},deviceScaleFactor:1});
  const page=await context.newPage();
  page.on('pageerror',error=>pageErrors.push(String(error)));
  await page.route('https://api.github.com/**',route=>route.fulfill({
    status:200,contentType:'application/json',
    headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},
    body:JSON.stringify(route.request().url().includes('/actions/runs?')?{workflow_runs:[]}:{jobs:[]})
  }));
  await page.route('https://raw.githubusercontent.com/**',route=>route.fulfill({
    status:404,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'
  }));
  await page.goto(base+'/inspector/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#wbTabButtonCapturas').click();
  await page.locator('#wbTabCapturas').waitFor({state:'visible',timeout:15000});
  await page.locator('#compareImportZip').setInputFiles(ZIP);
  await page.waitForFunction(()=>document.getElementById('compareImportStatus')?.textContent.includes('Comparación guardada en este dispositivo'),null,{timeout:60000});
  await page.waitForFunction(()=>{
    const stage=document.getElementById('compareStage');
    const before=document.getElementById('beforeImage'),after=document.getElementById('afterImage');
    return stage?.dataset.ready==='true'&&before?.naturalWidth===1704&&after?.naturalWidth===1704;
  },null,{timeout:60000});
  const desktopLayout=await page.evaluate(()=>{
    const rect=selector=>{const el=document.querySelector(selector);if(!el)return null;const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
    const stage=document.getElementById('compareStage');
    return {
      stage:rect('#compareStage'),
      toolbar:rect('.capture-side-controls .capture-viewer-toolbar'),
      slider:rect('.capture-side-controls .capture-slider-panel'),
      phase:rect('.capture-phase-section'),
      gallery:rect('.capture-island-gallery'),
      lab:rect('.capture-lab'),
      objectFit: getComputedStyle(document.getElementById('beforeImage')).objectFit,
      phaseColumns:getComputedStyle(document.querySelector('.capture-phase-tabs')).gridTemplateColumns
    };
  });
  assert.ok(desktopLayout.stage&&desktopLayout.stage.width>=900&&desktopLayout.stage.height>=500,
    'DeX desktop capture must occupy a large landscape area instead of a narrow centered strip: '+JSON.stringify(desktopLayout));
  assert.ok(desktopLayout.toolbar.left>=desktopLayout.stage.right-4&&desktopLayout.slider.left>=desktopLayout.stage.right-4,
    'Save, side-by-side, enlarge and before/after slider controls must remain in the right-hand rail beside the capture: '+JSON.stringify(desktopLayout));
  assert.ok(desktopLayout.phase&&desktopLayout.phase.left>=desktopLayout.stage.right-4,
    'The time-of-day selector must sit beside the capture in the right-hand column: '+JSON.stringify(desktopLayout));
  assert.ok(desktopLayout.gallery&&desktopLayout.gallery.top>=desktopLayout.stage.bottom-2&&desktopLayout.gallery.left<=desktopLayout.lab.left+24&&desktopLayout.gallery.width>=desktopLayout.lab.width-50,
    'The full island photo carousel must remain below the comparison and span the complete work area: '+JSON.stringify(desktopLayout));
  assert.ok(desktopLayout.stage.bottom<=864+2,
    'The large 16:9 capture must fit in the visible 1536x864 DeX viewport instead of continuing below the fold: '+JSON.stringify(desktopLayout));
  assert.equal(desktopLayout.objectFit,'contain','The full 16:9 capture must remain visible in the expanded desktop frame without crop or distortion.');
  assert.equal(await page.locator('#compareZone option').count(),4,'Four coastal zones must be selectable.');
  assert.equal(await page.locator('[data-phase]:not([disabled])').count(),4,'All four hour tabs must be available.');
  assert.equal(await page.locator('#differenceToggle').isEnabled(),true,'Difference map control must be available.');
  await page.locator('#compareRange').evaluate(el=>{el.value='27';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.match(await page.locator('#afterImage').evaluate(el=>el.style.clipPath),/27%/,'Slider must move the comparison boundary.');
  await page.locator('.capture-selection-details').evaluate(el=>{el.open=true;});
  await page.locator('#compareZoneTrigger').click();
  await page.locator('#compareZoneMenu').waitFor({state:'visible',timeout:5000});
  await page.locator('[data-compare-zone-option]').nth(1).click();
  await page.waitForFunction(()=>document.getElementById('compareStage')?.dataset.ready==='true',null,{timeout:30000});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#wbTabButtonCapturas').click();
  await page.locator('#wbTabCapturas').waitFor({state:'visible',timeout:15000});
  await page.waitForFunction(()=>document.getElementById('compareImportStatus')?.textContent.includes('recuperada automáticamente'),null,{timeout:60000});
  await page.waitForFunction(()=>{
    const stage=document.getElementById('compareStage');
    const before=document.getElementById('beforeImage'),after=document.getElementById('afterImage');
    return stage?.dataset.ready==='true'&&before?.naturalWidth===1704&&after?.naturalWidth===1704;
  },null,{timeout:60000});
  assert.equal(await page.locator('#compareZone option').count(),4,'Imported zones must persist after reload.');

  // A separate browser profile proves that a trusted, published Inspector run
  // loads its captures directly from inspector-status without selecting a ZIP.
  const remoteContext=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const remotePage=await remoteContext.newPage();
  remotePage.on('pageerror',error=>pageErrors.push(String(error)));
  const remoteRunId=9099,zoneId='coast-island-01-close-up';
  const phaseIds=['dawn','noon','dusk','midnight'];
  const publishedUrls={before:{},after:{},difference:{}};
  const imagePayloads=new Map();
  for(let i=0;i<phaseIds.length;i++){
    const phase=phaseIds[i];
    for(const kind of ['before','after','difference']){
      const isDifference=kind==='difference';
      const filename='runs/'+remoteRunId+'/previews/'+zoneId+'/'+phase+'-'+kind+(isDifference?'.jpg':'.png');
      const source=path.join(TMP,isDifference?'difference-'+i+'.jpg':'capture-'+(i*2+(kind==='after'?1:0))+'.png');
      imagePayloads.set(filename,fs.readFileSync(source));
      publishedUrls[kind][phase]='https://raw.githubusercontent.com/bonillamarquezpablo-lab/Minimo-android/inspector-status/'+filename;
    }
  }
  const remoteRows=phaseIds.map((phase,i)=>({
    id:phase,hour:[6,12,18,0][i],
    before:{cameraVerified:true,width:1704,height:960},
    after:{cameraVerified:true,width:1704,height:960},
    comparison:{changedPixelRatio:.41,meanAbsoluteRgbDelta:8.2}
  }));
  const publishedPersistence={
    status:'published',completeness:'complete',zones:1,assets:12,
    historyUrl:'https://github.com/bonillamarquezpablo-lab/Minimo-android/tree/inspector-status/runs/'+remoteRunId+'/previews'
  };
  const remoteManifest={
    finishedAt:new Date().toISOString(),level:'deep',
    builds:{before:{build:'0.6.407'},after:{build:'0.6.409'}},
    capturePersistence:publishedPersistence,
    results:{beforeAfter:{
      builds:{before:{build:'0.6.407'},after:{build:'0.6.409'}},
      zones:[{id:zoneId,label:'Isla 01 — Arena y espuma · detalle',islandIndex:0,phases:remoteRows}],
      previews:{[zoneId]:{...publishedUrls,phases:remoteRows.map(row=>({id:row.id,hour:row.hour,comparison:row.comparison}))}},
      previewPersistence:publishedPersistence
    }}
  };
  const remoteRun={
    id:remoteRunId,run_number:99,name:'Laboratorio nocturno y agentes especialistas — EL SIN NOMBRE',
    path:'.github/workflows/coastal-reference.yml',status:'completed',conclusion:'success',
    created_at:new Date().toISOString(),run_started_at:new Date().toISOString(),
    html_url:'https://github.com/bonillamarquezpablo-lab/Minimo-android/actions/runs/'+remoteRunId
  };
  await remotePage.route('https://api.github.com/**',route=>{
    const url=new URL(route.request().url());
    const body=url.pathname.endsWith('/actions/runs')?{workflow_runs:[remoteRun]}:
      url.pathname.endsWith('/jobs')?{jobs:[]}:{};
    return route.fulfill({status:200,contentType:'application/json',
      headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},
      body:JSON.stringify(body)});
  });
  const archiveRunId=8088;
  const archiveZones=Array.from({length:26},(_,index)=>{
    const id='archive-zone-'+String(index+1).padStart(2,'0');
    return {id,label:'Isla '+(index+1)+' — archivo original '+(index<13?'espuma':'arena'),islandIndex:index%13,
      phases:remoteRows.map(row=>({...row}))};
  });
  const archivePreviews=Object.fromEntries(archiveZones.map(zone=>[zone.id,{...publishedUrls}]));
  const archiveIndex={
    schema:1,runId:String(archiveRunId),builds:remoteManifest.results.beforeAfter.builds,
    zones:archiveZones,previews:archivePreviews,
    previewPersistence:{status:'published',completeness:'complete',complete:true,zones:26,assets:312,
      historyUrl:'https://github.com/bonillamarquezpablo-lab/Minimo-android/tree/inspector-status/runs/'+archiveRunId+'/previews'}
  };
  const focusZones=Array.from({length:4},(_,index)=>{
    const id='focus-zone-'+(index+1);
    return {id,label:'Isla '+(index<2?5:6)+' — '+(index%2?'Arena húmeda y seca':'Espuma y rompiente'),islandIndex:index<2?4:5,
      sourceOriginalRunId:String(archiveRunId),sourceOriginalZoneId:'archive-zone-'+String(index+1).padStart(2,'0'),
      phases:remoteRows.map(row=>({...row,before:{...row.before,referenceCameraVerified:true},after:{...row.after,referenceCameraVerified:true}}))};
  });
  const focusPreviews=Object.fromEntries(focusZones.map(zone=>[zone.id,{...publishedUrls}]));
  const focusIndex={
    schema:1,runId:String(remoteRunId),sourceOriginalRunId:String(archiveRunId),
    capturePlan:{scope:'matched-original-16',referenceRunId:String(archiveRunId)},
    builds:remoteManifest.results.beforeAfter.builds,zones:focusZones,previews:focusPreviews,
    previewPersistence:{status:'published',completeness:'complete',complete:true,zones:4,assets:48,
      historyUrl:remoteManifest.results.beforeAfter.previewPersistence.historyUrl}
  };
  const catalog={schema:1,original:{runId:String(archiveRunId),pairCount:104,indexPath:'runs/'+archiveRunId+'-comparison.json'},
    focused:{runId:String(remoteRunId),sourceOriginalRunId:String(archiveRunId),pairCount:16,matchedCameras:true,indexPath:'runs/'+remoteRunId+'-comparison.json'}};
  await remotePage.route('https://raw.githubusercontent.com/**',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.endsWith('/comparison-catalog.json')){
      return route.fulfill({status:200,contentType:'application/json',
        headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:JSON.stringify(catalog)});
    }
    if(url.pathname.endsWith('/runs/'+archiveRunId+'-comparison.json')){
      return route.fulfill({status:200,contentType:'application/json',
        headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:JSON.stringify(archiveIndex)});
    }
    if(url.pathname.endsWith('/runs/'+remoteRunId+'-comparison.json')){
      return route.fulfill({status:200,contentType:'application/json',
        headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:JSON.stringify(focusIndex)});
    }
    const filename=url.pathname.split('/inspector-status/')[1];
    const payload=imagePayloads.get(filename);
    return payload
      ?route.fulfill({status:200,contentType:filename.endsWith('.jpg')?'image/jpeg':'image/png',
        headers:{'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'},body:payload})
      :route.fulfill({status:404,headers:{'Access-Control-Allow-Origin':'*'},body:'missing'});
  });
  await remotePage.goto(base+'/inspector/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await remotePage.locator('#wbTabButtonCapturas').click();
  await remotePage.locator('#wbTabCapturas').waitFor({state:'visible',timeout:15000});
  await remotePage.waitForFunction(()=>document.getElementById('compareImportDetails')?.textContent.includes('Archivo original: 104 parejas'),null,{timeout:30000});
  await remotePage.waitForFunction(()=>{
    const stage=document.getElementById('compareStage');
    const before=document.getElementById('beforeImage'),after=document.getElementById('afterImage');
    return stage?.dataset.ready==='true'&&before?.naturalWidth===1704&&after?.naturalWidth===1704;
  },null,{timeout:30000});
  assert.equal(await remotePage.locator('#compareZone option').count(),30,'The original 104 set and the matched 16 close-ups must appear together without a ZIP.');
  assert.match(await remotePage.locator('#compareImportDetails').textContent(),/Archivo original: 104 parejas/);
  assert.match(await remotePage.locator('#compareImportDetails').textContent(),/Primeros planos enlazados: 16 parejas/);

  // The generation identity and audit disclosure must live inside the same scrolling slot as the gallery.
  const auditPlacement=await remotePage.evaluate(()=>{
    const slot=document.getElementById('captureComparisonSlot');
    const lab=slot?.querySelector('.capture-lab');
    const audit=document.getElementById('captureAutoDetails');
    const identity=document.getElementById('captureGenerationIdentity');
    return {
      auditParent:audit?.parentElement?.id||'',
      identityParent:identity?.parentElement?.id||'',
      labIndex:lab?[...slot.children].indexOf(lab):-1,
      auditIndex:audit?[...slot.children].indexOf(audit):-1,
      identityIndex:identity?[...slot.children].indexOf(identity):-1
    };
  });
  assert.equal(auditPlacement.auditParent,'captureComparisonSlot',
    'The technical audit must be in the comparison content flow, not overlaying the gallery.');
  assert.equal(auditPlacement.identityParent,'captureComparisonSlot',
    'The latest-generation identity must be in the same comparison content flow.');
  assert.ok(auditPlacement.labIndex>=0&&auditPlacement.auditIndex>auditPlacement.labIndex,
    'The audit disclosure must follow the comparison gallery in normal document order.');

  // Mouse drag must scroll the photo carousel continuously without selecting a card.
  const mouseGallery=remotePage.locator('#captureRecentGrid');
  await mouseGallery.scrollIntoViewIfNeeded();
  const galleryGeometry=await mouseGallery.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,left:el.scrollLeft}));
  assert.ok(galleryGeometry.scrollWidth>galleryGeometry.width+100,
    'The published island gallery fixture must overflow horizontally for drag testing: '+JSON.stringify(galleryGeometry));
  const selectedBeforeDrag=await mouseGallery.locator('.capture-island-card.is-selected').getAttribute('data-recent-zone');
  const galleryBox=await mouseGallery.boundingBox();
  assert.ok(galleryBox&&galleryBox.width>100,'The island carousel must have a usable pointer target.');
  await remotePage.evaluate(()=>{
    window.__galleryDragTrace=[];
    for(const type of ['pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup','click']){
      window.addEventListener(type,event=>{
        const target=event.target instanceof Element?event.target:null;
        const grid=document.getElementById('captureRecentGrid');
        window.__galleryDragTrace.push({
          type,pointerType:event.pointerType||null,button:event.button??null,
          target:target?target.tagName.toLowerCase()+(target.id?'#'+target.id:'')+'.'+String(target.className?.baseVal||target.className||'').toString().replace(/\\s+/g,'.'):'',
          insideGrid:!!target?.closest('#captureRecentGrid'),scrollLeft:grid?.scrollLeft??null
        });
      },true);
    }
  });
  await remotePage.mouse.move(galleryBox.x+galleryBox.width*.82,galleryBox.y+galleryBox.height*.5);
  await remotePage.mouse.down();
  await remotePage.mouse.move(galleryBox.x+galleryBox.width*.38,galleryBox.y+galleryBox.height*.5,{steps:14});
  await remotePage.mouse.up();
  const galleryAfterDrag=await mouseGallery.evaluate(el=>({left:el.scrollLeft,dragging:el.classList.contains('is-mouse-dragging')}));
  const galleryDragDiagnostics=await remotePage.evaluate(()=>{
    const grid=document.getElementById('captureRecentGrid');
    const box=grid?.getBoundingClientRect();
    const x=box?box.left+box.width*.82:0,y=box?box.top+box.height*.5:0;
    const target=box?document.elementFromPoint(x,y):null;
    const details=document.getElementById('captureAutoDetails');
    const summary=details?.querySelector('summary');
    const brief=el=>{if(!el)return null;const r=el.getBoundingClientRect(),c=getComputedStyle(el);return {x:r.x,y:r.y,width:r.width,height:r.height,position:c.position,zIndex:c.zIndex,display:c.display,pointerEvents:c.pointerEvents,transform:c.transform};};
    return {hitTarget:target?target.tagName.toLowerCase()+(target.id?'#'+target.id:'')+'.'+String(target.className?.baseVal||target.className||'').toString().replace(/\\s+/g,'.'):'none',
      hitInsideGrid:!!target?.closest('#captureRecentGrid'),detailsOpen:details?.open,details:brief(details),summary:brief(summary),grid:brief(grid),
      trace:window.__galleryDragTrace||[]};
  });
  assert.ok(galleryAfterDrag.left>galleryGeometry.left+40,
    'Dragging the island photo strip must scroll it continuously with the mouse: '+JSON.stringify({galleryGeometry,galleryAfterDrag,galleryDragDiagnostics}));
  assert.equal(galleryAfterDrag.dragging,false,'The carousel must release its dragging state when the mouse is released.');
  assert.equal(await mouseGallery.locator('.capture-island-card.is-selected').getAttribute('data-recent-zone'),selectedBeforeDrag,
    'Dragging the carousel must not accidentally select a different island.');

  // A normal click must still select an island after drag support is enabled.
  const clickCard=mouseGallery.locator('.capture-island-card').first();
  const clickedZone=await clickCard.getAttribute('data-recent-zone');
  await clickCard.click();
  await remotePage.waitForFunction(zone=>document.getElementById('compareZone')?.value===zone,clickedZone,{timeout:10000});
  assert.equal(await remotePage.locator('#compareZone').inputValue(),clickedZone,
    'A click without a drag must continue to select the chosen island.');

  // The before/after stage must track a held mouse continuously, not only isolated clicks.
  await remotePage.locator('#compareStage').scrollIntoViewIfNeeded();
  const stageBox=await remotePage.locator('#compareStage').boundingBox();
  assert.ok(stageBox&&stageBox.width>200,'The before/after stage must expose a draggable pointer area.');
  await remotePage.mouse.move(stageBox.x+stageBox.width*.24,stageBox.y+stageBox.height*.5);
  await remotePage.mouse.down();
  await remotePage.mouse.move(stageBox.x+stageBox.width*.72,stageBox.y+stageBox.height*.5,{steps:14});
  await remotePage.mouse.up();
  const draggedPosition=Number(await remotePage.locator('#compareRange').inputValue());
  assert.ok(draggedPosition>65&&draggedPosition<80,
    'Holding and dragging across the comparison image must move the divider continuously: '+draggedPosition);
  assert.equal(await remotePage.locator('#compareStage').evaluate(el=>el.classList.contains('is-dragging')),false,
    'The comparison stage must leave dragging state on mouse release.');

  const compactStatusText=await remotePage.locator('#compareImportStatus').textContent();
  assert.match(compactStatusText,/vistas guardadas/);
  assert.doesNotMatch(compactStatusText,/Archivo original|LOTE #|REV /);
  assert.ok(compactStatusText.trim().length<90,
    'The visible capture status must contain only a short summary: '+compactStatusText);
  assert.equal(await remotePage.locator('#captureAutoDetails').evaluate(el=>el.open),false,
    'The technical audit must start collapsed so it does not occupy the comparison viewport.');
  assert.ok(await remotePage.locator('#captureAutoDetails summary').count()===1,
    'The short status must remain available as the details disclosure control.');
  assert.match(await remotePage.locator('#compareZone option').first().textContent(),/^PRIMEROS PLANOS ENLAZADOS ·/);
  await remotePage.locator('#compareRange').evaluate(el=>{el.value='63';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.match(await remotePage.locator('#afterImage').evaluate(el=>el.style.clipPath),/63%/,'Remote published images must drive the comparison slider.');
  const remoteBox=await remotePage.locator('#compareStage').boundingBox();
  const remoteStyle=await remotePage.evaluate(()=>{
    const stage=document.getElementById('compareStage');
    const before=document.getElementById('beforeImage');
    const compare=document.getElementById('comparativa');
    const nav=compare?.querySelector('.capture-nav-tabs');
    const gallery=document.getElementById('captureRecentGrid');
    const options=compare?.querySelector('.capture-selection-details');
    return {
      aspectRatio:getComputedStyle(stage).aspectRatio,
      height:getComputedStyle(stage).height,
      minHeight:getComputedStyle(stage).minHeight,
      maxHeight:getComputedStyle(stage).maxHeight,
      beforeObjectFit:getComputedStyle(before).objectFit,
      navPosition:nav?getComputedStyle(nav).position:null,
      documentWidth:document.documentElement.scrollWidth,
      viewportWidth:document.documentElement.clientWidth,
      compareWidth:compare?.scrollWidth,
      compareClientWidth:compare?.clientWidth,
      compareTouchAction:getComputedStyle(stage).touchAction,
      galleryBeforeOptions:!!(gallery&&options&&gallery.compareDocumentPosition(options)&Node.DOCUMENT_POSITION_FOLLOWING),
      optionsClosed:options?.open===false
    };
  });
  assert.ok(remoteBox&&Math.abs(remoteBox.width/remoteBox.height-16/9)<0.12,
    'Mobile comparison viewer must keep its 16:9 capture ratio without tall empty bands: '+JSON.stringify({remoteBox,remoteStyle}));
  assert.equal(remoteStyle.beforeObjectFit,'contain',
    'Mobile before/after images must show the entire 16:9 capture, not crop or zoom into it: '+JSON.stringify(remoteStyle));
  assert.equal(remoteStyle.navPosition,'static',
    'The Capturas section tabs must not stick over the back-to-center control or cover the content.');
  assert.ok(remoteStyle.documentWidth<=remoteStyle.viewportWidth+2&&
    remoteStyle.compareWidth<=remoteStyle.compareClientWidth+2,
    'The Capturas page must not create horizontal scrolling on a phone: '+JSON.stringify(remoteStyle));
  assert.ok(remoteStyle.galleryBeforeOptions&&remoteStyle.optionsClosed,
    'The island carousel must follow the selected image and secondary controls must start collapsed: '+JSON.stringify(remoteStyle));
  assert.equal(remoteStyle.compareTouchAction,'pan-y pinch-zoom',
    'The mobile comparison must reserve horizontal gestures for the divider while preserving vertical scroll and pinch zoom: '+JSON.stringify(remoteStyle));

  // Exercise actual touch input through Chromium's input pipeline, not synthetic DOM events.
  const touchSession=await remoteContext.newCDPSession(remotePage);
  async function touchSwipe(selector,startX,endX,startY,endY){
    const target=remotePage.locator(selector);
    await target.scrollIntoViewIfNeeded();
    const box=await target.boundingBox();
    assert.ok(box&&box.width>80&&box.height>30,'Touch target must have a usable visible area: '+selector);
    const from={x:box.x+box.width*startX,y:box.y+box.height*startY};
    const to={x:box.x+box.width*endX,y:box.y+box.height*endY};
    await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,...from}]});
    for(let step=1;step<=12;step++){
      const progress=step/12;
      await touchSession.send('Input.dispatchTouchEvent',{
        type:'touchMove',
        touchPoints:[{id:1,x:from.x+(to.x-from.x)*progress,y:from.y+(to.y-from.y)*progress}]
      });
    }
    await touchSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await remotePage.waitForTimeout(120);
  }

  // A finger swipe must move the native horizontal carousel without selecting a photo.
  const mobileGallery=remotePage.locator('#captureRecentGrid');
  await mobileGallery.scrollIntoViewIfNeeded();
  const mobileGalleryBefore=await mobileGallery.evaluate(el=>({
    left:el.scrollLeft,width:el.clientWidth,scrollWidth:el.scrollWidth,
    selected:el.querySelector('.capture-island-card.is-selected')?.getAttribute('data-recent-zone')
  }));
  assert.ok(mobileGalleryBefore.scrollWidth>mobileGalleryBefore.width+40,
    'The mobile photo carousel must have horizontal overflow for a finger swipe: '+JSON.stringify(mobileGalleryBefore));
  await touchSwipe('#captureRecentGrid',.82,.22,.5,.5);
  const mobileGalleryAfter=await mobileGallery.evaluate(el=>({
    left:el.scrollLeft,selected:el.querySelector('.capture-island-card.is-selected')?.getAttribute('data-recent-zone')
  }));
  assert.ok(mobileGalleryAfter.left>mobileGalleryBefore.left+20,
    'A horizontal finger swipe must scroll the photo carousel: '+JSON.stringify({mobileGalleryBefore,mobileGalleryAfter}));
  assert.equal(mobileGalleryAfter.selected,mobileGalleryBefore.selected,
    'A finger swipe must not accidentally select another island: '+JSON.stringify({mobileGalleryBefore,mobileGalleryAfter}));

  // A horizontal finger drag over the actual comparison stage must move its divider continuously.
  await remotePage.locator('#compareStage').scrollIntoViewIfNeeded();
  await remotePage.locator('#compareRange').evaluate(el=>{el.value='20';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await touchSwipe('#compareStage',.22,.74,.5,.5);
  const touchDraggedPosition=Number(await remotePage.locator('#compareRange').inputValue());
  assert.ok(touchDraggedPosition>65&&touchDraggedPosition<80,
    'A horizontal finger drag must move the before/after divider continuously: '+touchDraggedPosition);

  // Expand the real metrics drawer so the pane has content to scroll, then test a vertical finger gesture.
  const metricsDrawer=remotePage.locator('#captureViewCompare details.capture-metrics');
  await metricsDrawer.evaluate(el=>{el.open=true;});
  assert.equal(await metricsDrawer.evaluate(el=>el.open),true,
    'The mobile metrics drawer must remain accessible and expandable before testing vertical scroll.');
  const compareScrollPanel=remotePage.locator('#captureViewCompare');
  await compareScrollPanel.evaluate(el=>{el.scrollTop=0;});
  const scrollBeforeTouch=await compareScrollPanel.evaluate(el=>({
    top:el.scrollTop,maxTop:el.scrollHeight-el.clientHeight
  }));
  assert.ok(scrollBeforeTouch.maxTop>20,
    'The mobile comparison pane must retain vertical overflow for touch scrolling: '+JSON.stringify(scrollBeforeTouch));
  await touchSwipe('#compareStage',.5,.5,.78,.22);
  const scrollAfterTouch=await compareScrollPanel.evaluate(el=>el.scrollTop);
  assert.ok(scrollAfterTouch>scrollBeforeTouch.top+10,
    'A vertical finger gesture must continue scrolling the comparison pane instead of being trapped by the divider: '+JSON.stringify({scrollBeforeTouch,scrollAfterTouch}));

  // Advanced precision tools remain collapsed and do not increase the initial workbench height.
  const precision=remotePage.locator('details.capture-precision-tools');
  assert.equal(await precision.count(),1,'The advanced precision drawer must be present exactly once.');
  assert.equal(await precision.evaluate(el=>el.open),false,'Advanced tools must start folded to preserve the same screen footprint.');
  await precision.locator('summary').click();
  assert.equal(await precision.evaluate(el=>el.open),true,'The precision drawer must expand on demand.');
  const zoom=precision.locator('[data-zoom]');
  await zoom.evaluate(el=>{el.value='2';el.dispatchEvent(new Event('input',{bubbles:true}));});
  const zoomState=await remotePage.locator('#compareStage').evaluate(stage=>{
    const before=getComputedStyle(document.getElementById('beforeImage')).transform;
    const after=getComputedStyle(document.getElementById('afterImage')).transform;
    const clip=document.getElementById('afterImage').style.clipPath;
    const range=Number(document.getElementById('compareRange').value);
    const width=stage.getBoundingClientRect().width;
    const match=clip.match(/([0-9.]+)%\)$/);
    const local=match?Number(match[1]):NaN;
    const seam=width/2+2*(width*local/100-width/2);
    return {before,after,clip,range,seam};
  });
  assert.ok(zoomState.before.includes('matrix(2')&&zoomState.after.includes('matrix(2'),
    'Zoom must be synchronized across both source images: '+JSON.stringify(zoomState));
  assert.ok(Number.isFinite(zoomState.seam)&&Math.abs(zoomState.seam-zoomState.range*remoteBox.width/100)<2,
    'The wipe divider must remain aligned with the viewport while zoomed: '+JSON.stringify(zoomState));
  const opacity=precision.locator('[data-opacity]');
  await opacity.evaluate(el=>{el.value='55';el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await remotePage.locator('#afterImage').evaluate(el=>el.style.opacity),'0.55',
    'Opacity must affect the DESPUÉS layer without changing the ANTES layer.');
  await precision.locator('[data-pan]').click();
  const precisionStageBox=await remotePage.locator('#compareStage').boundingBox();
  const transformBeforePan=await remotePage.locator('#beforeImage').evaluate(el=>getComputedStyle(el).transform);
  await remotePage.evaluate(()=>{
    window.__elsnPanTrace=[];
    const trace=event=>window.__elsnPanTrace.push({
      type:event.type,pointerType:event.pointerType||null,isPrimary:event.isPrimary??null,
      button:event.button??null,buttons:event.buttons??null,pointerId:event.pointerId??null,
      x:event.clientX??null,y:event.clientY??null,defaultPrevented:event.defaultPrevented
    });
    for(const type of ['pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup'])
      document.addEventListener(type,trace,true);
  });
  await remotePage.mouse.move(precisionStageBox.x+precisionStageBox.width*.5,precisionStageBox.y+precisionStageBox.height*.5);
  await remotePage.mouse.down();
  await remotePage.mouse.move(precisionStageBox.x+precisionStageBox.width*.57,precisionStageBox.y+precisionStageBox.height*.55,{steps:5});
  await remotePage.mouse.up();
  const panDiagnostics=await remotePage.evaluate(()=>{
    const stage=document.getElementById('compareStage'),before=document.getElementById('beforeImage');
    const button=document.querySelector('[data-pan]');
    return {
      stageClasses:stage?.className,stageRect:(()=>{const r=stage?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;})(),
      panPressed:button?.getAttribute('aria-pressed'),inlineTransform:before?.style.transform,
      computedTransform:before?getComputedStyle(before).transform:null,
      trace:window.__elsnPanTrace||[]
    };
  });
  const transformAfterPan=await remotePage.locator('#beforeImage').evaluate(el=>getComputedStyle(el).transform);
  assert.notEqual(transformAfterPan,transformBeforePan,'Pan mode must move the synchronized image layers together: '+JSON.stringify({transformBeforePan,transformAfterPan,panDiagnostics}));
  await precision.locator('[data-loupe]').click();
  await remotePage.mouse.move(precisionStageBox.x+precisionStageBox.width*.45,precisionStageBox.y+precisionStageBox.height*.45);
  const loupeState=await remotePage.locator('.capture-ab-loupe').evaluate(el=>{const stage=document.getElementById('compareStage'),before=document.getElementById('beforeImage'),after=document.getElementById('afterImage');return {hidden:el.hidden,before:getComputedStyle(el.querySelector('.capture-loupe-before')).backgroundImage,after:getComputedStyle(el.querySelector('.capture-loupe-after')).backgroundImage,loupePressed:document.querySelector('[data-loupe]')?.getAttribute('aria-pressed'),loupeActive:stage?.classList.contains('capture-loupe-active'),stageHidden:stage?.hidden,stageReady:stage?.dataset.ready,beforeSrc:before?.currentSrc||before?.src,beforeComplete:before?.complete,beforeWidth:before?.naturalWidth,afterSrc:after?.currentSrc||after?.src,afterComplete:after?.complete,afterWidth:after?.naturalWidth,stageRect:(()=>{const r=stage?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null;})()};});
  assert.equal(loupeState.hidden,false,'The A/B loupe must appear over the comparison without adding layout height.');
  assert.ok(loupeState.before!=='none'&&loupeState.after!=='none','The A/B loupe must show both original image sources.');
  await precision.locator('[data-zoom-reset]').click();
  assert.equal(await remotePage.locator('#afterImage').evaluate(el=>el.style.opacity),'1','Reset must restore the original comparison opacity.');
  assert.equal(await remotePage.locator('[data-zoom]').inputValue(),'1','Reset must return synchronized zoom to 1x.');
  const blink=remotePage.locator('.capture-slider-actions button').filter({hasText:'Parpadeo'});
  await blink.click();
  assert.equal(await blink.getAttribute('aria-pressed'),'true','Blink mode must toggle on.');
  await blink.click();
  assert.equal(await blink.getAttribute('aria-pressed'),'false','Blink mode must toggle off cleanly.');
  await touchSession.detach();
  await remoteContext.close();

  if(pageErrors.length)throw new Error('Inspector browser errors: '+pageErrors.join(' | '));
  console.log('INSPECTOR COMPARISON: ZIP FALLBACK + INDEXEDDB RESTORE + REMOTE AUTO-LOAD + MOBILE 16:9 SLIDER: PASS');
}catch(error){
  console.error(error?.stack||error);process.exitCode=1;
}finally{
  await browser?.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  fs.rmSync(TMP,{recursive:true,force:true});
}
