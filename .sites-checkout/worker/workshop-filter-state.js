// Opt-in browser-local filter memory. Keep each page and control family separate.
function workshopPageFilterMemory(storage,path,family){
  const base='visions-workshop:filter-memory:v2:'+path+':'+family;
  const read=key=>{try{return storage?.getItem(base+key)||'';}catch{return '';}};
  const write=(key,value)=>{try{storage?.setItem(base+key,value);return Boolean(storage);}catch{return false;}};
  const enabled=()=>read(':enabled')==='1';
  return {enabled,setEnabled:flag=>write(':enabled',flag?'1':'0'),
    load:()=>enabled()?read(':filters'):'',save:value=>enabled()&&typeof value==='string'&&value.length<=8000&&write(':filters',value)};
}
function workshopLocalFilterMemory(path,family){
  let store;
  try{store=window.localStorage;}catch{}
  return workshopPageFilterMemory(store,path,family);
}
function workshopMountFilterMemory(anchor,memory,{where='after',label='Remember filters on this page',current}={}){
  if(!anchor)return;
  const wrapper=document.createElement('label');
  wrapper.className='workshop-filter-memory';
  const input=document.createElement('input');
  input.type='checkbox';
  input.checked=memory.enabled();
  input.dataset.workshopRememberFilters='';
  wrapper.append(input,' '+label);
  anchor[where](wrapper);
  input.addEventListener('change',()=>{
    if(!memory.setEnabled(input.checked)){input.checked=memory.enabled();return;}
    if(input.checked)memory.save(current());
  });
}

// One removable applied-filter strip across the catalogs and primary pickers.
function workshopActiveFilterStrip(anchor,where='after'){
  const root=document.createElement('div');
  root.className='workshop-active-filters';
  root.setAttribute('role','group');
  root.setAttribute('aria-label','Active filters');
  root.hidden=true;
  anchor[where](root);
  return root;
}
function workshopFilterLabel(control,value){
  const label=control.labels?.[0];
  const plain=[...(label?.childNodes||[])].filter(node=>node.nodeType===3).map(node=>node.textContent.trim()).filter(Boolean).join(' ');
  const name=(control.name||'').replace(/^picker-/,'');
  if(control.type==='checkbox'||control.type==='radio')
    return control.getAttribute('aria-label')||label?.textContent.trim()||value;
  if(control.hasAttribute?.('data-esper-choice-value'))
    return [control.getAttribute('aria-label'),control.dataset.selectedLabel||value].filter(Boolean).join(': ');
  if(control.tagName==='SELECT'){
    const option=[...control.options].find(option=>option.value===value)?.textContent.trim()||value;
    return [plain||control.getAttribute('aria-label'),option].filter(Boolean).join(': ');
  }
  return [plain||control.getAttribute('aria-label')||(name==='q'?'Search':''),value].filter(Boolean).join(': ');
}
function workshopResetFilter(control,controls,defaultValue){
  if(control.type==='checkbox'){control.checked=false;return;}
  if(control.type==='radio'){
    const group=controls.filter(item=>item.name===control.name&&item.type==='radio');
    const fallback=defaultValue(control)||group[0]?.value;
    for(const radio of group)radio.checked=radio.value===fallback;
    return;
  }
  control.value=defaultValue(control);
}
function workshopAppliedFilters(controls,{defaultValue=control=>control.dataset.filterDefault??'',skip=[],labelFor,remove}={}){
  const active=control=>!control.disabled&&(control.type!=='checkbox'&&control.type!=='radio'||control.checked)&&
    control.value.trim()&&(control.type==='checkbox'||control.value.trim()!==defaultValue(control));
  const logicalParents={'elementLogic':'element','jobLogic':'jobGroup','vc-feature-logic':'vc-feature'};
  const keyFor=control=>(control.name||'').replace(/^picker-/,'');
  const pending=controls.filter(active),keys=new Set(pending.map(keyFor));
  const result=[];
  const criterionNodes=number=>['field','op','value'].map(part=>controls.find(control=>keyFor(control)==='esper-'+part+number));
  const criterionReady=([field,op,value])=>Boolean(field?.value&&op?.value&&(op.value==='blank'||value?.value.trim()));
  const criterionCount=[1,2].map(criterionNodes).filter(criterionReady).length;
  for(const control of pending){
    const key=keyFor(control);
    const part=key.match(/^esper-(field|op|value)([12])$/);
    if(part){
      const group=criterionNodes(part[2]);
      if(part[1]==='field'&&criterionReady(group)){
        const [field,op,value]=group;
        const choiceLabel=control=>control.selectedOptions?.[0]?.textContent||control.dataset.selectedLabel||control.value;
        const label=[choiceLabel(field),choiceLabel(op),
          op.value==='blank'?'':value.value.trim()].filter(Boolean).join(' ');
        result.push({id:key+'\n'+label,label,remove:()=>{
          for(const item of group)if(item)workshopResetFilter(item,controls,defaultValue);
          remove?.(field);
        }});
      }
      continue;
    }
    if(key==='esper-join'&&criterionCount<2)continue;
    if(skip.includes(key)||logicalParents[key]&&!keys.has(logicalParents[key])||key==='min'&&!keys.has('stat'))continue;
    const label=labelFor?.(control,control.value.trim())||workshopFilterLabel(control,control.value.trim());
    if(!label)continue;
    result.push({id:key+'\n'+control.value,label,remove:()=>{workshopResetFilter(control,controls,defaultValue);remove?.(control);}});
  }
  return result;
}
function workshopPaintFilterStrip(root,entries,fallback){
  if(!root)return;
  const signature=JSON.stringify(entries.map(({id,label})=>[id,label]));
  if(root.dataset.signature===signature)return;
  root.dataset.signature=signature;
  root.hidden=!entries.length;
  const nodes=entries.map(({label,remove},i)=>{
    const chip=document.createElement('button');
    chip.type='button';chip.textContent=label+' ×';
    chip.setAttribute('aria-label','Remove filter: '+label);
    chip.addEventListener('click',()=>{
      remove();
      const rest=root.querySelectorAll('button');
      const next=rest[Math.min(i,rest.length-1)]||fallback;
      next?.focus({preventScroll:true});
    });
    return chip;
  });
  root.replaceChildren(...nodes);
}

// Radio disclosure facets use browser keyboard behavior and preserve native form values.
function workshopUnitPickerControls(root){
  const groups=[...(root?.querySelectorAll?.('[data-unit-picker-choice]')||[])];
  const fold=value=>value.normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const sync=()=>{
    for(const group of groups){
      const chosen=group.querySelector('input[type="radio"]:checked');
      const value=group.querySelector('[data-unit-choice-value]');
      if(chosen&&value)value.textContent=chosen.closest('label')?.title||chosen.value;
    }
    const job=root?.querySelector?.('input[name$="exact-job"]:checked');
    for(const input of root?.querySelectorAll?.('input[name$="job-slot"]')||[]){
      input.disabled=!job?.value;
      if(input.disabled)input.checked=input.value===(input.dataset.filterDefault||'');
    }
  };
  for(const group of groups){
    const query=group.querySelector('[data-unit-choice-query]');
    const rows=[...group.querySelectorAll('[data-unit-choice-option]')];
    const empty=group.querySelector('[data-unit-choice-empty]');
    const refresh=()=>{
      const term=fold(query?.value.trim()||'');
      for(const row of rows)row.hidden=Boolean(term)&&!fold(row.title).includes(term);
      if(empty)empty.hidden=rows.some(row=>!row.hidden);
    };
    query?.addEventListener('input',refresh);
    // Visibility must not mutate the applied radio option.
    group.addEventListener('toggle',()=>{if(!group.open&&query){query.value='';refresh();}});
  }
  root?.addEventListener?.('input',sync);
  sync();
  return sync;
}

// Shared searchable radio disclosures keep native form values and keyboard behavior.
function workshopMountRadioPickerChoices(scope){
  const groups=[...(scope?.querySelectorAll('[data-party-vc-choices]')||[])];
  const paint=()=>{
    for(const group of groups){
      const selected=group.querySelector('input:checked');
      group.querySelector('[data-party-vc-choice-current]').textContent=selected?.dataset.vcChoiceLabel||'Choose';
    }
  };
  for(const group of groups){
    const search=group.querySelector('[data-party-vc-choice-search]');
    const options=[...group.querySelectorAll('input[type="radio"]')];
    const row=option=>option.closest('label');
    const visible=()=>options.filter(option=>!row(option).hidden);
    const showChoices=()=>{
      const words=lookupText(search.value).trim().split(/\s+/).filter(Boolean);
      for(const option of options)row(option).hidden=!words.every(word=>lookupText(option.dataset.vcChoiceLabel).includes(word));
      group.querySelector('[data-party-vc-choice-empty]').hidden=visible().length>0;
    };
    const finishChoice=()=>{group.open=false;group.querySelector('summary').focus({preventScroll:true});paint();};
    search.addEventListener('input',showChoices);
    search.addEventListener('keydown',event=>{
      if(event.isComposing||!['Enter','ArrowDown'].includes(event.key))return;
      event.preventDefault();
      const matches=visible();
      if(event.key==='Enter'&&matches.length===1){matches[0].click();finishChoice();}
      else matches[0]?.focus();
    });
    group.addEventListener('click',event=>{
      if(event.detail>0&&event.target.closest('.party-vc-choice-list label'))finishChoice();
    });
    group.addEventListener('input',paint);
    group.addEventListener('keydown',event=>{
      if(!group.open||event.isComposing)return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();finishChoice();return;
      }
      if(event.key==='Enter'&&options.includes(event.target)){
        event.preventDefault();event.target.click();finishChoice();
      }
    });
    group.addEventListener('toggle',()=>{if(!group.open&&search.value){search.value='';showChoices();}});
  }
  paint();
  return paint;
}
