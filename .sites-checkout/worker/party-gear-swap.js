// Read compact server-emitted choices without creating hidden DOM options.
const partyChoiceCache=new WeakMap();
function partyNativeChoiceData(form){
  if(partyChoiceCache.has(form))return partyChoiceCache.get(form);
  const source=form.querySelector?.('[data-party-choice-data]');
  if(!source)return null;
  try{const parsed=JSON.parse(source.textContent);partyChoiceCache.set(form,parsed);return parsed;}catch{return null;}
}
const partyChoiceOptionCache=new WeakMap();
function partyNativeChoiceOptions(data,kind){
  if(!data)return null;
  if(!partyChoiceOptionCache.has(data))partyChoiceOptionCache.set(data,new Map());
  const cache=partyChoiceOptionCache.get(data);
  if(cache.has(kind))return cache.get(kind);
  const source=data[kind==='equipment-all'?'equipment':kind];
  if(!Array.isArray(source))return null;
  const rows=source.filter(row=>kind!=='equipment'||row[3]).map(([id,value,extra,types,hasJobPointsEffect])=>({
    value,...(kind==='cards'&&extra?{pickerHidden:types,canonicalName:extra,hasJobPointsEffect}:{}),dataset:kind==='units'?{partyUnitId:id,partyUnitSlug:extra,partyUnitGearTypes:types}:
      kind==='espers'||kind==='cards'?{partyUniqueId:id}:
      {partyGearId:id,partyGearTmr:kind==='tmr'?'1':'0',gearCategories:extra}
  }));
  cache.set(kind,rows);
  return rows;
}
function preparePartyNativeChoices(form,data){
  if(!data)return;
  const ready=new Set();
  const populate=input=>{
    const label=input?.getAttribute?.('list'),kind=label?.slice(5);
    if(!kind||!label.startsWith('team-')||kind!=='cards'&&ready.has(kind))return;
    const rows=partyNativeChoiceOptions(data,kind),list=form.querySelector('#'+label);
    if(!rows||!list)return;
    const batch=document.createDocumentFragment();
    for(const row of rows){
      if(kind==='cards'&&!vcPickerCanShow(row,input.value))continue;
      const opt=document.createElement('option');opt.value=row.value;if(row.pickerHidden)opt.label=vcPickerLabels[row.pickerHidden];batch.append(opt);
    }
    if(kind==='cards')list.replaceChildren(batch);else{list.append(batch);ready.add(kind);}
  };
  form.addEventListener('focusin',event=>populate(event.target));
  form.addEventListener('pointerdown',event=>populate(event.target));
  form.addEventListener('input',event=>{if(event.target.getAttribute?.('list')==='team-cards')populate(event.target);});
}
// Both Formation and the compact Builder use this same form. The picker and
// the swap validator read the same archive-backed main-job category lists.
function preparePartyGearSwap(form,data=partyNativeChoiceData(form)){
  const index=(options,entries)=>{
    const result=new Map();
    for(const option of options)for(const value of entries(option)){
      const key=lookupText(value||'');
      if(!key)continue;
      if(!result.has(key))result.set(key,option);
      else if(result.get(key)!==option)result.set(key,null);
    }
    return result;
  };
  const units=index(partyNativeChoiceOptions(data,'units')??form.querySelectorAll('#team-units option[data-party-unit-id]'),option=>
    [option.value,option.dataset.partyUnitId,option.dataset.partyUnitSlug]);
  const gear=index(data?[...partyNativeChoiceOptions(data,'equipment-all'),...partyNativeChoiceOptions(data,'tmr')]:form.querySelectorAll('#team-equipment-all option, #team-tmr option'),option=>
    [option.value,option.dataset.partyGearId]);
  const byControl=new Map([...form.querySelectorAll('[data-party-unit-selection]')].map(control=>[
    control,control.closest('[data-party-member]')
  ]));
  const find=(catalog,value)=>{
    const raw=String(value||'').trim();
    return catalog.get(lookupText(raw.match(/\[([A-Z0-9_]+)\]$/)?.[1]||raw));
  };
  return control=>{
    const member=byControl.get(control);
    if(!member||member.disabled||control.dataset.workshopDraft==='true')return [];
    const next=find(units,control.value);
    // Leave unfinished typed names alone and never revalidate a reselected unit.
    if(!next||member.dataset.partySelectedUnit===next.dataset.partyUnitId)return [];
    member.dataset.partySelectedUnit=next.dataset.partyUnitId;
    member.dataset.partyGearTypes=next.dataset.partyUnitGearTypes||'';
    const eligible=new Set(member.dataset.partyGearTypes.split(',').filter(Boolean));
    const prefix=control.name.slice(0,-'unit'.length);
    const removed=[];
    for(const slot of ['gear1','gear2','gear3']){
      const name=prefix+slot, input=form.elements.namedItem(name);
      if(!input)continue;
      const choice=find(gear,input.dataset.workshopDraft==='true'?input.dataset.workshopCommitted:input.value);
      if(!choice)continue;
      const fitsSlot=(choice.dataset.partyGearTmr==='1')===(slot==='gear3');
      const fitsJob=choice.dataset.gearCategories.split(',').some(category=>eligible.has(category));
      if(fitsSlot&&fitsJob)continue;
      removed.push(choice.value);
      input.value='';
      input.dispatchEvent(new Event('input',{bubbles:true}));
      for(const suffix of ['-type','-tier','-observed']){
        const setting=form.elements.namedItem(name+suffix);
        if(setting){setting.value='';delete setting.dataset.observedId;}
      }
    }
    return removed;
  };
}
