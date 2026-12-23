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
const {resolveMapAction,previewMapAction,effectiveReport,resolvePendingMapCast,battleActionOptions}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const find=async(unit,subjob='')=>(await(await get('/party-formation?'+new URLSearchParams({unit,subjob,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [edea,fina]=await Promise.all([find('UN_FF8_P_EDEA'),find('UN_LW_P_FINA')]);
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const player=(r,key,side,x,y,hp=30000)=>({key,side,x,y,z:0,hp,maxHp:30000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,
 facing:side==='a'?'east':'west',status:{},report:{...r,stats:{...r.stats,cur:0,fai:97},moves:r.mapMoves}});
const move=edea.mapMoves.find(row=>row.name==='Maelstrom'&&row.battle.impactAilments?.some(effect=>effect.key==='curse'));
assert.ok(move);
const attacker=player(edea,'a1','a',2,2), target=player(fina,'b1','b',3,2,26000);
const state={activeKey:'a1',phase:'action',terrain,units:[attacker,target]};
const aim={moveId:move.id,targetKey:'b1'};
function execute(s,action){
 const result=resolveMapAction(s,action);
 if(!result.cast)return result;
 const units=s.units.map(unit=>({...unit,...result.changes.find(row=>row.key===unit.key)?.patch}));
 return resolvePendingMapCast({...s,units,phase:'cast'},result.cast,action);
}
const run=(hitOutcome,statusOutcomes)=>execute(state,{...aim,hitOutcome,statusOutcomes});
assert.equal(previewMapAction(state,aim).targets[0].manualStatus.key,'curse');
for(const outcome of ['hit','miss']){
 const r=run(outcome,{'b1:curse':'resisted',b1:'resisted'});
 assert.ok(r.used,r.error);
 assert.equal(r.changes.find(x=>x.key==='b1')?.patch.status?.curse,undefined);
}
const cast=run('hit',{'b1:curse':'landed',b1:'landed'});
assert.ok(cast.used,cast.error);
const cursed=cast.changes.find(x=>x.key==='b1').patch.status.curse;
assert.equal(cursed.turns,3);
const immune={...state,units:[attacker,{...target,status:{'map-immunity:cur':{turns:3}}}]};
assert.equal(previewMapAction(immune,aim).targets[0].manualStatus.chance,0);
assert.equal(execute(immune,{...aim,hitOutcome:'hit',statusOutcomes:{'b1:curse':'landed',b1:'landed'}}).used,false);

const healer=player(fina,'a1','a',2,2);
const wounded={...player(fina,'a2','a',3,2,25000),status:{curse:cursed}};
const cure=fina.mapMoves.find(row=>row.battle.kind==='heal'&&!row.battle.unsupported);
assert.ok(cure);
const healed=execute({activeKey:healer.key,phase:'action',units:[healer,wounded],terrain},
 {moveId:cure.id,targetKey:wounded.key});
assert.ok(healed.used,healed.error);
assert.equal(healed.changes.find(x=>x.key===wounded.key).patch.hp,25000);

const strike=edea.mapMoves.find(row=>row.battle.normal&&!row.battle.unsupported&&row.targeting.range.radius>=1);
assert.ok(strike);
const lethal=(status)=>resolveMapAction({...state,units:[attacker,{...target,hp:1,status}]},
 {moveId:strike.id,targetKey:target.key,hitOutcome:'hit'});
const reraise=lethal({reraise:{rate:25}});
assert.equal(reraise.changes.find(x=>x.key===target.key).patch.hp,7500);
const death=lethal({reraise:{rate:25},curse:cursed});
assert.equal(death.changes.find(x=>x.key===target.key).patch.hp,0);
const stillAlive=resolveMapAction({...state,units:[attacker,{...target,status:{curse:cursed,reraise:{rate:25}}}]},
 {moveId:strike.id,targetKey:target.key,hitOutcome:'hit'});
assert.ok(stillAlive.changes.find(x=>x.key===target.key).patch.status.reraise,'blocked revival is not a dispel on nonlethal damage');
console.log('Maelstrom applies Curse only on hit and only on a successful status outcome. Immunity, zero HP restored and Curse versus Reraise verified.');
