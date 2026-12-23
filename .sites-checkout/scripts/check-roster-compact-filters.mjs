import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async(path,query={})=>{
  const res=await worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(query),{headers:{'oai-authenticated-user-email':'owner@example.test'}}),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
  assert.equal(res.status,200,path);
  return res.text();
};
const cases=[
  ['poison-innate','','!stat_res=poison'],
  ['poison-grant','','!buff=poison_res'],
  ['poison-inflict','','!buff=poison_atk'],
  ['poison-break','','!break=poison_res'],
  ['ability','Bio','!skill_name=Bio']
];
const resultsOnly=body=>JSON.parse(body).summary;
for(const path of ['/units','/custom-units','/wbel/units']){
  const page=await get(path);
  const form=page.match(/<form class="roster-filters".*?<\/form>/s)?.[0];
  assert.ok(form);
  assert.match(form,/roster-search-fields/);
  assert.doesNotMatch(form,/<select name="kit-match">/);
  assert.match(form,/<select name="relation">/);
  assert.doesNotMatch(form,/Advanced unit search/);
  for(const [kit,q,legacy] of cases){
    assert.equal(resultsOnly(await get(path,{view:'results','kit-match':kit,q})),resultsOnly(await get(path,{view:'results',q:legacy})),path+': '+kit);
  }
}
const combined=JSON.parse(await get('/units',{view:'results','kit-match':'poison-inflict',q:'Exdeath'}));
assert.match(combined.html,/Bio · Inflicts Poison/);
assert.doesNotMatch(combined.html,/Vivi/);
const horizontal=await get('/units',{layout:'horizontal','kit-match':'ability',q:'Bio'});
assert.match(horizontal,/kit-match=ability/);
assert.match(horizontal,/name="kit-match" value="ability"/);
console.log('Unit catalogs: compact controls, five structured modes equal legacy results, ordinary name intersection, layout links preserve kit mode.');
