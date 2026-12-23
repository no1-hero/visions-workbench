import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=(await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8'))+
 '\nexport {partyBuilder,partyParamsFromBuild,equipmentTypeOptions,tableData,statLoadoutData};';
const {partyBuilder,partyParamsFromBuild,equipmentTypeOptions,tableData,statLoadoutData}=
 await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(x){return x.map(()=>({results:[]}))}};
const gear=await tableData('equipment');
const unit='UN_LW_P_STRN_10',item='AF_LW_ARM_005_6',single='AF_LW_ARM_039_1';
const variants=equipmentTypeOptions(gear[item]);
assert.deepEqual(new Set(variants.map(type=>type.label)),new Set(['Vital','Shield','Barrier']));
assert.deepEqual(variants.find(type=>type.label==='Shield').stats,{hp:956,def:22,mnd:4,hit:0,avd:-2});
assert.equal(equipmentTypeOptions(gear[single]).length,1);
for(const route of ['/unit-builder','/party-formation']){
 const url=new URL('https://workshop.test'+route+'?'+new URLSearchParams({unit,gear2:item}));
 const untyped=(await (await partyBuilder(url,db,true)).json()).permanent.unresolved;
 assert.ok(untyped.some(row=>row.name==='Equipment type not set'));
 const pick=new URL(url);pick.search=new URLSearchParams({view:'party-picks',slot:'gear2','for-unit':unit,q:'Platinum Armor'});
 const rows=(await (await partyBuilder(pick,db)).json()).items;
 assert.deepEqual(rows.find(row=>row.id===item).equipmentTypes,variants);
 for(const type of variants){
   url.searchParams.set('gear2-type',item+':'+type.id);
   const body=await (await partyBuilder(url,db,true)).json();
   assert.ok(!body.permanent.unresolved.some(row=>row.name==='Equipment type not set'));
   for(const [key,value] of Object.entries(type.stats).filter(([,value])=>value)){
     assert.equal(body.permanent.stats.find(row=>row.key===key).sources.find(row=>row.source==='Equipment overlap')?.value,value);
   }
   const html=await (await partyBuilder(url,db)).text();
   assert.match(html,new RegExp('data-party-equipped-type>'+type.label+'</small>'));
   assert.ok(html.indexOf('data-party-picker-remove')<html.indexOf('data-party-pick-query'));
   const json=await (await partyBuilder(new URL(url.href+'&view=party-export'),db)).json();
   assert.deepEqual(json.members[0].equipmentTypes,{gear2:type.id});
   assert.equal(partyParamsFromBuild(json).get('gear2-type'),item+':'+type.id);
 }
 url.searchParams.set('gear2',single);
 assert.match(await (await partyBuilder(url,db)).text(),/data-party-equipped-type>Shield<\/small>/);
 const cleared=await (await partyBuilder(new URL(url.href+'&view=party-stats'),db)).json();
 assert.ok(!new URL('https://workshop.test'+cleared.clearPaths[0]).searchParams.has('gear2-type'));
}
const roster=(await tableData('units'))[unit];
const magic=variants.find(t=>t.label==='Barrier');
const dossier=await statLoadoutData(roster,new URLSearchParams({'stat-gear2':item,'stat-gear2-type':item+':'+magic.id}));
assert.match(dossier.slots.find(row=>row.field==='gear2').name,/Barrier$/);
console.log('Platinum Armor applies each type in both builders and the dossier; sole types stay automatic and build export preserves the selected type.');

const carnId='AF_LW_DAG_020_5',bell='UN_LW_P_BELL';
const carnTypes=equipmentTypeOptions(gear[carnId]);
assert.deepEqual(Object.fromEntries(carnTypes.map(t=>[t.label,t.stats.atk])),{Vital:128,Assault:160,Aim:112});
for(const route of ['/unit-builder','/party-formation']){
 const url=new URL('https://workshop.test'+route+'?'+new URLSearchParams({unit:bell,gear1:carnId,'gear-upgrade':'all'}));
 const total=async type=>{
  url.searchParams.set('gear1-type',carnId+':'+carnTypes.find(t=>t.label===type).id);
  const body=await (await partyBuilder(url,db,true)).json();
  return body.permanent.stats.find(row=>row.key==='atk').value;
 };
 assert.equal((await total('Assault'))-(await total('Aim')),48);
 assert.equal((await total('Assault'))-(await total('Vital')),32);
}
console.log('Belle: Carnwennan +5 applies 112/128/160 weapon ATK by type.');
