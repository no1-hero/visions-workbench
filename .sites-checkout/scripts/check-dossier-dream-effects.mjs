import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';

const source=await readFile('dist/server/index.js','utf8');
const {default:worker,dreamPassiveEntries,dreamReport}=await import('data:text/javascript;base64,'+
  Buffer.from(source+'\nexport {dreamPassiveEntries,dreamReport};').toString('base64'));
const load=async n=>JSON.parse(gunzipSync(await readFile('worker/api-data/'+n+'.json.gz')));
const [units,abilities,effects,links]=await Promise.all(['units','abilities','effects','mastery-links'].map(load));
let unitCount=0,fieldCount=0;
const missing=[];
for(const [id,unit] of Object.entries(units)){
  const main=abilities[unit.dreamEnhancements?.abilityIds?.[0]];
  if(!main){missing.push(id);continue;}
  unitCount++;
  const expected=[...new Set([...(main.effectIds?.self??[]),...(main.effectIds?.target??[])])].flatMap(sourceId=>{
    const data=effects[sourceId]?.data;
    assert.ok(data,sourceId);
    return Object.keys(data).filter(k=>/^type\d+$/.test(k)).map(k=>[sourceId,data[k],data['calc'+k.slice(4)]]);
  });
  const report=dreamPassiveEntries(main,effects,links);
  assert.deepEqual(report.map(r=>[r.id,r.type,r.calc]),expected,id+' must not drop a field');
  assert.ok(report.every(r=>r.verified&&r.scope==='Self'&&r.label&&!/^(BUFF|SKE|SK)_/.test(r.label)),JSON.stringify({id,report}));
  fieldCount+=report.length;
}
assert.equal(unitCount,368);
assert.deepEqual(missing,['UN_FF9_P_ZDAN_01']);
const check=(id,label,detail)=>{
 const unit=units[id],main=abilities[unit.dreamEnhancements.abilityIds[0]];
 assert.ok(dreamPassiveEntries(main,effects,links).some(x=>x.label===label&&x.detail===detail),[id,label,detail]);
};
check('UN_LW_P_IRDL','All attack-type Res','+10%');
check('UN_LW_P_IRDL','Healing Power','+10');
check('UN_LW_P_RAIN','AGI','+10%');
check('UN_LW_P_RAIN','Area Attack Res','+10');
check('UN_LW_P_RAIN','Elemental Chain Res','+40');
check('UN_LW_P_YERM','Missile Res','+25%');
check('UN_FF14_P_ESTN','Nullifies CT Down','');
check('UN_FF14_P_YSTL','Non-Attack Ability Activation Time','−250');
check('UN_LW_P_ALIA','Wind Eater','+20');
check('UN_FF7R_P_RFUS','Physical Man Eater','+15');
check('UN_FF9_P_KUJA','Human Res','+10');
check('UN_LW_P_WHIS_01','Physical Damage Reduction by Distance','5% at 3–6 panels');
check('UN_LW_P_WHIS_01','Magic Damage Reduction by Distance','5% at 3–6 panels');

const synthetic={id:'TEST',dreamEnhancements:{abilityIds:['SYNTHETIC']}};
const ability={data:{target:0},effectIds:{target:['RECORD','NO_RECORD']}};
const fixture={RECORD:{data:{type1:155,calc1:1,val11:12,conds:[27]}}};
const held=dreamReport(synthetic,{SYNTHETIC:ability},fixture,()=>null,links);
assert.ok(held.some(([label,detail])=>label==='Accuracy Rate'&&detail.includes('activation rule not verified')));
assert.ok(held.some(([label,detail])=>label==='Dream Enhancement source record'&&detail.includes('missing')));
assert.ok(held.every(([label,detail])=>label!=='Additional effects'&&!detail.includes('+12')));

const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
for(const [slug,checks] of [
 ['un-lw-p-irdl',[/All attack-type Res \+10%/,/Healing Power \+10/]],
 ['un-lw-p-rain',[/AGI \+10%/,/Area Attack Res \+10/,/Elemental Chain Res \+40/]],
 ['un-lw-p-yerm',[/Missile Res \+25%/]],
 ['un-ff14-p-estn',[/Nullifies CT Down/]],
 ['un-lw-p-whis-01',[/Physical Damage Reduction by Distance 5% at 3–6 panels/]]
]){
 const response=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
 assert.equal(response.status,200,slug);
 const html=await response.text();
 assert.doesNotMatch(html,/<dt>Additional effects<\/dt>|Some bonuses depend on conditions or triggers/);
 const row=html.match(/<h4 class="ability-description-label">Dream Enhancement<\/h4><div[^>]*><p>([\s\S]*?)<\/p>/)?.[1];
 assert.ok(row,slug+' has a Dream Enhancement row');
 assert.match(row,/Self · when unlocked/);
 for(const check of checks)assert.match(row,check,slug);
}
console.log('Dream Enhancement: all '+fieldCount+' effect fields across '+unitCount+' units represented, 1 source-less unit, five dossiers verified, no generic placeholders.');
