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


const id='SK_LW_SSA_M_3_DIAA';
const report=(await(await get('/party-formation?unit=UN_LW_P_DIAA&mode=4&view=damage-inputs&battle=map&coverage=components')).json()).attacker;
const move=report.mapMoves.find(m=>m.id===id);
assert.ok(move&&!move.battle.unsupported,JSON.stringify(move?.battle));
assert.deepEqual([move.battle.tp,move.battle.uses,move.battle.effectsFullyModeled],[26,2,false]);
assert.match(move.battle.unmodeledEffects.join(' '),/Four-hit Spikes/);
const terrain=Array.from({length:9},(_,i)=>({x:i%3,y:Math.floor(i/3),z:0}));
const striker={id:'fixture-hit',name:'Fixture Hit',mode:'physical',attackType:1,element:0,modifier:100,
  size:'area',hits:1,baseStat:'atk',formulaKnown:true,weights:[0,0,0],
  battle:{kind:'damage',targetSide:'enemy',cast:'instant',ap:0,tp:0,uses:5},targeting:{range:{shape:1,radius:1,height:1}}};
const enemy={key:'b',label:'b',side:'b',x:1,y:0,z:0,hp:4001,maxHp:4001,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:60,agi:100,move:3,jump:2,facing:'west',turns:0,status:{},
  report:{stats:{hp:4001,atk:500,brv:50},moves:[striker]}};
const caster={...enemy,key:'a',label:'a',side:'a',x:0,facing:'east',ct:100,
  report:{...report,stats:{...report.stats,hp:4001,aar:10},moves:report.mapMoves}};
const ally={...caster,key:'ally',label:'ally',x:0,y:1};
const mk=(a=caster,who='a', foes=enemy)=>({terrain,units:[a,ally,foes],activeKey:who,
 phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[],evocation:{a:0,b:0},tick:5});
const cmd={moveId:id,targetKey:'a'};
const spent=resolveMapAction(mk({...caster,tp:25}),cmd);
assert.equal(spent.used,false);assert.deepEqual(spent.changes,[]);
const already={...caster,status:{reraise:{source:'Another grant',rate:35,turns:2}}};
const held=resolveMapAction(mk(already),cmd);
assert.ok(held.used,held.error);
const still=applyActionResult(mk(already),held).units[0];
assert.deepEqual(still.status,already.status,'another source must not gain the linked resistance');
assert.equal(effectiveReport(still,mk(still)).stats.aar,10);
const board=mk(),out=resolveMapAction(board,cmd);
assert.ok(out.used,out.error);
const result=applyActionResult(board,out),[a,mate]=result.units;
assert.deepEqual([a.tp,a.uses[id],a.status.reraise.rate,a.status.reraise.turns],[74,1,50,undefined]);
assert.equal(a.status['map-spikes'],undefined);
assert.deepEqual(mate.status,{});
assert.equal(effectiveReport(a,result).stats.aar,25);
const aged=finishFacing({...result,activeKey:'a',phase:'facing',turnStartCt:100,statusTouched:[]},'east').units[0];
assert.equal(effectiveReport(aged,result).stats.aar,25,'linked lane is not a one-turn buff');
const shot=(u,move=striker,outcome='hit')=>{
 const res=resolveMapAction(mk(u,'b',{...enemy,report:{...enemy.report,moves:[move]}}),
   {moveId:move.id,targetKey:'a',hitOutcome:outcome});
 assert.ok(res.used,res.error);
 return res.changes.find(p=>p.key==='a')?.patch;
};
const lethal=shot({...a,hp:1});
assert.deepEqual([lethal.hp,lethal.status.reraise,lethal.status['map-spikes']],[2000,false,undefined]);
assert.equal(effectiveReport({...a,...lethal},result).stats.aar,10,'Area Res ends when Reraise is consumed');
const noReraise={...striker,id:'remove-reraise',size:'unit',removals:[{effect:'reraise',timing:'before',scope:'all'}]};
const prevented=shot({...a,hp:1},noReraise);
assert.equal(prevented.hp,0);assert.equal(Boolean(prevented.status.reraise),false);
assert.equal(prevented.status['map-spikes'],undefined);
const contested={...noReraise,id:'area-strip',size:'area'};
const denied=resolveMapAction(mk({...a,hp:1},'b',{...enemy,report:{...enemy.report,moves:[contested]}}),
 {moveId:contested.id,targetKey:'a',hitOutcome:'hit'});
assert.equal(denied.used,false);assert.match(denied.error,/Reraise-linked Area Attack Res/);assert.deepEqual(denied.changes,[]);
const miss=shot({...a,hp:1},striker,'miss');assert.equal(miss?.hp,undefined);
console.log("Reraise Force: costs, own grant and +15 conditional Area Res, conflicting grant preserved, lifespan, landed KO, Reraise removal, and withheld Spikes.");
