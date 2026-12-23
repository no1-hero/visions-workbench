const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,ks)=>object(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const text=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v);
const bounded=(v,m=99999)=>Number.isFinite(v)&&v>=0&&v<=m;
const whole=(v,m)=>Number.isInteger(v)&&bounded(v,m);
const sides=[0,1], turnFields=['unit','tick','turn','ct','after','quicken'];
const replayFields=['format','version','mode','units','move','damage','timing'];
export const localReplayByteLimit=65536;
export function validateLocalCalculatorReplay(r){
  if(!fields(r,replayFields)||r.format!=='workshop-calculator-replay'||r.version!==1||![1,4].includes(r.mode)||
    !Array.isArray(r.units)||r.units.length!==2||r.units.some(x=>!fields(x,['name','maxHp','agi'])||
      !text(x.name,180)||!(x.maxHp===null||bounded(x.maxHp,2000000))||!(x.agi===null||bounded(x.agi,999)))||
    !text(r.move,140)||!fields(r.damage,['normal','critical','hitChance'])||!text(r.damage.normal,32)||
    !text(r.damage.critical,32)||!text(r.damage.hitChance,48)||!fields(r.timing,['limit','turns','trace','inputs','events','carry'])||
    !whole(r.timing.limit,200)||r.timing.limit<1||
    !Array.isArray(r.timing.turns)||r.timing.turns.length>500||!Array.isArray(r.timing.trace)||r.timing.trace.length>100)return null;
  const {limit,turns,trace,inputs,events,carry}=r.timing;
  if(typeof carry!=='boolean'||!Array.isArray(inputs)||inputs.length!==2||
    inputs.some(u=>!fields(u,['agi','start','spend','status'])||!bounded(u.agi,999)||!bounded(u.start,100)||
      ![60,80,100].includes(u.spend)||!['normal','haste','slow'].includes(u.status))||
    !Array.isArray(events)||events.length>12||events.some(e=>{
      const base=['actor','target','turn','kind'];
      if(!object(e)||!sides.includes(e.actor)||!sides.includes(e.target)||!whole(e.turn,9)||!e.turn)return true;
      if(e.kind==='ct')return !fields(e,[...base,'amount'])||!Number.isFinite(e.amount)||!e.amount||Math.abs(e.amount)>100;
      if(['stop','slow','haste'].includes(e.kind))return !fields(e,[...base,'duration'])||
        !whole(e.duration,e.kind==='stop'?100:10)||!e.duration;
      return e.kind!=='quicken'||!fields(e,base);
    }))return null;
  if(turns.some((t,i)=>!fields(t,turnFields)||!whole(t.tick,limit)||(i&&t.tick<turns[i-1].tick)||
      !sides.includes(t.unit)||!whole(t.turn,500)||t.turn<1||!bounded(t.ct)||!bounded(t.after)||typeof t.quicken!=='boolean')||
    trace.some((t,i)=>!fields(t,['unit','tick','kind','detail'])||!whole(t.tick,limit)||(i&&t.tick<trace[i-1].tick)||
      !sides.includes(t.unit)||!text(t.kind,80)||!text(t.detail,160)))return null;
  return r;
}
export function textLocalCalculatorReplay(source){
  if(typeof source!=='string'||source.length>localReplayByteLimit||new TextEncoder().encode(source).length>localReplayByteLimit)return null;
  try{return validateLocalCalculatorReplay(JSON.parse(source));}catch{return null;}
}
export function renderLocalCalculatorReplay(out,replay){
  out.replaceChildren();
  const add=(parent,tag,value)=>{const child=document.createElement(tag);child.textContent=value;parent.append(child);return child;};
  add(out,'h4',replay.units[0].name+' vs. '+replay.units[1].name);
  add(out,'p',(replay.mode===4?'Guild War / Arena':'Quest')+' · '+replay.move);
  const summary=add(out,'ul','');
  add(summary,'li','Normal: '+replay.damage.normal+' · Critical: '+replay.damage.critical+' · Hit chance: '+replay.damage.hitChance);
  for(const u of replay.units){
    add(summary,'li',u.name+' · Max HP '+(u.maxHp?.toLocaleString('en-US')??'not loaded')+' · effective AGI '+(u.agi??'not loaded'));
  }
  const list=add(out,'ol','');
  const fmt=x=>Number(x.toFixed(2));
  for(const t of replay.timing.turns)add(list,'li','Tick '+t.tick+' · '+replay.units[t.unit].name+
    ' · turn '+t.turn+' · '+fmt(t.ct)+' → '+fmt(t.after)+' CT'+(t.quicken?' · Quicken':''));
  const trace=add(out,'ul','');
  for(const t of replay.timing.trace)add(trace,'li','Tick '+t.tick+' · '+replay.units[t.unit].name+' · '+t.kind+' · '+t.detail);
  out.hidden=false;
}
