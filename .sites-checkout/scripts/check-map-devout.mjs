import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(url(await asset('calculator-inputs.js')))));
const build=await readFile('worker/build.mjs','utf8');
const input=url(await asset('calculator-inputs.js'));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(input)));
const {effectiveMobility,reachableTiles,finishFacing}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
  .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const {resolveMapAction,previewMapAction}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const g=await find('UN_LW_P_GLZK'),m=await find('UN_LW_P_MINU');
const terrain=Array.from({length:70},(_,i)=>({x:i%10,y:Math.floor(i/10),z:0}));
const base=(r,key,side,x,y=2)=>({key,side,x,y,z:0,hp:3500,maxHp:30000,ap:20,maxAp:100,tp:100,maxTp:100,ct:100,agi:90,
 move:3,jump:2,facing:'east',status:{},report:{...r,stats:{...r.stats,mag:1000,fai:50},offense:{},moves:r.mapMoves}});
const move=(r,id)=>r.mapMoves.find(m=>m.id===id), enemy=base(m,'b','b',5,3);
const scene=(a,...targets)=>({terrain,units:[a,...targets,enemy],activeKey:a.key,phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]});
const inv=move(m,'SK_LW_EC_SCR_C_01C');
assert.ok(inv?.battle.effectsPlan?.some(s=>s.timing==='before-resolution'&&s.effect?.key==='spd'),JSON.stringify(inv?.battle));
const caster=base(m,'a','a',0), ally=base(m,'ally','a',2);
const healed=resolveMapAction(scene(caster,ally),{moveId:inv.id,targetKey:ally.key});
assert.equal(healed.used,true,healed.error);
const patch=healed.changes.find(x=>x.key==='ally').patch;
assert.equal(patch.hp,5600);
assert.ok(patch.status['map-stat:atk'].delta>0);
assert.ok(patch.status['map-stat:mag'].delta>0);
assert.ok(patch.status['map-stat:spd'].delta>0);
assert.equal(patch.status['map-stat:element-chain-res'].delta,80);
assert.equal(healed.changes.find(x=>x.key==='a').patch.tp,100-inv.battle.tp);
const al=move(g,'SK_LW_EC_SCR_A_03_B_C');
const alCaster=base(g,'a','a',0), near=base(g,'near','a',2), middle=base(g,'mid','a',4), far=base(g,'far','a',6);
assert.deepEqual(al?.battle.effectsPlan?.find(x=>x.op==='restore-hp')?.distanceCurve,{start:2,end:6,perPanel:5});
const state=scene(alCaster,near,middle,far), aim={moveId:al.id,targetKey:'mid',tile:{x:4,y:2}};
const report=previewMapAction(state,aim), cast=resolveMapAction(state,aim);
assert.equal(cast.used,true,cast.error);
for(const [key,delta] of [['near',2100],['mid',2200],['far',2300]]){
 assert.equal(report.targets.find(x=>x.key===key)?.healed,delta);
 const r=cast.changes.find(x=>x.key===key).patch;
 assert.equal(r.hp,3500+delta);
 assert.equal(r.ap,30,'distance only raises healing, not the separate AP grant');
}
console.log('Devout: Greater Law stages AGI and chain resistance before healing; distance healing adds 5 modifier per panel and leaves AP gains flat.');

const snow=(await(await get('/party-formation?'+new URLSearchParams({unit:'UN_F13L_P_SNOW',
 subjob:'JB_LW_DRG_ICE',mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const standard=move(snow,'SK_LW_DRG_M_2'), jumper=base(snow,'a','a',0);
assert.equal(standard?.battle.effectsFullyModeled,true);
const cliff=Array.from({length:5},(_,x)=>({x,y:2,z:x===0?0:3}));
const mobilityState={...scene(jumper),terrain:cliff,units:[jumper],sides:['a']};
const buff=resolveMapAction(mobilityState,{moveId:standard.id,targetKey:'a'});
assert.equal(buff.used,true,buff.error);
const after={...jumper,...buff.changes.find(c=>c.key==='a').patch};
assert.deepEqual(effectiveMobility(after),{move:4,jump:3});
assert.equal(reachableTiles({...mobilityState,phase:'move'}).length,0);
assert.deepEqual(reachableTiles({...mobilityState,phase:'move',units:[after]}).map(t=>t.x),[1,2,3,4]);
assert.equal(reachableTiles({...mobilityState,phase:'move',units:[{...after,status:{...after.status,immobilize:3}}]}).length,0);
let turnsState={...mobilityState,units:[after],turnStartCt:100};
for(let i=0;i<3;i++)turnsState=finishFacing({...turnsState,activeKey:'a',phase:'facing',statusTouched:[]},'east');
assert.deepEqual(effectiveMobility(turnsState.units[0]),{move:3,jump:2});
console.log("Dragoon: Dragon's Standard reaches an extra tile across an extra height, never bypasses Immobilize, and expires after three turns.");
