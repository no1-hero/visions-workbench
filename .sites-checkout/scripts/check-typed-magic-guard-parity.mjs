import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const href=s=>JSON.stringify(data(s));
const {default:worker}=await import(data(await readFile('dist/server/index.js','utf8')));
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const asset=async path=>{const r=await get(path);assert.ok(r.ok,path);return r.text();};
const core=await asset('/damage-calc.forecast-assumptions-v1.js');
const engine=await import(data(core));
const inputs=href(await asset('/calculator-inputs.js'));
const turns=href((await asset('/turn-calculator.js')).replace("'./calculator-inputs.js'",inputs));
const lab=await import(data((await asset('/formation-matchup.js')).replace("'/turn-calculator.js'",turns).replace("'/damage-calc.forecast-assumptions-v1.js'",href(core)).replace("'/matchup-map-handoff.v1.js'",href(await asset('/matchup-map-handoff.v1.js')))));
const control={base:1000,modifier:100,mode:'magical',faith:100,magicWideGuard:24,magicDistanceGuard:24};
for(const [pen,rate] of [[0,24],[30,17],[100,0]]){
  const i={...control,damageReductionPen:pen};const g=engine.damageContextGuards(i);
  assert.equal(g.wide.effective,rate);assert.equal(g.distance.effective,rate);
  if(pen<100)assert.equal(engine.battleAdjustmentComparison(i).baseline,1000);
  assert.equal(engine.calculateWorkshopDamage({...i,physicalWideGuard:99,physicalDistanceGuard:99}).total,engine.calculateWorkshopDamage(i).total);
}
assert.equal(engine.calculateWorkshopDamage({...control,damageReductionPen:100,wideguard:24}).total,760);
assert.equal(engine.calculateWorkshopDamage({...control,damageReductionPen:100,size:24}).total,760);
assert.equal(engine.calculateWorkshopDamage({...control,mode:'physical',brave:50}).total,1000);
assert.equal(engine.calculateWorkshopDamage({...control,mode:'skip'}).total,1000);
const i={...control,damageReductionPen:30};
assert.equal(engine.biggestDamageFactors(i,null,engine.calculateWorkshopDamage(i).total).length,2);
const unit=async id=>(await(await get('/party-formation?mode=4&view=damage-inputs&unit='+id)).json()).attacker;
let a,area,single;
for(const id of ['UN_LW_P_HLNA_03','UN_LW_P_THLA_03','UN_LW_P_HLNA_05','UN_FF15_P_IGNS','UN_LW_P_LMRE','UN_FF15_P_NCTT','UN_LW_P_STRN_02']){
 const u=await unit(id);const m=u?.moves?.filter(x=>x.mode==='magical'&&x.formulaKnown);
 if(m?.some(x=>x.size==='area')&&m.some(x=>x.size!=='area')){a=u;area=m.find(x=>x.size==='area');single=m.find(x=>x.size!=='area');break;}
}
assert.ok(a,'Expected a recorded caster with both attack footprints');
const d=await unit('UN_LW_P_ELDE');
const dst=(...setup)=>({...d,stats:{...d.stats,mdr:0,'magic-dr':0},kit:{defender:{fixture:[{rows:setup.map(setup=>({setup}))}]}}});
const wide={kind:'wide',lane:'magical',value:24};
const near={kind:'distance',lane:'magical',start:3,full:2,rate:12};
const physical={...wide,lane:'physical',value:99};
const opts={hit:100,defenses:true,facing:'front',panelDistance:2};
for(const [pen,rate] of [[0,24],[30,17],[100,0]]){
 const atk={...a,stats:{...a.stats,'magic-dr-pen':pen,'physical-dr-pen':100}};
 const plain=lab.matchupMove(atk,dst(),area,opts);
 const projected=lab.matchupMove(atk,dst(wide,near,physical),area,opts);
 assert.equal(engine.damageContextGuards(projected.input).wide.effective,rate);
 assert.equal(engine.damageContextGuards(projected.input).distance.effective,rate);
 assert.equal(projected.damage,engine.calculateWorkshopDamage({...plain.input,magicWideGuard:24,magicDistanceGuard:24}).total);
 if(pen===100) assert.equal(projected.damage,plain.damage);
 const st=lab.matchupMove(atk,dst(wide),single,opts);
 assert.equal(st.damage,lab.matchupMove(atk,dst(),single,opts).damage);
 assert.equal(lab.matchupMove(atk,dst(near),area,{...opts,panelDistance:4}).damage,plain.damage);
 const unknown=lab.matchupMove(atk,dst(near),area,{...opts,panelDistance:null});
 assert.equal(unknown.damage,plain.damage);
 assert.ok(unknown.assumptions.includes('Set panel distance to include distance-based DR.'));
}
console.log(a.name+' ('+a.id+'): '+area.name+' / '+single.name+'; passing Calculator/Lab 0/30/100, wrong damage types, generic guard, out of range, unknown distance, counterfactuals.');
