import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const module=(await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8'))+
  '\nexport {partyBuilder, tableData, itemLibrary, equipmentIndex, equipmentClientProfile, equipmentClientProfileQuery};';
const {partyBuilder,tableData,itemLibrary,equipmentIndex,equipmentClientProfile,equipmentClientProfileQuery}=
  await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(x){return x.map(()=>({results:[]}))}};
const id='AF_LW_ARM_039_1',unit='UN_LW_P_STRN_10';
const record=(await tableData('equipment'))[id];
const shield={hp:1495,def:26,mnd:9,crta:17};
assert.deepEqual(record.data.status.at(-1),{hp:2136,def:26,mnd:18,crta:17});
const profile=equipmentClientProfile(record);
assert.deepEqual(profile.stats,shield);
assert.equal(equipmentClientProfile({...record,data:{status:[{...profile.expected,hp:2137}]}}),null);
const exact=new URLSearchParams(equipmentClientProfileQuery(record,profile,'gear2'));
const detail=await (await itemLibrary(new URL('https://workshop.test/equipment/'+id),'equipment',id)).text();
assert.match(detail,/Shield · Lv\. 50 \(in game\)/);
assert.match(detail,/Archive \(untyped\)/);
assert.match(detail,/When HP is at least 50%/);
assert.match(detail,/Try Shield type in current build/);
assert.match(detail,/data-catalog-try/);
const effects=(await equipmentIndex())[id].effects;
assert.equal(effects.filter(row=>row.trigger==='When HP is at least 50%'&&row.value===12).length,2);
for(const path of ['/unit-builder','/party-formation']){
 const url=new URL('https://workshop.test'+path+'?'+exact);
 const prefill=await (await partyBuilder(url,db)).text();
 assert.match(prefill,/data-party-equipped-type>Shield<\/small>/);
 url.searchParams.set('unit',unit);
 const pickUrl=new URL(url);pickUrl.search=new URLSearchParams({view:'party-picks',slot:'gear2','for-unit':unit,q:'Maximillian'});
 const picked=(await (await partyBuilder(pickUrl,db)).json()).items.find(row=>row.id===id);
 assert.deepEqual(picked.equipmentProfile,{label:'Shield',stats:shield});
 const report=async()=>await (await partyBuilder(url,db,true)).json();
 const fitted=await report();
 const contribution=(snap,key)=>snap.permanent.stats.find(row=>row.key===key).sources.find(row=>row.source.startsWith('Equipment overlap'))?.value;
 for(const [key,value] of Object.entries(shield))assert.equal(contribution(fitted,key),value,path+' '+key);
 assert.equal(fitted.permanent.conditional.filter(row=>row.source.includes('Maximillian')&&row.value===12).length,2);
 const exported=await (await partyBuilder(new URL(url.href+'&view=party-export'),db)).json();
 assert.equal(exported.members[0].observedEquipment,undefined,'default profile does not add a custom roll');
 url.searchParams.set('gear2-observed',id+':mnd=7');
 assert.equal(contribution(await report(),'mnd'),7,'user-entered build stats remain authoritative');
 url.searchParams.delete('gear2-observed');
 assert.equal(contribution(await report(),'mnd'),9,'reverts to Shield, never archive SPR');
 const summary=new URL(url);summary.searchParams.set('view','party-stats');
 const payload=await (await partyBuilder(summary,db)).json();
 assert.equal(payload.equippedTypes[0].gear2,'Shield');
 assert.match(payload.formationCards[0],/Maximillian \+1 · Shield/);
 const filtered=(await (await partyBuilder(pickUrl,db)).json()).items.filter(row=>row.id===id);
 assert.equal(filtered.length,1);

}
for(const [itemId,label,stat,total] of [
 ['AF_LW_SWO_041','Assault','mag',132],['AF_LW_SWO_041_1','Assault','mag',145],
 ['AF_LW_ARM_039','Shield','mnd',6],['AF_LW_ARM_039_1','Shield','mnd',9],
 ['AF_LW_ACC_077','Shield','hp',502],['AF_LW_ACC_077_1','Shield','hp',553]
]){
 const row=(await tableData('equipment'))[itemId],profile=equipmentClientProfile(row);
 assert.equal(profile.label,label);assert.equal(profile.stats[stat],total);
}
console.log('Maximillian +1 Shield and immutable archive row verified in both views, reference and export.');
