import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const file=await readFile('dist/server/index.js','utf8');
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const href=s=>JSON.stringify(data(s));
const {default:worker}=await import(data(file));
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=(u)=>worker.fetch(new Request('https://workshop.test'+u),{DB});
const asset=async p=>{const r=await get(p);assert.ok(r.ok,p+' '+r.status);return r.text();};
const core=await asset('/damage-calc.forecast-assumptions-v1.js');
const engine=await import(data(core));
const inputs=href(await asset('/calculator-inputs.js'));
const healing=href((await asset('/battle-calculators.js')).replace("'./calculator-inputs.js'",inputs));
const turns=href((await asset('/turn-calculator.js')).replace("'./calculator-inputs.js'",inputs));
const lab=await import(data((await asset('/formation-matchup.js')).replace("'/turn-calculator.js'",turns).replace("'/damage-calc.forecast-assumptions-v1.js'",href(core)).replace("'/matchup-map-handoff.v1.js'",href(await asset('/matchup-map-handoff.v1.js')))));
const build=await readFile('worker/build.mjs','utf8');
const map=await import(data((await asset(build.match(/'\/(map-turn-actions\.v\d+\.js)'/)[1].replace(/^/,'/'))).replace("'./battle-calculators.js'",healing).replace("'./damage-calc.map-parity-v4.js'",href(core))));
const getU=async id=>(await(await get('/party-formation?'+new URLSearchParams({unit:id,mode:4,view:'damage-inputs',battle:'map'}))).json()).attacker;
const [rawA,rawD]=await Promise.all(['UN_FMAM_P_BRDL','UN_LW_P_ELDE'].map(getU));
const d={...rawD,stats:{...rawD.stats,pdr:0,'physical-dr':0,'physical-wide':0}};
const opts={hit:100,defenses:true,facing:'front',panelDistance:2};
const terrain=Array.from({length:49},(_,i)=>({x:i%7,y:Math.floor(i/7),z:0}));
const unit=(r,key,side,x)=>({key,side,x,y:2,z:0,hp:100000,maxHp:100000,ap:100,maxAp:100,tp:100,maxTp:100,ct:100,agi:80,move:3,jump:2,facing:'east',status:{},report:{...r,moves:r.mapMoves}});
const near={kind:'distance',direction:'near',lane:'physical',start:3,full:2,rate:12};
const wide={kind:'wide',lane:'physical',value:24};
const ordinary={kind:'stat',stats:['pdr'],value:24};
const labTarget=(setup)=>({...d,kit:{defender:{synthetic:[{rows:setup?[{setup}]:[]}]}}});
const mapCall=(a,move,setup)=>{
  const attacker=unit(a,'a','a',1);
  const target=unit({...d,stats:{...d.stats,'physical-wide':setup?.kind==='wide'?setup.value:0,
    'physical-dr':setup?.kind==='stat'?setup.value:0}},'b','b',3);
  if(setup?.kind==='distance')target.status['map-distance-dr:physical']={turns:2,rule:setup};
  const state={terrain,units:[attacker,target],activeKey:'a',phase:'action',sides:['a','b'],log:[],casting:[],statusTouched:[]};
  const cmd={moveId:move.id,targetKey:'b',targetKeys:['b'],tile:{x:3,y:2},hitOutcome:'hit',statusOutcomes:{b:'resisted'}};
  const preview=map.previewMapAction(state,cmd),run=map.resolveMapAction(state,cmd);
  const damage=preview.targets?.find(r=>r.key==='b')?.damage;
  assert.ok(Number.isFinite(damage),preview.error||run.error);
  assert.equal(damage,run.outcomes?.filter(r=>r.key==='b'&&r.damage>0).reduce((n,r)=>n+r.damage,0));
  return damage;
};
const table=[];
for(const [name,guard,key] of [['Calculated Rend',wide,'physicalWideGuard'],['Assault Blade',near,'physicalDistanceGuard']]){
  const move=rawA.moves.find(v=>v.name===name),mapMove=rawA.mapMoves.find(v=>v.name===name);
  for(const pen of [0,30,100]){
    const a={...rawA,stats:{...rawA.stats,'physical-dr-pen':pen,'magic-dr-pen':100}};
    const reference=lab.matchupMove(a,labTarget(null),move,opts);
    const basic=lab.matchupMove(a,labTarget(ordinary),move,opts);
    const projected=lab.matchupMove(a,labTarget(guard),move,opts);
    const calc=engine.calculateWorkshopDamage({...reference.input,[key]:24}).total;
    assert.equal(calc,projected.damage,name+' Calculator/Lab parity');
    const neutral=mapCall(a,mapMove,null),mapOrdinary=mapCall(a,mapMove,ordinary),mapGuard=mapCall(a,mapMove,guard);
    assert.equal(pen===100,projected.damage===reference.damage);
    assert.equal(pen===100,mapGuard===neutral);
    assert.ok(Math.abs(basic.damage-projected.damage)<=1,'Preserve floor ordering but use same mitigation');
    assert.ok(Math.abs(mapOrdinary-mapGuard)<=1,'Preserve Map floor ordering but use same mitigation');
    assert.equal(engine.damageContextGuards(projected.input)[key==='physicalWideGuard'?'wide':'distance'].effectiveTyped,[24,17,0][[0,30,100].indexOf(pen)]);
    if(guard===near&&pen===0){
      const unknown=lab.matchupMove(a,labTarget(guard),move,{...opts,panelDistance:null});
      const outside=lab.matchupMove(a,labTarget(guard),move,{...opts,panelDistance:4});
      assert.equal(unknown.damage,reference.damage);
      assert.ok(unknown.assumptions.includes('Set panel distance to include distance-based DR.'));
      assert.equal(outside.damage,reference.damage);
      assert.ok(!outside.assumptions.includes('Set panel distance to include distance-based DR.'));
      assert.equal(mapCall(a,mapMove,wide),neutral,'Single-target attack does not trigger Wideguard');
    }
    table.push([name,pen,projected.damage,mapGuard]);
  }
}
const control={base:1000,modifier:100,mode:'physical',brave:50,damageReductionPen:100,
  physicalWideGuard:24,physicalDistanceGuard:24};
assert.equal(engine.calculateWorkshopDamage(control).total,1000);
assert.equal(engine.calculateWorkshopDamage({...control,damageReductionPen:0,magicDrPen:100}).total,577,'Magic piercing does not bypass physical guards');
assert.equal(engine.calculateWorkshopDamage({...control,physicalWideGuard:0,physicalDistanceGuard:0,wideguard:24}).total,760,'Generic guard retains its separate multiplier');
assert.equal(engine.calculateWorkshopDamage({...control,physicalWideGuard:0,physicalDistanceGuard:0,mode:'magical',faith:100,wideguard:24}).total,760,'Magic Wideguard piercing behavior unchanged');
assert.equal(engine.calculateWorkshopDamage({...control,size:24}).total,760,'Area/Unit Attack Resistance does not use DR piercing');
assert.equal(engine.calculateWorkshopDamage({...control,wideguard:12}).total,880,'Generic stronger remaining guard survives physical piercing');
const baseline={...control,damageReductionPen:30};
assert.equal(engine.battleAdjustmentComparison(baseline).baseline,1000,'before/after removes typed guard sources too');
assert.ok(engine.biggestDamageFactors(baseline,null,engine.calculateWorkshopDamage(baseline).total).some(x=>x.name==='Distance-based reduction'));
const page=await asset('/matchup-lab');
assert.match(page,/name="panelDistance"/);
console.log(JSON.stringify(table));
console.log('Physical typed Wideguard and proximity: three surfaces, 0/30/100 piercing; generic, magic, single-target, missing-distance and Area Res controls.');
