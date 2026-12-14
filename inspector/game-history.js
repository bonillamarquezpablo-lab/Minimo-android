(() => {
  "use strict";
  const API="https://api.github.com/repos/bonillamarquezpablo-lab/Minimo-android/commits";
  const PAGE_SIZE=30;
  function initializeHistory(){
  const status=document.getElementById("wbGameHistoryStatus");
  const list=document.getElementById("wbGameHistoryList");
  const more=document.getElementById("wbGameHistoryMore");
  if(!status||!list||!more)return;
  let page=1,loading=false,finished=false,started=false;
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
    head.append(make("span","wb-history-kind",version?"Versión del juego":"Actualización del proyecto"));
    const author=commitAuthor.name||githubAuthor.login||commitCommitter.name||"Equipo del proyecto";
    const date=commitAuthor.date||commitCommitter.date;
    head.append(make("time","wb-history-meta",dateLabel(date)+" · "+author));
    entry.append(head,make("h4","",subject));
    if(body)entry.append(make("p","",body));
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
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),15000);
    try{
      const response=await fetch(API+"?per_page="+PAGE_SIZE+"&page="+page,{
        method:"GET",cache:"no-store",headers:{Accept:"application/vnd.github+json"},signal:controller.signal
      });
      if(!response.ok){
        if(response.status===403||response.status===429)throw new Error("GitHub ha limitado temporalmente las consultas. Puedes volver a intentarlo más tarde.");
        throw new Error("GitHub respondió con el estado "+response.status+".");
      }
      const items=await response.json();
      if(!Array.isArray(items))throw new Error("GitHub no devolvió una lista de cambios válida.");
      items.forEach(appendCommit);
      if(items.length<PAGE_SIZE)finished=true;
      page+=1;
      const total=list.childElementCount;
      status.textContent=total+" cambios cargados"+(finished?". Has llegado al primer registro disponible del repositorio.":". Puedes seguir retrocediendo hasta el primer cambio.");
      more.hidden=finished;
      more.textContent="Cargar actualizaciones anteriores";
      if(!total)status.textContent="El repositorio no ha devuelto cambios en el historial.";
    }catch(error){
      status.textContent="No se pudo cargar el historial: "+String(error&&error.message||error);
      more.hidden=false;more.textContent=page===1?"Reintentar historial":"Reintentar carga";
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