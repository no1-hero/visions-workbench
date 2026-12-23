// Only effects the player has selected (or the chosen move automatically gets).
// This is a report, not a second stacking engine.
function damageAttackerChipKind(label,key=''){
  const text=label.replace(/[−–]/g,'-');
  if(/\b(?:remov(?:e|es)|seal(?:s)?|nullif(?:y|ies)|dispel(?:s)?)\b/i.test(text))return 'other';
  if(/\b(?:courage|reraise|re-raise)\b/i.test(text))return 'survival';
  if(key.endsWith('-pen')||/\b(?:penetration|piercing rate|pen)\b/i.test(text))return 'penetration';
  if(['uar','aar','physical-dr','magic-dr','damage-reduction'].includes(key)||
      /\b(?:fire|ice|wind|earth|lightning|water|light|dark|slash|pierce|strike|missile|magic|unit|area|elemental|(?:all )?elements?)\s+(?:attack\s+)?res(?:istance)?\b|\b(?:physical|magic)\s+(?:dmg|damage)\s+reduction\b/i.test(text))return 'resistance';
  if(['atk','mag'].includes(key)||/\b(?:atk|mag|attack power|magic power)\b/i.test(text))return 'power';
  return 'other';
}

function damageAttackerChips({kitRows=[],scenario=null,effects=null}={}){
  const explicit=effects??scenario?.effects;
  const rows=explicit??[...(scenario?.rows??[]).map(row=>({
    key:row.key,label:row.label,amount:row.delta,unit:row.key.endsWith('-pen')?' pts':'',applies:row.delta!==null
  })),...(scenario?.notes??[])];
  const fromKit=kitRows.map(row=>({label:row.label,source:row.skillName,scope:row.scope,
    key:row.attackSetup?.key,applies:row.applies??Boolean(row.attackSetup),layer:'kit'}));
  const out=new Map();
  const normalize=label=>label.toLowerCase().replace(/[−–]/g,'-').replace(/[^a-z0-9+%.-]+/g,'');
  for(const entry of [...fromKit,...rows]){
    const row=typeof entry==='string'?{label:entry}:entry;
    if(typeof row?.label!=='string')continue;
    const raw=row.label.trim();
    if(!raw)continue;
    const first=raw.split(' · ');
    const short=first[0].replace(/\s+\(([+−-]\d+(?:\.\d+)?%?)\)$/, ' $1');
    const numeric=Number.isFinite(row.amount)&&!/[+−-]\d/.test(short)?
      ' '+(row.amount>=0?'+':'−')+Math.abs(row.amount)+(row.unit==='%'?'%':''):'';
    const label=short+numeric,kind=damageAttackerChipKind(label,row.key);
    const k=normalize(label);
    const source=[row.source,first.slice(1).join(' · '),row.scope].filter(Boolean).join(' · ');
    const extra=row.applies===false?'Selected or listed; not added to current-hit math':'';
    const known=out.get(k);
    if(known){
      if(source&&!known.sources.includes(source))known.sources.push(source);
      if(!extra)known.referenceOnly=false;
    }else out.set(k,{label,kind,sources:source?[source]:[],referenceOnly:Boolean(extra)});
  }
  const rank={power:0,penetration:1,resistance:2,survival:3,other:4};
  return [...out.values()].sort((a,b)=>rank[a.kind]-rank[b.kind]||a.label.localeCompare(b.label,'en'));
}

function renderDamageAttackerEffects(anchor,data){
  if(!anchor?.parentElement)return;
  const chips=damageAttackerChips(data);
  let report=anchor.parentElement.querySelector('[data-damage-attacker-chips]');
  if(!report&&!chips.length)return;
  const make=(tag,value)=>{const el=document.createElement(tag);if(value)el.textContent=value;return el;};
  if(!report){
    report=make('section');report.dataset.damageAttackerChips='';
    report.className='damage-attacker-chip-report';
    report.setAttribute('aria-label','Active attacker effects');
    anchor.before(report);
  }
  report.hidden=!chips.length;
  const versions=data?.formationInputChanges??[];
  const version=JSON.stringify([chips,versions]);
  if(report.dataset.chipVersion===version)return;
  report.dataset.chipVersion=version;
  const wasOpen=report.querySelector('details')?.open??false;
  report.replaceChildren();
  if(!chips.length)return;
  const list=entries=>{
    const ul=make('ul');
    ul.className='damage-attacker-chip-list';
    for(const chip of entries){
      const li=make('li',chip.label);
      li.className='damage-attacker-chip';
      li.dataset.kind=chip.kind;
      if(chip.referenceOnly)li.dataset.reference='';
      if(chip.sources.length)li.title=chip.sources.join(' / ');
      ul.append(li);
    }
    return ul;
  };
  report.append(make('h3','Active attacker effects'));
  if(versions.length){
    const effects=make('section');effects.className='damage-included-effect-summary';
    effects.append(make('h4','Included from Formation'));
    const list=make('dl');
    const names={base:'Starting power',modifier:'Move modifier',typePen:'ATK type piercing',defPen:'DEF / SPR piercing',sizePen:'Unit / area piercing',
      damageReductionPen:'DR piercing',dmax:'Damage limit'};
    for(const {key,delta} of versions){
      const row=make('div');row.append(make('dt',names[key]??key),make('dd',(delta>0?'+':'−')+Math.abs(delta).toLocaleString()));list.append(row);
    }
    effects.append(list);report.append(effects);
  }

  const selected=chips.filter(chip=>!chip.referenceOnly),reference=chips.filter(chip=>chip.referenceOnly);
  if(selected.length)report.append(list(selected));
  if(reference.length){
    const more=make('details');more.className='damage-attacker-more';more.open=wasOpen;
    more.append(make('summary','Not included · reference ('+reference.length+')'),
      make('p','Not added to this hit. These effects may be conditional, unrelated or not modeled.'),list(reference));report.append(more);
  }
}

function renderDamageStatDebuff(anchor,context,model){
  if(!anchor?.parentElement)return;
  let panel=anchor.parentElement.querySelector('[data-damage-debuff-compare]');
  if(!model){if(panel){panel.hidden=true;panel.open=false;panel.dataset.context='';}return;}
  const lanes=damageDebuffLanes(model);
  const make=(tag,value)=>{const el=document.createElement(tag);if(value)el.textContent=value;return el;};
  if(!panel){
    panel=make('details');panel.className='damage-stat-debuff';panel.dataset.damageDebuffCompare='';
    const list=make('div');list.dataset.debuffLanes='';
    const help=make('p','Compare one reduction against the current forecast. Nothing is applied to the build.');
    const label=make('label');label.dataset.debuffLabel='';
    const labelText=make('span');labelText.dataset.debuffLabelText='';
    const amount=make('input');amount.type='number';amount.min='1';amount.step='1';amount.dataset.debuffPercent='';
    label.append(labelText,amount);
    const basis=make('button','Use % of Basic');basis.type='button';basis.dataset.debuffBasis='';
    const output=make('dl');output.dataset.debuffOutput='';output.setAttribute('aria-live','polite');
    const note=make('p');note.dataset.debuffNote='';
    const tempo=make('button','Compare AGI in turn timing');tempo.type='button';tempo.dataset.debuffTempo='';
    const limits=make('details');limits.className='damage-debuff-limitations';
    limits.append(make('summary','Debuff not listed?'),make('p','Use the CT timeline for turn order. Move/Jump, action denial, damage over time, and any effect whose current inputs or rules are unknown do not get a fabricated damage number. A resistance only affects this hit if the move uses that resistance. Reference effects elsewhere in this report are not auto-applied here.'));
    panel.append(make('summary','Compare a debuff'),help,list,label,basis,output,note,tempo,limits);
    anchor.before(panel);
  }
  panel.hidden=false;
  const list=panel.querySelector('[data-debuff-lanes]'),field=panel.querySelector('[data-debuff-percent]');
  const basis=panel.querySelector('[data-debuff-basis]'),label=panel.querySelector('[data-debuff-label]');
  const output=panel.querySelector('[data-debuff-output]'),note=panel.querySelector('[data-debuff-note]');
  if(panel.dataset.context!==context){
    panel.dataset.context=context;panel.dataset.selected='';panel.dataset.basis='points';field.value='';
  }
  const revision=JSON.stringify(lanes.map(({id,name,group})=>[id,name,group]));
  if(list.dataset.revision!==revision){
    list.dataset.revision=revision;
    list.replaceChildren();
    for(const group of ['Attacker','Target']){
      const choices=lanes.filter(l=>l.group===group);
      if(!choices.length)continue;
      const row=make('div');row.className='damage-debuff-lane-group';
      row.append(make('strong',group));
      for(const lane of choices){
        const b=make('button',lane.name);b.type='button';b.dataset.debuffLane=lane.id;
        b.setAttribute('aria-label',group+' '+lane.name);row.append(b);
      }
      list.append(row);
    }
  }
  const render=()=>{
    const lane=lanes.find(l=>l.id===panel.dataset.selected);
    for(const button of list.querySelectorAll('button'))
      button.setAttribute('aria-pressed',String(button.dataset.debuffLane===lane?.id));
    label.hidden=!lane;
    basis.hidden=!Number.isFinite(lane?.basic)||lane.basic<=0;
    if(basis.hidden)panel.dataset.basis='points';
    const relative=panel.dataset.basis==='basic';
    label.querySelector('[data-debuff-label-text]').textContent=relative?'Reduction (% of Basic '+lane?.name+')':'Reduction (points)';
    field.max=relative?'100':'100000';field.placeholder=relative?'e.g. 39':'e.g. 20';
    basis.textContent=relative?'Use points':'Use % of Basic';
    output.replaceChildren();
    const result=lane&&field.value&&field.validity.valid?damageDebuffComparison(model,lane,field.valueAsNumber,panel.dataset.basis):null;
    const tempo=panel.querySelector('[data-debuff-tempo]');
    const timing=anchor.closest('form')?.querySelector('[data-damage-tempo]');
    tempo.hidden=!timing||timing.hidden||!lane?.id.endsWith(':spd');
    tempo.onclick=()=>{
      if(tempo.hidden)return;
      const stat=result?.rows?.[0];
      timing.dispatchEvent(new CustomEvent('workshop-compare-agi',{detail:{
        target:lane.group==='Attacker'?0:1,amount:stat?stat.before-stat.after:undefined
      }}));
    };
    note.textContent=result?.note??(lane?lane.note??'':lanes.length?'Choose the attacker or target stat to compare.':'No verified stat inputs are loaded for this comparison.');
    for(const {name,before,after,unit=''} of result?.rows??[]){
      const line=make('div'),delta=after-before,fmt=n=>n.toLocaleString(undefined,{maximumFractionDigits:2});
      const values=make('dd',fmt(before)+unit+' → '+fmt(after)+unit);
      const change=make('span',delta===0?'No change':(delta<0?'−':'+')+fmt(Math.abs(delta))+(unit==='%'?' pp':''));
      change.dataset.delta=delta<0?'down':delta>0?'up':'same';
      values.append(change);line.append(make('dt',name),values);output.append(line);
    }
  };
  list.onclick=event=>{
    const button=event.target.closest('[data-debuff-lane]');if(!button)return;
    panel.dataset.selected=button.dataset.debuffLane;panel.dataset.basis='points';field.value='';render();field.focus();
  };
  basis.onclick=()=>{panel.dataset.basis=panel.dataset.basis==='basic'?'points':'basic';field.value='';render();field.focus();};
  field.oninput=render;render();
}

// Presentation of existing Workshop control paths, not a simulator or a
// promise that Auto will pick a particular action in a particular map.
function damageControlImpact(effect){
  const impact={
    cda:{kind:'Action lost',lanes:[['Movement','Available'],['Action','Blocked']],note:'A pending cast is canceled. The unit still gets a movement turn.'},
    cdm:{kind:'Movement lost',lanes:[['Movement','Blocked'],['Action','Available']],note:'The unit can still act from its current tile if a target is in range.'},
    stn:{kind:'Turn skipped',lanes:[['Movement','Skipped'],['Action','Skipped']],note:'Each turn that starts under Stun is skipped.'},
    csl:{kind:'Turn skipped',lanes:[['Movement','Skipped'],['Action','Skipped']],note:'Each turn that starts asleep is skipped. A damaging hit can wake the unit early.'},
    cst:{kind:'Turn delayed',lanes:[['CT gain','Frozen'],['Turn','Delayed']],timeline:true,note:'Stop freezes CT and prevents acting while active. Ticks are not unit turns; the number of missed opportunities depends on timing.'},
    csw:{kind:'Turn delayed',lanes:[['CT gain','Slower'],['Actions when ready','Available']],timeline:true,note:'Slow delays readiness. It does not remove actions once the unit is ready.'},
    cmu:{kind:'Cast restriction',lanes:[['Pending spell','Cannot release'],['Instant skill list','Not forecast']],note:'This panel does not treat Silence as a full skipped turn.'},
    ccf:{kind:'Control lost',lanes:[['Skill use','Basic attack only'],['Target choice','Not forecast']],note:'Per the Workshop scenario rules, not a prediction of the Auto target.'},
    cch:{kind:'Side changes',lanes:[['Allegiance for commands','Reversed'],['Chosen action','Not forecast']],note:'A charmed unit is not treated as having lost its entire turn.'},
    cbe:{kind:'Control restricted',lanes:[['Skill use','Basic attack only'],['Chosen action','Not forecast']]},
    cfr:{kind:'Skill set replaced',lanes:[['Movement','Available'],['Actions','Frog Lick / eligible Toad spell']],note:'No predicted damage or Auto decision.'},
    cpa:{kind:'Action denial possible',lanes:[['Missed actions','Not forecast']],note:'Do not count every turn under Paralysis as skipped.'},
    cpe:{kind:'Control status',lanes:[['Lost-action count','Not forecast']]},
  }[effect?.key];
  if(!impact)return null;
  return {...impact,duration:effect.conditional?'Conditional':
    effect.key==='cst'?(Number.isSafeInteger(effect.clockTicks)&&effect.clockTicks>0?effect.clockTicks+' CT ticks':'Clock duration unverified'):
    Number.isSafeInteger(effect.turns)&&effect.turns>0?effect.turns+' recipient '+(effect.turns===1?'turn':'turns'):null};
}
function damageControlDetails(effect,anchor){
  const impact=damageControlImpact(effect);
  if(!impact)return null;
  const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
  const box=make('div'), title=make('b',impact.kind), list=make('dl');
  box.className='damage-control-impact';box.dataset.controlImpact=effect.key;
  box.append(title);
  for(const [name,state] of impact.lanes){
    const cell=make('div');cell.append(make('dt',name),make('dd',state));list.append(cell);
  }
  box.append(list);
  const note=[impact.duration,impact.note].filter(Boolean).join(' · ');
  if(note)box.append(make('p',note));
  if(impact.timeline){
    const button=make('button','View turn order');button.type='button';button.className='button client-enamel';
    button.onclick=()=>{
      const timing=anchor.closest('form')?.querySelector('[data-damage-tempo]');
      if(!timing||timing.hidden)return;
      const heading=timing.querySelector('h3');heading.tabIndex=-1;heading.focus();
    };
    if(anchor.closest('form')?.querySelector('[data-damage-tempo]'))box.append(button);
  }
  return box;
}
