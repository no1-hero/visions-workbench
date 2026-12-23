import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const worker=(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
  const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});assert.equal(r.status,200,path);return r;
}
const asset=async path=>(await get('/'+path)).text();
const build=await readFile('worker/build.mjs','utf8');
const calc=mod(await asset('damage-calc.map-parity-v4.js'));
const inputs=mod(await asset('calculator-inputs.js'));
const hp=mod((await asset('battle-calculators.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {prepareMapCast,resolvePendingMapCast,previewPendingMapCast}=await import(mod((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
  .replace("'./battle-calculators.js'",JSON.stringify(hp)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const turn=mod((await asset('turn-calculator.js')).replace("'./calculator-inputs.js'",JSON.stringify(inputs)));
const {createTurnState,advanceBattle,beginMapCast,finishFacing,finishMapCast,moveActiveUnit}=await import(mod((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
  .replace("'./turn-calculator.js'",JSON.stringify(turn))));
const source=(await (await get('/party-formation?unit=UN_LW_P_FINA_01&mode=4&view=damage-inputs&battle=map')).json()).attacker;
const dystopia=source.mapMoves.find(row=>row.id==='SK_LW_FINA_01_M_3');
assert.ok(dystopia?.battle.manualAilments?.find(row=>row.key==='stop'),'Dystopia compiles its actual 30-tick Stop payload');
assert.match(dystopia.battle.unmodeledEffects.join(' '),/Stop reapplication/);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const body=(key,side,x,report,extra={})=>({key,side,x,y:2,hp:200000,maxHp:200000,mp:100,ap:100,tp:100,maxAp:100,maxTp:100,ct:0,agi:10,move:3,jump:2,report,...extra});
const make=(extra={})=>{
 const stats={hp:200000,def:0,mnd:0,brv:97,fai:97,dex:150,luk:150,hit:0,avd:0,cst:0};
 const start=createTurnState({terrain,units:[body('a1','a',2,{...source,stats:{...source.stats,fai:97},moves:[dystopia]},{ct:100}),body('b1','b',3,{stats,moves:[]},extra)]});
 const active=moveActiveUnit(advanceBattle(start),null);
 const queued=prepareMapCast(active,{moveId:dystopia.id,targetKey:'b1'});
 assert.ok(queued.used,queued.error);
 const spent=beginMapCast(active,queued);
 assert.equal(spent.units[0].uses[dystopia.id],1);
 assert.equal(spent.units[0].ap,100-dystopia.battle.ap);
 const faced=finishFacing(spent,'east');
 return advanceBattle({...faced,casting:[...faced.casting,{id:99,casterKey:'b1',name:'Enemy spell',dueTick:40}]});
};
const ready=make();
assert.equal(ready.phase,'cast');
const cast=ready.casting[0];
const row=previewPendingMapCast(ready,cast).targets.find(row=>row.key==='b1');
assert.equal(row.manualStatus.clock,'ticks');
assert.equal(row.manualStatus.turns,30);
assert.ok(row.manualStatus.chance>0,JSON.stringify(row.manualStatus));
const resolve=(state,outcome,stop)=>resolvePendingMapCast(state,state.casting[0],{hitOutcome:outcome,statusOutcomes:{b1:stop}});
const landed=resolve(ready,'hit','landed');assert.ok(landed.used,landed.error);
const stopped=finishMapCast(ready,landed);
assert.deepEqual(stopped.units[1].status.stop,{turns:30,clock:'ticks',source:'Dystopia'});
assert.equal(stopped.units[1].ct,ready.units[1].ct);
assert.notEqual(stopped.units[1].hp,ready.units[1].hp);
assert.deepEqual(stopped.casting,[]);
assert.ok(stopped.log.some(x=>x.includes('Enemy spell canceled by Stop')));
for(const [outcome,choice] of [['miss','landed'],['hit','resisted']]){
 const board=outcome==='miss'?{...ready,casting:[cast]}:ready;
 const result=resolve(board,outcome,choice);
 assert.ok(result.used,result.error);
 const next=finishMapCast(board,result);
 assert.equal(next.units[1].status.stop,undefined);
 assert.equal(next.casting[0]?.name,outcome==='hit'?'Enemy spell':undefined);
}
const immune=make({status:{'map-immunity:cst':{name:'Stop immunity',turns:3}}});
assert.equal(previewPendingMapCast(immune,immune.casting[0]).targets[0].manualStatus.chance,0);
assert.equal(resolve(immune,'hit','landed').used,false);
const already={...ready,units:[ready.units[0],{...ready.units[1],status:{stop:{turns:12,clock:'ticks'}}}]};
const refresh=resolve(already,'hit','landed');
assert.equal(refresh.used,false);assert.match(refresh.error,/Refreshing active Stop/);
assert.deepEqual(refresh.changes,[]);
assert.equal(already.units[1].status.stop.turns,12);
console.log('Dark Fina Dystopia: archived clock payload, cast reservation and interruption, land/resist/miss/immune, and unverified refresh refusal.');
