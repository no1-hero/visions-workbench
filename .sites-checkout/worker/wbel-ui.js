import {planKey,validEventPlan} from './wbel-event-desk-ui.v1.js';
import {checkWbelLineup,selectWbelNativeSwap} from './wbel-rules.v1.js';
import {wbelUnitPicker,wbelUnitTile} from './wbel-unit-picker.v1.js';
function mountWbel(){
  const root=document.querySelector('[data-wbel-check]'),form=document.querySelector('[data-party-form]');
  if(!root||!form)return;
  const get=sel=>root.querySelector(sel), roster=JSON.parse(get('[data-wbel-data]').textContent);
  const key='visions-workshop:wbel-core:v1';
  const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')??{}}catch{return {}}};
  const old=read(), valid=id=>Object.hasOwn(roster,id)&&roster[id].eligible===true;
  const state={core:Array.from({length:6},(_,i)=>typeof old.core?.[i]==='string'&&Object.hasOwn(roster,old.core[i])?old.core[i]:''),burned:Array.isArray(old.burned)?old.burned.filter(valid):[],
    cap:Number.isInteger(old.cap)&&old.cap>0&&old.cap<=9999?old.cap:null};
  const create=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text||''});
  const write=()=>{try{localStorage.setItem(key,JSON.stringify(state));}catch{}};
  const dialog=get('#wbel-core-picker'),picker=wbelUnitPicker(dialog);
  const clearCore=dialog.querySelector('[data-wbel-core-clear]');
  let activeCore=-1,limit=24;
  const inputs=state.core.map((_,i)=>{
    const slot=create('button');slot.type='button';slot.className='button client-enamel wbel-core-slot';
    slot.setAttribute('aria-haspopup','dialog');slot.setAttribute('aria-controls',dialog.id);
    slot.addEventListener('click',()=>{
      activeCore=i;limit=24;picker.reset();
      dialog.querySelector('h2').textContent='Choose core unit '+(i+1);
      paintPicker();picker.open(slot);
    });
    get('[data-wbel-core]').append(slot);return slot;
  });
  const alreadyInOtherCoreSlot=id=>state.core.some((current,slot)=>slot!==activeCore&&current===id);
  const setCore=id=>{
    if(activeCore<0||id&&(!valid(id)||alreadyInOtherCoreSlot(id)))return;
    state.core[activeCore]=id;write();paint();picker.close();
  };
  function paintPicker(){
    const {rows,pending,error}=picker.searchRows(roster,()=>{if(dialog.open)paintPicker();});
    picker.context.textContent=state.core[activeCore]?'Current: '+roster[state.core[activeCore]].name+(valid(state.core[activeCore])?'':' · ineligible, replace or clear'):'Choose an eligible unit for this slot.';
    picker.status.textContent=error||(pending?'Searching…':rows.length?rows.length+' '+(rows.length===1?'unit':'units'):'No eligible units match these filters.');
    clearCore.hidden=!state.core[activeCore];
    const renderLimit=limit;
    picker.list.replaceChildren(...rows.slice(0,limit).map(([id,row])=>{
      const duplicate=alreadyInOtherCoreSlot(id);
      const detail=['Tier '+row.tier,state.cap&&Number.isInteger(row.cost)?row.cost+' event cost':'',row.job,...(row.kitEvidence||[]),
        duplicate?'In another core slot':'',state.core[activeCore]===id?'Current unit':''].filter(Boolean).join(' · ');
      return wbelUnitTile(row,{label:'Choose '+row.name+', '+detail,detail,onChoose:()=>setCore(id),
        disabled:duplicate,current:state.core[activeCore]===id});
    }));
    if(rows.length>limit){
      const more=create('button','Show more units');more.type='button';more.className='button client-enamel';
      more.addEventListener('click',()=>{limit+=24;paintPicker();
        const newItems=[...picker.list.querySelectorAll('[data-wbel-pick-choice]')].slice(renderLimit);
        (newItems.find(button=>!button.disabled)||picker.input).focus({preventScroll:true});});
      picker.list.append(more);
    }
  }
  clearCore.addEventListener('click',()=>setCore(''));
  picker.onFiltersChange(()=>{limit=24;paintPicker();});
  const cap=get('[data-wbel-cap]'),use=get('[data-wbel-use-flex]'),reset=get('[data-wbel-reset-flex]');
  cap.value=state.cap??'';
  cap.addEventListener('input',()=>{if(cap.validity.valid){state.cap=Number(cap.value)||null;write();paint();}});
  const writeList=(el,rows)=>{
    el.replaceChildren(...rows.map(text=>create('li',text)));el.hidden=!rows.length;
  };
  let selectedFlex='';
  let team=Array.from(form.querySelectorAll('[data-party-member]')).slice(0,3).map(member=>member.dataset.partySelectedUnit||'');
  function paintNativeSwap(){
    const panel=document.querySelector('[data-formation-native-coverage]');
    const target=panel?.querySelector('[data-native-wbel-swap]');
    const payload=panel?.querySelector('[data-native-wbel-candidates]');
    if(!target||!payload)return;
    if(team.filter(Boolean).length!==3||state.core.filter(Boolean).length!==6){
      target.replaceChildren(create('p','Choose your six core and three battle units to verify a WBEL replacement.'));
      return;
    }
    let candidates;
    try { candidates=JSON.parse(payload.textContent); } catch { candidates=null; }
    const choice=selectWbelNativeSwap(candidates,{...state,team},roster);
    if(!choice){
      target.replaceChildren(create('p','No swap met your group or six-card rule and the current WBEL core, flex and tier checks'+(state.cap?', including the saved event cap':'')+'.'));
      return;
    }
    const {row,cost,cut,uncutCost}=choice, current=checkWbelLineup({...state,team},roster).cost;
    const card=create('article');card.className='pc-effect-swap';
    const pair=create('div');pair.className='pc-effect-swap-pair';
    const person=(id,art,caption)=>{
      const box=create('div');box.className='pc-swap-person';
      if(typeof art==='string'&&art.startsWith('/art/')){const img=create('img');img.src=art;img.width=38;img.height=38;img.alt='';box.append(img);}
      const label=create('div');label.append(create('small',caption),create('strong',roster[id].name),create('small','WBEL Tier '+roster[id].tier));box.append(label);return box;
    };
    const arrow=create('span','→');arrow.setAttribute('aria-hidden','true');
    pair.append(person(row.from,row.fromArt,'Slot '+row.slot),arrow,person(row.to,row.toArt,'Alternative'));
    const chips=create('ul');chips.className='pc-effect-swap-chips';
    const gain=create('li');gain.append('✓ '+row.goal+' ',create('strong',row.move));
    chips.append(gain,create('li',row.fit),create('li','Tier '+roster[row.from].tier+' → Tier '+roster[row.to].tier));
    if(state.cap)chips.append(create('li','Event cost '+(current===null?'unknown':current)+' → '+cost+' / '+state.cap+(current!==null&&cost>current?' (+'+(cost-current)+' additional investment)':'')));
    card.append(pair,chips);
    if(cut){
      card.append(create('p','The effect swap alone costs '+uncutCost+' / '+state.cap+' (+'+(uncutCost-state.cap)+' over).'),
        create('p','To fit: replace '+roster[cut.from].name+' with '+roster[cut.to].name+' in slot '+cut.slot+' (same tier, −'+cut.saved+'). Result: '+cost+' / '+state.cap+'. Recheck effects and loadout; only league rules are verified for this second swap.'));
    }
    if(row.lost.length){const lost=create('ul');lost.className='pc-effect-swap-chips pc-effect-loss';lost.append(...row.lost.map(label=>create('li','− '+label+' · Only source lost')));card.append(lost);}
    else card.append(create('p','No unique tracked effect lost.'));
    const foot=create('p','Preview only. Check the loadout and matchup before swapping.');foot.className='pc-foot';card.append(foot);
    target.replaceChildren(card);

  }
  const schedule=document.querySelector('[data-wbel-match-day]');
  const readiness=document.querySelector('[data-wbel-draft-readiness]');
  function paintPlayerMatch(plan){
    const card=schedule.querySelector('[data-wbel-player-match]'),actions=schedule.querySelector('[data-wbel-match-actions]');
    const maps=schedule.querySelector('[data-wbel-map-index]').content.querySelectorAll('[data-key]');
    const map=plan?.matchMap?Array.from(maps).find(row=>row.dataset.key===plan.matchMap):null;
    const display=new Intl.DateTimeFormat('en',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
    const deadline=plan?.matchDeadline?display.format(new Date(plan.matchDeadline+'Z'))+' · '+plan.zone:'Not supplied';
    const link=(label,href)=>{const a=create('a',label);a.href=href;return a;};
    const rows=[['Deadline',deadline],['Assigned map',map?.textContent??(plan?.matchMap?'Variant unavailable in this build':'Not supplied')],['Official bracket/set',plan?.challongeUrl?link('Open Challonge',plan.challongeUrl):'Not supplied']];
    card.replaceChildren(...rows.map(([name,value])=>{const row=create('div'),dd=create('dd');dd.append(value);row.append(create('dt',name),dd);return row;}));
    const params=map?new URLSearchParams({map:map.dataset.key}):null;
    const mapHref=map?'/map-browser?'+new URLSearchParams({map:map.dataset.key})+'#friend-map-detail':'/map-browser';
    actions.replaceChildren(link(map?'Open assigned map':'Browse maps',mapHref),link(map?'Practice on assigned map':'Open Matchup Lab',params?'/matchup-lab?'+params:'/matchup-lab'));
  }
  function paintMatchDay(){
    if(!schedule)return;
    const summary=schedule.querySelector('[data-wbel-day-summary]'),times=schedule.querySelector('[data-wbel-day-times]');
    times.hidden=true;times.replaceChildren();paintPlayerMatch(null);
    let plan;
    try{const raw=localStorage.getItem(planKey);
      if(!raw){summary.textContent='No saved Event Desk schedule in this browser.';return;}
      plan=validEventPlan(JSON.parse(raw));paintPlayerMatch(plan);
    }catch{summary.textContent='Saved Event Desk schedule unavailable. Open Event Desk to review it.';return;}
    const options={timeZone:plan.zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
    const part=Object.fromEntries(new Intl.DateTimeFormat('en',options).formatToParts(new Date()).map(row=>[row.type,row.value]));
    const now=part.year+'-'+part.month+'-'+part.day+'T'+part.hour+':'+part.minute;
    const labels={checkIn:'Check-in',draft:'Draft',play:'Play'};
    const next=Object.keys(labels).find(key=>plan[key]&&plan[key]>=now);
    summary.textContent=plan.title+' · '+plan.zone+(next?' · Next: '+labels[next]:Object.keys(labels).some(key=>plan[key])?' · No upcoming time recorded':' · Times not set');
    const display=new Intl.DateTimeFormat('en',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
    times.replaceChildren(...Object.keys(labels).map(key=>{
      const line=create('div');
      line.append(create('dt',labels[key]),create('dd',plan[key]?display.format(new Date(plan[key]+'Z')):'Not set'));
      return line;
    }));times.hidden=false;
  }
  function paintReadiness(check){
    if(!readiness)return;
    const issues=[...check.coreIssues,...check.teamIssues];
    const available=check.valid&&check.flex.length===1;
    readiness.querySelector('[data-wbel-ready-summary]').textContent=check.valid?'Passes listed WBEL checks':issues.length+' '+(issues.length===1?'check':'checks')+' to resolve';
    const rows=[state.core.filter(valid).length+'/6 eligible core slots · '+check.lineupCount+'/3 battle slots',
      check.lineupCount===3&&check.coreUsed===3?'All 3 from core; no flex in this lineup':
        available?(roster[check.flex[0]]?.name??'Selected unit')+' · eligible flex, unused this phase':
          check.flex.some(id=>state.burned.includes(id))?'Selected non-core unit already used as flex this phase':
          check.lineupCount<3?'Flex pending a full lineup':'No verified flex for this lineup'];
    const corePanel=get('[data-wbel-roster]');
    const coreAction=index=>()=>{
      corePanel.open=true;
      const el=inputs[index]??corePanel.querySelector('summary');
      el.focus();if(Number.isInteger(index))el.click();
    };
    const battleAction=index=>()=>{
      const el=document.querySelector('.formation-grid [data-party-formation-edit="'+(index+1)+'"][data-party-formation-field="unit"]');
      if(el&&!el.disabled){el.focus();el.click();}else root.focus();
    };
    const notes=(ids,reasons,kind)=>{
      const action=kind==='Core'?coreAction:battleAction;
      const result=[],handled=new Set(),seen=new Set();
      const push=(badge,message,label,run)=>result.push({badge,message,label,run});
      for(const [i,id] of ids.entries()){
        if(!id)continue;
        const entry=roster[id];
        const where=kind+' slot '+(i+1);
        if(entry?.eligible!==true){
          const banned=entry?.eligible===false;
          const name=entry?.name??'Unit not matched to the WBEL sheet';
          const reason=name+': '+(banned?'banned in the WBEL sheet.':'eligibility needs confirmation.');
          if(reasons.includes(reason)){
            handled.add(reason);
            push(banned?'Illegal':'Unconfirmed',where+' · '+reason,'Replace '+where.toLowerCase(),action(i));
          }
        }
        if(seen.has(id)&&reasons.includes('A unit can only appear once.')){
          handled.add('A unit can only appear once.');
          push('Illegal',where+' · '+(entry?.name??'This unit')+' is already selected.', 'Replace '+where.toLowerCase(),action(i));
        }
        seen.add(id);
      }
      for(const reason of reasons){
        if(handled.has(reason))continue;
        if(/^Choose (six core|three battle) units/.test(reason)){
          const next=ids.indexOf('');
          push('Missing',reason,'Fill '+kind.toLowerCase()+' slot '+(next+1),action(next));
          continue;
        }
        const flexIndex=check.flex.length===1?ids.indexOf(check.flex[0]):-1;
        const fixFlex=kind==='Battle'&&flexIndex>=0&&/flex/.test(reason);
        push('Rule',reason,fixFlex?'Replace battle slot '+(flexIndex+1):'Review '+kind.toLowerCase()+' choices',
          fixFlex?action(flexIndex):kind==='Core'?coreAction():()=>root.focus());
      }
      return result;
    };
    const fixes=[...notes(state.core,check.coreIssues,'Core'),...notes(team,check.teamIssues,'Battle')];
    readiness.querySelector('[data-wbel-ready-facts]').replaceChildren(...rows.map(text=>create('li',text)));
    const order=['Rule','Missing','Illegal','Unconfirmed'];
    const categories=[...new Set([...order,...fixes.map(fix=>fix.badge)])];
    const groups=[];
    for(const badge of categories){
      const cases=fixes.filter(fix=>fix.badge===badge);
      if(!cases.length)continue;
      const group=create('section'),heading=create('h3',badge),list=create('ul');
      heading.id='wbel-ready-category-'+badge.toLowerCase();
      group.dataset.wbelReadyCategory=badge;group.setAttribute('aria-labelledby',heading.id);
      list.className='wbel-ready-cards';
      for(const {message,label,run} of cases){
        const li=create('li'),button=create('button',label);
        button.type='button';button.className='button client-enamel';button.addEventListener('click',run);
        li.append(create('span',message),button);list.append(li);
      }
      group.append(heading,list);groups.push(group);
    }
    readiness.querySelector('[data-wbel-ready-detail]').replaceChildren(...groups);
  }
  readiness?.querySelector('a[href="#wbel-draft-core"]').addEventListener('click',()=>{
    get('[data-wbel-roster]').open=true;
    get('[data-wbel-roster] summary').focus({preventScroll:true});
  });
  paintMatchDay();
  window.addEventListener('storage',event=>{if(event.key===planKey||event.key===null)paintMatchDay();});
  window.addEventListener('pageshow',paintMatchDay);
  function paint(){
    const check=checkWbelLineup({...state,team},roster);
    paintReadiness(check);
    paintNativeSwap();
    get('[data-wbel-verdict]').textContent=check.valid?'Passes listed WBEL checks':check.lineupCount<3?'Build a 3-unit lineup':'Check lineup';
    get('[data-wbel-core-status]').textContent=state.core.filter(valid).length+'/6 eligible';
    get('[data-wbel-cost]').textContent=(state.cap?(check.cost===null?'Event cost unconfirmed':'Event cost '+check.cost+' / '+state.cap):'WBEL tier rules active')+' · '+check.coreUsed+'/3 from your core';
    get('[data-wbel-battle-units]').replaceChildren(...team.map((id,i)=>{
      const r=roster[id], label=r?.eligible===true?'T'+r.tier+(state.cap&&Number.isInteger(r.cost)?' · '+r.cost:''):r?.eligible===false?'Banned':id?'Needs confirmation':'';
      return create('li',(r?.name||(id?'Unlisted unit':'Slot '+(i+1)+' empty'))+(label?' · '+label:'')+(state.core.includes(id)&&id?' · Core':''));
    }));
    writeList(get('[data-wbel-issues]'),check.teamIssues);
    writeList(get('[data-wbel-core-issues]'),check.coreIssues);
    selectedFlex=check.valid&&check.flex.length===1?check.flex[0]:'';
    use.hidden=!selectedFlex;use.textContent=selectedFlex?'Mark '+roster[selectedFlex].name+' used as flex':'';
    reset.hidden=!state.burned.length;
    const burned=get('[data-wbel-burned]');burned.replaceChildren();
    for(const id of state.burned){
      const undo=create('button','Undo '+roster[id].name);undo.type='button';undo.className='button client-enamel';
      undo.addEventListener('click',()=>{state.burned=state.burned.filter(x=>x!==id);write();paint();});
      burned.append(undo);
    }
    inputs.forEach((button,i)=>{
      const row=roster[state.core[i]];
      const numeral=create('span',['I','II','III','IV','V','VI'][i]);numeral.className='wbel-core-numeral';
      numeral.setAttribute('aria-hidden','true');
      const legal=!row||valid(state.core[i]);
      button.toggleAttribute('data-wbel-ineligible',!legal);
      button.replaceChildren(numeral,create('strong',row?.name||'Choose a unit'));
      if(!legal)button.append(create('small',row.eligible===false?'Banned · replace':'Eligibility unconfirmed'));
      button.setAttribute('aria-label','Choose core unit '+(i+1)+(row?': '+row.name:''));
    });
  }
  use.addEventListener('click',()=>{if(selectedFlex){state.burned=[...new Set([...state.burned,selectedFlex])];write();paint();}});
  reset.addEventListener('click',()=>{if(window.confirm('Clear the used flex list for playoffs?')){state.burned=[];write();paint();}});
  document.addEventListener('wbel-team-rendered',event=>{
    team=event.detail.slice(0,3).map(unit=>{
      if(!unit)return '';
      if(!Object.hasOwn(roster,unit.id))roster[unit.id]={name:unit.name,eligible:null};
      return unit.id;
    });paint();
  });
  paint();
}
mountWbel();
