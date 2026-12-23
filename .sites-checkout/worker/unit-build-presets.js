const workshopUnitBuildKey='visions-workshop:unit-builds:v1';
const workshopUnitBuildFields=/^(?:unit|gear[123](?:-type|-tier|-observed)?|esper(?:-tier|-resonance|-stage|-board)?|card[12](?:-tier)?|sub-rank|subjob|support[12]|reaction|reincarnation|trust-stones|trust-perks|wb-projection)$/;
function unitBuildSlotPrefix(slot){return slot===1?'':'p'+slot+'-';}
function workshopUnitBuildValues(params,slot){
  const prefix=unitBuildSlotPrefix(slot), result=new URLSearchParams();
  for(const [key,value] of params){
    if(!key.startsWith(prefix))continue;
    const field=key.slice(prefix.length);
    if(workshopUnitBuildFields.test(field)&&value.trim()&&value.length<=8000)result.set(field,value);
  }
  return result;
}
function workshopApplyUnitBuild(params,slot,snapshot){
  if(!Number.isInteger(slot)||slot<1||slot>5)throw new RangeError('Choose a formation slot.');
  const build=workshopUnitBuildValues(snapshot,1);
  if(!build.has('unit'))throw new RangeError('The saved build has no unit.');
  const prefix=unitBuildSlotPrefix(slot), next=new URLSearchParams(params);
  for(const key of [...next.keys()])if(key.startsWith(prefix)&&
    (workshopUnitBuildFields.test(key.slice(prefix.length))||key===prefix+'commander-effects'))next.delete(key);
  for(const [key,value] of build)next.set(prefix+key,value);
  return next;
}
const workshopUnitBuildLimit=36;
function workshopValidUnitBuild(row){
  return typeof row?.id==='string'&&/^[\w-]{1,80}$/.test(row.id)&&typeof row.name==='string'&&row.name.trim()&&row.name.length<=48&&
    typeof row.unit==='string'&&row.unit.length<=260&&typeof row.params==='string'&&row.params.length<=16000&&
    workshopUnitBuildValues(new URLSearchParams(row.params),1).has('unit');
}
function workshopReadUnitBuilds(storage){
  const list=JSON.parse(storage.getItem(workshopUnitBuildKey)||'[]');
  return Array.isArray(list)?list.filter(workshopValidUnitBuild).slice(0,workshopUnitBuildLimit):[];
}
function mergeWorkshopUnitBuildBackup(current,backup){
  if(backup?.format!=='visions-workshop-unit-builds-v1'||!Array.isArray(backup.builds)||
     backup.builds.length>workshopUnitBuildLimit||!backup.builds.every(workshopValidUnitBuild))
    throw new Error('This is not a valid Workshop unit-build backup.');
  const seen=new Set(current.map(row=>row.id));
  const added=[];
  for(const row of backup.builds){
    if(seen.has(row.id))continue;
    seen.add(row.id);
    added.push({id:row.id,name:row.name,unit:row.unit,params:workshopUnitBuildValues(new URLSearchParams(row.params),1).toString()});
  }
  if(current.length+added.length>workshopUnitBuildLimit)throw new Error('This browser is too full to restore all builds. Export a backup and make room first.');
  return {rows:[...current,...added],added:added.length};
}
function initWorkshopUnitBuilds(partyForm,partyUrl,applySlot){
  const dialog=document.querySelector('[data-unit-builds]');
  if(!dialog||typeof dialog.showModal!=='function')return;
  const field=dialog.querySelector('[data-unit-build-name]'),saveForm=field.form;
  const picker=dialog.querySelector('[data-unit-build-picker]'),load=dialog.querySelector('[data-unit-build-load]');
  const remove=dialog.querySelector('[data-unit-build-remove]'), status=dialog.querySelector('[data-unit-build-status]');
  const feedback=document.querySelector('[data-formation-feedback]');
  const backupBar=document.createElement('div');backupBar.className='unit-build-buttons';status.before(backupBar);
  const button=label=>{const el=document.createElement('button');el.type='button';el.className='button client-enamel';el.textContent=label;return el;};
  const dump=button('Export saved builds'),restore=button('Import saved builds'),undo=button('Undo saved-build change'),undoLoad=button('Undo last load into this slot');
  const lastLoadKey='visions-workshop:unit-build-load-undo:v1';
  const file=document.createElement('input');file.type='file';file.hidden=true;file.accept='.json,application/json';
  backupBar.append(dump,restore,file,undo,undoLoad);undo.hidden=undoLoad.hidden=true;
  const decision=document.createElement('div'),question=document.createElement('p'),affirm=button('Apply'),cancel=button('Cancel');
  decision.append(question,affirm,cancel);backupBar.after(decision);decision.hidden=true;
  let slot=0,origin=null,rows=[],pending=null,undoRows=null;
  const clearDecision=()=>{decision.hidden=true;pending=null;};
  const ask=(title,action,trigger,operation)=>{question.textContent=title;affirm.textContent=action;pending={trigger,operation};decision.hidden=false;cancel.focus();};
  cancel.addEventListener('click',()=>{const trigger=pending?.trigger;clearDecision();trigger?.focus();});
  affirm.addEventListener('click',()=>{const operation=pending?.operation;clearDecision();operation?.();if(dialog.open)picker.focus();});
  function update(next){
    const original=workshopReadUnitBuilds(localStorage);write(next);undoRows=original;undo.hidden=false;
  }
  undo.addEventListener('click',()=>{
    if(!undoRows)return;
    try{write(undoRows);undoRows=null;undo.hidden=true;populate();status.textContent='Saved builds restored.';picker.focus();}
    catch{status.textContent='Could not restore saved builds.';}
  });
  const lastLoad=()=>{try{return JSON.parse(sessionStorage.getItem(lastLoadKey)||'null');}catch{return null;}};
  const slotValues=(params,slotNumber)=>workshopUnitBuildValues(params,slotNumber).toString();
  const undoableLoad=()=>{
    const previous=lastLoad();
    return previous?.slot===slot&&slotValues(partyUrl().searchParams,slot)===previous.after?previous:null;
  };
  undoLoad.addEventListener('click',()=>{
    const previous=undoableLoad();
    if(!previous){undoLoad.hidden=true;status.textContent='The slot changed since the last load; nothing was overwritten.';return;}
    const destination=partyUrl();
    if(previous.before){
      destination.search=workshopApplyUnitBuild(destination.searchParams,slot,new URLSearchParams(previous.before)).toString();
      const bound=unitBuildSlotPrefix(slot)+'commander-effects';
      if(previous.commanderEffects)destination.searchParams.set(bound,previous.commanderEffects);
    }else{
      const prefix=unitBuildSlotPrefix(slot);
      for(const key of [...destination.searchParams.keys()])if(key.startsWith(prefix)&&
        (workshopUnitBuildFields.test(key.slice(prefix.length))||key===prefix+'commander-effects'))destination.searchParams.delete(key);
    }
    try{sessionStorage.removeItem(lastLoadKey);}catch{}
    applySlot(destination);
  });
  dump.addEventListener('click',()=>{
    try{
      const builds=workshopReadUnitBuilds(localStorage);
      const href=URL.createObjectURL(new Blob([JSON.stringify({format:'visions-workshop-unit-builds-v1',builds},null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=href;link.download='visions-workshop-unit-builds.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
      status.textContent='Saved-build backup downloaded. It contains unit loadouts, not full formations.';
    }catch{status.textContent='Could not export saved builds.';}
  });
  restore.addEventListener('click',()=>file.click());
  file.addEventListener('change',async()=>{
    const selected=file.files?.[0];file.value='';if(!selected)return;
    try{
      if(selected.size>650000)throw new Error('This backup exceeds the file size limit.');
      const backup=JSON.parse(await selected.text());
      if(!dialog.open)return;
      const merged=mergeWorkshopUnitBuildBackup(workshopReadUnitBuilds(localStorage),backup);
      if(merged.added)update(merged.rows);
      populate();status.textContent=merged.added?'Imported '+merged.added+' saved '+(merged.added===1?'build.':'builds.')+' Existing copies were kept.':'No new builds to restore.';
    }catch(error){status.textContent=error instanceof SyntaxError?'This is not a readable JSON backup.':error.message;}
  });

  function populate(selected=''){
    rows=workshopReadUnitBuilds(localStorage);
    picker.replaceChildren(new Option(rows.length?'Choose a saved build':'No saved builds yet',''),
      ...rows.map(row=>new Option(row.name+' · '+row.unit,row.id)));
    picker.value=rows.some(row=>row.id===selected)?selected:'';
    picker.disabled=!rows.length;load.disabled=remove.disabled=!picker.value;
  }
  function write(next){localStorage.setItem(workshopUnitBuildKey,JSON.stringify(next));}
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-open-unit-builds]');
    if(!button)return;
    const n=Number(button.dataset.openUnitBuilds),member=partyForm.querySelector('[data-party-member="'+n+'"]');
    if(!member||member.disabled||member.hidden)return;
    slot=n;origin=button;
    undoLoad.hidden=!undoableLoad();
    const input=member.querySelector('[data-party-unit-selection]');
    const hasUnit=workshopUnitBuildValues(partyUrl().searchParams,slot).has('unit');
    dialog.querySelector('h2').textContent='Unit '+slot+' builds';
    field.value=hasUnit?(input.value.split(' [')[0].trim().slice(0,48)||''):'';
    saveForm.hidden=!hasUnit;
    status.textContent='';
    try{populate();}catch{status.textContent='Saved builds are unavailable in this browser.';load.disabled=remove.disabled=picker.disabled=true;}
    dialog.showModal();
  });
  picker.addEventListener('change',()=>{load.disabled=remove.disabled=!picker.value;});
  dialog.addEventListener('close',()=>{clearDecision();origin?.focus();});
  saveForm.addEventListener('submit',event=>{
    event.preventDefault();
    const name=field.value.trim(),snapshot=workshopUnitBuildValues(partyUrl().searchParams,slot);
    if(!name||!snapshot.has('unit')){status.textContent='Choose a unit and give the build a name.';return;}
    try{
      populate(picker.value);
      const unit=partyForm.querySelector('[data-party-member="'+slot+'"] [data-party-unit-selection]').value.split(' [')[0].trim().slice(0,260);
      const existing=rows.find(row=>row.name.normalize('NFKC').toLowerCase()===name.normalize('NFKC').toLowerCase()&&row.unit===unit);
      if(!existing&&rows.length>=workshopUnitBuildLimit){status.textContent='Remove a saved build before adding another.';return;}
      const params=snapshot.toString();
      if(params.length>16000){status.textContent='This build is too large to save.';return;}
      const next={id:existing?.id??crypto.randomUUID(),name,unit,params};
      const save=()=>{
        try{update([next,...workshopReadUnitBuilds(localStorage).filter(row=>row.id!==next.id)]);populate(next.id);status.textContent='Saved '+name+' in this browser.';}
        catch{status.textContent='Could not save this build in this browser.';}
      };
      if(existing)ask('Replace saved build “'+name+'”?','Replace saved build',saveForm.querySelector('button[type=submit]'),save);
      else save();
    }catch{status.textContent='Could not save this build in this browser.';}
  });
  remove.addEventListener('click',()=>{
    const row=rows.find(item=>item.id===picker.value);
    if(!row)return;
    ask('Remove saved build “'+row.name+'”? Your formation will not change.','Remove saved build',remove,()=>{
      try{update(workshopReadUnitBuilds(localStorage).filter(item=>item.id!==row.id));populate();status.textContent='Removed '+row.name+'.';}
      catch{status.textContent='Could not remove the saved build.';}
    });
  });
  load.addEventListener('click',()=>{
    const row=rows.find(item=>item.id===picker.value);
    if(!row)return;
    const destination=partyUrl(), current=workshopUnitBuildValues(destination.searchParams,slot);
    const commanderEffects=destination.searchParams.get(unitBuildSlotPrefix(slot)+'commander-effects');
    destination.search=workshopApplyUnitBuild(destination.searchParams,slot,new URLSearchParams(row.params)).toString();
    if(destination.search.length>16000){status.textContent='The resulting formation is too large to load.';return;}
    const apply=()=>{
      if(feedback)feedback.textContent='Loading '+row.name+' into Unit '+slot+'…';
      try{sessionStorage.setItem(lastLoadKey,JSON.stringify({slot,before:current.toString(),after:slotValues(destination.searchParams,slot),commanderEffects}));}catch{}
      applySlot(destination);
    };
    if(current.has('unit'))ask('Load “'+row.name+'” into Unit '+slot+'? Only that slot changes.','Load in Unit '+slot,load,apply);
    else apply();
  });
}
