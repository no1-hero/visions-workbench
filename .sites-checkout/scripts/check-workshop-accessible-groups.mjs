
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const base='http://workshop-fixture.test';
const owner='fixture@example.test';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:owner};
const query='?unit=UN_LW_P_STRN_02&p2-unit=UN_FF5_P_LENA&p3-unit=UN_FFT_P_GFGR&mode=4';
const groups=[
 ['/party-formation'+query,[['formation-grid','Party formation'],['roster-job-emblems','Main job group']],['formation-party-buff-dialog']],
 ['/wbel/formation'+query,[['formation-grid','Party formation'],['roster-job-emblems','Main job group']],['formation-party-buff-dialog']],
 ['/damage-calculator',[['damage-side-settings','Customize matchup']],['damage-picker','damage-settings']],
 ['/pages/un-ff5-p-batz',[['unit-identity-job','Main job group'],['roster-relation','Relation']],['unit-stats-dialog','dossier-art-dialog']],
 ['/map-browser',[['friend-map-size','Terrain size: '],['friend-map-legend','Map legend']],[]]
];
for(const [route,groupList,dialogs] of groups){
 const response=await worker.fetch(new Request(base+route,{headers:{'oai-authenticated-user-email':owner}}),env);
 assert.equal(response.status,200,route);
 const body=await response.text(), tags=body.match(/<(?:div|span)\b[^<>]*>/g)??[];
 for(const [cls,label] of groupList){
  const tag=tags.find(t=>t.includes('class="'+cls+'"')&&t.includes('aria-label="'+label));
  assert.ok(tag&&tag.includes('role="group"'),route+' must use an accessible group for '+label);
 }
 for(const id of dialogs){
  const selector=new RegExp('<dialog\\b[^>]*\\bid="'+id+'"');
  assert.match(body,selector,route+' aria-controls should reference a real dialog: '+id);
 }
}
assert.equal((await worker.fetch(new Request(base+'/wbel/formation'+query),env)).status,403);
console.log('Named groups and dialog targets are valid on both Formation routes, Calculator, Map Browser and dossier; WBEL gate unchanged.');

