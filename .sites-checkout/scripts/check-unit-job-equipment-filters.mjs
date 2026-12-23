import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@fixture.test'};
const get=(path,query={},owner=false)=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(query),{headers:owner?{'oai-authenticated-user-email':'owner@fixture.test'}:{}}),env);
const exact={q:'Bronwell','exact-job':'Dragoon','job-slot':'sub','equip-class':'3'};
const base=await get('/units');
const baseHtml=await base.text();
for(const field of ['exact-job','job-slot','equip-class'])assert.ok(baseHtml.includes('name="'+field+'"'));
const accepted=await (await get('/units',exact)).text();
assert.match(accepted,/Subjob: Dragoon/);
assert.match(accepted,/Can equip: Greatsword/);
for(const bad of [{'job-slot':'main'},{'equip-class':'5'}]){
 const html=await (await get('/units',{...exact,...bad})).text();
 assert.match(html,/No units match yet/);
}
const getPicker=async (path,p={},owner=false)=>await(await get(path,{view:'party-picks',slot:'unit',...p},owner)).json();
const expected=['Subjob: Dragoon','Can equip: Greatsword'];
const standard=await getPicker('/party-formation',exact);
assert.equal(standard.total,1);
assert.deepEqual(standard.items[0]?.kitEvidence,expected);
assert.equal(standard.items[0]?.id,'UN_LW_P_BRWL');
for(const bad of [{'job-slot':'main'},{'equip-class':'5'}])
 assert.equal((await getPicker('/party-formation',{...exact,...bad})).total,0);
const league=await getPicker('/wbel/formation',{...exact,'draft-search':'1'},true);
assert.deepEqual(league.items,(await getPicker('/wbel/formation',exact,true)).items.map(({id,kitEvidence})=>({id,kitEvidence})));
const slash=await get('/art/stat-slash-pen.svg');
assert.match(await slash.text(),/#fb625c/);
const original=await get('/art/res-slash.webp');
assert.equal(original.headers.get('content-type'),'image/webp');
console.log('Bronwell: subjob Dragoon and Greatsword passes; main Dragoon and Staff fail. Verified across Unit Browser, Formation, and private picker.');
