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
const {finishFacing,applyActionResult,advanceBattle,effectiveAgi}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const id='SK_FFX2_RIKK_S_4';
const report=(await(await get('/party-formation?unit=UN_FFX2_P_RIKK&subjob=JB_FFX2_RIKK&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const move=report.mapMoves.find(m=>m.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle??report.mapMoves.map(m=>m.id)));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled,move.battle.multiTargetVerified,move.targeting.maxTargets],[20,3,false,true,2]);
assert.deepEqual(move.battle.manualStatus,{key:'stop',name:'Stop',turns:30,clock:'ticks'});
const terrain=Array.from({length:56},(_,i)=>({x:i%8,y:Math.floor(i/8),z:0}));
terrain.find(t=>t.x===2&&t.y===1).z=2;
const u=(key,side,x,y,z=0,extra={})=>({key,label:key,side,x,y,z,hp:4000,maxHp:4000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:key==='a'?100:81,agi:120,move:3,jump:2,facing:'east',turns:0,status:{},
 report:{...report,stats:{...report.stats,fai:80,cst:0},moves:report.mapMoves},...extra});
const a=u('a','a',1,2),b=u('b','b',3,2),c=u('c','a',2,4),between=u('between','b',2,2),near=u('near','b',3,1),
 far=u('far','b',6,2),higher=u('higher','b',2,1,2),ko=u('ko','b',2,3,0,{hp:0});
const board={terrain,units:[a,b,c,between,near,far,higher,ko],activeKey:'a',phase:'action',sides:['a','b'],log:[],
 casting:[{id:8,casterKey:'b',name:'Enemy spell',dueTick:55},{id:9,casterKey:'c',name:'Allied spell',dueTick:55}],
 statusTouched:[],evocation:{a:0,b:0},tick:8};
const cmd={moveId:id,targetKeys:['b','c']},statusOutcomes={'b:stop':'landed','c:stop':'resisted'};
const preview=previewMapAction(board,cmd);
assert.deepEqual(preview.targets.map(t=>[t.key,t.manualStatuses.map(s=>[s.name,s.chance,s.clock])]),[['b',[['Stop',40,'ticks']]],['c',[['Stop',40,'ticks']]]]);
const apply=(s,e)=>resolveMapAction(s,e);
for(const targetKeys of [[],['b','b'],['b','c','near'],['b','a'],['b','far'],['b','higher'],['b','ko']]){
 const bad=apply(board,{...cmd,targetKeys,statusOutcomes});assert.equal(bad.used,false,targetKeys.join(','));assert.deepEqual(bad.changes,[]);
}
const never=apply(board,cmd);assert.equal(never.used,false);assert.deepEqual(never.changes,[]);
const put=(key,patch)=>({...board,units:board.units.map(row=>row.key===key?{...row,...patch}:row)});
const spent=apply(put('a',{uses:{[id]:3}}),{...cmd,statusOutcomes});assert.equal(spent.used,false);assert.deepEqual(spent.changes,[]);
const prior=apply(put('b',{status:{stop:{turns:14,clock:'ticks'}}}),{...cmd,statusOutcomes});
assert.equal(prior.used,false);assert.match(prior.error,/Refreshing active Stop/);assert.deepEqual(prior.changes,[]);
const immuneB={...b,report:{...b.report,stats:{...b.report.stats,cst:100}}};
const immune=put('b',immuneB);
assert.equal(previewMapAction(immune,cmd).targets[0].manualStatus.chance,0);
assert.equal(apply(immune,{...cmd,statusOutcomes}).used,false);
const single=apply(board,{...cmd,targetKeys:['c'],statusOutcomes:{'c:stop':'landed'}});
assert.ok(single.used,single.error);
const result=apply(board,{...cmd,statusOutcomes});assert.ok(result.used,result.error);
const after=applyActionResult(board,result), f=k=>after.units.find(x=>x.key===k);
assert.deepEqual([f('a').tp,f('a').uses[id],f('b').ct,f('c').ct],[80,1,81,81]);
assert.deepEqual(f('b').status.stop,{turns:30,clock:'ticks',source:move.name});
for(const k of ['a','c','between','near','far','higher','ko'])assert.equal(f(k).status.stop,undefined);
assert.deepEqual(after.casting.map(r=>r.casterKey),['c']);
const next=advanceBattle({...after,phase:'advance',activeKey:null,casting:[],units:[{...f('a'),agi:10,ct:0},f('b')]});
assert.deepEqual([next.tick,next.activeKey,next.units.find(x=>x.key==='b').status.stop],[40,'b',undefined]);
console.log('Borrowed Time: up to two independent units, per-target Stop and cast interruption, floor-free 30-tick expiry, once-only cost, and no implied line or splash.');
