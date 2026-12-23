// Store filter preferences separately from search text, loadout, and eligibility.
const partyPickerFilterFamily=key=>['card1','card2'].includes(key)?'cards':
  ['gear1','gear2','gear3'].includes(key)?'gear':key==='esper'?'esper':key==='unit'?'unit':'';
const partyPickerGearLocal=new Set(['category','subtype','upgrade','scope']);
function partyPickerFiltersFor(store,key,reference=''){
  const family=partyPickerFilterFamily(key);
  const rows=name=>Array.isArray(store?.[name])?store[name].filter(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(value=>typeof value==='string')):[];
  if(!Object.hasOwn(store||{},family)){
    return [...new URLSearchParams(reference)].filter(([name])=>!['q','layout','tab','vc-fit'].includes(name)&&
      (family!=='gear'||!partyPickerGearLocal.has(name)));
  }
  return family==='gear'?[...rows(family),...rows(key==='gear3'?'tmr':'gearOrdinary')]:rows(family);
}
function partyPickerSaveFilters(store,key,pairs){
  const family=partyPickerFilterFamily(key);
  if(!family)return store;
  if(family!=='gear')return {...store,[family]:pairs};
  const tmr=key==='gear3';
  return {...store,gear:pairs.filter(([name])=>name!=='equip-type'&&!partyPickerGearLocal.has(name)),
    [tmr?'tmr':'gearOrdinary']:pairs.filter(([name])=>partyPickerGearLocal.has(name)&&(!tmr||name!=='category'))};
}
function partyPickerSelectFilter(input,value,fallback=''){
  return input.tagName==='SELECT'&&input.options&&![...input.options].some(option=>option.value===value&&!option.disabled)?fallback:value;
}

// Shared between Formation and the inline unit dossier Esper picker.
function workshopMountEsperChoices(scope){
  const esperChoices=[...(scope?.querySelectorAll('[data-esper-choice]')||[])].map(root=>({
    panel:root.querySelector('details'),input:root.querySelector('[data-esper-choice-value]'),
    search:root.querySelector('[data-esper-choice-search]'),current:root.querySelector('[data-esper-choice-current]'),
    choices:[...root.querySelectorAll('[data-esper-choice-option]')],empty:root.querySelector('[data-esper-choice-empty]')
  }));
  const paintEsperChoices=()=>{
    for(const {panel,input,current,choices} of esperChoices){
      const selected=choices.find(button=>button.dataset.esperChoiceOption===input.value);
      if(!selected)input.value=input.dataset.filterDefault||'';
      const label=(selected||choices.find(button=>button.dataset.esperChoiceOption===input.value))?.textContent||'Choose';
      current.textContent=label;
      input.dataset.selectedLabel=label;
      panel.querySelector('summary').setAttribute('aria-label',input.getAttribute('aria-label')+': '+label);
      for(const button of choices)button.setAttribute('aria-pressed',String(button.dataset.esperChoiceOption===input.value));
    }
  };
  for(const {panel,input,search,choices,empty} of esperChoices){
    const filter=()=>{
      const words=String(search?.value||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
      for(const button of choices)button.hidden=!words.every(word=>button.textContent.toLowerCase().includes(word));
      if(empty)empty.hidden=choices.some(button=>!button.hidden);
    };
    panel.addEventListener('toggle',()=>{
      if(!panel.open)return;
      for(const other of esperChoices)if(other.panel!==panel)other.panel.open=false;
      if(search){search.value='';filter();search.focus();}
    });
    panel.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&panel.open){event.stopPropagation();event.preventDefault();panel.open=false;panel.querySelector('summary').focus();}
    });
    search?.addEventListener('input',filter);
    search?.addEventListener('keydown',event=>{
      if(event.isComposing)return;
      if(event.key==='ArrowDown'){event.preventDefault();choices.find(button=>!button.hidden)?.focus();}
      if(event.key==='Enter'&&choices.filter(button=>!button.hidden).length===1){event.preventDefault();choices.find(button=>!button.hidden).click();}
    });
    for(const button of choices)button.addEventListener('click',()=>{
      input.value=button.dataset.esperChoiceOption;
      panel.open=false;paintEsperChoices();panel.querySelector('summary').focus();
      if(input.name)input.dispatchEvent(new Event('input',{bubbles:true}));
    });
  }
  paintEsperChoices();
  return paintEsperChoices;
}

/* Party member pickers enhance the native GET form; selections still use its existing live preview. */
{
  const form=document.querySelector('[data-party-form]');
  const dialog=document.querySelector('.party-pick-dialog');
  if(form&&dialog&&typeof dialog.showModal==='function'&&typeof AbortController==='function'){
    const field=(n,key)=>form.elements.namedItem(String(n)==='1'?key:'p'+n+'-'+key);
    const query=dialog.querySelector('[data-party-pick-query]'),results=dialog.querySelector('[data-party-pick-grid]');
    const status=dialog.querySelector('[data-party-pick-status]'),prev=dialog.querySelector('[data-party-pick-prev]'),next=dialog.querySelector('[data-party-pick-next]');
    const reset=dialog.querySelector('[data-party-pick-reset]');
    const filterStrip=workshopActiveFilterStrip(dialog.querySelector('.party-pick-results-head'),'before');
    const searchLabel=dialog.querySelector('[data-party-pick-search-label]');
    const equippedJump=dialog.querySelector('[data-party-pick-current]');
    const pageLabel=dialog.querySelector('[data-party-pick-page]');
    const equippedPanel=dialog.querySelector('[data-party-equipped-stats]');
    const equippedBody=equippedPanel?.querySelector('[data-party-equipped-item-body]');
    const unequipDialog=document.querySelector('.party-unequip-dialog');
    const equipmentSlotLabels={gear1:'Gear 1',gear2:'Gear 2',gear3:'TMR',esper:'Esper',card1:'Main Vision Card',card2:'Sub Vision Card'};
    const itemData=encoded=>{try{return JSON.parse(encoded||'null');}catch{return null;}};
    const slotEdit=(n,key)=>document.querySelector('[data-party-formation-edit="'+n+'"][data-party-formation-field="'+key+'"]');

    const gearKeys=['gear1','gear2','gear3'];
    const gearSuffix=['','-type','-tier','-observed'];
    const dragLabel='application/x-workshop-formation-equipment';
    let gearDrag=null,gearClipboard=null,gearBusy=false;
    const gearPickerTargets=document.createElement('div');
    gearPickerTargets.className='board-controls';
    gearPickerTargets.dataset.gearDropTargets='';
    gearPickerTargets.hidden=true;gearPickerTargets.setAttribute('role','group');gearPickerTargets.setAttribute('aria-label','Equipment drop targets');
    query.closest('.party-pick-search-row')?.before(gearPickerTargets);
    const gearFeedback=(message)=>{
      status.textContent=message;
      const feedback=document.querySelector('[data-party-form] [data-formation-feedback]')||document.querySelector('[data-formation-feedback]');
      if(feedback)feedback.textContent=message;
    };
    const gearSlotName=(n,k)=>(n===1?'':'p'+n+'-')+k;
    const gearRead=(n,k)=>field(n,k)?.dataset.workshopDraft==='true'?field(n,k).dataset.workshopCommitted||'':field(n,k)?.value||'';
    const gearUnit=n=>gearRead(n,'unit');
    const gearFromEquipped=el=>{
      const n=Number(el.dataset.partyFormationEdit),key=el.dataset.partyFormationField;
      const info=itemData(el.dataset.formationEquippedStats);
      if(!gearKeys.includes(key)||!gearUnit(n)||!gearRead(n,key)||!info?.itemId||!info?.wearer)return null;
      return {from:n,key,id:info.itemId,name:info.name};
    };
    const gearDropKey=(n,key,item)=>{
      const permitted=item.key==='gear3'?['gear3']:['gear1','gear2'];
      if(key)return permitted.includes(key)?key:null;
      const choices=permitted.filter(k=>n!==item.from||k!==item.key);
      return choices.find(k=>!gearRead(n,k))||choices.find(k=>k===item.key)||choices[0]||null;
    };
    const gearPaintTargets=item=>{
      gearPickerTargets.replaceChildren();gearPickerTargets.hidden=!item||!dialog.open;
      if(gearPickerTargets.hidden)return;
      const lead=document.createElement('span');lead.textContent='Drop on a unit or select a target:';gearPickerTargets.append(lead);
      for(const member of form.querySelectorAll('[data-party-member]:not([hidden])')){
        const n=Number(member.dataset.partyMember),unit=gearUnit(n);
        if(!unit||member.disabled)continue;
        const target=document.createElement('button');target.type='button';target.className='button client-enamel';
        target.dataset.gearDropUnit=String(n);
        target.textContent=unit.replace(/\s*\[[A-Z0-9_]+\]$/,'');
        target.setAttribute('aria-label','Equip to Unit '+n+' '+target.textContent);
        gearPickerTargets.append(target);
      }
    };
    const gearStartDrag=(event,item)=>{
      if(!event.dataTransfer||!item||gearBusy){event.preventDefault();return;}
      gearDrag={...item,copy:event.shiftKey||!item.from};
      event.dataTransfer.effectAllowed=item.from?'copyMove':'copy';
      event.dataTransfer.setData(dragLabel,item.id);
      if(dialog.open)gearPaintTargets(item);
    };
    function gearCopy(item){
      if(!item||gearBusy)return;
      gearClipboard={...item,copy:true};
      gearPaintTargets(item);
      gearFeedback('Copied '+item.name+'. Choose a unit or equipment slot. Esc cancels.');
    }
    const gearTarget=(el,item)=>{
      const picker=el.closest('[data-gear-drop-unit]');
      if(picker)return {n:Number(picker.dataset.gearDropUnit),key:null};
      const slot=el.closest('[data-party-formation-field]');
      const card=el.closest('[data-party-formation-card]');
      if(!card||card.hidden)return null;
      const key=slot?.dataset.partyFormationField;
      return {n:Number(card.dataset.partyFormationCard),key:gearKeys.includes(key)?key:null};
    };
    async function gearDrop(item,target){
      if(!item||!target||gearBusy)return;
      const n=target.n,key=gearDropKey(n,target.key,item);
      if(!gearUnit(n)||!key||!field(n,key)){gearFeedback('Choose a unit and a compatible equipment slot.');return;}
      if(n===item.from&&key===item.key)return;
      const build=form.workshopBuildUrl?.();
      if(!build)return;
      const before=build.href;
      if(item.from&&gearFromEquipped(slotEdit(item.from,item.key)||{dataset:{}})?.id!==item.id){
        gearFeedback('The source item changed. Select it again.');return;
      }
      const occupied=Boolean(gearRead(n,key)),swap=occupied&&item.from&&!item.copy;
      if(occupied&&!swap){gearFeedback('Choose an empty '+equipmentSlotLabels[key]+' slot to copy this item.');return;}
      const get=(n,k)=>{
        const out=new Map(gearSuffix.map(s=>[s,build.searchParams.get(gearSlotName(n,k)+s)||'']));
        if(k==='gear3')for(const f of ['trust-stones','trust-perks'])out.set(f,build.searchParams.get(gearSlotName(n,f))||'');
        return out;
      };
      const source=item.from?get(item.from,item.key):new Map([['',item.id],['-type',item.type||'']]);
      source.set('',item.id);
      const changes=new Map();
      const queue=(n,k,values)=>{
        for(const suffix of gearSuffix)changes.set(gearSlotName(n,k)+suffix,values.get(suffix)||'');
        if(k==='gear3')for(const f of ['trust-stones','trust-perks'])changes.set(gearSlotName(n,f),values.get(f)||'');
      };
      if(item.from&&!item.copy)queue(item.from,item.key,swap?get(n,key):new Map());
      queue(n,key,source);
      for(const [name,value] of changes){if(value)build.searchParams.set(name,value);else build.searchParams.delete(name);}
      build.searchParams.set('view','party-export');
      gearBusy=true;
      gearFeedback('Checking '+item.name+' against this lineup.');
      try{
        const reply=await fetch(build,{headers:{Accept:'application/json'}});
        const result=await reply.json();
        if(!reply.ok)throw Error((Array.isArray(result.details)?result.details[0]:null)||result.error||'This equipment change is not allowed.');
        if(form.workshopBuildUrl?.().href!==before)throw Error('The lineup changed before this could be applied.');
        const changed=result.members?.find(m=>m.slot===n);
        if(changed?.loadout?.[key]!==item.id)throw Error('The destination cannot equip that exact item.');
        if(swap&&!result.members?.find(m=>m.slot===item.from)?.loadout?.[item.key])throw Error('The other item cannot be swapped back.');
        for(const [name,stored] of changes){
          const control=form.elements.namedItem(name);
          if(!control)continue;
          let value=stored;
          if(name.endsWith('-observed')){
            const parts=value.match(/^([A-Z0-9_]+):(.*)$/);
            control.dataset.observedId=parts?.[1]||'';
            if(parts)value=parts[2];
          }
          control.value=value;
          if(control.dataset.workshopDraft==='true'){
            control.dataset.workshopDraft='false';control.dataset.workshopCommitted=value;
          }
        }
        field(n,key).dispatchEvent(new Event('input',{bubbles:true}));
        field(n,key).dispatchEvent(new Event('change',{bubbles:true}));
        gearDrag=gearClipboard=null;gearPaintTargets(null);
        if(dialog.open)dialog.close();
        gearFeedback((swap?'Swapped ':item.from&&!item.copy?'Moved ':item.from?'Copied ':'Equipped ')+item.name+' to Unit '+n+'.');
      }catch(error){gearFeedback(error.message+' No equipment changed.');}
      finally{gearBusy=false;}
    }
    const clearGearHighlight=()=>document.querySelectorAll('[data-gear-drop-hover]').forEach(el=>el.removeAttribute('data-gear-drop-hover'));
    document.addEventListener('dragstart',event=>{
      const el=event.target.closest('.formation-slot-action[draggable="true"]');
      if(el)gearStartDrag(event,gearFromEquipped(el));
    });
    document.addEventListener('dragover',event=>{
      if(!gearDrag)return;
      const target=gearTarget(event.target,gearDrag);
      if(!target||!gearUnit(target.n)||!gearDropKey(target.n,target.key,gearDrag)||!event.dataTransfer)return;
      event.preventDefault();event.dataTransfer.dropEffect=gearDrag.copy||event.shiftKey?'copy':'move';
      const el=event.target.closest('[data-gear-drop-unit],.formation-slot-action,[data-party-formation-card]');
      if(el&&!el.hasAttribute('data-gear-drop-hover')){clearGearHighlight();el.setAttribute('data-gear-drop-hover','');}
    });
    document.addEventListener('drop',event=>{
      const target=gearDrag&&gearTarget(event.target,gearDrag);
      if(!target||!event.dataTransfer?.types.includes(dragLabel))return;
      event.preventDefault();
      const item={...gearDrag,copy:gearDrag.copy||event.shiftKey};
      gearDrag=null;clearGearHighlight();void gearDrop(item,target);
    });
    document.addEventListener('dragend',()=>{gearDrag=null;clearGearHighlight();gearPaintTargets(gearClipboard);});
    document.addEventListener('click',event=>{
      const equipped=event.target.closest('.formation-slot-action[draggable="true"]');
      if(event.shiftKey&&equipped){
        const item=gearFromEquipped(equipped);
        if(item){event.preventDefault();event.stopImmediatePropagation();gearCopy(item);}
        return;
      }
      const target=gearClipboard&&gearTarget(event.target,gearClipboard);
      if(!target||event.target.closest('[data-party-remove-slot],a')||dialog.open&&!gearPickerTargets.contains(event.target))return;
      event.preventDefault();event.stopImmediatePropagation();void gearDrop(gearClipboard,target);
    },true);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&gearClipboard){
        gearClipboard=null;gearPaintTargets(null);gearFeedback('Equipment copy canceled.');
        event.preventDefault();event.stopImmediatePropagation();
      }
    },true);
    dialog.addEventListener('close',()=>{gearDrag=null;gearPaintTargets(null);});
    const wearerLabel=({name,field})=>name+' ('+equipmentSlotLabels[field]+')';
    const wearerBadge=wearers=>{
      if(!wearers.length)return null;
      const first=wearers[0],label='Equipped by '+wearers.map(wearerLabel).join(', ');
      const badge=document.createElement('span');badge.className='party-wearer-badge';
      badge.setAttribute('role','img');badge.setAttribute('aria-label',label);badge.title=label;
      if(first.art?.startsWith('/art/')){
        const img=document.createElement('img');img.src=first.art;img.alt='';img.width=28;img.height=28;badge.append(img);
      }else{const initial=document.createElement('span');initial.textContent=first.name.charAt(0);badge.append(initial);}
      if(wearers.length>1){const extra=document.createElement('small');extra.textContent='+'+(wearers.length-1);badge.append(extra);}
      return badge;
    };
    const collectWearers=()=>{
      const byItem=new Map(),seen=new Set();
      for(const button of document.querySelectorAll('.formation-grid [data-party-formation-field][data-formation-equipped-stats]')){
        const data=itemData(button.dataset.formationEquippedStats),wearer=data?.wearer;
        if(!data?.itemId||!wearer||!Object.hasOwn(equipmentSlotLabels,wearer.field))continue;
        const slot=wearer.slot+':'+wearer.field;
        if(seen.has(slot))continue;
        seen.add(slot);
        if(!byItem.has(data.itemId))byItem.set(data.itemId,[]);
        byItem.get(data.itemId).push(wearer);
      }
      return byItem;
    };
    const paintEquipped=(encoded,source)=>{
      if(!equippedPanel||!equippedBody)return;
      const item=itemData(encoded);
      const visible=Boolean(item?.name&&Array.isArray(item.stats));
      equippedPanel.hidden=!visible;
      dialog.toggleAttribute('data-has-equipped-stats',visible);
      equippedBody.replaceChildren();
      if(!visible)return;
      equippedPanel.querySelector('h3').textContent=item.title||'Equipped item';
      const title=document.createElement('p');title.className='party-equipped-name';title.textContent=item.name;
      if(item.art?.startsWith('/art/')){
        const image=document.createElement('img');image.src=item.art;image.alt='';image.width=52;image.height=52;title.prepend(image);
      }
      equippedBody.append(title);
      const badge=item.wearer&&wearerBadge([item.wearer]);if(badge)equippedBody.append(badge);
      const {partyPick:key,partySlot:n}=source.dataset;
      const editor=item.typeEditor;
      if(key.startsWith('gear')&&Array.isArray(editor?.options)&&editor.options.length>1){
        const label=document.createElement('label');
        label.className='party-equipped-type-editor';label.textContent='Equipment type ';
        const type=document.createElement('select');
        type.dataset.partyEquippedTypeEdit='';
        type.setAttribute('aria-label','Change '+item.name+' type');
        type.add(new Option('Default (auto)',''));
        for(const option of editor.options)type.add(new Option(option.label,option.value));
        const input=field(n,key);
        type.value=field(n,key+'-type')?.value||'';
        type.addEventListener('change',()=>{
          if(!dialog.open||origin!==source||input?.value!==editor.equippedValue||
            input.dataset.workshopDraft==='true')return;
          selectSlot(n,key,editor.equippedValue,[],{},type.value);
        });
        label.append(type);equippedBody.append(label);
      }

      const shortcut={
        esper:{control:'[data-party-board]',target:'.party-board-dialog',label:'Ability Board'},
        gear3:{control:'[data-party-truststones]',target:'.party-truststones-dialog',label:'Truststones'}
      }[key];
      if(shortcut){
        const editor=form.querySelector('[data-party-member="'+n+'"]')?.querySelector(shortcut.control);
        const editorDialog=document.querySelector(shortcut.target);
        if(editor&&!editor.disabled&&editorDialog){
          const open=document.createElement('button');
          open.type='button';open.className='button client-enamel party-equipped-shortcut';
          open.setAttribute('aria-haspopup','dialog');open.textContent=shortcut.label;
          open.addEventListener('click',()=>{
            if(!dialog.open||editor.disabled||editorDialog.open)return;
            const visibleSlot=()=>document.querySelector('[data-party-formation-edit="'+n+'"][data-party-formation-field="'+key+'"]');
            editorDialog.addEventListener('close',()=>requestAnimationFrame(()=>{
              const returnTo=visibleSlot();
              (returnTo?.getClientRects().length?returnTo:source)?.focus({preventScroll:true});
            }),{once:true});
            dialog.close();editor.click();
          });
          equippedBody.append(open);
        }
      }
      const reference=item.reference;
      if(reference?.label&&/^\/(?:pages|equipment|espers|vision-cards)\/[a-zA-Z0-9_-]+$/.test(reference.href||'')){
        const link=document.createElement('a');
        link.className='button client-enamel party-equipped-shortcut';
        link.href=reference.href;
        link.target='_blank';link.rel='noopener';
        link.textContent=reference.label;
        link.setAttribute('aria-label',reference.label+' for '+item.name+' (opens in a new tab)');
        equippedBody.append(link);
      }
      if(item.targetingLink?.startsWith('/equipment/')){
        const targeting=document.createElement('a');targeting.href=item.targetingLink;
        targeting.target='_blank';targeting.rel='noopener';
        targeting.textContent='Ability targeting';equippedBody.append(targeting);
      }
      if(item.variant){
        const variant=document.createElement('p');variant.className='party-equipped-variant';variant.textContent=item.variant;
        equippedBody.append(variant);
      }
      const stats=document.createElement('dl');
      for(const [label,value] of item.stats){
        const line=document.createElement('div'),name=document.createElement('dt'),amount=document.createElement('dd');
        name.textContent=label;amount.textContent=value.toLocaleString('en-US');line.append(name,amount);stats.append(line);
      }
      if(!item.stats.length){
        const none=document.createElement('p');none.textContent='No recorded stat bonuses.';equippedBody.append(none);
      }else equippedBody.append(stats);
      const targets=(names,art={})=>{
        const wrap=document.createElement('div');wrap.className='party-equipped-targets';
        for(const name of names){const tag=document.createElement('span');tag.innerHTML=inlineReferenceMarkup(name,Object.hasOwn(art,name)?art[name]:'');wrap.append(tag);}
        return wrap;
      };
      const partyGroups=entries=>{
        const groups=new Map();
        for(const row of entries){
          const jobs=[...new Set(row.jobs||[])].sort((a,b)=>a.localeCompare(b,'en'));
          const key=JSON.stringify(jobs);
          if(!groups.has(key))groups.set(key,{jobs,rows:[]});
          groups.get(key).rows.push(row);
        }
        const hasMode=entries.some(row=>row.mode);
        const fragment=document.createDocumentFragment();
        for(const {jobs,rows} of groups.values()){
          const group=document.createElement('div');group.className='party-equipped-party-group';
          if(jobs.length){
            const heading=document.createElement('h5');heading.textContent='Eligible jobs';
            const tags=targets(jobs,rows[0]?.tagArt);tags.dataset.partyAbilityJobs='';
            group.append(heading,tags);
          }else if(groups.size>1){
            const heading=document.createElement('h5');heading.textContent='No job restriction';group.append(heading);
          }
          const table=document.createElement('table');table.className='party-equipped-party-table';
          table.setAttribute('aria-label','Party ability effects');
          if(hasMode){
            const header=table.createTHead().insertRow();
            for(const [label,cls] of [['Effect',''],['Mode','party-equipped-mode']]){
              const th=document.createElement('th');th.scope='col';th.className=cls;th.textContent=label;header.append(th);
            }
          }
          const body=table.createTBody();
          for(const row of rows){
            const tr=body.insertRow(), effect=tr.insertCell();effect.textContent=row.line;
            if(row.tags?.length)effect.append(targets(row.tags,row.tagArt));
            if(hasMode){
              const mode=tr.insertCell();mode.className='party-equipped-mode';mode.textContent=row.mode||'—';
              if(!row.mode)mode.setAttribute('aria-label','No mode restriction');
            }
          }
          group.append(table);fragment.append(group);
        }
        return fragment;
      };
      for(const [heading,entries,note] of [['Party ability',item.partyAbility,item.partyAbilityNote],['Bestowed effects',item.bestowed],['Limited bestowed effects',item.limitedBestowed]]){
        const party=heading==='Party ability';
        if(!Array.isArray(entries)||(!entries.length&&!party))continue;
        const box=document.createElement('section');box.className='party-equipped-effects';
        const title=document.createElement('h4');title.textContent=heading;box.append(title);
        if(entries.length){
          if(note){
            const context=document.createElement('small');context.textContent=note;box.append(context);
          }
          if(party)box.append(partyGroups(entries));
          else{
            const list=document.createElement('ul');
            for(const row of entries){
              const effect=document.createElement('li');effect.textContent=row.line;
              if(row.tags?.length)effect.append(targets(row.tags,row.tagArt));
              list.append(effect);
            }
            box.append(list);
          }
        }else{
          const none=document.createElement('p');none.textContent='No party ability recorded.';box.append(none);
        }
        equippedBody.append(box);
      }
    };
    const searchLabels={unit:'Find a unit',gear1:'Find equipment',gear2:'Find equipment',gear3:'Find a TMR',esper:'Find an Esper',card1:'Find a card or effect',card2:'Find a card or effect'};
    let equippedResult=null,tabStop=null,queuedResultFocus=false,nearCardMatch=false;
    const focusResult=button=>{
      if(!button)return;
      if(tabStop&&button!==tabStop&&button.hasAttribute('data-party-pick-result')){
        tabStop.tabIndex=-1;button.tabIndex=0;tabStop=button;
      }
      button.focus();
    };
    status.tabIndex=-1;
    equippedJump?.addEventListener('click',async()=>{
      if(equippedResult){focusResult(equippedResult);return;}
      const currentPicker=origin;
      while(origin===currentPicker&&dialog.open&&equippedPage>page&&!equippedResult&&moreButton()){
        const before=page;
        await load(true);
        if(before===page)break;
      }
      if(origin===currentPicker&&dialog.open)focusResult(equippedResult);
    });
    const remembered=new Map(),pickerResponses=new Map();
    const scrollBox=[results,dialog.querySelector('.party-pick-body'),dialog].filter(Boolean);
    let restoreScroll=null;
    const captureScroll=()=>scrollBox.map(box=>box.scrollTop);
    const viewportIsPhone=()=>window.matchMedia('(max-width:600px) and (pointer:coarse)').matches;
    const ownEquipment=dialog.querySelector('[data-party-pick-own]');
    const ownEquipmentLabel=dialog.querySelector('[data-party-pick-own-label]');
    let ownOnly=false;
    const paintOwn=()=>{if(ownEquipment)ownEquipment.checked=ownOnly;};
    const pickerKey=button=>{
      const {partySlot:n,partyPick:key}=button.dataset;
      return n+'|'+key+'|'+(key==='unit'?'':field(n,'unit').value.trim());
    };
    const pages=dialog.querySelector('.party-pick-pages');
    const removeSelection=dialog.querySelector('[data-party-picker-remove]');
    const gearControls=dialog.querySelector('[data-party-pick-gear-controls]');
    const equipmentReference=gearControls.querySelector('[data-party-pick-equipment-reference]');
    const equipType=gearControls.querySelector('[data-party-equip-type]');
    const equipTypeLabel=gearControls.querySelector('[data-party-gear-preselection]');
    const activeEquipType=key=>key==='gear1'||key==='gear2'?equipType?.value||'':'';
    const equipTypeButtons=[...(equipTypeLabel?.querySelectorAll('[data-party-equip-type-option]')||[])];
    const equipTypeText=()=>equipTypeButtons.find(button=>button.dataset.partyEquipTypeOption===equipType?.value)?.textContent||'Default';
    const paintEquipType=()=>{
      for(const button of equipTypeButtons)button.setAttribute('aria-pressed',String(button.dataset.partyEquipTypeOption===equipType?.value));
      const caption=equipTypeLabel?.querySelector('[data-party-equip-type-caption]');
      if(caption)caption.textContent=equipTypeText();
    };
    for(const button of equipTypeButtons)button.addEventListener('click',()=>{
      equipType.value=button.dataset.partyEquipTypeOption;
      paintEquipType();equipTypeLabel.open=false;equipTypeLabel.querySelector('summary')?.focus();search();
    });
    const filters=dialog.querySelector('[data-party-equipment-filters]');
    const gearFields=[...(filters?.querySelectorAll('select[name],input[name]')||[])];
    const gearField=name=>gearFields.find(input=>input.name===name);
    const tmrTools=dialog.querySelector('[data-party-tmr-actions]');
    const ordinaryGearTools=dialog.querySelector('[data-party-gear-sort-actions]');
    const tmrSortButtons=[...(tmrTools?.querySelectorAll('[data-tmr-sort]')||[])];
    const gearSortButtons=[...(ordinaryGearTools?.querySelectorAll('[data-gear-quick-sort]')||[])];
    for(const button of [...tmrSortButtons,...gearSortButtons])button.addEventListener('click',()=>{
      const key=origin?.dataset.partyPick;
      const requested=key==='gear3'?button.dataset.tmrSort:key==='gear1'||key==='gear2'?button.dataset.gearQuickSort:'';
      const sort=gearField('sort'),order=gearField('order');
      if(!sort||!requested)return;
      sort.value=requested;
      if(order)order.value=requested==='name'?'asc':'desc';
      paintGear();updateFilters();
    });
    const gearDetails=filters?.querySelector('details');
    const gearFilterValues=()=>Object.fromEntries(gearFields.filter(input=>!input.disabled&&input.value.trim()).map(input=>[input.name,input.value.trim()]));
    const paintGear=()=>{
      const sort=gearField('sort')?.value,order=gearField('order')?.value||'';
      for(const button of [...tmrSortButtons,...gearSortButtons]){
        const value=button.dataset.tmrSort||button.dataset.gearQuickSort;
        const effectiveSort=sort||(button.dataset.tmrSort?'spd':'name');
        button.setAttribute('aria-pressed',String(value===effectiveSort&&(value==='name'?order!=='desc':order!=='asc')));
      }
      const min=gearField('min');
      if(min){min.disabled=!gearField('stat')?.value;if(min.disabled)min.value='';}
    };
    const cardFilters=dialog.querySelector('[data-party-card-filters]');
    const cardFields=[...(cardFilters?.querySelectorAll('select[name],input[name]')||[])];
    const cardPanelButtons=[...(cardFilters?.querySelectorAll('[data-party-vc-panel-button]')||[])];
    const cardPanels=[...(cardFilters?.querySelectorAll('[data-party-vc-panel]')||[])];
    let cardPanel=cardPanels.find(panel=>!panel.hidden)?.dataset.partyVcPanel||'';
    const openCardPanel=next=>{
      cardPanel=next;
      for(const panel of cardPanels)panel.hidden=panel.dataset.partyVcPanel!==next;
      for(const button of cardPanelButtons)button.setAttribute('aria-expanded',String(button.dataset.partyVcPanelButton===next));
    };
    for(const button of cardPanelButtons)button.addEventListener('click',()=>{
      const next=button.dataset.partyVcPanelButton;
      openCardPanel(next===cardPanel?'':next);
    });
    const cardFitStatus=cardFilters?.querySelector('[data-vc-fit-status]');
    const cardFilterValues=()=>cardFields.filter(input=>!input.disabled&&input.value.trim()&&
      (input.type!=='checkbox'&&input.type!=='radio'||input.checked)&&input.value!==input.dataset.filterDefault)
      .map(input=>[input.name,input.value.trim()]);
    const paintCardChoices=workshopMountRadioPickerChoices(cardFilters);
    const paintCard=()=>{
      const label=cardFilters?.querySelector('[data-party-card-coverage-label]');
      if(label)label.textContent='Covers all '+(form.elements.namedItem('mode')?.value==='1'?5:3)+' units';
      const stat=cardFields.find(input=>input.name==='stat'&&(input.type!=='radio'||input.checked));
      const min=cardFields.find(input=>input.name==='min');
      if(min){min.disabled=!stat?.value;if(min.disabled)min.value='';}
      paintCardChoices();
    };
    const restoreCard=(saved=[])=>{
      const values=new URLSearchParams(saved);
      const cardRadios=cardFields.filter(input=>input.type==='radio');
      for(const input of cardFields){
        const fallback=input.dataset.filterDefault||'';
        if(input.type==='checkbox')input.checked=values.getAll(input.name).includes(input.value);
        else if(input.type==='radio'){
          const savedValue=values.get(input.name);
          input.checked=(cardRadios.some(radio=>radio.name===input.name&&radio.value===savedValue)?savedValue:fallback)===input.value;
        }
        else input.value=partyPickerSelectFilter(input,values.get(input.name)||fallback,fallback);
      }
      paintCard();
    };
    const esperFilters=dialog.querySelector('[data-party-esper-filters]');
    const unitFilters=dialog.querySelector('[data-party-unit-filters]');
    const layoutQuery=typeof matchMedia==='function'?matchMedia('(min-width:960px)'):null;
    const folds=[...(dialog.querySelectorAll?.('[data-party-picker-fold]')||[])];
    const syncPickerLayout=()=>{for(const fold of folds)fold.open=!layoutQuery||layoutQuery.matches;};
    syncPickerLayout();layoutQuery?.addEventListener('change',syncPickerLayout);
    const paintUnit=workshopUnitPickerControls(unitFilters);
    const unitFields=[...(unitFilters?.querySelectorAll('select[name],input[name]')||[])];
    const esperFields=[...(esperFilters?.querySelectorAll('select[name],input[name]')||[])];
    const esperQuickStats=esperFields.filter(input=>input.hasAttribute('data-esper-quick-stat'));
    const esperQuickPair=esperFilters?.querySelector('[data-esper-quick-pair]');
    const hasEsperPair=()=>esperQuickStats.length===2&&esperQuickStats.every(input=>input.checked);
    const readExtraFields=fields=>fields.filter(input=>!input.disabled&&(!['checkbox','radio'].includes(input.type)||input.checked)&&input.value.trim()&&input.value!==input.dataset.filterDefault)
      .map(input=>[input.name.slice('picker-'.length),input.value.trim()]);
    const restoreExtraFields=(fields,saved=[])=>{
      const values=new URLSearchParams(saved);
      for(const input of fields){
        const fallback=input.dataset.filterDefault||'';
        const name=input.name.slice('picker-'.length);
        if(input.type==='checkbox')input.checked=(input.hasAttribute('data-esper-quick-stat')&&values.get('aim-agi')==='1')||values.getAll(name).some(value=>value===input.value||
          name==='jobGroup'&&(value==='Ninjablade'||value==='Dagger / Ninja Blade')&&input.value==='Ninja Blade');
        else if(input.type==='radio')input.checked=(values.get(name)||fallback)===input.value;
        else input.value=partyPickerSelectFilter(input,values.get(name)||fallback,fallback);
      }
    };
    const paintEsperChoices=workshopMountEsperChoices(esperFilters);
    const paintEsper=()=>{
      paintEsperChoices();
      esperQuickPair?.setAttribute('aria-pressed',String(hasEsperPair()));
      const min=esperFields.find(input=>input.name==='picker-min');
      if(min){min.disabled=!esperFields.find(input=>input.name==='picker-stat')?.value;if(min.disabled)min.value='';}
    };
    const esperRequirement=esperFilters?.querySelector('[data-esper-requirement]');
    if(esperRequirement){
      const rule=esperFields.find(input=>input.name==='picker-stat-rule');
      const stat=esperRequirement.querySelector('[data-esper-requirement-stat]');
      const op=esperRequirement.querySelector('[data-esper-requirement-op]');
      const value=esperRequirement.querySelector('[data-esper-requirement-value]');
      const status=esperRequirement.querySelector('[data-esper-requirement-feedback]');
      const add=()=>{
        const {rule:next,error}=workshopAppendStatRequirement(rule.value,stat.value,op.value,value.value,rule.dataset.workshopStatRule.split(','));
        status.textContent=error||'Requirement added to the stat rule.';
        if(error)return;
        rule.value=next;
        rule.dispatchEvent(new Event('input',{bubbles:true}));
        value.value='';
        stat.closest('[data-esper-choice]')?.querySelector('summary')?.focus();
      };
      esperRequirement.querySelector('[data-esper-requirement-apply]').addEventListener('click',add);
      value.addEventListener('keydown',event=>{
        if(event.key==='Enter'){event.preventDefault();if(!event.isComposing)add();}
      });
    }
    const esperFilterValues=()=>esperFilters?.hidden===false?readExtraFields(esperFields):[];
    const unitFilterValues=()=>{paintUnit();return unitFilters?.hidden===false?readExtraFields(unitFields):[];};
    const pickerMemory=workshopLocalFilterMemory(location.pathname,'pickers');
    let pickerPrefs={};
    try{const prefs=JSON.parse(pickerMemory.load()||'{}');if(prefs&&typeof prefs==='object'&&!Array.isArray(prefs))pickerPrefs=prefs;}catch{}
    workshopMountFilterMemory(dialog.querySelector('.party-pick-body'),pickerMemory,
      {where:'before',label:'Remember picker filters on this page',current:()=>JSON.stringify(pickerPrefs)});
    const currentPickerFilters=key=>{
      const family=partyPickerFilterFamily(key);
      return family==='gear'?[...Object.entries(gearFilterValues()),...(activeEquipType(key)?[['equip-type',activeEquipType(key)]]:[])]:family==='cards'?cardFilterValues():
        family==='esper'?esperFilterValues():family==='unit'?unitFilterValues():[];
    };
    const rememberFilters=()=>{
      const key=origin?.dataset.partyPick;
      if(!key)return;
      pickerPrefs=partyPickerSaveFilters(pickerPrefs,key,currentPickerFilters(key));
      pickerMemory.save(JSON.stringify(pickerPrefs));
    };
    const updateFilters=()=>{rememberFilters();search();};
    esperQuickPair?.addEventListener('click',()=>{
      const apply=!hasEsperPair();
      for(const input of esperQuickStats)input.checked=apply;
      paintEsper();updateFilters();
    });
    const syncReset=()=>{
      paintUnit();
      if(!reset)return;
      const key=origin?.dataset.partyPick;
      const family=partyPickerFilterFamily(key);
      const fields=family==='gear'?gearFields:family==='cards'?cardFields:family==='esper'?esperFields:family==='unit'?unitFields:[];
      for(const field of fields.filter(field=>field.hasAttribute('data-workshop-stat-rule')))workshopSyncStatRule(field);
      const entries=workshopAppliedFilters(fields,{remove:()=>{paintGear();paintCard();paintEsper();updateFilters();}});
      if(query.value.trim())entries.unshift({id:'search\n'+query.value,label:'Search: '+query.value.trim(),
        remove:()=>{query.value='';search();}});
      if(activeEquipType(key))entries.push({id:'equip-type',label:'Equip as: '+equipTypeText(),
        remove:()=>{equipType.value='';paintEquipType();search();}});
      if(ownOnly)entries.push({id:'own-equipment',label:'Own equipment only',remove:()=>{ownOnly=false;paintOwn();search();}});
      workshopPaintFilterStrip(filterStrip,entries,query);
      reset.disabled=!entries.length;
      reset.textContent=entries.length?'Reset filters ('+entries.length+')':'Reset filters';
    };
    const resetResults=()=>{
      equippedResult=tabStop=null;equippedPage=0;
      if(equippedJump)equippedJump.hidden=true;
      if(pageLabel)pageLabel.textContent='';
      results.replaceChildren();prev.disabled=next.disabled=true;
    };
    const inspect=form.elements.namedItem('inspect');
    let origin,opener,active,timer,page=1,sequence=0,moreObserver,equippedPage=0;
    const moreButton=()=>results.querySelector('[data-picker-load-more]');
    const stopObserving=()=>moreObserver?.disconnect();
    function registerMore(){
      stopObserving();
      const button=moreButton();if(!button||typeof IntersectionObserver!=='function')return;
      moreObserver=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting)){stopObserving();load(true);}
      },{rootMargin:'300px'});
      moreObserver.observe(button);
    }

    const close=()=>{
      queuedResultFocus=false;
      clearTimeout(timer);stopObserving();active?.abort();sequence++;results.inert=false;
      if(origin){
        remembered.set(pickerKey(origin),{q:query.value,page,ownOnly,scroll:captureScroll(),
          filterSignature:JSON.stringify(currentPickerFilters(origin.dataset.partyPick)),filtersOpen:!!gearDetails?.open,
          unitFiltersOpen:!!unitFilters?.querySelector('.formation-secondary-unit-filters')?.open,
          esperFiltersOpen:!!esperFilters?.querySelector('details')?.open,
          cardPanel});
        const target=opener?.isConnected&&opener.getClientRects().length&&!opener.disabled?opener:field(origin.dataset.partySlot,origin.dataset.partyPick);
        target?.focus({preventScroll:true});
      }
    };
    dialog.addEventListener('close',close);
    query.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&dialog.open&&!event.isComposing){
        event.preventDefault();event.stopPropagation();dialog.close();
      }
    });
    function showMember(n,value){
      const member=form.querySelector('[data-party-member="'+n+'"]');
      const label=member?.querySelector('[data-party-member-name]');
      if(label)label.textContent=value?' · '+value:'';
      if(value)member.querySelector('.team-loadout').open=true;
    }
    function choose(value,defaultSupports=[],defaultCombat={},typed='',defaultReincarnation='',canonicalId=''){
      const {partySlot:n,partyPick:key}=origin.dataset;
      if(location.pathname==='/formation-beta'&&key==='unit'&&dialog.hasAttribute('data-beta-compare')){
        dialog.close();dialog.dispatchEvent(new CustomEvent('formation-beta-candidate',{detail:{slot:Number(n),id:canonicalId}}));return;
      }
      selectSlot(n,key,value,defaultSupports,defaultCombat,typed,defaultReincarnation);
    }
    function selectSlot(n,key,value,defaultSupports=[],defaultCombat={},typed='',defaultReincarnation=''){
      const input=field(n,key),changed=input.value!==value;
      const typeField=field(n,key+'-type'),typeChanged=typeField&&typeField.value!==typed;
      if(typeField)typeField.value=typed;
      if(typeChanged&&typed){
        const observed=field(n,key+'-observed');
        if(observed){observed.value='';observed.dataset.observedId='';}
      }
      if(key==='unit'&&!value&&changed){
        if(dialog.open)dialog.close();
        form.querySelector('[data-team-clear="'+n+'"]')?.click();
        return;
      }
      const tier=form.elements.namedItem(input.name+'-tier');
      if(tier&&changed)tier.value='';
      input.value=value;
      if(key==='unit'){
        // Apply the new unit’s archive-backed default before the change event saves the draft.
        // Re-selecting the same unit leaves any custom stats untouched.
        if(changed){
          const growth=field(n,'reincarnation');
          if(growth)growth.value=defaultReincarnation==='max'?'max':'';
          const growthPanel=form.querySelector('[data-reincarnation-panel="'+n+'"]');
          if(growthPanel){
            // Do not allow controls for the old unit to overwrite the new unit’s growth while preview loads.
            growthPanel.dataset.reincarnationUnit='';
            growthPanel.replaceChildren();
          }
          for(const key of ['subjob','reaction']){
            const control=field(n,key),pick=defaultCombat[key];
            if(!control)continue;
            control.replaceChildren(new Option('Not set',''));
            if(pick){
              const option=new Option(pick.name,pick.id);
              if(pick.maxLevel>1)option.dataset.abilityMax='';
              control.add(option);control.value=pick.id;
            }
          }
        }
        if(changed)for(const [index,key] of ['support1','support2'].entries()){
          const support=field(n,key),pick=defaultSupports[index];
          if(!support)continue;
          support.replaceChildren(new Option('None',''));
          if(pick){
            const option=new Option(pick.name,pick.id);
            if(pick.maxLevel>1)option.dataset.abilityMax='';
            if(Number.isInteger(pick.pickerOrder))option.dataset.abilityOrder=String(pick.pickerOrder);
            support.add(option);support.value=pick.id;
          }
        }
        showMember(n,value);
      }
      if(dialog.open)dialog.close();
      if(changed){
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.dispatchEvent(new Event('change',{bubbles:true}));
      }else if(typeChanged)typeField.dispatchEvent(new Event('change',{bubbles:true}));
    }
    const quickEquip=document.querySelector('[data-formation-equip-dialog]');
    if(quickEquip){
      const title=quickEquip.querySelector('h2'),body=quickEquip.querySelector('[data-formation-equip-slots]');
      const context=quickEquip.querySelector('[data-formation-equip-context]'),details=quickEquip.querySelector('[data-formation-equip-details]');
      const preview=quickEquip.querySelector('[data-formation-equip-face]');
      const reference=quickEquip.querySelector('[data-formation-equip-reference]');
      const refStatus=reference.querySelector('[data-formation-equip-reference-status]'),refContent=reference.querySelector('[data-formation-equip-reference-content]');
      const forecast=quickEquip.querySelector('[data-formation-equip-forecast]');
      const swapTitle=quickEquip.querySelector('[data-formation-swap-title]');
      const swapStatus=quickEquip.querySelector('[data-formation-swap-status]');
      const swapResult=quickEquip.querySelector('[data-formation-swap-result]');
      const swapConfirm=quickEquip.querySelector('[data-formation-swap-confirm]');
      const node=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
      let swapRequest=null,referenceRequest=null;
      function clearReference(){
        referenceRequest?.abort();referenceRequest=null;
        reference.setAttribute('aria-busy','false');refStatus.textContent='';refContent.replaceChildren();
      }
      async function loadReference(href,id){
        clearReference();
        const request=new AbortController();referenceRequest=request;
        reference.setAttribute('aria-busy','true');refStatus.textContent='Loading the Vision Card reference.';
        try{
          const url=new URL(href,location.origin);
          if(url.origin!==location.origin||url.pathname!=='/vision-cards/'+encodeURIComponent(id))throw Error('Card reference not found.');
          const response=await fetch(url,{signal:request.signal});
          if(!response.ok)throw Error('Card reference not available.');
          const doc=new DOMParser().parseFromString(await response.text(),'text/html');
          if(referenceRequest!==request||!quickEquip.open)return;
          const panels=new Map([...doc.querySelectorAll('section[data-vc-reference-panel][data-vc-reference-id]')]
            .filter(panel=>panel.dataset.vcReferenceId===id).map(panel=>[panel.dataset.vcReferencePanel,panel]));
          if(!panels.has('stats'))throw Error('Card reference did not match the selected card.');
          for(const key of ['effects','active','linked','stats']){
            const panel=panels.get(key);
            if(!panel)continue;
            const copy=document.importNode(panel,true);
            copy.removeAttribute('id');
            refContent.append(copy);
          }
          refStatus.textContent=panels.has('effects')?'':'No recorded effects on the Vision Card page.';
        }catch(err){
          if(referenceRequest===request&&!request.signal.aborted)refStatus.textContent='Full effects could not load. Use View full card details.';
        }finally{
          if(referenceRequest===request)reference.setAttribute('aria-busy','false');
        }
      }
      function clearSwap(){
        swapRequest?.abort();swapRequest=null;
        swapConfirm.disabled=true;swapConfirm.onclick=null;swapStatus.textContent='';
        swapResult.replaceChildren();forecast.hidden=true;
      }
      function paintSwap(result){
        const modes=[...new Set(result.units.flatMap(u=>u.modes.map(m=>m.mode)))];
        const blocks=modes.map(mode=>({
          mode, units:result.units.map(unit=>({slot:unit.slot,name:unit.name,...unit.modes.find(m=>m.mode===mode)}))
        }));
        // Combine identical Arena/Guild War blocks without claiming coverage in both when they differ.
        if(blocks.length===2&&JSON.stringify(blocks[0].units.map(({mode,...x})=>x))===JSON.stringify(blocks[1].units.map(({mode,...x})=>x)))
          blocks.splice(0,2,{...blocks[0],mode:'Arena and Guild War'});
        for(const block of blocks){
          const section=node('section');section.append(node('h4',block.mode));
          const rows=block.units.flatMap(unit=>unit.changes.map(change=>({...change,unit:unit.name})));
          if(rows.length){
            const lead=node('ul');lead.className='formation-swap-changes';
            for(const row of rows.slice().sort((a,b)=>Number(b.roleRelevant)-Number(a.roleRelevant)).slice(0,6)){
              const item=node('li'),title=node('strong',row.unit+' · '+row.label);
              const change=node('span',row.fromText+' → '+row.toText);change.dataset.swapDirection=row.better?'increase':'decrease';
              item.append(title,change);lead.append(item);
            }
            section.append(lead);
            const evidence=node('details');evidence.append(node('summary','All '+rows.length+' changes and sources'));
            const list=node('ul');
            for(const row of rows)list.append(node('li',row.unit+' · '+row.label+': '+row.fromText+' → '+row.toText+
              ' · Before: '+(row.before.join(', ')||'None')+' · After: '+(row.after.join(', ')||'None')));
            evidence.append(list);section.append(evidence);
          }else section.append(node('p','No modeled standing Vision Card effects change.'));
          const columns=new Map(block.units.flatMap(unit=>unit.grants.map(grant=>[grant.key,grant])));
          const who=node('details');who.append(node('summary','Who gets the new card’s effects?'));
          if(columns.size){
            const table=node('table'),thead=node('thead'),head=node('tr'),tbody=node('tbody');
            const first=node('th','Unit');first.scope='col';head.append(first);thead.append(head);
            for(const grant of columns.values()){
              const th=node('th',grant.label+' · '+grant.scope);th.scope='col';head.append(th);
            }
            for(const unit of block.units){
              const row=node('tr'),label=node('th',unit.name);label.scope='row';row.append(label);
              for(const key of columns.keys()){
                const matched=unit.grants.filter(g=>g.key===key);
                row.append(node('td',matched.length?matched.map(g=>g.amount).join(' / '):'Doesn’t apply'));
              }
              tbody.append(row);
            }
            table.append(thead,tbody);const scroll=node('div');scroll.className='formation-swap-matrix';scroll.append(table);who.append(scroll);
          }else who.append(node('p','No recorded standing effects apply in this mode.'));
          section.append(who);swapResult.append(section);
        }
      }

      const cardChoices=partyNativeChoiceOptions(partyNativeChoiceData(form),'cards')||[];
      const readValue=input=>String((input?.dataset.workshopDraft==='true'?input.dataset.workshopCommitted:input?.value)||'').trim();
      const cardIdFor=value=>cardChoices.find(card=>[card.value,card.dataset.partyUniqueId].some(known=>
        lookupText(known||'')===lookupText(value)))?.dataset.partyUniqueId;
      const slotRows=()=>[...form.querySelectorAll('[data-party-member]')].filter(member=>!member.disabled&&!member.hidden)
        .flatMap(member=>{
          const n=Number(member.dataset.partyMember),unit=readValue(field(n,'unit'));
          if(![1,2,3,4,5].includes(n))return [];
          return ['card1','card2'].map((key,i)=>{
            const input=field(n,key),selected=readValue(input);
            return {n,unit,key,label:i?'Sub':'Main',input,selected,selectedId:selected?cardIdFor(selected):null};
          });
        });
      let opening;
      quickEquip.addEventListener('close',()=>{
        clearSwap();clearReference();
        if(opening?.isConnected)opening.focus({preventScroll:true});
        opening=null;
      });
      document.addEventListener('click',event=>{
        const anchor=event.target.closest?.('[data-formation-equip-card] > a');
        if(!anchor||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||quickEquip.open)return;
        let pick;try{pick=JSON.parse(anchor.parentElement.dataset.formationEquipCard);}catch{return;}
        const choice=cardChoices.find(card=>card.dataset.partyUniqueId===pick.id);
        if(!choice)return; // the link still works if the archive choice isn't there
        event.preventDefault();opening=anchor;
        title.textContent='Equip Vision Card';
        context.textContent='Choose a slot to preview the swap. Nothing changes until you equip.';
        clearSwap();
        details.href=anchor.href;body.replaceChildren();
        const face=anchor.cloneNode(true);
        face.removeAttribute('aria-haspopup');
        // Retain the exact catalog art and badges. The separate link below is the detail action.
        const card=document.createElement('div');card.className=face.className;
        card.append(...face.childNodes);
        for(const element of card.querySelectorAll('img'))element.loading='eager';
        preview.replaceChildren(card);
        const rows=slotRows(),occupied=rows.find(row=>row.selectedId===pick.id);
        let group,buttons;
        for(const row of rows){
          if(row.key==='card1'){
            group=document.createElement('section');group.className='formation-equip-unit card workshop-item';
            const identity=document.createElement('div');identity.className='formation-equip-unit-identity';
            const source=document.querySelector('[data-party-formation-card="'+row.n+'"]');
            const image=source?.querySelector('.formation-portrait-action > img');
            const portrait=document.createElement('span');portrait.className='formation-equip-portrait';portrait.setAttribute('aria-hidden','true');
            if(row.unit&&image){const copy=image.cloneNode(false);copy.loading='eager';portrait.append(copy);}
            else portrait.textContent='♙';
            const name=document.createElement('h3');name.textContent=row.unit||'Empty unit '+row.n;
            name.id='formation-equip-unit-'+row.n;
            group.setAttribute('aria-labelledby',name.id);
            identity.append(portrait,name);
            buttons=document.createElement('div');buttons.className='formation-equip-options';
            group.append(identity,buttons);body.append(group);
          }
          const disabled=Boolean(!row.unit||!row.input||occupied);
          const b=document.createElement('button');b.type='button';b.className='button client-enamel formation-equip-slot';
          b.dataset.formationEquipSlot=row.n+':'+row.key;b.disabled=disabled;
          const label=document.createElement('strong');label.textContent=row.label;
          const current=document.createElement('small');
          current.textContent=!row.unit?'Choose a unit first':occupied?
            (occupied.n===row.n&&occupied.key===row.key?'Already equipped':'Equipped in another slot'):
            (row.selected?'Replaces '+row.selected:'Empty slot');
          const matching=pick.grants.filter(g=>g.slot===row.label&&(g.scope==='Party'||row.n===pick.member));
          b.append(label,current);buttons.append(b);
          if(!disabled||occupied?.n===row.n&&occupied?.key===row.key){
            const status=document.createElement('small');status.className='formation-equip-stat';
            status.dataset.applies=String(matching.length>0);
            const amounts=[...new Set(matching.map(g=>g.amount))].filter(Boolean);
            status.textContent=matching.length?(amounts.length?'Grants '+amounts.join(' / '):'Grants the stat'):'Stat won’t apply';
            b.append(status);
          }
          b.setAttribute('aria-label','Unit '+row.n+' · '+(row.unit||'Empty')+' · '+[...b.children].map(child=>child.textContent).join(' · '));
          b.addEventListener('click',async()=>{
            const fresh=slotRows();
            if(fresh.some(slot=>slot.selectedId===pick.id)||!fresh.find(slot=>slot.n===row.n&&slot.key===row.key&&slot.unit))return;
            clearSwap();forecast.hidden=false;swapTitle.textContent='Preview · '+row.unit+' · '+row.label;
            for(const candidate of body.querySelectorAll('[data-formation-equip-slot]'))candidate.setAttribute('aria-pressed',String(candidate===b));
            const build=form.workshopBuildUrl?.();
            if(!build){swapStatus.textContent='Build is not ready for a preview.';return;}
            const snapshot=build.href;
            build.searchParams.set('view','formation-card-swap');
            build.searchParams.set('swap-member',String(row.n));build.searchParams.set('swap-slot',row.key);
            build.searchParams.set('swap-card',pick.id);
            const request=new AbortController();swapRequest=request;
            swapStatus.textContent='Calculating standing Vision Card effects…';
            swapTitle.focus();
            try{
              const response=await fetch(build,{signal:request.signal,cache:'no-store'});
              if(!response.ok)throw Error('Preview unavailable.');
              const result=await response.json();
              if(swapRequest!==request||!quickEquip.open)return;
              if(form.workshopBuildUrl?.().href!==snapshot){swapStatus.textContent='Formation changed. Select the slot to run the preview again.';return;}
              if(result.card?.id!==pick.id||result.slot!==row.n||result.field!==row.key||!Array.isArray(result.units))throw Error('The requested slot could not be verified.');
              swapStatus.textContent='Standing Vision Card effects only. Base card stats and triggered effects aren’t compared.';
              paintSwap(result);swapConfirm.disabled=false;
              swapConfirm.onclick=()=>{
                if(form.workshopBuildUrl?.().href!==snapshot){swapConfirm.disabled=true;swapStatus.textContent='Formation changed. Select the slot to run the preview again.';return;}
                if(slotRows().some(slot=>slot.selectedId===pick.id))return;
                quickEquip.close();selectSlot(row.n,row.key,choice.value);
              };
            }catch(err){if(swapRequest===request&&!request.signal.aborted)swapStatus.textContent='Could not verify this swap. Choose the slot to retry, or open the normal picker.';}
          });
        }
        quickEquip.showModal();void loadReference(details.href,pick.id);(body.querySelector('button:not([disabled])')||quickEquip.querySelector('header button')).focus({preventScroll:true});
      });
      // Announce the existing detail link as a dialog trigger when the UI is enhanced.
      const markLinks=()=>{for(const link of document.querySelectorAll('[data-formation-equip-card] > a'))link.setAttribute('aria-haspopup','dialog');};
      markLinks();document.addEventListener('formation-stats-rendered',markLinks);
    }
    async function load(append=false,keyboard=false){
      syncReset();
      const {partySlot:n,partyPick:key}=origin.dataset;
      const continuous=key==='esper'||key==='card1'||key==='card2';
      const tail=append?moreButton():null;
      if(append&&(!continuous||!tail||tail.disabled))return;
      const request=++sequence;
      active?.abort();active=new AbortController();
      stopObserving();
      const params=new URLSearchParams({view:'party-picks',slot:key,'for-unit':field(n,'unit').value,
        'gear-upgrade':'6',q:query.value,page:String(append?page+1:page)});
      if(continuous){params.set('continuous','1');params.set('equipped',field(n,key).value);}
      if(Object.hasOwn(equipmentSlotLabels,key))params.set('show-equipped','1');
      if(ownOnly)params.set('own-equipment','1');
      const selectedEquipType=activeEquipType(key);
      if(selectedEquipType)params.set('equip-type',selectedEquipType);
      for(const [name,value] of [...esperFilterValues(),...unitFilterValues()])params.append(name,value);
      if(key.startsWith('gear')){
        const mode=form.elements.namedItem('mode')?.value;
        if(mode)params.set('mode',mode);
        for(const [name,value] of Object.entries(gearFilterValues()))params.set(name,value);
      }
      const inventoryFields={gear1:['gear1','gear2'],gear2:['gear1','gear2'],gear3:['gear3'],esper:['esper'],card1:['card1','card2'],card2:['card1','card2']}[key];
      const inventoryLabel={gear3:'TMRs',esper:'Espers',card1:'Vision Cards',card2:'Vision Cards'}[key];
      if(inventoryFields){
        params.set('member',n);
        if(key==='esper')for(const name of ['esper-stage','esper-board']){
          const control=field(n,name);if(control?.value)params.set(control.name,control.value);
        }
        const mode=form.elements.namedItem('mode')?.value;
        if(mode)params.set('mode',mode);
        for(const slot of ['1','2','3','4','5'])for(const name of ['unit',...inventoryFields]){
          const control=field(slot,name),value=control?.dataset.workshopDraft==='true'?control.dataset.workshopCommitted:control?.value;
          if(value)params.set(slot==='1'?name:'p'+slot+'-'+name,value);
        }
      }
      if(key.startsWith('gear')){
        const queryParams=new URLSearchParams({upgrade:'6',...gearFilterValues()});
        if(query.value.trim())queryParams.set('q',query.value.trim());
        if(key==='gear3')queryParams.set('category','tmr');
        equipmentReference.href='/equipment?'+queryParams;
      }
      if(key==='card1'||key==='card2'){
        for(const [name,value] of cardFilterValues())params.append(name,value);
        const elder=form.elements.namedItem('elder-awoken')?.value;
        const subRank=field(n,'sub-rank')?.value;
        if(elder)params.set('elder-awoken',elder);
        if(subRank)params.set(n==='1'?'sub-rank':'p'+n+'-sub-rank',subRank);
      }
      results.setAttribute('aria-busy','true');
      if(!append)results.inert=true;
      if(tail)tail.disabled=true;
      status.textContent=append?'Loading more choices…':'Loading choices…';
      try{
        const requestUrl=new URL(form.action+'?'+params);
        const cacheKey=requestUrl.href, cached=pickerResponses.get(cacheKey);
        let data=cached&&Date.now()-cached.at<30000?cached.data:null;
        if(!data){
          const response=await fetch(requestUrl,{signal:active.signal});
          if(!response.ok)throw Error();
          data=await response.json();
          if(request!==sequence||!dialog.open)return;
          pickerResponses.delete(cacheKey);pickerResponses.set(cacheKey,{data,at:Date.now()});
          if(pickerResponses.size>20)pickerResponses.delete(pickerResponses.keys().next().value);
        }
        if(request!==sequence||!dialog.open)return;
        if(!append)resetResults();
        nearCardMatch=Boolean(data.nearCardMatch);
        if(key.startsWith('gear')&&data.equipJob){
          const reference=new URL(equipmentReference.href,location.origin);
          reference.searchParams.set('equipJob',data.equipJob);
          equipmentReference.href=reference.href;
        }
        page=data.page;equippedPage=data.equippedPage||0;
        if(cardFitStatus&&data.fitMessage)cardFitStatus.textContent=data.fitMessage;
        if(pages)pages.hidden=data.paginated===false;
        const batch=document.createDocumentFragment?.()||results;
        const selected=field(n,key).value;
        const wornItems=Object.hasOwn(equipmentSlotLabels,key)?collectWearers():new Map();
        for(const item of data.items){
          const profile=item.equipmentProfile;
          const types=item.equipmentTypes||[];
          let typeSelect=null,resultWrap=null;
          const isCard=key==='card1'||key==='card2';
          const recipients=isCard?(item.partyRecipients||[]):[];
          const wearers=[...(item.moveFrom||[]),...(wornItems.get(item.id)||[])].filter((wearer,i,all)=>
            all.findIndex(other=>other.slot===wearer.slot&&other.field===wearer.field)===i).sort((a,b)=>
            Number(String(b.slot)===n&&b.field===key)-Number(String(a.slot)===n&&a.field===key));
          const alreadyHere=wearers.some(wearer=>String(wearer.slot)===n&&wearer.field===key)||item.value===selected;
          const sources=alreadyHere?[]:wearers.filter(wearer=>String(wearer.slot)!==n||wearer.field!==key);
          const moveOnly=!['gear1','gear2'].includes(key)||item.singleCopy===true;
          const button=resultButton(profile?item.name+' · '+profile.label:isCard?(item.name||item.value):item.value,()=>{
            if(moveOnly&&sources.length){
              requestMove(n,key,item,sources,button,typeSelect?.value||profile?.typeValue||'');
              return;
            }
            if(key==='esper'&&item.boardCommit){
              if(item.boardCommit.reason){status.textContent=item.boardCommit.reason;return;}
              if(!form.workshopApplyEsperRoute?.(Number(n),item.value,item.boardCommit)){
                status.textContent='Your board changed. Reopen the picker and try again.';return;
              }
              dialog.close();return;
            }
            choose(item.value,item.defaultSupports,item.defaultCombat,typeSelect?.value||profile?.typeValue||'',item.defaultReincarnation,item.id);
          });
          if(key==='esper'&&item.boardCommit&&!item.boardCommit.reason)button.dataset.esperCommitsRoute='';
          button.dataset.partyPickResult='';
          if(key.startsWith('gear'))button.classList.add('party-pick-gear-tile');
          if(key.startsWith('gear')){
            button.draggable=true;
            const payload=()=>({id:item.id,name:item.name,key,type:typeSelect?.value||profile?.typeValue||''});
            button.addEventListener('dragstart',event=>{event.stopPropagation();gearStartDrag(event,payload());});
            button.addEventListener('click',event=>{
              if(!event.shiftKey)return;
              event.preventDefault();event.stopImmediatePropagation();gearCopy(payload());
              gearPickerTargets.querySelector('button')?.focus({preventScroll:true});
            },true);
          }

          if(data.paginated===false){
            button.tabIndex=tabStop?-1:0;
            tabStop??=button;
          }
          let itemArt;
          if(item.art?.startsWith('/art/')){
            itemArt=document.createElement('img');itemArt.src=item.art;itemArt.width=44;itemArt.height=44;itemArt.alt='';itemArt.loading='lazy';
            if(!key.startsWith('card'))button.prepend(itemArt);
          }
          for(const proof of item.kitEvidence||[]){
            const evidence=document.createElement('small');
            evidence.className='party-pick-match-stat';evidence.textContent=proof;
            button.append(evidence);
          }
          if(item.detail){const small=document.createElement('small');small.className='party-pick-item-detail';if(item.detailParts?.length)small.innerHTML=item.detailParts.map(pickerDetailMarkup).join(' · ');else small.textContent=item.detail;button.append(small);}
          if(profile||types.length>1){
            const summary=document.createElement('small');summary.className='party-pick-gear-stats';
            const paintStats=chosen=>{summary.textContent=Object.entries(chosen.stats).map(([key,value])=>({hp:'HP',def:'DEF',mnd:'SPR',crta:'CEVA'}[key]||key.toUpperCase())+' '+value.toLocaleString('en-US')).join(' · ');};
            if(profile)paintStats(profile);
            else {
              const current=field(n,key+'-type')?.value;
              const wrap=document.createElement('div');wrap.className='equipment-type-result';resultWrap=wrap;
              const label=document.createElement('label');label.textContent='Type';
              typeSelect=document.createElement('select');typeSelect.setAttribute('aria-label',item.name+' equipment type');
              typeSelect.dataset.equipmentTypeSelect='';
              const matchingType=types.some(type=>item.id+':'+type.id===current);
              if(item.value===selected&&!matchingType){
                const placeholder=new Option('Choose type','');
                placeholder.disabled=true;typeSelect.add(placeholder);
              }
              for(const type of types){
                const value=item.id+':'+type.id;
                typeSelect.add(new Option(type.label,value));
              }
              if(matchingType)typeSelect.value=current;
              const draw=()=>{
                const type=types.find(type=>item.id+':'+type.id===typeSelect.value);
                if(type)paintStats(type);else summary.textContent='No type set';
              };
              typeSelect.addEventListener('change',()=>{
                draw();
                // Treat a type change on the equipped item as a committed edit.
                // For other items, choosing a type only previews until the item is picked.
                if(dialog.open&&field(n,key).value===item.value)
                  selectSlot(n,key,item.value,[],{},typeSelect.value);
              });draw();
              label.hidden=true;
              label.append(typeSelect);
              const group=document.createElement('div');group.className='party-pick-type-choices';
              group.setAttribute('role','group');group.setAttribute('aria-label',item.name+' equipment type');
              const choices=types.map(type=>{
                const choice=document.createElement('button');
                const value=item.id+':'+type.id;
                choice.type='button';choice.className='button client-enamel';
                choice.dataset.partyPickEquipmentType=value;
                choice.textContent=type.label;
                choice.setAttribute('aria-pressed',String(typeSelect.value===value));
                choice.addEventListener('click',()=>{
                  if(typeSelect.value===value)return;
                  typeSelect.value=value;
                  for(const control of choices)
                    control.setAttribute('aria-pressed',String(control===choice));
                  typeSelect.dispatchEvent(new Event('change',{bubbles:true}));
                });
                group.append(choice);
                return choice;
              });
              wrap.append(button,label,group);batch.append(wrap);
            }
            button.append(summary);
          }
          if(item.partySize||item.broadPartyCount||Number.isFinite(item.limitedPartyCount)){
            const summary=document.createElement('small');summary.className='party-pick-match-stat';
            summary.textContent=[item.partySize?'Covers '+item.partyCoverage+'/'+item.partySize:null,
              item.broadPartyCount?item.broadPartyCount+' unrestricted':null,
              Number.isFinite(item.limitedPartyCount)?item.limitedPartyCount+' limited party '+(item.limitedPartyCount===1?'ability':'abilities'):null].filter(Boolean).join(' · ');
            button.append(summary);
          }
          if(item.evocationName){
            const line=document.createElement('small');line.className='party-pick-ability';
            line.textContent='Evocation: '+item.evocationName;button.append(line);
          }
          if(item.boardStatMatch){
            const line=document.createElement('small');line.className='party-pick-match-stat';
            const route=item.boardRouteStats;
            const totals=[Number.isFinite(route?.aim)&&route.aim>0?route.aim+' Aim':null,
              Number.isFinite(route?.agi)&&route.agi!==item.stats?.spd?route.agi+' AGI':null].filter(Boolean);
            line.dataset.esperBoardStatMatch='';
            line.textContent=[totals.length?'With this board: '+totals.join(' · '):null,item.boardStatMatch,
              item.boardCommit&&!item.boardCommit.reason?'Equip with nodes':null].filter(Boolean).join(' · ');
            button.append(line);
          }
          if(item.matchStat){const stat=document.createElement('small');stat.className='party-pick-match-stat';stat.textContent='Catalog max · '+item.matchStat;button.append(stat);}
          if(key.startsWith('card')&&Array.isArray(item.mechanics)){
            const details=document.createElement('span');
            details.innerHTML=vcMechanicsMarkup(item.mechanics,{sub:key==='card2',compactPartyRecipients:recipients.length>0});
            button.append(...details.childNodes);
            if(!item.mechanics.length){const line=document.createElement('small');line.textContent='No recorded card effects';button.append(line);}
          }
          if(item.wearerMechanics?.length){
            const details=document.createElement('span');
            details.innerHTML=vcMechanicsMarkup(item.wearerMechanics);
            button.append(...details.childNodes);
          }
          // The complete scoped report already highlights all matching VC effects.
          const shownMatches=Array.isArray(item.mechanics)?[]:(item.allMatchEffects??item.matchEffects??[]);
          for(const match of item.allMatchEffects?shownMatches.slice(0,2):shownMatches){
            const effect=document.createElement('small');effect.className='gear-effect-match';effect.textContent=match;button.append(effect);
          }
          if(item.value===selected){
            button.classList.add('is-equipped');
            equippedResult=button;
            const current=document.createElement('small');current.className='party-pick-equipped';current.textContent=key==='unit'?'Current unit':'Equipped';button.append(current);
          }
          if(key.startsWith('card')){
            button.classList.add('party-pick-vc-tile','vc-choice-tile');
            const copy=document.createElement('span');copy.className='party-pick-vc-copy';copy.append(...button.childNodes);
            const heading=copy.firstElementChild;
            if(heading){heading.classList.add('party-pick-vc-name');heading.title=heading.textContent;}
            const meta=document.createElement('span');meta.className='vc-picker-identity';
            if(item.pickerHidden){const effect=document.createElement('span');effect.textContent=vcPickerLabels[item.pickerHidden];meta.append(effect);}
            if(item.rarityLabel&&/^(?:N|R|SR|MR|UR)$/.test(item.rarityLabel)){
              const badge=document.createElement('img');badge.width=23;badge.height=23;badge.src='/art/'+item.rarityLabel+'_32.webp';badge.alt=item.rarityLabel;meta.append(badge);
            }
            if(Number.isFinite(item.cost)){const cost=document.createElement('span');cost.textContent='Cost '+item.cost;meta.append(cost);}
            const header=document.createElement('span');header.className='party-pick-vc-title';
            if(heading)header.append(heading);
            for(const badge of copy.querySelectorAll('.party-pick-item-detail,.party-pick-match-stat,.party-pick-equipped')){
              if(badge.textContent.startsWith('Catalog max'))continue;
              meta.append(badge);
            }
            if(meta.childNodes.length)header.append(meta);
            copy.prepend(header);
            if(itemArt||recipients.length){
              const media=document.createElement('span');media.className='party-pick-vc-media';
              if(itemArt){
                const frame=document.createElement('span');frame.className='party-pick-vc-frame';
                if(item.art.startsWith('/art/vc-ref-'))frame.classList.add('is-padded-archive-art');
                itemArt.className='party-pick-vc-art';itemArt.width=224;itemArt.height=224;
                frame.append(itemArt);media.append(frame);
              }
              if(recipients.length){
                const stack=document.createElement('span');stack.className='party-pick-vc-recipients';stack.dataset.recipientCount=String(recipients.length);
                stack.setAttribute('role','group');stack.setAttribute('aria-label','Receives party bonuses');
                for(const {slot,name,art} of recipients){
                  const label=name+' (slot '+slot+')';
                  const portrait=document.createElement(art?.startsWith('/art/')?'img':'span');portrait.title=label;
                  if(portrait.tagName==='IMG'){portrait.src=art;portrait.alt=label;portrait.loading='lazy';portrait.width=24;portrait.height=24;}
                  else {portrait.textContent=name.charAt(0);portrait.setAttribute('role','img');portrait.setAttribute('aria-label',label);}
                  stack.append(portrait);
                }
                media.append(stack);
              }
              button.append(media);
            }
            button.append(copy);
          }
          const badge=wearerBadge(wearers);
          if(badge){button.classList.add('party-pick-has-wearer');button.append(badge);}
          if(!moveOnly&&sources.length){
            const action=document.createElement('small');action.className='party-pick-equipped';action.textContent='Equip another copy';button.append(action);
          }
          const extraMatches=item.allMatchEffects?shownMatches.slice(2):[];
          if(extraMatches.length){
            const wrap=resultWrap||document.createElement('div');
            if(!resultWrap){wrap.className='party-pick-match-result';wrap.append(button);batch.append(wrap);}
            const details=document.createElement('details');details.className='party-pick-more-effects';
            const toggle=document.createElement('summary');
            toggle.textContent='+'+extraMatches.length+' more matching '+(extraMatches.length===1?'effect':'effects');
            toggle.setAttribute('aria-label',toggle.textContent+' for '+item.name);
            const list=document.createElement('ul');
            for(const value of extraMatches){
              const line=document.createElement('li');line.className='gear-effect-match';line.textContent=value;list.append(line);
            }
            details.append(toggle,list);wrap.append(details);
          }else if(!typeSelect)batch.append(button);
        }
        const firstNew=batch!==results?batch.querySelector?.('[data-party-pick-result]'):null;
        if(tail)tail.remove();
        if(batch!==results)results.append(batch);
        if(!append&&restoreScroll){
          const savedScroll=restoreScroll;restoreScroll=null;
          for(let i=0;i<scrollBox.length;i++)scrollBox[i].scrollTop=savedScroll[i]||0;
        }
        if(data.continuous&&page<data.pages){
          const more=resultButton('Load more choices',()=>load(true,true));
          more.dataset.pickerLoadMore='';results.append(more);
        }
        if((keyboard||document.activeElement===tail)&&firstNew)focusResult(firstNew);
        if(data.continuous)registerMore();
        prev.disabled=page<=1;next.disabled=page>=data.pages;
        if(pages)pages.hidden=data.paginated===false||data.pages<=1;
        if(pageLabel)pageLabel.textContent=data.pages>1?'Page '+page+' of '+data.pages:'';
        if(equippedJump)equippedJump.hidden=!equippedResult&&!(data.continuous&&equippedPage>page);
        status.textContent=data.queryError|| (data.total?data.total+' '+(data.total===1?'choice':'choices')+(data.continuous&&page<data.pages?' · More as you scroll':'')+
          (data.ownOnly?' · own equipment only':data.filtered?' · fits this unit':'')+(data.sortedBy==='agility'?(query.value.trim()?' · name match, then AGI':' · highest AGI first'):'')+
          (data.excludedEquipped?' · excludes '+inventoryLabel+' already equipped in another slot':''):
          selectedEquipType&&data.ownOnly?'No matching own equipment with '+equipTypeText()+'. Turn off Show own equipment or choose Default.':
          selectedEquipType?'No matching '+equipTypeText()+' equipment. Change Equip as to Default to see other types.':
          data.ownOnly?'No matching own equipment. Turn off Show Own Equipment to see other compatible gear.':
          data.gearNearMatch?data.gearNearMatch.name+': '+data.gearNearMatch.reason:
          data.gearEmptyReason==='not-eligible'?'Matching equipment exists in the catalog, but none is available for this unit, slot, or mode.':
          data.gearEmptyReason==='no-match'?'No equipment matches these catalog filters. Clear a filter or try a different search.':
          data.excludedEquipped?'No matching available '+inventoryLabel+'. Copies equipped in another slot are hidden.':
          key.startsWith('gear')?'No matching equipment. Clear a filter or try a different search.':
          data.cardNearMatch?data.cardNearMatch.name+': '+data.cardNearMatch.reason:
          key.startsWith('card')?'No matching Vision Cards. Clear a filter or try a different search.':key==='esper'?'No matching Espers. Clear a filter or try a different search.':'No matching units. Clear a filter or try a different search.');
        if(!data.total&&data.gearRecovery){
          const {key:filterKey,label,total}=data.gearRecovery;
          const control=gearFields.find(input=>input.name===filterKey&&!input.disabled);
          if(control&&Number.isInteger(total)&&total>0){
            const button=resultButton('Remove '+label+' filter · '+total+' '+(total===1?'match':'matches'),()=>{
              control.value='';paintGear();query.focus();updateFilters();
            });
            results.append(button);
          }
        }
        if(data.nearCardMatch&&data.total)status.textContent='Near match: '+data.nearCardMatch+'. '+status.textContent;
        if(data.coverageMissing)status.textContent='Fill all '+data.coverageRequired+' party slots to filter by coverage.';
      }catch(err){
        if(err.name==='AbortError'||request!==sequence)return;
        status.textContent='Couldn’t load choices.';
        if(tail){tail.disabled=false;tail.textContent='Retry loading more choices';}
        else results.replaceChildren(resultButton('Retry',()=>load()));
      }finally{
        if(request===sequence){
          results.inert=false;results.removeAttribute('aria-busy');
          const move=queuedResultFocus&&dialog.open&&document.activeElement===query;
          queuedResultFocus=false;
          if(move){const first=results.querySelector('[data-party-pick-result]');if(first)focusResult(first);else status.focus();}
        }
      }
    }
    function resultButton(label,action){
      const button=document.createElement('button');
      button.type='button';button.className='button client-enamel party-pick-option';
      const name=document.createElement('strong');name.textContent=label;button.append(name);
      button.addEventListener('click',action);
      return button;
    }
    function search(){
      queuedResultFocus=false;
      syncReset();
      clearTimeout(timer);stopObserving();page=1;active?.abort();sequence++;
      restoreScroll=null;results.inert=true;results.setAttribute('aria-busy','true');
      prev.disabled=next.disabled=true;
      status.textContent='Searching…';timer=setTimeout(load,viewportIsPhone()?90:130);
    }
    query.addEventListener('input',event=>{if(!event.isComposing)search();});
    query.addEventListener('compositionend',search);
    query.addEventListener('blur',()=>{queuedResultFocus=false;});
    query.addEventListener('keydown',event=>{
      if(event.isComposing)return;
      if(event.key==='Enter'){
        const choices=results.querySelectorAll('[data-party-pick-result]');
        if(!results.inert&&choices.length===1){event.preventDefault();if(nearCardMatch)focusResult(choices[0]);else choices[0].click();}
        return;
      }
      if(event.key!=='ArrowDown'||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(results.inert){event.preventDefault();queuedResultFocus=true;return;}
      const first=results.querySelector('[data-party-pick-result]');
      event.preventDefault();
      if(first)focusResult(first);else status.focus();
    });
    results.addEventListener('keydown',event=>{
      if(event.target.matches('select'))return;
      if(!['ArrowUp','ArrowDown','Home','End'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey)return;
      const matches=[...results.querySelectorAll('button:not([disabled])')];
      const current=matches.indexOf(event.target);
      if(current<0)return;
      const index=event.key==='Home'?0:event.key==='End'?matches.length-1:current+(event.key==='ArrowUp'?-1:1);
      const next=index===-1?query:matches[index];
      if(next){event.preventDefault();if(next===query)query.focus();else focusResult(next);}
    });
    ownEquipment?.addEventListener('change',()=>{ownOnly=ownEquipment.checked;search();});
    for(const control of gearFields){
      control.addEventListener(control.tagName==='SELECT'?'change':'input',event=>{
        if(!event.isComposing){paintGear();updateFilters();}
      });
      if(control.tagName!=='SELECT')control.addEventListener('compositionend',()=>{paintGear();updateFilters();});
    }
    for(const control of cardFields){
      const usesChange=control.tagName==='SELECT'||control.type==='checkbox'||control.type==='radio';
      control.addEventListener(usesChange?'change':'input',event=>{
        if(!event.isComposing){paintCard();updateFilters();}
      });
      if(!usesChange)control.addEventListener('compositionend',()=>{paintCard();updateFilters();});
    }
    for(const control of [...esperFields,...unitFields]){
      const usesChange=control.tagName==='SELECT'||control.type==='checkbox'||control.type==='radio';
      control.addEventListener(usesChange?'change':'input',event=>{
        if(!event.isComposing){paintEsper();updateFilters();}
      });
      if(!usesChange)control.addEventListener('compositionend',updateFilters);
    }
    reset?.addEventListener('click',()=>{
      query.value='';ownOnly=false;paintOwn();
      if(activeEquipType(origin?.dataset.partyPick))equipType.value='';
      paintEquipType();
      for(const input of gearFields)input.value='';
      paintGear();restoreCard();restoreExtraFields(esperFields);restoreExtraFields(unitFields);paintUnit();paintEsper();query.focus();updateFilters();
    });
    prev.addEventListener('click',()=>{page--;query.focus();load();});
    next.addEventListener('click',()=>{page++;query.focus();load();});
    for(const button of form.querySelectorAll('[data-party-pick]')){
      const labelPicker=button.classList.contains('party-picker-label');
      button.hidden=!labelPicker&&button.dataset.partyPick==='unit'&&!!field(button.dataset.partySlot,'unit')?.value;
      button.tabIndex=labelPicker||button.dataset.partyPick!=='unit'?0:-1;
      button.setAttribute('aria-haspopup','dialog');
      const pickerInput=field(button.dataset.partySlot,button.dataset.partyPick);
      if(button.dataset.partyPick!=='unit')pickerInput.title='Click or type to see choices. Alt+Down opens the full picker.';
      pickerInput.setAttribute('aria-keyshortcuts','Alt+ArrowDown');
      pickerInput.addEventListener('keydown',event=>{
        if(event.altKey&&event.key==='ArrowDown'){
          event.preventDefault();event.stopImmediatePropagation();button.click();
        }
      });
      if(button.dataset.partyPick==='unit'){
        const input=field(button.dataset.partySlot,'unit');
        // A native datalist can emit provisional input while moving through suggestions.
        // Keep the current selection in the form; search happens only in the picker.
        input.readOnly=true;
        input.removeAttribute('list');
        input.placeholder='Choose a unit';
        input.setAttribute('aria-haspopup','dialog');
        input.addEventListener('click',()=>button.click());
        input.addEventListener('keydown',event=>{
          if(event.key==='Enter'||event.key===' '||event.key==='ArrowDown'){
            event.preventDefault();button.click();
          }
        });
      }
      button.addEventListener('click',()=>{
        origin=button;
        const activeElement=document.activeElement;
        const invokesPicker=activeElement?.dataset?.partyFormationEdit===button.dataset.partySlot&&
          activeElement?.dataset?.partyFormationField===button.dataset.partyPick;
        opener=invokesPicker||activeElement===field(button.dataset.partySlot,button.dataset.partyPick)?activeElement:button;
        const saved=remembered.get(pickerKey(button));
        restoreScroll=saved?.scroll||null;resetResults();
        query.value=saved?.q||'';page=saved?.page||1;
        const {partyPick:key,partySlot:n}=button.dataset;
        if(key==='esper'||key==='card1'||key==='card2')page=1;
        const inherited=partyPickerFiltersFor(pickerPrefs,key);
        const defaultGearValues=new URLSearchParams(inherited);

        const canShowOwn=(key==='gear1'||key==='gear2')&&Boolean(field(n,'unit').value.trim());
        ownOnly=canShowOwn&&Boolean(saved?.ownOnly);
        if(ownEquipmentLabel)ownEquipmentLabel.hidden=!canShowOwn;
        paintOwn();
        dialog.dataset.partyPickSlot=key;
        if(tmrTools)tmrTools.hidden=key!=='gear3';
        if(ordinaryGearTools)ordinaryGearTools.hidden=key!=='gear1'&&key!=='gear2';
        paintEquipped(button.dataset.formationEquippedStats,button);
        if(searchLabel)searchLabel.textContent=searchLabels[key]||'Search';
        query.placeholder=key.startsWith('card')?'e.g. Accuracy Rate or Love for Hiryu':'';
        if(equippedJump)equippedJump.textContent=key==='unit'?'Go to current unit':'Go to equipped';
        if(pages)pages.hidden=key==='esper'||key==='card1'||key==='card2';
        gearControls.hidden=!key.startsWith('gear');
        if(equipTypeLabel){equipTypeLabel.hidden=key!=='gear1'&&key!=='gear2';equipTypeLabel.open=false;paintEquipType();}
        if(filters)filters.hidden=gearControls.hidden;
        syncPickerLayout();
        if(unitFilters){
          unitFilters.hidden=key!=='unit';
          unitFilters.querySelector('.formation-secondary-unit-filters').open=!!saved?.unitFiltersOpen;
          restoreExtraFields(unitFields,key==='unit'?inherited:[]);paintUnit();
        }
        if(esperFilters){
          esperFilters.hidden=key!=='esper';
          esperFilters.querySelector('details').open=!!saved?.esperFiltersOpen;
          restoreExtraFields(esperFields,key==='esper'?inherited:[]);paintEsper();
        }
        if(cardFilters)cardFilters.hidden=key!=='card1'&&key!=='card2';
        openCardPanel(saved?.cardPanel||'');
        restoreCard(key.startsWith('card')?inherited:[]);
        for(const input of gearFields){
          input.disabled=input.name==='category'&&key==='gear3';
          input.value=input.disabled||!key.startsWith('gear')?'':partyPickerSelectFilter(input,defaultGearValues.get(input.name)||'');
        }
        if(gearDetails)gearDetails.open=!!saved?.filtersOpen;
        paintGear();
        if(saved?.filterSignature!==JSON.stringify(currentPickerFilters(key)))page=1;
        dialog.querySelector('h2').textContent=button.getAttribute('aria-label').replace(/^Browse /,'Choose ');
        removeSelection.hidden=!field(n,key).value.trim();
        removeSelection.textContent=key==='unit'?'Clear unit':'Remove selection';
        removeSelection.setAttribute('aria-label',key==='unit'?'Clear unit and loadout':'Remove selected '+(searchLabels[key]||'item').replace(/^Find (?:a |an )?/,''));
        dialog.showModal();query.focus();load();
      });
    }
    let queuedUnequip=null;
    const moveActions=unequipDialog?.querySelector('[data-party-move-actions]');
    const unequipAccept=unequipDialog?.querySelector('[data-party-unequip-accept]');
    const unequipCancel=unequipDialog?.querySelector('[data-party-unequip-cancel]');
    function requestMove(n,key,item,sources,trigger,typed){
      if(!unequipDialog||unequipDialog.open)return;
      if(sources.length!==1){status.textContent='Resolve the conflicting equipped copies before moving '+item.name+'.';return;}
      const target=itemData(slotEdit(n,key)?.dataset.formationEquippedStats);
      const wearer=target?.wearer?.name||field(n,'unit')?.value||'Unit '+n;
      const items=sources.map(source=>({...source,expected:field(source.slot,source.field)?.value}));
      const expected=field(n,key)?.value;
      const actions=new Map();
      const action=(value,label,run)=>{
        const button=document.createElement('button');button.type='submit';button.className='button client-enamel';
        button.value=value;button.textContent=label;moveActions.append(button);actions.set(value,run);
      };
      moveActions.replaceChildren();
      for(const [i,source] of items.entries())action('move:'+i,'Move from '+wearerLabel(source),()=>{
        const equipped=itemData(slotEdit(source.slot,source.field)?.dataset.formationEquippedStats);
        if(equipped?.itemId!==item.id||!form.workshopMovePickedItem?.({from:Number(source.slot),fromKey:source.field,to:Number(n),toKey:key,
          fromValue:source.expected,toValue:expected,itemId:item.id,value:item.value,typed})){
          status.textContent='The loadout changed. Reopen the picker and try again.';return;
        }
        dialog.close();
      });
      unequipDialog.querySelector('h2').textContent='Equip '+item.name+'?';
      unequipDialog.querySelector('[data-party-unequip-message]').textContent=item.name+' is equipped by '+
        sources.map(wearerLabel).join(', ')+'. Move it to '+wearer+' ('+equipmentSlotLabels[key]+')?'+
        (target?.name?' This replaces '+target.name+'.':'');
      unequipAccept.hidden=true;unequipCancel.textContent='Cancel';
      queuedUnequip={trigger,actions};
      unequipDialog.returnValue='cancel';unequipDialog.showModal();
    }
    function requestUnequip(n,key,trigger,apply){
      const value=field(n,key)?.value;
      if(!value)return;
      if(!Object.hasOwn(equipmentSlotLabels,key)){apply();return;}
      if(!unequipDialog||unequipDialog.open)return;
      const data=itemData(slotEdit(n,key)?.dataset.formationEquippedStats);
      const name=data?.name||value,wearer=data?.wearer?.name||field(n,'unit')?.value||'Unit '+n;
      unequipDialog.querySelector('[data-party-unequip-message]').textContent=data?.wearer?
        name+' is equipped by '+wearer+'. Remove it from '+equipmentSlotLabels[key]+'?':
        name+' is selected for '+wearer+'. Clear '+equipmentSlotLabels[key]+'?';
      moveActions.replaceChildren();unequipAccept.hidden=false;unequipCancel.textContent='Keep equipped';
      unequipDialog.querySelector('h2').textContent='Unequip item?';
      queuedUnequip={trigger,actions:new Map([['unequip',()=>{if(field(n,key)?.value===value)apply();}]])};
      unequipDialog.returnValue='cancel';unequipDialog.showModal();
    }
    unequipDialog?.addEventListener('close',()=>{
      const pending=queuedUnequip;queuedUnequip=null;
      if(!pending)return;
      const {trigger,actions}=pending;
      const apply=actions.get(unequipDialog.returnValue);
      if(apply)apply();
      else if(trigger?.isConnected)trigger.focus({preventScroll:true});
    });
    removeSelection?.addEventListener('click',()=>{
      if(!dialog.open||!origin)return;
      const {partySlot:n,partyPick:key}=origin.dataset;
      requestUnequip(n,key,removeSelection,()=>selectSlot(n,key,''));
    });
    document.addEventListener('click',event=>{
      const button=event.target.closest('[data-party-remove-slot]');
      if(!button||(!form.contains(button)&&!button.closest('.formation-grid')))return;
      const {partyRemoveSlot:n,partyRemoveField:key}=button.dataset;
      const input=field(n,key);
      if(!input?.value)return;
      requestUnequip(n,key,button,()=>{
        selectSlot(n,key,'');
        if(form.contains(button))input.focus();
        else (slotEdit(n,key)||button.closest('.formation-card')?.querySelector('[data-party-formation-field="unit"]'))?.focus({preventScroll:true});
      });
    });
    const syncInlineRemoval=()=>{
      for(const button of form.querySelectorAll('[data-party-remove-slot]')){
        const input=field(button.dataset.partyRemoveSlot,button.dataset.partyRemoveField);
        button.hidden=!String(input?.dataset.workshopDraft==='true'?input.dataset.workshopCommitted:input?.value||'').trim();
      }
    };
    form.addEventListener('input',syncInlineRemoval);
    form.addEventListener('change',syncInlineRemoval);
    syncInlineRemoval();
    function syncErrors(){
      for(const input of form.querySelectorAll('[aria-describedby^="party-error-"]')){
        const message=document.getElementById(input.getAttribute('aria-describedby'));
        if(message)message.hidden=input.getAttribute('aria-invalid')!=='true';
      }
    }
    const observe=new MutationObserver(syncErrors);
    observe.observe(form,{subtree:true,attributes:true,attributeFilter:['aria-invalid']});
    syncErrors();
    const before=new WeakMap();
    form.addEventListener('focusin',event=>{if(event.target.type==='search')before.set(event.target,event.target.value);});
    form.addEventListener('change',event=>{
      const input=event.target;
      if(input.type!=='search')return;
      const tier=form.elements.namedItem(input.name+'-tier');
      if(tier&&before.has(input)&&before.get(input)!==input.value)tier.value='';
      before.set(input,input.value);
    },true);
    for(const member of form.querySelectorAll('[data-party-member]')){
      const clear=member.querySelector('[data-team-clear]');
      if(!clear)continue;
      const info=document.createElement('span');info.className='party-member-undo';info.setAttribute('role','status');
      const undo=document.createElement('button');undo.type='button';undo.className='button client-enamel';undo.textContent='Undo clear';undo.hidden=true;
      clear.after(info,undo);
      let snapshot=null;
      let restoring=false;
      const setControl=(control,value)=>{
        control.value=value;
        if(control.hasAttribute('data-workshop-suggestions'))control.dispatchEvent(new Event('input',{bubbles:true}));
      };
      clear.addEventListener('click',event=>{
        if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
        event.preventDefault();event.stopPropagation();
        const controls=[...member.querySelectorAll('[name]')].filter(control=>control.type!=='button');
        if(!controls.some(control=>control.value))return;
        snapshot={values:controls.map(control=>({
          control,value:control.dataset.workshopDraft==='true'?control.dataset.workshopCommitted:control.value,
          disabled:control.disabled,option:control.selectedOptions?.[0]?.cloneNode(true)
        })),inspect:inspect?.value,expanded:member.querySelector('.team-loadout').open};
        restoring=true;
        controls.forEach(control=>setControl(control,''));
        restoring=false;
        member.querySelector('.team-loadout').open=false;
        info.textContent='Unit '+member.dataset.partyMember+' cleared.';undo.hidden=false;
        member.querySelector('input[type=search]')?.focus();
        form.dispatchEvent(new Event('change',{bubbles:true}));
      });
      undo.addEventListener('click',()=>{
        if(!snapshot)return;
        restoring=true;
        snapshot.values.forEach(({control,value,disabled,option})=>{
          if(option&&value&&![...control.options].some(item=>item.value===value))control.add(option);
          control.disabled=disabled;setControl(control,value);
        });
        restoring=false;
        if(inspect&&snapshot.inspect)inspect.value=snapshot.inspect;
        member.querySelector('.team-loadout').open=snapshot.expanded;
        snapshot=null;info.textContent='Unit restored.';undo.hidden=true;member.querySelector('input[type=search]')?.focus();
        form.dispatchEvent(new CustomEvent('workshop-restore-slot',{detail:Number(member.dataset.partyMember)}));
        form.dispatchEvent(new Event('change',{bubbles:true}));
      });
      member.addEventListener('input',()=>{if(snapshot&&!restoring){snapshot=null;undo.hidden=true;info.textContent='';}});
    }
  }
}

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-pc-vc-bit],[data-pc-more]');
  const root=button?.closest('[data-pc-decision]');
  if(!root)return;
  if(button.hasAttribute('data-pc-vc-bit'))button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
  else{
    const open=button.getAttribute('aria-expanded')!=='true';
    button.setAttribute('aria-expanded',String(open));
    button.textContent=open?'Show top three':'Show all sources';
  }
  const mask=[...root.querySelectorAll('[data-pc-vc-bit][aria-pressed="true"]')].reduce((bits,node)=>bits|Number(node.dataset.pcVcBit),0);
  for(const gap of root.querySelectorAll('[data-pc-gap]')){
    const list=gap.querySelector('.pc-providers');
    if(!list)continue;
    const more=gap.querySelector('[data-pc-more]'), expanded=more?.getAttribute('aria-expanded')==='true';
    const rows=[...list.querySelectorAll('[data-pc-provider]')].map(node=>({node,n:Number(node.dataset.pcProvider.split(',')[mask])}))
      .sort((a,b)=>b.n-a.n||Number(a.node.dataset.pcRank)-Number(b.node.dataset.pcRank));
    let visible=0,total=0;
    for(const {node,n} of rows){
      const match=!mask||n>0;
      if(match)total++;
      node.hidden=!match||!expanded&&visible>=3;
      if(!node.hidden)visible++;
      node.querySelector('[data-pc-count]').textContent=n+' shared';
      list.append(node);
    }
    gap.querySelector('[data-pc-no-matches]').hidden=total>0;
    if(more)more.hidden=total<=3;
  }
});