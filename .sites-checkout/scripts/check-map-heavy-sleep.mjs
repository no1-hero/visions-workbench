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
const find=async unit=>(await(await get('/party-formation?'+new URLSearchParams({unit,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const report=(await(await get('/party-formation?unit=UN_LW_P_MORE_02&subjob=JB_LW_MORE_02&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const id='SK_LW_MORE_02_S_3', move=report.mapMoves.find(m=>m.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[20,3,false]);
const terrain=Array.from({length:26},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
terrain.find(t=>t.x===4&&t.y===0).z=2;
const unit=(key,side,x,y=1,z=0,status={})=>({key,side,x,y,z,hp:4000,maxHp:4000,ap:100,maxAp:100,tp:100,maxTp:100,
 ct:key==='a'?100:81,agi:120,move:3,jump:2,facing:'east',turns:0,status,report:{...report,
   stats:{...report.stats,fai:80,csl:0,cst:0},basicStats:{spd:90},moves:report.mapMoves}});
const a=unit('a','a',1), b=unit('b','b',4), c=unit('c','a',5), d=unit('d','b',6), high=unit('high','b',4,0,2);
const board={terrain,units:[a,b,c,d,high],activeKey:'a',phase:'action',sides:['a','b'],log:[],
 casting:[{id:4,casterKey:'b',name:'Enemy cast',dueTick:55},{id:5,casterKey:'c',name:'Ally cast',dueTick:56}],statusTouched:[],evocation:{a:0,b:0},tick:5};
const cmd={moveId:id,targetKey:'b'};
const select=(b1,b2,c1,c2)=>({'b:sleep':b1,'b:stop':b2,'c:sleep':c1,'c:stop':c2});
const normal=select('resisted','landed','landed','resisted');
const preview=previewMapAction(board,cmd);
assert.deepEqual(preview.targets.map(x=>[x.key,x.manualStatuses.map(s=>[s.name,s.chance])]),
 [['b',[['Sleep',40],['Stop',40]]],['c',[['Sleep',40],['Stop',40]]]]);
assert.ok(preview.targets.every(r=>r.buffEffects.some(name=>name.includes('AGI -18'))));
for(const key of ['a','d','high'])assert.equal(resolveMapAction(board,{...cmd,targetKey:key,statusOutcomes:normal}).used,false);
assert.equal(resolveMapAction(board,cmd).used,false);
const held=resolveMapAction(board,{...cmd,statusOutcomes:select('landed','landed','resisted','resisted')});
assert.equal(held.used,false);
assert.match(held.error,/overlapping Sleep and Stop/);
assert.deepEqual(held.changes,[]);
for(const status of [{sleep:{turns:1}},{stop:{turns:29,clock:'ticks'}}]){
 const overlap=resolveMapAction({...board,units:board.units.map(x=>x.key==='b'?{...x,status}:x)},
  {...cmd,statusOutcomes:normal});
 assert.equal(overlap.used,false);
 assert.match(overlap.error,/overlapping Sleep and Stop/);
 assert.deepEqual(overlap.changes,[]);
}
const bothMiss=resolveMapAction(board,{...cmd,statusOutcomes:select('resisted','resisted','resisted','resisted')});
assert.ok(bothMiss.used,bothMiss.error);
const patch=(r,key)=>r.changes.find(x=>x.key===key)?.patch;
assert.equal(patch(bothMiss,'b').status['map-stat:spd:down'].delta,-18);
assert.equal(patch(bothMiss,'b').status.stop,undefined);
assert.equal(patch(bothMiss,'c').status.sleep,undefined);
const used=resolveMapAction(board,{...cmd,statusOutcomes:normal});
assert.ok(used.used,used.error);
assert.deepEqual([patch(used,'a').tp,patch(used,'a').uses[id]],[80,1]);
assert.equal(patch(used,'b').ct,undefined);
assert.deepEqual(patch(used,'b').status.stop,{turns:30,clock:'ticks',source:move.name});
assert.deepEqual(patch(used,'c').status.sleep,{turns:3,source:move.name});
for(const k of ['d','high'])assert.equal(patch(used,k),undefined);
const after=applyActionResult(board,used), afterUnit=k=>after.units.find(u=>u.key===k);
assert.deepEqual(after.casting,[]);
assert.equal(afterUnit('b').ct,81);
assert.equal(effectiveAgi(afterUnit('b')),102);
let elapsed=after;
for(let t=2;t>=0;t--){
 elapsed=finishFacing({...elapsed,activeKey:'c',phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 assert.equal(elapsed.units.find(u=>u.key==='c').status.sleep?.turns,t||undefined);
}
const next=advanceBattle({...after,phase:'advance',activeKey:null,
 units:after.units.filter(u=>u.key==='a'||u.key==='b').map(u=>u.key==='a'?{...u,agi:10,ct:0}:u)});
assert.equal(next.activeKey,'b');
assert.equal(next.tick,37,'Stop pauses CT for 30 ticks, then AGI 102 takes two ticks to reach 100 CT from 81');
console.log('Heavy Sleep: independent area rolls and AGI reduction, per-unit 3-turn Sleep and 30-tick Stop, existing cast interruptions, and overlap held without changes.');
