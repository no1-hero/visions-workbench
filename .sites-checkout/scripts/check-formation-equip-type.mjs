import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const db={
  prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},
  async batch(statements){return statements.map(()=>({results:[]}))}
};
const origin='https://workshop.test', route='/party-formation', unit='UN_LW_P_RFAL';
const dodge='AFGROW_DOD_50', item='AF_LW_CLT_016_6';
async function get(path=route,params={}){
  const url=new URL(path,origin);
  url.search=new URLSearchParams(params);
  const response=await worker.fetch(new Request(url),{DB:db});
  assert.equal(response.status,200,url.href);
  return response;
}
const pick=(params={},path=route)=>get(path,{view:'party-picks',slot:'gear2','for-unit':unit,q:'Winter Coat',...params}).then(r=>r.json());

const html=await (await get(route,{unit})).text();
assert.match(html,/data-party-gear-preselection hidden><summary[^>]*>Equip as:/);
assert.match(html,/data-party-equip-type-option="" aria-pressed="true">Default<\/button>/);
assert.match(html,/data-party-equip-type-option="AFGROW_DOD_50" aria-pressed="false">Dodge<\/button>/);
assert.match(html,/src="\/import-buffs\.equip-type-v1\.js\?/);
assert.doesNotMatch(await (await get('/unit-builder',{unit})).text(),/data-party-equip-type/);
const base=(await pick()).items.find(row=>row.id===item);
assert(base?.equipmentTypes.some(row=>row.id===dodge),'Winter Coat +6 has an archived Dodge variant');
const typed=(await pick({'equip-type':dodge})).items;
assert.equal(typed.length,1,'one item button for name + preset type');
assert.equal(typed[0].id,item);
assert.equal(typed[0].equipmentProfile.typeValue,item+':'+dodge);
assert.deepEqual(typed[0].equipmentProfile.stats,base.equipmentTypes.find(row=>row.id===dodge).stats);
assert.equal(typed[0].equipmentTypes,undefined,'matched type does not need a second dropdown');
assert.deepEqual((await pick({'equip-type':'AFGROW_MAG_50'})).items,[],'no silent fallback to another type');
assert.deepEqual((await pick({'equip-type':'not-a-real-type'})).items,(await pick()).items,'invalid parameter cannot set a variant');
assert.deepEqual((await pick({'equip-type':dodge},'/unit-builder')).items,(await pick({},'/unit-builder')).items,'does not change Unit Builder');
for(const [slot,q] of [['unit','Rafale'],['gear3','Illusory Bell'],['esper','Dark Odin']]){
  assert.deepEqual((await pick({slot,q,'equip-type':dodge})).items,(await pick({slot,q})).items,slot+' ignores equipment type');
}
const share=await (await get(route,{unit,view:'party-stats',gear2:item,'gear2-type':typed[0].equipmentProfile.typeValue})).json();
assert.deepEqual(share.invalid,[]);
assert.deepEqual(share.validation,[]);
assert.match(share.formationCards[0],/Winter Coat \+6 · Dodge/);
assert.equal(new URL(share.sharePath,origin).searchParams.get('gear2-type'),item+':'+dodge);
assert.equal(new URL(share.sharePath,origin).searchParams.has('equip-type'),false);
const wrong=await (await get(route,{unit,view:'party-stats',gear2:item,'gear2-type':item+':AFGROW_MAG_50'})).json();
assert.doesNotMatch(wrong.formationCards[0],/Winter Coat \+6 · Magic/);
console.log('Formation: one-click Winter Coat Dodge, archive stat match, unsupported/invalid type handling, unchanged TMR/unit/Esper pickers, canonical sharing.');

const equipped=html=>[...html.matchAll(/data-formation-equipped-stats="([^"]+)"/g)]
  .map(m=>JSON.parse(m[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&')));
const current=equipped(share.formationCards[0]).find(row=>row.name==='Winter Coat +6');
assert.equal(current.typeEditor.current,item+':'+dodge);
assert.equal(current.typeEditor.equippedValue,'Winter Coat +6');
assert.deepEqual(current.typeEditor.options,base.equipmentTypes.map(row=>({label:row.label,value:item+':'+row.id})));
const alternate=current.typeEditor.options.find(row=>row.value!==current.typeEditor.current);
const updated=await (await get(route,{unit,view:'party-stats',gear2:item,'gear2-type':alternate.value})).json();
assert.deepEqual(updated.invalid,[]);
assert.equal(new URL(updated.sharePath,origin).searchParams.get('gear2-type'),alternate.value);
assert.equal(equipped(updated.formationCards[0]).find(row=>row.name==='Winter Coat +6').typeEditor.current,alternate.value);
const defaulted=await (await get(route,{unit,view:'party-stats',gear2:item})).json();
assert.equal(equipped(defaulted.formationCards[0]).find(row=>row.name==='Winter Coat +6').typeEditor.current,'');
assert(!new URL(defaulted.sharePath,origin).searchParams.has('gear2-type'));
assert(!equipped((await (await get('/unit-builder',{unit,view:'party-stats',gear2:item})).json()).formationCards[0]).some(row=>row.typeEditor));
const script=await (await get('/import-buffs.equip-type-v1.js')).text();
assert.match(script,/selectSlot\(n,key,editor\.equippedValue,\[\],\{\},type\.value\)/);
console.log('Click-equipped Winter Coat: exact editable types, committed in-place variant, canonical sharing, Auto reset, and no Unit Builder spillover.');
