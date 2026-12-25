(() => {
  "use strict";
  const API="https://api.github.com/repos/bonillamarquezpablo-lab/Minimo-android/commits";
  const PAGE_SIZE_DESKTOP=30;
  const PAGE_SIZE_MOBILE=10;
  const PAGE_SIZE=typeof window!=="undefined"&&typeof window.matchMedia==="function"&&window.matchMedia("(max-width:650px)").matches?PAGE_SIZE_MOBILE:PAGE_SIZE_DESKTOP;
  const CACHE_KEY="elsn-inspector-game-history-v1";
  const CACHE_LIMIT=120;
  function initializeHistory(){
  const status=document.getElementById("wbGameHistoryStatus");
  const list=document.getElementById("wbGameHistoryList");
  const more=document.getElementById("wbGameHistoryMore");
  if(!status||!list||!more)return;
  let page=1,loading=false,finished=false,started=false;
  function readStoredHistory(){
    try{
      const data=JSON.parse(localStorage.getItem(CACHE_KEY)||"[]");
      return Array.isArray(data)?data.filter(item=>item&&typeof item==="object"&&item.sha):[];
    }catch(_){return [];}
  }
  let storedHistory=readStoredHistory();
  function rememberHistoryPage(pageNumber,items){
    const compact=items.map(item=>({
      sha:typeof item.sha==="string"?item.sha:"",
      html_url:typeof item.html_url==="string"?item.html_url:"",
      author:item.author&&typeof item.author==="object"?{login:item.author.login||""}:null,
      commit:{
        message:String(item.commit&&item.commit.message||""),
        author:item.commit&&item.commit.author?{name:item.commit.author.name||"",date:item.commit.author.date||""}:null,
        committer:item.commit&&item.commit.committer?{name:item.commit.committer.name||"",date:item.commit.committer.date||""}:null
      }
    })).filter(item=>item.sha);
    const existing=pageNumber===1?[]:storedHistory.slice();
    const seen=new Set(existing.map(item=>item.sha));
    for(const item of compact)if(!seen.has(item.sha)){existing.push(item);seen.add(item.sha);}
    if(pageNumber===1){
      const current=new Set(compact.map(item=>item.sha));
      const older=storedHistory.filter(item=>!current.has(item.sha));
      existing.push(...older.filter(item=>!seen.has(item.sha)));
    }
    storedHistory=existing.slice(0,CACHE_LIMIT);
    try{localStorage.setItem(CACHE_KEY,JSON.stringify(storedHistory));}catch(_){}
  }
  const dateLabel=value=>{
    const date=new Date(value);
    return Number.isNaN(date.getTime())?"Fecha no disponible":date.toLocaleString("es-ES",{dateStyle:"medium",timeStyle:"short"});
  };
  const make=(tag,className,value)=>{
    const element=document.createElement(tag);
    if(className)element.className=className;
    if(value!==undefined)element.textContent=value;
    return element;
  };
  function appendCommit(item){
    item=item&&typeof item==="object"?item:{};
    const commit=item.commit&&typeof item.commit==="object"?item.commit:{};
    const commitAuthor=commit.author&&typeof commit.author==="object"?commit.author:{};
    const commitCommitter=commit.committer&&typeof commit.committer==="object"?commit.committer:{};
    const githubAuthor=item.author&&typeof item.author==="object"?item.author:{};
    const message=String(commit.message||"Actualización sin descripción");
    const parts=message.split(/\r?\n/);
    const subject=parts.shift()||"Actualización";
    const body=parts.join("\n").trim();
    const version=/\b0\.\d+\.\d+\b/.test(subject);
    const entry=make("article","wb-history-entry");
    const head=make("div","wb-history-entry-head");
    if(version)head.append(make("span","wb-history-kind","VERSIÓN"));
    const author=commitAuthor.name||githubAuthor.login||commitCommitter.name||"Equipo del proyecto";
    const date=commitAuthor.date||commitCommitter.date;
    head.append(make("time","wb-history-meta",dateLabel(date)+" · "+author));
    entry.append(head,make("h4","",subject));
    if(body){
      const firstLine=body.split(/\r?\n/).map(line=>line.trim()).find(Boolean)||body;
      const preview=firstLine.length>140?firstLine.slice(0,137).trimEnd()+"…":firstLine;
      entry.append(make("p","wb-history-preview",preview));
      const details=make("details","wb-history-details");
      details.append(make("summary","","Leer descripción completa"));
      details.append(make("p","wb-history-full",body));
      entry.append(details);
    }
    const foot=make("div","wb-history-entry-foot");
    if(typeof item.html_url==="string"&&item.html_url){
      const link=make("a","","Ver cambio original ↗");
      link.href=item.html_url;link.target="_blank";link.rel="noopener noreferrer";foot.append(link);
    }
    foot.append(make("span","wb-history-sha",(typeof item.sha==="string"?item.sha:"").slice(0,12)));
    entry.append(foot);list.append(entry);
  }
  async function loadNext(){
    if(loading||finished)return;
    loading=true;more.disabled=true;more.textContent="Cargando…";
    status.textContent=page===1?"Consultando la historia completa del proyecto…":"Buscando actualizaciones anteriores…";
    const requestedPage=page;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),12000);
    try{
      // Public GET without custom headers: avoid unnecessary CORS preflights.
      const response=await fetch(API+"?per_page="+PAGE_SIZE+"&page="+requestedPage,{
        method:"GET",mode:"cors",credentials:"omit",cache:"no-store",signal:controller.signal
      });
      if(!response.ok){
        if(response.status===403||response.status===429)throw new Error("GitHub ha limitado temporalmente las consultas ("+response.status+").");
        throw new Error("GitHub respondió con el estado "+response.status+".");
      }
      const items=await response.json();
      if(!Array.isArray(items))throw new Error("GitHub no devolvió una lista de cambios válida.");
      items.forEach(appendCommit);
      rememberHistoryPage(requestedPage,items);
      if(items.length<PAGE_SIZE)finished=true;
      page=requestedPage+1;
      const total=list.childElementCount;
      status.textContent=total+" cambios"+(finished?". Fin del historial.":".");
      more.hidden=finished;
      more.textContent="Cargar actualizaciones anteriores";
      if(!total)status.textContent="El repositorio no ha devuelto cambios en el historial.";
    }catch(error){
      const start=(requestedPage-1)*PAGE_SIZE;
      const fallback=storedHistory.slice(start,start+PAGE_SIZE);
      if(fallback.length){
        fallback.forEach(appendCommit);
        page=requestedPage+1;
        if(fallback.length<PAGE_SIZE||storedHistory.length<=requestedPage*PAGE_SIZE)finished=true;
        const total=list.childElementCount;
        status.textContent=total+" cambios. Se usa la copia guardada del navegador: "+(controller.signal.aborted?"tiempo de espera agotado":String(error&&error.message||error));
        more.hidden=finished;
        more.textContent="Cargar actualizaciones anteriores";
      }else{
        status.textContent="No se pudo cargar el historial: "+(controller.signal.aborted?"GitHub no respondió en 12 segundos.":String(error&&error.message||error));
        more.hidden=false;
        more.textContent=page===1?"Reintentar historial":"Reintentar carga";
      }
    }finally{
      window.clearTimeout(timer);loading=false;more.disabled=false;
    }
  }
  more.addEventListener("click",loadNext);
  window.addEventListener("elsn-inspector-history-open",()=>{
    if(!started){started=true;void loadNext();}
  });
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initializeHistory,{once:true});
  else initializeHistory();
})();