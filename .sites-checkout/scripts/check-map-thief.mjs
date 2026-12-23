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
const {battleActionOptions,previewMapAction,resolveMapAction,mapPossibleAttacks}=await import(mod(
  (await asset(file)).replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
async function member(params,map=true){
  const query=new URLSearchParams({mode:'2',view:'damage-inputs',...(map?{battle:'map'}:{}),...params});
  return (await (await get('/party-formation?'+query)).json()).attacker;
}
const ct=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(mod(await asset('calculator-inputs.js')))));
const engineFile=build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1];
const makeModule=async()=>await import(mod((await asset(engineFile)).replace(
  "'./turn-calculator.js'",JSON.stringify(ct))));
const {createTurnState,applyActionResult}=await makeModule();
const [rude,abbott,mustadio]=await Promise.all([
  member({unit:'UN_FF7R_P_RUDE',subjob:'JB_LW_THI_DARK'}),
  member({unit:'UN_LW_P_ABOT',subjob:'JB_LW_THI_ICE'}),
  member({unit:'UN_FFT_P_MSTD',subjob:'JB_LW_THI_SOIL'})
]);
const stats={hp:15000,def:0,asl:0,atk:800,brv:97,fai:97,luk:100,dex:100,hit:100,spd:50,cch:0,cpa:0};
const u=(key,side,x,y,more={})=>({key,side,x,y,agi:50,move:3,jump:2,ct:100,hp:15000,maxHp:15000,
  ap:40,tp:100,maxAp:100,maxTp:100,facing:'east',report:{stats,moves:[]},...more});
function stage(report,name,target={},actor={}){
 const move=report.mapMoves.find(m=>m.name===name);assert.ok(move,name);
 const terrain=Array.from({length:25},(_,i)=>({x:i%5,y:Math.floor(i/5),z:0}));
 const st=createTurnState({terrain,units:[
   u('a1','a',1,2,{report:{...report,stats:{...report.stats,...stats},basicStats:{...report.basicStats,spd:50},criticalDamage:{effective:25},moves:[move]},...actor}),
   u('b1','b',2,2,target)]});
 return [{...st,activeKey:'a1',phase:'action'},move];
}
for(const ct of [0,81]){
 const [s,m]=stage(rude,'Steal Time',{ct});
 const a={moveId:m.id,targetKey:'b1'};
 assert.equal(previewMapAction(s,a).targets[0].requiresOutcome,false);
 const r=resolveMapAction(s,a);assert.ok(r.used,r.error);
 const copy=applyActionResult(s,r);
 assert.equal(copy.units[1].ct,Math.floor(ct/2));
 assert.equal(copy.units[0].status['map-stat:spd'].delta,10);
 assert.equal(copy.units[0].tp,78);
}
{
 const [s,m]=stage(rude,'Shadowcast');
 const r=resolveMapAction(s,{moveId:m.id,targetKey:'a1'});assert.ok(r.used,r.error);
 const unit=applyActionResult(s,r).units[0];
 assert.deepEqual([unit.status['map-stat:avd'].delta,unit.status['map-stat:reaction-block'].delta,unit.status['map-stat:reaction-block'].turns],[42,50,3]);
}
{
 const [s,m]=stage(rude,'Steal Heart');
 const a={moveId:m.id,targetKey:'b1'};
 assert.equal(previewMapAction(s,a).targets[0].manualStatus?.name,'Charm');
 assert.match(resolveMapAction(s,a).error,/Choose whether Charm/);
 const landed=resolveMapAction(s,{...a,statusOutcomes:{b1:'landed'}});assert.ok(landed.used,landed.error);
 assert.equal(landed.changes.find(x=>x.key==='b1').patch.status.charm.turns,3);
 assert.equal(Object.values(landed.changes.find(x=>x.key==='b1').patch.status).find(x=>x?.requiresStatus==='charm').delta,-15);
 const prev={...s,units:[s.units[0],{...s.units[1],status:{charm:{turns:2,source:'Other move'}}}]};
 const resisted=resolveMapAction(prev,{...a,statusOutcomes:{b1:'resisted'}});
 assert.ok(resisted.used,resisted.error);assert.equal(resisted.changes.find(x=>x.key==='b1'),undefined);
}
{
 const [s,m]=stage(abbott,'Mug');
 const r=resolveMapAction(s,{moveId:m.id,targetKey:'b1',hitOutcome:'miss'});
 assert.ok(r.used,r.error);assert.equal(r.changes.find(x=>x.key==='a1').patch.ap,40-m.battle.ap+10);
}
{
 for(const [y,rear] of [[2,true],[1,false]]){
   const [s,m]=stage(mustadio,'Sneak Attack',{y});
   assert.equal(m.battle.directRearCritical?.[0]?.amount,-30);
   // The archive command is range 1. Extend the fixture only to exercise the
   // shared rear check at the diagonal corner; do not change the actual move.
   if(!rear)s.units[0].report.moves=[{...m,targeting:{...m.targeting,range:{...m.targeting.range,shape:1,radius:2}}}];
   const res=resolveMapAction(s,{moveId:m.id,targetKey:'b1',hitOutcome:'hit'});
   assert.ok(res.used,res.error);assert.equal(Boolean(res.outcomes.find(x=>x.hit)?.critical),rear);
   const status=res.changes.find(x=>x.key==='b1').patch.status;
   assert.equal(status?.['map-stat:asl:down']?.delta,rear?-30:undefined);
 }
}
console.log('Steal Time, Shadowcast, Steal Heart status ownership, Mug on miss and direct-rear Sneak Attack pass.');
{
 const [s,m]=stage(rude,'Snipe Dagger');
 const r=resolveMapAction(s,{moveId:m.id,targetKey:'b1',hitOutcome:'hit',statusOutcomes:{b1:'landed'}});
 assert.ok(r.used,r.error);
 assert.equal(r.changes.find(x=>x.key==='b1').patch.status.confusion.turns,3);
 const basic=rude.mapMoves.find(x=>x.battle.normal),normal={...basic,battle:{...basic.battle,targetSide:'enemy'}},a={...s.units[0],report:{...s.units[0].report,moves:[normal]},status:{confusion:{turns:3}}};
 const ally=u('a2','a',1,1);
 const options=state=>battleActionOptions(state).find(x=>x.id===normal.id).targets.map(x=>x.key).sort();
 assert.deepEqual(options({...s,units:[a,s.units[1],ally]}),['a2','b1']);
 assert.deepEqual(options({...s,units:[{...a,status:{}},s.units[1],ally]}),['b1']);
}
console.log('Snipe Dagger applies Confusion; a Confused unit can target either side with its basic attack.');

{
 const [st,steal]=stage(rude,'Steal Heart',{status:{confusion:{turns:2},berserk:{turns:2}}});
 const grant=resolveMapAction(st,{moveId:steal.id,targetKey:'b1',statusOutcomes:{b1:'landed'}});
 const after=applyActionResult(st,grant).units[1];
 assert.equal(after.status.charm.turns,3);
 assert.equal(after.status.confusion,undefined,'new Charm replaces Confusion without removing Berserk');
 assert.equal(after.status.berserk.turns,2);
}
for(const ailment of ['charm','confusion']){
 const [st,move]=stage(abbott,'Mug',{status:{[ailment]:{turns:2},haste:{turns:2}}});
 const aim={moveId:move.id,targetKey:'b1',hitOutcome:'hit'};
 const landed=resolveMapAction(st,aim);
 assert.ok(landed.used,landed.error);
 assert.ok(landed.outcomes.find(x=>x.key==='b1'&&x.hit).damage>0);
 assert.equal(applyActionResult(st,landed).units[1].status[ailment],undefined);
 const miss=resolveMapAction(st,{...aim,hitOutcome:'miss'});
 assert.equal(applyActionResult(st,miss).units[1].status[ailment].turns,2);
 const shielded={...st,units:[st.units[0],{...st.units[1],status:{...st.units[1].status,barrier:{scope:'all',capacity:10000}}}]};
 const absorbed=resolveMapAction(shielded,aim);
 assert.ok(absorbed.used,absorbed.error);
 assert.equal(absorbed.outcomes.find(x=>x.key==='b1'&&x.hit).damage,0);
 assert.equal(applyActionResult(shielded,absorbed).units[1].status[ailment].turns,2);
}
console.log('Charm/Confusion: replacement, independent Berserk, positive damage clears, miss/full HP barrier preserves.');
