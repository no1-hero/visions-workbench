// Same Unicode matching as the server, without relying on browser-specific datalist search.
{
  const initialized=new WeakSet();
  let sequence=0;
  function enhance(input){
    if(initialized.has(input)||input.readOnly||input.hasAttribute('data-party-unit-selection'))return;
    const listId=input.getAttribute('list');
    if(!listId||!document.getElementById(listId))return;
    initialized.add(input);
    input.dataset.workshopSuggestions='';
    input.removeAttribute('list');
    input.setAttribute('role','combobox');
    const label=input.closest('label');
    if(label&&!input.hasAttribute('aria-label')){
      // The popup must not contribute its options to the field's accessible name.
      const labelText=[...label.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join(' ').trim();
      if(labelText)input.setAttribute('aria-label',labelText);
    }
    input.setAttribute('aria-autocomplete','list');
    input.setAttribute('aria-expanded','false');
    input.setAttribute('autocomplete','off');
    const popup=document.createElement('div');
    popup.className='workshop-normalized-suggestions';
    popup.id='workshop-suggestions-'+(++sequence);
    popup.setAttribute('role','listbox');
    popup.hidden=true;
    input.setAttribute('aria-controls',popup.id);
    input.after(popup);
    const party=!!input.closest('[data-party-form]');
    let options=[],active=-1,committed=input.value,internal=false;
    input.dataset.workshopCommitted=committed;
    const restrictedNames=new Map();
    function optionsForInput(query=input.value){
      restrictedNames.clear();
      // The grade selector can switch the same field between preferred and all equipment.
      const switched=input.getAttribute('list');
      if(switched){input.dataset.workshopList=switched;input.removeAttribute('list');}
      const activeList=input.dataset.workshopList||listId;
      const list=document.getElementById(activeList);
      const member=input.closest('[data-party-member]');
      const types=member?.dataset.partyGearTypes;
      const allowed=types==null||types==='*'?null:new Set(types.split(',').filter(Boolean));
      const form=party?input.closest('[data-party-form]'):null;
      const compact=party&&activeList.startsWith('team-')?partyNativeChoiceOptions(partyNativeChoiceData(form),activeList.slice(5)):null;
      const options=compact??(list?[...list.options]:[]);
      const key=input.name.replace(/^p[2-5]-/,'');
      const uniqueKeys=key==='esper'?['esper']:/^card[12]$/.test(key)?['card1','card2']:null;
      const taken=new Set();
      if(party&&uniqueKeys&&options.some(option=>option.dataset.partyUniqueId)){
        const form=input.closest('[data-party-form]');
        const read=control=>control?.dataset.workshopDraft==='true'?control.dataset.workshopCommitted:control?.value;
        const mode=form.elements.namedItem('mode')?.value;
        const limit=mode==='1'?5:3;
        for(let slot=1;slot<=limit;slot++){
          const prefix=slot===1?'':'p'+slot+'-';
          if(!read(form.elements.namedItem(prefix+'unit'))?.trim())continue;
          for(const otherKey of uniqueKeys){
            const control=form.elements.namedItem(prefix+otherKey);
            if(control===input)continue;
            const value=read(control);
            if(value)taken.add(lookupText(value));
          }
        }
      }
      return options.filter(option=>(!allowed||!Object.hasOwn(option.dataset,'gearCategories')||
        option.dataset.gearCategories.split(',').some(code=>allowed.has(code)))&&(!option.dataset.partyUniqueId||
        !taken.has(lookupText(option.value))&&!taken.has(lookupText(option.dataset.partyUniqueId))))
        .filter(option=>vcPickerCanShow(option,query)).map(option=>{if(option.pickerHidden)restrictedNames.set(option.value,option);return option.value;}).filter(Boolean);
    }
    function close(){
      popup.hidden=true;
      active=-1;
      input.setAttribute('aria-expanded','false');
      input.removeAttribute('aria-activedescendant');
    }
    function choose(value){
      internal=true;
      input.value=value;
      committed=value;input.dataset.workshopCommitted=value;
      delete input.dataset.workshopDraft;
      close();
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      internal=false;
    }
    function render(useTypedValue=true){
      const normalize=input.name==='effect'?gearLex:lookupText;
      const query=useTypedValue?normalize(input.value):'';
      const words=query.split(' ').filter(Boolean);
      const matches=[];
      for(const value of optionsForInput(query)){
        const name=normalize(value);
        if(words.every(word=>name.includes(word))||(restrictedNames.has(value)&&vcPickerCanShow(restrictedNames.get(value),query))){
          const score=name===query?0:name.startsWith(query)?1:
            name.split(' ').some(word=>word.startsWith(words[0]||''))?2:3;
          matches.push({value,score});
        }
      }
      options=matches.sort((a,b)=>a.score-b.score||a.value.localeCompare(b.value,'en')).slice(0,12).map(x=>x.value);
      popup.replaceChildren();
      active=-1;
      input.removeAttribute('aria-activedescendant');
      for(const [index,value] of options.entries()){
        const node=document.createElement('div');
        node.setAttribute('role','option');
        node.setAttribute('aria-selected','false');
        node.id=popup.id+'-'+index;
        node.textContent=value;
        if(restrictedNames.has(value)){const effect=document.createElement('small');effect.textContent=' · '+vcPickerLabels[restrictedNames.get(value).pickerHidden];node.append(effect);}
        node.addEventListener('pointerdown',event=>event.preventDefault());
        node.addEventListener('click',()=>choose(value));
        popup.append(node);
      }
      if(party&&!options.length){
        const note=document.createElement('div');
        note.className='workshop-suggestion-empty';note.setAttribute('role','status');
        note.textContent=query?'No matching items. Try a shorter name.':'No eligible items for this slot.';
        popup.append(note);
      }
      popup.hidden=!options.length&&!party;
      input.setAttribute('aria-expanded',String(!popup.hidden));
    }
    function setActive(index){
      active=index;
      for(const [i,node] of [...popup.children].entries())node.setAttribute('aria-selected',String(i===index));
      const node=popup.children[index];
      if(node){input.setAttribute('aria-activedescendant',node.id);node.scrollIntoView({block:'nearest'});}
    }
    function draft(){
      if(internal)return;
      if(party)input.dataset.workshopDraft='true';
      render();
    }
    input.addEventListener('input',event=>{
      if(internal)return;
      if(!event.isTrusted){
        committed=input.value;input.dataset.workshopCommitted=committed;delete input.dataset.workshopDraft;close();return;
      }
      if(!event.isComposing)draft();
    });
    input.addEventListener('compositionend',draft);
    if(party)input.addEventListener('click',()=>{
      if(popup.hidden)render(input.dataset.workshopDraft==='true');
    });
    input.addEventListener('focus',()=>{committed=input.value;input.dataset.workshopCommitted=committed;});
    input.addEventListener('blur',()=>{
      if(party&&input.dataset.workshopDraft==='true'){
        const query=lookupText(input.value),values=optionsForInput();
        const exact=values.find(value=>value===input.value);
        const folded=query?values.filter(value=>lookupText(value)===query):[];
        if(exact||folded.length===1||!input.value.trim())choose(exact||folded[0]||'');
        else{
          input.value=committed;delete input.dataset.workshopDraft;
          const status=input.closest('[data-party-form]')?.querySelector('[data-party-live]');
          if(status)status.textContent='No exact match; the previous choice was kept. Select the field to see available choices.';
        }
      }
      close();
    });
    input.addEventListener('keydown',event=>{
      if(event.isComposing)return;
      if(event.key==='Escape'&&(!popup.hidden||input.dataset.workshopDraft==='true')){
        event.preventDefault();
        if(party&&input.dataset.workshopDraft==='true'){input.value=committed;delete input.dataset.workshopDraft;}
        close();
      }else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        if(popup.hidden)render(!party||input.dataset.workshopDraft==='true');
        if(!options.length)return;
        event.preventDefault();
        setActive(active<0?(event.key==='ArrowDown'?0:options.length-1):
          (active+(event.key==='ArrowDown'?1:-1)+options.length)%options.length);
      }else if(event.key==='Enter'&&!popup.hidden&&active>=0){
        event.preventDefault();choose(options[active]);
      }else if(event.key==='Enter'&&party&&input.dataset.workshopDraft==='true'){
        event.preventDefault();
        const query=lookupText(input.value),values=optionsForInput();
        const exact=values.find(value=>value===input.value);
        const folded=query?values.filter(value=>lookupText(value)===query):[];
        if(exact||folded.length===1||!input.value.trim())choose(exact||folded[0]||'');
        else if(options.length===1)choose(options[0]);
        else if(options.length)setActive(0);
      }
    });
    // Focus can already be on a control before dynamic picker content is enhanced.
    if(document.activeElement===input)committed=input.value;
  }
  // Enable the value field only when its companion stat makes it meaningful.
  document.addEventListener('change',event=>{
    if(!event.target.matches?.('select[name="stat"]'))return;
    const group=event.target.closest('form,[data-stat-picker]')||event.target.parentElement?.parentElement;
    const minimum=group?.querySelector('[data-stat-minimum]');
    if(minimum){minimum.disabled=!event.target.value;if(minimum.disabled)minimum.value='';}
  },true);
  for(const input of document.querySelectorAll('input[list]'))enhance(input);
  document.addEventListener('focusin',event=>{if(event.target.matches?.('input[list]'))enhance(event.target);});
}
