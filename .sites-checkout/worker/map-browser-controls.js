/* Progressive enhancement; both forms still work with native submit controls. */
document.querySelectorAll('[data-friend-map-submit]').forEach(input=>{
  input.addEventListener('change',()=>{
    if(input.form?.requestSubmit)input.form.requestSubmit();
  });
});

// The native controls retain the original GET names and provide a no-JS fallback.
for(const select of document.querySelectorAll('select[data-friend-map-picker]')){
  const legacyLabel=select.closest('label');
  const name=select.getAttribute('aria-label');
  const choices=[...select.options];
  if(!legacyLabel||!name||!choices.length)continue;
  const make=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
  const flavor=select.dataset.friendMapPicker;
  const useSearch=flavor==='search'||flavor==='adaptive'&&choices.length>4;
  const region=make('div');region.className='friend-map-catalog-picker';
  const buttons=make('div');buttons.className='friend-map-choice-list';
  buttons.setAttribute('role','group');buttons.setAttribute('aria-label',name);
  const summary=make('summary');
  const query=make('input');
  query.type='search';query.placeholder='Search '+name.toLowerCase();query.autocomplete='off';
  query.setAttribute('aria-label',query.placeholder);
  const status=make('p');status.className='friend-map-choice-status';status.setAttribute('role','status');
  const disclosure=make('details');
  if(useSearch){
    buttons.classList.add('friend-map-choice-search-list');
    disclosure.append(summary,query,buttons,status);region.append(disclosure);
  }else{
    const heading=make('span',name);heading.className='friend-map-filter-caption';
    region.append(heading,buttons);
  }
  function sync(){
    summary.textContent=name+': '+(choices.find(o=>o.value===select.value)?.textContent??'Choose');
    for(const button of buttons.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.value===select.value));
  }
  function paint(){
    const needle=query.value.trim().toLocaleLowerCase().replace(/\s*[×x]\s*/g,'x');
    const matches=choices.filter(o=>!o.disabled&&(!needle||
      o.textContent.toLocaleLowerCase().replace(/\s*[×x]\s*/g,'x').includes(needle)||o.value.toLocaleLowerCase().includes(needle)));
    buttons.replaceChildren(...matches.map(o=>{
      const button=make('button',o.textContent);button.type='button';button.value=o.value;
      button.addEventListener('click',()=>{
        const changed=select.value!==button.value;
        if(changed){select.value=button.value;select.dispatchEvent(new Event('change',{bubbles:true}));}
        if(useSearch){disclosure.open=false;query.value='';paint();summary.focus();}
      });
      return button;
    }));
    status.hidden=matches.length>0;status.textContent=matches.length?'':'No matches.';
    sync();
  }
  select.addEventListener('change',sync);
  query.addEventListener('input',event=>{event.stopPropagation();paint();});
  query.addEventListener('compositionend',event=>event.stopPropagation());
  query.addEventListener('keydown',event=>{
    if(event.key==='Enter'){
      event.preventDefault();
      const options=buttons.querySelectorAll('button');if(options.length===1)options[0].click();
    }else if(event.key==='Escape'){
      event.preventDefault();disclosure.open=false;summary.focus();
    }else if(event.key==='ArrowDown'&&buttons.querySelector('button')){
      event.preventDefault();buttons.querySelector('button').focus();
    }
  });
  document.addEventListener('click',event=>{
    if(event.target.closest?.('[data-live-clear],[data-live-reset]'))queueMicrotask(sync);
  });
  paint();
  legacyLabel.insertAdjacentElement('afterend',region);legacyLabel.hidden=true;
}

/* Keep search and its result count visible without the full filter panel. */
for (const disclosure of document.querySelectorAll('[data-map-filter-disclosure]')) {
  const wide = window.matchMedia('(min-width: 821px)');
  const sync = () => { disclosure.open = wide.matches; };
  sync();
  wide.addEventListener('change', sync);
}
