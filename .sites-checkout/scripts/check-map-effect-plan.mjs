import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=x=>'data:text/javascript;base64,'+Buffer.from(x).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
 const req=new Request(origin+path),res=worker?await worker.fetch(req,{DB}):await fetch(req,{signal:AbortSignal.timeout(35000)});
 assert.equal(res.status,200,path);return res;
}
const asset=async p=>(await get('/'+p)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {resolveMapAction}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const params=new URLSearchParams({unit:'UN_FF8_P_EDEA','p2-unit':'UN_LW_P_LSWL',mode:4,view:'damage-inputs',battle:'map',coverage:'components'});
const [edea,lasswell]=(await(await get('/party-formation?'+params)).json()).attackers;
const ward=edea.mapMoves.find(m=>m.name==="Sorceress's Ward");
assert.ok(ward?.battle.effectsFullyModeled);
assert.ok(ward.battle.effectsPlan.some(row=>row.op==='grant-attack-removals'&&row.removalTiming==='after'&&row.lanes.includes('magic-boost')));
const mirage=lasswell.mapMoves.find(m=>m.name==='Mirage+');
const missing=mirage.components.filter(row=>row.coverage!=='modeled');
assert.ok(missing.length>=5);
assert.ok(missing.some(row=>row.effect==='Barrier')&&missing.some(row=>row.effect==='Conditional trigger')&&
 missing.some(row=>row.effect==='HP Recovery at Below 50% HP'));
assert.doesNotMatch(JSON.stringify(mirage.components),/(?:SK_|BUFF_|SKE_)/);
const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
const pick={key:'a',side:'a',x:1,y:1,hp:20000,maxHp:20000,tp:100,maxTp:100,ap:100,maxAp:100,report:{...edea,moves:edea.mapMoves}};
const stat={haste:{turns:2},courage:true,reraise:{rate:30},barrier:{scope:'all',hits:3,reduction:30},
 'map-stat:def':{delta:10,turns:3},'map-stat:magic-boost':{delta:10,turns:3},'map-stat:def:down':{delta:-5,turns:3}};
const foe={key:'b',side:'b',x:2,y:1,hp:20000,maxHp:20000,status:stat,report:edea};
const state={activeKey:'a',phase:'action',terrain,units:[pick,foe]};
const applied=resolveMapAction(state,{moveId:ward.id,targetKey:'a'});
assert.ok(applied.used,applied.error);
const stance=applied.changes.find(x=>x.key==='a').patch.status;
assert.equal(stance['map-granted-remove:after:dispel'].turns,3);
const attack=edea.mapMoves.find(x=>x.battle?.normal);
const fight=status=>({...state,units:[{...pick,status},foe]});
const act=(status,hitOutcome)=>resolveMapAction(fight(status),{moveId:attack.id,targetKey:'b',hitOutcome});
const missed=act(stance,'miss');assert.ok(missed.used,missed.error);
assert.equal(missed.changes.find(x=>x.key==='b'),undefined);
const hit=act(stance,'hit');assert.ok(hit.used,hit.error);
const after=hit.changes.find(x=>x.key==='b').patch.status;
assert.equal(after.haste,undefined);assert.equal(after['map-stat:def'],undefined);
assert.equal(after['map-stat:magic-boost'],undefined);assert.equal(after['map-stat:def:down'].delta,-5);
assert.equal(after.barrier.hits,2);assert.equal(after.courage,true);assert.equal(after.reraise.rate,30);
const pre={'map-granted-remove:before:courage':{turns:2,source:'Archive grant'}};
const preMiss=act(pre,'miss');assert.ok(preMiss.used,preMiss.error);
assert.equal(Boolean(preMiss.changes.find(x=>x.key==='b').patch.status.courage),false);
assert.equal(preMiss.changes.find(x=>x.key==='b').patch.status.barrier.hits,3);
const sealed=act({...pre,'map-remove-seal:courage':{turns:1}},'miss');
assert.ok(sealed.used,sealed.error);assert.equal(sealed.changes.find(x=>x.key==='b'),undefined);
console.log('Sorceress’s Ward grants separate after-hit removals. Before-hit removals happen on a miss, honor seals, and spend no barrier charge. Recursive Mirage+ trace shows multiple unresolved components without raw IDs.');
