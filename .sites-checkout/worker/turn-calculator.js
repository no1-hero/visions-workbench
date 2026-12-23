import {mountCalculatorInputs} from './calculator-inputs.js';
export const CT_THRESHOLD=100;
export const HASTE_RATE=1.42;
export function tickGain(agility, status='normal', hasteRate=HASTE_RATE) {
  return agility * (status==='haste' ? hasteRate : status==='slow' ? .5 : 1) / 10;
}
export function affinityAgility(agi,basic,affinity){ return agi+Math.floor(basic*affinity/100); }
export function ticksToTurn(agility, status='normal', start=0, hasteRate=HASTE_RATE) {
  const gain=tickGain(agility,status,hasteRate);
  return gain>0 ? Math.max(0,Math.ceil((CT_THRESHOLD-start)/gain-1e-10)) : null;
}
export function simulateTurns({combatants, limit=24, hasteRate=HASTE_RATE, carry=true}) {
  const units=combatants.map((u,index)=>({...u,index,ct:u.start,turns:0}));
  const events=[];
  for(let tick=0;tick<=limit;tick++){
    if(tick>0) for(const u of units)u.ct+=tickGain(u.agi,u.status,hasteRate);
    const ready=units.filter(u=>u.ct>=CT_THRESHOLD-1e-9)
      .sort((a,b)=>Math.abs(b.ct-a.ct)>1e-9?b.ct-a.ct:b.agi-a.agi||a.index-b.index);
    for(const u of ready){
      const ct=u.ct;
      u.turns++;
      u.ct=Math.max(0,(carry?ct:CT_THRESHOLD)-u.spend);
      events.push({tick,unit:u.index,name:u.name,turn:u.turns,ct,after:u.ct});
    }
  }
  return events;
}
export function describeTurnLead(events,units) {
  const first=events[0];
  if(!first)return '';
  const second=events.find(e=>e.unit===first.unit&&e.turn===2), other=events.find(e=>e.unit!==first.unit);
  const lead=first.name+' moves first on tick '+first.tick+'.';
  if(!second||!other||events.indexOf(second)>events.indexOf(other))return lead;
  let explanation='';
  if(second.tick===other.tick){
    if(Math.abs(second.ct-other.ct)>1e-9)explanation=' (same tick, higher CT)';
    else explanation=units[second.unit].agi!==units[other.unit].agi?' (same tick, CT tie broken by higher AGI)':
      ' (same tick, CT and AGI tied; input order breaks the tie)';
  }
  return lead+' It gets a second turn before '+other.name+' moves'+explanation+'.';
}
export const LAP_FORECAST_TICKS=40;
export function agilityProjection(unit, hasteRate=HASTE_RATE, finalTick=15){
  const states=['normal','haste','slow'];
  return Array.from({length:finalTick+1},(_,tick)=>[tick,...states.map(status=>unit.start+tickGain(unit.agi,status,hasteRate)*tick)]);
}
export function nearbyAgility(unit, battleAgility, hasteRate=HASTE_RATE){
  const affinity=unit.agi-battleAgility;
  return Array.from({length:11},(_,i)=>battleAgility+i-5).filter(agi=>agi>=1&&agi<=999)
    .map(agi=>[agi,...['normal','haste','slow'].map(status=>ticksToTurn(agi+affinity,status,unit.start,hasteRate))]);
}
export function firstConsecutiveTurns(events, unit=null){
  for(let i=1;i<events.length;i++){
    const first=events[i-1],second=events[i];
    if(first.unit===second.unit&&(unit===null||second.unit===unit))return {first,second,index:i};
  }
  return null;
}
export function findConsecutiveAgility({combatants, unit, affinity=0, current, max=999, limit=LAP_FORECAST_TICKS, hasteRate=HASTE_RATE, carry=true}){
  let minimum=null, next=null;
  // Readiness and tie order are discrete: a faster build can shift out of a
  // favorable overlap, so each legal Battle AGI is checked in sequence.
  for(let agi=1;agi<=max;agi++){
    const units=combatants.map((u,i)=>i===unit?{...u,agi:agi+affinity}:u);
    const lap=firstConsecutiveTurns(simulateTurns({combatants:units,limit,hasteRate,carry}),unit);
    if(!lap)continue;
    const match={agi,tick:lap.second.tick};
    minimum??=match;
    if(agi<current)continue;
    next=match;
    break;
  }
  return {minimum,next};
}
export function openingRace(events,unit){
  const turns=events.filter(e=>e.unit===unit),other=events.find(e=>e.unit!==unit);
  if(turns.length<2||!other)return null;
  const second=turns[1];
  return {second,other,delta:other.tick-second.tick,wins:events.indexOf(second)<events.indexOf(other)};
}
const root=globalThis.document?.querySelector('[data-turn-calculator]');
if(root){
  const form=root.querySelector('form'), result=root.querySelector('[data-turn-output]');
  const embedded=root.classList.contains('turn-tool-embedded'), sectionTag=embedded?'h3':'h2', cardTag=embedded?'h4':'h3';
  const value=name=>form.elements.namedItem(name).value;
  const n=name=>Number(value(name));
  const shown=n=>Number(n.toFixed(2)).toString();
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
  const spreadsheet=(nodes)=>{
    const grid=document.createElement('table');
    grid.className='turn-sheet';
    for(const [i, cols] of nodes.entries()){
      const tr=document.createElement('tr');
      for(const content of cols){const cell=document.createElement(i===0?'th':'td'); if(!i)cell.scope='col'; cell.textContent=content;tr.append(cell);}
      grid.append(tr);
    }
    return grid;
  };
  function draw(){
    if(!form.checkValidity()){result.textContent='Enter a value within the listed range for each field.';return;}
    const agi=affinityAgility(n('agi'),n('basic'),n('affinity')), hasteRate=n('hasteRate');
    const rival=affinityAgility(n('rival'),n('rivalBasic'),n('rivalAffinity'));
    const units=[
      {name:'Unit A',agi,status:value('status'),start:n('start'),spend:n('spend')},
      {name:'Unit B',agi:rival,status:value('rivalStatus'),start:n('rivalStart'),spend:n('rivalSpend')},
    ];
    const carry=form.elements.namedItem('carry').checked;
    const summaryLimit=Math.max(...units.map(u=>ticksToTurn(u.agi,u.status,u.start,hasteRate)+ticksToTurn(u.agi,u.status,Math.max(0,100-u.spend),hasteRate)));
    const events=simulateTurns({combatants:units,hasteRate,limit:Math.max(40,summaryLimit),carry});
    const basics=[['Unit','First turn','Second turn','CT / tick']];
    const track=[['Unit','Affinity +AGI','Normal','Haste','Slow']];
    units.forEach((u,i)=>{
      const t=events.filter(event=>event.unit===i);
      basics.push([u.name,t[0]?'Tick '+t[0].tick:'—',t[1]?'Tick '+t[1].tick:'—',shown(tickGain(u.agi,u.status,hasteRate))]);
      track.push([u.name,shown(u.agi-n(i?'rival':'agi')),shown(u.agi),shown(u.agi*hasteRate),shown(u.agi*.5)]);
    });
    const order=node(sectionTag,'Turn order');
    const tracker=node(sectionTag,'Agility tracker');tracker.id='agility-stats';
    const summary=document.createElement('p');summary.className='calculator-summary';
    summary.textContent=describeTurnLead(events,units);
    const visible=events.filter(e=>e.tick<=LAP_FORECAST_TICKS);
    const firstLap=firstConsecutiveTurns(visible);
    const raceGrid=node('div',null,'turn-race-grid');
    units.forEach((u,i)=>{
      const card=node('section',null,'turn-race-card');
      const before=n(i?'rival':'agi');
      const lap=firstConsecutiveTurns(visible,i);
      const forecast=findConsecutiveAgility({combatants:units,unit:i,affinity:u.agi-before,current:before,hasteRate,carry});
      const opening=openingRace(events,i);
      card.append(node(cardTag,u.name),
        node('strong',lap?'Consecutive turns at ticks '+lap.first.tick+' → '+lap.second.tick:'No consecutive turns in the first '+LAP_FORECAST_TICKS+' ticks'));
      if(opening){
        const other=opening.other.name;
        const gap=opening.delta===0?'on the same tick, '+(opening.wins?'before ':'after ')+other:
          Math.abs(opening.delta)+' '+(Math.abs(opening.delta)===1?'tick':'ticks')+(opening.wins?' before ':' after ')+other;
        card.append(node('p','Opening race: second turn on tick '+opening.second.tick+', '+gap+'’s first turn (tick '+opening.other.tick+').'));
      }
      const minimum=forecast.minimum;
      card.append(node('p',minimum?'Minimum Battle AGI: '+minimum.agi+' (lap on tick '+minimum.tick+').':'No Battle AGI up to 999 produces a lap in this window.'));
      if(!lap&&forecast.next)card.append(node('p','From '+before+': add '+(forecast.next.agi-before)+' AGI → '+forecast.next.agi+' (lap on tick '+forecast.next.tick+').','turn-race-target'));
      else if(!lap&&minimum)card.append(node('p','No increase through 999 produces a lap. '+minimum.agi+' AGI changes the tick alignment.','turn-race-target'));
      raceGrid.append(card);
    });
    const h=node(sectionTag,'Turn timeline · first '+LAP_FORECAST_TICKS+' ticks');
    const timeline=node('ol',null,'turn-timeline');
    const focusIndex=Math.max(firstLap?.index??0,11);
    const quick=visible.slice(0,Math.min(visible.length,Math.max(12,Math.min(20,focusIndex+1))));
    if(firstLap&&firstLap.index>=quick.length)quick.push(...visible.slice(firstLap.index-1,firstLap.index+1));
    let previousTick=-1, previousIndex=-1;
    for(const e of quick){
      const index=visible.indexOf(e);
      const isLap=firstLap?.second===e;
      const mark=node('li',null,'turn-event '+(e.unit?'turn-event-b':'turn-event-a')+(isLap?' turn-event-lap':''));
      if(index>previousIndex+1)timeline.append(node('li','…','turn-event-gap'));
      mark.append(node('small',previousTick===e.tick?'Same tick · '+e.tick:'Tick '+e.tick),
        node('strong',e.name+' · Turn '+e.turn));
      if(isLap)mark.append(node('span','First consecutive turn','turn-lap-flag'));
      timeline.append(mark);
      previousTick=e.tick;previousIndex=index;
    }
    const note=node('p',firstLap?firstLap.second.name+' is the first to lap: turn '+firstLap.second.turn+' on tick '+firstLap.second.tick+'.':'No consecutive turns in this window.', 'calculator-summary');
    const thresholdNote=node('p','AGI targets change only the named unit’s Battle AGI before affinity. Starting CT, statuses, CT spent, affinity and tie rules stay as entered.','source-note');
    const detail=node('details',null,'calculator-advanced');
    detail.append(node('summary','Full timeline · CT before and after each turn'),spreadsheet([['Tick','Unit','Turn','CT ready','CT left'],...visible.map(e=>[e.tick,e.name,e.turn,shown(e.ct),shown(e.after)])]));
    result.replaceChildren(order,summary,h,note);
    if(visible.length)result.append(timeline,detail);
    else result.append(node('p','Neither unit acts in the first '+LAP_FORECAST_TICKS+' ticks.'));
    result.append(node(sectionTag,'How close is the lap?'),raceGrid,thresholdNote,spreadsheet(basics),tracker,spreadsheet(track));
    const legacy=node('details',null,'calculator-advanced turn-workbook');
    legacy.append(node('summary','Agility sensitivity and CT buildup'),
      node('p','See how ±5 Battle AGI changes first-turn timing. The buildup table uses current AGI and starting CT without spending CT on actions.'));
    for(const [i,u] of units.entries()){
      const before=n(i?'rival':'agi');
      legacy.append(node(cardTag,u.name+' · Ticks to first turn'),
        spreadsheet([['Battle AGI','Normal','Haste','Slow'],...nearbyAgility(u,before,hasteRate)]),
        node(cardTag,u.name+' · CT buildup before spending'),
        spreadsheet([['Tick','Normal','Haste','Slow'],...agilityProjection(u,hasteRate).map(row=>row.map(shown))]));
    }
    result.append(legacy);
  }
  mountCalculatorInputs(root,form,draw,{storagePath:'/ct-calculator',shareHash:'#agility'});
  if(location.hash==='#agility')requestAnimationFrame(()=>root.scrollIntoView());
}
