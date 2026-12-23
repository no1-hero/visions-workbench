import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const origin=process.env.WORKSHOP_ORIGIN??'https://workshop.test';
const worker=process.env.WORKSHOP_ORIGIN?null:(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const request=new Request(origin+path);
  const response=worker?await worker.fetch(request,{DB}):await fetch(request,{signal:AbortSignal.timeout(18000)});
  assert.equal(response.status,200,path);
  return response;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const file=build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1];
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const {battleActionOptions,previewMapAction,resolveMapAction,effectiveReport}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const p=await member({unit:'UN_FF8_P_SQAL'});
const guard=p.mapMoves.find(m=>m.name==='Force Barrier');
assert.equal(guard?.battle.effectsFullyModeled,true,JSON.stringify(guard?.battle));
const plans=guard.battle.effectsPlan.filter(row=>row.op==='grant-distance-dr');
assert.deepEqual(plans.map(row=>[row.lane,row.rule.start,row.rule.full,row.rule.rate,row.turns]),
  [['physical',2,5,10,4],['magical',2,5,10,4]]);
const attack=(await member({unit:'UN_LW_P_GRSR_03'})).mapMoves.find(x=>x.name==='Ebb and Flow: Barrier');
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const stats={hp:10000,atk:900,mag:800,brv:97,fai:97,dex:200,luk:200,spd:100,hit:0,avd:0,def:0,mnd:0,asl:0};
const make=(key,side,x,y,move)=>({key,side,x,y,hp:10000,maxHp:10000,tp:100,maxTp:100,ap:100,maxAp:100,
  status:{},report:{stats,moves:[move]}});
const g=make('guard','a',1,1,guard), enemy=make('enemy','b',3,1,attack);
const state={terrain,activeKey:'guard',phase:'action',units:[g,enemy]};
const action={moveId:guard.id,targetKey:g.key};
assert.equal(battleActionOptions(state).find(row=>row.id===guard.id).autoTargetSelf,true);
assert.match(previewMapAction(state,action).targets[0].buffEffects.join(' '),/Physical distance-based DR/);
const r=resolveMapAction(state,action);
assert.equal(r.used,true,r.error);assert.equal(r.changes[0].patch.tp,76);
const guarded={...g,...r.changes[0].patch};
const {['map-distance-dr:physical']:phys,['map-distance-dr:magical']:mag,...ordinary}=guarded.status;
const approach=(attacker,defender=guarded)=>({...state,activeKey:enemy.key,units:[defender,attacker]});
const strike={moveId:attack.id,targetKey:g.key,hitOutcome:'hit'};
const read=(a,d)=>previewMapAction(approach(a,d),strike).targets[0];
const delta=(dist)=>read({...enemy,x:1+dist});
assert.ok(delta(1)?.calculation,JSON.stringify(delta(1)));
assert.equal(delta(1).calculation.stages[0].some(x=>x.label==='Distance reduction'),false,'No protection at one panel');
for(const [dist,percent] of [[2,10],[3,20]]){
  const result=delta(dist);
  assert.match(result.forecastNotes.join(' '),new RegExp(percent+'% Physical distance-based DR'));
  const stages=result.calculation.stages[0], i=stages.findIndex(row=>row.label==='Distance reduction');
  assert.equal(stages[i].value,Math.floor(stages[i-1].value*(1-percent/100)+1e-10),'Uses Damage Calculator floor');
  const stage=approach({...enemy,x:1+dist});
  const landed=resolveMapAction(stage,strike);
  assert.equal(landed.used,true,landed.error);
  assert.equal(landed.outcomes[0].damage,result.damage);
}
assert.ok(delta(3).damage<read({...enemy,x:4},{...guarded,status:ordinary}).damage);
assert.match(read({...enemy,x:2,y:2}).forecastError,/not verified for this attack geometry/);
const withElevation={...approach(enemy),terrain:terrain.map(tile=>tile.x===enemy.x&&tile.y===enemy.y?{...tile,z:1}:tile)};
assert.match(previewMapAction(withElevation,strike).targets[0].forecastError,/not verified for this attack geometry/);
const removed={...guarded,status:{...ordinary,'map-distance-dr:physical':{...phys,turns:0}}};
assert.equal(read(enemy,removed).calculation.stages[0].some(x=>x.label==='Distance reduction'),false);
const cast2=resolveMapAction({...state,units:[{...g,status:{'map-distance-dr:physical':{...phys,sourceId:'different'}}},enemy]},action);
assert.equal(cast2.used,false);assert.deepEqual(cast2.changes,[]);
const magAttack={...attack,mode:'magical'};
const magStage=approach({...enemy,report:{stats,moves:[magAttack]}});
assert.match(previewMapAction(magStage,strike).targets[0].forecastNotes.join(' '),/10% Magic distance-based DR/);
const withOnlyMag={...guarded,status:{...ordinary,'map-distance-dr:magical':mag}};
assert.equal(read(enemy,withOnlyMag).calculation.stages[0].some(x=>x.label==='Distance reduction'),false);
const wider=(await member({unit:'UN_NIER_P_N2TA'})).mapMoves.find(x=>x.name==='Barrier Deployment');
assert.ok(wider?.battle.unsupported,'Do not treat an area-DR max rank as a flat reduction');
console.log('Archive distance-grant source, side, two panel steps, rounding, geometry and conflict guards verified.');
