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

const id='SK_FF15_GLDS_M_3';
const report=(await (await get('/party-formation?unit=UN_FF15_P_GLDS&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const move=report.mapMoves.find(m=>m.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[36,3,false]);
assert.ok(move.battle.unmodeledEffects.some(s=>s.includes('Debuff Res')));
assert.ok(move.battle.unmodeledEffects.some(s=>s.includes('seal timing')));
const terrain=Array.from({length:63},(_,i)=>({x:i%9,y:Math.floor(i/9),z:0}));
for(const [x,y] of [[3,2],[4,4]])terrain.find(t=>t.x===x&&t.y===y).z=2;
const units=[['a','a',1,3],['old','a',1,2],['near','a',5,3],['diag','a',5,4],['height','a',4,4,2],['foe','b',4,2]]
 .map(([key,side,x,y,z=0])=>({key,label:key,side,x,y,z,hp:4000,maxHp:4000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:key==='a'?100:60,agi:120,move:3,jump:2,facing:'east',turns:0,status:{},
  report:{...report,stats:{...report.stats,def:11,mnd:12},moves:report.mapMoves}}));
const board={terrain,units,activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[],evocation:{a:0,b:0},tick:5};
const cmd={moveId:id,tile:{x:4,y:3}};
for(const tile of [{x:5,y:3},{x:3,y:2},{x:8,y:5}]){
 const out=resolveMapAction(board,{...cmd,tile});assert.equal(out.used,false);assert.deepEqual(out.changes,[]);
}
function withStatus(status){return {...board,units:units.map(u=>u.key==='a'?{...u,status}:u)};}
for(const barrier of [{scope:'magical',reduction:30,hits:2},{scope:'all',reduction:50,hits:1}]){
 const out=resolveMapAction(withStatus({barrier}),cmd);
 assert.equal(out.used,false);assert.match(out.error,/Replacing an active/);assert.deepEqual(out.changes,[]);
}
const stronger=resolveMapAction(withStatus({barrier:{scope:'all',reduction:75,hits:2}}),cmd);
assert.ok(stronger.used,stronger.error);
assert.deepEqual(applyActionResult(withStatus({barrier:{scope:'all',reduction:75,hits:2}}),stronger).units[0].status.barrier,
 {scope:'all',reduction:75,hits:2});
assert.deepEqual(previewMapAction(board,cmd).targets.map(t=>t.key).sort(),['a','near']);
const out=resolveMapAction(board,cmd);assert.ok(out.used,out.error);
assert.deepEqual([out.relocation.x,out.relocation.y,out.relocation.z],[4,3,0]);
const result=applyActionResult(board,out),f=k=>result.units.find(u=>u.key===k);
assert.deepEqual([f('a').tp,f('a').uses[id]],[64,1]);
assert.deepEqual(f('a').status.barrier,{scope:'all',hits:4,reduction:50});
assert.deepEqual([f('a').status.protect.rate,f('a').status.protect.turns,f('a').status.reraise.rate,f('a').status.reraise.turns],[25,3,25,3]);
for(const [k,amount] of Object.entries({def:20,mnd:20,'physical-wide':20,'magical-wide':20})){
 assert.deepEqual([f('near').status['map-stat:'+k].delta,f('near').status['map-stat:'+k].turns],[amount,3]);
 assert.equal(f('a').status['map-stat:'+k],undefined);
}
assert.equal(effectiveReport(f('near'),result).stats.def,31);
assert.equal(effectiveReport(f('near'),result).stats.mnd,32);
for(const k of ['barrier','protect','reraise','map-on-hit-seal:barrier','map-stat:def-debuff-res','map-stat:mnd-debuff-res'])assert.equal(f('near').status[k],undefined);
assert.equal(f('a').status['map-on-hit-seal:barrier'],undefined);
for(const k of ['old','diag','height','foe'])assert.deepEqual(f(k).status,{});
let t=result;
for(let i=1;i<=3;i++){
 for(const key of ['a','near'])t=finishFacing({...t,activeKey:key,phase:'facing',turnStartCt:100,statusTouched:[]},'east');
 const status=k=>t.units.find(u=>u.key===k).status;
 for(const k of ['protect','reraise'])assert.equal(status('a')[k]?.turns,Math.max(0,3-i)||undefined);
 for(const k of ['def','mnd','physical-wide','magical-wide'])assert.equal(status('near')['map-stat:'+k]?.turns,Math.max(0,3-i)||undefined);
 assert.equal(status('a').barrier.hits,4,'turns do not spend a hit-limited barrier');
}
const solo=resolveMapAction({...board,units:units.filter(u=>u.key==='a'||u.key==='foe')},cmd);
assert.ok(solo.used,solo.error);
console.log("Defender's Dawn: legal landing, exact recipient masks, timed caster and ally defense, stronger barrier and held overlaps.");
// Replay isolated damage packets against the actual granted state. A
// single-target command must ignore either wider-area lane.
const foe=f('foe'), near=f('near');
function damageAgainst(target,mode,size){
 const strike={id:'fixture-hit',name:'Fixture Hit',mode,attackType:mode==='physical'?1:5,element:0,modifier:100,
  size,hits:1,baseStat:mode==='physical'?'atk':'mag',formulaKnown:true,weights:[0,0,0],
  battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:5},targeting:{range:{shape:1,radius:2,height:1}}};
 const enemy={...foe,x:target.x-1,y:target.y,report:{stats:{hp:4000,atk:400,mag:400,brv:50,fai:50},moves:[strike]}};
 const state={...board,activeKey:'foe',units:[enemy,target]};
 const res=resolveMapAction(state,{moveId:strike.id,targetKey:target.key,hitOutcome:'hit'});
 assert.ok(res.used,res.error);
 return res.changes.find(p=>p.key===target.key).patch;
}
const wipe=(target,...keys)=>({...target,status:Object.fromEntries(Object.entries(target.status).filter(([k])=>!keys.includes(k)))});
for(const mode of ['physical','magical']){
 const unprotected=wipe(near,'map-stat:'+mode+'-wide');
 const area=near.hp-damageAgainst(near,mode,'area').hp, base=near.hp-damageAgainst(unprotected,mode,'area').hp;
 assert.ok(base>0&&Math.abs(area-.8*base)<2,[mode,area,base]);
 assert.equal(damageAgainst(near,mode,'unit').hp,damageAgainst(unprotected,mode,'unit').hp);
}
const focused={...f('a'),hp:1};
const recovered=damageAgainst(focused,'physical','unit');
assert.deepEqual([recovered.hp,recovered.status.reraise],[1000,false]);
console.log('Both wider-area lanes reduce area damage only; a lethal strike consumes the actual grant and restores 25% max HP.');
