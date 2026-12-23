import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const GET=(path,owner=true)=>worker.fetch(new Request('https://workshop.test'+path,{headers:owner?{'oai-authenticated-user-email':'owner@example.test'}:{}}),env);
const roster=JSON.parse(await readFile('worker/wbel-roster.json','utf8'));
const counts={};
for(const {eligible,tier} of Object.values(roster)){const k=eligible===true?tier:eligible===false?'banned':'unresolved';counts[k]=(counts[k]??0)+1;}
assert.deepEqual(counts,{1:88,2:100,3:69,banned:99});
const banned=[
 ['Cayanne','UN_LW_P_CEAN',null],['Vistralle','UN_LW_P_VSTR',null],['Bradley','UN_FMAM_P_BRDL',170],
 ['Edward Elric','UN_FMAM_P_EDWD',170],['Roy Mustang','UN_FMAM_P_ROYM',170],['Zazan the Unkillable','UN_LW_P_ZZAN_01',170]
];
for(const [q,id,cost] of banned){
 assert.deepEqual(roster[id],{cost,eligible:false,tier:null});
 const params=new URLSearchParams({q,'wbel-tier':'banned',view:'results'});
 const catalog=await (await GET('/wbel/units?'+params)).json();
 assert.match(catalog.html,/Banned/);
 const picks=await (await GET('/wbel/formation?'+new URLSearchParams({q,view:'party-picks',slot:'unit'}))).json();
 assert.ok(!picks.items.some(row=>(row.id??row.value)===id||q!=='Bradley'&&row.name===q),'formation excludes '+q);
}
assert.equal(roster.UN_LW_P_ALIA_01.eligible,false);
for(const [q,id,cost,tier] of [['Ildyra','UN_LW_P_IRDL',110,1],['Rain','UN_LW_P_RAIN',90,2]]){
 assert.deepEqual(roster[id],{cost,eligible:true,tier});
 const result=await (await GET('/wbel/units?'+new URLSearchParams({q,view:'results'}))).json();
 assert.ok(result.html.includes('T'+tier+' · '+cost+' WBEL cost'),q);
 const picks=await (await GET('/wbel/formation?'+new URLSearchParams({q,view:'party-picks',slot:'unit'}))).json();
 assert.equal(picks.items.filter(row=>(row.id??row.value)===id).length,1);
}
assert.deepEqual(roster.UN_LW_P_IRDL_01,{cost:100,eligible:true,tier:1});
assert.deepEqual(roster.UN_LW_P_RAIN_01,{cost:220,eligible:false,tier:null});
for(const [q,label] of [['Celes','T2 · 70 WBEL cost'],['Adelard','T1 · 130 WBEL cost'],['Leblanc','T1 · 100 WBEL cost']]){
 const a=await (await GET('/wbel/units?'+new URLSearchParams({q,view:'results'}))).json();
 assert.ok(a.html.includes(label),q+' shows '+label);
}
console.log('Dec. 13 WBEL: 257 eligible, 99 banned, none unresolved; six confirmed bans and three updated live-route examples.');
