import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const owner='fixture@example.test',DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:owner};
const fixture='unit=UN_LW_P_STRN_02&p2-unit=UN_FF5_P_LENA&p3-unit=UN_FFT_P_GFGR&mode=4';
const request=(path,query=fixture,authorized=true)=>worker.fetch(new Request('https://workshop.test'+path+'?'+query,{headers:authorized?{'oai-authenticated-user-email':owner}:{}}),env);
for(const path of ['/party-formation','/wbel/formation']){
 const html=await(await request(path)).text();
 for(const attr of ['data-formation-job25','data-formation-equip-dialog','data-party-equip-type','id="formation-loadouts"','formation-combat-strip','data-formation-template-load','data-party-pick-query'])
   assert.ok(html.includes(attr),[path,attr].join(': '));
 assert.match(html,/data-role="healer"|>Healer</);
 const data=await(await request(path,fixture+'&view=party-stats')).json();
 assert.match(data.job25Recommendations,/Lenna/);
 assert.match(data.formationCards[1],/formation-combat-strip/);
 if(path.startsWith('/wbel')){
   assert.doesNotMatch(html,/data-formation-mode/);
   assert.match(html,/data-party-picker-rules href="\/party-formation\?[^"]*unit=UN_LW_P_STRN_02/);
   assert.ok(data.wbelTeam);
 }
}
assert.equal((await request('/wbel/formation',fixture,false)).status,403);
console.log('Both Formation routes serve stat groups, equipment type picking, and role/card interactions with WBEL access and restrictions intact.');
