import {mountCalculatorInputs} from './calculator-inputs.js';
import {criticalRate,healingEstimate} from './battle-critical-math.js';
export {criticalRate,healingEstimate};
// Workbook formulas and focused checks. Inputs are percentage points.
const bound=(x,min=0,max=100)=>Math.max(min,Math.min(max,x));
const floorStable=x=>Math.floor(x+Number.EPSILON*Math.max(1,Math.abs(x))*8);
export const hitRate=x=>x.guaranteed?100:(55*x.dex**.2+.5*x.luck**.96-100+x.accuracy+x.bonus)*(x.blind?.5:1)-
  (1.1*x.targetAgi**.9+.5*x.targetLuck**.96-100+x.evasion)+(({front:0,side:15,back:30})[x.facing]??0);
export const ailmentChance=x=>(x.caster+x.target)*(x.base-x.res)/100;
export const penetrationEstimate=x=>{
  const afterDown=x.base-x.down;
  return {afterDown,effective:afterDown>0&&x.pen>0?Math.round(afterDown*(1-bound(x.pen)/100)+1e-10):afterDown};
};
export function chainingEstimate(x){
  const byLane=(links,i,res,skip)=>skip?0:Math.min(20,links+i)*.2*(1-res/100);
  const mults=(t,e)=>Array.from({length:x.hits},(_,i)=>Math.min(5,1+byLane(t,i,x.typeRes,x.noType)+byLane(e,i,x.elementRes,x.noElement)));
  const multipliers=mults(x.typeLinks,x.elementLinks), sum=a=>a.reduce((t,v)=>t+v,0);
  const divisor=x.selfChain?sum(mults(0,0)):x.hits;
  const multiplier=sum(multipliers)/divisor;
  return {multiplier,total:floorStable(x.damage*multiplier),hits:multipliers.map(m=>({multiplier:m,damage:x.damage*m/divisor}))};
}
const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
const pct=n=>number(n)+'%';
export function battleRateRows(name,value,whole=false) {
  const shown=pct(bound(whole?Math.trunc(value):value));
  const raw=pct(value);
  return [[name,shown],...(raw!==shown?[['Uncapped calculation',raw]]:[])];
}
for(const root of globalThis.document?.querySelectorAll('[data-battle-check]')??[]){
  const form=root.querySelector('form'), out=root.querySelector('[data-battle-check-output]');
  const on=n=>form.elements.namedItem(n)?.checked??false;
  function draw(){
    if(!form.checkValidity()){out.replaceChildren();const dd=document.createElement('dd');dd.textContent='Check the highlighted input.';out.append(dd);const detail=root.querySelector('[data-chain-breakdown]');if(detail)detail.hidden=true;return;}
    let breakdown=[];
    const x=Object.fromEntries([...form.elements].filter(el=>el.type==='number').map(el=>[el.name,Number(el.value)]));
    let rows;
    switch(root.dataset.battleCheck){
      case 'healing': {const y=healingEstimate(x);rows=[['MAG-based healing',number(y.mag)+' HP'],['Max-HP-based healing',number(y.hp)+' HP']];break;}
      case 'critical':rows=battleRateRows('Critical Hit Chance',criticalRate({...x,dex:x.dex+(x.affDex??0),luck:x.luck+(x.affTargetLuck??0)}));break;
      case 'accuracy':{
        const args={...x,dex:x.dex+(x.affDex??0),luck:x.luck+(x.affLuck??0),targetAgi:x.targetAgi+(x.affAgi??0),targetLuck:x.targetLuck+(x.affTargetLuck??0),blind:on('blind'),guaranteed:on('guaranteed'),facing:form.elements.namedItem('facing').value};
        const chance=hitRate(args);
        const extra=Math.max(0,Math.ceil((x.goal-chance)/(args.blind?.5:1)-1e-10));
        rows=[...battleRateRows('Hit Chance',chance,true),['Extra Accuracy for '+pct(x.goal),number(extra)]];
        break;}
      case 'status': {const y=ailmentChance(x);rows=[...battleRateRows('Status Chance',y+1e-10,true),['Combined Faith',number(x.caster+x.target)]];break;}
      case 'penetration': {const y=penetrationEstimate(x);rows=[['After flat reduction',number(y.afterDown)],['Effective defense',number(y.effective)],['Removed by pen',number(y.afterDown-y.effective)],['Multiplier from this layer',number(Math.max(0,1-y.effective/100))+'×']];
        for(const [prefix,label] of [['type','Attack type resistance'],['element','Elemental resistance'],['scale','Unit or area resistance']]){
          const base=x[prefix+'Base'],down=x[prefix+'Down'],pen=x[prefix+'Pen'];
          if(base||down||pen)rows.push([label+' remaining',number(penetrationEstimate({base,down,pen}).effective)]);
        }
        break;}
      case 'chaining': {const y=chainingEstimate({...x,selfChain:on('selfChain'),noType:on('noType'),noElement:on('noElement')});rows=[['Chained damage',number(y.total)],['Multiplier vs. input',number(y.multiplier)+'×']];breakdown=y.hits;break;}
      default:return;
    }
    out.replaceChildren(...rows.flatMap(([name,value])=>{
      const dt=document.createElement('dt'), dd=document.createElement('dd');
      dt.textContent=name;dd.textContent=value;return [dt,dd];
    }));
    const section=root.querySelector('[data-chain-breakdown]');
    if(section){
      section.hidden=!breakdown.length;
      const tbody=section.querySelector('tbody');
      tbody.replaceChildren(...breakdown.map((hit,i)=>{
        const tr=document.createElement('tr');
        for(const text of [i+1,number(hit.multiplier)+'×',number(hit.damage)]){
          const td=document.createElement('td');td.textContent=text;tr.append(td);
        }
        return tr;
      }));
    }
  }
  const key=root.dataset.battleCheck;
  const raw=key!=='healing';
  mountCalculatorInputs(root,form,draw,raw?{storagePath:'/battle-calculators/'+key,shareHash:'#combat-check-'+key,check:key}:{});
  const disclosure=root.closest('.battle-raw-check');
  if(disclosure?.open&&new URLSearchParams(location.search).get('check')===key&&location.hash)requestAnimationFrame(()=>disclosure.scrollIntoView({block:'nearest'}));
}
