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
const id='SK_LW_LUCA_02_S_3';
const report=(await(await get('/party-formation?unit=UN_LW_P_LUCA_02&subjob=JB_LW_LUCA_02&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const move=report.mapMoves.find(m=>m.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle??report.mapMoves.map(m=>m.id)));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[22,3,false]);
assert.deepEqual(move.battle.effectsPlan.map(s=>[s.op,s.sourceType]),[['reduce-current-ct',4],['apply-timed',311],['apply-ailment',86]]);
const terrain=Array.from({length:72},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
terrain.find(t=>t.x===4&&t.y===3).z=2;
const u=(key,side,x,y,z=0,ct=81)=>({key,side,x,y,z,hp:4000,maxHp:4000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct,agi:120,move:3,jump:2,facing:'east',turns:0,status:{},report:{...report,
  stats:{...report.stats,fai:80,csl:0,aar:60},moves:report.mapMoves}});
const a=u('a','a',1,2,0,100),b=u('b','b',4,2),c=u('c','b',5,1,0,53),ally=u('ally','a',5,2),outside=u('outside','b',6,1),
  high=u('high','b',4,3,2),far=u('far','b',7,2);
const board={terrain,units:[a,b,c,ally,outside,high,far],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[
 {id:4,casterKey:'b',name:'First caster',dueTick:55},{id:5,casterKey:'c',name:'Second caster',dueTick:56}],
 statusTouched:[],evocation:{a:0,b:0},tick:5};
const cmd={moveId:id,targetKey:'b'},statusOutcomes={'b:sleep':'resisted','c:sleep':'landed'};
const preview=previewMapAction(board,cmd);
assert.deepEqual(preview.targets.map(t=>[t.key,t.manualStatuses.map(s=>[s.name,s.chance])]),[['b',[['Sleep',56]]],['c',[['Sleep',56]]]]);
assert.ok(preview.targets[0].buffEffects.some(s=>s==='CT 81 → 61'));
assert.ok(preview.targets[1].buffEffects.some(s=>s==='CT 53 → 40'));
const apply=(state,command)=>resolveMapAction(state,command);
for(const targetKey of ['a','ally','high','far'])assert.equal(apply(board,{...cmd,targetKey,statusOutcomes}).used,false);
const set=(key,patch)=>({...board,units:board.units.map(row=>row.key===key?{...row,...patch}:row)});
const denied=[apply(board,cmd),apply(set('a',{tp:21}),{...cmd,statusOutcomes}),
 apply(set('c',{status:{stop:{turns:12,clock:'ticks'}}}),{...cmd,statusOutcomes}),
 apply(set('c',{status:{sleep:{turns:1}}}),{...cmd,statusOutcomes})];
for(const r of denied){assert.equal(r.used,false);assert.deepEqual(r.changes,[]);}
assert.match(denied[2].error,/CT reduction during active Stop/);
assert.match(denied[3].error,/Refreshing active Sleep/);
const results=apply(board,{...cmd,statusOutcomes});
assert.ok(results.used,results.error);
const patch=key=>results.changes.find(x=>x.key===key)?.patch;
assert.deepEqual([patch('a').tp,patch('a').uses[id],patch('b').ct,patch('c').ct],[78,1,61,40]);
assert.equal(patch('b').status.sleep,undefined);
assert.deepEqual(patch('c').status.sleep,{turns:3,source:move.name});
for(const k of ['b','c']) assert.equal(patch(k).status['map-stat:aar:down'].delta,-50);
for(const k of ['ally','outside','high','far'])assert.equal(patch(k),undefined);
for(const k of ['a','b','c'])for(const attr of ['hp','ap','chains']){
 const original=board.units.find(row=>row.key===k)[attr];
 assert.deepEqual(patch(k)[attr]??original,original);
}
const after=applyActionResult(board,results);
assert.deepEqual(after.casting.map(x=>x.casterKey),['b']);
assert.equal(effectiveReport(after.units.find(x=>x.key==='c')).stats.aar,10);
let elapsed=after;
for(let left=2;left>=0;left--){
 elapsed=finishFacing({...elapsed,activeKey:'c',phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 const c=elapsed.units.find(x=>x.key==='c');
 assert.equal(c.status.sleep?.turns,left||undefined);
 assert.equal(c.status['map-stat:aar:down']?.turns,left||undefined);
}
console.log('Sleep Powder: enemy-only diamond, independent current CT and Area Res, per-target Sleep and cast interruption, three-turn expiry, overlap atomic.');
