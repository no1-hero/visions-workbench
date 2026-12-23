// Shared portrait tiles and keyboard behavior for WBEL's two local unit pickers.
// The caller supplies eligibility and commits through its own rules and storage.
export const wbelPickElement=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
const normalize=text=>String(text||'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').toLowerCase();
export const wbelUnitMatches=(row,query)=>normalize(query).trim().split(/\s+/).every(word=>
  normalize([row.name,row.job,row.elementName,...(row.jobs||[]),...(row.groups||[])].filter(Boolean).join(' ')).includes(word));
export function wbelPickerResults(entries,{query='',tier='',element='',group='',sort=''}={}){
  return entries.filter(([,row])=>row.eligible===true&&(!tier||row.tier===Number(tier))&&
    (!element||row.element===Number(element))&&(!group||row.groups?.includes(group))&&wbelUnitMatches(row,query))
    .sort(([,a],[,b])=>{
      if(sort==='cost-asc'||sort==='cost-desc'){
        const ac=Number.isInteger(a.cost),bc=Number.isInteger(b.cost);
        if(ac!==bc)return ac?-1:1;
        if(ac&&a.cost!==b.cost)return sort==='cost-asc'?a.cost-b.cost:b.cost-a.cost;
      }
      return a.name.localeCompare(b.name,'en');
    });
}
export function wbelUnitTile(row,{label,detail,onChoose,disabled=false,current=false,focusKey}){
  const tile=wbelPickElement('button');tile.type='button';tile.disabled=disabled;
  tile.className='button client-enamel party-pick-option wbel-unit-tile'+(current?' is-equipped':'');
  tile.dataset.wbelPickChoice='';
  if(focusKey)tile.dataset.draftFocus=focusKey;
  tile.setAttribute('aria-label',label);
  if(/^\/art\/[a-zA-Z0-9_.-]+$/.test(row.portrait||'')){
    const picture=wbelPickElement('img');picture.src=row.portrait;picture.alt='';picture.width=44;picture.height=44;picture.loading='lazy';
    tile.append(picture);
  }
  tile.append(wbelPickElement('strong',row.name));
  if(detail)tile.append(wbelPickElement('small',detail));
  tile.addEventListener('click',onChoose);return tile;
}
export function wbelUnitPicker(dialog){
  const get=selector=>dialog.querySelector(selector);
  const input=get('[data-wbel-picker-query]'), list=get('[data-wbel-picker-list]');
  const controls=[...dialog.querySelectorAll?.('[data-wbel-standard-filters] :is(input[name],select[name]), [data-wbel-picker-tier]')||[]];
  const paintFilters=workshopUnitPickerControls(dialog);
  const railFold=get('[data-wbel-picker-fold]');
  if(railFold&&typeof matchMedia==='function'){
    const screen=matchMedia('(min-width:960px)');
    const sync=()=>{railFold.open=screen.matches;};
    sync();screen.addEventListener('change',sync);
  }
  const query=()=>{
    const params=new URLSearchParams({view:'party-picks',slot:'unit','draft-search':'1',q:input.value});
    for(const control of controls){
      if(control.disabled||!control.value||(['radio','checkbox'].includes(control.type)&&!control.checked))continue;
      params.append(control.hasAttribute('data-wbel-picker-tier')?'wbel-tier':control.name.replace(/^draft-filter-/,''),control.value);
    }
    return params.toString();
  };
  const reset=()=>{
    input.value='';
    for(const choice of dialog.querySelectorAll?.('input[name="draft-availability"]')||[])choice.checked=choice.defaultChecked;
    for(const control of controls){
      if(control.type==='checkbox')control.checked=control.defaultChecked;
      else if(control.type==='radio')control.checked=control.defaultChecked;
      else if(control.tagName==='SELECT')control.selectedIndex=0;
      else control.value='';
    }
    paintFilters();
  };
  let resultKey='', resultRows=null, resultError='', pending=null, timer=null;
  const searchRows=(roster,onUpdate)=>{
    const key=query();
    if(resultKey!==key){
      resultKey=key;resultRows=null;resultError='';
      pending?.abort();clearTimeout(timer);
      pending=new AbortController();
      const signal=pending.signal;
      timer=setTimeout(async()=>{
        try{
          const response=await fetch('/wbel/formation?'+key,{cache:'no-store',signal});
          if(!response.ok)throw new Error('Unit search unavailable. Reset filters to retry.');
          const report=await response.json();
          if(signal.aborted||key!==resultKey)return;
          if(report.queryError)resultError=report.queryError;
          resultRows=(report.items||[]).flatMap(({id,kitEvidence})=>Object.hasOwn(roster,id)&&roster[id].eligible===true?
            [[id,{...roster[id],kitEvidence}]]:[]);
        }catch(err){
          if(signal.aborted||key!==resultKey)return;
          resultRows=[];resultError='Unit search unavailable. Reset filters to retry.';
        }
        onUpdate();
      },120);
    }
    return {rows:resultRows||[],pending:resultRows===null,error:resultError};
  };
  let trigger=null;
  const choices=()=>[...list.querySelectorAll('[data-wbel-pick-choice]:not(:disabled)')];
  input.addEventListener('keydown',event=>{
    if(event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return;
    // Chrome clears a nonempty search on Escape before dismissing the dialog.
    // Match the site picker contract: one Escape returns to the opener.
    if(event.key==='Escape'){event.preventDefault();if(dialog.open)dialog.close();return;}
    const available=choices();
    if(event.key==='ArrowDown'&&available.length){event.preventDefault();available[0].focus();}
    if(event.key==='Enter'&&available.length===1){event.preventDefault();available[0].click();}
  });
  list.addEventListener('keydown',event=>{
    if(!event.target.matches('[data-wbel-pick-choice]')||event.altKey||event.ctrlKey||event.metaKey)return;
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
    const available=choices(), index=available.indexOf(event.target);
    const next=event.key==='Home'?available[0]:event.key==='End'?available.at(-1):
      event.key==='ArrowDown'?available[index+1]:available[index-1]||input;
    if(next){event.preventDefault();next.focus();}
  });
  dialog.addEventListener('close',()=>trigger?.focus({preventScroll:true}));
  return {
    input,list,searchRows,reset,
    onFiltersChange(fn){
      for(const control of [input,...controls])control.addEventListener('input',()=>{paintFilters();fn();});
      if(controls.length)get('[data-wbel-filter-reset]')?.addEventListener('click',()=>{reset();resultKey='';fn();input.focus();});
    },
    context:get('[data-wbel-picker-context]'),status:get('[data-wbel-picker-status]'),
    open(button){trigger=button;if(!dialog.open){dialog.showModal();input.focus();}},
    close(){if(dialog.open)dialog.close();},
  };
}

// EDP: a short existing selector keeps its state and change path.
export function wbelChoiceButtons(select,label){
  const source=select?.closest('label');
  if(!source)return ()=>{};
  const group=document.createElement('div');group.className='formation-mode-quick wbel-inline-choices';
  group.setAttribute('role','group');group.setAttribute('aria-label',label);
  source.after(group);source.classList.add('formation-mode-native');
  let signature='';
  function sync(){
    const options=[...select.options];
    const next=JSON.stringify(options.map(option=>[option.value,option.text]));
    if(signature!==next){
      signature=next;
      const focus=group.contains(document.activeElement)?document.activeElement?.dataset.choiceValue:null;
      group.replaceChildren(...options.map(option=>{
        const button=document.createElement('button');button.type='button';button.className='button client-enamel';
        button.textContent=option.text;button.dataset.choiceValue=option.value;
        button.addEventListener('click',()=>{
          if(select.disabled||select.value===button.dataset.choiceValue)return;
          select.value=button.dataset.choiceValue;
          select.dispatchEvent(new Event('change',{bubbles:true}));sync();
        });
        return button;
      }));
      if(focus!==null)[...group.children].find(button=>button.dataset.choiceValue===focus)?.focus();
    }
    [...group.children].forEach((button,index)=>{
      button.disabled=select.disabled||options[index].disabled;
      button.setAttribute('aria-pressed',String(button.dataset.choiceValue===select.value));
    });
  }
  sync();
  return sync;
}
