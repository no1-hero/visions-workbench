const partyKey='visions-workshop:last-party:v1', pinPrefix='visions-workshop:catalog-pins:v1:', undoKey='visions-workshop:catalog-swap-undo:v1';
const slotNames={gear1:'Equipment 1',gear2:'Equipment 2',gear3:'TMR',esper:'Esper',card1:'Main Vision Card',card2:'Sub Vision Card'};
const family={gear1:['gear1','gear2'],gear3:['gear3'],esper:['esper'],card1:['card1','card2']};
const key=(slot,name)=>slot===1?name:'p'+slot+'-'+name;
const parse=value=>{try{return JSON.parse(value);}catch{return null;}};
const read=(storage,id)=>{try{return window[storage].getItem(id);}catch{return null;}};
const write=(storage,id,value)=>{try{window[storage].setItem(id,value);return true;}catch{return false;}};
const discard=(storage,id)=>{try{window[storage].removeItem(id);}catch{}};
const hasUnit=(params,slot)=>Boolean(params.get(key(slot,'unit')));
const safeId=id=>typeof id==='string'&&/^[\w-]{1,140}$/.test(id);
export function slotKeys(slot,field){
  const primary=key(slot,field);
  return [...[primary,primary+'-tier',primary+'-type',primary+'-observed'],
    ...(field==='gear3'?['trust-stones','trust-perks']:field==='esper'?['esper-stage','esper-board','esper-resonance']:field==='card2'?['sub-rank']:[]).map(name=>key(slot,name))];
}
export function prepareCatalogSwap(query,slot,field,id,profile){
  if(!Number.isInteger(slot)||slot<1||slot>5||!Object.hasOwn(slotNames,field)||!safeId(id))return null;
  const params=new URLSearchParams(query);
  if(!hasUnit(params,slot)||(params.get('mode')!=='1'&&slot>3))return null;
  const fieldKey=key(slot,field),replaced=params.get(fieldKey)!==id;
  if(replaced)slotKeys(slot,field).forEach(k=>params.delete(k));
  params.delete('view');params.delete('style');
  params.set(fieldKey,id);
  if(safeId(profile))params.set(fieldKey+'-type',id+':'+profile);
  return params;
}
export function undoCatalogSwap(query,record){
  const {slot,field,id,before,unit,profile}=record||{};
  if(!Number.isInteger(slot)||slot<1||slot>5||!Object.hasOwn(slotNames,field)||!safeId(id))return null;
  const params=new URLSearchParams(query);
  if(params.get(key(slot,'unit'))!==unit||params.get(key(slot,field))!==id)return null;
  if(profile&&params.get(key(slot,field)+'-type')!==id+':'+profile)return null;
  const old=new URLSearchParams(before);
  for(const k of slotKeys(slot,field)){
    params.delete(k);
    for(const value of old.getAll(k))params.append(k,value);
  }
  return params;
}
const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const button=(text,action)=>{
  const el=node('button',text);el.type='button';el.className='button';el.addEventListener('click',action);return el;
};
const valStr=(value,estimated)=>Number.isFinite(value)?(estimated?'≈':'')+value.toLocaleString('en-US'):'Not recorded';
function table(title,cols,rows){
  const scroll=node('div');scroll.className='catalog-compare-table';
  scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label',title);
  const t=node('table'),head=node('thead'),line=node('tr'),body=node('tbody');
  t.append(node('caption',title));
  for(const value of cols){const el=node('th',value);el.scope='col';line.append(el);}
  head.append(line);
  t.append(head,body);
  for(const row of rows){
    const tr=node('tr');
    row.forEach((value,i)=>{
      const el=node(i?'td':'th',typeof value==='string'?value:undefined);
      if(!i)el.scope='row';
      if(value?.nodeType)el.append(value);
      tr.append(el);
    });
    body.append(tr);
  }
  scroll.append(t);return scroll;
}
function list(values){
  if(!values?.length)return 'Not listed';
  const ul=node('ul');
  for(const val of values)ul.append(node('li',val));
  return ul;
}
function initPins(tray){
  const kind=tray.dataset.catalogCompare,saved=pinPrefix+kind;
  const shared=tray.hasAttribute('data-catalog-shared');
  let pinned=parse(shared?tray.dataset.catalogShared:read('localStorage',saved));
  if(!Array.isArray(pinned))pinned=[];
  pinned=pinned.filter(row=>row?.kind===kind&&safeId(row.id)&&typeof row.name==='string'&&row.stats).slice(0,3);
  const status=tray.querySelector('[data-catalog-compare-status]'),area=tray.querySelector('[data-catalog-compare-table]');
  const share=tray.querySelector('[data-catalog-share]'), field=tray.querySelector('[data-catalog-share-url]');
  share?.addEventListener('click',async()=>{
    const url=new URL('/'+kind,location.origin);
    for(const item of pinned)url.searchParams.append('compare',item.id);
    url.hash='catalog-comparison';
    try{await navigator.clipboard.writeText(url.href);status.textContent='Comparison link copied.';}
    catch{field.value=url.href;field.hidden=false;field.focus();field.select();status.textContent='Copy this comparison link.';}
  });
  const buttons=()=>document.querySelectorAll('[data-catalog-pin]');
  const syncButton=(control)=>{
    const record=parse(control.dataset.catalogPin);
    const active=pinned.some(item=>item.id===record?.id);
    control.setAttribute('aria-pressed',String(active));
    const label=(active?'Unpin ':'Pin ')+(record?.name||'record')+(active?'':' for comparison');
    control.setAttribute('aria-label',label);
    control.title=label;
  };
  function render(message=''){
    status.textContent=message||(pinned.length?pinned.length+'/3 pinned'+(pinned.length===1?' · Pin another to compare.':'.'):'Pin up to three records to compare them.');
    area.replaceChildren();
    if(share)share.hidden=pinned.length<2;
    if(field)field.hidden=true;
    buttons().forEach(syncButton);
    if(!pinned.length)return;
    const remove=node('ul');remove.className='catalog-compare-list';
    pinned.forEach(record=>{const li=node('li');li.append(button('Remove '+record.name,()=>removePin(record.id)));remove.append(li);});
    area.append(remove);
    if(pinned.length<2)return;
    const note=kind==='espers'?'Max-level base stats, before board points or resonance. Matched nodes are options, not simultaneously allocated.':
      kind==='vision-cards'?'Max recorded main-slot stats; effects remain subject to eligibility and sub-slot scaling.':
        'Max recorded archive stats before crafted type or equipment overlap. Effects are listed, not assumed to stack.';
    area.append(node('p',note));
    const names=[...new Set(pinned.flatMap(item=>Object.keys(item.stats)))];
    const rows=names.map(stat=>[stat,...pinned.map(item=>valStr(item.stats[stat]))]);
    rows.push(['Matched effects',...pinned.map(item=>list(item.matches))],['Recorded effects',...pinned.map(item=>list(item.effects))]);
    area.append(table('Matched archive baselines',['Stat / effect',...pinned.map(item=>item.name)],rows));
  }
  const save=()=>!shared&&write('localStorage',saved,JSON.stringify(pinned));
  const removePin=id=>{pinned=pinned.filter(item=>item.id!==id);save();render();};
  document.addEventListener('click',event=>{
    const control=event.target.closest('[data-catalog-pin]');
    if(!control)return;
    const item=parse(control.dataset.catalogPin);
    if(item?.kind!==kind||!safeId(item.id))return;
    if(pinned.some(record=>record.id===item.id)){removePin(item.id);return;}
    if(pinned.length===3){render('Three records are pinned. Remove one before adding another.');return;}
    pinned.push(item);save();render();
  });
  const result=tray.parentElement.querySelector('[data-roster-results]');
  if(result)new MutationObserver(()=>buttons().forEach(syncButton)).observe(result,{childList:true});
  const compact=tray.querySelector('[data-catalog-compact]');
  const compactKey='visions-workshop:catalog-compact:v1';
  const compactSet=on=>{
    tray.closest('.reference-catalog')?.classList.toggle('catalog-compact-mode',on);
    compact?.setAttribute('aria-pressed',String(on));
    if(compact)compact.textContent=on?'Card view':'Compact list';
  };
  compactSet(read('localStorage',compactKey)==='true');
  compact?.addEventListener('click',()=>{const next=compact.getAttribute('aria-pressed')!=='true';compactSet(next);write('localStorage',compactKey,String(next));});
  render();
}
async function trial(query,slot,signal,field){
  const search=new URLSearchParams(query);search.set('view','catalog-trial');
  if(slot)search.set('inspect',slot);
  if(field)search.set('trial-field',field);
  const result=await fetch('/party-formation?'+search,{signal});
  if(!result.ok)throw new Error('The Workshop could not check this build. Try again before applying.');
  return result.json();
}
function showTry(item,opener){
  if(!safeId(item?.id)||!Object.hasOwn(family,item.field))return;
  const dialog=node('dialog');dialog.className='catalog-try-dialog';dialog.setAttribute('aria-label','Try in current build');dialog.setAttribute('closedby','any');
  const header=node('header'),title=node('h2','Try '+item.name+' in current build'),close=button('Close',()=>dialog.close());
  close.autofocus=true;header.append(title,close);
  const message=node('p');message.setAttribute('role','status');
  const options=node('div');options.className='catalog-try-options';
  const results=node('div');
  dialog.append(header,message,options,results);document.body.append(dialog);
  dialog.showModal();
  let request,sequence=0;
  dialog.addEventListener('close',()=>{request?.abort();dialog.remove();opener.focus({preventScroll:true});},{once:true});
  const original=read('localStorage',partyKey);
  if(!original?.startsWith('?')||original.length>16000){
    message.textContent='Choose a unit in Party Formation first. Nothing was changed.';
    const link=node('a','Open Party Formation');link.className='button';link.href='/party-formation';options.append(link);return;
  }
  message.textContent='Reading the current Formation…';
  request=new AbortController();
  trial(original,0,request.signal).then(initial=>{
    if(!dialog.open)return;
    if(!initial.slots?.length)throw new Error('There are no active units in the saved Formation.');
    const unitLabel=node('label','Unit'),unitSelect=node('select');
    for(const slot of initial.slots)unitSelect.add(new Option('Unit '+slot.number+' · '+slot.unit,slot.number));
    unitSelect.value=String(initial.inspect);
    const fieldLabel=node('label','Slot'),fieldSelect=node('select');
    for(const field of family[item.field])fieldSelect.add(new Option(slotNames[field],field));
    unitLabel.append(unitSelect);fieldLabel.append(fieldSelect);options.append(unitLabel,fieldLabel);
    const preview=async()=>{
      const slot=Number(unitSelect.value),field=fieldSelect.value;
      const stamp=++sequence;
      request?.abort();request=new AbortController();
      const proposed=prepareCatalogSwap(original,slot,field,item.id,item.profile);
      message.textContent='Calculating the same Formation before and after…';
      results.replaceChildren();
      if(!proposed)return;
      try{
        const [before,after]=await Promise.all([trial(original,slot,request.signal),trial(proposed,slot,request.signal,field)]);
        if(!dialog.open||stamp!==sequence)return;
        const previous=before.slots.find(row=>row.number===slot)?.items?.[field];
        const itemChange=node('p',(previous||'Empty slot')+' → '+item.name+' · '+slotNames[field]);
        const baseline=node('p','Known Formation subtotals for this unit. Estimated values carry ≈. Other units’ changes and conditional combat effects are not shown.');
        results.append(itemChange,baseline);
        if(after.errors.length){message.textContent='This placement is not valid. Nothing has changed.';results.append(list(after.errors));return;}
        const beforeMap=new Map(before.stats.map(row=>[row.key,row]));
        const afterMap=new Map(after.stats.map(row=>[row.key,row]));
        const rows=[...new Set([...beforeMap.keys(),...afterMap.keys()])].flatMap(k=>{
          const a=beforeMap.get(k),b=afterMap.get(k);
          if(a?.value===b?.value&&a?.estimated===b?.estimated)return [];
          const delta=(b?.value??NaN)-(a?.value??NaN);
          return [[a?.name||b.name,valStr(a?.value,a?.estimated),valStr(b?.value,b?.estimated),Number.isFinite(delta)?(delta>0?'+':'')+delta.toLocaleString('en-US'):'—']];
        });
        if(rows.length)results.append(table('Changed known subtotals',['Stat','Before','After','Change'],rows));
        else results.append(node('p','No change in known subtotals. Restrictions and conditional effects still apply.'));
        const old=new URLSearchParams(original);
        const cleared=slotKeys(slot,field).some(k=>k!==key(slot,field)&&old.has(k)&&!proposed.has(k));
        if(cleared)results.append(node('p','Settings tied to the replaced item, such as its board, rolls, or Truststones, will be cleared only in this slot.'));
        message.textContent='Preview ready. Your Formation has not changed.';
        const apply=button('Apply to Formation',()=>{
          if(read('localStorage',partyKey)!==original){message.textContent='Your Formation changed in another tab. Close this preview and try again.';apply.disabled=true;return;}
          write('sessionStorage',undoKey,JSON.stringify({slot,field,id:item.id,unit:old.get(key(slot,'unit')),profile:item.profile,before:original,itemName:item.name}));
          window.location.assign('/party-formation?'+proposed);
        });
        apply.classList.add('client-enamel');results.append(apply);
      }catch(error){if(error.name!=='AbortError'&&stamp===sequence)message.textContent=error.message;}
    };
    unitSelect.addEventListener('change',preview);fieldSelect.addEventListener('change',preview);
    void preview();
  }).catch(error=>{if(error.name!=='AbortError')message.textContent=error.message;});
}
function initUndo(){
  if(!['/party-formation','/unit-builder'].includes(window.location.pathname))return;
  const record=parse(read('sessionStorage',undoKey));if(!record)return;
  if(!undoCatalogSwap(window.location.search,record))return;
  const main=document.querySelector('.team-builder')||document.querySelector('main');
  if(!main)return;
  const banner=node('aside');banner.className='catalog-swap-feedback';banner.setAttribute('aria-label','Equipment change');
  const status=node('p','Applied '+record.itemName+' to Unit '+record.slot+' · '+slotNames[record.field]+'.');status.setAttribute('role','status');
  banner.append(status,button('Undo this change',()=>{
    const restored=undoCatalogSwap(window.location.search,record);
    if(!restored){status.textContent='That slot changed again. Undo is no longer available.';return;}
    discard('sessionStorage',undoKey);
    window.location.assign('/party-formation?'+restored);
  }),button('Dismiss',()=>{discard('sessionStorage',undoKey);banner.remove();}));
  main.prepend(banner);
}
// Reuse the original form controls and events; native GET forms still work
// without JavaScript. Preserve desktop layout and every value at breakpoints.
function initMobileReferenceFilters(form){
  const primary=form.querySelector('.vc-main-controls');
  if(!primary||typeof window.matchMedia!=='function')return;
  const narrow=window.matchMedia('(max-width: 600px)');
  const oldDetails=[...form.querySelectorAll(':scope > .gear-filters')];
  const extraLabels=[...primary.querySelectorAll(':scope > label')].filter(label=>!label.querySelector('[name="q"]'));
  const quick=[...form.querySelectorAll(':scope > .esper-filters, :scope > .materia-position-tabs')];
  const details=node('details');details.className='reference-mobile-filters';
  const summary=node('summary','Filters & sort');
  const stack=node('div');stack.className='reference-mobile-filter-body';
  const grid=node('div');grid.className='gear-filter-grid';
  details.append(summary,stack);stack.append(grid);
  const moved=[];
  const move=(item,container)=>{
    const marker=document.createComment('');
    item.before(marker);container.append(item);moved.push([marker,item]);
  };
  let mounted=false;
  const fit=()=>{
    if(narrow.matches===mounted)return;
    mounted=narrow.matches;
    const active=form.contains(document.activeElement)?document.activeElement:null;
    if(mounted){
      form.querySelector('.filter-actions').before(details);
      for(const item of quick)move(item,stack);
      for(const label of extraLabels)move(label,grid);
      for(const section of oldDetails){
        section.dataset.mobileRelocated='';
        for(const content of [...section.children])if(content.tagName!=='SUMMARY')move(content,stack);
      }
      form.dataset.mobileReference='';
      if(active&&stack.contains(active)){details.open=true;active.focus({preventScroll:true});}
      else if(active&&oldDetails.some(section=>section.contains(active)))summary.focus({preventScroll:true});
    }else{
      for(const [marker,item] of moved.splice(0))marker.replaceWith(item);
      oldDetails.forEach(section=>delete section.dataset.mobileRelocated);
      details.remove();
      delete form.dataset.mobileReference;
      if(active===summary)(oldDetails[0]?.querySelector('summary')||form.elements.namedItem('q'))?.focus({preventScroll:true});
      else if(active&&form.contains(active)){
        const previousSection=oldDetails.find(section=>section.contains(active));
        if(previousSection)previousSection.open=true;
        active.focus({preventScroll:true});
      }
    }
  };
  narrow.addEventListener('change',fit);fit();
}
if(typeof document!=='undefined'){
  const referenceFilters=document.querySelector('[data-reference-filters]');
  if(referenceFilters)initMobileReferenceFilters(referenceFilters);
  const tray=document.querySelector('[data-catalog-compare]');
  if(tray)initPins(tray);
  document.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-catalog-try]');
    if(trigger)showTry(parse(trigger.dataset.catalogTry),trigger);
  });
  initUndo();
}
