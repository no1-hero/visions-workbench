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
const {resolveMapAction,previewMapAction,resolvePendingMapCast,effectiveReport}=await import(url((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1]))
 .replace("'./battle-calculators.js'",JSON.stringify(healing)).replace("'./damage-calc.map-parity-v4.js'",JSON.stringify(calc))));
const {createTurnState,applyActionResult,finishFacing,advanceBattle}=await import(url((await asset(build.match(/'\/(map-turn-engine\.v\d+\.js)'/)[1]))
 .replace("'./turn-calculator.js'",JSON.stringify(turns))));
const report=async id=>(await (await get('/party-formation?'+new URLSearchParams({
  unit:id,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [orlandeau,celes]=await Promise.all(['UN_FFT_P_ORND','UN_FF6_P_CLES'].map(report));
const id='SK_FFT_ORND_S_3', key='map-stat:max-hp:down';
const skill=orlandeau.mapMoves.find(row=>row.id===id);
assert.ok(skill, 'Orlandeau’s selected job has Crush Helm');
assert.ok(skill.battle.effectsFullyModeled);
const down=skill.battle.postHitPowerDebuffs.find(row=>row.key==='max-hp');
assert.deepEqual([down.sourceId,down.sourceType,down.sourceCalc,down.amount,down.turns],['BUFF_FFT_ORND_S_3',1,2,-25,3]);
const terrain=Array.from({length:36},(_,i)=>({x:i%6,y:Math.floor(i/6),z:0}));
const make=(key,side,x,r)=>({key,side,x,y:1,hp:5000,maxHp:5000,ap:100,maxAp:100,tp:100,maxTp:100,
  ct:100,agi:60,move:3,jump:2,facing:'east',report:{...r,moves:r.mapMoves}});
const start=(target={})=>({...createTurnState({terrain,units:[make('a','a',1,orlandeau),{...make('b','b',2,celes),...target}]}),
  phase:'action',activeKey:'a',turnStartCt:100});
const cmd={moveId:id,targetKey:'b',hitOutcome:'hit'};
const apply=(s,c=cmd)=>{const result=resolveMapAction(s,c);assert.ok(result.used,result.error);
  return [applyActionResult(s,result),result];};
const b=s=>s.units[1];
const miss=apply(start(),{...cmd,hitOutcome:'miss'})[0];
assert.equal(b(miss).maxHp,5000);
assert.equal(b(miss).status[key],undefined);
assert.equal(resolveMapAction(start({x:5}),cmd).used,false);
const damage=apply(start())[1].outcomes.find(o=>o.key==='b'&&o.hit).damage;
assert.ok(damage>0&&damage<=2600,'fixture needs a nonlethal hit that leaves 2400 on a 5000 cap: '+damage);
const seed=start({hp:2400+damage});
const [reduced,hit]=apply(seed);
assert.equal(hit.outcomes.find(o=>o.hit).damage,damage,'cap loss is not part of attack damage');
assert.equal(previewMapAction(seed,cmd).targets.find(t=>t.key==='b').endingHp,1800);
assert.equal(reduced.units[0].ap,78);
assert.equal(reduced.units[0].uses[id],1);
assert.deepEqual([b(reduced).hp,b(reduced).maxHp,b(reduced).status[key].turns],[1800,3750,3]);
const {snapshotStudyState,restoreStudyState}=await import(url(await readFile('worker/map-turn-study.js')));
const restored=restoreStudyState(seed,snapshotStudyState(reduced));
assert.deepEqual([b(restored).hp,b(restored).maxHp],[1800,3750]);
const [repeat,repeatHit]=apply({...reduced,phase:'action',acted:false,units:[reduced.units[0],{...b(reduced),hp:3750,chains:null}]});
assert.equal(b(repeat).maxHp,3750);
assert.equal(b(repeat).hp,Math.max(0,3750-repeatHit.outcomes.find(o=>o.hit).damage));
assert.equal(b(repeat).status[key]?.turns,3);
const [ko]=apply(start({hp:1}));
assert.equal(b(ko).hp,0);assert.equal(b(ko).status[key],undefined);assert.equal(b(ko).maxHp,5000);
const celesBlade=celes.mapMoves.find(row=>row.name==='Cleansing Blade');
assert.ok(celesBlade);
const cleanse=apply({...reduced,phase:'action',acted:false,activeKey:'b'},{moveId:celesBlade.id,targetKey:'a',hitOutcome:'miss'})[0];
assert.deepEqual([b(cleanse).hp,b(cleanse).maxHp,b(cleanse).status[key]],[1800,5000,undefined]);
const reraise=apply(start({hp:1,status:{reraise:{rate:25}}}))[0];
assert.deepEqual([b(reraise).hp,b(reraise).maxHp,b(reraise).status[key]],[1250,5000,undefined]);
let clock=finishFacing(reduced,'east');
for(let i=1;i<=3;i++){
  const turn=advanceBattle({...clock,units:clock.units.map(row=>({...row,ct:row.key==='b'?100:0,lastTick:null}))});
  assert.equal(turn.activeKey,'b');
  assert.equal(b(turn).maxHp,3750);
  clock=finishFacing({...turn,phase:'facing'},'west');
  assert.deepEqual([b(clock).hp,b(clock).maxHp],[1800,i<3?3750:5000]);
}
const resistReport={...celes,stats:{...celes.stats,'debuff-res':30}};
const resist=start({hp:2400+damage,report:{...resistReport,moves:celes.mapMoves}});
const roll='b:stat-down:after:'+down.sourceId;
const untouched=apply(resist,{...cmd,statusOutcomes:{[roll]:'resisted'}})[0];
assert.deepEqual([b(untouched).hp,b(untouched).maxHp],[2400,5000]);
assert.equal(b(apply(resist,{...cmd,statusOutcomes:{[roll]:'landed'}})[0]).maxHp,3750);
console.log('Crush Helm: exact archive link, on-hit/resisted/miss, legality, one AP/use payment, HP ratio on impact, absolute HP on expiry/cleanse, repeat and KO/Reraise.');

const combined=apply(start({
  hp:5000,maxHp:6000,status:{'map-max-hp':{name:'Max HP Up',amount:1000,turns:2,source:'Iron Body Stance'}}
}))[0];
assert.equal(b(combined).maxHp,4750,'both standing contributions use base Max HP');
let overlap=finishFacing(combined,'east');
for(let i=1;i<=3;i++){
 const turn=advanceBattle({...overlap,units:overlap.units.map(u=>({...u,ct:u.key==='b'?100:0,lastTick:null}))});
 overlap=finishFacing({...turn,phase:'facing'},'west');
 assert.equal(b(overlap).maxHp,[4750,3750,5000][i-1]);
 assert.equal(b(overlap).hp,b(combined).hp);
}
