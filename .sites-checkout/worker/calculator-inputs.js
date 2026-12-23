// Shared by all quick tools: only known numeric inputs, choices and flags are persisted.
export function mountCalculatorInputs(root,form,draw,options={}){
  const inputs=[...form.elements].filter(el=>el.name && ['number','select-one','checkbox'].includes(el.type));
  const params=new URLSearchParams(location.search), key='workshop.calculator.inputs.v1'+(options.storagePath??location.pathname);
  const get=el=>el.type==='checkbox'?(el.checked?'1':'0'):el.value;
  const current=()=>Object.fromEntries(inputs.map(el=>[el.name,get(el)]));
  const defaults=current();
  const write=(values)=>{try{ if(values)localStorage.setItem(key,JSON.stringify(values));else localStorage.removeItem(key); }catch{}};
  const fromLink=(!options.check||params.get('check')===options.check)&&inputs.some(el=>params.has(el.name));
  let saved={};
  if(!fromLink)try{saved=JSON.parse(localStorage.getItem(key)||'{}')??{};}catch{}
  for(const el of inputs){
    const value=fromLink?params.get(el.name):saved[el.name];
    if(value==null)continue;
    if(el.type==='checkbox'){
      if(value==='0'||value==='1')el.checked=value==='1';
      continue;
    }
    if(el.type==='select-one'&&![...el.options].some(o=>o.value===value))continue;
    if(el.type==='number'&&(!String(value).trim()||!Number.isFinite(Number(value))))continue;
    const old=el.value;el.value=value;if(!el.checkValidity())el.value=old;
  }
  for(const el of inputs)if(get(el)!==defaults[el.name]&&el.closest('details'))el.closest('details').open=true;
  const status=root.querySelector('[data-calculator-status]');
  const link=root.querySelector('[data-calculator-share-link]');
  const recalc=()=>{const valid=form.checkValidity();for(const el of inputs){if(!el.checkValidity())el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');} draw();return valid;};
  form.addEventListener('input',()=>{if(status)status.textContent='';if(link)link.hidden=true;if(recalc())write(current());});
  form.addEventListener('submit',e=>{e.preventDefault();if(recalc())write(current());});
  form.addEventListener('reset',()=>{
    write(null);
    if(fromLink){const u=new URL(location.href);for(const input of inputs)u.searchParams.delete(input.name);
      history.replaceState(history.state,'',u.pathname+u.search+u.hash);}
    queueMicrotask(()=>{if(link)link.hidden=true;if(status)status.textContent='Defaults restored.';recalc();});
  });
  root.querySelector('[data-calculator-share]')?.addEventListener('click',async()=>{
    if(!form.reportValidity())return;
    const u=new URL(location.href);
    u.search='';u.hash=options.shareHash??'';
    if(options.check)u.searchParams.set('check',options.check);
    // Include all known fields so links never depend on the recipient’s saved inputs.
    for(const [name,value] of Object.entries(current()))u.searchParams.set(name,value);
    try{await navigator.clipboard.writeText(u.href);if(status)status.textContent='Scenario link copied.';if(link)link.hidden=true;}
    catch{if(link){link.hidden=false;link.value=u.href;link.focus();link.select();} if(status)status.textContent='Copy the link below.';}
  });
  recalc();
}
