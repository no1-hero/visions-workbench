// Filter forms share server-rendered results; only the result panel is replaced.
for(const form of document.querySelectorAll('form[data-live-panel]')){
  const id=form.dataset.livePanel;
  const panel=document.getElementById(id);
  const count=document.getElementById(id+'-count');
  const submit=form.querySelector('[data-live-submit]');
  if(!panel||!count||!submit||typeof fetch!=='function'||typeof AbortController!=='function')continue;
  const clear=form.querySelector('[data-live-clear]');
  const editable=[...form.elements].filter(control=>control.name&&control.type!=='hidden');
  const mirrored=[...document.querySelectorAll('[data-live-mirror]')].filter(control=>control.dataset.liveMirror===id);
  const resetControls=()=>{
    for(const control of editable){
      if(control.type==='checkbox'||control.type==='radio')control.checked=false;
      else control.value='';
    }
  };
  const params=()=>{
    const out=new URLSearchParams();
    for(const [name,value] of new FormData(form))if(value.trim())out.append(name,value.trim());
    return out;
  };
  let applied=params().toString(),timer,current,revision=0,failed=false;
  const endpoint=new URL(form.action);
  const setClear=()=>{if(clear)clear.hidden=!editable.some(control=>!control.disabled&&
    (control.type==='checkbox'||control.type==='radio'?control.checked:control.value.trim()));};
  const feedback=document.createElement('span');
  feedback.className='report-visually-hidden';
  feedback.setAttribute('role','status');
  form.append(feedback);
  const syncMirrors=values=>{for(const control of mirrored)control.value=values.get(control.name)||'';};
  const schedule=(delay=0)=>{
    clearTimeout(timer);
    const token=++revision;
    current?.abort();
    current=undefined;
    const values=params(),key=values.toString();
    syncMirrors(values);
    setClear();
    failed=false;submit.hidden=true;feedback.textContent='';
    const destination=new URL(endpoint);
    destination.search=key;
    if(key===applied&&!new URL(location.href).searchParams.has('page')){
      panel.removeAttribute('aria-busy');
      return;
    }
    const refresh=async()=>{
      const url=new URL(destination);
      url.searchParams.set('view','filter-results');
      const request=new AbortController();
      current=request;
      panel.setAttribute('aria-busy','true');
      try{
        const response=await fetch(url,{signal:request.signal,headers:{Accept:'application/json'}});
        if(!response.ok)throw Error('Results unavailable');
        const {html,summary,counts}=await response.json();
        if(token!==revision)return;
        if(typeof html!=='string'||typeof summary!=='string')throw Error('Invalid result');
        panel.innerHTML=html;
        if(id==='map-results')panel.scrollTop=0;
        count.textContent=summary;
        if(id==='roadmap-results'&&counts)for(const key of ['collaborations','solo-units']){
          const badge=document.querySelector('.rework-jumps a[href="#'+key+'"] .rework-count');
          if(badge&&Number.isInteger(counts[key]))badge.textContent=counts[key];
        }
        applied=key;
        // Preserve the scroll position and keep the active query shareable.
        destination.hash=location.hash;
        history.replaceState(history.state,'',destination);
      }catch(error){
        if(token===revision&&error.name!=='AbortError'){
          failed=true;submit.hidden=false;submit.textContent='Retry';
          feedback.textContent='Live results could not load. Use Retry or press Enter.';
        }
      }finally{
        if(current===request){current=undefined;panel.removeAttribute('aria-busy');}
      }
    };
    if(delay)timer=setTimeout(refresh,delay);else refresh();
  };
  submit.hidden=true;
  setClear();
  form.addEventListener('input',event=>{
    if(!event.isComposing&&event.target.matches('input[type=search], input[type=text], input[type=number]'))schedule(170);
  });
  form.addEventListener('compositionend',event=>{
    if(event.target.matches('input[type=search], input[type=text]'))schedule(170);
  });
  form.addEventListener('change',event=>{
    if(event.target.matches('select,input[type=checkbox],input[type=radio]'))schedule();
  });
  form.addEventListener('submit',event=>{
    if(failed)return; // Native GET remains a fallback when a fetch fails.
    event.preventDefault();schedule();
  });
  const reset=event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    resetControls();
    form.querySelector('[type=search]')?.focus();
    schedule();
  };
  clear?.addEventListener('click',reset);
  panel.addEventListener('click',event=>{
    if(event.target.closest('[data-live-reset]'))reset(event);
  });
}
