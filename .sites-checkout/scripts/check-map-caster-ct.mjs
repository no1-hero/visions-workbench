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
const {previewMapAction,resolveMapAction,resolvePendingMapCast}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',battle:'map',...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const input=mod(await asset('calculator-inputs.js'));
const turns=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(input)));
const {applyActionResult,finishFacing}=await import(mod((await asset('map-turn-engine.v19.js'))
  .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const akstar=await member({unit:'UN_LW_P_AKST',subjob:'JB_LW_AKST'});
const move=akstar.mapMoves.find(row=>row.name==='Mirror of Equity');
assert.ok(move?.battle.postHitCasterCt,'Archive supplies a caster CT rider');
const amount=move.battle.postHitCasterCt.amount;
assert.equal(amount,15);
const noctis=await member({unit:'UN_FF15_P_NCTT'});
assert.equal(noctis.mapMoves.find(row=>row.name==='Warp-Strike+')?.battle.postHitCasterCt?.amount,25);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const stats={hp:10000,atk:500,mag:600,spd:100,dex:200,luk:200,hit:20,avd:0,brv:50,fai:50,dmax:9999};
const make=(key,side,x,y)=>({key,side,x,y,z:0,hp:10000,maxHp:10000,ct:side==='a'?109:70,agi:100,move:3,ap:100,maxAp:100,tp:100,maxTp:100,
  facing:side==='a'?'east':'west',status:{},turns:0,report:{...akstar,stats,element:8,offense:{},moves:side==='a'?[move]:[]}});
const actor=make('a1','a',1,1),a=make('b1','b',2,1),b=make('b2','b',2,2);
const state={terrain,units:[actor,a,b],sides:['a','b'],activeKey:'a1',phase:'action',tick:1,moved:true,acted:false,
  turnStartCt:109,log:[],statusTouched:[],evocation:{a:0,b:0}};
const action={moveId:move.id,targetKey:'b1',hitOutcome:'hit'};
assert.match(previewMapAction(state,action).effect,/Caster CT \+15% once/);
const result=resolveMapAction(state,action);
assert.ok(result.used,result.error);
assert.equal(result.outcomes.filter(row=>row.hit).length,2,'both targets were hit');
const patch=result.changes.find(r=>r.key==='a1').patch;
assert.equal(patch.ct,124,'gain once, not once per target');
assert.equal(patch.ap,100-move.battle.ap);
assert.equal(patch.uses[move.id],1);
const after=finishFacing(applyActionResult(state,result),'east');
assert.equal(after.units.find(r=>r.key==='a1').ct,15,'the gain remains after the full turn cost and baseline overflow');
assert.equal(after.units.find(r=>r.key==='b1').ct,70,'not a target CT effect');
const missed=resolveMapAction(state,{...action,hitOutcome:'miss'});
assert.ok(missed.used,missed.error);
assert.equal(missed.changes.find(r=>r.key==='a1').patch.ct,124);
assert.equal(missed.outcomes.filter(row=>row.hit).length,0);
assert.equal(missed.changes.find(r=>r.key==='a1').patch.ap,100-move.battle.ap);
assert.equal(finishFacing(applyActionResult(state,missed),'east').units.find(r=>r.key==='a1').ct,15);
const mix=resolveMapAction(state,{...action,hitOutcomes:{b1:'miss',b2:'hit'}});
assert.ok(mix.used,mix.error);
assert.equal(mix.changes.find(r=>r.key==='a1').patch.ct,124);
console.log('Mirror of Equity: shared CT gain once across two hits on separate targets, partial miss, full-miss grant, one payment, and actual turn carry. Warp-Strike+: +25 CT.');

const tidus=await member({unit:'UN_FF10_P_TIDU'});
const quick=tidus.mapMoves.find(row=>/^Quick Hit\+?$/i.test(row.name));
assert.equal(quick?.battle.onHitCurrentCtReduction,15);
const quickState={...state,units:[{...actor,report:{...actor.report,moves:[quick]}},a,b]};
const quickAction={...action,moveId:quick.id};
assert.match(previewMapAction(quickState,quickAction).effect,/current CT by 15%/);
const lowered=resolveMapAction(quickState,quickAction);
assert.ok(lowered.used,lowered.error);
assert.equal(lowered.changes.find(r=>r.key==='b1').patch.ct,60,'15% of 70 is 10 after flooring');
const evaded=resolveMapAction(quickState,{...quickAction,hitOutcome:'miss'});
assert.ok(evaded.used,evaded.error);
assert.equal(evaded.changes.find(r=>r.key==='b1')?.patch.ct,undefined);
console.log('Quick Hit: current CT is reduced on hit, not on a miss.');

const sadali=await member({unit:'UN_LW_P_SDLE'});
const rush=sadali.mapMoves.find(row=>row.name==='Rush Not Thy Fate');
assert.equal(rush?.battle.onHitCurrentCtReduction,25);
assert.equal(rush.battle.effectsFullyModeled,true);
const rushStage={...state,units:[{...actor,report:{...actor.report,moves:[rush]}},{...a,ct:71},{...b,ct:51}]};
const rushAim={moveId:rush.id,targetKey:'b1',hitOutcome:'hit',hitOutcomes:{b1:'hit',b2:'miss'}};
const queued=resolveMapAction(rushStage,rushAim);
assert.ok(queued.used&&queued.cast,queued.error);
const reservation=queued.changes.find(r=>r.key==='a1').patch;
const rushResult=resolvePendingMapCast({...rushStage,units:rushStage.units.map(unit=>unit.key==='a1'?{...unit,...reservation}:unit)},queued.cast,rushAim);
assert.ok(rushResult.used,rushResult.error);
assert.equal(rushResult.changes.find(r=>r.key==='b1').patch.ct,54,'25% current CT, rounded down');
assert.equal(rushResult.changes.find(r=>r.key==='b2')?.patch.ct,undefined,'the evading target keeps its CT');
assert.equal(reservation.ap,100-rush.battle.ap);
assert.equal(rushResult.changes.find(r=>r.key==='a1')?.patch.ap,undefined,'AP is paid on queue, not again on release');
assert.equal(rushResult.changes.find(r=>r.key==='b1').patch.status['map-stat:spd:down'].turns,1);
const cloud=await member({unit:'UN_FF7AC_P_CLUD'});
const omni=cloud.mapMoves.find(row=>row.name==='Omnislash Version 5');
assert.equal(omni?.battle.onHitCurrentCtReduction,50);
assert.notEqual(omni.battle.effectsFullyModeled,true,'the other unsupported effects remain visible');
const omniStage={...state,units:[{...actor,report:{...actor.report,moves:[omni]}},{...a,ct:71}]};
const omniResult=resolveMapAction(omniStage,{moveId:omni.id,targetKey:'b1',hitOutcome:'hit'});
assert.ok(omniResult.used,omniResult.error);
assert.equal(omniResult.changes.find(r=>r.key==='b1').patch.ct,36);
console.log('Rush Not Thy Fate takes 25% of the hit target’s current CT; Omnislash Version 5 halves current CT without marking its unrelated riders complete.');

const shell=await member({unit:'UN_LW_P_SHLS'});
const arrow=shell.mapMoves.find(row=>row.name==='Armor-Piercing Arrow');
assert.equal(arrow?.selfPiercing['def-pen'],40);
assert.equal(arrow.battle.effectsFullyModeled,true);
const arrowState={...state,units:[{...actor,report:{...actor.report,moves:[arrow]}},{...a,x:3,report:{...a.report,stats:{...a.report.stats,def:50}}}]};
const arrowAim={moveId:arrow.id,targetKey:'b1',hitOutcome:'hit'};
const arrowHit=resolveMapAction(arrowState,arrowAim);
assert.ok(arrowHit.used,arrowHit.error);
assert.equal(arrowHit.changes.find(row=>row.key==='a1').patch.status?.['map-stat:def-pen:up'],undefined);
console.log('Armor-Piercing Arrow applies its recorded 40 DEF piercing only in the damage window.');
