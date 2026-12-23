// This operates only on per-unit fields supplied by the Formation editor.
function swapFormationSlotFields(params,from,to,keys){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<1||from>5||to>5||from===to)return;
  const at=(slot,key)=>slot===1?key:'p'+slot+'-'+key;
  for(const field of keys){
    const a=at(from,field),b=at(to,field);
    const left=params.getAll(a),right=params.getAll(b);
    params.delete(a);params.delete(b);
    for(const value of right)params.append(a,value);
    for(const value of left)params.append(b,value);
  }
}
'use strict';
// Shared light-dismiss fallback for browsers without the native closedby option.
{
  let backdropPress=null;
  const backdrop=event=>{
    const dialog=event.target;
    if(!dialog?.matches?.('dialog[open][closedby="any"]')||'closedBy' in dialog)return null;
    // Focus trapping and Escape stay native; only a modal may light-dismiss.
    if(globalThis.CSS?.supports?.('selector(:modal)')&&!dialog.matches(':modal'))return null;
    const {left,right,top,bottom}=dialog.getBoundingClientRect();
    return event.clientX<left||event.clientX>=right||event.clientY<top||event.clientY>=bottom?dialog:null;
  };
  document.addEventListener('pointerdown',event=>{
    if(event.isPrimary===false)return;
    const dialog=event.button===0?backdrop(event):null;
    backdropPress=dialog?{dialog,pointerId:event.pointerId}:null;
  },true);
  document.addEventListener('pointercancel',event=>{if(event.isPrimary!==false)backdropPress=null;},true);
  document.addEventListener('click',event=>{
    const press=backdropPress;
    backdropPress=null;
    const prior=press?.dialog;
    if(!prior||event.button!==0||event.detail===0||backdrop(event)!==prior)return;
    if(Number.isInteger(event.pointerId)&&Number.isInteger(press.pointerId)&&event.pointerId!==press.pointerId)return;
    event.preventDefault();
    if(typeof prior.requestClose==='function')prior.requestClose();
    else if(prior.dispatchEvent(new Event('cancel',{cancelable:true})))prior.close();
  },true);
}
const importButton = document.getElementById('import-old');
if (importButton) {
  let entries;
  try { entries = JSON.parse(localStorage.getItem('visions-workshop.entries.v1') || '[]'); }
  catch { entries = []; }
  const groups = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const title = typeof entry?.title === 'string' ? entry.title.trim() : '';
    if (entry?.type !== 'buffs' || !title) continue;
    const key = title.toLowerCase();
    const group = groups.get(key) || {title, changes:[]};
    group.changes.push([
      entry.subject,
      entry.before && 'Before: ' + entry.before,
      entry.after && 'Change: ' + entry.after,
      entry.status && 'Status: ' + entry.status,
      entry.notes && 'Notes: ' + entry.notes
    ].filter(Boolean).join('\n'));
    groups.set(key, group);
  }
  if (groups.size) {
    importButton.hidden = false;
    importButton.addEventListener('click', async () => {
      const status = document.getElementById('import-status');
      importButton.disabled = true;
      try {
        const payload = [...groups.values()].map(({title,changes}) => ({title,details:changes.join('\n\n')}));
        const response = await fetch('/import-buffs', {method:'POST',body:new URLSearchParams({groups:JSON.stringify(payload)})});
        if (!response.ok) throw Error();
        const {imported} = await response.json();
        if (imported) location.reload();
        else status.textContent = 'Each of these units already has a page.';
      } catch { status.textContent = 'Import failed. Your original entries are still saved in this browser.'; }
      finally { importButton.disabled = false; }
    });
  }
}
const draft = document.querySelector('.status-draft');
// Set the fragment before bootstrapping the nested ability menus and tabs.
const effectSourceAnchor=draft?.querySelector('[data-effect-source-anchor]')?.dataset.effectSourceAnchor;
const openExactSource=Boolean(!location.hash&&effectSourceAnchor&&document.getElementById(effectSourceAnchor));
if(openExactSource)history.replaceState(history.state,'','#'+effectSourceAnchor);
if (draft) {
  for (const section of draft.querySelectorAll('.unit-section-content,.subjob-group,.attack-report-group')) {
    const passive=section.classList.contains('dossier-support-group');
    const buffJob=section.classList.contains('subjob-group')&&Boolean(section.closest('#report-non-attack-abilities'));
    const subjob=section.querySelector(':scope > h3')?.textContent.endsWith(' · Subjob');
    const cards=[...section.querySelectorAll(':scope > .profile-ability')];
    // Active attacks keep their own expandable cards. Support and Buff jobs
    // keep the gold selector even when the job has a single choice.
    if(cards.some(card=>card.matches('details.attack-report-row')))continue;
    if(!cards.length||!(passive||buffJob)&&cards.length<2)continue;
    const menu = document.createElement('div');
    menu.className = 'skill-menu';
    menu.setAttribute('role','group');
    menu.setAttribute('aria-label',subjob?'Select '+section.querySelector(':scope > h3').textContent+' ability':'Select ability');
    const buttons = cards.map((card,index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = card.dataset.skillName || card.querySelector('.ability-heading h3').textContent;
      if(card.id)button.setAttribute('aria-controls',card.id);
      if (card.classList.contains('limit-break')) {
        button.className = 'limit-choice';
        button.textContent += ' \u00b7 Limit Break';
      }
      button.addEventListener('click',()=>select(index));
      menu.append(button);
      return button;
    });
    function select(index) {
      cards.forEach((card,i)=>{
        card.hidden = i !== index;
        buttons[i].setAttribute('aria-pressed',String(i === index));
      });
    }
    cards[0].before(menu);
    section.classList.add('skill-browser');
    const revealAnchor=()=>{const index=cards.findIndex(card=>card.id&&'#'+card.id===location.hash);if(index>=0)select(index);};
    select(0);revealAnchor();
    window.addEventListener('hashchange',revealAnchor);
    window.addEventListener('popstate',revealAnchor);
  }
}

// Fragment links and all sections still work without JavaScript.
const reportTabList = document.querySelector('[data-report-tabs]');
if (reportTabList) {
  const inspector = reportTabList.closest('.client-inspector');
  const views = new Map([...inspector.querySelectorAll('[data-report-view]')].map(view=>[view.dataset.reportView,view]));
  const tabs = [...reportTabList.querySelectorAll('a[href^="#"]')].map(link=>({
    link, key:link.hash.slice(1), view:views.get(link.hash.slice(1))
  })).filter(tab=>tab.view);
  if (tabs.length) {
    reportTabList.setAttribute('role','tablist');
    const searchText=value=>String(value??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'')
      .toLocaleLowerCase('en').replace(/[^\p{Letter}\p{Number}+%]+/gu,' ').trim();
    for (const tab of tabs) {
      tab.title=tab.link.textContent.trim();
      tab.cards=[...tab.view.querySelectorAll('.profile-ability,[data-revised-ability]')].map(card=>({card,terms:searchText([
        card.matches('[data-revised-ability]')?card.textContent:card.dataset.skillName,...[...card.querySelectorAll('[data-archive-ability-description],.ability-description-copy,.ability-effect-chip,.attack-tags,.ability-heading,.attack-row-title')]
          .map(node=>node.textContent)
      ].join(' '))}));
      tab.link.id = 'tab-' + tab.key;
      tab.link.setAttribute('role','tab');
      tab.view.id = 'panel-' + tab.key;
      tab.view.setAttribute('role','tabpanel');
      tab.view.setAttribute('tabindex','0');
      tab.view.setAttribute('aria-labelledby',tab.link.id);
      tab.link.setAttribute('aria-controls',tab.view.id);
      const total=tab.cards.length;
      if(total){
        tab.count=document.createElement('span');
        tab.count.className='unit-tab-count';
        tab.link.append(' ',tab.count);
        tab.empty=document.createElement('p');
        tab.empty.className='dossier-ability-search-empty';
        tab.empty.textContent='No matches in '+tab.title+'.';
        tab.empty.hidden=true;
        tab.view.append(tab.empty);
      }
      const attacks=[...tab.view.querySelectorAll('details.attack-report-row:not(.skill-browser > *)')];
      if(attacks.length>1){
        const heading=tab.view.querySelector('h2');
        const controls=document.createElement('div');
        controls.className='unit-ability-tools';
        for(const [label,open] of [['Expand all',true],['Collapse all',false]]){
          const button=document.createElement('button');
          button.type='button';button.className='button client-enamel';
          button.textContent=label;
          button.addEventListener('click',()=>attacks.forEach(detail=>{if(!detail.hidden)detail.open=open;}));
          controls.append(button);
        }
        tab.expandControls=controls;
        heading?.after(controls);
      }
    }
    const select = (current, {focus=false,historyEntry=false,resetScroll=false} = {}) => {
      for (const tab of tabs) {
        const active = tab === current;
        tab.link.setAttribute('aria-selected',String(active));
        tab.link.tabIndex = active ? 0 : -1;
        tab.view.hidden = !active;
      }
      if (historyEntry && location.hash !== current.link.hash)
        history.pushState(null,'',current.link.hash);
      if (focus) current.link.focus({preventScroll:true});
      if (resetScroll && inspector.getBoundingClientRect().top < 0) inspector.scrollIntoView({block:'start'});
    };
    const abilityTabs=tabs.filter(tab=>tab.cards.length);
    let searchInput=null;
    const savedVisibility=new Map();
    let beforeSearch=null;
    function updateAbilitySearch({fromHash=false}={}){
      if(!searchInput)return;
      const terms=searchText(searchInput.value).split(' ').filter(Boolean);
      const searching=terms.length>0;
      const previous=tabs.find(tab=>tab.link.getAttribute('aria-selected')==='true');
      if(searching&&!beforeSearch)beforeSearch=previous||tabs[0];
      if(!searching){
        for(const [node,hidden] of savedVisibility)node.hidden=hidden;
        savedVisibility.clear();
      }
      const hideDuringSearch=(node,hidden)=>{
        if(!savedVisibility.has(node))savedVisibility.set(node,node.hidden);
        node.hidden=hidden;
      };
      let total=0,first=null;
      for(const tab of abilityTabs){
        let count=0;
        for(const {card,terms:haystack} of tab.cards){
          const match=!searching||terms.every(term=>haystack.includes(term));
          if(match)count++;
          if(searching)hideDuringSearch(card,!match);
        }
        if(searching){
          for(const menu of tab.view.querySelectorAll('.skill-menu'))hideDuringSearch(menu,true);
          for(const group of tab.view.querySelectorAll('.attack-report-group,.subjob-group')){
            const cards=[...group.querySelectorAll('.profile-ability')];
            if(cards.length)hideDuringSearch(group,cards.every(card=>card.hidden));
          }
          if(tab.expandControls)hideDuringSearch(tab.expandControls,!count);
        }
        tab.matchCount=count;
        tab.empty.hidden=!searching||count>0;
        tab.count.textContent=searching?count+'/'+tab.cards.length:String(count);
        tab.link.title=count+' of '+tab.cards.length+' '+(tab.cards.length===1?'ability':'abilities');
        total+=count;
        if(count&&!first)first=tab;
      }
      if(!searching&&beforeSearch){
        if(!fromHash)select(beforeSearch);
        beforeSearch=null;
      }else if(searching&&first&&!previous?.matchCount){
        select(first);
      }
      searchInput.parentElement.querySelector('[data-clear-dossier-search]').hidden=!searching;
      searchInput.parentElement.querySelector('[data-dossier-search-status]').textContent=searching?
        (total?total+' matching '+(total===1?'ability':'abilities')+' across this kit.':'No abilities match. Try a name or an effect such as Haste.'):'';
    }
    if(abilityTabs.length){
      const tools=document.createElement('div');
      tools.className='dossier-ability-search';
      tools.setAttribute('role','search');
      tools.setAttribute('aria-label','Unit ability search');
      const label=document.createElement('label');
      label.htmlFor='dossier-ability-query';label.textContent='Find an ability in this kit';
      searchInput=document.createElement('input');
      searchInput.type='search';searchInput.id=label.htmlFor;searchInput.maxLength=100;
      searchInput.autocomplete='off';searchInput.placeholder='Name or effect';
      const clear=document.createElement('button');
      clear.type='button';clear.className='button client-enamel';clear.textContent='Clear';
      clear.setAttribute('data-clear-dossier-search','');clear.hidden=true;
      const status=document.createElement('p');
      status.setAttribute('role','status');status.setAttribute('data-dossier-search-status','');
      tools.append(label,searchInput,clear,status);
      reportTabList.closest('.client-commandbar')?.before(tools);
      const reset=()=>{searchInput.value='';updateAbilitySearch();searchInput.focus();};
      searchInput.addEventListener('input',()=>updateAbilitySearch());
      searchInput.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&searchInput.value){event.preventDefault();reset();}
      });
      clear.addEventListener('click',reset);
      updateAbilitySearch();
    }
    const fromLocation = () => {
      const anchor = location.hash.slice(1);
      const target = document.getElementById(anchor);
      const nested = target?.closest('[data-report-view]')?.dataset.reportView;
      return tabs.find(tab=>tab.key === anchor || tab.key === nested) ||
        tabs.find(tab=>tab.key===inspector.dataset.defaultReportView) || tabs[0];
    };
    reportTabList.addEventListener('click',event=>{
      const link = event.target.closest('a');
      const target = tabs.find(tab=>tab.link === link);
      if (!target || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      select(target,{focus:true,historyEntry:true,resetScroll:true});
    });
    reportTabList.addEventListener('keydown',event=>{
      const index = tabs.findIndex(tab=>tab.link === event.target);
      if (index < 0) return;
      const next = {
        ArrowLeft:(index+tabs.length-1)%tabs.length,
        ArrowRight:(index+1)%tabs.length,
        Home:0,End:tabs.length-1
      }[event.key];
      if (next === undefined) {
        if (event.key === ' ') { event.preventDefault(); tabs[index].link.click(); }
        return;
      }
      event.preventDefault();
      select(tabs[next],{focus:true,historyEntry:true,resetScroll:true});
    });
    const showLinkedAttack = () => {
      const target=document.getElementById(location.hash.slice(1));
      if(target?.hidden&&target.closest('.skill-browser')){
        const selector=target.closest('.skill-browser').querySelector('.skill-menu');
        const button=[...selector?.querySelectorAll('button[aria-controls]')||[]].find(item=>item.getAttribute('aria-controls')===target.id);
        button?.click();
      }
      const details=target?.closest('details.attack-report-row');
      if(details)details.open=true;
      if(target?.matches('[data-skill-name]'))requestAnimationFrame(()=>{
        if(target.getClientRects().length)target.scrollIntoView({block:'nearest'});
      });
    };
    const selectFromLocation = () => {
      if(searchInput?.value){searchInput.value='';updateAbilitySearch({fromHash:true});}
      select(fromLocation(),{resetScroll:true});showLinkedAttack();
    };
    window.addEventListener('hashchange',selectFromLocation);
    window.addEventListener('popstate',selectFromLocation);
    select(fromLocation());
    showLinkedAttack();
    inspector.classList.add('views-ready');
    if(openExactSource)requestAnimationFrame(()=>{
      const target=document.getElementById(effectSourceAnchor);
      if(!target?.getClientRects().length)return;
      const focusable=target.querySelector('summary, .ability-name-button')||target;
      if(focusable===target)target.tabIndex=-1;
      focusable.focus({preventScroll:true});
    });
  }
}

const fullArtLink=document.querySelector('[data-dossier-art-open]');
const fullArtDialog=document.getElementById('dossier-art-dialog');
const fullArtImage=fullArtDialog?.querySelector('[data-dossier-art-image]');
const fullArtError=fullArtDialog?.querySelector('[data-dossier-art-error]');
if(fullArtLink&&fullArtImage&&typeof fullArtDialog.showModal==='function'){
  fullArtLink.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    event.preventDefault();
    if(!fullArtDialog.open)fullArtDialog.showModal();
    if(!fullArtImage.hasAttribute('src')){
      fullArtError.hidden=true;
      fullArtImage.src=fullArtLink.href;
    }
  });
  fullArtImage.addEventListener('error',()=>{
    fullArtImage.removeAttribute('src');
    fullArtError.hidden=false;
  });
  fullArtDialog.addEventListener('close',()=>fullArtLink.focus({preventScroll:true}));
}

// The named dialog is server-rendered and closed on initial load.
const statsDetails = document.querySelector('[data-stats-open]');
const statsDialog = document.getElementById('unit-stats-dialog');
if (statsDetails && typeof statsDialog?.showModal === 'function') {
  const openStats = () => { if (!statsDialog.open) statsDialog.showModal(); };
  // Modern browsers also support the native declarative button in the markup.
  statsDetails.addEventListener('click',event=>{
    event.preventDefault();
    openStats();
  });
  statsDialog.addEventListener('close',()=>{
    statsDetails.focus({preventScroll:true});
    if (location.hash === '#report-advanced-statistics')
      history.replaceState(null,'',location.pathname + location.search);
  });
  const showFromLink = () => {
    if (location.hash === '#report-advanced-statistics') openStats();
  };
  showFromLink();
  window.addEventListener('hashchange',showFromLink);
}

function openEquipmentFilterPicker(name,select,trigger,apply){
  const dialog=document.createElement('dialog');
  if(typeof dialog.showModal!=='function')return false;
  dialog.className='equipment-choice-dialog';
  dialog.setAttribute('aria-label',name+' options');
  const header=document.createElement('div');header.className='equipment-choice-dialog-head';
  const heading=document.createElement('h2');heading.textContent=name;
  const close=document.createElement('button');close.type='button';close.textContent='Close';
  close.addEventListener('click',()=>dialog.close());header.append(heading,close);
  const search=document.createElement('input');search.type='search';search.maxLength=80;search.autocomplete='off';
  search.placeholder='Search options';search.setAttribute('aria-label','Search '+name.toLowerCase()+' options');
  const list=document.createElement('div');list.className='equipment-choice-dialog-list';
  const notice=document.createElement('p');notice.className='equipment-choice-dialog-status';notice.setAttribute('role','status');
  const buttons=[...select.options].map(option=>{
    const button=document.createElement('button');button.type='button';button.textContent=option.textContent;
    button.disabled=option.disabled;button.setAttribute('aria-pressed',String(option.value===select.value));
    button.addEventListener('click',()=>{dialog.close();apply(option);});
    list.append(button);return button;
  });
  search.addEventListener('input',()=>{
    const needle=search.value.trim().toLocaleLowerCase();
    for(const button of buttons)button.hidden=!!needle&&!button.textContent.toLocaleLowerCase().includes(needle);
    notice.textContent=buttons.some(button=>!button.hidden)?'':'No matching options.';
  });
  dialog.append(header,search,list,notice);
  dialog.addEventListener('close',()=>{
    dialog.remove();trigger.setAttribute('aria-expanded','false');trigger.focus({preventScroll:true});
  },{once:true});
  document.body.append(dialog);dialog.showModal();trigger.setAttribute('aria-expanded','true');search.focus();
  return true;
}
const liveFilters = document.querySelector('[data-live-filters]');
if(liveFilters?.classList.contains('workshop-master-filters')&&['/effects-guide','/vision-cards','/espers','/equipment','/materia','/cosmetics'].includes(location.pathname)){
  const form=liveFilters, filters=document.createElement('details'), toggle=document.createElement('summary');
  filters.className='workshop-advanced-workspace';toggle.textContent='Filters & sort';filters.append(toggle);
  const quick=document.createElement('div');quick.className='workshop-quick-workspace';
  const allowed={
    '/effects-guide':['q','category'],
    '/vision-cards':['q','element','effect'],
    '/espers':['q','element'],
    '/equipment':['q','category'],
    '/materia':['q','kind','slot'],
    '/cosmetics':['q','art']
  }[location.pathname];
  const fieldOf=node=>node.matches('[name]')?node:node.querySelector('[name]');
  const isQuick=node=>node.hasAttribute('data-equipment-categories')||node.matches('.materia-position-tabs')||(location.pathname==='/vision-cards'&&node.matches('.vc-job-group-filter')&&node.querySelector('input[name="element"]'))||allowed.includes(fieldOf(node)?.name);
  const headingFor=node=>{
    const heading=node.querySelector(':scope > legend,:scope > h2,:scope > h3,:scope > h4');
    const source=node.matches('label')?node:node.querySelector('label');
    const label=source&&[...source.childNodes].find(x=>x.nodeType===3&&x.textContent.trim())?.textContent.trim();
    return heading?.textContent.trim()||node.getAttribute('aria-label')||label||
      (fieldOf(node)?.name||'Options').replaceAll('-',' ');
  };
  const groups=[];
  const collect=node=>{
    if(node.nodeType!==1||node.matches('input[type="hidden"],.workshop-master-filter-head,.workshop-active-filters'))return;
    if(node.matches('.vc-filter-layout,.vc-quick-filters,.vc-main-controls,.workshop-filter-disclosures,.gear-filter-grid,.vc-facet-grid,div.esper-advanced-filters')){
      [...node.children].forEach(collect);node.remove();return;
    }
    if(node.matches('details.gear-filters,details.vc-more-filters,details.esper-advanced-filters')){
      [...node.children].filter(el=>el.tagName!=='SUMMARY').forEach(collect);node.remove();return;
    }
    if(isQuick(node)){quick.append(node);return;}
    if(node.matches('p,small')&&groups.length){groups.at(-1).append(node);return;}
    const section=document.createElement('details');section.className='workshop-catalog-facet';section.dataset.referenceFilterGroup='';
    const label=document.createElement('summary');label.textContent=headingFor(node);
    section.append(label,node);groups.push(section);
  };
  [...form.children].forEach(collect);
  if(location.pathname==='/materia'){
    const nav=quick.querySelector('.materia-position-tabs');
    if(nav){
      const positions=document.createElement('div');positions.className='workshop-stone-positions';
      const label=document.createElement('strong');label.textContent='Stone position';
      nav.before(positions);positions.append(label,nav);
    }
  }
  const head=form.querySelector('.workshop-master-filter-head');
  head.after(quick);
  if(groups.length){
    const grid=document.createElement('div');grid.className='workshop-catalog-facet-groups';
    grid.append(...groups);filters.append(grid);form.append(filters);
  }
}

if (liveFilters && typeof fetch === 'function' && typeof AbortController === 'function') {
  const results = document.querySelector('[data-roster-results]');
  const count = document.querySelector('[data-roster-count]');
  const progress = document.querySelector('[data-results-progress]');
  const error = document.querySelector('[data-filter-error]');
  const clear = liveFilters.querySelector('[data-filter-clear]');
  const submit = liveFilters.querySelector('[data-filter-submit]');
  const unitRoster=liveFilters.hasAttribute('data-unit-filters');
  const rosterMode=unitRoster?liveFilters.elements.namedItem('layout'):null;
  const rosterChoices=rosterMode?[...document.querySelectorAll('[data-roster-layout]')]:[];
  const rosterScope=unitRoster?document.querySelector('[data-roster-scope-switch]'):null;
  const layoutPref='visions-workshop:roster-layout:v1';
  const filtersPref='visions-workshop:roster-filters:v1:'+location.pathname;
  const displayPref=key=>filtersPref+':'+key;
  const readPref=key=>{try{return localStorage.getItem(key);}catch{return null;}};
  const writePref=(key,value)=>{try{localStorage.setItem(key,value);}catch{}};
  const isRosterLayout=value=>value==='vertical'||value==='horizontal';
  const filterLabel=liveFilters.querySelector('[data-roster-filter-label]')||document.querySelector('.horizontal-footer [data-roster-filter-label]');
  const controls = [...liveFilters.querySelectorAll('input[name],select[name]')];
  const categories=[...liveFilters.querySelectorAll('[data-equipment-categories] input[name="category"]')];
  const setCategories=(selection=[])=>{
    const included=new Set(selection);
    for(const box of categories)box.checked=!included.size||included.has(box.value);
  };
  const categoryActions=liveFilters.querySelector('[data-equipment-category-actions]');
  if(categoryActions&&categories.length){
    categoryActions.hidden=false;
    categoryActions.addEventListener('click',event=>{
      const button=event.target.closest('[data-equipment-category-set]');
      if(!button)return;
      setCategories(button.dataset.equipmentCategorySet==='all'?[]:['none']);schedule();
    });
  }
  const vcFitStatus=liveFilters.querySelector('[data-vc-fit-status]');
  const vcFormationKey='visions-workshop:last-party:v1';
  const vcFormation=()=>{
    const raw=readPref(vcFormationKey)||'';
    const stored=new URLSearchParams(raw.length<=16000?raw:'');
    const draftMode=stored.get('mode');
    const mode=draftMode==='quest'?'1':draftMode==='pvp'?'4':['1','2','3','4'].includes(draftMode)?draftMode:null;
    const fields=['unit','p2-unit','p3-unit',...(mode==='1'?['p4-unit','p5-unit']:[])];
    // Older drafts saved the display label, not the canonical unit ID.
    return {mode,units:fields.map(key=>(stored.get(key)||'').trim()).filter(value=>value&&value.length<=260)};
  };
  const advancedSearch=liveFilters.querySelector('[data-roster-advanced-search]');
  const unitFacetPane=liveFilters.querySelector('[data-unit-facet-pane]');
  if(unitFacetPane){
    const wide=window.matchMedia('(min-width:1050px)');
    const syncFacetPane=()=>{
      if(!wide.matches&&unitFacetPane.open&&unitFacetPane.contains(document.activeElement)){
        unitFacetPane.querySelector('summary')?.focus({preventScroll:true});
      }
      unitFacetPane.open=wide.matches;
    };
    syncFacetPane();wide.addEventListener('change',syncFacetPane);
  }
  const rosterChoiceBanks=[];
  const choiceScope=liveFilters.classList.contains('wbel-browser-filters')?liveFilters:(advancedSearch||(unitRoster||liveFilters.hasAttribute('data-reference-filters')?liveFilters:null));
  for(const select of choiceScope?.querySelectorAll('select[name]')??[]){
    const source=select.closest('label');
    if(!source)continue;
    const name=source.firstChild?.textContent.trim()||select.getAttribute('aria-label')||select.name;
    const bank=document.createElement('fieldset');bank.className='roster-choice-bank';bank.dataset.choiceName=select.name;
    const legend=document.createElement('legend');legend.textContent=name;bank.append(legend);
    const options=[...select.options];
    const popupEquipment=select.name!=='upgrade'&&liveFilters.matches('.equipment-catalog [data-reference-filters]')&&
      typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function';
    const long=popupEquipment||options.length>12;
    const masterPanel=liveFilters.classList.contains('workshop-master-filters');
    const catalogCompact=masterPanel&&!liveFilters.closest('.materia-reference');
    const fullUnitChoices=['/units','/custom-units'].includes(liveFilters.getAttribute('action'));
    const guideCategory=location.pathname==='/effects-guide'&&select.name==='category';
    const browseAll=long&&(catalogCompact||fullUnitChoices||guideCategory||Boolean(liveFilters.closest('.esper-browser')));
    if(browseAll)bank.dataset.fullChoiceBank='';
    const compactIdle=long&&!guideCategory&&Boolean(unitRoster||catalogCompact);
    let query=null,browse=null,showIdle=false,currentChip=null;
    const apply=option=>{
      if(select.disabled||option.disabled||select.value===option.value)return;
      select.value=option.value;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    };
    if(popupEquipment){
      bank.classList.add('roster-choice-popup');
      currentChip=document.createElement('span');currentChip.className='equipment-choice-current';
      legend.append(' ',currentChip);
    }
    if(long){
      const label=document.createElement('label');label.textContent='Find '+name.toLowerCase();
      query=document.createElement('input');query.type='search';query.maxLength=80;query.autocomplete='off';
      query.addEventListener('input',event=>{event.stopPropagation();sync();});
      query.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault();});
      label.append(query);bank.append(label);
      if(compactIdle){
        bank.classList.add('roster-choice-compact');
        const head=document.createElement('div');head.className='roster-choice-search-head';
        browse=document.createElement('button');browse.type='button';browse.className='roster-choice-browse';
        browse.setAttribute('aria-label','Browse '+name.toLowerCase()+' options');
        if(popupEquipment){
          browse.textContent='Browse';browse.setAttribute('aria-haspopup','dialog');browse.setAttribute('aria-expanded','false');
          browse.addEventListener('click',()=>openEquipmentFilterPicker(name,select,browse,apply));
          label.textContent='';query.setAttribute('aria-label','Find '+name.toLowerCase());
          query.placeholder='Find '+name.toLowerCase();label.append(query);
          head.append(browse,label);
        }else{
          browse.addEventListener('click',()=>{showIdle=!showIdle;sync();});
          head.append(label);
        }
        bank.append(head);
      }
    }
    const row=document.createElement('div');row.className='roster-choice-buttons';if(browse&&!popupEquipment)row.append(browse);bank.append(row);
    const upgradeRows=select.name==='upgrade'&&liveFilters.matches('.equipment-catalog [data-reference-filters]')?
      ['Upgrade view','Exact upgrade'].map((label,index)=>{
        const group=document.createElement('div');group.className=index?'equipment-upgrade-ranks':'equipment-upgrade-views';
        group.setAttribute('role','group');group.setAttribute('aria-label',label);row.append(group);return group;
      }):null;
    if(browseAll){row.setAttribute('role','group');row.setAttribute('aria-label',name+' choices');row.tabIndex=0;}
    const status=document.createElement('p');status.className='roster-choice-status';status.hidden=!long;bank.append(status);
    const sortPairs=new Map();
    const choices=options.filter(option=>!option.hidden).map(option=>{
      const button=document.createElement('button');button.type='button';button.textContent=option.dataset.sortChip||option.textContent;
      button.setAttribute('aria-label',name+': '+option.textContent);
      button.addEventListener('click',()=>apply(option));
      const pair=option.dataset.sortPair;
      let target=upgradeRows?.[['all','6'].includes(option.value)?0:1]??row;
      if(pair){
        if(!sortPairs.has(pair)){
          const group=document.createElement('div');group.className='roster-sort-pair';
          group.setAttribute('role','group');group.setAttribute('aria-label',pair+' sort');
          row.append(group);sortPairs.set(pair,group);
        }
        target=sortPairs.get(pair);
      }
      target.append(button);return {option,button};
    });
    function sync(){
      bank.hidden=source.hidden||select.disabled;
      const needle=query?.value.trim().toLocaleLowerCase()||'';
      if(browse&&!popupEquipment){
        browse.setAttribute('aria-expanded',String(showIdle));
        browse.textContent=showIdle?'Less':'Browse';
      }
      if(currentChip)currentChip.textContent=select.selectedOptions[0]?.textContent??'';
      if(popupEquipment)row.hidden=!needle;
      status.hidden=!long||Boolean(compactIdle&&!needle&&!showIdle);
      let shown=0, total=0;
      for(const [idx,{option,button}] of choices.entries()){
        const active=option.value===select.value;
        const match=!needle||option.textContent.toLocaleLowerCase().includes(needle);
        if(match)total++;
        button.hidden=Boolean(upgradeRows&&option.value==='0')||(popupEquipment?(!needle||!match):Boolean(long&&!active&&!(fullUnitChoices&&option.value==='')&&(!match||(!needle&&((compactIdle&&!showIdle)||(!browseAll&&idx>=6))))));
        if(!button.hidden)shown++;
        button.disabled=option.disabled;
        button.setAttribute('aria-pressed',String(active));
      }
      if(long)status.textContent=needle?(total?'Matching options: '+total:'No matching options. The selected value stays visible.'):
        browseAll?choices.length+' options. Scroll or search.':shown+' of '+choices.length+' options shown. Type to search all.';
    }
    source.classList.add('roster-native-select-fallback');
    source.after(bank);rosterChoiceBanks.push({name:select.name,sync});sync();
  }
  const masterFilterHead=liveFilters.querySelector('[data-catalog-filter-head]');
  const activeFilters=masterFilterHead?workshopActiveFilterStrip(masterFilterHead):unitFacetPane?workshopActiveFilterStrip(unitFacetPane,'before'):advancedSearch?workshopActiveFilterStrip(advancedSearch,'before'):workshopActiveFilterStrip(liveFilters);
  let timer, pending, revision = 0;
  let applied = getParams().toString();
  const paramsForLocation = () => new URL(location.href).searchParams;
  function getParams() {
    const params = new URLSearchParams();
    for (const control of controls) {
      if(control.disabled||(['checkbox','radio'].includes(control.type)&&!control.checked))continue;
      const value = control.value.trim();
      if (value && value !== control.dataset.filterDefault){
        if(control.type==='checkbox')params.append(control.name,value);
        else params.set(control.name,value);
      }
    }
    if(categories.length){
      const selected=categories.filter(box=>box.checked).length;
      if(selected===categories.length)params.delete('category');
      else if(selected===0)params.set('category','none');
    }
    return params;
  }
  const filterURL = params => {
    const url = new URL(liveFilters.action);
    url.search = params.toString();
    return url;
  };
  const referencePath=new URL(liveFilters.action,location.href).pathname;
  const pageFilterMemory=workshopLocalFilterMemory(referencePath,'catalog');
  const rememberable=controls.filter(control=>!['hidden','submit','button'].includes(control.type)&&
    !['page','layout','tab','view','compare','vc-unit','vc-mode'].includes(control.name));
  const savedFilterQuery=params=>{
    const keys=new Set(rememberable.map(control=>control.name));
    return new URLSearchParams([...params].filter(([key])=>keys.has(key))).toString();
  };
  const pageFilterTitle=liveFilters.closest('.canvas')?.querySelector('.workshop-reference-heading > .hero-inner,.roster-browser .client-titlebar,.listing > .hero .hero-inner');
  const masterFilterMeta=liveFilters.querySelector('[data-catalog-filter-meta]');
  const unitToolbarMemory=liveFilters.querySelector('[data-unit-toolbar-memory]');
  const equipmentMemory=referencePath==='/equipment'?liveFilters.parentElement?.querySelector('[data-equipment-filter-footer]'):null;
  if(pageFilterTitle&&!unitToolbarMemory&&!equipmentMemory)pageFilterTitle.classList.add('workshop-page-filter-title');
  workshopMountFilterMemory(equipmentMemory||unitToolbarMemory||pageFilterTitle||masterFilterMeta||liveFilters,pageFilterMemory,
    {where:equipmentMemory||unitToolbarMemory||pageFilterTitle?'append':masterFilterMeta?'prepend':'before',
      label:'Remember filters',current:()=>savedFilterQuery(getParams())});
  // Keep Equipment and Cards continuous with JS; ordinary links remain a
  // usable no-script / no-observer fallback. History stays on the filter URL.
  const autoCatalog=['/equipment','/vision-cards'].includes(referencePath);
  let catalogObserver, catalogLoading=null, catalogGeneration=0;
  function observeCatalogTail(){
    if(!autoCatalog)return;
    catalogObserver?.disconnect();
    const more=results.querySelector('[data-catalog-more]');
    if(!more)return;
    const nav=more.closest('.catalog-pagination');
    if(typeof IntersectionObserver==='function'){
      for(const el of nav.children)if(el!==more)el.hidden=true;
      more.classList.add('catalog-more-fallback');
      more.dataset.continuous='';
      catalogObserver=new IntersectionObserver(entries=>{
        if(entries.some(entry=>entry.isIntersecting))appendCatalogRecords(more,false);
      },{rootMargin:'500px'});
      catalogObserver.observe(nav);
    }
  }
  async function appendCatalogRecords(link,explicit){
    if(catalogLoading||!link.isConnected)return;
    const nav=link.closest('.catalog-pagination'), generation=catalogGeneration;
    const request=new AbortController();catalogLoading=request;catalogObserver?.disconnect();
    nav.setAttribute('aria-busy','true');
    try{
      const url=new URL(link.href);url.searchParams.set('view','results');
      const team=vcFitStatus&&url.searchParams.get('vc-fit')==='team'?vcFormation():null;
      if(team){
        if(team.mode)url.searchParams.set('vc-mode',team.mode);
        for(const id of team.units)url.searchParams.append('vc-unit',id);
      }
      const response=await fetch(url,{signal:request.signal,headers:{Accept:'application/json'}});
      if(!response.ok)throw Error('Catalog unavailable');
      const {html,summary}=await response.json();
      if(generation!==catalogGeneration||!link.isConnected)return;
      if(typeof html!=='string'||typeof summary!=='string')throw Error('Invalid catalog response');
      const template=document.createElement('template');template.innerHTML=html;
      for(const decoration of template.content.querySelectorAll('.equipment-coverage,.vc-rarity-jump,[data-workshop-data-viz]'))decoration.remove();
      const first=template.content.querySelector('.catalog-compare-row a');
      // Keep repeated category titles as useful context, but never repeat IDs.
      for(const region of template.content.querySelectorAll('[id]'))if(document.getElementById(region.id))region.removeAttribute('id');
      const restoreFocus=explicit||document.activeElement===link;
      nav.replaceWith(template.content);
      // A load-more click carries keyboard focus to the first new record.
      if(restoreFocus)first?.focus({preventScroll:true});
      count.textContent=summary.replace(/ · Showing \d+–(\d+)$/,' · Loaded through $1');
      observeCatalogTail();
    }catch(error){
      if(error.name==='AbortError'||generation!==catalogGeneration)return;
      link.textContent='Retry loading more results';link.classList.remove('catalog-more-fallback');
      count.textContent='More results could not load. Use the retry link.';
    }finally{
      nav.removeAttribute('aria-busy');
      if(catalogLoading===request)catalogLoading=null;
    }
  }
  if(autoCatalog)observeCatalogTail();
  const current=new URL(location.href);
  const next=new URL(current);
  if(!current.search && pageFilterMemory.enabled()){
    for(const [key,value] of new URLSearchParams(savedFilterQuery(new URLSearchParams(pageFilterMemory.load()))))
      next.searchParams.append(key,value);
  }
  if(rosterMode){
    const explicit=current.searchParams.get('layout');
    const saved=readPref(layoutPref);
    const desired=isRosterLayout(explicit)?explicit:isRosterLayout(saved)?saved:rosterMode.value;
    if(desired!==rosterMode.value || next.search!==current.search)next.searchParams.set('layout',desired);
    writePref(layoutPref,desired);
  }
  if(next.search!==current.search)location.replace(next);
  else if(current.search)pageFilterMemory.save(savedFilterQuery(getParams()));
  const quickFilters = [...liveFilters.querySelectorAll('[data-filter-key]')];
  const jobToggle=liveFilters.matches('form[action="/units"][data-unit-filters]')?null:liveFilters.querySelector('[data-roster-job-toggle]');
  const jobRow=jobToggle?.closest('.roster-job-row');
  const jobValue=jobToggle?.querySelector('[data-roster-job-value]');
  const compactJobs=jobToggle&&window.matchMedia('(max-width:600px)');
  const setJobsExpanded=expanded=>{
    jobRow?.toggleAttribute('data-job-collapsed',!expanded);
    jobToggle?.setAttribute('aria-expanded',String(expanded));
  };
  if(jobToggle){
    const syncJobsLayout=()=>{
      if(compactJobs.matches&&jobRow.contains(document.activeElement)&&document.activeElement!==jobToggle){
        jobToggle.hidden=false;jobToggle.focus({preventScroll:true});
      }
      jobToggle.hidden=!compactJobs.matches;
      setJobsExpanded(!compactJobs.matches || readPref(displayPref('job-groups'))!=='closed');
    };
    syncJobsLayout();
    compactJobs.addEventListener('change',syncJobsLayout);
    jobToggle.addEventListener('click',()=>{
      const expanded=jobToggle.getAttribute('aria-expanded')!=='true';
      setJobsExpanded(expanded);
      if(rosterMode)writePref(displayPref('job-groups'),expanded?'open':'closed');
    });
    jobRow.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&compactJobs.matches&&jobToggle.getAttribute('aria-expanded')==='true'){
        event.preventDefault();event.stopPropagation();setJobsExpanded(false);jobToggle.focus();
      }
    });
  }
  const rosterJobGroups=value=>String(value||'').split(',').filter(Boolean);
  const toggleRosterJobGroup=(current,value)=>!value?'':current.includes(value)?
    current.filter(item=>item!==value).join(','):[...current,value].join(',');
  function syncQuickFilters(params) {
    if(rosterScope){
      const destination=new URL(rosterScope.href);
      const next=new URLSearchParams(params); next.delete('relation'); next.delete('page');
      if(rosterMode)next.set('layout',rosterMode.value);
      destination.search=next;
      rosterScope.href=destination;
    }
    for(const link of rosterChoices){
      const next=new URLSearchParams(params);
      next.set('layout',link.dataset.rosterLayout);
      link.href=filterURL(next);
    }
    const selectedJobs=rosterJobGroups(params.get('jobGroup'));
    if(jobValue)jobValue.textContent=selectedJobs.length>1?selectedJobs.length+' selected':selectedJobs[0]||'All';
    for(const button of quickFilters) {
      const {filterKey,filterValue}=button.dataset;
      const multi=unitRoster&&filterKey==='jobGroup';
      const active=multi?(filterValue?selectedJobs.includes(filterValue):!selectedJobs.length):(params.get(filterKey)||'')===filterValue;
      if(active)button.setAttribute('aria-current','true');
      else button.removeAttribute('aria-current');
      const next=new URLSearchParams(params);
      const toggled=multi?toggleRosterJobGroup(selectedJobs,filterValue):filterValue&&(!unitRoster||!active)?filterValue:'';
      if(toggled)next.set(filterKey,toggled);else next.delete(filterKey);
      button.href=filterURL(next);
    }
  }
  const defaultFor=control=>control.dataset.filterDefault??(control.tagName==='SELECT'?control.options[0]?.value||'':'');
  const clearControl=control=>categories.includes(control)?(control.checked=true):workshopResetFilter(control,controls,defaultFor);
  function renderActiveFilters(){
    for(const field of liveFilters.querySelectorAll('[data-workshop-stat-rule]'))workshopSyncStatRule(field);
    for(const bank of rosterChoiceBanks)bank.sync();
    const active=workshopAppliedFilters(controls,{defaultValue:defaultFor,skip:['tab','layout','page',...(unitRoster?['jobGroup']:[]),...(categories.length?['category','category-mode']:[])],
      labelFor:(control,value)=>{
        const shortcut=quickFilters.find(button=>button.dataset.filterKey===control.name&&button.dataset.filterValue===value);
        return shortcut?.getAttribute('aria-label')||shortcut?.textContent.trim();
      },remove:()=>schedule()});
    const categoryCount=categories.filter(box=>box.checked).length;
    if(categories.length&&categoryCount!==categories.length)active.push({
      id:'equipment-category-selection',label:categoryCount?'Categories: '+categoryCount+' selected':'No categories selected',
      remove:()=>{setCategories();schedule();}
    });
    const jobField=unitRoster?liveFilters.elements.namedItem('jobGroup'):null;
    for(const choice of rosterJobGroups(jobField?.value))active.push({
      id:'jobGroup:'+choice,label:choice,remove:()=>{
        jobField.value=toggleRosterJobGroup(rosterJobGroups(jobField.value),choice);schedule();
      }
    });
    workshopPaintFilterStrip(activeFilters,active,liveFilters.elements.namedItem('q')||clear);
  }
  liveFilters.addEventListener('click',event=>{
    const button=event.target.closest('[data-filter-key]');
    if(!button||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const field=liveFilters.elements[button.dataset.filterKey];
    if(!field)return;
    event.preventDefault();
    field.value=unitRoster&&button.dataset.filterKey==='jobGroup'?toggleRosterJobGroup(rosterJobGroups(field.value),button.dataset.filterValue):
      unitRoster&&field.value===button.dataset.filterValue?'':button.dataset.filterValue;
    schedule();
  });
  const rosterVisual=unitRoster?document.querySelector('[data-roster-visual]'):null;
  const catalogVisual=!unitRoster&&liveFilters.hasAttribute('data-reference-filters')?results:null;
  function buildRosterSpreadRail(focusKey=''){
    const host=rosterVisual||catalogVisual;
    if(!host)return;
    const all=[...host.querySelectorAll(':scope > details[data-spread-panel]')];
    if(!all.length)return;
    const rail=document.createElement('div');rail.className='roster-spread-rail';
    rail.setAttribute('role','group');rail.setAttribute('aria-label',unitRoster?'Roster spreads':'Catalog spreads');
    // Browser Tab scrolling can leave the focused label behind the edge of this rail.
    rail.addEventListener('focusin',({target})=>{
      if(!target.matches('.roster-spread-toggle'))return;
      requestAnimationFrame(()=>{
        if(document.activeElement!==target||!rail.isConnected||rail.scrollWidth<=rail.clientWidth)return;
        const track=rail.getBoundingClientRect(), item=target.getBoundingClientRect();
        const left=track.left+rail.clientLeft, right=left+rail.clientWidth;
        if(item.right>right)rail.scrollLeft+=Math.ceil(item.right-right);
        else if(item.left<left)rail.scrollLeft-=Math.ceil(left-item.left);
      });
    });
    let restore=null;
    for(const [i,panel] of all.entries()){
      const summary=panel.querySelector(':scope > summary');
      if(!summary)continue;
      panel.id='roster-spread-panel-'+i;
      const button=document.createElement('button');
      button.type='button';button.className='button client-enamel roster-spread-toggle';
      button.textContent=summary.textContent;button.dataset.rosterSpreadToggle=panel.dataset.spreadPanel;
      button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-expanded',String(panel.open));
      panel.setAttribute('aria-label',summary.textContent);
      button.addEventListener('click',()=>{panel.open=!panel.open;button.setAttribute('aria-expanded',String(panel.open));});
      rail.append(button);
      if(focusKey===panel.dataset.spreadPanel)restore=button;
    }
    host.classList.add('roster-spread-enhanced');host.prepend(rail);
    if(restore)restore.focus({preventScroll:true});
    else if(focusKey)liveFilters.elements.namedItem('q')?.focus({preventScroll:true});
  }
  buildRosterSpreadRail();
  const spreadPanels=()=>[...[rosterVisual,results].filter(Boolean)].flatMap(root=>[...root.querySelectorAll('[data-spread-panel]')]);
  const spreadButton=target=>target?.closest?.('[data-spread-filter]');
  const isSpreadControl=button=>button&&[rosterVisual,results].some(root=>root?.contains(button));
  // Interact with the real form controls so focus, chips, counts and URL keep
  // using the normal single debounced search, not a second chart request.
  document.addEventListener('click',event=>{
    const button=spreadButton(event.target);
    if(!isSpreadControl(button)||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const {spreadFilter:key,spreadValue:value}=button.dataset;
    if(key==='category'&&categories.some(box=>box.value===value)){
      event.preventDefault();
      const indexed=categories.filter(box=>box.checked);
      setCategories(indexed.length===1&&indexed[0].value===value?[]:[value]);schedule();return;
    }
    const control=controls.find(field=>field.name===key);
    if(!control||control.disabled||!value||!['select-one','hidden'].includes(control.type)||
      control.type==='select-one'&&![...control.options].some(option=>option.value===value))return;
    event.preventDefault();
    control.value=unitRoster&&key==='jobGroup'?toggleRosterJobGroup(rosterJobGroups(control.value),value):control.value===value?'':value;
    schedule();
  });
  document.addEventListener('keydown',event=>{
    const button=spreadButton(event.target);
    if(event.key!==' '||!isSpreadControl(button))return;
    event.preventDefault();
    if(!event.repeat)button.click();
  });
  const recoveryFacets=new Map([['kit-family','Kit effects'],['kit-role','Role'],['rarity','Rarity'],['element','Element'],['relation','Relation'],['cost','Cost'],['can-equip','Can equip']]);
  const referenceRecovery=new Map([['rarity','Rarity'],['element','Element'],['category','Category'],['effect','Effect'],['evocation','Evocation'],['job','Job']]);
  const recoverableCatalog=catalogVisual&&['/equipment','/vision-cards','/espers'].includes(filterURL(new URLSearchParams()).pathname);
  let filterRecovery;
  function clearFilterRecovery(){
    filterRecovery?.abort();filterRecovery=null;
    results.querySelector('[data-roster-relax]')?.remove();
  }
  async function suggestRosterRelaxation(params,requestRevision,total){
    if((!unitRoster&&!recoverableCatalog)||total!==0||requestRevision!==revision)return;
    const candidates=[...(unitRoster?recoveryFacets:referenceRecovery)].filter(([key])=>!(key==='category'&&categories.length)&&params.has(key)&&
      controls.some(field=>field.name===key&&!field.disabled&&!field.hasAttribute('data-filter-retain'))).slice(0,3);
    if(!candidates.length)return;
    const controller=new AbortController();filterRecovery=controller;
    const probe=async ([key,label])=>{
      const subset=new URLSearchParams(params);subset.delete(key);subset.delete('page');
      const url=filterURL(subset);url.searchParams.set('view','results');
      if(vcFitStatus&&params.get('vc-fit')==='team'){
        const team=vcFormation();
        if(team?.mode)url.searchParams.set('vc-mode',team.mode);
        for(const id of (team?.units??[]))url.searchParams.append('vc-unit',id);
      }
      const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});
      if(!response.ok)return null;
      const data=await response.json();
      return Number.isInteger(data.total)&&data.total>0?{key,label,count:data.total}:null;
    };
    try{
      const options=(await Promise.all(candidates.map(candidate=>probe(candidate).catch(()=>null))))
        .filter(Boolean).sort((a,b)=>a.count-b.count);
      if(filterRecovery!==controller||requestRevision!==revision||!options.length)return;
      const {key,label,count}=options[0];
      const tip=document.createElement('p');tip.dataset.rosterRelax='';
      const apply=document.createElement('button');apply.className='button client-enamel';apply.type='button';
      apply.textContent='Remove '+label+' filter · '+count+' '+(count===1?'match':'matches');
      apply.addEventListener('click',()=>{
        if(filterRecovery!==controller||requestRevision!==revision)return;
        controls.filter(field=>field.name===key).forEach(clearControl);
        liveFilters.elements.namedItem('q')?.focus();schedule();
      });
      tip.append(apply);results.prepend(tip);
    }catch{} // Recoveries are advisory; never replace a valid empty result.
  }
  const refresh = async (params, requestRevision) => {
    if (requestRevision !== revision) return;
    const team=vcFitStatus&&params.get('vc-fit')==='team'?vcFormation():null;
    const key = params.toString()+(team?'\n'+JSON.stringify(team):'');
    if (key === applied) return;
    const url = filterURL(params);
    url.searchParams.set('view','results');
    if(autoCatalog)for(const id of paramsForLocation().getAll('compare').slice(0,3))url.searchParams.append('compare',id);
    if(team){
      if(team.mode)url.searchParams.set('vc-mode',team.mode);
      for(const id of team.units)url.searchParams.append('vc-unit',id);
    }
    const request = new AbortController();
    pending = request;
    results.setAttribute('aria-busy','true');
    if(progress)progress.hidden=false;
    try {
      const response = await fetch(url,{signal:request.signal,headers:{Accept:'application/json'}});
      if (!response.ok) throw Error('Filter request failed');
      const payload = await response.json();
      if (requestRevision !== revision) return;
      if (typeof payload.html !== 'string' || typeof payload.summary !== 'string') throw Error('Invalid filter result');
      catalogGeneration++;catalogLoading?.abort();catalogLoading=null;
      const openPanels=new Set(spreadPanels().filter(el=>el.open).map(el=>el.dataset.spreadPanel));
      const focused=document.activeElement, panel=focused?.closest?.('[data-spread-panel]');
      const focusToggle=focused?.dataset?.rosterSpreadToggle;
      const focusKey=panel&&[rosterVisual,results].some(root=>root?.contains(panel))?
        {panel:panel.dataset.spreadPanel,filter:focused.dataset.spreadFilter,value:focused.dataset.spreadValue}:null;
      if(rosterVisual&&typeof payload.visual==='string')rosterVisual.innerHTML=payload.visual;
      results.innerHTML = payload.html;
      const nativeCompareMount=unitRoster&&document.querySelector('[data-native-compare-mount]');
      if(nativeCompareMount&&typeof payload.nativeComparison==='string')nativeCompareMount.innerHTML=payload.nativeComparison;
      for(const el of spreadPanels()){
        el.open=openPanels.has(el.dataset.spreadPanel);
        if(focusKey?.panel!==el.dataset.spreadPanel)continue;
        const exact=[...el.querySelectorAll('[data-spread-filter]')].find(button=>
          button.dataset.spreadFilter===focusKey.filter&&button.dataset.spreadValue===focusKey.value);
        (exact||el.querySelector('summary'))?.focus({preventScroll:true});
      }
      if(catalogVisual||rosterVisual&&typeof payload.visual==='string')buildRosterSpreadRail(focusToggle||'');
      if(focused?.hasAttribute?.('data-roster-relation-link'))
        (rosterChoiceBanks.some(bank=>bank.name==='relation')?liveFilters.elements.namedItem('q'):liveFilters.elements.namedItem('relation'))?.focus({preventScroll:true});
      if(focusKey&&!spreadPanels().some(el=>el.dataset.spreadPanel===focusKey.panel))
        liveFilters.elements.namedItem('q')?.focus({preventScroll:true});
      observeCatalogTail();
      count.textContent = payload.summary;
      if(vcFitStatus&&typeof payload.fitLabel==='string')vcFitStatus.textContent=payload.fitLabel;
      if (filterLabel && typeof payload.filterLabel==='string') filterLabel.textContent=payload.filterLabel;
      applied = key;
      const destination=filterURL(params);
      if(['/equipment','/vision-cards','/espers'].includes(destination.pathname))
        for(const id of paramsForLocation().getAll('compare').slice(0,3))destination.searchParams.append('compare',id);
      // Keep a jump link if its category or effect survived filtering.
      try{
        const anchor=decodeURIComponent(location.hash.slice(1));
        if(anchor&&results.contains(document.getElementById(anchor)))destination.hash=location.hash;
      }catch{}
      history.replaceState(history.state,'',destination);
      pageFilterMemory.save(savedFilterQuery(params));
      void suggestRosterRelaxation(params,requestRevision,payload.total);
    } catch (err) {
      if (requestRevision === revision && err.name !== 'AbortError') {
        error.textContent = 'Couldn’t update the results. The previous results are still shown. Submit the form to retry.';
        error.hidden = false;
        submit.hidden = false;
      }
    } finally {
      if (pending === request) { pending = undefined; results.removeAttribute('aria-busy'); if(progress)progress.hidden=true; }
    }
  };
  function syncRosterJobSlot(){
    const label=liveFilters.querySelector('[data-roster-job-slot]');
    const job=liveFilters.elements.namedItem('exact-job'),slot=liveFilters.elements.namedItem('job-slot');
    if(!label||!job||!slot)return;
    label.hidden=slot.disabled=!job.value;
    if(slot.disabled)slot.value='';
  }
  const schedule = (delay=0,page='') => {
    if(unitRoster)syncRosterJobSlot();
    const minimum=liveFilters.elements.namedItem('min');
    if(minimum?.hasAttribute('data-stat-minimum'))minimum.disabled=!liveFilters.elements.namedItem('stat')?.value;
    clearTimeout(timer);
    const requestRevision = ++revision;
    pending?.abort();clearFilterRecovery();
    const params = getParams();
    if(/^\d{1,5}$/.test(page)&&Number(page)>1)params.set('page',page);
    syncQuickFilters(params);
    renderActiveFilters();
    clear.hidden = ![...params.keys()].some(key=>key!=='tab'&&key!=='layout') && !liveFilters.hasAttribute('data-reference-filters');
    submit.hidden = true;
    error.hidden = true;
    if (delay) timer = setTimeout(()=>refresh(params,requestRevision),delay);
    else refresh(params,requestRevision);
  };
  submit.hidden = true;
  if(unitRoster)syncRosterJobSlot();
  syncQuickFilters(getParams());
  renderActiveFilters();
  if((unitRoster||recoverableCatalog)&&/^0(?:\s|$)/.test(count.textContent.trim()))
    void suggestRosterRelaxation(getParams(),revision,0);
  const extraFilters=unitRoster?liveFilters.querySelector('.roster-more-filters'):null;
  if(rosterMode&&extraFilters){
    if(!extraFilters.open&&readPref(displayPref('more-filters'))==='open')extraFilters.open=true;
    extraFilters.addEventListener('toggle',()=>writePref(displayPref('more-filters'),extraFilters.open?'open':'closed'));
  }
  extraFilters?.addEventListener('keydown' ,event=>{
    if(event.key==='Escape'&&extraFilters.open){
      event.stopPropagation();
      extraFilters.open=false;extraFilters.querySelector('summary')?.focus();
    }
  });
  liveFilters.addEventListener('input',event=>{
    if (event.target.matches('input[type=search],input[type=number],input[type=text]') && !event.isComposing) schedule(170);
  });
  liveFilters.addEventListener('compositionend',event=>{if(event.target.matches('input[type=search],input[type=text]'))schedule(170);});
  liveFilters.addEventListener('change',event=>{
    if (event.target.matches('select,input[type=number],input[type=checkbox],input[type=radio]')) schedule();
  });
  liveFilters.addEventListener('submit',event=>{
    // If the live request failed, allow the fallback GET to work normally.
    if (!error.hidden) return;
    event.preventDefault();
    schedule();
  });
  const resetFilters=event=>{
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    for (const control of controls) if(!control.hasAttribute('data-filter-retain'))clearControl(control);
    liveFilters.elements.namedItem('q')?.focus();
    schedule();
  };
  clear.addEventListener('click',resetFilters);
  if(vcFitStatus&&getParams().get('vc-fit')==='team'){applied='';schedule(0,paramsForLocation().get('page')||'');}
  if(vcFitStatus){
    const refreshTeamFit=()=>{if(getParams().get('vc-fit')==='team')schedule();};
    window.addEventListener('storage',event=>{if(event.key===vcFormationKey||event.key===null)refreshTeamFit();});
    window.addEventListener('pageshow',event=>{if(event.persisted)refreshTeamFit();});
  }
  results.addEventListener('click',event=>{
    const more=event.target.closest('[data-catalog-more]');
    if(more&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
      event.preventDefault();appendCatalogRecords(more,true);return;
    }
    if(event.target.closest('[data-result-filter-clear]'))resetFilters(event);
  });
  window.addEventListener('popstate',()=>{
    const params = paramsForLocation();
    for (const control of controls) {
      if(control===rosterMode||categories.includes(control))continue;
      if(control.type==='checkbox')control.checked=params.getAll(control.name).some(value=>value.split(',').map(x=>x.trim()).includes(control.value));
      else if(control.type==='radio')control.checked=control.value===(params.get(control.name)??control.dataset.filterDefault);
      else control.value=params.get(control.name)??defaultFor(control);
    }
    setCategories(params.getAll('category'));
    schedule(0,params.get('page')||'');
  });
}

function renderEsperBoardEditor(data,editorBody,initialStage,initialNodes,onChange,partyMode=false,allocationEndpoint=null) {
    const create=(name,text,cls)=>{
      const el=document.createElement(name);
      if(text)el.textContent=text;
      if(cls)el.className=cls;
      return el;
    };
    let stage=data.budgets[Number(initialStage)-1]?Number(initialStage):data.budgets.length;
    let selected=new Set(initialNodes.map(Number));
    const nodes=new Map(data.nodes.map(node=>[node.id,node]));
    const history=[];
    let view='board',query='';
    const pathTargets=['',''],allocations=[null,null];let compareOpen=false;
    const remember=()=>{history.push({stage,selected:[...selected]});if(history.length>24)history.shift();};
    const spentOf=ids=>[...ids].reduce((sum,id)=>sum+(nodes.get(id)?.sp||0),0);
    const stageNodes=(ids,at)=>{
      const allowed=new Set([...ids].filter(id=>nodes.has(id)&&nodes.get(id).awake<=at));
      const connected=reachable(allowed);
      return new Set([...allowed].filter(id=>connected.has(id)));
    };
    function reachable(ids) {
      const seen=new Set([0]);let changed=true;
      while(changed) {
        changed=false;
        for(const [a,b] of data.edges) {
          if(seen.has(a)&&ids.has(b)&&!seen.has(b)){seen.add(b);changed=true;}
          if(seen.has(b)&&ids.has(a)&&!seen.has(a)){seen.add(a);changed=true;}
        }
      }
      return seen;
    }
    function refresh(){onChange(stage,[...selected].sort((a,b)=>a-b),spentOf(selected)<=data.budgets[stage-1].sp);}
    if(partyMode)selected=stageNodes(selected,stage);
    const draw=(lastFocus,message='')=>{
      editorBody.replaceChildren();
      const controls=create('div',null,'board-controls');
      const label=create('label','Awakening ');
      const select=create('select');
      for(const b of data.budgets){
        const opt=create('option',b.stage+'★ · Lv. '+b.level);opt.value=b.stage;select.append(opt);
      }
      select.value=stage;label.append(select);controls.append(label);
      const budget=data.budgets[stage-1].sp;
      const spent=spentOf(selected);
      controls.append(create('strong',spent+' / '+budget+' SP'+(partyMode?' · '+(spent<=budget?(budget-spent)+' remaining':(spent-budget)+' over budget'):'')));
      if(partyMode){
        const toggle=create('button',view==='board'?'List view':'Board view','button client-enamel');
        toggle.type='button';toggle.addEventListener('click',()=>{view=view==='board'?'list':'board';draw('view');});controls.append(toggle);
        const undo=create('button','Undo','button client-enamel');
        undo.type='button';undo.disabled=!history.length;undo.addEventListener('click',()=>{
          const before=history.pop();stage=before.stage;selected=new Set(before.selected);draw('undo','Last board change undone.');refresh();
        });controls.append(undo);
        toggle.dataset.boardView='';undo.dataset.boardUndo='';
      }
      const reset=create('button','Reset Board','button client-enamel');
      reset.type='button';reset.disabled=!selected.size;controls.append(reset);
      const graph=create('div',null,'esper-board-grid');
      const tip=create('p','Select any node to unlock its whole path. Select an unlocked node to refund it and any disconnected nodes.','stat-loadout-note');
      tip.setAttribute('aria-live','polite');
      if(message)tip.textContent=message;
      const metric=(point)=>{
        const [q,r]=point;
        return [50+10.8*(q+r/2),50+10.8*(Math.sqrt(3)/2)*r];
      };
      const svgNS='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
      for(const [a,b] of data.edges) {
        const line=document.createElementNS(svgNS,'line');
        const [x1,y1]=metric(nodes.get(a)?.position||[0,0]),[x2,y2]=metric(nodes.get(b)?.position||[0,0]);
        for(const [key,v] of Object.entries({x1,y1,x2,y2}))line.setAttribute(key,v);
        if((a===0||selected.has(a))&&(b===0||selected.has(b)))line.classList.add('chosen');
        svg.append(line);
      }
      graph.append(svg);
      const center=create('span',data.name,'board-origin');center.style.left='50%';center.style.top='50%';graph.append(center);
      const buttons=new Map();
      for(const n of data.nodes){
        const [x,y]=metric(n.position);
        const unlocked=selected.has(n.id);
        const plan=unlocked?null:planEsperPath(data,selected,stage,n.id);
        const b=create('button',null,'board-node');b.type='button';b.style.left=x+'%';b.style.top=y+'%';
        const caption=esperTileCaption(n.label);
        b.append(create('span',caption,'board-node-label'+(caption.length>22?' compact':'')));
        const cost=plan?.cost!=null?' · '+plan.cost+' SP for '+(plan.added.length>1?'full path':'this node'):' · '+n.sp+' SP';
        b.title=n.label+cost+(plan?.reason?' · '+plan.reason:'');
        b.setAttribute('aria-label',(partyMode?'':'Node '+n.id+' · ')+b.title);
        b.setAttribute('aria-pressed',String(unlocked));
        if(plan&&!plan.available)b.setAttribute('aria-disabled','true');
        b.addEventListener('focus',()=>{tip.textContent=b.title;});
        b.addEventListener('click',()=>{
          if(!unlocked&&!plan.available){tip.textContent=b.title;return;}
          if(partyMode)remember();
          const count=selected.size,oldSpent=spentOf(selected);
          if(unlocked){selected.delete(n.id);const seen=reachable(selected);selected=new Set([...selected].filter(id=>seen.has(id)));}
          else for(const id of plan.added)selected.add(id);
          const detail=unlocked?'Refunded '+(count-selected.size)+' node(s) and '+(oldSpent-spentOf(selected))+' SP.':
            'Unlocked '+plan.added.length+' node(s) for '+plan.cost+' SP.';
          draw(n.id,detail);refresh();
        });
        buttons.set(n.id,b);graph.append(b);
      }
      select.addEventListener('change',()=>{
        const next=Number(select.value);
        let note='';
        if(partyMode){
          remember();
          const before=selected.size;
          selected=stageNodes(selected,next);
          note=selected.size<before?'Refunded '+(before-selected.size)+' node(s) unavailable at this awakening.':'Kept your purchased nodes.';
        }else selected.clear();
        stage=next;draw('stage',note);refresh();
      });
      reset.addEventListener('click',()=>{if(partyMode)remember();selected.clear();draw('stage','Board cleared.');refresh();});
      const scroll=create('div',null,'esper-board-scroll');
      const searching=create('div',null,'board-controls board-search');
      const searchLabel=create('label','Find a node ');
      const search=create('input');search.type='search';search.placeholder='e.g. Accuracy or Dark Attack';
      search.maxLength=80;search.value=query;search.dataset.esperNodeSearch='';
      const count=create('small');count.setAttribute('role','status');
      searchLabel.append(search);searching.append(searchLabel,count);
      const listView=partyMode&&view==='list';
      if(listView){
        const list=create('div',null,'party-board-node-list');
        for(const [id,b] of buttons){
          b.className='button client-enamel';b.removeAttribute('style');
          b.textContent=b.title+(selected.has(id)?' · Purchased':'');
        }
        for(const b of buttons.values())list.append(b);
        scroll.append(list);
      }else scroll.append(graph);
      const filter=()=>{
        query=search.value;
        const words=lookupText(query).split(' ').filter(Boolean);
        let hits=0;
        for(const [id,b] of buttons){
          const {label,sp,awake}=nodes.get(id);
          const text=lookupText(label+' '+esperTileCaption(label)+' '+sp+' SP Awakening '+awake);
          const match=words.every(word=>text.includes(word));
          if(listView)b.hidden=!match;
          else if(words.length&&match)b.dataset.esperNodeMatch='';
          else delete b.dataset.esperNodeMatch;
          if(match)hits++;
        }
        count.textContent=words.length?(hits?hits+(hits===1?' matching node':' matching nodes'):'No matching nodes'):'';
      };
      search.addEventListener('input',filter);filter();
      tip.dataset.boardTip='';
      editorBody.append(controls,searching,scroll,tip);
      if(partyMode){
        const section=create('details',null,'stat-bonus-layer esper-route-compare');
        section.dataset.esperRouteCompare='';section.open=compareOpen;
        section.addEventListener('toggle',()=>{compareOpen=section.open;});
        section.append(create('summary','Compare two board paths'));
        section.append(create('p','Both paths start from the current '+stage+'★ draft. Neither purchases nodes or changes your build.','stat-loadout-note'));
        const choices=create('div',null,'board-controls');
        const result=create('div',null,'esper-route-results');result.setAttribute('aria-live','polite');
        const render=()=>{
          result.replaceChildren();
          for(const [i,target] of pathTargets.entries()){
            if(!target)continue;
            const box=create('article',null,'esper-route-result');
            const option=esperComparisonRoute(data,selected,stage,Number(target));
            box.append(create('h4','Path '+(i?'B':'A')+' · '+nodes.get(Number(target)).label));
            if(option.route){
              box.append(create('p',option.spent+' / '+option.budget+' SP purchased · '+option.cost+' additional SP · '+
                (option.remaining>=0?option.remaining+' SP remaining':(-option.remaining)+' SP over budget')));
              const steps=create('ol');
              for(const step of option.route)steps.append(create('li',step.label+' · '+(step.purchased?'Already purchased; +0 SP':'+'+step.sp+' SP')+
                (step.unmodeled?' · Effect details incomplete':'')));
              box.append(steps);
            }
            if(!option.available)box.append(create('p',option.reason));
            result.append(box);
          }
        };
        for(const [i,target] of pathTargets.entries()){
          const label=create('label',i?'Path B target ':'Path A target '),choice=create('select');
          const empty=create('option','Choose a node');empty.value='';choice.append(empty);
          for(const n of data.nodes){const option=create('option',n.label+' · Node '+n.id);option.value=n.id;choice.append(option);}
          choice.value=target;
          choice.addEventListener('change',()=>{pathTargets[i]=choice.value;render();});
          label.append(choice);choices.append(label);
        }
        section.append(choices,result);
        if(allocationEndpoint){
          const comparison=create('div',null,'esper-route-results');
          comparison.setAttribute('aria-live','polite');
          const snapshots=create('div',null,'board-controls');
          let sequence=0;
          const paintAllocations=async()=>{
            const request=++sequence;
            comparison.replaceChildren();
            for(const [i,plan] of allocations.entries()){
              if(!plan)continue;
              const box=create('article',null,'esper-route-result');
              box.append(create('h4','Allocation '+(i?'B':'A')),
                create('p',plan.spent+' / '+plan.budget+' SP; awakening '+plan.stage));
              const restore=create('button','Load '+(i?'B':'A')+' as draft','button client-enamel');
              restore.type='button';restore.onclick=()=>{
                remember();stage=plan.stage;selected=new Set(plan.ids);draw('stage');refresh();
              };
              box.append(restore);comparison.append(box);
            }
            if(!allocations.every(Boolean))return;
            const [a,b]=allocations;
            if(a.stage!==b.stage){comparison.append(create('p','Capture both allocations at the same awakening to compare.'));return;}
            const fork=[a,b].map((plan,i)=>{
              const other=new Set(allocations[1-i].ids);
              return plan.ids.filter(id=>!other.has(id)).map(id=>nodes.get(id).label).join(', ')||'None';
            });
            comparison.append(create('p','A only: '+fork[0]),create('p','B only: '+fork[1]));
            const totals=create('div','Checking board totals...');
            comparison.append(totals);
            try{
              const [base,alternative]=await Promise.all([a,b].map(async plan=>{
                const response=await fetch(allocationEndpoint+'?'+new URLSearchParams({stage:plan.stage,nodes:plan.ids.join(',')}));
                if(!response.ok)throw Error();
                return response.json();
              }));
              if(sequence!==request||!comparison.isConnected)return;
              if(!base.valid||!alternative.valid){totals.textContent='One allocation is invalid.';return;}
              const deltas=esperAllocationDeltas(base.totals,alternative.totals);
              totals.replaceChildren(create('h4','Board stat changes: A to B'));
              if(!deltas.length)totals.append(create('p','No modeled stat changes.'));
              for(const row of deltas)totals.append(create('p',row.name+': '+row.before+' to '+row.after));
              if(base.unresolved?.length||alternative.unresolved?.length)
                totals.append(create('p','Some board effects are unmodeled and are not included.'));
            }catch{if(sequence===request&&comparison.isConnected)totals.textContent='Board totals unavailable.';}
          };
          const complete=esperComparableAllocation(data,selected,stage);
          for(const [i,label] of ['A','B'].entries()){
            const capture=create('button','Capture allocation '+label,'button client-enamel');
            capture.type='button';capture.disabled=!complete;
            capture.onclick=()=>{allocations[i]=complete;void paintAllocations();};snapshots.append(capture);
          }
          section.append(create('h4','Compare full allocations'),create('p','Spend to the SP cap (or the largest amount allowed by node-price increments). Capturing does not change your equipped or saved board.'),snapshots,comparison);
          controls.after(section);void paintAllocations();
        }else controls.after(section);
        render();
      }
      if(lastFocus==='stage')select.focus();
      else if(lastFocus==='view')controls.querySelector('[data-board-view]')?.focus();
      else if(lastFocus==='undo')(controls.querySelector('[data-board-undo]:not([disabled])')||select).focus();
      else if(lastFocus)buttons.get(lastFocus)?.focus();
      if(message)tip.textContent=message;
    };
    draw('stage');
    if(partyMode)refresh();
}

function mountEsperBoardSandbox(host) {
  const body=host.querySelector('[data-esper-sandbox-board]'),summary=host.querySelector('[data-esper-sandbox-summary]');
  const endpoint='/api/v1/esper-board/'+encodeURIComponent(host.dataset.esperBoardSandbox);
  let controller=null;
  const create=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
  const show=(...contents)=>summary.replaceChildren(create('h3','Purchased board bonuses'),...contents);
  async function summarize(stage,nodes,valid){
    controller?.abort();controller=null;
    if(!valid){show(create('p','This allocation is not valid for the selected awakening.'));return;}
    if(!nodes.length){show(create('p','No nodes purchased yet.'));return;}
    const next=new AbortController();controller=next;
    show(create('p','Updating board bonuses...'));
    try {
      const params=new URLSearchParams({stage:String(stage),nodes:nodes.join(',')});
      const response=await fetch(endpoint+'?'+params,{signal:next.signal});
      if(!response.ok)throw Error('Board totals unavailable');
      const plan=await response.json();
      if(controller!==next)return;
      if(!plan.valid){show(create('p','This allocation is not valid for the selected awakening.'));return;}
      const dl=document.createElement('dl');dl.className='esper-max-stats';
      for(const row of plan.totals){
        const item=document.createElement('div');
        item.append(create('dt',row.name),create('dd',row.displayValue));dl.append(item);
      }
      show(dl.children.length?dl:create('p','No modeled bonuses in the selected nodes.'),
        ...(plan.unresolved.length?[create('p','Some selected effects are not modeled and are not included in these totals.')]:[]));
    } catch(error) {
      if(error.name!=='AbortError'&&controller===next){
        const retry=create('button','Retry totals');retry.type='button';retry.className='button client-enamel';
        retry.onclick=()=>summarize(stage,nodes,valid);
        show(create('p','Could not load the totals for this draft.'),retry);
      }
    }
  }
  async function load(){
    body.setAttribute('aria-busy','true');
    body.replaceChildren(create('p','Loading ability board...'));
    try{
      const response=await fetch(endpoint);
      if(!response.ok)throw Error('Esper board unavailable');
      const data=await response.json();
      renderEsperBoardEditor(data,body,data.budgets.at(-1).stage,[],summarize,true);
    }catch{
      const retry=create('button','Retry board');retry.type='button';retry.className='button client-enamel';retry.onclick=load;
      body.replaceChildren(create('p','Could not load the ability board.'),retry);
    }finally{body.removeAttribute('aria-busy');}
  }
  void load();
}
document.querySelectorAll('[data-esper-board-sandbox]').forEach(mountEsperBoardSandbox);

const trustClipboardKey='workshop.truststones.clipboard.v1';
const trustPresetKey='workshop.truststones.presets.v1';
const trustPresetLimit=40;
const trustPresetName=value=>String(value??'').trim().replace(/\s+/g,' ').slice(0,48);
function readTrustPresets(){
  try {
    const rows=JSON.parse(globalThis.localStorage.getItem(trustPresetKey)||'[]');
    return Array.isArray(rows)?rows.filter(row=>row&&typeof row.name==='string'&&trustPresetName(row.name)===row.name&&row.name&&row.set&&typeof row.set==='object').slice(0,trustPresetLimit):[];
  } catch {return [];}
}
function saveTrustPresets(rows){
  try{globalThis.localStorage.setItem(trustPresetKey,JSON.stringify(rows));return true;}
  catch{return false;}
}
let trustClipboard=null;
try{trustClipboard=JSON.parse(sessionStorage.getItem(trustClipboardKey)||'null');}catch{}
function setTrustClipboard(value){
  trustClipboard=value;
  try{
    if(value)sessionStorage.setItem(trustClipboardKey,JSON.stringify(value));
    else sessionStorage.removeItem(trustClipboardKey);
  }catch{}
}
function renderTruststoneEditor(data,editorBody,initialStones,initialPerks,onChange,party=false,canPaste=()=>true) {
  const create=(tag,text='',className='')=>{
    const el=document.createElement(tag);el.textContent=text;el.className=className;return el;
  };
  const byId=new Map(data.stones.map(stone=>[stone.id,stone]));
  const stones=data.positions.map((pos,i)=>byId.get(initialStones[i])?.slot===pos?initialStones[i]:'');
  const perkFor=(stone,id)=>stone&&(stone.perks.find(perk=>perk.id===id)||stone.alternatePerks?.find(perk=>perk.id===id));
  const perks=Array.from({length:data.positions.length*2},(_,i)=>
    perkFor(byId.get(stones[Math.floor(i/2)]),initialPerks[i])?initialPerks[i]:'');
  const section=create('div','','truststone-layout');
  const intro=create('p',party?'Match 2 or 3 stones per side for a set bonus. In the stone list, type a letter to jump to a match.':
    'Max-roll preview. Two or three matching stones activate that side’s set bonus.');
  const controls=create('div','','truststone-controls');
  const reset=create('button','Clear stones','button client-enamel');
  reset.type='button';
  const transfer=create('button','Copy Truststones','button client-enamel');
  const forget=create('button','Clear copied set','button client-enamel');
  const transferStatus=create('p','','truststone-transfer-status');
  transfer.type=forget.type='button';transferStatus.setAttribute('role','status');
  controls.append(transfer,reset,forget);
  const presetPanel=create('details','','truststone-observed truststone-presets');
  const presetTitle=create('summary','Saved Truststone sets');
  const presetHelp=create('p',party?'Saved sets stay in this browser. Import loads a draft; Apply stones confirms it.':
    'Saved sets stay in this browser. Import replaces the current stone and perk selections.');
  const presetFields=create('div','','truststone-controls');
  const nameLabel=create('label','Set name'),presetName=create('input');
  presetName.type='text';presetName.maxLength=48;presetName.placeholder='e.g. Accuracy / Stop Res';presetName.autocomplete='off';nameLabel.append(presetName);
  const savePreset=create('button','Save set','button client-enamel');
  const setLabel=create('label','Saved set'),presetSelect=create('select');
  setLabel.append(presetSelect);
  const importPreset=create('button','Import set','button client-enamel');
  const removePreset=create('button','Remove saved set','button client-enamel');
  savePreset.type=importPreset.type=removePreset.type='button';
  presetFields.append(nameLabel,savePreset,setLabel,importPreset,removePreset);
  const presetStatus=create('p','','truststone-transfer-status');presetStatus.setAttribute('role','status');
  presetPanel.append(presetTitle,presetHelp,presetFields,presetStatus);
  const currentSet=()=>({format:'visions-workshop-truststones',version:1,positions:[...data.positions],stones:[...stones],perks:[...perks]});
  const syncPresetButtons=()=>{
    savePreset.disabled=!trustPresetName(presetName.value)||!stones.some(Boolean);
    importPreset.disabled=removePreset.disabled=!presetSelect.value;
    removePreset.textContent='Remove saved set';
  };
  const listPresets=(selected=presetSelect.value)=>{
    const blank=create('option','Choose a set');blank.value='';presetSelect.replaceChildren(blank);
    const rows=readTrustPresets().sort((a,b)=>a.name.localeCompare(b.name));
    for(const {name} of rows){const opt=create('option',name);opt.value=name;presetSelect.append(opt);}
    presetSelect.value=rows.some(row=>row.name===selected)?selected:'';
    syncPresetButtons();
  };
  presetName.addEventListener('input',syncPresetButtons);
  presetSelect.addEventListener('change',syncPresetButtons);
  presetPanel.addEventListener('toggle',()=>{if(presetPanel.open)listPresets();});
  savePreset.onclick=()=>{
    const name=trustPresetName(presetName.value);
    if(!name||!stones.some(Boolean))return;
    const rows=readTrustPresets();
    if(rows.some(row=>row.name.toLocaleLowerCase('en')===name.toLocaleLowerCase('en'))){
      presetStatus.textContent='That name already exists. Choose a different name; the saved set was not replaced.';return;
    }
    if(rows.length>=trustPresetLimit){presetStatus.textContent='You have 40 saved sets. Remove one before saving another.';return;}
    if(!saveTrustPresets([...rows,{name,set:currentSet()}])){presetStatus.textContent='Browser storage is unavailable. The set was not saved.';return;}
    presetName.value='';listPresets(name);presetStatus.textContent='Saved “'+name+'”.';
  };
  removePreset.onclick=()=>{
    const name=presetSelect.value;
    if(!name)return;
    if(removePreset.textContent!=='Confirm remove'){
      removePreset.textContent='Confirm remove';presetStatus.textContent='Remove the saved copy of “'+name+'”? Equipped stones will not change.';return;
    }
    if(!saveTrustPresets(readTrustPresets().filter(row=>row.name!==name))){presetStatus.textContent='Browser storage is unavailable. The set was not removed.';return;}
    listPresets('');presetStatus.textContent='Removed “'+name+'”.';
    presetSelect.focus();
  };
  const updateTransfer=()=>{
    transfer.textContent=trustClipboard?'Paste Truststones':'Copy Truststones';
    transfer.disabled=!trustClipboard&&!stones.some(Boolean);
    forget.hidden=!trustClipboard;
  };
  const selectors=[], redrawStoneSets=[], redrawPerks=[], summaries=[];
  const refresh=(intent='edit')=>{
    for(const [side,node] of summaries.entries()){
      const counts=new Map();
      for(const id of stones.slice(side*3,side*3+3)){
        const stone=byId.get(id);if(stone)counts.set(stone.group,(counts.get(stone.group)||0)+1);
      }
      const effects=[...counts].flatMap(([group,count])=>{
        const set=data.sets?.[group],bonus=set?.bonuses[count];
        return count>=2&&bonus?.length?[set.name+' ('+count+' stones): '+bonus.join(' · ')]:[];
      });
      node.textContent=effects.length?effects.join(' / '):'No matching set bonus yet.';
    }
    reset.disabled=!stones.some(Boolean);
    updateTransfer();syncPresetButtons();
    onChange([...stones],[...perks],intent);
  };
  for(const [side,label] of ['Left','Right'].entries()){
    const column=create('section','','truststone-side');
    column.append(create('h3',label));
    const bonus=create('p','','truststone-side-bonus');bonus.setAttribute('role','status');column.append(bonus);summaries.push(bonus);
    for(const [offset,pos] of data.positions.slice(side*3,side*3+3).entries()){
      const i=side*3+offset, box=create('fieldset');box.append(create('legend',pos));
      const label=create('label','Stone set');const select=create('select');label.append(select);selectors.push(select);
      const showStoneSets=()=>{
        const blank=create('option','None');blank.value='';select.replaceChildren(blank);
        for(const s of data.stones.filter(s=>s.slot===pos&&(!s.legacy||s.id===stones[i]))){
          const opt=create('option',s.legacy?s.name+' (equipped legacy)':s.name.replace(/ · UR$/,''));
          opt.value=s.id;opt.disabled=Boolean(s.legacy);select.append(opt);
        }
        select.value=stones[i];
      };
      redrawStoneSets.push(showStoneSets);showStoneSets();
      const perkBox=create('div');
      const showPerks=()=>{
        perkBox.replaceChildren();
        const current=byId.get(select.value);
        if(!current)return;
        for(let k=0;k<Math.min(2,current.maxSkill);k++){
          const row=create('label','Perk '+(k+1)),sel=create('select');
          const empty=create('option','None');empty.value='';sel.append(empty);
          const selected=perkFor(current,perks[i*2+k]);
          const options=selected&&!current.perks.some(perk=>perk.id===selected.id)?[...current.perks,selected]:current.perks;
          for(const group of data.perkGroups||['Other']){
            const entries=options.filter(perk=>(perk.group||'Other')===group);
            if(!entries.length)continue;
            const optgroup=create('optgroup');optgroup.label=group;
            for(const perk of entries){const opt=create('option',perk.name);opt.value=perk.id;optgroup.append(opt);}
            sel.append(optgroup);
          }
          sel.value=perks[i*2+k]||'';
          sel.addEventListener('change',()=>{perks[i*2+k]=sel.value;refresh();});
          row.append(sel);perkBox.append(row);
        }
      };
      select.addEventListener('change',()=>{
        stones[i]=select.value;
        showStoneSets();
        const stone=byId.get(stones[i]);
        for(let k=0;k<2;k++)if(!perkFor(stone,perks[i*2+k])||k>=stone.maxSkill)perks[i*2+k]='';
        showPerks();refresh();
      });
      redrawPerks.push(showPerks);
      box.append(label,perkBox);column.append(box);showPerks();
    }
    section.append(column);
  }
  reset.addEventListener('click',()=>{
    stones.fill('');perks.fill('');redrawStoneSets.forEach(draw=>draw());redrawPerks.forEach(draw=>draw());
    refresh();selectors[0]?.focus();
  });
  forget.onclick=()=>{
    setTrustClipboard(null);updateTransfer();
    transferStatus.textContent='Copied set cleared.';
    if(!transfer.disabled)transfer.focus();else selectors[0]?.focus();
  };
  transfer.onclick=()=>{
    if(!trustClipboard){
      if(!stones.some(Boolean))return;
      setTrustClipboard(currentSet());
      updateTransfer();
      transferStatus.textContent='Truststones copied. Open another Truststones editor to paste.';
      // In-Workshop paste does not require browser clipboard permission.
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(JSON.stringify(trustClipboard,null,2)).catch(()=>{});
      return;
    }
    if(!canPaste()){
      transferStatus.textContent='The equipped TMR changed. Reopen Truststones before pasting.';
      return;
    }
    if(!loadSet(trustClipboard,'paste')){
      transferStatus.textContent='This copied set doesn’t match the available stones or perks. Nothing changed.';return;
    }
    transferStatus.textContent='Truststones pasted.';
  };
  function loadSet(saved,intent){
    const valid=saved?.format==='visions-workshop-truststones'&&saved.version===1&&
      Array.isArray(saved.positions)&&Array.isArray(saved.stones)&&Array.isArray(saved.perks)&&
      saved.positions.length===data.positions.length&&saved.stones.length===data.positions.length&&saved.perks.length===data.positions.length*2&&
      saved.stones.some(Boolean)&&
      data.positions.every((pos,i)=>saved.positions[i]===pos&&
        (saved.stones[i]===''||byId.get(saved.stones[i])?.slot===pos)&&
        [0,1].every(k=>saved.perks[i*2+k]===''||(k<(byId.get(saved.stones[i])?.maxSkill||0)&&perkFor(byId.get(saved.stones[i]),saved.perks[i*2+k]))));
    if(!valid)return false;
    for(let i=0;i<stones.length;i++){
      stones[i]=saved.stones[i];redrawStoneSets[i]();
      perks[i*2]=saved.perks[i*2];perks[i*2+1]=saved.perks[i*2+1];
      redrawPerks[i]();
    }
    refresh(intent);return true;
  }
  importPreset.onclick=()=>{
    if(!canPaste()){presetStatus.textContent='The equipped TMR changed. Reopen Truststones before importing.';return;}
    const name=presetSelect.value, saved=readTrustPresets().find(row=>row.name===name);
    if(!saved){listPresets('');presetStatus.textContent='That saved set is no longer available.';return;}
    if(!loadSet(saved.set,'preset')){presetStatus.textContent='This saved set doesn’t match the available stones or perks. Nothing changed.';return;}
    presetStatus.textContent='Imported “'+name+'”.'+(party?' Select Apply stones to use it.':'');
  };
  editorBody.replaceChildren(intro,controls,transferStatus,presetPanel,section);
  listPresets();
  selectors[0]?.focus();
  refresh('initial');
}

const partyForm = document.querySelector('[data-party-form]');
if (partyForm && typeof AbortController === 'function') {
  const league=partyForm.hasAttribute('data-wbel-formation');
  const output = document.querySelector('[data-party-results]');
  document.querySelector('.formation-grid')?.addEventListener('click',event=>{
    const close=event.target.closest('[data-formation-bestowed-close]');
    if(close){close.closest('dialog')?.close();return;}
    const trigger=event.target.closest('[data-formation-bestowed-open]');
    if(!trigger)return;
    const dialog=document.getElementById(trigger.getAttribute('aria-controls'));
    if(!dialog||dialog.open)return;
    dialog.addEventListener('close',()=>trigger.focus({preventScroll:true}),{once:true});
    dialog.showModal();
  });
  const statsDialog=document.querySelector('.party-stats-dialog');
  const formationGrid=document.querySelector('.formation-grid');
  const job25Recommendations=document.querySelector('[data-formation-job25]');
  const vcRecipientMatrix=document.querySelector('[data-vc-recipient-matrix]');
  const nativeCoverage=document.querySelector('[data-formation-native-coverage]');
  const nativePreferencesKey='visions-workshop:formation-swap-scope:v1';
  // An explicit share is a transient view, not a change to saved defaults.
  // Treat presence (even an empty filter) as intentional. The server still
  // validates group names, goal keys and the outgoing slot for the build.
  const nativeLinkParams=new URL(location.href).searchParams;
  let linkedSwapPref=['swap-goal','swap-out','swap-group'].some(key=>nativeLinkParams.has(key))?{
    goal:(nativeLinkParams.get('swap-goal')||'barrier:any').slice(0,60),
    out:(nativeLinkParams.get('swap-out')||'').slice(0,2),
    groups:[...new Set(nativeLinkParams.getAll('swap-group').slice(0,40).filter(value=>value&&value.length<=80))]
  }:null;
  const applyNativeSwapFilters=(target,pref)=>{
    if(!pref)return target;
    for(const key of ['swap-goal','swap-out','swap-group'])target.searchParams.delete(key);
    if(typeof pref.goal==='string')target.searchParams.set('swap-goal',pref.goal);
    if(pref.out)target.searchParams.set('swap-out',pref.out);
    for(const group of Array.isArray(pref.groups)?pref.groups.slice(0,40):[])
      if(typeof group==='string')target.searchParams.append('swap-group',group);
    return target;
  };
  const nativePrefKey=url=>{
    const ids=['unit','p2-unit','p3-unit','p4-unit','p5-unit'].map(k=>url.searchParams.get(k)).filter(Boolean).sort();
    return ids.length?JSON.stringify([url.pathname,url.searchParams.get('mode')||'4',ids]):null;
  };
  const nativeRead=url=>{
    if(linkedSwapPref)return linkedSwapPref;
    try{const saved=JSON.parse(localStorage.getItem(nativePreferencesKey)||'[]');return Array.isArray(saved)?saved.find(row=>row?.key===nativePrefKey(url))??null:null;}
    catch{return null;}
  };
  let nativeFocus=null;
  nativeCoverage?.addEventListener('change',event=>{
    const control=event.target;
    if(!control.matches('[data-swap-goal],[data-swap-group],[data-swap-out]'))return;
    const url=partyUrl(),key=nativePrefKey(url);
    if(!key)return;
    const groups=[...nativeCoverage.querySelectorAll('[data-swap-group]:checked')].map(el=>el.value);
    const goal=nativeCoverage.querySelector('[data-swap-goal]:checked')?.value||'barrier:any';
    const out=nativeCoverage.querySelector('[data-swap-out]:checked')?.value||'';
    if(linkedSwapPref)linkedSwapPref={groups,goal,out};
    else try{
      const old=JSON.parse(localStorage.getItem(nativePreferencesKey)||'[]');
      localStorage.setItem(nativePreferencesKey,JSON.stringify([{key,groups,goal,out},...(Array.isArray(old)?old.filter(row=>row?.key!==key):[])].slice(0,40)));
    }catch{}
    nativeFocus={group:control.matches('[data-swap-group]')?control.value:null,out:control.matches('[data-swap-out]')?control.value:null,goal};
    const output=nativeCoverage.querySelector('[data-native-swap-result]');
    if(output)output.textContent='Checking this team’s swap constraints…';
    schedule();
  });
  const privateRecommendations=job25Recommendations?.hasAttribute('data-private-recommendations');
  const job25Content=job25Recommendations?.querySelector('[data-private-recommendations-content]')||job25Recommendations;
  let job25Markup=job25Content?.innerHTML;
  let recommendationRoleFilter='';
  function paintPartyCoverageRoles(){
    if(!nativeCoverage)return;
    for(const option of nativeCoverage.querySelectorAll('[data-formation-role-filter]'))
      option.setAttribute('aria-pressed',String(option.dataset.formationRoleFilter===recommendationRoleFilter));
    let shown=0;
    for(const row of nativeCoverage.querySelectorAll('[data-pc-role-unit]')){
      row.hidden=Boolean(recommendationRoleFilter&&!row.dataset.pcRoleUnit.split(' ').includes(recommendationRoleFilter));
      if(!row.hidden)shown++;
    }
    const empty=nativeCoverage.querySelector('[data-pc-role-empty]');
    if(empty)empty.hidden=shown!==0;
  }
  function paintRecommendationRoles(){
    paintPartyCoverageRoles();
    if(!job25Recommendations)return;
    for(const option of job25Recommendations.querySelectorAll('[data-formation-role-filter]'))
      option.setAttribute('aria-pressed',String(option.dataset.formationRoleFilter===recommendationRoleFilter));
    let shown=0;
    for(const panel of job25Recommendations.querySelectorAll('[data-recommendation-unit]')){
      const roles=(panel.dataset.recommendationRoles||panel.dataset.recommendationRole||'').split(' ').filter(Boolean);
      const role=recommendationRoleFilter||panel.dataset.recommendationRole;
      panel.hidden=Boolean(recommendationRoleFilter&&!roles.includes(recommendationRoleFilter));
      if(!panel.hidden)shown++;
      let total=0;
      const counts={'covered':0,'mode-specific':0,'missing':0};
      const attention=[];
      const statGroups=[...panel.querySelectorAll('[data-formation-stat-group]')];
      for(const group of statGroups){
        let count=0,done=0;
        for(const row of group.querySelectorAll('[data-job25-roles]')){
          const matches=row.dataset.job25Roles.split(' ');
          row.hidden=privateRecommendations&&!recommendationRoleFilter?!matches.some(key=>roles.includes(key)):!matches.includes(role);
          if(!row.hidden){
            count++;total++;
            if(row.dataset.job25State==='covered')done++;
            if(Object.hasOwn(counts,row.dataset.job25State))counts[row.dataset.job25State]++;
          }
        }
        const tally=group.querySelector('[data-formation-group-coverage]');
        if(tally)tally.textContent=done+'/'+count;
        group.hidden=count===0;
        if(count>done)attention.push(group);
      }
      const priority={dps:'Offense',tank:'Defense',healer:'Recovery'}[role];
      const desired=attention.find(group=>group.dataset.formationStatGroup===priority)||attention[0];
      for(const group of statGroups)group.toggleAttribute('data-formation-start-here',group===desired);
      const label=panel.querySelector('[data-formation-role-coverage]');
      if(label)label.textContent=total?counts.covered+' of '+total+' stats covered'+(label.dataset.splitMode==='true'?' in both modes':''):'No verified stat recommendations';
      const visual=panel.querySelector('[data-formation-coverage-visual]');
      if(visual){
        visual.hidden=!total;
        for(const segment of visual.querySelectorAll('[data-formation-coverage-segment]')){
          const count=counts[segment.dataset.formationCoverageSegment]??0;
          segment.style.flexGrow=String(count);segment.hidden=!count;
        }
        for(const entry of visual.querySelectorAll('[data-formation-coverage-state]')){
          const key=entry.dataset.formationCoverageState,count=counts[key]??0;
          entry.querySelector('strong').textContent=String(count);
          entry.hidden=key==='mode-specific'&&!count;
        }
      }

    }
    const empty=job25Recommendations.querySelector('[data-formation-role-empty]');
    if(empty)empty.hidden=shown!==0;
  }
  for(const root of [job25Recommendations,nativeCoverage])root?.addEventListener('click',event=>{
    const option=event.target.closest('[data-formation-role-filter]');
    if(!option||!root.contains(option))return;
    recommendationRoleFilter=option.dataset.formationRoleFilter;
    paintRecommendationRoles();
  });
  const formationEditor=document.querySelector('[data-party-formation-editor]');
  const editDrawer=document.querySelector('.formation-edit-dialog');
  const formationOverview=document.querySelector('.formation-overview-dialog');
  const alternate=document.querySelector('[data-party-alternate]');
  let statsReturn=null,statsSurface='editor';
  const statsWait=statsDialog?document.createElement('p'):null;
  const statsRetry=statsDialog?document.createElement('button'):null;
  if(statsWait&&statsRetry){
    statsWait.setAttribute('role','status');statsWait.className='party-report-context';statsWait.hidden=true;
    statsRetry.type='button';statsRetry.className='button client-enamel';statsRetry.textContent='Retry report';statsRetry.hidden=true;
    statsRetry.addEventListener('click',()=>{if(statsWait)statsWait.textContent='Refreshing Stats Details…';statsRetry.hidden=true;schedule();});
    statsDialog.querySelector('[data-party-stats-body]').prepend(statsWait,statsRetry);
  }
  let statsStatus=null,statsStatusText=null,previewRetry=null;
  const showStatsStatus=(message='',retry=false)=>{
    if(!statsStatus)return;
    statsStatus.hidden=!message;statsStatusText.textContent=message;previewRetry.hidden=!retry;
  };
  const showStats=()=>{
    const waiting=!!statsReturn&&output.dataset.partyReportSlot!==String(statsReturn);
    output.hidden=waiting;
    if(statsWait){statsWait.hidden=!waiting;statsWait.textContent='Loading Unit '+statsReturn+' Stats Details…';}
    if(statsRetry)statsRetry.hidden=true;
    statsDialog.querySelector('[data-party-stats-body]').scrollTop=0;
    if(previewPending){
      output.hidden=output.dataset.partyReportSlot!==inspect.value;
      showStatsStatus('Updating Stats Details…');
    }
    if(!statsDialog.open)statsDialog.showModal();
  };
  if(statsDialog&&typeof statsDialog.showModal==='function'){
    const body=statsDialog.querySelector('[data-party-stats-body]');
    body.addEventListener('click',event=>{
      const link=event.target.closest('.stats-sheet-actions a[href^="#"]');
      if(!link)return;
      const target=document.getElementById(link.hash.slice(1));
      if(!target||!body.contains(target)||target.closest('.party-compared-mode')!==link.closest('.party-compared-mode'))return;
      event.preventDefault();
      if(target.matches('details'))target.open=true;
      (target.querySelector(':scope > summary')||target).focus({preventScroll:true});
      target.scrollIntoView({block:'start',inline:'nearest'});
    });

    statsStatus=document.createElement('div');statsStatus.hidden=true;
    statsStatusText=document.createElement('p');statsStatusText.setAttribute('role','status');
    previewRetry=document.createElement('button');previewRetry.type='button';previewRetry.className='button client-enamel';
    previewRetry.textContent='Retry preview';previewRetry.hidden=true;
    previewRetry.addEventListener('click',()=>schedule());
    statsStatus.append(statsStatusText,previewRetry);
    body.append(statsStatus,output);
    statsDialog.addEventListener('close',()=>{
      const target=statsSurface==='formation'?formationGrid?.querySelector('[data-party-formation-stats="'+statsReturn+'"]'):
        partyForm.querySelector('[data-party-member-stats="'+statsReturn+'"]');
      target?.focus();
    });
  }

  const submit = partyForm.querySelector('[data-party-submit]');
  const status = partyForm.querySelector('[data-party-live]');
  const validation=document.querySelector('[data-party-validation]');
  const formatCap=validation?.querySelector('[data-party-format-cap]');
  const formatScope=validation?.querySelector('[data-party-format-scope]');
  const formatOutput=validation?.querySelector('[data-party-format-cost]');
  const formatControls=validation?.querySelector('.party-format-controls');
  let initialFormat;
  try{initialFormat=JSON.parse(validation?.dataset.initialCheck||'null');}catch{}
  let formatCost=initialFormat?.formationCost??null, formatOccupied=initialFormat?.formatCheck?.occupied??0,
    formatIssues=validation?.dataset.blocking==='true';
  const formatVerdict=validation?.querySelector('[data-party-format-verdict]');
  const paintFormatCost=()=>{
    if(!formatOutput||!formatCap||!formatScope)return;
    formatOutput.hidden=!formatCap.value&&!formatCap.validity.badInput;
    if(formatOutput.hidden)return;
    if(!formatCap.validity.valid){formatOutput.textContent='Enter a whole cost cap from 0 to 9,999.';return;}
    if(!formatCost){formatOutput.textContent='Waiting for the current formation cost.';return;}
    if(!formatOccupied){formatOutput.textContent='Choose a unit to check this cap.';return;}
    if(formatIssues){formatOutput.textContent='Fix the listed loadout issues before checking the cap.';return;}
    const key=formatScope.value,cap=Number(formatCap.value),total=formatCost[key];
    const missing=formatCost.missingUnits+(key!=='units'?formatCost.missingCards:0)+(key==='totalWithEspers'?formatCost.missingEspers:0);
    const amount=total.toLocaleString('en-US')+' / '+cap.toLocaleString('en-US');
    if(total>cap)formatOutput.textContent=amount+' · '+(missing?'At least ':'')+(total-cap).toLocaleString('en-US')+' over cap.';
    else if(missing)formatOutput.textContent=amount+' recorded · '+missing+' missing '+(missing===1?'cost':'costs')+'. Cap unverified.';
    else formatOutput.textContent=amount+(total===cap?' · At cap.':' · Within cap.');
  };
  if(formatControls)formatControls.hidden=false;
  const updateBudget=()=>{paintFormatCost();if(nativeCoverage?.querySelector('[data-swap-out]:checked'))schedule();};
  formatCap?.addEventListener('input',updateBudget);
  formatCap?.addEventListener('keydown',event=>{if(event.key==='Enter')event.preventDefault();});
  formatScope?.addEventListener('change',updateBudget);
  validation?.addEventListener('click',event=>{
    const link=event.target.closest('[data-party-review-slot]');
    if(!link||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
    const member=partyForm.querySelector('[data-party-member="'+link.dataset.partyReviewSlot+'"]');
    if(!member)return;
    event.preventDefault();
    if(formationEditor)formationEditor.open=true;
    const loadout=member.querySelector('.team-loadout');if(loadout)loadout.open=true;
    member.scrollIntoView({block:'nearest'});
    const field=link.dataset.partyReviewField&&partyForm.elements.namedItem(link.dataset.partyReviewField);
    const target=field?.focus&&field.type!=='hidden'?field:member.querySelector('[aria-invalid="true"]')||member.querySelector('legend');
    target?.focus({preventScroll:true});
  });
  const formationMode=document.querySelector('[data-formation-mode]');
  const formationModeChoices=[];
  const syncFormationModeChoices=()=>{
    for(const {button,value} of formationModeChoices)button.setAttribute('aria-pressed',String(value===formationMode.value));
  };
  if(formationMode?.options.length===2&&formationMode.closest('label')){
    const source=formationMode.closest('label');
    const group=document.createElement('div');group.className='formation-mode-quick';
    group.setAttribute('role','group');group.setAttribute('aria-label','Battle mode');
    for(const option of formationMode.options){
      const button=document.createElement('button');button.type='button';button.className='button client-enamel';
      button.textContent=option.textContent;button.disabled=option.disabled;
      button.addEventListener('click',()=>{
        if(formationMode.value===option.value)return;
        formationMode.value=option.value;syncFormationModeChoices();
        formationMode.dispatchEvent(new Event('change',{bubbles:true}));
      });
      formationModeChoices.push({button,value:option.value});group.append(button);
    }
    source.after(group);source.classList.add('formation-mode-native');syncFormationModeChoices();
  }
  const commanderControl=partyForm.elements.namedItem('commander');
  const commanderTiles=[...document.querySelectorAll('[data-open-commander]')];
  const commanderClearTiles=[...document.querySelectorAll('[data-commander-clear]')];
  const partySettings=partyForm.querySelector('.party-settings-dialog');
  const settingsButton=partyForm.querySelector('[data-party-settings-open]');
  let settingsReturn=null,expandedSettingsHost=false;
  for(const button of [settingsButton,document.querySelector('[data-formation-settings-open]')]){
    button?.addEventListener('click',()=>{
      if(!partySettings||partySettings.open)return;
      settingsReturn=button;
      // A native dialog inside a closed details never becomes visible.
      expandedSettingsHost=!!formationEditor&&!formationEditor.open;
      if(expandedSettingsHost){
        formationEditor.setAttribute('data-party-settings-active','');
        formationEditor.open=true;
      }
      partySettings.showModal();
    });
  }
  partySettings?.querySelector('[data-party-settings-close]')?.addEventListener('click',()=>partySettings.close());
  partySettings?.addEventListener('close',()=>{
    if(expandedSettingsHost){
      formationEditor.open=false;
      formationEditor.removeAttribute('data-party-settings-active');
      expandedSettingsHost=false;
    }
    settingsReturn?.focus({preventScroll:true});
  });
  // Keyboard shortcuts for the focused statue selector; leave native
  // pointer, arrow-key and dialog behavior alone.
  for(const level of partySettings?.querySelectorAll('[data-statue-level]')||[]){
    let pendingTen=false;
    level.addEventListener('blur',()=>{pendingTen=false;});
    level.addEventListener('keydown',event=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.isComposing||!/^\d$/.test(event.key)){
        pendingTen=false;
        return;
      }
      event.preventDefault();
      if(event.repeat)return;
      const value=pendingTen&&event.key==='0'?'10':event.key==='0'?'':event.key;
      pendingTen=event.key==='1';
      if(level.value===value)return;
      level.value=value;
      level.dispatchEvent(new Event('change',{bubbles:true}));
    });
  }
  const refreshCommanderControls=()=>{
    if(!commanderControl)return;
    commanderTiles.forEach(tile=>{
      const portrait=tile.querySelector('[data-commander-portrait]');
      if(portrait){
        const src=commanderControl.selectedOptions[0]?.dataset.portrait;
        portrait.hidden=!src;
        if(src)portrait.src=src;else portrait.removeAttribute('src');
        tile.querySelector('[data-commander-empty]').hidden=!!src;
        const name=commanderControl.value?commanderControl.selectedOptions[0]?.textContent:'';
        tile.title=name||'Choose a commander';
        tile.setAttribute('aria-label',name?'CMDR: Change commander to '+name:'CMDR: Choose a commander');
      }
    });
    commanderClearTiles.forEach(button=>button.hidden=!commanderControl.value);

  };

  commanderControl?.addEventListener('change',refreshCommanderControls);
  commanderClearTiles.forEach(button=>button.addEventListener('click',()=>{
    if(!commanderControl?.value)return;
    commanderControl.value='';
    commanderControl.dispatchEvent(new Event('change',{bubbles:true}));
    button.parentElement.querySelector('[data-open-commander]')?.focus();
  }));
  refreshCommanderControls();

  const visionMasterySetting=partyForm.elements.namedItem('vision-mastery');
  const visionMasteryControl=partyForm.querySelector('[data-party-vision-mastery]');
  visionMasteryControl?.addEventListener('change',()=>{
    if(visionMasterySetting)visionMasterySetting.value=visionMasteryControl.checked?'1':'0';
  });
  const elderSetting=partyForm.elements.namedItem('elder-awoken');
  const elderControl=partyForm.querySelector('[data-party-elder-awoken]');
  const syncElderControls=(checked,mixed=false)=>{
    const control=elderControl;
    if(control){
      control.checked=!mixed&&checked;
      control.indeterminate=mixed;
      if(mixed)control.setAttribute('aria-checked','mixed');
      else control.removeAttribute('aria-checked');
      const help=control.closest('label')?.querySelector('[data-elder-help]');
      if(help)help.textContent=mixed?'Saved sub-card ranks · select to apply to all':'All eligible Vision Cards';
    }
  };
  if(elderControl?.hasAttribute('data-elder-mixed'))syncElderControls(false,true);
  const setElderAwoken=checked=>{
    if(!elderSetting||!elderControl)return;
    elderSetting.value=checked?'1':'0';
    syncElderControls(checked);
    // A party-wide choice explicitly replaces any legacy slot overrides.
    partyForm.querySelectorAll('input[name$="sub-rank"]').forEach(input=>{input.value='';});
  };
  elderControl?.addEventListener('change',()=>setElderAwoken(elderControl.checked));
  const formationFeedback=document.querySelector('[data-formation-feedback]');
  const formationCommands=[...document.querySelectorAll('[data-formation-command]')];
  const copy=document.querySelector('.team-builder [data-party-copy]');
  const inspect=partyForm.elements.namedItem('inspect');
  const exportButton=partyForm.querySelector('[data-party-export]');
  const importButton=partyForm.querySelector('[data-party-import]');
  const modeControl=partyForm.elements.namedItem('mode');
  const abilitiesDialog=document.querySelector('.party-abilities-dialog');
  const abilitiesUnit=abilitiesDialog?.querySelector('[data-party-abilities-inspect]');
  const abilitiesBody=abilitiesDialog?.querySelector('[data-party-abilities-body]');
  const abilitiesStatus=abilitiesDialog?.querySelector('[data-party-abilities-status]');
  let abilitiesReturn=null,abilitiesSlot='';
  const syncAbilitiesUnits=()=>{
    if(!abilitiesUnit)return;
    const selectedButton=document.activeElement?.closest('[data-party-abilities-slot]');
    const choices=[...partyForm.querySelectorAll('[data-party-member]:not([hidden])')].flatMap(member=>{
      const slot=member.dataset.partyMember,value=member.querySelector('[data-party-unit-selection]')?.value;
      const name=member.querySelector('[data-party-member-name]')?.textContent?.replace(/^\s*·\s*/,'').trim()||value;
      return value?[{slot,name}]:[];
    });
    abilitiesSlot=choices.some(row=>row.slot===inspect.value)?inspect.value:(choices[0]?.slot||'');
    const buttons=choices.map(({slot,name})=>{
      const button=document.createElement('button');button.type='button';button.className='button client-enamel';
      button.dataset.partyAbilitiesSlot=slot;button.setAttribute('aria-pressed',String(slot===abilitiesSlot));
      button.textContent=name;return button;
    });
    abilitiesUnit.replaceChildren(...buttons);
    if(selectedButton)buttons.find(button=>button.dataset.partyAbilitiesSlot===selectedButton.dataset.partyAbilitiesSlot)?.focus({preventScroll:true});
  };
  const paintPartyAbilities=()=>{
    if(!abilitiesDialog?.open||!abilitiesBody)return;
    syncAbilitiesUnits();
    const modeReports=[...output.querySelectorAll(':scope>.party-compared-mode')];
    function reportFor(root){
      const region=document.createElement('div');
      const copySection=selector=>{
        const original=root.querySelector(selector);
        if(!original)return;
        const clone=original.cloneNode(true);
        if(clone.id)clone.removeAttribute('id');
        region.append(clone);
      };
      copySection('[id$="party-card-bonuses"]');
      copySection('.party-commander-report');
      copySection('.party-holo-mastery');
      return region;
    }
    if(modeReports.length){
      const views=modeReports.map(report=>({title:report.querySelector(':scope>summary')?.textContent,body:reportFor(report)}));
      if(views.every(view=>view.body.innerHTML===views[0].body.innerHTML))abilitiesBody.replaceChildren(views[0].body);
      else abilitiesBody.replaceChildren(...views.map(({title,body})=>{
        const section=document.createElement('section');section.className='party-abilities-mode';
        if(title){const heading=document.createElement('h3');heading.textContent=title;section.append(heading);}
        section.append(body);return section;
      }));
    }else abilitiesBody.replaceChildren(reportFor(output));
    abilitiesStatus.textContent=abilitiesBody.querySelector('.team-report')?'':'No party effects to show for this slot.';
  };
  abilitiesUnit?.addEventListener('click',event=>{
    const button=event.target.closest('[data-party-abilities-slot]');
    if(!button)return;
    inspect.value=button.dataset.partyAbilitiesSlot;
    syncAbilitiesUnits();
    abilitiesStatus.textContent='Updating party abilities…';
    abilitiesBody.replaceChildren();
    schedule();
  });
  abilitiesDialog?.addEventListener('close',()=>abilitiesReturn?.focus({preventScroll:true}));
  const syncPartySize=()=>{
    const quest=modeControl.value==='1';
    if(formationGrid)formationGrid.dataset.formationSize=quest?'5':'3';
    for(const slot of [4,5]){
      const card=formationGrid?.querySelector('[data-party-formation-card="'+slot+'"]');
      if(card)card.hidden=!quest;
      const member=partyForm.querySelector('[data-party-member="'+slot+'"]');
      if(member){member.hidden=!quest;member.disabled=!quest;}
    }
    if(!quest&&Number(inspect.value)>3)inspect.value='1';
  };
  syncPartySize();

  const labPin=document.querySelector('[data-formation-lab-pin]');
  let previewPending=false,exportPending=false;
  let shareable=partyForm.dataset.partyShareable==='true';
  const privateCanSave=()=>privateRecommendations&&validation?.dataset.blocking!=='true'&&
    Boolean(formationGrid?.querySelector('[data-party-formation-card]:not([hidden]) [data-formation-buff-context]'));
  const syncExportControls=()=>{
    copy.disabled=!shareable||previewPending;
    if(labPin)labPin.disabled=!shareable||previewPending;
    exportButton.disabled=!shareable||previewPending||exportPending;
    for(const button of formationCommands){
      if(button.dataset.formationCommand==='copy')button.disabled=copy.disabled;
      if(button.dataset.formationCommand==='export')button.disabled=exportButton.disabled;
      if(button.dataset.formationCommand==='save')button.disabled=(!shareable&&!privateCanSave())||previewPending;
      if(button.dataset.formationCommand==='party-buffs')button.disabled=previewPending||!formationGrid?.querySelector('[data-party-formation-card]:not([hidden]) [data-formation-buff-context]');
    }
  };
  syncExportControls();
  const syncFormationTools=(hasUnit,hasInput=hasUnit)=>{
    if(formationMode){formationMode.value=modeControl.value;syncFormationModeChoices();}
    for(const button of formationCommands){
      const command=button.dataset.formationCommand;
      if(command==='copy'||command==='export'||command==='save'||command==='party-buffs')continue;
      button.disabled=command==='clear'?!hasInput:command!=='import'&&!hasUnit;
    }
  };
  formationMode?.addEventListener('change',()=>{
    const input=[...partyForm.querySelectorAll('input[name="mode"]')].find(radio=>radio.value===formationMode.value);
    if(input)input.click();
  });
  const modePreference='visions-workshop:party-mode';
  const questReserveKey=league?'visions-workshop:wbel-quest-reserves:v1':'visions-workshop:quest-reserves:v1';
  const corePartyKey=url=>['unit','p2-unit','p3-unit'].map(key=>url.searchParams.get(key)||'').join('\n');
  const setQuestReserves=()=>{
    if(viewingSharedParty)return;
    try{
      // The mode radio already changed, but the extra fieldsets are still enabled.
      const url=partyUrl(),extras=[...url.searchParams].filter(([key])=>/^p[45]-/.test(key));
      if(extras.some(([key])=>/^p[45]-unit$/.test(key)))
        localStorage.setItem(questReserveKey,JSON.stringify({core:corePartyKey(url),extras}));
      else if(JSON.parse(localStorage.getItem(questReserveKey)||'null')?.core===corePartyKey(url))
        localStorage.removeItem(questReserveKey);
    }catch{}
  };
  const restoreQuestReserves=()=>{
    if(viewingSharedParty)return false;
    try{
      const state=JSON.parse(localStorage.getItem(questReserveKey)||'null'),url=partyUrl();
      if(!state||corePartyKey(url)!==state.core||url.searchParams.has('p4-unit')||url.searchParams.has('p5-unit')||!Array.isArray(state.extras))return false;
      for(const [key,value] of state.extras)if(/^p[45]-[a-z0-9-]+$/.test(key)&&typeof value==='string')url.searchParams.set(key,value);
      rememberParty(url);restoringParty=true;location.assign(url);return true;
    }catch{return false;}
  };

  const partyStorageKey=league?'visions-workshop:wbel-last-party:v1':'visions-workshop:last-party:v1';
  const disbandUndoKey=league?'visions-workshop:wbel-disband-undo:v1':'visions-workshop:disband-undo:v1';
  const storageNotice=partyForm.querySelector('[data-party-storage]');
  const draftStatus=document.querySelector('[data-formation-draft-status]');
  const adoptDraft=document.querySelector('[data-formation-draft-adopt]');
  const entryUrl=new URL(location.href);
  const samePartyQuery=(one,two)=>{
    const a=new URLSearchParams(one),b=new URLSearchParams(two);
    a.sort();b.sort();return a.toString()===b.toString();
  };
  let viewingSharedParty=false;
  const labPreview=formationEditor&&['variant','baseline'].includes(entryUrl.searchParams.get('lab-preview'))
    ?entryUrl.searchParams.get('lab-preview'):null;
  const rememberLabPreview=url=>{if(labPreview)url.searchParams.set('lab-preview',labPreview);return url;};
  if(entryUrl.search){
    try{
      const saved=localStorage.getItem(partyStorageKey);
      viewingSharedParty=Boolean(saved?.startsWith('?')&&!samePartyQuery(entryUrl.search,saved)&&
        ['unit','p2-unit','p3-unit','p4-unit','p5-unit'].some(key=>entryUrl.searchParams.has(key)));
    }catch{}
  }
  if(labPreview){
    viewingSharedParty=true;
    if(labPreview==='variant'&&draftStatus){
      const undoTrial=document.createElement('button');
      undoTrial.type='button';undoTrial.textContent='Undo Lab swap';
      const undoKey='visions-workshop:lab-swap-undo:v1';
      const readLabUndo=()=>{
        try{
          const raw=sessionStorage.getItem(undoKey);
          if(!raw)return null;
          const snapshot=raw.startsWith('?')&&!league?{path:entryUrl.pathname,variant:entryUrl.search,baseline:raw}:JSON.parse(raw);
          if(snapshot?.path!==entryUrl.pathname||snapshot.variant!==entryUrl.search||
            typeof snapshot.baseline!=='string'||!snapshot.baseline.startsWith('?')||snapshot.baseline.length>16100)return null;
          const previous=new URL(partyForm.action);
          previous.search=snapshot.baseline;
          return previous.searchParams.get('lab-preview')==='baseline'?previous:null;
        }catch{return null;}
      };
      const refreshUndo=()=>{undoTrial.hidden=!readLabUndo();};
      refreshUndo();window.addEventListener('pageshow',refreshUndo);
      undoTrial.addEventListener('click',()=>{
        const previous=readLabUndo();
        if(!previous){refreshUndo();return;}
        sessionStorage.removeItem(undoKey);sessionStorage.removeItem('visions-workshop:guided-result:v1');restoringParty=true;location.assign(previous);
      });
      draftStatus.after(undoTrial);
      // A shared link must never inherit evidence for a different preview.
      try{
        const proof=JSON.parse(sessionStorage.getItem('visions-workshop:guided-result:v1'));
        if(proof?.path===entryUrl.pathname+entryUrl.search&&typeof proof.summary==='string'){
          const note=document.createElement('p');
          note.dataset.guide='summary';
          note.tabIndex=-1;
          note.style.cssText='max-width:48rem;white-space:normal;overflow-wrap:anywhere;line-height:1.45';
          note.textContent='Unsaved preview · '+proof.summary;
          undoTrial.after(note);
          requestAnimationFrame(()=>note.focus());
        }
      }catch{}
    }
  }
  const undoDisband=document.querySelector('[data-formation-draft-undo]');
  const readDisbandUndo=()=>{
    try{
      const snapshot=JSON.parse(sessionStorage.getItem(disbandUndoKey)||'null');
      return typeof snapshot?.search==='string'&&snapshot.search.startsWith('?')&&snapshot.search.length<=16000?snapshot:null;
    }catch{return null;}
  };
  let draftAvailable=false, draftStorageFailed=false;
  const paintDraftStatus=()=>{
    if(draftStatus){
      draftStatus.hidden=!draftStorageFailed&&!viewingSharedParty;
      const message=draftStorageFailed?'This browser can’t save the current draft. Export JSON to keep your party.':
        viewingSharedParty?(labPreview?'Unsaved Lab preview. Saved formations and your current draft are unchanged.':'Viewing a shared build. Your current draft is unchanged.'):'';
      if(draftStatus.textContent!==message)draftStatus.textContent=message;
    }
    if(undoDisband)undoDisband.hidden=viewingSharedParty||draftAvailable||!readDisbandUndo();
    if(adoptDraft){
      adoptDraft.hidden=!viewingSharedParty;
      adoptDraft.disabled=previewPending||!shareable;
    }
  };
  const storageFailed=()=>{
    if(storageNotice)storageNotice.textContent='This browser can’t save drafts. Export JSON to keep your party.';
    draftStorageFailed=true;paintDraftStatus();
  };
  const hasPartyUnit=params=>['unit','p2-unit','p3-unit','p4-unit','p5-unit'].some(key=>params.get(key)?.trim());
  let partyTouched=false,restoringParty=false;
  const rememberParty=(url,allowEmpty=false,explicit=false)=>{
    if(restoringParty||viewingSharedParty&&!explicit)return false;
    try{
      if(hasPartyUnit(url.searchParams)){
        if(url.search.length>16000){storageFailed();return false;}
        localStorage.setItem(partyStorageKey,url.search);draftAvailable=true;
      }else if(allowEmpty){localStorage.removeItem(partyStorageKey);draftAvailable=false;}
      draftStorageFailed=false;paintDraftStatus();return true;
    }catch{storageFailed();return false;}
  };
  adoptDraft?.addEventListener('click',()=>{
    if(!viewingSharedParty||previewPending||!shareable||validation?.dataset.blocking==='true')return;
    const url=validatedDraftUrl();
    if(hasPartyUnit(url.searchParams)&&rememberParty(url,false,true)){
      viewingSharedParty=false;paintDraftStatus();
      if(status)status.textContent='Shared build saved as current draft.';
      (formationModeChoices.find(entry=>entry.value===formationMode.value)?.button??formationMode??templatePickButton??templateSelect)?.focus({preventScroll:true});
    }
  });
  undoDisband?.addEventListener('click',()=>{
    const snapshot=readDisbandUndo();
    if(!snapshot||draftAvailable)return;
    const destination=new URL(partyForm.action);destination.search=snapshot.search;
    rememberParty(destination,true);
    try{
      if(typeof snapshot.reserve==='string')localStorage.setItem(questReserveKey,snapshot.reserve);
      sessionStorage.removeItem(disbandUndoKey);
    }catch{}
    // Don’t let the exiting page write its old empty state over the restored draft.
    restoringParty=true;location.assign(destination);
  });
  const templateSelect=document.querySelector('[data-formation-template]');
  const manageDialog=document.querySelector('[data-formation-manage-dialog]');
  const manageName=manageDialog?.querySelector('[data-formation-manage-name]');
  const templateLoad=document.querySelector('[data-formation-template-load]');
  const templateManage=document.querySelector('[data-formation-template-manage]');
  const templateRename=document.querySelector('[data-formation-template-rename]');
  const templateRemove=document.querySelector('[data-formation-template-remove]');
  const templatePreview=document.querySelector('[data-formation-template-preview]');
  const templateStatus=document.querySelector('[data-formation-save-status]');
  const savedStatus=message=>{
    if(!templateStatus)return;
    templateStatus.textContent=message;templateStatus.hidden=!message;
  };
  const templateKey='visions-workshop:formation-templates:v1';
  const templateUnitKeys=['unit','p2-unit','p3-unit','p4-unit','p5-unit'];
  const templateName=value=>String(value??'').trim().slice(0,48);
  const templateNameKey=value=>templateName(value).normalize('NFKC').toLocaleLowerCase('en');
  const templateMode={1:'Quest',2:'Arena',3:'Guild War',4:'Guild War / Arena'};
  let templatePreviewSequence=0;
  const templates=()=>{
    try{
      const items=JSON.parse(localStorage.getItem(templateKey)||'[]');
      return Array.isArray(items)?items.filter(item=>typeof item?.name==='string'&&templateName(item.name)&&typeof item.search==='string'&&
        item.search.startsWith('?')&&item.search.length<=16000&&hasPartyUnit(new URLSearchParams(item.search))).slice(0,24):[];
    }catch{
      if(formationFeedback)formationFeedback.textContent='Saved formations are unavailable in this browser.';
      return [];
    }
  };
  const selectedTemplate=(items=templates())=>items.find(item=>templateNameKey(item.name)===templateSelect?.value);
  let templatePickButton=null,refreshTemplatePicker=()=>{};
  if(templateSelect?.closest('label')&&typeof HTMLDialogElement!=='undefined'&&typeof HTMLDialogElement.prototype.showModal==='function'){
    const source=templateSelect.closest('label');
    const trigger=document.createElement('button');trigger.type='button';trigger.className='button client-enamel';
    trigger.dataset.savedFormationPicker='';trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-describedby','formation-template-preview');
    const dialog=document.createElement('dialog');dialog.className='client-stats-dialog formation-name-dialog formation-saved-picker';dialog.setAttribute('aria-label','Choose a saved formation');
    const heading=document.createElement('h2');heading.textContent='Saved formations';
    const label=document.createElement('label');label.textContent='Find a saved formation';
    const query=document.createElement('input');query.type='search';query.maxLength=48;query.autocomplete='off';label.append(query);
    const status=document.createElement('p');status.setAttribute('role','status');
    const results=document.createElement('div');results.className='roster-choice-buttons';results.setAttribute('role','group');results.setAttribute('aria-label','Saved formation results');
    const close=document.createElement('button');close.type='button';close.className='button client-enamel';close.textContent='Cancel';
    close.addEventListener('click',()=>dialog.close());
    const clearChoice=document.createElement('button');clearChoice.type='button';clearChoice.className='button client-enamel';clearChoice.textContent='Clear selection';
    clearChoice.addEventListener('click',()=>{templateSelect.value='';templateSelect.dispatchEvent(new Event('change',{bubbles:true}));dialog.close();});
    const body=document.createElement('div');body.className='formation-saved-picker-body';body.append(heading,label,status,results,clearChoice,close);dialog.append(body);document.body.append(dialog);
    function render(){
      const saved=selectedTemplate();
      trigger.textContent=saved?saved.name:templateSelect.disabled?'No saved formations':'Choose a saved formation';
      trigger.setAttribute('aria-label',saved?'Saved formation: '+saved.name:trigger.textContent);
      trigger.disabled=templateSelect.disabled;
      clearChoice.hidden=!saved;
      if(!dialog.open)return;
      const needle=templateNameKey(query.value);
      const options=[...templateSelect.options].filter(option=>option.value&&(!needle||templateNameKey(option.text).includes(needle)));
      status.textContent=options.length?options.length+(options.length===1?' saved formation':' saved formations'):'No saved formations match.';
      results.replaceChildren(...options.map(option=>{
        const button=document.createElement('button');button.type='button';button.className='button client-enamel';
        button.textContent=option.text;button.setAttribute('aria-pressed',String(templateSelect.value===option.value));
        button.addEventListener('click',()=>{
          templateSelect.value=option.value;templateSelect.dispatchEvent(new Event('change',{bubbles:true}));dialog.close();
        });
        return button;
      }));
    }
    trigger.addEventListener('click',()=>{query.value='';dialog.showModal();render();query.focus();});
    query.addEventListener('input',render);
    dialog.addEventListener('close',()=>trigger.focus({preventScroll:true}));
    source.after(trigger);source.classList.add('formation-mode-native');
    templatePickButton=trigger;refreshTemplatePicker=render;
  }
  const saveTemplates=(items,selected,message)=>{
    try{
      localStorage.setItem(templateKey,JSON.stringify(items));
      showTemplates(selected);savedStatus(message);
      return true;
    }catch{
      savedStatus('Couldn’t update saved formations in this browser. Your current draft did not change.');
      return false;
    }
  };
  const templateUnitNames=new Map();
  const resolveTemplateUnit=id=>{
    if(!templateUnitNames.has(id)){
      templateUnitNames.set(id,fetch('/api/v1/units/'+encodeURIComponent(id))
        .then(response=>response.ok?response.json():null)
        .then(unit=>typeof unit?.name==='string'?unit.name:null).catch(()=>null));
      if(templateUnitNames.size>72)templateUnitNames.delete(templateUnitNames.keys().next().value);
    }
    return templateUnitNames.get(id);
  };
  const showTemplatePreview=async(saved)=>{
    const sequence=++templatePreviewSequence;
    templateLoad.disabled=!saved;templateRename.disabled=templateRemove.disabled=!saved;
    templateManage.disabled=!saved;
    if(!saved&&manageDialog?.open)manageDialog.close();
    templatePreview.hidden=!saved;templatePreview.textContent='';
    if(!saved)return;
    const params=new URLSearchParams(saved.search);
    const mode=templateMode[params.get('mode')==='1'?1:4];
    const names=templateUnitKeys.map((key,i)=>{
      const value=params.get(key)?.trim();
      if(!value)return null;
      const cached=Array.isArray(saved.units)&&typeof saved.units[i]==='string'?saved.units[i].trim():'';
      const name=cached||value;
      const recordId=/^UN[_-][a-z0-9_-]+$/i.test(name)?name:null;
      return {value:recordId?'Loading unit name…':name,recordId};
    });
    const render=()=>mode+' · '+names.flatMap((item,i)=>item?[(i+1)+'. '+item.value]:[]).join(' · ');
    templatePreview.textContent=render();
    const unresolved=names.filter(item=>item?.recordId);
    if(!unresolved.length)return;
    await Promise.all(unresolved.map(async item=>{item.value=await resolveTemplateUnit(item.recordId)||'Name unavailable';}));
    if(sequence===templatePreviewSequence)templatePreview.textContent=render();
  };
  const showTemplates=(selected=templateSelect?.value||'')=>{
    if(!templateSelect)return;
    const items=templates();
    templateSelect.replaceChildren(new Option(items.length?'Choose a saved formation':'No saved formations',''),
      ...items.map(item=>new Option(item.name,templateNameKey(item.name))));
    templateSelect.disabled=!items.length;
    templateSelect.value=items.some(item=>templateNameKey(item.name)===selected)?selected:'';
    showTemplatePreview(selectedTemplate(items));refreshTemplatePicker();
  };
  templateSelect?.addEventListener('change',()=>{showTemplatePreview(selectedTemplate());refreshTemplatePicker();});
  if(templateLoad){
    const previewDialog=document.createElement('dialog');
    previewDialog.className='party-import-dialog';
    const heading=document.createElement('h3');heading.id='formation-saved-diff-title';heading.textContent='Load saved formation';heading.tabIndex=-1;
    previewDialog.setAttribute('aria-labelledby',heading.id);
    previewDialog.dataset.formationSavedDiff='';
    const summary=document.createElement('p');summary.setAttribute('role','status');
    const list=document.createElement('ol');list.className='party-import-slots';
    const actions=document.createElement('div');actions.className='formation-tools-actions';
    const cancel=document.createElement('button'),confirm=document.createElement('button');
    for(const button of [cancel,confirm]){button.type='button';button.className='button client-enamel';}
    cancel.textContent='Cancel';cancel.dataset.formationCancelLoad='';confirm.textContent='Load into draft';confirm.dataset.formationConfirmLoad='';
    const body=document.createElement('div');body.className='party-board-body';actions.append(cancel,confirm);body.append(heading,summary,list,actions);previewDialog.append(body);(partyForm.closest('[data-party-formation-editor]')??partyForm).after(previewDialog);
    let compareRequest=null;
    const clear=()=>{compareRequest?.abort();compareRequest=null;confirm.onclick=null;confirm.disabled=true;};
    cancel.addEventListener('click',()=>previewDialog.close());
    previewDialog.addEventListener('close',()=>{clear();templateLoad.focus({preventScroll:true});});
    const snapshot=async(url,signal)=>{
      if(!hasPartyUnit(url.searchParams))return {members:[]};
      const query=new URL(url);query.searchParams.set('view',privateRecommendations?'private-party-export':'party-export');
      const response=await fetch(query,{headers:{Accept:'application/json'},cache:'no-store',signal});
      if(!response.ok)throw Error('A saved lineup or the current draft could not be validated. Nothing changed.');
      const data=await response.json();
      if(!Array.isArray(data.members))throw Error('Could not compare the lineups. Nothing changed.');
      return data;
    };
    templateLoad.addEventListener('click',async()=>{
      const saved=selectedTemplate();
      if(!saved||previewDialog.open||previewPending)return;
      const destination=new URL(partyForm.action);destination.search=saved.search;
      const current=partyUrl();
      if(league){
        destination.searchParams.set('mode','4');
        for(const key of [...destination.searchParams.keys()])if(/^commander(?:-|$)|^p[45]-|^p[2-3]-commander/.test(key))destination.searchParams.delete(key);
      }
      if(samePartyQuery(current.search,destination.search)){savedStatus(saved.name+' is already loaded.');return;}
      clear();const run=new AbortController();compareRequest=run;
      const stale='The draft or saved formation changed. Close and preview again before loading.';
      let draft;
      try{draft=localStorage.getItem(partyStorageKey);}catch{savedStatus('Could not verify the current draft. Nothing changed.');return;}
      const currentMode=league||current.searchParams.get('mode')!=='1'?4:1,
        nextMode=league||destination.searchParams.get('mode')!=='1'?4:1;
      const isCurrent=()=>{try{return !previewPending&&samePartyQuery(partyUrl().search,current.search)&&localStorage.getItem(partyStorageKey)===draft&&
        selectedTemplate()?.search===saved.search;}catch{return false;}};
      summary.textContent='Checking exact slot and loadout differences.';list.replaceChildren();
      previewDialog.showModal();cancel.focus();
      try{
        const [before,after]=await Promise.all([snapshot(current,run.signal),snapshot(destination,run.signal)]);
        const a=new Map(before.members.map(row=>[row.slot,row])),b=new Map(after.members.map(row=>[row.slot,row]));
        const slots=Array.from({length:Math.max(currentMode===1?5:3,nextMode===1?5:3)},(_,i)=>i+1);
        const items=await Promise.all(slots.map(async slot=>{
          const left=a.get(slot),right=b.get(slot),one=left?.loadout?.unit,two=right?.loadout?.unit;
          const names=await Promise.all([one,two].map(id=>id?resolveTemplateUnit(id).then(name=>name||id):'Empty'));
          const row=document.createElement('li'),label=document.createElement('strong'),detail=document.createElement('span'),diff=document.createElement('small');
          label.textContent='Slot '+slot;detail.textContent=one===two?names[0]:names.join(' → ');
          diff.textContent=partyImportDelta(left,right);diff.dataset.formationSavedDelta='';row.append(label,detail,diff);return row;
        }));
        if(compareRequest!==run||!previewDialog.open)return;
        const mode=currentMode===nextMode?templateMode[nextMode]:templateMode[currentMode]+' → '+templateMode[nextMode];
        const skipped=league&&['p4-unit','p5-unit'].some(k=>new URLSearchParams(saved.search).has(k));
        summary.textContent=isCurrent()?'“'+saved.name+'” · '+mode+'. Named saves will not change.'+
          (skipped?' WBEL does not load slots 4 or 5.':''):stale;
        list.replaceChildren(...items);
        confirm.disabled=!isCurrent();
        confirm.onclick=()=>{
          if(!isCurrent()){summary.textContent=stale;confirm.disabled=true;return;}
          if(!rememberParty(destination,false,true)){summary.textContent='The browser could not save this draft. Nothing changed.';return;}
          try{queueDamageFormationLoad(localStorage,destination.search);}catch{}
          restoringParty=true;location.assign(destination);
        };
      }catch(err){
        if(compareRequest===run){summary.textContent=err.message||'Could not verify the comparison. Nothing changed.';confirm.disabled=true;}
      }
    });
  }
  const nameDialog=document.querySelector('[data-formation-name-dialog]');
  const nameForm=nameDialog?.querySelector('[data-formation-name-form]');
  const nameField=nameForm?.elements.namedItem('name');
  const nameError=nameForm?.querySelector('[data-formation-name-error]');
  const nameTitle=nameDialog?.querySelector('#formation-name-title');
  const nameSubmit=nameForm?.querySelector('[data-formation-name-submit]');
  let namedAction, namedOpener;
  const nameIssue=message=>{nameError.textContent=message;nameError.hidden=!message;};
  const openNameDialog=(action,opener)=>{
    if(!nameDialog||nameDialog.open)return;
    namedAction=action;namedOpener=opener;
    nameTitle.textContent=action.kind==='rename'?'Rename saved formation':'Save a named formation';
    nameSubmit.textContent=action.kind==='rename'?'Rename':'Save copy';
    nameField.value=action.initial||'';nameIssue('');
    nameDialog.showModal();nameField.focus();nameField.select();
  };
  nameDialog?.addEventListener('close',()=>{namedAction=null;namedOpener?.focus({preventScroll:true});});
  nameField?.addEventListener('input',()=>nameIssue(''));
  nameForm?.addEventListener('submit',event=>{
    event.preventDefault();if(!namedAction)return;
    const name=templateName(nameField.value),key=templateNameKey(name);
    if(!key){nameIssue('Enter a formation name.');return;}
    const items=templates(),existing=items.findIndex(item=>templateNameKey(item.name)===key);
    if(namedAction.kind==='rename'){
      const original=items.findIndex(item=>templateNameKey(item.name)===namedAction.key);
      if(original<0){nameIssue('That saved formation is no longer available.');return;}
      if(existing>=0&&existing!==original){nameIssue('That name is already used. Choose another.');return;}
      items[original]={...items[original],name};
      if(saveTemplates(items,key,'Renamed saved formation to “'+name+'”.'))nameDialog.close();
      else nameIssue('Couldn’t rename this formation. Browser storage may be unavailable.');
      return;
    }
    if(existing>=0&&!window.confirm('Replace saved formation “'+items[existing].name+'” with the current draft?'))return;
    if(existing<0&&items.length>=24){nameIssue('You can save up to 24 formations. Reuse a name to replace one.');return;}
    const {search,units}=namedAction;
    items.splice(existing<0?items.length:existing,existing<0?0:1,{name,search,units});
    if(saveTemplates(items,key,'Saved “'+name+'” in this browser.'))nameDialog.close();
    else nameIssue('Couldn’t save this formation. Browser storage may be unavailable.');
  });
  templateManage?.addEventListener('click',()=>{
    const selected=selectedTemplate();
    if(!selected||!manageDialog||manageDialog.open)return;
    manageName.textContent=selected.name;
    manageDialog.showModal();
  });
  templateRename?.addEventListener('click',()=>{
    const items=templates(),selected=selectedTemplate(items);
    if(!selected)return;
    if(manageDialog?.open)manageDialog.close();
    openNameDialog({kind:'rename',initial:selected.name,key:templateNameKey(selected.name)},templateManage);
  });
  templateRemove?.addEventListener('click',()=>{
    const items=templates(),selected=selectedTemplate(items);
    if(!selected||!window.confirm('Remove saved formation “'+selected.name+'” from this browser? Your current party will stay as it is.'))return;
    if(saveTemplates(items.filter(item=>item!==selected),'','Removed saved formation “'+selected.name+'”.')){
      if(manageDialog?.open)manageDialog.close();(templatePickButton?.disabled?document.querySelector('[data-formation-command=save]'):templatePickButton??templateSelect)?.focus();
    }
  });
  if(templateSelect)window.addEventListener('storage',event=>{if(event.key===templateKey||event.key===null)showTemplates();});
  showTemplates();
  const fileInput=partyForm.querySelector('[data-party-file]');
  const boardDialog=document.querySelector('.party-board-dialog');
  const boardBody=boardDialog?.querySelector('.party-board-body');
  const slotField=(number,key)=>partyForm.elements.namedItem(number===1?key:'p'+number+'-'+key);
  const abilitySet=createPartyAbilitySet(partyForm,slotField);
  const updateMemberControls=(number,hasUnit)=>{
    const member=partyForm.querySelector('[data-party-member="'+number+'"]');
    if(!member)return;
    const stats=member.querySelector('[data-party-member-stats]');
    if(stats)stats.hidden=!hasUnit||typeof statsDialog?.showModal!=='function';
    const equipmentReport=member.querySelector('[data-party-bestowed]');
    if(equipmentReport)equipmentReport.hidden=!hasUnit;
    const browse=member.querySelector('[data-party-pick="unit"]');
    if(browse&&!browse.classList.contains('party-picker-label'))browse.hidden=hasUnit;
  };
  for(const member of partyForm.querySelectorAll('[data-party-member]')){
    const number=Number(member.dataset.partyMember);
    updateMemberControls(number,!!slotField(number,'unit')?.value);
  }

  syncFormationTools([...partyForm.querySelectorAll('[data-party-unit-selection]')].some(input=>input.value.trim()),
    [...partyForm.querySelectorAll('input[type="search"]')].some(input=>input.value.trim()));
  formationCommands.forEach(button=>button.addEventListener('click',()=>{
    const command=button.dataset.formationCommand;
    if(command==='bonuses'){
      if(!abilitiesDialog||abilitiesDialog.open)return;
      abilitiesReturn=button;
      syncAbilitiesUnits();
      if(!abilitiesSlot)return;
      inspect.value=abilitiesSlot;
      abilitiesBody.replaceChildren();
      abilitiesStatus.textContent='Loading party abilities…';
      abilitiesDialog.showModal();
      schedule();return;
    }
    if(command==='copy'){copy.click();return;}
    if(command==='import'){importButton.click();return;}
    if(command==='export'){exportButton.click();return;}
    if(command==='save'){
      const source=partyUrl();
      if((!shareable&&!privateCanSave())||previewPending||!hasPartyUnit(source.searchParams))return;
      if(source.search.length>16000){formationFeedback.textContent='This build is too large to save in the browser. Export it as JSON instead.';return;}
      const units=templateUnitKeys.map((key,i)=>source.searchParams.get(key)?slotField(i+1,'unit').value.trim():null);
      openNameDialog({kind:'save',search:source.search,units},button);
      return;
    }
    if(command==='clear'&&disbandDialog&&!disbandDialog.open){
      disbandOpener=button;
      disbandDialog.returnValue='';
      disbandDialog.showModal();
    }
  }));
  const disbandDialog=document.querySelector('.formation-disband-dialog');
  let disbandOpener;
  disbandDialog?.addEventListener('close',()=>{
    if(disbandDialog.returnValue!=='disband'){disbandOpener?.focus({preventScroll:true});return;}
    const destination=partyUrl();
    try{
      if(!viewingSharedParty&&destination.search.length<=16000&&destination.search)
        sessionStorage.setItem(disbandUndoKey,JSON.stringify({search:destination.search,reserve:localStorage.getItem(questReserveKey)}));
    }catch{}
    for(const key of [...destination.searchParams.keys()])if(!['mode','gear-upgrade','vision-mastery','elder-awoken','account-mastery60','account-light60'].includes(key)&&!key.startsWith('statue-'))destination.searchParams.delete(key);
    try{if(!viewingSharedParty)localStorage.removeItem(questReserveKey);}catch{}
    rememberParty(destination,true);restoringParty=true;location.assign(destination);
  });
  const boardUse=boardDialog?.querySelector('[data-party-board-use]');
  const importDialog=document.querySelector('.party-import-dialog[aria-labelledby=party-import-title]');
  const linkDialog=document.querySelector('.party-link-dialog');
  const boardStates=new Map();
  // A player's unlocked choice belongs to the Esper, not the formation slot.
  // Imported/shared builds retain their explicit boards and never read/write this preference.
  const esperPlanKey='visions-workshop:esper-board-plans:v1';
  const validEsperPlan=plan=>plan&&typeof plan.stage==='string'&&/^\d{1,2}$/.test(plan.stage)&&
    typeof plan.nodes==='string'&&/^(?:\d{1,5}(?:,\d{1,5})*)?$/.test(plan.nodes)&&plan.nodes.length<=1500;
  const readEsperPlans=()=>{
    try{
      const data=JSON.parse(localStorage.getItem(esperPlanKey)||'{}');
      return new Map(Object.entries(data&&typeof data==='object'&&!Array.isArray(data)?data:{}).slice(-200)
        .filter(([id,plan])=>/^[A-Z0-9_]{1,80}$/i.test(id)&&validEsperPlan(plan)));
    }catch{return new Map();}
  };
  const saveEsperPlan=(id,plan)=>{
    if(viewingSharedParty||!/^[A-Z0-9_]{1,80}$/i.test(id)||!validEsperPlan(plan))return;
    try{
      const plans=readEsperPlans();plans.delete(id);plans.set(id,plan);
      localStorage.setItem(esperPlanKey,JSON.stringify(Object.fromEntries([...plans].slice(-200))));
    }catch{storageFailed();}
  };
  const trustDialog=document.querySelector('.party-truststones-dialog');
  const trustBody=trustDialog?.querySelector('[data-party-truststones-body]');
  const trustUse=trustDialog?.querySelector('[data-party-truststones-use]');
  const trustStates=new Map();
  // Match the in-game equipment sheet row for row, including keyboard order.
  const observedTmrLabels={hp:'HP',hit:'ACC',mp:'TP',avd:'EVADE',ap:'AP',spd:'AGI',atk:'ATK',dex:'DEX',
    mag:'MAG',crt:'CRIT',def:'DEF',crta:'CEVA',mnd:'SPR',luk:'Luck'};
  function renderObservedTmrEditor(state,container){
    const record=String(state.value||'').split(':').at(-1);
    const values=new Map(record.split(',').map(part=>part.split('=')));
    const details=document.createElement('details');
    details.className='truststone-observed';
    const summary=document.createElement('summary');summary.textContent='Exact TMR stats'+(state.value?' · entered':'');
    const help=document.createElement('p');
    help.textContent='Optional: enter the TMR’s stats with individual stones included, but without set or perk bonuses. Leave blanks to use max recorded values.';
    const fields=document.createElement('div');fields.className='truststone-observed-fields';
    const controls=Object.entries(observedTmrLabels).map(([key,name])=>{
      const label=document.createElement('label'),input=document.createElement('input');
      input.type='number';input.min='-99999';input.max='99999';input.step='1';input.inputMode='numeric';input.placeholder='Max';
      if(values.has(key))input.value=values.get(key);
      label.append(name,input);fields.append(label);
      return [key,input];
    });
    details.append(summary,help,fields);
    container.append(details);
    return {
      read(){
        const invalid=controls.find(([,input])=>!input.validity.valid);
        if(invalid){details.open=true;invalid[1].reportValidity();return null;}
        return controls.filter(([,input])=>input.value!=='').map(([key,input])=>key+'='+Number(input.value)).join(',');
      },
      useForSelection(saved){
        for(const [key,input] of controls)input.value=saved?values.get(key)||'':'';
        summary.textContent='Exact TMR stats'+(saved&&state.value?' · entered':'');
        help.textContent=!saved&&state.value?'The saved TMR numbers included the previous stones. Enter the new combined TMR stats here, or leave blank to use the new stones’ max recorded values.':
          'Optional: enter the TMR’s stats with individual stones included, but without set or perk bonuses. Leave blanks to use max recorded values.';
      }
    };
  }

  const trustValue=control=>String(control.dataset.workshopDraft==='true'?control.dataset.workshopCommitted:control.value).trim().toLowerCase();
  let trustRequest=0,trustController=null;
  trustDialog?.addEventListener('close',()=>{
    trustRequest++;trustController?.abort();trustController=null;trustBody?.removeAttribute('aria-busy');
  });
  for(const button of partyForm.querySelectorAll('[data-party-truststones]')){
    const n=Number(button.dataset.partyTruststones);
    const tmr=slotField(n,'gear3'),stones=slotField(n,'trust-stones'),perks=slotField(n,'trust-perks'),observed=slotField(n,'gear3-observed');
    trustStates.set(n,{id:button.dataset.tmrId,name:trustValue(tmr)});
    tmr.addEventListener('input',()=>{
      const state=trustStates.get(n);
      button.disabled=!state?.id||state.name!==trustValue(tmr);
    });
    button.addEventListener('click',async()=>{
      if(!trustDialog||!trustBody||!trustUse||button.disabled)return;
      const turn=++trustRequest,tmrId=button.dataset.tmrId;
      let draft,observedEditor;
      const savedStoneKey=stones.value;
      const selectionKey=selected=>selected.some(Boolean)?selected.join(','):'';
      let draftStoneKey=savedStoneKey;
      trustDialog.querySelector('h2').textContent='Unit '+n+' · '+tmr.value+' Truststones';
      trustBody.textContent='Loading Truststones…';trustUse.disabled=true;
      const currentTmrMatches=()=>turn===trustRequest&&trustDialog.open&&button.dataset.tmrId===tmrId&&
        trustStates.get(n)?.name===trustValue(tmr);
      const applyTruststones=(intent)=>{
        if(!draft||!currentTmrMatches())return;
        // An observed TMR total already includes its original raw stones.
        // On a different composition, it must not mask the new stone stats.
        if(observed){
          const value=intent==='paste'?(draftStoneKey===savedStoneKey?observed.value:''):observedEditor?.read()??null;
          if(value===null)return;
          observed.dataset.observedId=value?tmrId:'';
          observed.value=value;
        }
        stones.value=draftStoneKey;
        perks.value=draft.perks.some(Boolean)?draft.perks.join(','):'';
        trustDialog.close();partyTouched=true;rememberCurrentParty(true);schedule();button.focus();
        if(intent==='paste')status.textContent='Truststones pasted and applied.';
      };
      trustUse.onclick=()=>applyTruststones('edit');
      const loadTrust=async()=>{
        const controller=new AbortController();
        trustController?.abort();trustController=controller;
        trustBody.textContent='Loading Truststones…';
        trustBody.setAttribute('aria-busy','true');
        try{
          const url=partyUrl();url.searchParams.set('view','party-materia');url.searchParams.set('member',String(n));
          const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});
          if(!response.ok)throw Error('Truststones unavailable');
          const data=await response.json();
          if(turn!==trustRequest||!trustDialog.open||button.dataset.tmrId!==tmrId)return;
          renderTruststoneEditor(data,trustBody,stones.value.split(','),perks.value.split(','),(stones,perks,intent)=>{
            const nextKey=selectionKey(stones);
            if(intent!=='initial'&&nextKey!==draftStoneKey)observedEditor?.useForSelection(nextKey===savedStoneKey);
            draftStoneKey=nextKey;
            draft={stones,perks};trustUse.disabled=false;
            if(intent==='paste')applyTruststones(intent);
          },true,currentTmrMatches);
          if(observed)observedEditor=renderObservedTmrEditor(observed,trustBody);
        }catch(error){
          if(error.name==='AbortError'||turn!==trustRequest||!trustDialog.open)return;
          const note=document.createElement('p');note.textContent='Couldn’t load Truststones. Your existing choices haven’t changed.';
          const retry=document.createElement('button');retry.type='button';retry.className='button client-enamel';retry.textContent='Retry';retry.onclick=loadTrust;
          trustBody.replaceChildren(note,retry);retry.focus();
        }finally{
          if(trustController===controller){trustController=null;trustBody.removeAttribute('aria-busy');}
        }
      };
      trustDialog.showModal();await loadTrust();
    });
  }

  const normalizeEsper=value=>{
    const text=String(value??'').trim();
    return (text.match(/\[([A-Z0-9_]+)\]$/)?.[1]||text).toLocaleLowerCase('en');
  };
  const selectedEsper=(number)=>{
    const input=slotField(number,'esper');
    return normalizeEsper(input.dataset.workshopDraft==='true'?input.dataset.workshopCommitted:input.value);
  };
  partyForm.workshopApplyEsperRoute=(n,value,route)=>{
    const input=slotField(n,'esper'),stage=slotField(n,'esper-stage'),nodeField=slotField(n,'esper-board'),rank=slotField(n,'esper-resonance');
    const state=boardStates.get(n),want=route?.expected;
    if(!input||!state||!want)return false;
    const stable=label=>{const key=normalizeEsper(label);
      return normalizeEsper(nativeChoices?.espers?.find(([id,title])=>[normalizeEsper(id),normalizeEsper(title)].includes(key))?.[0]||key);};
    const previous=stable(selectedEsper(n)),next=stable(value);
    if(previous!==stable(want.id)||next!==stable(route.id)||
      String(stage.value||'')!==want.stage||JSON.stringify(esperRouteIds(nodeField.value))!==JSON.stringify(want.nodes)||
      !Array.isArray(route.nodes)||!route.nodes.length)return false;
    if(previous!==next){
      if(state.id)state.plans.set(state.id,{stage:stage.value,nodes:nodeField.value,resonance:rank.value});
      rank.value='';
      const tier=slotField(n,'esper-tier');if(tier)tier.value='';
    }
    state.id=route.id;state.name=normalizeEsper(value);
    input.value=value;
    if(input.dataset.workshopDraft==='true'){
      input.dataset.workshopDraft='false';input.dataset.workshopCommitted=value;
    }
    stage.disabled=false;stage.value=String(route.stage);nodeField.value=route.nodes.join(',');
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    return true;
  };
  // Commit both slots before recalculating or saving. Copy the item's settings,
  // not the previous unit's Esper resonance.
  partyForm.workshopMovePickedItem=({from,fromKey,to,toKey,fromValue,toValue,itemId,value,typed})=>{
    const fromInput=slotField(from,fromKey),toInput=slotField(to,toKey);
    if(!fromInput||!toInput||fromInput===toInput||!fromValue||fromInput.value!==fromValue||toInput.value!==toValue)return false;
    const gear=/^gear[123]$/.test(fromKey)&&/^gear[123]$/.test(toKey);
    const esper=fromKey==='esper'&&toKey==='esper';
    const card=/^card[12]$/.test(fromKey)&&/^card[12]$/.test(toKey);
    if(!gear&&!esper&&!card)return false;
    const set=(control,next)=>{
      if(!control)return;
      control.value=next;
      if(control.dataset.workshopDraft==='true'){control.dataset.workshopDraft='false';control.dataset.workshopCommitted=next;}
    };
    const source=key=>slotField(from,key),target=key=>slotField(to,key);
    const get=control=>control?.value||'';
    if(gear){
      const fromType=get(source(fromKey+'-type')),type=typed||fromType;
      for(const suffix of ['-tier','-type','-observed']){
        const a=source(fromKey+suffix),b=target(toKey+suffix);
        const carry=suffix==='-type'?type:suffix==='-observed'&&type!==fromType?'':get(a);
        set(b,carry);set(a,'');
        if(suffix==='-observed'){if(b)b.dataset.observedId=carry?itemId:'';if(a)a.dataset.observedId='';}
      }
      if(fromKey==='gear3'&&toKey==='gear3')for(const field of ['trust-stones','trust-perks']){set(target(field),get(source(field)));set(source(field),'');}
    }else if(esper){
      const fromState=boardStates.get(from),toState=boardStates.get(to);
      if(!fromState||!toState)return false;
      const plan=n=>({stage:get(slotField(n,'esper-stage')),nodes:get(slotField(n,'esper-board')),resonance:get(slotField(n,'esper-resonance'))});
      const old=plan(from),known=toState.plans.get(itemId);
      if(fromState.id)fromState.plans.set(fromState.id,old);
      if(toState.id)toState.plans.set(toState.id,plan(to));
      set(target('esper-stage'),old.stage);set(target('esper-board'),old.nodes);set(target('esper-resonance'),known?.resonance||'');
      target('esper-stage').disabled=false;
      set(target('esper-tier'),get(source('esper-tier')));
      for(const field of ['esper-stage','esper-board','esper-resonance','esper-tier'])set(source(field),'');
      fromState.id=fromState.name='';toState.id=itemId;toState.name=normalizeEsper(value);
    }
    set(fromInput,'');set(toInput,value);
    for(const control of [fromInput,toInput])control.dispatchEvent(new Event('input',{bubbles:true}));
    partyTouched=true;rememberCurrentParty(true);schedule(0);return true;
  };
  const nativeChoices=partyNativeChoiceData(partyForm);
  // Serialize exact picker identities for the private preview, not English labels.
  // Full labels include Option N where native records share an English name.
  const privateChoices=new Map();
  if(nativeChoices&&partyForm.hasAttribute('data-workbench-private')){
    for(const [bucket,rows] of Object.entries(nativeChoices)){
      const exact=new Map();
      for(const [id,label] of rows){
        const key=label.trim();
        exact.set(key,exact.has(key)&&exact.get(key)!==id?null:id);
      }
      privateChoices.set(bucket,exact);
    }
  }
  const privateChoiceId=(field,value)=>{
    const key=field.replace(/^p[2-5]-/,'');
    const bucket={unit:'units',gear1:'equipment',gear2:'equipment',gear3:'tmr',esper:'espers',card1:'cards',card2:'cards'}[key];
    return bucket&&privateChoices.get(bucket)?.get(value.trim());
  };
  preparePartyNativeChoices(partyForm,nativeChoices);
  const formationUnitIds=new Map(nativeChoices?nativeChoices.units.map(([id,value])=>[value.trim(),id]):[...partyForm.querySelectorAll('#team-units option[data-party-unit-id]')]
    .map(option=>[option.value.trim(),option.dataset.partyUnitId]));
  const clearGearOnSwap=preparePartyGearSwap(partyForm,nativeChoices);
  let swapFeedback='';
  const partyUrl=()=>{
    const url=new URL(partyForm.action);
    for(const [key,current] of new FormData(partyForm)){
      if(key.startsWith('picker-'))continue;
      const control=partyForm.elements.namedItem(key);
      const value=control?.dataset?.workshopDraft==='true'?control.dataset.workshopCommitted:current;
      if(typeof value!=='string'||!value.trim())continue;
      const boardKey=key.match(/^(?:p([2-5])-)?esper-(?:board|stage|resonance)$/);
      if(boardKey){
        const slot=Number(boardKey[1]||1),state=boardStates.get(slot);
        const current=selectedEsper(slot);
        if(!current||state&&current!==state.name&&current!==normalizeEsper(state.id))continue;
      }
      const recordId=value.match(/\[([A-Z0-9_]+)\]$/)?.[1];
      const unitId=/^(?:p[2-5]-)?unit$/.test(key)?formationUnitIds.get(value.trim()):null;
      const boundId=control?.dataset?.observedId;
      url.searchParams.set(key,boundId?boundId+':'+value.trim():recordId||privateChoiceId(key,value)||unitId||value.trim());
    }
    return url;
  };
  partyForm.workshopBuildUrl=partyUrl;
  // A display name is not the identity of a gear/craft variant. Keep the server
  // path for this exact form state, never for a changed or unvalidated build.
  const initialCanonical=partyForm.dataset.partyCanonicalPath;
  let validatedDraft=initialCanonical?{query:partyUrl().search,url:new URL(initialCanonical,location.href)}:null;
  const validatedDraftUrl=()=>{
    const draft=partyUrl();
    return validatedDraft&&samePartyQuery(draft.search,validatedDraft.query)?validatedDraft.url:draft;
  };
  labPin?.addEventListener('click',async()=>{
    if(!shareable||previewPending)return;
    const url=partyUrl(),mode=league?'4':modeControl.value;
    const feedback=document.querySelector('[data-formation-lab-feedback]');
    if(!['1','4'].includes(mode)||!hasPartyUnit(url.searchParams)||url.search.length>16000){
      if(feedback)feedback.textContent='Choose a supported Formation mode and a valid loadout before opening Matchup Lab.';
      return;
    }
    let draft;
    try{draft=localStorage.getItem(partyStorageKey);}catch{
      if(feedback)feedback.textContent='Storage unavailable. Could not verify the current draft.';
      return;
    }
    const initial=url.search;
    url.searchParams.set('mode',mode);
    url.searchParams.set('view','lab-pin');
    labPin.disabled=true;
    if(feedback)feedback.textContent='Verifying exact Formation selections.';
    try{
      const response=await fetch(url,{headers:{Accept:'application/json'},cache:'no-store'});
      const snapshot=await response.json();
      if(!response.ok)throw Error(snapshot.error||'Could not verify this Formation.');
      if(previewPending||!shareable||partyUrl().search!==initial)throw Error('The Formation changed while pinning. Try again when the preview is ready.');
      if(snapshot?.v!==1||snapshot.mode!==mode||Boolean(snapshot.formation==='/wbel/formation')!==league||typeof snapshot.search!=='string'||!snapshot.search.startsWith('?')||snapshot.search.length>16000)
        throw Error('Could not verify this Formation.');
      if(localStorage.getItem(partyStorageKey)!==draft)throw Error('Draft changed while pinning. Reopen Formation.');
      sessionStorage.setItem('visions-workshop:guided-pin:v1',JSON.stringify({draft,search:snapshot.search,mode,formation:league?'/wbel/formation':'/party-formation'}));
      sessionStorage.setItem('visions-workshop:formation-lab-baseline:v1',JSON.stringify(snapshot));
      location.assign('/matchup-lab?from='+(location.pathname==='/formation-beta'&&location.origin==='http://127.0.0.1:4200'?'formation-beta':'formation'));
    }catch(err){
      if(feedback)feedback.textContent=err instanceof Error?err.message:'This tab could not pin the build. Your saved formations are unchanged.';
    }finally{syncExportControls();}
  });
  initWorkshopUnitBuilds(partyForm,partyUrl,destination=>{
    rememberParty(destination);restoringParty=true;location.assign(destination);
  });
  const bestowedDialog=document.querySelector('.party-bestowed-dialog');
  if(bestowedDialog&&typeof bestowedDialog.showModal==='function'){
    const body=bestowedDialog.querySelector('[data-party-bestowed-body]');
    let activeBestowed,returnButton;
    bestowedDialog.addEventListener('close',()=>{
      activeBestowed?.abort();
      if(returnButton?.isConnected)returnButton.focus({preventScroll:true});
    });
    document.querySelector('.team-builder')?.addEventListener('click',async event=>{
      const button=event.target.closest('[data-party-bestowed]');
      if(!button||bestowedDialog.open)return;
      const url=partyUrl();
      url.searchParams.set('view','party-bestowed');
      url.searchParams.set('member',button.dataset.partyBestowed);
      const controller=new AbortController();
      activeBestowed=controller;
      returnButton=button;
      const status=document.createElement('p');
      status.setAttribute('role','status');
      status.textContent='Loading own equipment…';
      body.replaceChildren(status);
      body.scrollTop=0;
      bestowedDialog.showModal();
      try{
        const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/json'}});
        if(!response.ok)throw new Error('Bestowed effects request failed');
        const report=await response.json();
        if(typeof report.html!=='string')throw new Error('Invalid bestowed effects response');
        if(!controller.signal.aborted&&bestowedDialog.open)body.innerHTML=report.html;
      }catch(error){
        if(!controller.signal.aborted&&bestowedDialog.open)status.textContent='Could not load own equipment. Close and reopen to retry.';
      }
    });
  }
  const commanderDialog=document.querySelector('.commander-dialog');
  if(commanderDialog){
    const find=sel=>commanderDialog.querySelector(sel);
    const grid=find('[data-commander-grid]'), preview=find('[data-commander-preview]'), state=find('[data-commander-status]');
    const query=find('[data-commander-query]'), sort=find('.commander-sort'), targetsOnly=find('[data-commander-targets-only]');
    const set=find('[data-commander-set]'), name=find('[data-commander-name]'), modeLabel=find('[data-commander-mode-label]');
    const remove=find('[data-commander-picker-clear]');
    remove?.addEventListener('click',()=>{draft='';draw();set.focus();});
    let candidates=null,draft='',request=null,opener=null;
    const make=(tag,value='',cls='')=>{
      const node=document.createElement(tag);node.textContent=value;if(cls)node.className=cls;return node;
    };
    const portrait=(src,alt)=>{
      if(!src||!src.startsWith('/art/'))return make('span',alt.slice(0,1),'commander-monogram');
      const img=make('img');img.src=src;img.alt=alt;img.loading='lazy';return img;
    };
    const draw=()=>{
      if(!candidates)return;
      const needle=query.value.trim().toLocaleLowerCase();
      const rows=candidates.rows.filter(row=>(!needle||row.name.toLocaleLowerCase().includes(needle))&&(!targetsOnly.checked||row.targetCount));
      rows.sort((a,b)=>(sort.querySelector(':checked')?.value==='targets'?b.targetCount-a.targetCount||Number(b.countComplete)-Number(a.countComplete):0)||a.name.localeCompare(b.name));
      const current=candidates.rows.find(row=>row.id===draft);
      if(remove)remove.hidden=!draft;
      grid.replaceChildren(...rows.map(row=>{
        const b=make('button','','commander-choice');b.type='button';
        b.dataset.commanderPick=row.id;b.setAttribute('aria-pressed',String(row.id===draft));
        const count=row.countComplete?String(row.targetCount):row.targetCount?'≥'+row.targetCount:'—';
        b.setAttribute('aria-label',row.name+(row.slot?', Member '+row.slot:'')+', '+
          (row.countComplete?count+' effect matches':row.targetCount?'at least '+row.targetCount+' effect matches':'effect match count not verified'));
        b.append(make('small',row.id===commanderControl.value?'CMDR':row.slot?'Member '+row.slot:'','commander-card-badge'),
          portrait(row.portrait,row.name),make('strong',row.name),make('span',count,'commander-count'));
        return b;
      }));
      state.textContent=rows.length?rows.length+(rows.length===1?' commander':' commanders'):'No commanders match those filters.';
      name.textContent=current?.name||'No commander';
      modeLabel.textContent=current?'Applicable Game Mode · '+current.mode:'';
      set.disabled=draft===commanderControl.value||!!current?.slot||current?.activeInMode===false;
      preview.replaceChildren();
      if(!current){preview.append(make('p','No Commander effects.'));return;}
      const showTargets=slots=>{
        const party=make('div','','commander-targets');party.append(make('span','Target:'));
        for(const member of candidates.party){
          const active=slots.includes(member.slot), icon=make('span','','commander-target');
          icon.dataset.eligible=String(active);
          icon.title=member.name+(active?' · verified target':' · not shown as a verified target');
          icon.append(portrait(member.portrait,icon.title));party.append(icon);
        }
        return party;
      };
      for(const group of current.effectGroups){
        const panel=make('section','','commander-effect-panel');
        panel.append(make('h3','Commander Effect'));
        if(group.restriction)panel.append(make('p',group.restriction,'commander-restriction'));
        else if(!group.complete)panel.append(make('small','Target rule unverified'));
        panel.append(showTargets(group.targets));
        const list=make('ul','','commander-effect-list');
        for(const row of current.effects.filter(row=>row.group===group.group))list.append(make('li',row.name+' '+row.amount));
        if(list.childElementCount)panel.append(list);
        preview.append(panel);
      }
      if(current.activeInMode===false)preview.append(make('p','This Commander only applies in Quest.'));
      if(current.slot)preview.append(make('p','Remove this unit from the deployed party before setting it as commander.'));
      const ability=make('section','','commander-ability');
      ability.append(make('h3','Commander Ability'));
      if(current.action){
        if(current.action.restriction)ability.append(make('p',current.action.restriction,'commander-restriction'));
        if(current.action.side==='enemy')ability.append(make('p','Targets the opposing party.'));
        else ability.append(showTargets(current.abilityTargets));
        ability.append(make('strong',current.action.name),make('p',current.action.description||'No description in the archive.'));
      }
      else ability.append(make('p','No ability description available.'));
      preview.append(ability);
      if(!current.countComplete)preview.append(make('small','Unverified recipients are not included in the count.'));
    };
    for(const button of document.querySelectorAll('[data-open-commander]'))button.addEventListener('click',async()=>{
      opener=button;draft=commanderControl.value;query.value='';targetsOnly.checked=false;candidates=null;
      if(remove)remove.hidden=true;
      set.disabled=true;grid.replaceChildren();preview.replaceChildren();name.textContent='';modeLabel.textContent='';
      state.textContent='Loading commanders…';const pending=new AbortController();request=pending;
      commanderDialog.showModal();
      if(!matchMedia('(pointer: coarse)').matches)query.focus({preventScroll:true});
      try{
        const url=partyUrl();url.searchParams.set('view','commander-picker');
        const response=await fetch(url,{signal:pending.signal,headers:{Accept:'application/json'}});
        if(!response.ok)throw Error('Could not load commanders.');
        const data=await response.json();
        if(request!==pending||!commanderDialog.open)return;
        candidates=data;draw();
      }catch(err){if(!pending.signal.aborted)state.textContent='Could not load commanders. Close and try again.';}
    });
    grid.addEventListener('click',event=>{
      const button=event.target.closest('[data-commander-pick]');
      if(!button)return;
      draft=button.dataset.commanderPick;draw();
      [...grid.querySelectorAll('[data-commander-pick]')].find(node=>node.dataset.commanderPick===draft)?.focus({preventScroll:true});
    });
    query.addEventListener('input',draw);sort.addEventListener('change',draw);targetsOnly.addEventListener('change',draw);
    set.addEventListener('click',()=>{
      if(set.disabled)return;
      commanderControl.value=draft;commanderDialog.close();
      commanderControl.dispatchEvent(new Event('change',{bubbles:true}));
    });
    commanderDialog.addEventListener('close',()=>{request?.abort();request=null;opener?.focus({preventScroll:true});});
  }
  const rememberCurrentParty=(allowEmpty=false)=>{
    // An invalid field is work in progress, not a replacement for the last usable draft.
    if((validation?.dataset.blocking==='true')||partyForm.querySelector('[aria-invalid="true"]'))return;
    const url=validatedDraftUrl();
    const hasInput=[...partyForm.querySelectorAll('input[type="search"]')].some(input=>
      String(input.dataset.workshopDraft==='true'?input.dataset.workshopCommitted:input.value).trim());
    if(hasPartyUnit(url.searchParams)||!hasInput)rememberParty(url,allowEmpty);
  };
  const messageFrom=(reply,fallback)=>[reply.error||fallback,...(Array.isArray(reply.details)?reply.details:[])].filter(Boolean).join(' ');
  exportButton.addEventListener('click',async()=>{
    if(!shareable||previewPending||exportPending)return;
    exportPending=true;syncExportControls();
    status.textContent='Preparing party JSON…';
    try{
      const url=partyUrl();url.searchParams.set('view','party-export');
      const response=await fetch(url,{headers:{Accept:'application/json'}});
      if(!response.ok)throw Error(messageFrom(await response.json(),'Could not export the party.'));
      const href=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');link.href=href;link.download='visions-workshop-'+({1:'quest',2:'arena',3:'guild-war',4:'guild-war-arena'}[partyForm.elements.namedItem('mode').value]||'party')+'.json';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
      status.textContent='Party JSON downloaded. Includes equipped supports, Esper boards, Truststones, and reincarnation.';
      if(formationFeedback)formationFeedback.textContent='Party JSON downloaded.';
    }catch(err){
      status.textContent=err.message||'Could not export the party.';
      if(formationFeedback)formationFeedback.textContent=status.textContent;
    }
    finally{exportPending=false;syncExportControls();}
  });
  const importEntry=importDialog.querySelector('[data-party-import-entry]');
  const importStatus=importDialog.querySelector('[data-party-import-status]');
  const importPreview=importDialog.querySelector('[data-party-import-preview]');
  const importActions=importDialog.querySelector('[data-party-import-actions]');
  const pasteToggle=importDialog.querySelector('[data-party-import-paste-toggle]');
  const pastePanel=importDialog.querySelector('[data-party-import-paste-panel]');
  const pasteField=pastePanel.querySelector('[data-party-json-paste]');
  const importBrowse=importDialog.querySelector('[data-party-import-browse]');
  const pasteCheck=pastePanel.querySelector('[data-party-import-check]');
  const confirmImport=importDialog.querySelector('[data-party-import-confirm]');
  const importBack=importDialog.querySelector('[data-party-import-back]');
  let importRun=null;
  const cancelImportCheck=()=>{
    importRun?.abort();importRun=null;
    importBrowse.disabled=false;pasteCheck.disabled=false;importDialog.removeAttribute('aria-busy');
  };
  const showPastePanel=show=>{pastePanel.hidden=!show;pasteToggle.setAttribute('aria-expanded',String(show));};
  const showImportEntry=()=>{
    cancelImportCheck();
    importEntry.hidden=false;importActions.hidden=true;importPreview.hidden=true;
    importPreview.replaceChildren();importStatus.textContent='';confirmImport.onclick=null;
  };
  importButton.addEventListener('click',()=>{
    showImportEntry();showPastePanel(false);
    importDialog.showModal();
    importBrowse.focus();
  });
  importDialog.addEventListener('close',()=>{
    cancelImportCheck();
    pasteField.value='';
    importPreview.replaceChildren();confirmImport.onclick=null;
  });
  pasteToggle.addEventListener('click',()=>{
    cancelImportCheck();importStatus.textContent='';
    const opening=pastePanel.hidden;
    showPastePanel(opening);
    (opening?pasteField:pasteToggle).focus();
  });
  importBack.addEventListener('click',()=>{
    showImportEntry();
    (pastePanel.hidden?importBrowse:pasteField).focus();
  });
  const importCompareFields=[['gear1','Gear 1'],['gear2','Gear 2'],['gear3','TMR'],['esper','Esper'],['card1','Main Card'],['card2','Sub Card']];
  function partyImportDelta(before,after){
    const first=before?.loadout||{},next=after?.loadout||{};
    if(!first.unit&&!next.unit)return 'Empty in both';
    if(!first.unit)return 'Adds unit and loadout';
    if(!next.unit)return 'Removes current unit and loadout';
    if(first.unit!==next.unit)return 'Replaces current unit and loadout';
    const changes=importCompareFields.flatMap(([key,label])=>{
      if(first[key]!==next[key])return [(first[key]?(next[key]?'replaces ':'removes '):'adds ')+label];
      if(first[key]&&(before.tiers?.[key]!==after.tiers?.[key]||
        before.equipmentTypes?.[key]!==after.equipmentTypes?.[key]||
        before.observedEquipment?.[key]!==after.observedEquipment?.[key]))return ['updates '+label+' settings'];
      return [];
    });
    const different=key=>JSON.stringify(before[key]??null)!==JSON.stringify(after[key]??null);
    for(const [key,label] of [['supports','support abilities'],['subjob','subjob'],['reaction','reaction'],['subRank','Sub Card rank'],
      ['esper','Esper settings'],['reincarnation','reincarnation'],['truststones','Truststones']])
      if(different(key))changes.push('updates '+label);
    return changes.length?'Keeps unit; '+changes.join(', '):'Keeps unit and loadout';
  }
  async function checkImport(body,bytes){
    if(!importDialog.open||importRun)return;
    if(!bytes){importStatus.textContent='Paste a party JSON export first.';pasteField.focus();return;}
    if(bytes>32768){importStatus.textContent='This party JSON is too large (32 KB max).';return;}
    const run=new AbortController();
    importRun=run;
    importBrowse.disabled=true;pasteCheck.disabled=true;
    importDialog.setAttribute('aria-busy','true');importStatus.textContent='Checking party JSON…';
    try{
      const current=partyUrl(),currentSearch=current.search;
      const savedBefore=localStorage.getItem(partyStorageKey);
      // Preview the draft the import will replace, not an unadopted shared view.
      const beforePath=new URL(current);
      if(viewingSharedParty&&savedBefore?.startsWith('?'))beforePath.search=savedBefore;
      const currentReady=hasPartyUnit(beforePath.searchParams)?(()=>{
        const snapshot=new URL(beforePath);snapshot.searchParams.set('view','party-export');
        return fetch(snapshot,{headers:{Accept:'application/json'},signal:run.signal}).then(res=>res.ok?res.json():null).catch(()=>null);
      })():Promise.resolve({members:[]});
      const response=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body,signal:run.signal});
      if(response.status===405)throw Error('Import validation is unavailable on this read-only local preview. Your current party has not changed.');
      const data=await response.json();
      if(!response.ok)throw Error(messageFrom(data,'Could not import the party.'));
      if(run!==importRun||!importDialog.open)return;
      const destination=new URL(data.path,location.origin);
      if(destination.origin!==location.origin||destination.pathname!=='/unit-builder')throw Error('Invalid Workshop import destination.');
      if(formationEditor)destination.pathname=league?'/wbel/formation':'/party-formation';
      if(league)destination.searchParams.set('mode','4');
      const verifiedCurrent=await currentReady;
      if(run!==importRun||!importDialog.open)return;
      const incoming=Array.isArray(data.members)?data.members:[];
      const members=league?incoming.filter(member=>member.slot<=3):incoming;
      const before=new Map((verifiedCurrent?.members||[]).map(member=>[member.slot,member]));
      const after=new Map((data.comparison||[]).map(member=>[member.slot,member]));
      const afterSlots=new Set(members.map(member=>member.slot));
      const removed=[...before.values()].filter(member=>member.loadout?.unit&&!afterSlots.has(member.slot))
        .map(member=>({slot:member.slot,name:null}));
      const heading=document.createElement('h3');heading.tabIndex=-1;
      heading.textContent='Party preview';
      const intro=document.createElement('p');
      intro.textContent=(league?'Arena / Guild War (WBEL)':data.mode||'Imported mode')+' · '+members.filter(member=>member.name).length+'/'+members.length+' slots. Saved formations stay unchanged.';
      const list=document.createElement('ol');list.className='party-import-slots';
      for(const [index,member] of [...members,...removed].entries()){
        const row=document.createElement('li');
        const label=document.createElement('strong');label.textContent='Slot '+(member.slot??index+1);
        const name=document.createElement('span');name.textContent=member.name||'Empty slot';
        const esperInfo=[member.awakening!=null?member.awakening+'★':'',member.resonance!=null?'Lv. '+member.resonance+' resonance':'',
          Number.isInteger(member.nodeCount)?member.nodeCount+' board '+(member.nodeCount===1?'node':'nodes'):''].filter(Boolean);
        const details=[member.esper&&member.esper+(esperInfo.length?' ('+esperInfo.join(', ')+')':''),
          member.stoneCount&&member.stoneCount+'/6 Truststones',member.supportCount&&member.supportCount+'/2 supports'].filter(Boolean);
        row.append(label,name);
        if(verifiedCurrent&&data.comparison){
          const change=document.createElement('small');
          change.textContent=partyImportDelta(before.get(member.slot),afterSlots.has(member.slot)?after.get(member.slot):undefined);
          change.dataset.partyImportDelta='';row.append(change);
        }
        if(details.length){const info=document.createElement('small');info.textContent=details.join(' · ');row.append(info);}
        list.append(row);
      }
      importPreview.replaceChildren(heading,intro,list);
      const canReplace=Boolean(verifiedCurrent&&Array.isArray(data.comparison));
      if(!canReplace){
        const note=document.createElement('p');note.textContent='The current draft could not be compared. Replacement is disabled; nothing has changed.';importPreview.append(note);
      }
      if(league&&incoming.some(member=>member.slot>3&&member.name)){
        const note=document.createElement('p');note.textContent='WBEL uses three slots. Incoming units in slots 4 and 5 will not load.';importPreview.append(note);
      }
      if(data.archiveDiffers){
        const note=document.createElement('p');note.textContent='This party was exported from a different archive. These selections passed validation against the current records.';importPreview.append(note);
      }
      confirmImport.disabled=!canReplace;
      confirmImport.onclick=()=>{if(!canReplace||partyUrl().search!==currentSearch||localStorage.getItem(partyStorageKey)!==savedBefore){
        showImportEntry();importStatus.textContent='The current draft changed. Preview this import again before replacing it.';return;
      }rememberParty(destination,false,true);try{queueDamageFormationLoad(localStorage,destination.search);}catch{}restoringParty=true;location.assign(destination);};
      importEntry.hidden=true;importActions.hidden=false;importPreview.hidden=false;
      importStatus.textContent='';heading.focus();
    }catch(err){
      if(run===importRun)importStatus.textContent=err.message||'Could not import the party.';
    }finally{if(run===importRun)cancelImportCheck();}
  }
  importBrowse.addEventListener('click',()=>fileInput.click());
  fileInput.addEventListener('change',()=>{
    const file=fileInput.files?.[0];
    fileInput.value='';
    if(file)checkImport(file,file.size);
  });
  const previewPastedParty=()=>{
    const input=pasteField.value.trim();
    const body=input.match(/^```(?:json)?[^\S\n]*\n([\s\S]*?)\n```$/i)?.[1]??input;
    checkImport(body,new Blob([body]).size);
  };
  pasteCheck.addEventListener('click',previewPastedParty);
  pasteField.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.isComposing&&(event.ctrlKey||event.metaKey)){
      event.preventDefault();previewPastedParty();
    }
  });
  let boardRequest=0,boardController=null,savedEsperBoot=false;
  boardDialog?.addEventListener('close',()=>{
    boardRequest++;boardController?.abort();boardController=null;boardBody?.removeAttribute('aria-busy');
  });
  for(const button of partyForm.querySelectorAll('[data-party-board]')){
    const n=Number(button.dataset.partyBoard),esper=slotField(n,'esper'),stage=slotField(n,'esper-stage'),nodes=slotField(n,'esper-board');
    boardStates.set(n,{id:button.dataset.esperId||'',name:selectedEsper(n),plans:new Map()});
    stage.disabled=!button.dataset.esperId;
    const initialId=button.dataset.esperId;
    if(initialId&&!viewingSharedParty&&!entryUrl.searchParams.has(nodes.name)&&!entryUrl.searchParams.has(stage.name)&&
       !nodes.value&&!stage.value){
      const remembered=readEsperPlans().get(initialId);
      if(remembered){
        stage.value=remembered.stage;nodes.value=remembered.nodes;
        boardStates.get(n).restoredId=initialId;savedEsperBoot=true;
      }
    }
    esper.addEventListener('input',()=>{
      const state=boardStates.get(n);
      button.disabled=!state.id||selectedEsper(n)!==state.name&&selectedEsper(n)!==normalizeEsper(state.id);
    });
    button.addEventListener('click',async()=>{
      if(!button.dataset.esperId||!boardDialog||!boardBody||!boardUse)return;
      const esperId=button.dataset.esperId;
      const startStage=stage.value,startNodes=nodes.value.split(',').filter(Boolean);
      let draft;
      boardDialog.querySelector('h2').textContent='Unit '+n+' · Esper Board';
      boardUse.disabled=true;
      boardUse.onclick=()=>{
        if(!draft?.valid||!boardDialog.open)return;
        if(esperId!==button.dataset.esperId)return;
        stage.value=String(draft.stage);nodes.value=draft.nodes.join(',');
        saveEsperPlan(esperId,{stage:stage.value,nodes:nodes.value});
        boardDialog.close();partyTouched=true;rememberParty(partyUrl(),true);schedule();button.focus();
      };
      const loadBoard=async()=>{
        const turn=++boardRequest;
        const controller=new AbortController();
        boardController?.abort();boardController=controller;
        boardBody.textContent='Loading board…';
        boardBody.setAttribute('aria-busy','true');
        try{
          const request=await fetch('/api/v1/esper-board/'+encodeURIComponent(esperId),{signal:controller.signal});
          if(!request.ok)throw Error('Board unavailable');
          const data=await request.json();
          if(boardRequest!==turn||!boardDialog.open||esperId!==button.dataset.esperId)return;
          boardDialog.querySelector('h2').textContent='Unit '+n+' · '+data.name+' Board';
          renderEsperBoardEditor(data,boardBody,startStage,startNodes,(next,selected,valid)=>{
            draft={stage:next,nodes:selected,valid};boardUse.disabled=!valid;
          },true,'/api/v1/esper-board/'+encodeURIComponent(esperId));
        }catch(error){
          if(error.name==='AbortError'||boardRequest!==turn||!boardDialog.open)return;
          const note=document.createElement('p');note.textContent='Couldn’t load this board. Your existing choices haven’t changed.';
          const retry=document.createElement('button');retry.type='button';retry.className='button client-enamel';retry.textContent='Retry';retry.onclick=loadBoard;
          boardBody.replaceChildren(note,retry);retry.focus();
        }finally{
          if(boardController===controller){boardController=null;boardBody.removeAttribute('aria-busy');}
        }
      };
      boardDialog.showModal();await loadBoard();
    });
  }
  copy.hidden=!!partyForm.closest('.party-formation');
  copy.addEventListener('click',async()=>{
    if(!shareable||previewPending)return;
    // Compact party tokens accept no extra query fields. The already
    // validated canonical build URL is the safe expanded copy when scoped.
    const copyUrl=new URL(copy.dataset.sharePath,location.href);
    const value=linkedSwapPref?applyNativeSwapFilters(copyUrl.searchParams.has('party')?new URL(validatedDraftUrl()):copyUrl,linkedSwapPref).href:copyUrl.href;
    const tooLongForDiscord=value.length>2000;
    const showCopy=()=>{
      const field=linkDialog.querySelector('[data-party-link-text]');field.value=value;
      const note=linkDialog.querySelector('[data-party-link-note]');
      if(note)note.textContent=tooLongForDiscord?
        'This build is too long for one Discord message. Use Export JSON to share it as a file, or copy the link for another app.':
        'Select and copy this URL to share the build.';
      linkDialog.showModal();field.focus();field.select();
    };
    if(tooLongForDiscord){showCopy();return;}
    try{
      if(!navigator.clipboard?.writeText)throw Error();
      await navigator.clipboard.writeText(value);
      status.textContent='Party link copied.';
      if(formationFeedback&&(!formationOverview||formationOverview.open))formationFeedback.textContent=status.textContent;
    }catch{showCopy();}
  });
  let timer, active, seq = 0;
  submit.hidden = true;
  const detailsKey=node=>{
    const names=[];
    for(let current=node;current&&output.contains(current);current=current.parentElement?.closest('details')){
      const label=current.querySelector(':scope>summary')?.textContent.trim();
      if(label)names.unshift(label.replace(/ · \d+.*$/,''));
    }
    return names.join('\n');
  };
  const updateParty = async turn => {
    if (turn !== seq) return;
    const url=partyUrl();
    const dataUrl = new URL(url);
    dataUrl.searchParams.set('view','party-stats');
    if(nativeCoverage){
      applyNativeSwapFilters(dataUrl,nativeRead(url));
      if(!document.querySelector('[data-wbel-check]')&&formatCap?.value&&formatCap.validity.valid){
        dataUrl.searchParams.set('swap-cost-cap',formatCap.value);dataUrl.searchParams.set('swap-cost-scope',formatScope.value);
      }
    }
    const controller = new AbortController();
    active = controller;
    output.setAttribute('aria-busy','true');
    try {
      const response = await fetch(dataUrl,{signal:controller.signal,headers:{Accept:'application/json'}});
      if (!response.ok) throw new Error('Preview request failed');
      const data = await response.json();
      if (typeof data.html !== 'string') throw new Error('Invalid preview response');
      if (turn !== seq) return;
      const matchesRequest=samePartyQuery(partyUrl().search,url.search);
      // Preserve sections the player opened while refining a loadout for this unit.
      const slot=String(data.inspect||''),mode=url.searchParams.get('mode')||'4';
      const address=new URL(data.sharePath||url,location.href);
      const unitId=address.searchParams.get(slot==='1'?'unit':'p'+slot+'-unit')||'';
      const details=output.dataset.partyReportSlot===slot&&output.dataset.partyReportMode===mode&&output.dataset.partyReportUnit===unitId?
        new Map([...output.querySelectorAll('details')].map(node=>[detailsKey(node),node.open])):null;
      output.innerHTML = data.html;
      output.hidden=false;if(statsWait)statsWait.hidden=true;if(statsRetry)statsRetry.hidden=true;
      output.hidden=false;
      showStatsStatus();
      if(details)for(const node of output.querySelectorAll('details')){
        const key=detailsKey(node);if(key&&details.has(key))node.open=details.get(key);
      }
      output.dataset.partyReportSlot=slot;output.dataset.partyReportMode=mode;output.dataset.partyReportUnit=unitId;
      if(data.formationCost)for(const node of document.querySelectorAll('[data-formation-cost]')){
        const {formationCost:cost}=data,key=node.dataset.formationCost;
        const missing={total:cost.missingUnits+cost.missingCards,units:cost.missingUnits,cards:cost.missingCards,
          espers:cost.missingEspers,totalWithEspers:cost.missingUnits+cost.missingCards+cost.missingEspers}[key];
        node.textContent=Number(cost[key]||0).toLocaleString('en-US')+(missing?' (partial)':'');
      }
      paintPartyAbilities();
      if(Array.isArray(data.inspectOptions))syncFormationTools(data.inspectOptions.some(([n,label])=>label!=='Unit '+n+' · empty'),data.clearable?.some(Boolean));

      if(formationGrid&&Array.isArray(data.formationCards))for(const card of formationGrid.querySelectorAll('[data-party-formation-card]')){
        const markup=data.formationCards[Number(card.dataset.partyFormationCard)-1];
        if(typeof markup==='string'&&card.__formationHTML!==markup){
          const focus=card.contains(document.activeElement)?document.activeElement:null;
          const openAbilities=card.querySelector('.formation-ability-menu')?.open;
          const unitTitle=card.querySelector('.formation-unit-heading')?.textContent;
          const action=focus?.matches('[data-party-formation-stats]')?'[data-party-formation-stats]':
            focus?.matches('[data-party-formation-field]')?'[data-party-formation-field="'+focus.dataset.partyFormationField+'"]':
            focus?.matches('[data-formation-move]')?'[data-formation-move]':
            focus?.matches('[data-party-remove-field="unit"]')?'[data-party-formation-field="unit"]':
            focus?.matches('.formation-ability-menu > summary')?'.formation-ability-menu > summary':
            focus?.matches('[data-formation-ability-picker]')?'[data-formation-ability-picker]':null;
          card.innerHTML=markup;card.__formationHTML=markup;
          const abilityMenu=card.querySelector('.formation-ability-menu');
          if(abilityMenu&&typeof openAbilities==='boolean'&&unitTitle===card.querySelector('.formation-unit-heading')?.textContent)abilityMenu.open=openAbilities;
          if(action)card.querySelector(action)?.focus({preventScroll:true});
        }
      }
      if(nativeCoverage&&typeof data.nativeCoverage==='string'){
        const focused=nativeCoverage.contains(document.activeElement);
        const focusedRole=document.activeElement?.closest('[data-formation-role-filter]')?.dataset.formationRoleFilter;
        nativeCoverage.innerHTML=data.nativeCoverage;
        paintPartyCoverageRoles();
        if(focused){
          const previous=nativeFocus?.group?[...nativeCoverage.querySelectorAll('[data-swap-group]')].find(el=>el.value===nativeFocus.group):
            nativeFocus?.out!=null?[...nativeCoverage.querySelectorAll('[data-swap-out]')].find(el=>el.value===nativeFocus.out):
            nativeFocus?[...nativeCoverage.querySelectorAll('[data-swap-goal]')].find(el=>el.value===nativeFocus.goal):
            focusedRole!==undefined?[...nativeCoverage.querySelectorAll('[data-formation-role-filter]')].find(el=>el.dataset.formationRoleFilter===focusedRole):null;
          (previous||nativeCoverage.querySelector('[data-pc-title]'))?.focus({preventScroll:true});
        }
        nativeFocus=null;
      }
      if(vcRecipientMatrix&&typeof data.vcRecipientMatrix==='string')vcRecipientMatrix.innerHTML=data.vcRecipientMatrix;
      if(job25Recommendations&&typeof data.job25Recommendations==='string'&&job25Markup!==data.job25Recommendations){
        const keyFor=node=>node.hasAttribute('data-private-recommendations-fold')?'private-recommended-stats':node.dataset.job25Key??node.closest('[data-job25-key]')?.dataset.job25Key+':list:'+node.dataset.job25List;
        const open=new Set(Array.from(job25Recommendations.querySelectorAll('details[open]'),keyFor));
        const focused=job25Recommendations.contains(document.activeElement)?document.activeElement:null;
        const parent=focused?.closest('details');
        const focusKey=parent?keyFor(parent):null;
        const focusHref=focused?.getAttribute('href');
        const focusedRoleFilter=focused?.dataset.formationRoleFilter;
        job25Content.innerHTML=data.job25Recommendations;job25Markup=data.job25Recommendations;
        paintRecommendationRoles();
        if(focusedRoleFilter!=null)[...job25Recommendations.querySelectorAll('[data-formation-role-filter]')]
          .find(option=>option.dataset.formationRoleFilter===focusedRoleFilter)?.focus({preventScroll:true});
        for(const node of job25Recommendations.querySelectorAll('details')){
          const key=keyFor(node);
          node.open=open.has(key);
          if(key===focusKey){
            const match=focusHref&&[...node.querySelectorAll('a')].find(link=>link.getAttribute('href')===focusHref);
            (match||node.querySelector('summary'))?.focus({preventScroll:true});
          }
        }
      }
      if(typeof data.elderRankMixed==='boolean')syncElderControls(elderSetting?.value!=='0',data.elderRankMixed);
      if(typeof data.alternatePath==='string'){
        if(alternate)alternate.href=data.alternatePath;
        for(const link of partyForm.querySelectorAll('[data-party-style]'))link.href=data.alternatePath;
      }
      if(Array.isArray(data.calcStats))for(const panel of partyForm.querySelectorAll('[data-calc-stats-panel]')){
        const markup=data.calcStats[Number(panel.dataset.calcStatsPanel)-1]||'';
        panel.hidden=!markup;
        const content=panel.querySelector('[data-calc-stats]');
        if(content&&content.__statHTML!==markup){content.innerHTML=markup;content.__statHTML=markup;}
      }
      for(const [value,label] of data.inspectOptions||[]){
        const title=partyForm.querySelector('[data-party-member="'+value+'"] [data-party-member-name]');
        const empty=label==='Unit '+value+' · empty';
        updateMemberControls(value,!empty);
        if(title)title.textContent=empty?'':' · '+label.split(' · ').slice(1).join(' · ');
      }
      if(Array.isArray(data.observedEquipment))for(const [i,rolls] of data.observedEquipment.entries()){
        for(const [slot,text] of Object.entries(rolls)){
          const field=slotField(i+1,slot+'-observed');
          if(field)field.dataset.observedId=text.split(':')[0];
        }
      }
      if(Array.isArray(data.equippedTypes))for(const [i,types] of data.equippedTypes.entries()){
        for(const [field,type] of Object.entries(types)){
          const badge=slotField(i+1,field)?.closest('label')?.querySelector('[data-party-equipped-type]');
          if(badge){badge.textContent=type;badge.hidden=!type;}
          const typed=slotField(i+1,field+'-type');
          if(typed)typed.value=address.searchParams.get(typed.name)||'';
        }
      }
      if(data.inspect)inspect.value=String(data.inspect);
      if(Array.isArray(data.reincarnationSlots))for(const [i,slot] of data.reincarnationSlots.entries()){
        const panel=partyForm.querySelector('[data-reincarnation-panel="'+(i+1)+'"]');
        if(!panel||panel.dataset.reincarnationUnit===slot.id)continue;
        panel.dataset.reincarnationUnit=slot.id;
        panel.innerHTML=slot.controls;
      }
      if(Array.isArray(data.combatSlots))for(const [i,slot] of data.combatSlots.entries()){
        for(const [key,choices] of Object.entries(slot.choices)){
          const field=slotField(i+1,key);
          const wrapper=field?.closest('[data-party-combat-field]');
          if(!wrapper)continue;
          wrapper.hidden=!choices.length;
          field.replaceChildren(new Option('Not set',''),...choices.map(({name,id,maxLevel,info},index)=>{
            const option=new Option(name,id);
            if(maxLevel>1)option.dataset.abilityMax='';
            if(key==='subjob')option.dataset.abilityOrder=String(index);
            if(info)option.dataset.abilityInfo=JSON.stringify(info);
            return option;
          }));
          field.value=slot.selected[key]||'';
          abilitySet?.sync(i+1);
        }
      }
      if(Array.isArray(data.supportSlots))for(const [i,slot] of data.supportSlots.entries()){
        const fields=partyForm.querySelector('[data-party-support-slots="'+(i+1)+'"]');
        if(!fields)continue;
        fields.hidden=!slot.choices.length;
        const selects=[...fields.querySelectorAll('select')];
        for(const [index,select] of selects.entries()){
          const other=slot.selected[1-index];
          const fragment=document.createDocumentFragment();
          fragment.append(new Option('None',''));
          for(const option of slot.choices){
            const node=new Option(option.name,option.id);
            node.disabled=option.id===other;
            if(option.maxLevel>1)node.dataset.abilityMax='';
            if(Number.isInteger(option.pickerOrder))node.dataset.abilityOrder=String(option.pickerOrder);
            if(option.info)node.dataset.abilityInfo=JSON.stringify(option.info);
            fragment.append(node);
          }
          select.replaceChildren(fragment);select.value=slot.selected[index]||'';
        }
        abilitySet?.sync(i+1);
      }
      if(Array.isArray(data.gearTypes))for(const member of partyForm.querySelectorAll('[data-party-member]')){
        member.dataset.partyGearTypes=data.gearTypes[Number(member.dataset.partyMember)-1]??'*';
      }
      if(Array.isArray(data.unitPortraits))for(const thumb of partyForm.querySelectorAll('[data-party-unit-thumb]')){
        const url=data.unitPortraits[Number(thumb.dataset.partyUnitThumb)-1];
        const img=thumb.querySelector('img'),fallback=thumb.querySelector('span');
        if(url?.startsWith('/art/')){if(img.getAttribute('src')!==url)img.src=url;img.hidden=false;fallback.hidden=true;}
        else{img.removeAttribute('src');img.hidden=true;fallback.hidden=false;}
      }
      let restoredBoard=false;
      for(const button of partyForm.querySelectorAll('[data-party-board]')){
        const n=Number(button.dataset.partyBoard),board=data.boardSlots?.[n-1],state=boardStates.get(n);
        const esper=slotField(n,'esper'),stage=slotField(n,'esper-stage'),nodes=slotField(n,'esper-board');
        const resonance=slotField(n,'esper-resonance');
        const incoming=board?.id||'';
        // Associate board data with the committed request the server validated,
        // not a newer, still-uncommitted name being typed into this input.
        const requestedEsper=normalizeEsper(url.searchParams.get(esper.name));
        const explicit=url.searchParams.has(nodes.name)||url.searchParams.has(stage.name);
        const savedPlan=incoming&&!viewingSharedParty&&!explicit&&state.restoredId!==incoming?readEsperPlans().get(incoming):null;
        if(incoming&&incoming!==state.id){
          if(state.id)state.plans.set(state.id,{stage:stage.value,nodes:nodes.value,resonance:resonance.value});
          const previous=state.plans.get(incoming)||savedPlan;
          if(!explicit){
            nodes.value=previous?.nodes||'';
            stage.value=previous?.stage||'';
            resonance.value=previous?.resonance||'';
            restoredBoard ||= !!(previous?.stage||previous?.nodes||previous?.resonance);
          }
          state.id=incoming;state.name=requestedEsper;
        }else if(incoming){
          state.name=requestedEsper;
          resonance.value=board.resonance>=1&&board.resonance<10?String(board.resonance):'';
        }
        if(incoming&&savedPlan&&state.restoredId!==incoming&&!explicit&&!nodes.value&&!stage.value){
          stage.value=savedPlan.stage;nodes.value=savedPlan.nodes;restoredBoard=true;
        }
        if(savedPlan||explicit||!incoming)state.restoredId=incoming;
        stage.disabled=!incoming;
        button.dataset.esperId=incoming;button.disabled=!incoming;
        if(incoming)button.removeAttribute('title');else button.title='Choose an Esper first';
        button.textContent=board?.valid===false?'Review Esper Board':'Esper Board'+(board?.nodes?.length?' · '+board.spent+' SP':'');
      }
      for(const button of partyForm.querySelectorAll('[data-party-truststones]')){
        const n=Number(button.dataset.partyTruststones),state=trustStates.get(n),incoming=data.trustSlots?.[n-1];
        const tmr=slotField(n,'gear3'),id=incoming?.id||'';
        state.id=id;state.name=trustValue(tmr);
        if(id)button.removeAttribute('title');else button.title='Select a compatible TMR first';
        button.dataset.tmrId=id;button.disabled=!id;
        button.textContent=incoming?.valid===false?'Review Truststones':'Truststones'+(incoming?.count?' · '+incoming.count+'/6':'');
      }
      if(restoredBoard){schedule();return;}
      const invalid=new Set(data.invalid||[]);
      for(const input of partyForm.querySelectorAll('[aria-describedby^="party-error-"]')){
        if(invalid.has(input.name))input.setAttribute('aria-invalid','true');
        else input.removeAttribute('aria-invalid');
        if(/^(?:p[2-5]-)?(?:gear[123]|esper|card[12])$/.test(input.name)){
          const hint=document.getElementById('party-error-'+input.name);
          if(hint){
            hint.textContent=data.loadoutConflicts?.[input.name]||data.tmrConflicts?.[input.name]||'Choose a listed option.';
            hint.hidden=!invalid.has(input.name);
          }
        }
      }
      const issues=Array.isArray(data.validation)?data.validation:[];
      if(validation){
        const items=issues.map(({slot,message,field})=>{
          const li=document.createElement('li'),link=document.createElement('a');
          link.href='#party-member-'+slot;link.dataset.partyReviewSlot=slot;if(field)link.dataset.partyReviewField=field;link.textContent=message;
          li.append(link);return li;
        });
        const list=validation.querySelector('ul');
        list.replaceChildren(...items);list.hidden=!items.length;
        validation.dataset.blocking=String(Boolean(items.length));
        const format=data.formatCheck;
        formatCost=data.formationCost??null;formatOccupied=format?.occupied??0;formatIssues=Boolean(items.length);
        if(format)validation.querySelector('[data-party-format-mode]').textContent=format.mode+' · '+format.occupied+'/'+format.slots+' units';
        const privateConflicts=validation.querySelector('[data-private-formation-conflicts]');
        if(privateConflicts)privateConflicts.textContent=items.length?items.length+' build '+(items.length===1?'conflict':'conflicts'):'No build conflicts';
        validation.querySelector('[data-party-format-verdict]').textContent=privateConflicts&&format?
          (format.occupied<format.slots?'Incomplete formation':'Complete formation')+' · '+format.occupied+'/'+format.slots+' units':items.length?
          items.length+' '+(items.length===1?'issue':'issues'):formatOccupied?formatOccupied+'/'+format.slots+' units · No conflicts found':'No units selected';
        paintFormatCost();
      }
      for(const link of partyForm.querySelectorAll('[data-team-clear]')){
        const path=data.clearPaths?.[Number(link.dataset.teamClear)-1];
        if(path)link.href=path;
        if(Array.isArray(data.clearable))link.hidden=!data.clearable[Number(link.dataset.teamClear)-1];
      }
      copy.dataset.sharePath=data.copyPath||address.href;
      const visibleAddress=applyNativeSwapFilters(new URL(address),linkedSwapPref);
      if(location.pathname==='/_offline/wotv-record-workbench/builder')visibleAddress.pathname=location.pathname;
      history.replaceState(history.state,'',viewingSharedParty&&labPreview?rememberLabPreview(visibleAddress):visibleAddress);
      shareable=data.canShare===true;
      if(matchesRequest){
        validatedDraft=shareable&&!invalid.size&&typeof data.sharePath==='string'?{query:partyUrl().search,url:address}:null;
        partyForm.dataset.partyCanonicalPath=validatedDraft?.url.pathname?validatedDraft.url.pathname+validatedDraft.url.search:'';
        if(shareable||!data.clearable?.some(Boolean))rememberParty(address,partyTouched);
      }
      document.dispatchEvent(new Event('formation-stats-rendered'));
      if(league&&Array.isArray(data.wbelTeam))document.dispatchEvent(new CustomEvent('wbel-team-rendered',{detail:data.wbelTeam}));
      submit.hidden=true;
      status.textContent=issues.length?'Review the build choices before sharing.':swapFeedback||'Preview updated.';
      if(swapFeedback&&formationFeedback)formationFeedback.textContent=swapFeedback;
      swapFeedback='';
    } catch (error) {
      if (turn === seq && error.name !== 'AbortError') {
        if(formatVerdict)formatVerdict.textContent='Check unavailable';
        if(formatOutput&&!formatOutput.hidden)formatOutput.textContent='Couldn’t check the current formation.';
        shareable=false;
        submit.hidden = false;
        submit.textContent='Retry preview';
        status.textContent = 'Couldn’t update the preview. Your build hasn’t changed.';
        if(output.hidden&&statsDialog?.open&&statsWait&&statsRetry){statsWait.textContent='Couldn’t load this unit’s report.';statsRetry.hidden=false;}
        showStatsStatus('Couldn’t update Stats Details. Your build hasn’t changed.',true);
        if(abilitiesDialog?.open)abilitiesStatus.textContent='Couldn’t load party abilities. Close and try again.';
      }
    } finally {
      if(active===controller&&turn===seq){active=undefined;output.removeAttribute('aria-busy');previewPending=false;syncExportControls();paintDraftStatus();}
    }
  };
  const schedule = (delay=0,page='') => {
    clearTimeout(timer);
    active?.abort();
    const turn=++seq;
    previewPending=true;syncExportControls();paintDraftStatus();
    if(formatVerdict)formatVerdict.textContent='Checking…';
    formatCost=null;paintFormatCost();
    status.textContent='Updating preview…';
    if(statsDialog?.open)showStatsStatus('Updating Stats Details…');
    if (delay) timer=setTimeout(()=>updateParty(turn),delay);
    else updateParty(turn);
  };
  const rememberFormationOpen=open=>{
    try{
      history.replaceState({...history.state,workshopFormationOpen:open},'',location.href);
    }catch{}
  };
  const openFormation=()=>{
    if(!formationOverview||typeof formationOverview.showModal!=='function')return false;
    if(!formationOverview.open)formationOverview.showModal();
    rememberFormationOpen(true);
    return true;
  };
  if(formationOverview&&typeof formationOverview.showModal==='function'){
    formationOverview.addEventListener('close',()=>rememberFormationOpen(false));
    alternate?.setAttribute('aria-haspopup','dialog');

  }
  const switchPartyStyle=style=>{
    rememberCurrentParty();
    const destination=partyUrl();
    if(style==='calc'){destination.pathname='/unit-builder';destination.searchParams.set('style','calc');}
    else {destination.pathname='/party-formation';destination.searchParams.delete('style');}
    location.assign(destination);
  };
  partyForm.querySelector('[data-party-picker-rules]')?.addEventListener('click',event=>{
    if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    rememberCurrentParty();
    const destination=partyUrl();
    destination.pathname=league?'/party-formation':'/wbel/formation';
    destination.searchParams.delete('style');
    location.assign(destination);
  });
  for(const link of partyForm.querySelectorAll('[data-party-style]')){
    link.addEventListener('click',event=>{
      if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      event.preventDefault();
      switchPartyStyle(link.dataset.partyStyle);
    });
  }
  alternate?.addEventListener('click',event=>{
    if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();
    if(openFormation())return;
    switchPartyStyle(formationEditor?'calc':'formation');
  });
  // Move the canonical query as an atomic draft edit. Do not pass through the
  // unit picker: that intentionally clears incompatible items and passives.
  if(formationGrid){
    const moveDialog=document.querySelector('[data-formation-move-dialog]');
    const moveTitle=moveDialog?.querySelector('h2');
    const moveTargets=moveDialog?.querySelector('[data-formation-move-targets]');
    let moveReturn=null;
    const activeMembers=()=>[...partyForm.querySelectorAll('[data-party-member]')].filter(el=>!el.hidden&&!el.disabled);
    const memberName=slot=>formationGrid.querySelector('[data-party-formation-card="'+slot+'"] h2 .formation-unit-name')?.textContent.trim();
    const fieldNames=(member,slot)=>[...member.querySelectorAll('[name]')].map(el=>el.name)
      .filter(name=>slot===1?!/^p[2-5]-/.test(name):name.startsWith('p'+slot+'-'))
      .map(name=>slot===1?name:name.slice(3)).filter(name=>name!=='commander-effects');
    moveDialog?.addEventListener('close',()=>{
      const slot=moveReturn?.dataset.formationMove;
      const target=moveReturn?.isConnected?moveReturn:slot?formationGrid.querySelector('[data-formation-move="'+slot+'"]'):null;
      target?.focus({preventScroll:true});moveReturn=null;
    });
    formationGrid.addEventListener('click',event=>{
      const trigger=event.target.closest('[data-formation-move]');
      if(!trigger||!moveTargets||!moveTitle||typeof moveDialog.showModal!=='function'||moveDialog.open)return;
      const from=Number(trigger.dataset.formationMove);
      const members=activeMembers();
      const source=members.find(el=>Number(el.dataset.partyMember)===from);
      const start=partyUrl();
      const slotKey=(slot,key)=>slot===1?key:'p'+slot+'-'+key;
      if(!source||!start.searchParams.get(slotKey(from,'unit')))return;
      moveReturn=trigger;
      moveTitle.textContent='Move '+(memberName(from)||'Unit '+from);
      moveTargets.replaceChildren();
      for(const target of members){
        const to=Number(target.dataset.partyMember);
        if(to===from)continue;
        const occupied=Boolean(start.searchParams.get(slotKey(to,'unit')));
        const choice=document.createElement('button');
        choice.type='button';choice.className='button client-enamel';
        choice.textContent=occupied?'Swap with Slot '+to+' · '+(memberName(to)||'Occupied'):'Move to Slot '+to+' · Empty';
        choice.addEventListener('click',()=>{
          if(!activeMembers().includes(source)||!activeMembers().includes(target))return;
          const dest=partyUrl();
          if(dest.href!==start.href){moveDialog.close();requestAnimationFrame(()=>trigger.click());return;}
          const keys=new Set([...fieldNames(source,from),...fieldNames(target,to)]);
          swapFormationSlotFields(dest.searchParams,from,to,keys);
          rememberParty(dest);restoringParty=true;
          dest.hash='formation-loadouts';location.assign(dest);
        });
        moveTargets.append(choice);
      }
      if(moveTargets.children.length){moveDialog.showModal();moveTitle.focus();}
    });
  }
  if(formationGrid){
    const editor=formationEditor||partyForm;
    const editorHome=document.createComment('formation editor position');
    editor.before(editorHome);
    const editorBody=editDrawer?.querySelector('[data-formation-edit-body]');
    const affinityDialog=document.querySelector('.party-affinity-dialog');
    const affinityRank=affinityDialog?.querySelector('[data-party-affinity-rank]');
    const affinityApply=affinityDialog?.querySelector('[data-party-affinity-apply]');
    const directDialogs={
      'esper-board':['[data-party-board]',boardDialog],
      truststones:['[data-party-truststones]',trustDialog]
    };
    const drawerControls={
      subjob:['[data-party-combat-field="subjob"]','Subjob'],
      reaction:['[data-party-combat-field="reaction"]','Reaction'],
      support1:['[data-party-support-slots]','Support abilities'],
      support2:['[data-party-support-slots]','Support abilities'],
      reincarnation:['[data-reincarnation-panel]','Reincarnation']
    };
    let wasOpen=false,activeControl=null,returnToEdit=null;
    formationGrid.addEventListener('click',event=>{
      const stat=event.target.closest('[data-party-formation-stats]');
      if(stat){statsSurface='formation';statsReturn=stat.dataset.partyFormationStats;inspect.value=statsReturn;schedule();showStats();return;}
      const edit=event.target.closest('[data-party-formation-edit]');
      if(!edit||editDrawer?.open)return;
      const editSlot=edit.dataset.partyFormationEdit;
      const member=partyForm.querySelector('[data-party-member="'+editSlot+'"]');
      if(!member)return;
      const field=edit.dataset.partyFormationField;
      const resume=()=>formationGrid.querySelector('[data-party-formation-edit="'+editSlot+'"][data-party-formation-field="'+field+'"]')?.focus({preventScroll:true});
      if(abilitySet?.open(Number(editSlot),field,resume))return;
      if(field==='esper-affinity'){
        const n=Number(editSlot),state=boardStates.get(n),rank=slotField(n,'esper-resonance');
        if(!state?.id||!rank||!affinityRank||!affinityApply||!affinityDialog||affinityDialog.open)return;
        const esperId=state.id;
        affinityRank.value=rank.value||'10';
        affinityDialog.addEventListener('close',()=>requestAnimationFrame(resume),{once:true});
        affinityApply.onclick=()=>{
          if(state.id!==esperId||!affinityDialog.open||!/^(?:[1-9]|10)$/.test(affinityRank.value))return;
          const next=affinityRank.value==='10'?'':affinityRank.value,changed=rank.value!==next;
          rank.value=next;
          affinityDialog.close();
          if(changed){partyTouched=true;rememberCurrentParty(true);schedule();}
        };
        affinityDialog.showModal();affinityRank.focus();return;
      }
      const [selector,dialog]=directDialogs[field]||['[data-party-pick="'+field+'"]',document.querySelector('.party-pick-dialog')];
      const picker=member.querySelector(selector);
      if(picker?.disabled&&directDialogs[field]){
        const message=field==='truststones'?'Equip a compatible TMR to set Truststones.':'Equip an Esper first.';
        if(formationFeedback)formationFeedback.textContent=message;
        resume();return;
      }
      if(picker&&!picker.disabled&&dialog&&!dialog.open){
        dialog.addEventListener('close',resume,{once:true});
        if(edit.dataset.formationEquippedStats)picker.dataset.formationEquippedStats=edit.dataset.formationEquippedStats;
        picker.click();
        delete picker.dataset.formationEquippedStats;
        return;
      }
      const control=drawerControls[field];
      const target=control&&member.querySelector(control[0]);
      if(!target)return;
      member.querySelector('.team-loadout').open=true;
      const focus=/^support[12]$/.test(field)?slotField(Number(editSlot),field):target.querySelector('select, summary, input:not([type=hidden])');
      if(editorBody&&typeof editDrawer?.showModal==='function'){
        wasOpen=formationEditor?.open||false;
        activeControl=target;returnToEdit=resume;
        target.setAttribute('data-formation-active-control','');
        editorBody.append(editor);
        if(formationEditor)formationEditor.open=true;
        editDrawer.dataset.slot=editSlot;editDrawer.dataset.field=field;
        editDrawer.querySelector('h2').textContent='Unit '+editSlot+' · '+control[1];
        editDrawer.showModal();
      }else{
        formationOverview?.close();
        target.scrollIntoView({block:'nearest'});
      }
      focus?.focus({preventScroll:true});
    });
    editDrawer?.addEventListener('close',()=>{
      editorHome.after(editor);
      if(formationEditor)formationEditor.open=wasOpen;
      activeControl?.removeAttribute('data-formation-active-control');activeControl=null;
      delete editDrawer.dataset.slot;delete editDrawer.dataset.field;
      returnToEdit?.();returnToEdit=null;
    });
  }
  partyForm.addEventListener('submit',event=>{
    event.preventDefault();
    schedule();
  });
  partyForm.addEventListener('click',event=>{
    const stats=event.target.closest('[data-party-member-stats]');
    if(stats){statsSurface='editor';statsReturn=stats.dataset.partyMemberStats;inspect.value=statsReturn;schedule();showStats();return;}
    const link=event.target.closest('[data-team-clear]');
    if(!link||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const member=link.closest('.team-member');
    const skip=new Set([...member.querySelectorAll('[name]')].map(control=>control.name));
    const url=new URL(partyForm.action);
    for(const [key,value] of new FormData(partyForm)){
      if(key.startsWith('picker-'))continue;
      if(!skip.has(key)&&value&&!(key==='inspect'&&value===link.dataset.teamClear))url.searchParams.set(key,value);
    }
    event.preventDefault();
    rememberParty(url,true);restoringParty=true;location.assign(url);
  });
  partyForm.addEventListener('workshop-restore-slot',event=>{
    partyTouched=true;
    const field=slotField(event.detail,'unit'),member=field?.closest('[data-party-member]');
    if(member)member.dataset.partySelectedUnit=formationUnitIds.get(field.value)||field.value;
  });
  function saveReincarnation(panel,mode,typing=false){
    const hidden=slotField(Number(panel.dataset.reincarnationPanel),'reincarnation');
    const inputs=[...panel.querySelectorAll('[data-reincarnation-stat]')];
    if(mode!==undefined)for(const input of inputs)input.value=mode==='max'?input.max:'';
    if(inputs.some(input=>!input.validity.valid)){
      if(!typing)inputs.find(input=>!input.validity.valid)?.reportValidity();return;
    }
    hidden.value=mode==='max'?'max':inputs.filter(input=>input.value!=='').map(input=>input.dataset.reincarnationStat+':'+input.value).join(',')||'off';
    const label=panel.querySelector('summary small');
    if(label)label.textContent=mode==='max'?'Max':hidden.value==='off'?'Not applied':'Custom';
    partyTouched=true;rememberCurrentParty(true);schedule(typing?220:0);
  }
  partyForm.addEventListener('input',event=>{
    if(event.target.matches('[data-reincarnation-stat]'))
      saveReincarnation(event.target.closest('[data-reincarnation-panel]'),undefined,true);
  });
  partyForm.addEventListener('click',event=>{
    const button=event.target.closest('[data-reincarnation-mode]');
    if(button)saveReincarnation(button.closest('[data-reincarnation-panel]'),button.dataset.reincarnationMode);
  });
  partyForm.addEventListener('change',event=>{
    if(!event.target.hasAttribute?.('data-observed-gear')){
      const prior=event.target.name&&[...partyForm.querySelectorAll('[data-observed-gear]')].find(field=>field.dataset.observedGear===event.target.name);
      if(prior&&event.target.dataset.workshopDraft!=='true'){prior.value='';prior.dataset.observedId='';}
    }
    if(event.target.matches('[data-reincarnation-stat]')){
      saveReincarnation(event.target.closest('[data-reincarnation-panel]'));return;
    }
    if(event.target.name==='account-mastery60'){
      const legacy=partyForm.elements.namedItem('account-light60');
      if(legacy)legacy.disabled=true;
      const note=partyForm.querySelector('[data-legacy-light-mastery]');
      if(note)note.hidden=true;
    }
    if(event.target.name==='mode'&&event.target.checked){
      if(event.target.value!=='1'&&!partyForm.querySelector('[data-party-member="4"]')?.disabled)setQuestReserves();
      syncPartySize();
      if(event.target.value==='1'&&restoreQuestReserves())return;
      if(formationMode){formationMode.value=event.target.value;syncFormationModeChoices();}
      try{localStorage.setItem(modePreference,event.target.value);}catch{}
    }
    if(event.target.hasAttribute?.('data-workshop-suggestions')&&event.target.dataset.workshopDraft==='true')return;
    const removed=clearGearOnSwap(event.target);
    if(removed.length)swapFeedback='Unequipped incompatible gear: '+removed.join(', ')+'.';
    partyTouched=true;rememberCurrentParty(true);
    schedule();
  });
  partyForm.addEventListener('input',event=>{
    if (event.target.type==='search' && !event.target.hasAttribute('data-party-unit-selection') && !event.target.hasAttribute('data-workshop-suggestions') && !event.isComposing) schedule(320);
  });
  // Opening a share can display a different build without adopting it as the stored draft.
  if(!entryUrl.search){
    try{
      const saved=localStorage.getItem(partyStorageKey);
      if(saved?.startsWith('?')&&saved.length<=16000&&hasPartyUnit(new URLSearchParams(saved))){
        entryUrl.search=saved;restoringParty=true;location.replace(entryUrl);
      }
    }catch{storageFailed();}
  }else if(!partyForm.querySelector('[aria-invalid="true"]')){
    rememberCurrentParty();
  }
  paintDraftStatus();
  // Changes to boards and stones can happen without a native field change; retain them on exit.
  window.addEventListener('pagehide',()=>{
    if(partyTouched||hasPartyUnit(partyUrl().searchParams))rememberCurrentParty(partyTouched);
  });
  if(!restoringParty&&history.state?.workshopFormationOpen===true)openFormation();
  if(!restoringParty&&(savedEsperBoot||nativeCoverage&&nativeRead(partyUrl())))schedule();
  if(!league&&!restoringParty&&!['1','2','3','4'].includes(new URL(location.href).searchParams.get('mode'))){
    try{
      const savedMode=localStorage.getItem(modePreference);
      const choice=({quest:'1',pvp:'4','2':'4','3':'4'})[savedMode]||savedMode;
      if(['1','4'].includes(choice)&&modeControl.value!==choice){
        modeControl.value=choice;
        schedule();
      }
    }catch{}
  }
}

// Inline loadout tiles: a selection keeps the reviewer inside this unit's report.
for (const lab of document.querySelectorAll('[data-stat-loadout]')) {
  const params={support1:'stat-support1',support2:'stat-support2',gear1:'stat-gear1',gear2:'stat-gear2',gear3:'stat-gear3',esper:'stat-esper',card1:'stat-main',card2:'stat-sub'};
  const picker=lab.querySelector('[data-stat-picker]');
  const options=lab.querySelector('[data-stat-options]');
  const removeSelection=lab.querySelector('[data-stat-picker-remove]');
  const title=lab.querySelector('[data-stat-picker-title]');
  const search=lab.querySelector('[data-stat-search]');
  const gearControlsPanel=lab.querySelector('[data-stat-gear-controls]');
  const gearCount=lab.querySelector('[data-stat-gear-count]');
  const summary=lab.querySelector('[data-stat-picker-summary]');
  const reset=lab.querySelector('[data-stat-reset-filters]');
  const filterStrip=workshopActiveFilterStrip(summary);
  const more=lab.querySelector('[data-stat-more]');
  const pickerState=new Map();
  let paintEsperChooser=()=>{},paintRadioChoices=()=>{};
  const pickerPanels=()=>[...gearControlsPanel.querySelectorAll('details:not([data-party-vc-choices]):not([data-esper-choice] details)')];
  const esperQuickStatInputs=()=>[...gearControlsPanel.querySelectorAll('[data-esper-quick-stat]')];
  const paintEsperQuickPair=()=>{
    const inputs=esperQuickStatInputs();
    gearControlsPanel.querySelector('[data-esper-quick-pair]')?.setAttribute('aria-pressed',
      String(inputs.length===2&&inputs.every(input=>input.checked)));
  };
  const addEsperRequirement=()=>{
    const group=gearControlsPanel.querySelector('[data-esper-requirement]');
    const rule=gearControlsPanel.querySelector('[name=stat-rule]');
    if(!group||!rule)return;
    const stat=group.querySelector('[data-esper-requirement-stat]');
    const op=group.querySelector('[data-esper-requirement-op]');
    const value=group.querySelector('[data-esper-requirement-value]');
    const status=group.querySelector('[data-esper-requirement-feedback]');
    const {rule:next,error}=workshopAppendStatRequirement(rule.value,stat.value,op.value,value.value,rule.dataset.workshopStatRule.split(','));
    status.textContent=error||'Requirement added to the stat rule.';
    if(error)return;
    rule.value=next;value.value='';
    stat.closest('[data-esper-choice]')?.querySelector('summary')?.focus();
    if(stat.tagName==='SELECT')stat.focus();
    rule.dispatchEvent(new Event('input',{bubbles:true}));
  };
  const pageSize=120;
  let visibleChoices=pageSize,defaultFilterValues=[],matchingCount=0;
  const pickerControls=()=>[...gearControlsPanel.querySelectorAll('[name]')];
  const pickerValues=()=>pickerControls().filter(control=>control.type!=='checkbox'&&control.type!=='radio'||control.checked)
    .map(control=>[control.name,control.value]);
  const restorePickerValues=(saved=[])=>{
    const params=new URLSearchParams(saved);
    for(const control of pickerControls()){
      if(control.type==='checkbox'||control.type==='radio')control.checked=params.getAll(control.name).includes(control.value);
      else if(params.has(control.name))control.value=params.get(control.name);
    }
  };
  const output=lab.querySelector('[data-stat-results]');
  const statPanel=lab.closest('#report-advanced-statistics');
  const otherOutput=statPanel?.querySelector('[data-other-modifiers]');
  const offenseOutput=statPanel?.querySelector('[data-offense-modifiers]');
  const editorBody=lab.querySelector('[data-stat-editor-body]');
  const status=lab.querySelector('[data-stat-status]');
  const cache=new Map(),esperCommitByChoice=new WeakMap();
  let slotButton=null, choiceRequest=0, reportRequest=null, choices=[];
  const path=lab.dataset.unitPath;
  const makeURL=(view,values)=>{
    const url=new URL(path,location.href);
    url.search=values ? values.toString() : location.search;
    url.searchParams.set('statsView',view);
    return url;
  };
  async function read(url,signal) {
    const r=await fetch(url,{headers:{accept:'application/json'},signal});
    if (!r.ok) throw Error('Could not update the loadout');
    return r.json();
  }
  function closePicker(returnFocus=true) {
    picker.hidden=true; delete lab.dataset.boardOpen; choiceRequest++;
    if (returnFocus) (slotButton?.isConnected?slotButton:lab.querySelector('[data-stat-editor="'+slotButton?.dataset.statEditor+'"]'))?.focus();
  }
  function normalize(value) {
    return lookupText(value);
  }
  function tile(text,pick,selected=false,item=null) {
    const b=document.createElement('button');
    b.type='button';b.dataset.statChoice=pick;
    b.setAttribute('aria-pressed',String(selected));
    if(item?.boardCommit){esperCommitByChoice.set(b,item.boardCommit);if(!item.boardCommit.reason)b.dataset.esperCommitsRoute='';}
    if(item&&slotButton?.dataset.statSlot?.startsWith('support')){
      b.classList.add('loadout-choice');
      const name=document.createElement('span');name.className='loadout-choice-name';name.textContent=text;
      b.append(name);
      const detail=item.description||item.effects?.join(' · ');
      if(detail){const summary=document.createElement('small');summary.textContent=detail;b.append(summary);}
      if(item.inOtherSlot){
        const note=document.createElement('small');note.textContent='Already equipped in the other slot';
        b.append(note);b.disabled=true;
      }
      return b;
    }
    if(item) {
      b.classList.add('loadout-choice');
      const mat=document.createElement('span');mat.className='loadout-art-mat';
      if(item.icon){
        const img=document.createElement('img');
        img.src=item.icon;img.alt='';img.loading='lazy';img.decoding='async';mat.append(img);
      } else {
        mat.classList.add('loadout-art-missing');
        const fallback=document.createElement('span');
        fallback.textContent=slotButton?.dataset.statSlot==='esper'?'✧':'—';
        fallback.setAttribute('aria-hidden','true');mat.append(fallback);
      }
      const rarity=['N','R','SR','MR','UR'][item.rarity];
      if(rarity){
        const stamp=document.createElement('img');
        stamp.className='loadout-rarity';stamp.src='/art/'+rarity+'_32.webp';stamp.alt=rarity;
        mat.append(stamp);
      }
      const name=document.createElement('span');name.className='loadout-choice-name';name.textContent=text;
      b.append(mat,name);
    } else {
      b.className='loadout-remove';
      b.textContent=text;
    }
    if(item?.evocationName&&slotButton?.dataset.statSlot==='esper'){
      const line=document.createElement('small');
      line.textContent='Evocation: '+item.evocationName;b.append(line);
    }
    if(item?.stats?.length||item?.statFocus){
      const snippet=document.createElement('small');
      const extra=item.stats?.slice(0,3).map(([key,value])=>key+' '+value).join(' · ');
      snippet.textContent=(item.subPreview?'Main Card archive stats · ':'')+(item.statFocus||extra);
      b.append(snippet);
    }
    if(item?.compatibility){
      const fit=document.createElement('small');const job=item.compatibilityJob,label=job?.label?'Main job: '+job.label:'';
      if(label&&job.art)fit.innerHTML=item.compatibility.split(' · ').map(part=>part===label?
        'Main job: '+inlineReferenceMarkup(job.label,job.art):vcReportEscape(part)).join(' · ');
      else fit.textContent=item.compatibility;
      b.append(fit);
    }
    if(item?.wearerMechanics?.length){
      const details=document.createElement('span');
      details.innerHTML=vcMechanicsMarkup(item.wearerMechanics);
      b.append(...details.childNodes);
    }
    if(item?.boardStatMatch){
      const effect=document.createElement('small');effect.className='gear-effect-match';
      const route=item.filteredStats;
      const totals=[Number.isFinite(route?.hit)&&route.hit>0?route.hit+' Aim':null,
        Number.isFinite(route?.spd)&&route.spd!==item.statValues?.spd?route.spd+' AGI':null].filter(Boolean);
      effect.dataset.esperBoardStatMatch='';
      effect.textContent=[totals.length?'With this board: '+totals.join(' · '):null,item.boardStatMatch,
        item.boardCommit&&!item.boardCommit.reason?'Equip with nodes':null].filter(Boolean).join(' · ');
      b.append(effect);
    }
    if(item?.boardMatch?.length){
      const effect=document.createElement('small');effect.className='gear-effect-match';
      effect.textContent=item.boardMatch.join(' / ');b.append(effect);
    }
    if(Array.isArray(item?.mechanics)&&slotButton?.dataset.statSlot?.startsWith('card')){
      b.classList.add('dossier-vc-choice','vc-choice-tile');
      if(item.pickerHidden){const effect=document.createElement('small');effect.className='vc-picker-identity';effect.textContent=vcPickerLabels[item.pickerHidden];b.append(effect);}
      if(Number.isFinite(item.cost)){
        const meta=document.createElement('small');meta.className='vc-picker-identity';meta.textContent='Cost '+item.cost;b.append(meta);
      }
      if(item.mastery){const holo=document.createElement('small');holo.textContent='Holo Mastery';b.append(holo);}
      if(slotButton.dataset.statSlot==='card2'){
        const note=document.createElement('small');note.textContent=item.subPreview||'Sub Card contribution not recorded';b.append(note);
      }
      const matchKeys=new Set((item.matchEffects||[]).map(vcDisplayKey));
      const mechanics=document.createElement('span');
      mechanics.innerHTML=vcMechanicsMarkup(item.mechanics.map(row=>({...row,featured:matchKeys.has(row.key)})),{sub:slotButton.dataset.statSlot==='card2'});
      b.append(...mechanics.childNodes);
    }else if(item?.matchEffects?.length){
      const effect=document.createElement('small');effect.className='gear-effect-match';
      effect.textContent=item.matchEffects.slice(0,2).map(row=>(vcScopes[row.scope?.[0]]?vcScopes[row.scope[0]]+' · ':'')+(slotButton?.dataset.statSlot?.startsWith('card')?cardEffectDisplay:gearEffectDisplay)(row)).join(' · ');
      b.append(effect);
    }
    return b;
  }
  function paintChoices() {
    if (picker.hidden||!slotButton) return;
    const words=normalize(search.value).split(/\s+/).filter(Boolean);
    const isGear=!gearControlsPanel.hidden;
    const pairs=isGear?pickerValues():[];
    const values=new URLSearchParams(pairs);
    const settings=Object.fromEntries(values);
    const isCard=slotButton.dataset.statSlot.startsWith('card');
    if(isCard){
      settings.elementIds=values.getAll('element').map(Number);
      settings.jobGroups=values.getAll('jobGroup');
      settings.effectFeatures=values.getAll('vc-feature');
      settings.featureLogic=values.get('vc-feature-logic')==='or'?'or':'and';
      settings.subCard=slotButton.dataset.statSlot==='card2';
    }
    const isEsper=slotButton.dataset.statSlot==='esper';
    if(isGear){
      const min=gearControlsPanel.querySelector('[name=min]');
      if(min){min.disabled=!settings.stat;if(min.disabled)min.value='';}
    }
    const gearQuery=isCard?vcPickerSearch({...settings,q:search.value}):{...settings,q:search.value};
    const eligible=isCard?choices.filter(row=>vcPickerCanShow(row,gearQuery.q,gearQuery.pickerReveal)).map(row=>vcPickerEffectView(row,gearQuery.q,gearQuery.pickerReveal)):choices;
    if(isEsper){paintEsperChooser();paintEsperQuickPair();}
    else paintRadioChoices();
    const current=getValues();
    const found=isEsper?filterEspers(choices,esperFilterSettings(new URLSearchParams({...settings,q:search.value}),'name'),{commit:true,
      current:{id:slotButton.dataset.equippedId,stage:current.get('stat-awake'),nodes:current.get('stat-board')}}):isGear?gearFind(eligible,gearQuery):choices.filter(row=>words.every(word=>normalize(row.name+' '+row.id).includes(word)));
    if(isCard&&['rarity','release'].includes(settings.sort)){
      const order=settings.order==='asc'?1:-1;
      found.sort((a,b)=>(settings.sort==='rarity'?order*((a.rarity??-1)-(b.rarity??-1)):0)||
        Number(a.releaseRank==null)-Number(b.releaseRank==null)||((settings.sort==='release'?order:-1)*((a.releaseRank??0)-(b.releaseRank??0)))||
        a.name.localeCompare(b.name,'en')||a.id.localeCompare(b.id,'en'));
    }
    const rendered=[];
    const field=slotButton.dataset.statSlot;
    const otherSupport=field==='support1'?'support2':field==='support2'?'support1':null;
    const blocked=otherSupport?lab.querySelector('[data-stat-slot="'+otherSupport+'"]')?.dataset.equippedId:null;
    const key=Object.hasOwn(gearStatNames,settings.sort)?settings.sort:settings.stat;
    for (const row of found.slice(0,visibleChoices)) {
      const statFocus=isEsper?['spd','hp','atk','mag',...([key].filter(k=>!['spd','hp','atk','mag'].includes(k)))].flatMap(k=>
        Number.isFinite(row.statValues[k])?[(gearStatNames[k]||k.toUpperCase())+' '+row.statValues[k]]:[]).join(' · '):
        key&&Number.isFinite(row.statValues?.[key])?gearStatNames[key]+' '+row.statValues[key]:'';
      const typeRows=row.equipmentTypes||[];
      const button=tile(row.name+(typeRows.length===1?' · '+typeRows[0].label:''),row.id,row.id===slotButton.dataset.equippedId,{...row,inOtherSlot:Boolean(blocked&&row.id===blocked),statFocus,boardMatch:isEsper?row.boardBonuses[settings.board]:undefined});
      if(typeRows.length>1){
        const wrap=document.createElement('div');wrap.className='equipment-type-result';
        const group=document.createElement('div');group.className='dossier-equipment-types';
        group.setAttribute('role','group');group.setAttribute('aria-label',row.name+' equipment type');
        const active=getValues().get(params[field]+'-type');
        const equipped=row.id===slotButton.dataset.equippedId;
        const known=typeRows.some(type=>row.id+':'+type.id===active);
        if(known)button.dataset.statChoiceType=active;
        else if(!equipped)button.dataset.statChoiceType=row.id+':'+typeRows[0].id;
        for(const type of typeRows){
          const choice=document.createElement('button');choice.type='button';choice.className='button client-enamel';
          choice.dataset.statChoice=row.id;choice.dataset.statChoiceType=row.id+':'+type.id;
          choice.textContent=type.label;
          choice.setAttribute('aria-label','Equip '+row.name+' as '+type.label);
          choice.setAttribute('aria-pressed',String(equipped&&active===choice.dataset.statChoiceType));
          group.append(choice);
        }
        wrap.append(button,group);rendered.push(wrap);
      }else rendered.push(button);
    }
    const controls=pickerControls(),defaults=new URLSearchParams(defaultFilterValues);
    for(const field of gearControlsPanel.querySelectorAll('[data-workshop-stat-rule]'))workshopSyncStatRule(field);
    const entries=workshopAppliedFilters(controls,{
      defaultValue:control=>defaults.get(control.name)??control.dataset.filterDefault??'',
      remove:()=>{visibleChoices=pageSize;paintChoices();}
    });
    if(search.value.trim())entries.unshift({id:'search\n'+search.value,label:'Search: '+search.value.trim(),
      remove:()=>{search.value='';visibleChoices=pageSize;paintChoices();}});
    workshopPaintFilterStrip(filterStrip,entries,search);
    matchingCount=found.length;
    summary.hidden=false;
    reset.hidden=!search.value&&new URLSearchParams(pickerValues()).toString()===new URLSearchParams(defaultFilterValues).toString();
    gearCount.textContent=found.length?(found.length>visibleChoices?'Showing '+visibleChoices+' of '+found.length+' matches':found.length+(found.length===1?' match':' matches')):'No items match.';
    if(slotButton.dataset.statSlot)pickerState.set(slotButton.dataset.statSlot,{query:search.value,settings:pickerValues(),panels:pickerPanels().map(node=>node.open)});
    const needsMore=found.length>visibleChoices;
    // Keep focus on the control even after loading the last group.
    more.hidden=!needsMore&&document.activeElement!==more;
    more.textContent=needsMore?'Show '+Math.min(pageSize,found.length-visibleChoices)+' more results':'All results shown';
    more.setAttribute('aria-disabled',String(!needsMore));
    options.replaceChildren(...rendered);
  }
  async function openPicker(button) {
    const n=++choiceRequest;
    slotButton=button;delete lab.dataset.boardOpen;const field=button.dataset.statSlot;
    const slotLabel=button.querySelector('.stat-slot-label').textContent;
    title.textContent=(field.startsWith('support')?'Choose a passive · ':'Equip · ')+slotLabel;
    if(removeSelection)removeSelection.hidden=!button.dataset.equippedId;
    picker.hidden=false;editorBody.hidden=true;search.closest('label').hidden=false;options.hidden=false;search.value='';
    gearControlsPanel.hidden=true;summary.hidden=true;more.hidden=true;visibleChoices=pageSize;
    options.textContent='Loading…';search.placeholder=field==='esper'?'Esper or evocation':field.startsWith('support')?'Passive name':'';search.focus();
    try {
      const cacheKey=field==='card2'?field+':'+(getValues().get('stat-elder')==='0'?'standard':'elder'):field;
      if (!cache.has(cacheKey)) {
        const url=makeURL('choices');url.searchParams.set('slot',field);
        cache.set(cacheKey,await read(url));
      }
      if (n!==choiceRequest) return;
      const data=cache.get(cacheKey);choices=data.items;
      gearControlsPanel.innerHTML=data.controls||'';
      filterStrip.dataset.signature='';
      gearControlsPanel.hidden=!data.controls;
      paintEsperChooser=field==='esper'&&typeof workshopMountEsperChoices==='function'?
        workshopMountEsperChoices(gearControlsPanel):()=>{};
      paintRadioChoices=workshopMountRadioPickerChoices(gearControlsPanel);
      defaultFilterValues=pickerValues();
      const saved=pickerState.get(field);
      if(saved){
        search.value=saved.query;
        restorePickerValues(saved.settings);
        pickerPanels().forEach((node,i)=>{node.open=Boolean(saved.panels?.[i]);});
      }
      paintChoices();
    } catch {
      if(n===choiceRequest)options.textContent='Couldn’t load choices. Select the slot again to retry.';
    }
  }
  function paintSlot(slot) {
    const b=lab.querySelector('[data-stat-slot="'+slot.field+'"]');
    if(!b)return;
    b.dataset.equippedId=slot.id||'';
    const remove=lab.querySelector('[data-stat-slot-remove="'+slot.field+'"]');
    if(remove)remove.hidden=!slot.id;
    b.classList.toggle('equipped',!!slot.id);
    b.classList.toggle('has-slot-art',!!slot.icon);
    b.setAttribute('aria-label',slot.label+': '+(slot.name||'empty'));
    b.querySelector('.stat-slot-name').textContent=slot.name||'Empty';
    const icon=b.querySelector('.stat-slot-icon');icon.textContent=slot.id?slot.glyph:'+';
    if(slot.icon){const img=document.createElement('img');img.src=slot.icon;img.alt='';icon.replaceChildren(img);}
  }
  async function apply(values,focus=slotButton,keepOpen=false) {
    reportRequest?.abort();
    const pickerTurn=choiceRequest;
    const pending=new AbortController();reportRequest=pending;
    status.textContent='Updating loadout…';output.setAttribute('aria-busy','true');
    try {
      const result=await read(makeURL('report',values),pending.signal);
      if(reportRequest!==pending)return;
      result.slots.forEach(paintSlot);
      output.innerHTML=result.html;
      if(otherOutput&&typeof result.otherHtml==='string')otherOutput.innerHTML=result.otherHtml;
      if(offenseOutput&&typeof result.offenseHtml==='string')offenseOutput.innerHTML=result.offenseHtml;
      const current=new URL(location.href);
      current.search=values.toString();
      history.replaceState(history.state,'',current);
      status.textContent='';
      if(!keepOpen&&pickerTurn===choiceRequest){
        closePicker(false);
        focus?.focus();
      }
      return result;
    } catch(error) {
      if(error.name!=='AbortError'&&reportRequest===pending)status.textContent='Couldn’t update the loadout. Try the selection again.';
    } finally {
      if(reportRequest===pending)output.removeAttribute('aria-busy');
    }
  }
  const getValues=()=>new URLSearchParams(location.search);
  const create=(name,text,cls)=>{
    const el=document.createElement(name);
    if(text)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  };
  function boardEditor(data) {
    const values=getValues();
    renderEsperBoardEditor(data,editorBody,values.get('stat-awake'),(values.get('stat-board')||'').split(',').filter(Boolean),(stage,nodes)=>{
      values.set('stat-awake',stage);
      values.set('stat-board',nodes.join(','));
      apply(values,null,true);
    });
  }
  function materiaEditor(data) {
    const values=getValues();
    let initial=true;
    renderTruststoneEditor(data,editorBody,(values.get('stat-stones')||'').split(','),(values.get('stat-perks')||'').split(','),(stones,perks)=>{
      if(initial){initial=false;return;}
      values.set('stat-stones',stones.join(','));
      values.set('stat-perks',perks.join(','));
      apply(values,null,true);
    });
  }
  async function openEditor(kind,button){
    const n=++choiceRequest;slotButton=button;
    picker.hidden=false;editorBody.hidden=false;search.closest('label').hidden=true;options.hidden=true;gearControlsPanel.hidden=true;summary.hidden=true;more.hidden=true;
    if(kind==='board')lab.dataset.boardOpen='';else delete lab.dataset.boardOpen;
    if(removeSelection)removeSelection.hidden=true;
    title.textContent=kind==='board'?'Esper Board':'TMR · Truststones';
    editorBody.textContent='Loading…';
    try{
      const data=await read(makeURL(kind));
      if(n!==choiceRequest)return;
      if(kind==='board')boardEditor(data);else materiaEditor(data);
    } catch {if(n===choiceRequest)editorBody.textContent='Couldn’t load the editor. Go back and retry.';}
  }
  lab.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button===removeSelection||button.matches('[data-stat-slot-remove]')){
      const slot=button===removeSelection?slotButton:lab.querySelector('[data-stat-slot="'+button.dataset.statSlotRemove+'"]');
      if(!slot?.dataset.equippedId)return;
      const field=slot.dataset.statSlot,values=getValues();
      if(field==='esper')for(const key of ['stat-board','stat-awake'])values.delete(key);
      if(field==='gear3')for(const key of ['stat-stones','stat-perks'])values.delete(key);
      values.delete(params[field]+'-type');values.set(params[field],'');apply(values,slot);return;
    }
    if(button.matches('[data-stat-slot]')) {openPicker(button);return;}
    if(button.matches('[data-stat-editor]')) {openEditor(button.dataset.statEditor,button);return;}
    if(button.matches('[data-stat-cancel]')) {closePicker();return;}
    if(button===reset){
      search.value='';
      restorePickerValues(defaultFilterValues);
      visibleChoices=pageSize;paintChoices();search.focus();return;
    }
    if(button===more){
      if(more.getAttribute('aria-disabled')==='false'){visibleChoices+=pageSize;paintChoices();}
      return;
    }
    if(button.matches('[data-stat-choice]')&&slotButton) {
      const values=new URLSearchParams(location.search);
      const field=slotButton.dataset.statSlot;
      const type=button.dataset.statChoiceType||'';
      const typeKey=params[field]+'-type';
      const route=field==='esper'&&esperCommitByChoice.get(button);
      if(route){
        if(route.reason){status.textContent=route.reason;return;}
        values.set(params[field],button.dataset.statChoice);
        values.set('stat-awake',String(route.stage));values.set('stat-board',route.nodes.join(','));
        apply(values);return;
      }
      if(button.dataset.statChoice===slotButton.dataset.equippedId&&(values.get(typeKey)||'')===type){closePicker();return;}
      if(type)values.set(typeKey,type);else values.delete(typeKey);
      if(field==='esper'&&button.dataset.statChoice!==slotButton.dataset.equippedId) for(const key of ['stat-board','stat-awake'])values.delete(key);
      if(field==='gear3'&&button.dataset.statChoice!==slotButton.dataset.equippedId&&!button.dataset.statChoice) for(const key of ['stat-stones','stat-perks'])values.delete(key);
      values.set(params[field],button.dataset.statChoice);
      apply(values);
    }
  });
  lab.addEventListener('change',event=>{
    if(!event.target.matches('[data-stat-elder]'))return;
    const values=getValues();
    if(event.target.checked)values.delete('stat-elder');else values.set('stat-elder','0');
    apply(values,null);
  });
  search.addEventListener('input',()=>{visibleChoices=pageSize;paintChoices();});
  search.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||!search.value.trim()||matchingCount!==1)return;
    const match=options.querySelector('.loadout-choice[data-stat-choice]');
    if(match){event.preventDefault();match.click();}
  });
  gearControlsPanel.addEventListener('click',event=>{
    if(slotButton?.dataset.statSlot!=='esper')return;
    if(event.target.closest('[data-esper-requirement-apply]')){addEsperRequirement();return;}
    if(!event.target.closest('[data-esper-quick-pair]'))return;
    const inputs=esperQuickStatInputs();
    if(inputs.length!==2)return;
    const apply=!inputs.every(input=>input.checked);
    for(const input of inputs)input.checked=apply;
    visibleChoices=pageSize;paintChoices();
  });
  gearControlsPanel.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&event.target.matches('[data-esper-requirement-value]')){
      event.preventDefault();if(!event.isComposing)addEsperRequirement();
    }
  });
  gearControlsPanel.addEventListener('input',event=>{
    if(!event.target.name)return; // Filtering the chooser list must not recalculate equipment matches.
    visibleChoices=pageSize;
    if(event.target.name==='sort'){
      for(const order of gearControlsPanel.querySelectorAll('[name=order]')){
        if(order.type==='radio')order.checked=order.value==='';
        else order.value='';
      }
    }
    paintChoices();
  });
  picker.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!picker.hidden){event.preventDefault();event.stopPropagation();closePicker();}
  });
}

const workshopJump=document.getElementById('workshop-jump-query');
if(workshopJump)document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||event.code!=='Slash'||!event.altKey||event.shiftKey||event.metaKey||event.ctrlKey||
     event.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable=false]), dialog[open]')||
     document.querySelector('dialog[open]'))return;
  event.preventDefault();workshopJump.focus();
});
for(const form of document.querySelectorAll('[data-workshop-jump]')){
  const input=form.querySelector('input');
  const submit=form.querySelector('[data-live-submit]');
  submit.hidden=true;
  const popup=form.querySelector('[data-workshop-jump-results]');
  const status=form.querySelector('[data-workshop-jump-status]');
  let timer,pending,items=[],suppressFocus=false,jobSearch=false;
  const close=()=>{popup.hidden=true;status.textContent='';};
  const stop=()=>{clearTimeout(timer);timer=undefined;const request=pending;pending=undefined;request?.abort();items=[];jobSearch=false;close();if(document.querySelector('[data-private-recommendations]'))submit.hidden=true;};
  const refresh=async()=>{
    timer=undefined;
    const q=input.value.trim();
    if(!q){close();return;}
    const current=new AbortController();pending=current;
    const url=new URL(form.action);
    url.searchParams.set('q',q);url.searchParams.set('view','results');
    const kind=form.elements.namedItem('kind')?.value;
    if(kind)url.searchParams.set('kind',kind);
    try{
      const response=await fetch(url,{signal:current.signal,headers:{Accept:'application/json'}});
      if(!response.ok)throw Error('Search unavailable');
      const payload=await response.json();
      if(pending!==current||input.value.trim()!==q||!form.contains(document.activeElement))return;
      jobSearch=payload.jobSearch===true;
      items=(payload.items||[]).filter(item=>typeof item.href==='string'&&item.href.startsWith('/')&&!item.href.startsWith('//'));
      const list=document.createElement('ul');list.className='workshop-jump-list';
      for(const item of items){
        const li=document.createElement('li'),a=document.createElement('a'),name=document.createElement('strong'),detail=document.createElement('small');
        a.href=item.href; name.textContent=item.name; detail.textContent=item.keyword?item.detail:item.kind+(item.detail?' · '+item.detail:'');
        a.append(name,detail);li.append(a);list.append(li);
      }
      let last;
      if(payload.total>0){
        last=document.createElement('a');last.className='workshop-jump-more';
        last.href=form.action+'?'+new URLSearchParams({q,...(kind?{kind}:{})});last.textContent='See all '+payload.total+(payload.total===1?' result':' results');
      }
      const empty=document.createElement('p');empty.textContent='No matching Workshop records.';
      popup.replaceChildren(...(items.length?[list,...(last?[last]:[])]:[empty]));
      popup.hidden=false;status.textContent=payload.total+' matches available.';
    }catch(error){if(error.name!=='AbortError'&&pending===current){close();submit.hidden=false;submit.textContent='Retry';status.textContent='Live search unavailable. Use Retry or press Enter to open the full results page.';}}
    finally{if(pending===current)pending=undefined;}
  };
  const queue=()=>{stop();submit.hidden=true;timer=setTimeout(refresh,140);};
  document.addEventListener('pointerdown',event=>{if(!form.contains(event.target))stop();});
  input.addEventListener('input',event=>{if(!event.isComposing)queue();});
  input.addEventListener('compositionend',queue);
  input.addEventListener('focus',()=>{if(!suppressFocus&&input.value.trim()&&popup.hidden)queue();});
  form.addEventListener('focusout',event=>{if(!form.contains(event.relatedTarget))stop();});
  form.addEventListener('keydown',event=>{
    if(event.isComposing)return;
    if(event.key==='Escape'){if(!popup.hidden||timer!==undefined||pending){event.preventDefault();stop();suppressFocus=true;input.focus();suppressFocus=false;}return;}
    if(popup.hidden||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    if(['Home','End'].includes(event.key)&&document.activeElement===input)return;
    const links=[...popup.querySelectorAll('a')];if(!links.length)return;
    event.preventDefault();
    const index=links.indexOf(document.activeElement);
    const next=event.key==='Home'?0:event.key==='End'?links.length-1:event.key==='ArrowDown'?(index+1)%links.length:(index<0?links.length-1:index===0?-1:index-1);
    (next===-1?input:links[next])?.focus();
  });

  if(!form.elements.namedItem('kind'))form.addEventListener('submit',event=>{
    if(popup.hidden||!items.length||jobSearch)return;
    const best=items[0];
    if(!best.keyword&&(items.length===1||(best.exact&&!items[1]?.exact))){event.preventDefault();location.assign(best.href);}
  });
}

// Read-only ability reports use the same click/press-and-hold behavior across the Workshop.
{
  let reportDialog,formationAbilityPicker,formationAbilityReturn,hold,point,held,returnFocus;
  function openFormationAbilityPicker(trigger){
    const template=trigger.nextElementSibling;
    if(!template?.matches('template[data-formation-ability-picker-content]')||
       typeof HTMLDialogElement!=='function'||typeof HTMLDialogElement.prototype.showModal!=='function')return false;
    if(!formationAbilityPicker){
      const dialog=document.createElement('dialog');
      dialog.className='client-stats-dialog formation-ability-picker-dialog';
      dialog.setAttribute('aria-labelledby','formation-ability-picker-title');
      dialog.setAttribute('closedby','any');
      const header=document.createElement('div');header.className='client-modal-title';
      const title=document.createElement('h2');title.id='formation-ability-picker-title';
      const form=document.createElement('form');form.method='dialog';
      const close=document.createElement('button');close.className='button client-enamel';close.textContent='Close';close.autofocus=true;
      form.append(close);header.append(title,form);
      const body=document.createElement('div');body.className='formation-ability-picker-body';
      dialog.append(header,body);document.body.append(dialog);
      dialog.addEventListener('close',()=>{
        const opener=formationAbilityReturn;
        (opener?.trigger.isConnected?opener.trigger:opener?.card?.querySelector('[data-formation-ability-picker]'))?.focus({preventScroll:true});
      });
      formationAbilityPicker=dialog;
    }
    formationAbilityReturn={trigger,card:trigger.closest('[data-party-formation-card]')};
    formationAbilityPicker.querySelector('h2').textContent='Ability report · '+trigger.dataset.formationAbilityPicker;
    const body=formationAbilityPicker.querySelector('.formation-ability-picker-body');
    body.replaceChildren(template.content.cloneNode(true));
    for(const button of body.querySelectorAll('[data-party-ability]'))button.title=button.textContent.trim();
    body.scrollTop=0;
    if(!formationAbilityPicker.open)formationAbilityPicker.showModal();
    return true;
  }
  const buttonSelector='[data-party-ability],[data-ability-report]';
  const pressSelector=buttonSelector+',.attack-row-summary';
  const stopHold=()=>{clearTimeout(hold);hold=null;point=null;};
  function openAbilityReport(trigger){
    if(typeof HTMLDialogElement!=='function'||typeof HTMLDialogElement.prototype.showModal!=='function')return false;
    const template=trigger.nextElementSibling;
    const record=trigger.closest('.profile-ability')||
      (template?.matches('template[data-party-ability-description]')?template.content.firstElementChild:null);
    const name=trigger.dataset.partyAbility||trigger.dataset.abilityReport||record?.dataset.skillName;
    if(!name)return false;
    if(!reportDialog){
      reportDialog=document.createElement('dialog');reportDialog.className='client-stats-dialog shared-ability-dialog';
      reportDialog.setAttribute('aria-labelledby','shared-ability-title');
      reportDialog.setAttribute('closedby','any');
      const header=document.createElement('div');header.className='client-modal-title';
      const title=document.createElement('h2');title.id='shared-ability-title';
      const form=document.createElement('form');form.method='dialog';
      const close=document.createElement('button');close.className='button client-enamel';close.textContent='Close';close.autofocus=true;
      form.append(close);header.append(title,form);
      const body=document.createElement('div');body.className='shared-ability-body';
      reportDialog.append(header,body);document.body.append(reportDialog);
      reportDialog.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus();});
    }
    returnFocus=trigger;
    reportDialog.querySelector('h2').textContent=name;
    const body=reportDialog.querySelector('.shared-ability-body');
    body.replaceChildren();
    if(record){
      if(record.matches('details')){
        const tags=record.querySelector('.attack-tags');
        if(tags)body.append(tags.cloneNode(true));
      }
      for(const child of record.children){
        if(child.matches(':is(summary,.ability-heading,template)'))continue;
        const copy=child.cloneNode(true);
        copy.removeAttribute('id');
        for(const node of copy.querySelectorAll('[id]'))node.removeAttribute('id');
        for(const node of copy.querySelectorAll(buttonSelector))node.remove();
        body.append(copy);
      }
    }else{
      const description=document.createElement('p');
      description.textContent=trigger.dataset.partyAbilityDescription||'No verified description is available for this ability.';
      body.append(description);
    }
    body.scrollTop=0;
    if(!reportDialog.open)reportDialog.showModal();
    return true;
  }
  document.addEventListener('pointerdown',event=>{
    const trigger=event.target.closest?.(pressSelector);
    if(!trigger||event.button!==0||!event.isPrimary)return;
    stopHold();held=null;point=[event.clientX,event.clientY];
    hold=setTimeout(()=>{if(openAbilityReport(trigger))held=trigger;},470);
  });
  for(const name of ['pointerup','pointercancel'])document.addEventListener(name,stopHold);
  document.addEventListener('pointermove',event=>{
    if(point&&Math.hypot(event.clientX-point[0],event.clientY-point[1])>10)stopHold();
  });
  document.addEventListener('contextmenu',event=>{if(event.target.closest?.(pressSelector)&&held)event.preventDefault();});
  document.addEventListener('click',event=>{
    const picker=event.target.closest?.('[data-formation-ability-picker]');
    if(picker&&openFormationAbilityPicker(picker)){event.preventDefault();return;}
    const trigger=event.target.closest?.(pressSelector);
    if(!trigger)return;
    if(held===trigger){held=null;event.preventDefault();return;}
    if(trigger.matches(buttonSelector)&&openAbilityReport(trigger))event.preventDefault();
  },true);
}
