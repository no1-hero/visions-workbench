import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const base='https://workshop.test';
const call=(path,settings,method)=>worker.fetch(new Request(base+path+'?'+new URLSearchParams(settings),method),{DB:db});
const tmr='AF_ACC_LW_ELSR_02_1';
const active={mode:2,unit:'UN_LW_P_BELL',gear3:tmr,'p2-unit':'UN_LW_P_STRN_10'};
const both={...active,'p2-gear3':tmr};
for(const path of ['/unit-builder','/party-formation']){
 const report=await(await call(path,{...both,view:'party-stats',inspect:2})).json();
 assert.deepEqual(report.invalid,['p2-gear3']);
 assert.match(report.tmrConflicts['p2-gear3'],/Only one copy of Sky-Soaring Boots per party.*Unit 1/);
 assert.equal(report.canShare,false);
 assert.equal(report.trustSlots[1].id,tmr,'keep invalid draft selection for repair');
 assert.doesNotMatch(report.html,/Verified equipment sources[\s\S]*Sky-Soaring Boots/);
 const without=await(await call(path,{...active,view:'party-stats',inspect:2})).json();
 assert.equal(without.canShare,true);
 const keep=await(await call(path,{...both,view:'party-stats',inspect:1})).json();
 assert.match(keep.html,/Sky-Soaring Boots/);
 const query={...active,view:'party-picks',slot:'gear3',q:'Sky-Soaring Boots'};
 assert.equal((await(await call(path,{...query,member:1})).json()).items[0]?.id,tmr);
 assert.equal((await(await call(path,{...query,member:2,scope:'all'})).json()).total,0);
 const hidden={...active,gear3:'', 'p4-unit':'UN_LW_P_JEDN_04','p4-gear3':tmr};
 assert.equal((await(await call(path,{...query,...hidden,member:2})).json()).items[0]?.id,tmr);
 assert.equal((await(await call(path,{...query,...hidden,member:2,mode:1})).json()).total,0);
 const reserves={...active,'p4-unit':'UN_LW_P_JEDN_04','p4-gear3':tmr,view:'party-stats'};
 assert.equal((await(await call(path,reserves)).json()).canShare,true);
 assert.equal((await(await call(path,{...reserves,mode:1})).json()).canShare,false);
 for(const [key,value] of Object.entries({'p2-gear3':'Sky-Soaring Boots'})){
   assert.equal((await call(path,{...both,[key]:value,view:'party-export'})).status,400);
 }
}
const exportFile=await(await call('/unit-builder',{...active,view:'party-export'})).json();
exportFile.members[1].loadout.gear3=tmr;
const response=await call('/unit-builder/import',{}, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(exportFile)});
assert.equal(response.status,400);
assert.match(await response.text(),/Only one copy of Sky-Soaring Boots per party/);
console.log('One TMR per active party: picker, duplicate ID and name, reports, Quest reserves and import passed.');
