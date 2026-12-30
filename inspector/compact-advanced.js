/* Additive compact workbench controls; originals and existing comparison stay untouched. */
(()=>{
  const init=()=>{
    const stage=document.getElementById('compareStage');
    const range=document.getElementById('compareRange');
    const gallery=document.getElementById('captureRecentGrid');
    const tools=document.querySelector('.capture-slider-actions');
    const toolbar=document.querySelector('.capture-viewer-tools');
    if(!stage||!range||!gallery||!tools||!toolbar)return;
    const before=document.getElementById('beforeImage');
    const after=document.getElementById('afterImage');
    const diff=document.getElementById('differenceImage');
    const blink=document.createElement('button');
    blink.type='button';blink.textContent='Parpadeo';blink.setAttribute('aria-pressed','false');
    blink.title='Alternar ANTES y DESPUÉS (espacio sobre el visor)';
    tools.append(blink);
    let timer=null,raf=0,delta=0,scale=1,panX=0,panY=0,panMode=false,loupeOn=false,panPointer=null,loupe=null;
    const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stopBlink=()=>{clearInterval(timer);timer=null;stage.classList.remove('capture-blink-before','capture-blink-after');blink.setAttribute('aria-pressed','false');};
    const toggleBlink=()=>{
      if(timer){stopBlink();return;}
      if(stage.hidden||stage.dataset.ready!=='true')return;
      blink.setAttribute('aria-pressed','true');stage.classList.add('capture-blink-after');
      timer=setInterval(()=>{if(stage.hidden||stage.dataset.ready!=='true'){stopBlink();return;}stage.classList.toggle('capture-blink-before');stage.classList.toggle('capture-blink-after');},500);
    };
    blink.addEventListener('click',toggleBlink);
    range.addEventListener('input',stopBlink);
    document.getElementById('compareSideBySide')?.addEventListener('click',stopBlink);
    document.getElementById('differenceToggle')?.addEventListener('change',stopBlink);
    stage.tabIndex=0;
    stage.setAttribute('aria-label','Visor comparativo. Flechas para mover el barrido; espacio para parpadeo.');
    stage.addEventListener('keydown',e=>{
      if(e.target!==stage||stage.hidden)return;
      if(e.key===' '){e.preventDefault();toggleBlink();}
      if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)&&!range.disabled){
        e.preventDefault();stopBlink();
        range.value=String(e.key==='Home'?0:e.key==='End'?100:Math.max(0,Math.min(100,Number(range.value)+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?10:1))));
        range.dispatchEvent(new Event('input',{bubbles:true}));
      }
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBlink();});

    /* One collapsed precision drawer keeps advanced tools inside the existing toolbar footprint. */
    const precision=document.createElement('details');
    precision.className='capture-precision-tools';
    precision.innerHTML='<summary title="Herramientas avanzadas de precisión">Precisión <span aria-hidden="true">⌄</span></summary><div class="capture-precision-body"><label>Zoom sincronizado <output data-zoom-readout>1,0×</output><input data-zoom type="range" min="1" max="3" step=".1" value="1"></label><div class="capture-precision-buttons"><button type="button" data-pan aria-pressed="false">Mover imagen</button><button type="button" data-loupe aria-pressed="false">Lupa A/B</button><button type="button" data-zoom-reset>Restablecer</button></div><label>Opacidad DESPUÉS <output data-opacity-readout>100%</output><input data-opacity type="range" min="0" max="100" step="1" value="100"></label></div>';
    toolbar.append(precision);
    const zoomInput=precision.querySelector('[data-zoom]');
    const zoomReadout=precision.querySelector('[data-zoom-readout]');
    const opacityInput=precision.querySelector('[data-opacity]');
    const opacityReadout=precision.querySelector('[data-opacity-readout]');
    const panButton=precision.querySelector('[data-pan]');
    const loupeButton=precision.querySelector('[data-loupe]');
    const resetButton=precision.querySelector('[data-zoom-reset]');
    const imageLayers=[before,after,diff].filter(Boolean);
    const applyZoom=()=>{
      const rect=stage.getBoundingClientRect();
      const limX=Math.max(0,(rect.width*(scale-1))/2),limY=Math.max(0,(rect.height*(scale-1))/2);
      panX=Math.max(-limX,Math.min(limX,panX));panY=Math.max(-limY,Math.min(limY,panY));
      imageLayers.forEach(img=>{img.style.transform=scale>1?'translate3d('+panX+'px,'+panY+'px,0) scale('+scale+')':'';img.style.transformOrigin='center center';});
      stage.classList.toggle('capture-detail-zoomed',scale>1);
      zoomReadout.textContent=scale.toFixed(1).replace('.',',')+'×';
      syncWipeClip();
    };
    const syncWipeClip=()=>{
      if(!after||stage.classList.contains('is-side-by-side'))return;
      const rect=stage.getBoundingClientRect();if(!rect.width)return;
      const viewportX=rect.width*(Math.max(0,Math.min(100,Number(range.value)||0))/100);
      const localX=scale>1?(rect.width/2+(viewportX-rect.width/2-panX)/scale):viewportX;
      const pct=Math.max(0,Math.min(100,localX/rect.width*100));
      const clip='inset(0px 0px 0px '+pct+'%)';
      if(after.style.clipPath!==clip)after.style.clipPath=clip;
    };
    range.addEventListener('input',syncWipeClip);
    stage.addEventListener('pointermove',syncWipeClip);
    stage.addEventListener('pointerdown',syncWipeClip);
    const clipObserver=new MutationObserver(syncWipeClip);
    if(after)clipObserver.observe(after,{attributes:true,attributeFilter:['style']});
    zoomInput.addEventListener('input',()=>{scale=Number(zoomInput.value)||1;if(scale===1){panX=0;panY=0;}applyZoom();});
    opacityInput.addEventListener('input',()=>{const v=Math.max(0,Math.min(100,Number(opacityInput.value)||0));if(after)after.style.opacity=String(v/100);opacityReadout.textContent=v+'%';});
    panButton.addEventListener('click',()=>{panMode=!panMode;panButton.setAttribute('aria-pressed',String(panMode));stage.classList.toggle('capture-pan-mode',panMode);});
    const resetPrecision=()=>{stopBlink();scale=1;panX=0;panY=0;panMode=false;panPointer=null;if(after)after.style.opacity='1';zoomInput.value='1';opacityInput.value='100';opacityReadout.textContent='100%';panButton.setAttribute('aria-pressed','false');stage.classList.remove('capture-pan-mode');applyZoom();};
    resetButton.addEventListener('click',resetPrecision);
    document.getElementById('compareReset')?.addEventListener('click',()=>{opacityInput.value='100';opacityReadout.textContent='100%';if(after)after.style.opacity='1';});
    const setLoupe=enabled=>{loupeOn=enabled;loupeButton.setAttribute('aria-pressed',String(enabled));if(!enabled&&loupe)loupe.hidden=true;stage.classList.toggle('capture-loupe-active',enabled);};
    loupeButton.addEventListener('click',()=>setLoupe(!loupeOn));
    loupe=document.createElement('div');loupe.className='capture-ab-loupe';loupe.hidden=true;loupe.setAttribute('aria-hidden','true');
    loupe.innerHTML='<div class="capture-loupe-pane capture-loupe-before"><span>ANTES</span></div><div class="capture-loupe-pane capture-loupe-after"><span>DESPUÉS</span></div>';
    stage.append(loupe);
    const panes=[loupe.querySelector('.capture-loupe-before'),loupe.querySelector('.capture-loupe-after')];
    const updateLoupe=e=>{
      const beforeSrc=before?.currentSrc||before?.src||'';
      const afterSrc=after?.currentSrc||after?.src||'';
      if(!loupeOn||stage.hidden||!beforeSrc||!afterSrc){loupe.hidden=true;return;}
      const rect=stage.getBoundingClientRect();
      const inside=rect.width>0&&rect.height>0&&Number.isFinite(e?.clientX)&&Number.isFinite(e?.clientY)&&e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
      if(!inside){loupe.hidden=true;return;}
      const x=Math.max(0,Math.min(rect.width,e.clientX-rect.left)),y=Math.max(0,Math.min(rect.height,e.clientY-rect.top));
      const lensW=240,lensH=112,mag=2.35,bgW=rect.width*mag,bgH=rect.height*mag;
      panes.forEach((pane,i)=>{
        const src=(i?after:before).currentSrc||(i?after:before).src;
        pane.style.backgroundImage=src?'url("'+src.replace(/["\\]/g,'')+'")':'none';
        pane.style.backgroundSize=bgW+'px '+bgH+'px';
        const pw=lensW/2,ox=Math.max(pw-bgW,Math.min(0,pw/2-x*mag)),oy=Math.max(lensH-bgH,Math.min(0,lensH/2-y*mag));
        pane.style.backgroundPosition=ox+'px '+oy+'px';
      });
      loupe.style.left=Math.max(4,Math.min(rect.width-lensW-4,x+18))+'px';
      loupe.style.top=Math.max(4,Math.min(rect.height-lensH-4,y+18))+'px';
      loupe.hidden=false;
    };
    // The comparison stage can be covered by layout overlays; use document capture
    // and the stage's own rectangle so the loupe still tracks the visible image.
    document.addEventListener('pointermove',updateLoupe,true);
    document.addEventListener('mousemove',updateLoupe,true);
    loupeButton.addEventListener('click',()=>{
      if(!loupeOn)return;
      const rect=stage.getBoundingClientRect();
      if(rect.width>0&&rect.height>0)updateLoupe({clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2});
    });
    // Delegate the gesture from document capture: the viewer can refresh its inner
    // image layers without losing the active drag handler on mobile or desktop.
    document.addEventListener('pointerdown',e=>{
      const rect=stage.getBoundingClientRect();
      const inside=rect.width>0&&rect.height>0&&e.clientX>=rect.left&&e.clientX<=rect.right&&e.clientY>=rect.top&&e.clientY<=rect.bottom;
      if(!inside||!panMode||scale<=1||!e.isPrimary||e.button!==0||e.target.closest?.('button,a,select,textarea,summary'))return;
      e.preventDefault();e.stopPropagation();panPointer={id:e.pointerId,x:e.clientX,y:e.clientY};
      try{stage.setPointerCapture(e.pointerId);}catch(_){}
    },true);
    document.addEventListener('pointermove',e=>{
      if(!panPointer||panPointer.id!==e.pointerId)return;
      e.preventDefault();e.stopImmediatePropagation();panX+=e.clientX-panPointer.x;panY+=e.clientY-panPointer.y;
      panPointer.x=e.clientX;panPointer.y=e.clientY;applyZoom();
    },true);
    const finishPan=e=>{if(!panPointer||panPointer.id!==e.pointerId)return;e.stopImmediatePropagation();try{if(stage.hasPointerCapture(e.pointerId))stage.releasePointerCapture(e.pointerId);}catch(_){}panPointer=null;};
    document.addEventListener('pointerup',finishPan,true);
    document.addEventListener('pointercancel',finishPan,true);
    document.addEventListener('lostpointercapture',e=>{if(panPointer?.id===e.pointerId)panPointer=null;},true);
    const preloadNear=()=>{
      const cards=[...gallery.querySelectorAll('img')];
      const visible=cards.filter(img=>{const r=img.getBoundingClientRect();return r.right>=0&&r.left<=innerWidth;});
      const index=visible.length?cards.indexOf(visible[visible.length-1]):-1;
      [cards[index+1],cards[index+2],cards[Math.max(0,cards.indexOf(visible[0])-1)]].filter(Boolean).forEach(img=>{
        const src=img.currentSrc||img.src;if(!src)return;const warm=new Image();warm.decoding='async';warm.src=src;
      });
    };
    let preloadTimer=0;
    gallery.addEventListener('scroll',()=>{clearTimeout(preloadTimer);preloadTimer=setTimeout(preloadNear,90);},{passive:true});
    gallery.addEventListener('wheel',e=>{
      if(!(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))||gallery.scrollWidth<=gallery.clientWidth)return;
      const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if((d<0&&gallery.scrollLeft<=0)||(d>0&&gallery.scrollLeft>=gallery.scrollWidth-gallery.clientWidth-1))return;
      e.preventDefault();delta+=d;
      if(!raf)raf=requestAnimationFrame(()=>{gallery.scrollLeft+=delta;delta=0;raf=0;});
    },{passive:false});
    gallery.addEventListener('focusin',e=>{const card=e.target.closest('[role="listitem"],button,a');if(card)card.scrollIntoView({block:'nearest',inline:'nearest',behavior:reduced()?'auto':'smooth'});});
    window.addEventListener('resize',applyZoom,{passive:true});
    applyZoom();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
