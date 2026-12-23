import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {forecastHitChance} from '../worker/damage-calc.js';
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,partyBuilder,tableData,wbelAccuracyData,buildWbelAccuracySnapshot}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder,tableData,wbelAccuracyData,buildWbelAccuracySnapshot};').toString('base64'));
const origin=process.env.WORKSHOP_QA_ORIGIN||'http://127.0.0.1:4200';
const [dataRes,jsRes]=await Promise.all([fetch(origin+'/wbel/accuracy?view=data'),fetch(origin+'/wbel-accuracy.v1.js')]);
assert.equal(dataRes.status,200);assert.equal(jsRes.status,200);
const data=await dataRes.json(),code=await jsRes.text();
const {waAssess,wbelNativeBlindHit,waChartSummary,waCounterCategory}=await import('data:text/javascript;base64,'+Buffer.from('const document={querySelector:()=>null};'+code+'\nexport {waAssess,wbelNativeBlindHit,waChartSummary,waCounterCategory};').toString('base64'));
const roster=JSON.parse(await readFile('worker/wbel-roster.json','utf8'));
const ids=Object.keys(roster).filter(k=>roster[k].eligible===true&&[1,2,3].includes(roster[k].tier));
assert.deepEqual(new Set(data.rows.map(x=>x.id)),new Set(ids));
const by=id=>data.rows.find(r=>r.id===id);
assert.deepEqual(data.rows.filter(r=>r.reviewedFailure).map(r=>r.id),['UN_LW_P_HYOO','UN_LW_P_SDLE']);
const target=by('UN_LW_P_LCIO_01'),t=target.evade.stats;
const count={special:0,other:0,failed:0};
let comparedMoves=0;
const skills=await tableData('abilities');
for(const r of data.rows){
 assert.equal(r.tier,roster[r.id].tier);
 assert.ok(r.base,r.name);
 const spec=r.inherent>=20||(r.accuracy?.gain??0)>=20;
 count[spec?'special':'other']++;
 const b=spec&&r.accuracy?r.accuracy.stats:r.base;
 for(const nullified of [false,true]){
  const report=waAssess(r,t,{nullified,specialist:spec});
  const model={dex:b.dex,luck:b.luk,accuracy:b.hit,targetAgi:t.spd,targetLuck:t.luk,evasion:t.avd};
  const ordinary=forecastHitChance(model).value;
  assert.equal(ordinary,report.normal,r.name);
  let best=null;
  for(const m of r.moves){
    const d=skills[m.id].data;
    assert.equal(m.gh,d.hit===100,r.name+m.name);
    assert.equal(m.ap,d.cost_ap??0,r.name+m.name);
    comparedMoves++;
    if(m.ap>Math.floor(b.ap*r.opening/100)&&m.ap>0)continue;
    best=Math.max(best??-1,forecastHitChance({...model,bonus:m.bonus,guaranteed:m.gh,nullified}).value);
  }
  assert.equal(report.best?.hit??null,best,r.name);
  if(!nullified&&report.flag==='Accuracy failure')count.failed++;
 }
}
assert.deepEqual(count,{special:119,other:142,failed:3});
const nav=await worker.fetch(new Request('https://public.example/wbel/accuracy?view=data'),{DB:{}});
const asset=await worker.fetch(new Request('https://public.example/wbel-accuracy.v1.js'),{DB:{}});
assert.equal(nav.status,403);assert.equal(asset.status,403);
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
for(const id of ['UN_LW_P_HYOO','UN_LW_P_RYER_02','UN_LW_P_LCIO_01','UN_LW_P_NAIA','UN_LW_P_KADI']){
 const row=by(id);
 for(const support of [null,row.accuracy,row.evade].filter((x,i)=>i===0||x)){
  const q=new URLSearchParams({unit:id,mode:'2'});if(support)q.set('support1',support.id);
  const response=await partyBuilder(new URL('https://workshop.test/party-formation?'+q),db,true);
  assert.equal(response.status,200,id);
  const actual=(await response.json()).permanent.stats;
  for(const [key,expected] of Object.entries(support?.stats??row.base))assert.equal(actual.find(x=>x.key===key)?.value??0,expected,id+' '+key);
 }
}
const absolute=waAssess(by('UN_LW_P_HYOO'),{spd:120,luk:650,avd:50},{attacker:{id:'UN_LW_P_HYOO',values:{dex:610,luk:495,hit:125,availableAp:48}},nullified:true});
assert.equal(absolute.normal,100);assert.equal(absolute.best.hit,100);
console.log('PASS',ids.length,'roster rows,',comparedMoves,'move/scenario comparisons, Formation provenance, entered-build replay, owner-only access.');

// A discriminating fixture: native Blind magnifies Avoid, not a fixed hit malus or half-Attack proxy.
const native={dex:625,luck:0,accuracy:100,targetAgi:1,targetLuck:0,evasion:219};
assert.equal(wbelNativeBlindHit(native,0),79); // 299 Hit minus 220 Avoid
assert.equal(wbelNativeBlindHit(native,20),35);
assert.equal(wbelNativeBlindHit(native,50),0);
assert.equal(wbelNativeBlindHit({...native,evasion:149},80),29);
assert.equal(wbelNativeBlindHit({...native,guaranteed:true},150),100);
assert.equal(wbelNativeBlindHit({...native,guaranteed:true,nullified:true},150),0);

// Reference full-build investment regression: scores come from the complete stat vector.
const anchorBuilds=['UN_LW_P_HYOO','UN_LW_P_SDLE'].map(id=>by(id).investment.stats);
assert.deepEqual(anchorBuilds.map(({dex,luk,hit})=>[dex,luk,hit]),[[460,592,178],[459,606,178]]);
const investedScore=({dex,luk,hit})=>55*dex**.2+.5*luk**.96+hit;
const cutoff=Math.max(...anchorBuilds.map(investedScore));
assert.ok(data.rows.every(row=>row.investment?.stats));
assert.equal(data.rows.filter(row=>investedScore(row.investment.stats)<=cutoff).length,87);
assert.ok(data.controls.find(row=>row.id==='UN_FFX2_P_YUNA'&&row.investment));
assert.ok(!by('UN_FFX2_P_YUNA'));

const captures={
 UN_LW_P_DRZA:['image-14.webp',121,708,221],
 UN_LW_P_DRIS:['image-17.webp',113,724,170],
 UN_LW_P_FALM:['image-18.webp',121,724,221],
 UN_FF7_P_YUFE:['image-19.webp',105,748,188]
};
assert.equal(data.rows.filter(row=>row.recordedTarget).length,4);
for(const [id,expected] of Object.entries(captures)){
 const r=by(id).recordedTarget; const {spd,luk,avd}=r.stats;
 assert.deepEqual([r.file,spd,luk,avd],expected,id);
 assert.match(r.sha256,/^[A-F0-9]{64}$/);
}
assert.equal(by('UN_LW_P_LCIO_01').recordedTarget,null);
assert.deepEqual(['spd','luk','avd'].map(k=>by('UN_LW_P_DRIS').evade.stats[k]),[78,380,60]);

// A shared defender projection must exist outside the four captured units.
for(const row of data.rows){
 const m=row.defenderInvestment;
 assert.ok(m,row.id);
 assert.notEqual(m.cards[0].id,m.cards[1].id,row.id);
 assert.equal(m.high.avd-m.low.avd,13,row.id);
 assert.equal(m.high.luk,m.low.luk,row.id);
 assert.equal(m.high.spd,m.low.spd,row.id);
 assert.equal(m.high.avd,m.native.avd+118+(m.tmr?5:0),row.id);
}
const drace=by('UN_LW_P_DRIS'),def=drace.defenderInvestment;
const query=new URLSearchParams({unit:drace.id,mode:'4',card1:def.cards[0].id,card2:def.cards[1].id,esper:'UN_LW_S_TSLP','esper-stage':'3',support1:'SK_LW_BNI_P_1',support2:'SK_LW_BNI_P_2','elder-awoken':'0','vision-mastery':'0'});
const sameDefense=await (await partyBuilder(new URL('https://workshop.test/party-formation?'+query),db,true)).json();
for(const [key,value] of Object.entries(def.native)){
 const actual=sameDefense.permanent.stats.find(s=>s.key===key);
 // Party card lanes are replaced by the common budget, never stacked again.
 const party=(actual?.sources??[]).filter(s=>/^(Main|Sub) VC . Unit /.test(s.source));
 assert.equal((actual?.value??0)-party.reduce((sum,s)=>sum+s.value,0),value,key);
 if(key==='avd')assert.deepEqual(party.map(s=>s.value),[5]);
}
console.log('PASS 261 comparable defenders, four captured originals, and equivalent Drace Formation layers without party double-counting.');

assert.equal(def.tmr.rawAgi,8);
assert.equal(def.layers.tmr.spd+def.layers.stones.spd+def.layers.stoneSets.spd,14);
assert.equal(def.low.spd,113);
const withTmr=new URLSearchParams(query);
withTmr.set('gear3',def.tmr.id);
withTmr.set('trust-stones','IT_AW_MT_I_UR_HP,IT_AW_MT_F_UR_HP,IT_AW_MT_W_UR_HP,IT_AW_MT_H_UR_SPD,IT_AW_MT_O_UR_SPD,IT_AW_MT_S_UR_SPD');
const withTmrStats=(await (await partyBuilder(new URL('https://workshop.test/party-formation?'+withTmr),db,true)).json()).permanent.stats.find(s=>s.key==='spd');
assert.equal(withTmrStats.value,sameDefense.permanent.stats.find(s=>s.key==='spd').value+14);
assert.equal(withTmrStats.sources.find(s=>s.source.includes('Truststone set')&&s.source.includes('Speed')).value,3);

const withPartyAgi=new URLSearchParams(withTmr);
withPartyAgi.set('p2-unit','UN_LW_P_HYOO');
withPartyAgi.set('p2-card2','VC_FFX2_MV3');
const withPartyAgiStats=(await (await partyBuilder(new URL('https://workshop.test/party-formation?'+withPartyAgi),db,true)).json()).permanent.stats.find(s=>s.key==='spd');
assert.equal(withPartyAgiStats.value,113);
assert.equal(withPartyAgiStats.sources.find(s=>s.source.includes('Gullwings')&&s.source.includes('Sub VC')).value,4);
console.log('PASS Drace: +8 raw TMR, +3 stone rolls, +3 Speed set, +4 from eligible sub VC.');

for (const row of data.rows)for(const recipe of [row.investment,row.defenderInvestment]){
 const actual=recipe.stats??recipe.high;
 for(const [key,total] of Object.entries(actual)){
  const independentlyAdded=(recipe.base[key]??0)+Object.values(recipe.layers).reduce((sum,patch)=>sum+(patch[key]??0),0);
  assert.equal(total,independentlyAdded,row.name+' '+key);
 }
 if(recipe.subAgi)assert.ok(recipe.subAgi.percent>0&&recipe.subAgi.percent<=6);
}
const sameImport=new URL(origin+'/wbel/accuracy');
sameImport.search=withPartyAgi;
sameImport.searchParams.set('view','formation');
const importResponse=await fetch(sameImport);assert.equal(importResponse.status,200);
const imported=(await importResponse.json()).stats.find(s=>s.key==='spd');assert.equal(imported.value,113);
const banned=new URL(sameImport);banned.searchParams.set('unit','UN_FFX2_P_YUNA');
assert.equal((await fetch(banned)).status,400);
console.log('PASS 522 standing layer ledgers and same-engine Formation import.');

const regenerated=await buildWbelAccuracySnapshot();
assert.deepEqual(data,JSON.parse(JSON.stringify(regenerated)));
const editedDb={
 prepare(sql){return {sql};},
 async batch(statements){
  return statements.map(({sql})=>({results:sql.includes('hidden_catalog_units')?[{slug:'un-lw-p-dris'}]:[]}));
 }
};
const edited=(await (await wbelAccuracyData(editedDb)).json()).rows.find(r=>r.id==='UN_LW_P_DRIS');
assert.equal(edited.base,null);
assert.equal(edited.defenderInvestment,null);
const restored=(await (await wbelAccuracyData(db)).json()).rows.find(r=>r.id==='UN_LW_P_DRIS');
assert.deepEqual(restored.defenderInvestment,def);
console.log('PASS built snapshot equals full replay, and live catalog changes do not get stale projections.');

const chartFixture=[
 {normal:0,best:{hit:0},flag:'Accuracy failure',tested:[]},
 {normal:0,best:{hit:100},flag:'Normal hit fails',nullified:false,tested:[{usable:true,hit:100,gh:true}]},
 {normal:0,best:{hit:16},flag:'Normal hit fails',tested:[]},
 {normal:25,best:{hit:51},flag:'Scored',tested:[]},
 {normal:80,best:{hit:100},flag:'Unknown',tested:[]}
];
assert.deepEqual(chartFixture.map(waCounterCategory),['zero','sure','rescued','normal','unknown']);
assert.equal(chartFixture.length,waChartSummary(chartFixture,'counter').reduce((sum,entry)=>sum+entry[1],0));
const bands=waChartSummary(chartFixture,'bands');
assert.deepEqual(bands.find(x=>x[0]==='0%'),['0%',3,1]);
assert.deepEqual(bands.find(x=>x[0]==='Unknown'),['Unknown',0,1]);
assert.ok(data.rows.every(r=>r.base===null||Number.isFinite(r.evadeInherent)));
console.log('PASS chart denominators and verified zero versus unknown are distinct.');
