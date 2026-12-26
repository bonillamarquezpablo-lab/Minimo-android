/* Additive compact workbench controls; originals and existing comparison stay untouched. */
(()=>{
  const init=()=>{
    const stage=document.getElementById('compareStage');
    const range=document.getElementById('compareRange');
    const gallery=document.getElementById('captureRecentGrid');
    const tools=document.querySelector('.capture-slider-actions');
    if(!stage||!range||!gallery||!tools)return;
    const blink=document.createElement('button');
    blink.type='button';blink.textContent='Parpadeo';blink.setAttribute('aria-pressed','false');
    blink.title='Alternar ANTES y DESPUÉS (espacio sobre el visor)';
    tools.append(blink);
    let timer=null,raf=0,delta=0;
    const stop=()=>{clearInterval(timer);timer=null;stage.classList.remove('capture-blink-before','capture-blink-after');blink.setAttribute('aria-pressed','false');};
    const toggle=()=>{
      if(timer){stop();return;}
      if(stage.hidden||stage.dataset.ready!=='true')return;
      blink.setAttribute('aria-pressed','true');stage.classList.add('capture-blink-after');
      timer=setInterval(()=>{if(stage.hidden||stage.dataset.ready!=='true'){stop();return;}stage.classList.toggle('capture-blink-before');stage.classList.toggle('capture-blink-after');},500);
    };
    blink.addEventListener('click',toggle);
    range.addEventListener('input',stop);
    document.getElementById('compareSideBySide')?.addEventListener('click',stop);
    document.getElementById('differenceToggle')?.addEventListener('change',stop);
    stage.tabIndex=0;
    stage.setAttribute('aria-label','Visor comparativo. Flechas para mover el barrido; espacio para parpadeo.');
    stage.addEventListener('keydown',e=>{
      if(e.target!==stage||stage.hidden)return;
      if(e.key===' '){e.preventDefault();toggle();}
      if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)&&!range.disabled){
        e.preventDefault();stop();
        range.value=String(e.key==='Home'?0:e.key==='End'?100:Math.max(0,Math.min(100,Number(range.value)+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?10:1))));
        range.dispatchEvent(new Event('input',{bubbles:true}));
      }
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    gallery.addEventListener('wheel',e=>{
      if(!(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))||gallery.scrollWidth<=gallery.clientWidth)return;
      const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
      if((d<0&&gallery.scrollLeft<=0)||(d>0&&gallery.scrollLeft>=gallery.scrollWidth-gallery.clientWidth-1))return;
      e.preventDefault();delta+=d;
      if(!raf)raf=requestAnimationFrame(()=>{gallery.scrollLeft+=delta;delta=0;raf=0;});
    },{passive:false});
    gallery.addEventListener('focusin',e=>{const card=e.target.closest('[role="listitem"],button,a');if(card)card.scrollIntoView({block:'nearest',inline:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
