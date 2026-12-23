import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const url=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const w=(await import(url(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=p=>w.fetch(new Request('https://workshop.test'+p),{DB});
const asset=async p=>(await get('/'+p)).text();
const calc=url(await asset('damage-calc.map-parity-v4.js'));
const commons=url(await asset('calculator-inputs.js'));
const healing=url((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const turns=url((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(commons)));
const build=await readFile('worker/build.mjs','utf8');
const {resolveMapAction,previewMapAction,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {finishFacing}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map',coverage:'components'}))).json()).attacker;
const gilgamesh=await find('UN_LW_P_GLMS');
const ward=gilgamesh.mapMoves.find(move=>move.name==='Protective Ward');
assert.ok(ward&&!ward.battle.unsupported);
assert.equal(ward.battle.effectsFullyModeled,true);
assert.equal(ward.battle.unmodeledEffects,undefined);
assert.equal(ward.battle.effectsPlan.filter(row=>row.effect?.status==='ailment-immunity').length,4);
assert.equal(ward.components.filter(row=>row.effect==='Magic Res'&&row.coverage==='modeled').length,2);
assert.equal(ward.components.filter(row=>/immunity/.test(row.effect)&&row.coverage==='modeled').length,4);
const make=(key,side,x,y)=>({key,side,x,y,hp:6000,maxHp:6000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:100,agi:80,move:3,jump:2,facing:'east',status:{},report:{...gilgamesh,moves:gilgamesh.mapMoves}});
const state={sides:['a','b'],phase:'action',activeKey:'actor',terrain:Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0})),
 units:[make('actor','a',2,2),make('ally','a',2,3),make('enemy','b',3,2)],log:[],casting:[],statusTouched:[]};
const act=targetKey=>resolveMapAction(state,{moveId:ward.id,targetKey});
assert.equal(act('enemy').used,false);
const castWithTp=tp=>resolveMapAction({...state,units:[{...state.units[0],tp},...state.units.slice(1)]},
  {moveId:ward.id,targetKey:'ally'});
const short=castWithTp(29);
assert.equal(short.used,false);
assert.equal(short.changes?.length??0,0);
const exact=castWithTp(30);
assert.ok(exact.used,exact.error);
const paid=exact.changes.find(row=>row.key==='actor').patch;
assert.equal(paid.tp,0);
assert.equal(paid.uses[ward.id],1);
const result=act('ally');
assert.ok(result.used,result.error);
const actor=result.changes.find(row=>row.key==='actor').patch;
const ally=result.changes.find(row=>row.key==='ally').patch;
assert.equal(actor.tp,70);
assert.equal(actor.uses[ward.id],1);
for(const patch of [actor,ally]){
  assert.equal(patch.status['map-stat:ama'].delta,20);
  assert.equal(patch.status['map-stat:ama'].turns,3);
  assert.equal(patch.status['map-immunity:cch'].turns,3);
  assert.equal(patch.status['map-immunity:cdm'].turns,3);
}
assert.equal(result.changes.some(row=>row.key==='enemy'),false);
const mustadio=await find('UN_FFT_P_MSTD');
const shot=mustadio.mapMoves.find(v=>v.name==='Leg Shot'&&v.battle?.manualStatus);
assert.ok(shot);
const caster={...make('attacker','a',0,1),report:{...mustadio,moves:[shot],stats:{...mustadio.stats,fai:97}}};
const target={...make('target','b',2,1),...ally,report:{...gilgamesh,stats:{...gilgamesh.stats,cdm:0,fai:97}}};
const arena={...state,activeKey:'attacker',units:[caster,target]};
const cmd={moveId:shot.id,targetKey:'target',hitOutcome:'hit'};
const immuneForecast=previewMapAction(arena,cmd).targets[0]?.manualStatus;
assert.equal(immuneForecast.chance,0);
assert.match(immuneForecast.reason,/Immobilize immunity/);
assert.ok(resolveMapAction(arena,cmd).used);
assert.equal(resolveMapAction(arena,{...cmd,statusOutcomes:{target:'landed'}}).used,false);
let next=arena;
for(let i=0;i<3;i++)next=finishFacing({...next,phase:'facing',activeKey:'target',turnStartCt:100,statusTouched:[]},'east');
const faded=next.units.find(x=>x.key==='target');
assert.equal(faded.status['map-immunity:cdm'],undefined);
assert.ok(previewMapAction({...arena,units:[caster,faded]},cmd).targets[0]?.manualStatus.chance>0);
const afflicted={...state,units:state.units.map(x=>x.key==='ally'?{...x,status:{immobilize:{turns:2}}}:x)};
const refreshed=resolveMapAction(afflicted,{moveId:ward.id,targetKey:'ally'});
assert.equal(refreshed.changes.find(row=>row.key==='ally').patch.status.immobilize.turns,2,'new immunity is not an ailment cleanse');
console.log('Protective Ward: exact caster and ally immunities, single payment, ailment prevention and expiry verified.');
