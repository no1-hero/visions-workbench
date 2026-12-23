import { CT_THRESHOLD, HASTE_RATE, affinityAgility, tickGain } from './turn-calculator.js';

const EPS = 1e-9;
const STANCE = new Set(['normal','haste','slow']);
const ACTION = {'100':'Move + Act','80':'Move or Act','60':'Wait'};
const EVENT = {quicken:'Quicken',ct:'CT change',haste:'Haste',slow:'Slow',stop:'Stop'};
const PERCENT_CT='preview-current-ct-down';
const validAgi = value => Number.isFinite(value) && value >= 1 && value <= 999;
const inRange = (value,min,max) => Number.isFinite(value) && value >= min && value <= max;
const fmt = value => Number(value.toFixed(2)).toString();
// Count completed 100-CT turns, not free Quicken turns. Same-tick
// readiness is not a lap, even when the engine resolves a tiebreak first.
export function summarizeDamageLaps(turns, limit) {
  const ticks=[0,1].map(unit=>[...new Set(turns.filter(t=>t.unit===unit&&t.reachedThreshold!==false).map(t=>t.tick))]);
  return ticks.map((own,unit)=>{
    const other=ticks[1-unit], firstOpponentTick=other[0]??null;
    const beforeOpponentFirst=own.filter(t=>firstOpponentTick===null||t<firstOpponentTick).length;
    const laps=[],near=[];
    let boundary=-1;
    for(const answer of [...other,limit+1]){
      const inWindow=own.filter(t=>t>boundary&&t<answer);
      for(const tick of inWindow.slice(1))laps.push({tick,opponentTick:answer<=limit?answer:null});
      if(inWindow.length===1&&answer<=limit){
        const tick=own.find(t=>t>=answer);
        if(tick!==undefined&&tick-answer<=1)near.push({tick,opponentTick:answer,margin:tick-answer});
      }
      boundary=answer;
    }
    return {beforeOpponentFirst,firstOpponentTick,laps,near};
  });
}

// A two-unit what-if, not Map Browser. Events occur after the specified
// completed turn; no AP, hit, target, cast, AI, or movement is inferred.
export function forecastDamageTempo(units, events=[], { limit=40, carry=true }={}) {
  if(!Array.isArray(units)||units.length!==2||!Number.isInteger(limit)||limit<1||limit>200||
    units.some(u=>!validAgi(u.agi)||!STANCE.has(u.status)||!inRange(u.start,0,100)||!(u.spend in ACTION)))return null;
  if(!Array.isArray(events)||events.length>12||events.some(e=>
    !Object.hasOwn(EVENT,e.kind)&&e.kind!==PERCENT_CT||![0,1].includes(e.actor)||![0,1].includes(e.target)||!Number.isInteger(e.turn)||!inRange(e.turn,1,9)||
    e.kind==='ct'&&(!inRange(e.amount,-100,100)||!e.amount)||
    e.kind===PERCENT_CT&&(!Number.isInteger(e.amount)||!inRange(e.amount,1,100))||
    ['haste','slow','stop'].includes(e.kind)&&(!Number.isInteger(e.duration)||!inRange(e.duration,1,e.kind==='stop'?100:10))))return null;
  const state=units.map((u,index)=>({...u,index,ct:u.start,turns:0,last:-1,stopUntil:0,quicken:0,statusTurns:u.statusTurns??null}));
  const turns=[],trace=[],curves=state.map(()=>[]),buffTiming=[];
  let order=0;
  const statusRows=(tick)=>state.map(u=>({
    ct:u.ct, status:u.status, stopped:tick<u.stopUntil, quicken:Boolean(u.quicken),
  }));
  const note=(tick,u,kind,detail,ct={})=>trace.push({tick,unit:u.index,kind,detail,...ct});
  function apply(e,tick){
    const u=state[e.target], label=e.kind===PERCENT_CT?'CT down (% of current)':EVENT[e.kind];
    if(e.kind==='stop'){
      u.stopUntil=Math.max(u.stopUntil,tick+e.duration+1); // exactly duration subsequent clock ticks.
      u.quicken=0;
      note(tick,u,label,'CT frozen for '+e.duration+' ticks');
    }else if(e.kind==='ct'||e.kind===PERCENT_CT||e.kind==='quicken'){
      if(tick<u.stopUntil){note(tick,u,label,'Blocked by Stop');return;}
      if(e.kind==='quicken'){
        if(!u.quicken)u.quicken=++order;
        note(tick,u,label,'Next turn');
      }else{
        const before=u.ct,delta=e.kind===PERCENT_CT?-Math.floor(before*e.amount/100):e.amount;
        u.ct=Math.max(0,u.ct+delta);
        note(tick,u,label,fmt(before)+' → '+fmt(u.ct)+' CT',{ctBefore:before,ctAfter:u.ct});
      }
    }else{
      if(u.timedBuff)u.timedBuff.end={tick,actor:e.actor,turn:e.turn,reason:'replaced'};
      const entry={kind:e.kind,source:e.actor,sourceTurn:e.turn,recipient:e.target,startTick:tick,duration:e.duration,end:null,payoffs:[]};
      u.status=e.kind;u.statusTurns=e.duration;u.timedBuff=entry;
      buffTiming.push(entry);
      note(tick,u,label,e.duration+' recipient turns');
    }
  }
  let exactOpeningTie=false;
  for(let tick=0;tick<=limit;tick++){
    if(tick>0)for(const u of state)if(tick>=u.stopUntil)u.ct+=tickGain(u.agi,u.status,HASTE_RATE);
    const before=statusRows(tick);
    // Each unit can act naturally once per tick. Quicken is a separate
    // queued turn; do not silently convert a direct CT grant into Quicken.
    for(let n=0;n<events.length+2;n++){
      const ready=state.filter(u=>tick>=u.stopUntil&&(u.quicken||u.last!==tick&&u.ct>=CT_THRESHOLD-EPS))
        .sort((a,b)=>Number(Boolean(b.quicken))-Number(Boolean(a.quicken))||
          (a.quicken&&b.quicken?a.quicken-b.quicken:0)||
          (Math.abs(a.ct-b.ct)>EPS?b.ct-a.ct:b.agi-a.agi||a.index-b.index));
      if(!ready.length)break;
      if(!turns.length&&ready.length===2&&!ready[0].quicken&&!ready[1].quicken&&
        Math.abs(ready[0].ct-ready[1].ct)<=EPS&&ready[0].agi===ready[1].agi)exactOpeningTie=true;
      const u=ready[0],quicken=!!u.quicken,reachedThreshold=u.ct>=CT_THRESHOLD-EPS;
      if(quicken){u.quicken=0;u.ct=Math.max(CT_THRESHOLD,u.ct);}
      const ct=u.ct;u.ct=Math.max(0,(carry?ct:CT_THRESHOLD)-u.spend);
      u.turns++;u.last=tick;turns.push({unit:u.index,tick,turn:u.turns,ct,after:u.ct,quicken,reachedThreshold});
      for(const entry of buffTiming){
        if(entry.recipient!==u.index)continue;
        if(entry===u.timedBuff||entry.end?.reason==='expired'&&entry.payoffs.at(-1)?.active){
          entry.payoffs.push({tick,turn:u.turns,active:entry===u.timedBuff});
        }
      }
      if(u.statusTurns!==null&&u.statusTurns>0&&!--u.statusTurns){
        if(u.timedBuff){u.timedBuff.end={tick,actor:u.index,turn:u.turns,reason:'expired'};u.timedBuff=null;}
        note(tick,u,u.status==='haste'?'Haste':'Slow','Expired');u.status='normal';
      }
      for(const e of events)if(e.actor===u.index&&e.turn===u.turns)apply(e,tick);
    }
    const after=statusRows(tick);
    for(const [i,u] of state.entries())curves[i].push({tick,ready:before[i].ct,after:after[i].ct});
  }
  const lapCounts=summarizeDamageLaps(turns,limit);
  const lap=lapCounts.map(row=>row.beforeOpponentFirst>1);
  return {turns,trace,curves,lap,lapCounts,exactOpeningTie,limit,buffTiming};
}
// Compare one extra assumption against the current timing scenario.
export function compareDamageTempo(units,events,change,options={}){
  if(!change||![0,1].includes(change.target)||!Number.isFinite(change.amount)||
    !['agi','ct','ct-percent'].includes(change.kind))return null;
  const before=forecastDamageTempo(units,events,options);
  if(!before)return null;
  let changedUnits=units,changedEvents=events;
  let source=null;
  if(change.kind==='agi'){
    if(!Number.isInteger(change.amount)||change.amount<1||change.amount>=units[change.target].agi)return null;
    changedUnits=units.map((u,i)=>i===change.target?{...u,agi:u.agi-change.amount}:u);
  }else{
    if(events.length>=12||![0,1].includes(change.actor)||change.actor===change.target||
      !Number.isInteger(change.turn)||!inRange(change.turn,1,9)||!inRange(change.amount,1,100)||
      change.kind==='ct-percent'&&!Number.isInteger(change.amount))return null;
    source=before.turns.find(t=>t.unit===change.actor&&t.turn===change.turn)??null;
    changedEvents=[...events,{actor:change.actor,target:change.target,turn:change.turn,
      kind:change.kind==='ct'? 'ct':PERCENT_CT,amount:change.kind==='ct'?-change.amount:change.amount}];
  }
  const after=forecastDamageTempo(changedUnits,changedEvents,options);
  if(!after)return null;
  const effect=source&&after.trace.filter(e=>e.unit===change.target&&e.tick===source.tick&&
    e.kind===(change.kind==='ct'?'CT change':'CT down (% of current)')).at(-1);
  const next=(r,i)=>r.turns.find(t=>t.unit===i&&(!source||t.tick>=source.tick&&r.turns.indexOf(t)>r.turns.indexOf(
    r.turns.find(t=>t.unit===source.unit&&t.turn===source.turn))))?.tick??null;
  return {before,after,source,effect:effect??null,
    next:[0,1].map(i=>({unit:i,before:next(before,i),after:next(after,i)})),
    beforeAgi:units[change.target].agi,afterAgi:changedUnits[change.target].agi,
    startingCt:units[change.target].start,
    beforeGain:tickGain(units[change.target].agi,units[change.target].status),
    afterGain:tickGain(changedUnits[change.target].agi,changedUnits[change.target].status)};
}

// Sweep whole effective AGI within the immediate planning range; events can
// make later outcomes non-monotonic, so don't binary-search or extrapolate.
export function nextDamageAgiOutcomes(units,events,options={},current=forecastDamageTempo(units,events,options)){
  if(!current)return [];
  const opener=(result,i)=>!result.exactOpeningTie&&result.turns[0]?.unit===i;
  const second=(result,i)=>result.turns.find(t=>t.unit===i&&t.turn===2)?.tick??null;
  return units.map((unit,i)=>{
    const start=Math.floor(unit.agi)+1, cap=Math.min(999,start+29);
    const wasFirst=opener(current,i), before=second(current,i);
    for(let agi=start;agi<=cap;agi++){
      const moved=units.map((row,j)=>j===i?{...row,agi}:row);
      const trial=forecastDamageTempo(moved,events,options);
      const after=second(trial,i);
      if(!wasFirst&&opener(trial,i))return {unit:i,agi,kind:'opens',tick:trial.turns[0].tick};
      if(after!==null&&(before===null||after<before))return {unit:i,agi,kind:'second',tick:after,before};
    }
    return null;
  });
}
const node=(tag,text,attrs={})=>{
  const e=document.createElement(tag);if(text!=null)e.textContent=text;
  for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  return e;
};
const select=(pairs,selected)=>{const x=node('select');for(const [value,label] of pairs)x.append(node('option',label,{value}));x.value=selected;return x;};
const input=(value,min,max,step=1)=>{const x=node('input',null,{type:'number',min,max,step});x.value=value??'';return x;};
const label=(title,control)=>{const l=node('label');l.append(node('span',title),control);return l;};
const svg=(tag,attrs={})=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;};
function chart(result,names,baseline=null){
  const description='Charge time climbs toward 100 and drops after each action for '+names.join(' and ')+(baseline?'. Solid lines show the what-if; dashed lines show the same builds without entered events.':'');
  const out=svg('svg',{viewBox:'0 0 460 140',role:'img','aria-label':description});
  const runs=baseline?[result,baseline]:[result];
  const horizon=Math.max(5,Math.min(40,Math.max(...runs.flatMap(run=>[0,1].map(i=>run.turns.find(t=>t.unit===i&&t.turn===2)?.tick??40)))+1));
  const curves=result.curves.map(c=>c.slice(0,horizon+1));
  const baselineCurves=baseline?.curves.map(c=>c.slice(0,horizon+1))??[];
  const top=Math.max(115,...runs.flatMap(run=>run.turns.filter(t=>t.tick<=horizon).map(t=>t.ct)),
    ...[...curves,...baselineCurves].flatMap(c=>c.map(p=>Math.max(p.ready,p.after))));
  const x=t=>48+390*t/horizon,y=v=>112-95*v/top;
  const cap=svg('path',{d:'M48 '+y(100)+'H438',class:'tempo-threshold'});out.append(cap);
  for(const [v,l] of [[0,'0 CT'],[100,'100 CT']]){const t=svg('text',{x:4,y:y(v)+3,class:'tempo-axis'});t.textContent=l;out.append(t);}
  for(const tick of [...new Set([0,Math.round(horizon/2),horizon])]){const t=svg('text',{x:x(tick),y:133,'text-anchor':'middle',class:'tempo-axis'});t.textContent='Tick '+tick;out.append(t);}
  const drawing=c=>c.map(({tick,ready,after},index)=>index?'H'+x(tick)+'V'+y(ready)+'V'+y(after):'M'+x(tick)+' '+y(ready)+'V'+y(after)).join('');
  for(const [i,c] of baselineCurves.entries())out.append(svg('path',{d:drawing(c),class:'tempo-line tempo-line-'+i,opacity:'.35','stroke-dasharray':'5 4','data-tempo-baseline-line':String(i)}));
  for(const [i,c] of curves.entries()){
    const d=drawing(c);
    out.append(svg('path',{d,class:'tempo-line tempo-line-'+i}));
    for(const turn of result.turns.filter(t=>t.unit===i&&t.tick<=horizon).slice(0,8)){
      const p=svg('circle',{cx:x(turn.tick),cy:y(turn.ct),r:3.5,class:'tempo-mark tempo-line-'+i});
      const title=svg('title');title.textContent=names[i]+' · turn '+turn.turn+' · tick '+turn.tick; p.append(title);out.append(p);
    }
  }
  return out;
}
export function mountDamageTempo(root){
  const output=root.querySelector('[data-tempo-output]'), unitFields=root.querySelector('[data-tempo-units]'), eventFields=root.querySelector('[data-tempo-events]');
  const eventAdd=root.querySelector('[data-tempo-add]');
  const pairs=()=>[['0',matchup?.units[0].name??'Attacker'],['1',matchup?.units[1].name??'Target']];
  let matchup,fields=[],rows=[],recordedReplay=null,agiOpen=false,showBaseline=false;
  const comparison=node('details',null,{class:'tempo-debuff-compare','data-tempo-debuff-compare':''});
  comparison.hidden=true;
  const modes=node('div',null,{class:'tempo-debuff-modes','aria-label':'Type of change'});
  const receiver=select(pairs(),'1'), amount=input('',1,100,1), sourceTurn=input(1,1,9);
  const amountName=label('Effective AGI points down',amount), actorName=node('span',null,{'data-tempo-debuff-actor':''});
  const turnField=label('Source unit’s turn number',sourceTurn), outcome=node('div',null,{'aria-live':'polite','data-tempo-debuff-output':''});
  const testFields=node('div',null,{class:'tempo-debuff-fields'});
  const recipientBox=node('div',null,{class:'tempo-debuff-modes','aria-label':'Debuff recipient',role:'group'});
  const recipients=[0,1].map(i=>{
    const b=node('button',i===0?'Attacker':'Target',{type:'button',class:'button client-enamel','data-tempo-debuff-recipient':i});
    b.onclick=()=>{receiver.value=String(i);showComparison();};recipientBox.append(b);return b;
  });
  testFields.append(recipientBox,amountName,turnField,actorName);
  comparison.append(node('summary','Compare turn timing'),modes,testFields,outcome);
  output.before(comparison);
  let compareMode='agi', compareKey='', compareNames=[], baseScenario=null;
  const modesById={agi:'AGI down',ct:'CT points down','ct-percent':'% of current CT down'};
  for(const [kind,name] of Object.entries(modesById)){
    const button=node('button',name,{type:'button',class:'button client-enamel','data-tempo-debuff-kind':kind});
    button.onclick=()=>{compareMode=kind;amount.value='';showComparison();amount.focus();};modes.append(button);
  }
  function showComparison(){
    comparison.hidden=!baseScenario;
    if(!baseScenario){outcome.replaceChildren();return;}
    const {units,events,carry}=baseScenario, target=Number(receiver.value), actor=1-target;
    for(const [i,b] of recipients.entries())b.setAttribute('aria-pressed',String(i===target));
    for(const b of modes.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tempoDebuffKind===compareMode));
    amountName.firstChild.textContent=compareMode==='agi'?'Effective AGI points down':compareMode==='ct'?'CT points down':'Percent of current CT down';
    amount.max=compareMode==='agi'?String(Math.ceil(units[target].agi)-1):'100';
    amount.step=compareMode==='ct'?'.1':'1';
    turnField.hidden=actorName.hidden=compareMode==='agi';
    actorName.textContent=compareMode==='agi'?'':'Applied after '+compareNames[actor]+' acts; assumes the effect lands.';
    outcome.replaceChildren();
    if(!amount.value){
      outcome.append(node('p',compareMode==='agi'?'AGI changes future CT gain. It does not remove banked CT. This comparison starts at the entered CT.':
        'Add one CT reduction after the chosen turn. The current timeline is unchanged.',{class:'source-note'}));return;
    }
    const result=amount.validity.valid&&sourceTurn.validity.valid?compareDamageTempo(units,events,
      {kind:compareMode,target,actor,amount:amount.valueAsNumber,turn:sourceTurn.valueAsNumber},{carry}):null;
    if(!result){
      outcome.append(node('p','Enter a reduction in range and leave room for the extra timing event.',{class:'source-note'}));return;
    }
    const tick=t=>t==null?'None in 40 ticks':'Tick '+t;
    const first=r=>r.exactOpeningTie?'Opening tie':r.turns.length?compareNames[r.turns[0].unit]+' · '+tick(r.turns[0].tick):tick(null);
    const row=(grid,title,before,after)=>{
      const line=node('div',null,{class:'tempo-debuff-row'});
      line.append(node('dt',title),node('dd',before),node('dd',after));grid.append(line);
    };
    const grid=node('dl',null,{class:'tempo-debuff-results'});
    row(grid,'Forecast','Before','After');
    if(compareMode==='agi'){
      row(grid,compareNames[target]+' effective AGI',fmt(result.beforeAgi),fmt(result.afterAgi));
      row(grid,'Banked CT at start',fmt(result.startingCt),fmt(result.startingCt)+' · unchanged');
      row(grid,'Future CT per tick',fmt(result.beforeGain),fmt(result.afterGain));
    }
    row(grid,'Who acts first',first(result.before),first(result.after));
    if(compareMode==='agi'||result.source)for(const {unit,before,after} of result.next){
      const delta=before!==null&&after!==null&&before!==after?' ('+(after>before?'+':'')+(after-before)+')':'';
      row(grid,compareNames[unit]+(result.source?' next after event':' first turn'),tick(before),tick(after)+delta);
    }
    outcome.append(grid);
    if(compareMode!=='agi')outcome.append(node('p',result.effect?result.effect.detail+' · tick '+result.effect.tick:
      'The source turn does not occur within this window.',{class:'source-note'}));
    outcome.append(node('p','Same builds and existing events on both sides. This comparison is not saved or added to a replay.',{class:'source-note'}));
  }
  for(const type of ['input','change'])comparison.addEventListener(type,e=>{e.stopPropagation();showComparison();});
  root.addEventListener('workshop-compare-agi',event=>{
    if(!baseScenario||![0,1].includes(event.detail?.target))return;
    compareMode='agi';receiver.value=String(event.detail.target);
    amount.value=Number.isInteger(event.detail.amount)?String(event.detail.amount):'';
    comparison.open=true;showComparison();amount.focus();
  });
  const clearEvents=()=>{rows=[];eventFields.replaceChildren();eventAdd.disabled=false;};
  function addEvent({focus=true,event=null}={}){
    if(rows.length>=12)return;
    const box=node('div',null,{class:'tempo-event'});
    const r={box,actor:select(pairs(),'0'),turn:input(1,1,9),target:select(pairs(),'0'),kind:select(Object.entries(EVENT),'quicken'),
      amount:input(20,-100,100,.1),duration:input(3,1,10)};
    const amt=label('CT points (+/−)',r.amount),dur=label('Duration',r.duration);
    const remove=node('button','Remove event',{type:'button',class:'button client-enamel'});
    const visibility=()=>{
      amt.hidden=r.kind.value!=='ct';dur.hidden=!['haste','slow','stop'].includes(r.kind.value);
      r.duration.max=r.kind.value==='stop'?'100':'10';if(r.kind.value==='stop')r.duration.value=30;
      dur.firstChild.textContent=r.kind.value==='stop'?'Clock ticks':'Recipient turns';
    };
    if(event){r.actor.value=String(event.actor);r.target.value=String(event.target);r.turn.value=String(event.turn);r.kind.value=event.kind;}
    r.kind.addEventListener('change',visibility);visibility();
    if(event?.amount!==undefined)r.amount.value=String(event.amount);
    if(event?.duration!==undefined)r.duration.value=String(event.duration);
    remove.addEventListener('click',()=>{rows=rows.filter(d=>d!==r);box.remove();eventAdd.disabled=false;draw();});
    box.append(label('After this unit acts',r.actor),label('Turn number',r.turn),label('Effect',r.kind),label('Recipient',r.target),amt,dur,remove);
    eventFields.append(box);rows.push(r);eventAdd.disabled=rows.length>=12;if(focus)r.actor.focus();return r;
  }
  function readUnit(row,i){
    const f=fields[i];const raw=f.agi.value===''?row.agi:f.agi.valueAsNumber;
    const affinity=f.affinity.valueAsNumber;
    if(affinity>0&&!validAgi(row.basic)&&!validAgi(f.basic.valueAsNumber))return {error:'Enter '+row.name+'’s Basic AGI to model affinity.'};
    const inputs=[f.agi,f.start,f.affinity,f.basic];
    if(inputs.some(c=>!c.validity.valid)||!validAgi(raw))return {error:'Enter '+row.name+'’s Battle AGI or load a build that includes it.'};
    return {agi:affinityAgility(raw,f.basic.value===''?row.basic??0:f.basic.valueAsNumber,affinity),
      start:f.start.valueAsNumber,spend:Number(f.spend.value),status:f.status.value};
  }
  function draw(){
    recordedReplay=null;baseScenario=null;showComparison();
    root.workshopTimingSummary=null;
    if(!matchup)return;
    const names=matchup.units.map(u=>u.name);
    const units=matchup.units.map(readUnit);
    const invalid=units.find(u=>u.error);
    if(invalid){output.replaceChildren(node('p',invalid.error,{role:'status',class:'source-note'}));return;}
    if(rows.some(r=>!r.turn.validity.valid||(!r.amount.closest('label').hidden&&!r.amount.validity.valid)||
      (!r.duration.closest('label').hidden&&!r.duration.validity.valid))){
      output.replaceChildren(node('p','Check the timing event values.',{role:'status'}));return;
    }
    const events=rows.map(r=>({actor:Number(r.actor.value),turn:r.turn.valueAsNumber,target:Number(r.target.value),kind:r.kind.value,amount:r.amount.valueAsNumber,duration:r.duration.valueAsNumber}));
    const carry=root.querySelector('[data-tempo-carry]').checked;
    const result=forecastDamageTempo(units,events,{carry});
    if(!result){output.replaceChildren(node('p','Check the entered speed and timing values.',{role:'status'}));return;}
    baseScenario={units,events,carry};showComparison();
    recordedReplay={agi:units.map(u=>u.agi),limit:result.limit,inputs:units,carry,
      events:events.map(({actor,target,turn,kind,amount,duration})=>({actor,target,turn,kind,
        ...(kind==='ct'?{amount}:kind==='quicken'?{}:{duration})})),
      turns:result.turns.map(({unit,tick,turn,ct,after,quicken})=>({unit,tick,turn,ct,after,quicken})),trace:result.trace.map(({unit,tick,kind,detail})=>({unit,tick,kind,detail}))};
    const first=result.turns[0];
    root.workshopTimingSummary={names,firstTicks:names.map((_,i)=>result.turns.find(t=>t.unit===i)?.tick??null),eventCount:events.length};
    const title=result.exactOpeningTie?'Opening tie in this forecast':first?names[first.unit]+' acts first · tick '+first.tick:'Neither unit acts within 40 ticks';
    const header=node('div',null,{class:'tempo-head',role:'status'});header.append(node('strong',title));
    if(result.exactOpeningTie)header.append(node('p','Exact opening tie: input order is only a preview tiebreak.'));
    const ctChanges=result.trace.filter(row=>Number.isFinite(row.ctBefore)&&Number.isFinite(row.ctAfter));
    if(ctChanges.length){
      const first=ctChanges[0], remaining=ctChanges.length-1;
      header.append(node('p',names[first.unit]+': '+fmt(first.ctBefore)+' → '+fmt(first.ctAfter)+' CT on tick '+first.tick+
        (remaining?' · '+remaining+' more in the event log':''),{'data-tempo-ct-summary':''}));
    }
    const agiNote=node('div',null,{class:'tempo-agi-outcomes'});
    const agiToggle=node('button','AGI breakpoints by outcome',{type:'button',class:'button client-enamel','data-tempo-agi-toggle':'','aria-expanded':String(agiOpen),'aria-controls':'tempo-agi-breakpoints'});
    agiToggle.addEventListener('click',()=>{agiOpen=!agiOpen;draw();output.querySelector('[data-tempo-agi-toggle]')?.focus({preventScroll:true});});
    const agiPanel=node('div',null,{id:'tempo-agi-breakpoints',...(agiOpen?{}:{hidden:''})});
    agiNote.append(agiToggle,agiPanel);
    if(agiOpen){
      const outcomes=nextDamageAgiOutcomes(units,events,{carry},result).filter(Boolean);
      const agiRows=node('ul',null,{'aria-label':'Next effective AGI breakpoints'});
      for(const row of outcomes)agiRows.append(node('li',names[row.unit]+' at '+fmt(row.agi)+' effective AGI: '+
        (row.kind==='opens'?'acts before '+names[1-row.unit]+' (tick '+row.tick+')':
        'second turn '+(row.before===null?'enters forecast at tick '+row.tick:'moves from tick '+row.before+' to '+row.tick))));
      if(agiRows.children.length)agiPanel.append(agiRows);
      else agiPanel.append(node('p','No change in opening order or second-turn tick in the next 30 whole AGI values.'));
      agiPanel.append(node('p','Other unit, mode, starting CT, and entered events held fixed. Searches the next 30 whole effective AGI values, not raw gear AGI.',{class:'source-note'}));
    }
    const lapGrid=node('div',null,{class:'tempo-lap-grid'});
    const lapList=node('ul',null,{class:'tempo-events-list','aria-label':'Lap and near-lap ticks'});
    for(const [i,name] of names.entries()){
      const {beforeOpponentFirst,firstOpponentTick,laps,near}=result.lapCounts[i];
      const unit=node('div',null,{class:'tempo-lap-unit'});
      const other=names[1-i];
      unit.append(node('strong',name,{class:'tempo-series-'+i}));
      unit.append(node('p',beforeOpponentFirst+' at 100 CT'+(firstOpponentTick===null?' · no opposing 100 CT in window':' before '+other+'’s first (tick '+firstOpponentTick+')')));
      const second=result.turns.find(t=>t.unit===i&&t.turn===2);
      if(second)unit.append(node('p','Second turn: tick '+second.tick+(second.quicken?' (Quicken)':'')));
      unit.append(node('p',laps.length+' '+(laps.length===1?'lap':'laps')+' · '+near.length+' '+(near.length===1?'near-lap':'near-laps')));
      if(near.length){
        const firstNear=near[0];
        unit.append(node('p','First near-lap: tick '+firstNear.tick+(firstNear.margin===0?' · same tick':' · 1 tick after '+other)));
      }
      for(const row of laps)lapList.append(node('li',name+' lap at tick '+row.tick+(row.opponentTick===null?' · no answer in window':' · '+other+' answers at '+row.opponentTick)));
      for(const row of near)lapList.append(node('li',name+' near-lap at tick '+row.tick+' · '+other+' reaches 100 at tick '+row.opponentTick));
      lapGrid.append(unit);
    }
    header.append(lapGrid,node('p','Through tick '+result.limit+': each extra 100-CT turn before the other answers is a lap. Same tick or one tick late is a near-lap. Free Quicken turns don’t count.',{class:'source-note'}));
    const legend=node('div',null,{class:'tempo-legend'});names.forEach((n,i)=>legend.append(node('span',n+' · '+fmt(units[i].agi)+' effective AGI',{class:'tempo-series-'+i})));
    const list=node('ol',null,{class:'tempo-timing-list','aria-label':'Opening turn timeline'});
    for(const t of result.turns.slice(0,10))list.append(node('li','Tick '+t.tick+' · '+names[t.unit]+' '+t.turn+(t.quicken?' (Quicken)':'')+
      ' · '+fmt(t.ct)+' → '+fmt(t.after)+' CT',{class:'tempo-series-'+t.unit}));
    const eventsList=node('ul',null,{class:'tempo-events-list'});
    for(const e of result.trace)eventsList.append(node('li','Tick '+e.tick+' · '+names[e.unit]+' · '+e.kind+' · '+e.detail));
    const data=node('details');data.append(node('summary','Timing details and event log'),list);
    if(result.trace.length)data.append(eventsList);
    if(result.buffTiming.length){
      const timings=node('ul',null,{class:'tempo-events-list','aria-label':'Modeled buff timing'});
      for(const entry of result.buffTiming){
        const {end,payoffs,duration,source,sourceTurn,recipient,startTick,kind}=entry;
        const expiry=!end?'Expiry not reached in this forecast':(end.reason==='expired'?'Expires after ':'Replaced after ')+names[end.actor]+' turn '+end.turn+' (tick '+end.tick+')';
        const states=payoffs.map(p=>'turn '+p.turn+' (tick '+p.tick+'): '+(p.active?'active at readiness':'expired before readiness'));
        timings.append(node('li',EVENT[kind]+': '+names[source]+' to '+names[recipient]+'; starts after source turn '+sourceTurn+' (tick '+startTick+'), '+duration+' recipient '+(duration===1?'turn':'turns')+'. '+expiry+'. '+(states.length?states.join('; ')+'.':'No recipient turn while active in this forecast.')));
      }
      data.append(timings);
    }
    if(lapList.children.length)data.append(lapList);
    if(events.length&&!result.trace.length)data.append(node('p','No entered event triggered within the forecast.'));
    const limits=node('p',(events.length?'What-if: events fire only where you placed them. ':'Baseline: no triggered abilities. ')+
      'Stats-only, 40 ticks. Damage buffs are not imported as timing events. Opening Haste/Slow stay active until changed; entered events have the specified duration. No movement, hit, or cast outcomes are assumed.',{class:'source-note'});
    const baseline=showBaseline&&events.length?forecastDamageTempo(units,[],{carry}):null;
    const overlay=node('button',baseline?'Hide baseline':'Overlay baseline',{type:'button',class:'button client-enamel','data-tempo-baseline-toggle':'','aria-pressed':String(Boolean(baseline)),...(events.length?{}:{hidden:''})});
    overlay.addEventListener('click',()=>{showBaseline=!showBaseline;draw();output.querySelector('[data-tempo-baseline-toggle]')?.focus({preventScroll:true});});
    if(baseline)legend.append(node('span','Dashed: no entered events · Solid: what-if'));
    output.replaceChildren(header,legend,overlay,chart(result,names,baseline),agiNote,limits,data);
  }
  function load(){
    const next=root.workshopMatchup;if(!next)return;
    const key=JSON.stringify(next);
    if(load.key===key)return;
    const reset=matchup&&JSON.stringify(matchup.units.map(u=>[u.key,u.name,u.source]))!==JSON.stringify(next.units.map(u=>[u.key,u.name,u.source]))||matchup?.mode!==next.mode;
    load.key=key;matchup=next;
    const compareId=JSON.stringify(next.units.map(u=>[u.key,u.name,u.source]).concat(next.mode));
    if(compareId!==compareKey){
      compareKey=compareId;compareNames=next.units.map(u=>u.name);amount.value='';receiver.value='1';
      recipients.forEach((b,i)=>{b.textContent=compareNames[i];b.setAttribute('aria-label','Debuff '+compareNames[i]);});
    }
    if(reset||!fields.length){
      clearEvents();unitFields.replaceChildren();
      fields=next.units.map(u=>{
        const box=node('fieldset'); const f={box,agi:input('',1,999,'any'),basic:input('',1,999,'any'),
          start:input(0,0,100,.1),affinity:input(0,0,100,'any'),status:select(Object.entries({normal:'Normal',haste:'Haste ×1.42',slow:'Slow ×0.50'}),'normal'),
          spend:select(Object.entries(ACTION),'100')};
        f.agi.placeholder=u.agi??'Not loaded';f.basic.placeholder=u.basic??'Not loaded';
        box.append(node('legend',u.name),node('p',u.source+(u.estimated?' · approximate build':''),{class:'source-note'}),
          label('Battle AGI override',f.agi),label('Basic AGI override',f.basic),label('Starting CT',f.start),label('Affinity bonus (%)',f.affinity),
          label('Opening speed status',f.status),label('CT spent each turn',f.spend));
        unitFields.append(box);return f;
      });
    }
    root.querySelector('[data-tempo-context]').textContent=next.mode+' · uses the selected build snapshots, not Formation defaults';
    draw();
  }
  root.addEventListener('workshop-tempo-matchup',load);
  for(const type of ['input','change'])root.addEventListener(type,e=>{
    e.stopPropagation();
    // Numeric input already repaints on input. Its blur-time change must not
    // replace the clicked chart button between pointer-down and click.
    if(type==='change'&&e.target instanceof HTMLInputElement&&e.target.type==='number')return;
    draw();
  });
  root.workshopLocalReplay=()=>recordedReplay;
  const unitKeys=['agi','basic','start','affinity','status','spend'];
  const eventKeys=['actor','turn','target','kind','amount','duration'];
  const values=(row,keys)=>Object.fromEntries(keys.map(k=>[k,row[k].value]));
  root.workshopEquippedSwapTiming={
    read(){
      if(!matchup||fields.length!==2||fields.some((f,i)=>readUnit(matchup.units[i],i).error)||
         rows.some(r=>!r.turn.validity.valid||r.kind.value==='ct'&&!r.amount.validity.valid||
            ['haste','slow','stop'].includes(r.kind.value)&&!r.duration.validity.valid))return null;
      return {units:fields.map(f=>values(f,unitKeys)),events:rows.map(r=>values(r,eventKeys)),
        carry:root.querySelector('[data-tempo-carry]').checked};
    },
    restore({units,events,carry}){
      const assign=(row,val,keys)=>keys.forEach(k=>{row[k].value=val[k];});
      fields.forEach((f,i)=>assign(f,units[i],unitKeys));clearEvents();
      for(const e of events){
        const row=addEvent({focus:false});
        assign(row,e,eventKeys);
        row.kind.dispatchEvent(new Event('change'));
        // The Stop selector initializes a default duration on change.
        row.duration.value=e.duration;
      }
      root.querySelector('[data-tempo-carry]').checked=carry;
      draw();
    }
  };
  function scenarioEvents(){
    if(rows.some(r=>!r.turn.validity.valid||(!r.amount.closest('label').hidden&&!r.amount.validity.valid)||
      (!r.duration.closest('label').hidden&&!r.duration.validity.valid)))return null;
    return rows.map(r=>{
      const kind=r.kind.value;
      return {actor:Number(r.actor.value),target:Number(r.target.value),turn:r.turn.valueAsNumber,kind,
        ...(kind==='ct'?{amount:r.amount.valueAsNumber}:['haste','slow','stop'].includes(kind)?{duration:r.duration.valueAsNumber}:{})};
    });
  }
  const timingFields=['agi','basic','start','affinity','status','spend'];
  root.workshopScenarioEvents={read:scenarioEvents,
    units:()=>fields.map(f=>Object.fromEntries(timingFields.map(key=>[key,f[key].value]))),
    restoreUnits(values){
      if(values.length!==2||fields.length!==2)return false;
      values.forEach((row,index)=>timingFields.forEach(key=>{fields[index][key].value=row[key];}));
      draw();return true;
    },restore(events){
    if(!matchup||!Array.isArray(events)||events.some(e=>!e)||
      !forecastDamageTempo([{agi:100,status:'normal',start:0,spend:100},{agi:100,status:'normal',start:0,spend:100}],events,{limit:1}))return false;
    clearEvents();for(const event of events)addEvent({event,focus:false});draw();return true;
  }};
  eventAdd.addEventListener('click',()=>{addEvent();draw();});
  load();
}
const panel=globalThis.document?.querySelector('[data-damage-tempo]');
if(panel)mountDamageTempo(panel);
