import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const owner='fixture@example.test';
const env={WORKSHOP_OWNER_EMAIL:owner,DB:{prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}}};
const get=async (path,params={})=>{
 const response=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params),{headers:{'oai-authenticated-user-email':owner}}),env);
 assert.equal(response.status,200,path);
 return response;
};
const owners={unit:'UN_LW_P_LSWL','for-unit':'UN_LW_P_LSWL',slot:'gear1',view:'party-picks',q:'Purple Lightning','own-equipment':'1','equip-type':'AFGROW_ASS_50'};
const boots={unit:'UN_LW_P_BELL','for-unit':'UN_LW_P_BELL',slot:'gear3',view:'party-picks',q:'Sky-Soaring Boots',sort:'hp',order:'desc'};
let plain;
for(const path of ['/party-formation','/wbel/formation']){
 const html=await (await get(path,{unit:owners.unit})).text();
 const toolbar=html.split('data-party-pick-gear-controls hidden>')[1]?.split('data-party-equipment-filters hidden>')[0]??'';
 assert.doesNotMatch(toolbar,/<select/);
 assert.match(toolbar,/<summary[^>]*>Equip as: /);
 assert.equal((toolbar.match(/data-party-equip-type-option=/g)||[]).length,9);
 for(const [k,label] of [['atk','Highest ATK'],['mag','Highest MAG'],['hp','Highest HP'],['name','Name A–Z']])
  assert.ok(toolbar.includes('data-gear-quick-sort="'+k+'" aria-pressed="false">'+label),path);
 assert.match(toolbar,/data-tmr-sort="spd" aria-pressed="false">Highest AGI/);
 const exact=(await (await get(path,owners)).json()).items;
 assert.deepEqual(exact.map(x=>[x.id,x.equipmentProfile.label]),[['AF_LW_KAT_008_6','Assault']]);
 assert.equal((await (await get(path,{...owners,'equip-type':'AFGROW_MAG_50'})).json()).total,0,'never substitutes unsupported Magic type');
 const tmr=(await (await get(path,boots)).json()).items;
 assert.equal(tmr[0]?.id,'AF_ACC_LW_ELSR_02_1');
 assert.deepEqual((await (await get(path,{...boots,'equip-type':'AFGROW_ASS_50','own-equipment':'1'})).json()).items,tmr,'ordinary gear filters cannot affect TMRs');
 const sorts=(await (await get(path,{...owners,q:'',sort:'atk',order:'desc','own-equipment':'0'})).json()).items;
 assert.ok(sorts.length>1);
 const atk=sorts.map(x=>Number(x.matchStat?.match(/ATK (\d+)/)?.[1]??0));
 assert.deepEqual(atk,[...atk].sort((a,b)=>b-a),'quick sorting preserves existing catalog-ATK values even when a type is selected');
 if(plain)assert.deepEqual([exact,tmr,sorts],plain,'Normal and WBEL equipment rows agree');
 else plain=[exact,tmr,sorts];
}
const css=await readFile('worker/style.css','utf8'), mobile=await readFile('worker/formation-redesign.css','utf8'), client=await readFile('worker/party-member-ux.js','utf8');
assert.match(css,/party-equip-type-options .button\{min-block-size:2\.75rem/);
assert.match(mobile,/data-party-gear-sort-actions[^}]+grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(client,/paintEquipType\(\);equipTypeLabel.open=false;equipTypeLabel.querySelector\('summary'\)\?\.focus\(\);search\(\)/);
console.log('Primary equipment and TMR actions: no toolbar dropdown, exact weapons/variants and WBEL parity, unsupported types rejected, TMR isolated, accessible focus and mobile layout contracts.');
