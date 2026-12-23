(() => {
  const resume = document.querySelector('[data-home-formation]');
  if (!resume) return;
  const title=resume.querySelector('[data-home-formation-title]');
  const note=document.querySelector('[data-home-formation-note]');
  if(!title||!note)return;
  const draftKey = 'visions-workshop:last-party:v1';
  const update = () => {
    let draft = '';
    try { draft = localStorage.getItem(draftKey) || ''; } catch {}
    const parsed = new URLSearchParams(draft);
    const hasParty = draft.startsWith('?') && draft.length <= 16000 &&
      ['unit','p2-unit','p3-unit','p4-unit','p5-unit'].some(key => parsed.get(key)?.trim());
    title.textContent = hasParty ? 'Resume Formation' : 'Build a formation';
    note.textContent = hasParty
      ? 'Open your current draft.'
      : 'Start with an empty formation, then choose units and gear.';
  };
  update();
  window.addEventListener('pageshow',update);
  window.addEventListener('storage',event=>{if(event.key===draftKey||event.key===null)update();});
})();

(() => {
  const menu=document.querySelector('.player-nav-mobile');
  const toggle=menu?.querySelector('summary');
  if(!menu?.contains||!toggle) return;
  const close=(returnFocus=false)=>{
    if(!menu.open)return;
    menu.open=false;
    if(returnFocus)toggle.focus();
  };
  document.addEventListener('click',event=>{
    if(!menu.contains(event.target)||event.target.closest?.('a[href]'))close();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&menu.open){event.preventDefault();close(true);}
  });
  window.addEventListener('pageshow',()=>close());
})();

(() => {
  const toggle=document.querySelector('[data-workshop-sidebar-toggle]');
  if(!toggle)return;
  const key='visions-workshop:sidebar-collapsed:v2';
  const legacyKey='visions-workshop:formation-sidebar-collapsed:v1';
  let collapsed=false;
  const apply=()=>{
    document.body.toggleAttribute('data-workshop-sidebar-collapsed',collapsed);
    toggle.setAttribute('aria-expanded',String(!collapsed));
    const label=collapsed?'Show sidebar':'Hide sidebar';
    toggle.setAttribute('aria-label',label);
    toggle.setAttribute('title',label);
  };
  const restore=()=>{
    try{collapsed=(localStorage.getItem(key)??localStorage.getItem(legacyKey))==='true';}catch{}
    apply();
  };
  restore();
  toggle.hidden=false;
  toggle.addEventListener('click',()=>{
    collapsed=!collapsed;
    apply();
    try{localStorage.setItem(key,String(collapsed));}catch{}
  });
  window.addEventListener('pageshow',restore);
  window.addEventListener('storage',event=>{if(event.key===key||event.key===legacyKey||event.key===null)restore();});
})();

// The hint is local to this browser, not a site or account setting.
(() => {
 const link=document.querySelector('[data-workshop-mailbox]'),hint=document.querySelector('[data-workshop-mailbox-hint]'),dismiss=hint?.querySelector('[data-workshop-mailbox-dismiss]');
 if(!link)return;
 const key='visions-workshop:mailbox-hint-dismissed:v1';
 let seen=false;
 const render=()=>{const show=Boolean(hint&&!seen);if(hint)hint.hidden=!show;link.toggleAttribute('data-mailbox-unread',show);};
 const refresh=()=>{try{seen=seen||localStorage.getItem(key)==='true';}catch{}render();};
 const hide=()=>{seen=true;try{localStorage.setItem(key,'true');}catch{}render();};
 refresh();
 link.addEventListener('click',hide);
 dismiss?.addEventListener('click',()=>{hide();link.focus();});
 window.addEventListener('pageshow',refresh);
 window.addEventListener('storage',event=>{if(event.key===key||event.key===null)refresh();});
})();

(() => {
  const stage=document.querySelector('[data-home-backdrop]');
  const toggle=document.querySelector('[data-home-backdrop-toggle]');
  if(!stage||!toggle)return;
  const options=JSON.parse(stage.dataset.homeBackdrop);
  if(options.length<2)return;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const key='visions-workshop:home-art-paused:v1';
  let image=stage.querySelector('img'),sequence=[],timer,paused=false,visible=true,run=0;
  try{paused=localStorage.getItem(key)==='1';}catch{}
  const schedule=()=>{
    clearTimeout(timer);
    if(!paused&&!motion.matches&&visible&&!document.hidden)timer=setTimeout(advance,12000);
  };
  const advance=()=>{
    if(!sequence.length){
      sequence=options.filter(file=>!image.src.endsWith('/'+file));
      for(let i=sequence.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[sequence[i],sequence[j]]=[sequence[j],sequence[i]];}
    }
    const next=new Image(),id=++run;
    next.alt='';next.decoding='async';
    next.onload=()=>{
      if(id!==run||paused||motion.matches||document.hidden||!visible)return;
      const previous=image;
      stage.append(next);image=next;
      const fade=next.animate([{opacity:0},{opacity:1}],{duration:1100,easing:'ease-in-out'});
      fade.finished.then(()=>previous.remove(),()=>previous.remove());
      schedule();
    };
    next.onerror=schedule;
    next.src='/art/'+sequence.pop();
  };
  const update=()=>{
    run++;
    toggle.hidden=motion.matches;
    toggle.textContent=paused?'Resume background art':'Pause background art';
    schedule();
  };
  toggle.addEventListener('click',()=>{paused=!paused;try{localStorage.setItem(key,paused?'1':'0');}catch{}update();});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();}).observe(stage);
  document.addEventListener('visibilitychange',schedule);
  motion.addEventListener('change',update);
  update();
})();
(() => {
  if(location.origin!=='http://127.0.0.1:4200'||/^\/map-browser(?:\/|$)/.test(location.pathname))return;
  const header=document.querySelector('#workshop-content>.workshop-global-search');
  const search=header?.querySelector(':scope>.workshop-jump');
  if(!search)return;
  header.setAttribute('data-workshop-header-composed','');
  const main=header.closest('main');
  const visible=node=>!node.closest('dialog,template,[hidden],[inert]')&&node.getClientRects().length>0;
  const source=[...main.querySelectorAll('h1')].find(visible);
  const headingBox=document.createElement('div');headingBox.className='workshop-header-identity';
  if(source){
    const parent=source.parentElement;
    const titleWrap=source.closest('.client-titlebar,.workshop-reference-heading,.formation-page-header,.formation-heading-copy,.damage-title,.hero,.beta-header');
    const lead=[...(titleWrap??parent).querySelectorAll('.workshop-page-lead:not(.workshop-maker-note)')].find(visible);
    if(lead){
      lead.classList.add('workshop-header-cue');
      if(!lead.title)lead.title=lead.textContent.trim();
      header.append(lead);
    }
    source.classList.add('workshop-header-title');headingBox.append(source);
    // Leave route-specific actions and help where they were. Hide only a
    // title-only container; Formation Beta still uses its wrapper as an anchor.
    for(let wrap=parent;wrap&&wrap!==main&&wrap!==header;wrap=wrap.parentElement){
      if(wrap.childElementCount||wrap.textContent.trim())break;
      wrap.dataset.workshopTitleMoved='';
    }
    if(!parent.querySelector('h1')&&parent.matches('.beta-header,.client-titlebar,.workshop-reference-heading,.formation-page-header,.formation-heading-copy'))parent.dataset.workshopHasGlobalTitle='';
  }else{
    const h=document.createElement('h1');h.className='workshop-header-title';
    h.textContent=document.title.replace(/ [—–-] Visions Workshop$/i,'').trim()||'Visions Workshop';
    headingBox.append(h);
  }
  const left=document.createElement('div');left.className='workshop-header-left';left.append(headingBox);
  search.before(left);
  left.append(search);
})();

/* Keep local preview tools accessible without reserving room above every phone page. */
(() => {
  if(/^\/(?:map-browser|formation-beta)(?:\/|$)/.test(location.pathname))return;
  const card=document.querySelector('#workshop-sidebar > .workshop-local-card');
  if(!card)return;
  const phone=matchMedia('(max-width:800px)');
  let panel;
  const sync=()=>{
    if(phone.matches&&!panel){
      panel=document.createElement('details');panel.className='workshop-local-preview-tools';
      const title=document.createElement('summary');title.textContent='Local preview tools';
      card.before(panel);panel.append(title,card);
    }else if(!phone.matches&&panel){
      panel.before(card);panel.remove();panel=null;
    }
  };
  sync();phone.addEventListener('change',sync);
})();

(() => {
  if(location.pathname!=='/party-formation')return;
  const fold=document.querySelector('[data-formation-saved-fold]');
  if(!fold)return;
  const mobile=matchMedia('(max-width: 760px)');
  const sync=()=>{
    if(mobile.matches&&fold.contains(document.activeElement))fold.querySelector('summary')?.focus({preventScroll:true});
    fold.open=!mobile.matches;
  };
  sync();mobile.addEventListener('change',sync);
})();
