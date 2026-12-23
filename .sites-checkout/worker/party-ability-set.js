function partyAbilitySetOptions(select,other){
  const options=new Map();
  for(const source of [select,other].filter(Boolean))for(const option of source.options){
    if(!option.value||options.has(option.value))continue;
    let info=null;
    try{info=JSON.parse(option.dataset.abilityInfo||'null');}catch{}
    options.set(option.value,{id:option.value,name:option.textContent,info,
      current:option.value===select.value,unavailable:option.value===other?.value,
      order:Number(option.dataset.abilityOrder??1e9),max:option.hasAttribute('data-ability-max')});
  }
  return [...options.values()].sort((a,b)=>a.order-b.order||a.name.localeCompare(b.name,'en'));
}
function createPartyAbilitySet(form,field){
  const dialog=document.querySelector('.party-ability-set-dialog');
  if(!dialog||typeof dialog.showModal!=='function')return null;
  const grid=dialog.querySelector('[data-ability-set-grid]');
  const context=dialog.querySelector('[data-ability-set-context]');
  const title=dialog.querySelector('#party-ability-set-title');
  const selected=dialog.querySelector('[data-ability-set-current]');
  const clear=dialog.querySelector('[data-ability-set-clear]');
  const hint=dialog.querySelector('[data-ability-set-hint]');
  const infoDialog=document.querySelector('.party-passive-info-dialog');
  const infoTitle=infoDialog?.querySelector('[data-passive-info-title]');
  const infoDescription=infoDialog?.querySelector('[data-passive-info-description]');
  const infoHeading=infoDialog?.querySelector('[data-passive-info-effects-title]');
  const infoEffects=infoDialog?.querySelector('[data-passive-info-effects]');
  let infoOrigin=null,hold=null,heldClickUntil=0;
  const stopHold=()=>{if(hold){clearTimeout(hold.timer);hold=null;}};
  const inspect=(row,origin)=>{
    if(!infoTitle||infoDialog.open||!row?.name)return;
    infoOrigin=origin;
    infoTitle.textContent=row.name;
    const effects=row.info?.effects??[];
    infoDescription.hidden=!row.info?.description&&effects.length>0;
    infoDescription.textContent=row.info?.description??'';
    if(!infoDescription.textContent&&!effects.length)infoDescription.textContent='No effect details are available in the archive.';
    infoHeading.hidden=infoEffects.hidden=!effects.length;
    infoEffects.replaceChildren(...effects.map(effect=>{
      const item=document.createElement('li');item.textContent=effect;return item;
    }));
    infoDialog.showModal();
  };
  infoDialog?.addEventListener('close',()=>{
    if(infoOrigin?.isConnected!==false)infoOrigin?.focus({preventScroll:true});
    infoOrigin=null;
  });
  const startHold=(event,node,row)=>{
    if(event.button!==0||event.isPrimary===false||!row)return;
    heldClickUntil=0;stopHold();
    const id=event.pointerId,x=event.clientX,y=event.clientY;
    const timer=setTimeout(()=>{
      stopHold();
      if(node.isConnected===false)return;
      heldClickUntil=Date.now()+1000;
      inspect(row,node);
    },500);
    hold={id,x,y,timer};
  };
  const moveHold=event=>{
    if(hold?.id===event.pointerId&&Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>10)stopHold();
  };
  const holdShortcut=(event,node,row)=>{
    if(!row||event.key!=='ContextMenu'&&!(event.key==='F10'&&event.shiftKey))return;
    event.preventDefault();stopHold();inspect(row,node);
  };
  const holdContextMenu=event=>{
    if(event.pointerType==='touch'||heldClickUntil>Date.now())event.preventDefault();
  };
  const bindHold=(node,row)=>{
    node.addEventListener('pointerdown',event=>startHold(event,node,row));
    node.addEventListener('pointermove',moveHold);
    for(const event of ['pointerup','pointercancel','pointerleave','lostpointercapture'])
      node.addEventListener(event,stopHold);
    node.addEventListener('keydown',event=>holdShortcut(event,node,row));
    node.addEventListener('contextmenu',holdContextMenu);
  };
  // Formation tiles are replaced when stats refresh. Delegate from the document
  // and read the equipped option at interaction time, never stale tile data.
  const equippedTarget=event=>event.target?.closest?.('[data-equipped-passive-inspect]');
  const equippedRow=node=>{
    const slot=Number(node.dataset.abilitySetSlot||node.dataset.partyFormationEdit);
    const key=node.dataset.abilitySetField||node.dataset.partyFormationField;
    const select=field(slot,key);
    return select?.value?partyAbilitySetOptions(select,null).find(row=>row.current):null;
  };
  if(infoTitle){
    document.addEventListener('pointerdown',event=>{
      const node=equippedTarget(event);
      if(node)startHold(event,node,equippedRow(node));
    });
    document.addEventListener('pointermove',moveHold);
    for(const event of ['pointerup','pointercancel','lostpointercapture'])
      document.addEventListener(event,stopHold);
    document.addEventListener('keydown',event=>{
      const node=equippedTarget(event);
      if(node)holdShortcut(event,node,equippedRow(node));
    });
    document.addEventListener('contextmenu',event=>{
      const node=equippedTarget(event);
      if(node&&equippedRow(node))holdContextMenu(event);
    });
    document.addEventListener('click',event=>{
      if(equippedTarget(event)&&event.detail>0&&(infoDialog.open||heldClickUntil>Date.now())){
        event.preventDefault();event.stopImmediatePropagation();
      }
    },true);
  }
  const fields={support1:['Support 1','✦','support2'],support2:['Support 2','✦','support1'],
    reaction:['Reaction','↶'],subjob:['Subjob','◆']};
  let editing=null;
  const sync=n=>{
    const panel=form.querySelector('[data-party-member="'+n+'"]');
    if(!panel)return;
    for(const button of panel.querySelectorAll('[data-ability-set-field]')){
      const select=field(n,button.dataset.abilitySetField);
      const option=select?.selectedOptions[0];
      const current=option?.value?option.textContent:button.dataset.abilitySetField.startsWith('support')?'Choose a passive':'Not set';
      button.querySelector('span').textContent=current;
      button.title=current;
      button.hidden=false;
      select?.closest('label')?.classList.add('party-ability-set-native');
    }
  };
  const choose=id=>{
    if(!editing)return;
    const {n,key,unit,select,other}=editing;
    if(field(n,'unit').value!==unit||id&&id===other?.value){dialog.close();return;}
    const current=partyAbilitySetOptions(select,other).find(row=>row.id===id);
    if(id&&!current)return;
    if(current){
      let option=[...select.options].find(node=>node.value===id);
      if(!option){option=new Option(current.name,current.id);select.add(option);}
      if(current.max)option.dataset.abilityMax='';
      if(current.info)option.dataset.abilityInfo=JSON.stringify(current.info);
      option.dataset.abilityOrder=String(current.order);
      option.disabled=false;
    }
    if(select.value!==id){
      select.value=id;
      sync(n);
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }
    dialog.close();
  };
  const open=(n,key,resume)=>{
    if(!Object.hasOwn(fields,key))return false;
    const [label,glyph,otherKey]=fields[key];
    const select=field(n,key),other=otherKey?field(n,otherKey):null;
    const unit=field(n,'unit')?.value;
    if(dialog.open||!select||otherKey&&!other||!unit)return false;
    const rows=partyAbilitySetOptions(select,other);
    if(!rows.length)return false;
    const canInspect=Boolean(infoTitle&&(otherKey||key==='reaction'&&rows.some(row=>row.info)));
    if(hint)hint.hidden=!canInspect;
    const cards=rows.map(row=>{
      const button=document.createElement('button');
      button.type='button';button.className='party-ability-set-option';
      button.disabled=row.unavailable&&!canInspect;
      if(row.unavailable&&canInspect)button.setAttribute('aria-disabled','true');
      button.setAttribute('aria-pressed',String(row.current));
      const icon=document.createElement('span');icon.className='party-ability-set-icon';icon.textContent=glyph;icon.setAttribute('aria-hidden','true');
      const name=document.createElement('span');name.className='party-ability-set-name';name.textContent=row.name;
      button.append(icon,name);
      if(row.unavailable||row.max){
        const status=document.createElement('small');status.textContent=row.unavailable?'Other slot':'MAX';button.append(status);
      }
      button.addEventListener('click',event=>{
        if(row.unavailable||infoDialog?.open||event?.detail>0&&heldClickUntil>Date.now())return;
        choose(row.id);
      });
      if(canInspect&&(otherKey||row.info)){
        button.className+=' party-passive-hold';
        button.setAttribute('aria-keyshortcuts','Shift+F10 ContextMenu');
        bindHold(button,row);
      }
      return button;
    });
    if(title)title.textContent='Choose '+label;
    const member=form.querySelector('[data-party-member="'+n+'"]');
    const visible=form.closest('.workshop-shell')?.querySelector('[data-party-formation-edit="'+n+'"][data-party-formation-field="unit"]');
    const unitName=visible?.getAttribute('aria-label')?.replace(/^Change Unit \d+: /,'')||
      member?.querySelector('[name$="unit"]')?.selectedOptions?.[0]?.textContent?.trim()||'Unit '+n;
    context.textContent=unitName+' · Unit '+n+' · '+label;
    selected.textContent=rows.find(row=>row.current)?.name||'Nothing selected.';
    if(hint&&canInspect)hint.textContent=rows.some(row=>row.unavailable)?
      'A passive in the other slot can be inspected, but not equipped twice. Press and hold, or use Shift+F10, for details.':
      key==='reaction'?'Press and hold, or use Shift+F10, for recorded reaction details.':
      'Press and hold, or use Shift+F10, for recorded passive details.';
    clear.textContent=otherKey?'Clear this support':'Clear '+label.toLowerCase();
    clear.hidden=!select.value;
    grid.replaceChildren(...cards);
    editing={n,key,unit,select,other,resume};
    dialog.showModal();
    const buttons=cards.filter(t=>!t.disabled&&t.getAttribute('aria-disabled')!=='true');
    (buttons.find(t=>t.getAttribute('aria-pressed')==='true')||buttons[0])?.focus();
    return true;
  };
  clear.addEventListener('click',()=>choose(''));
  dialog.addEventListener('close',()=>{
    stopHold();heldClickUntil=0;
    if(infoDialog?.open)infoDialog.close();
    const resume=editing?.resume;editing=null;
    if(resume)requestAnimationFrame(resume);
  });
  form.addEventListener('click',event=>{
    const button=event.target.closest('[data-ability-set-field]');
    if(button)open(Number(button.dataset.abilitySetSlot),button.dataset.abilitySetField,()=>button.focus({preventScroll:true}));
  });
  for(const n of [1,2,3,4,5])sync(n);
  return {open,sync};
}
