import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const owner='fixture@example.test',env={DB,WORKSHOP_OWNER_EMAIL:owner};
const get=(path,email=owner)=>worker.fetch(new Request('https://workshop.test'+path,{headers:email?{'oai-authenticated-user-email':email}:{}}),env);
const html=async path=>{const r=await get(path);assert.equal(r.status,200,path);return r.text();};
const draft=await html('/wbel/draft');
const form=await html('/wbel/formation');
for(const [path,markup,id] of [['/wbel/draft',draft,'wbel-draft-picker'],['/wbel/formation',form,'wbel-core-picker']]){
 assert.match(markup,new RegExp('<dialog[^>]*id="'+id+'"[^>]*data-wbel-unit-picker'));
 assert.match(markup,/data-wbel-picker-query/);
 assert.match(markup,/data-wbel-picker-status role="status"/);
 assert.match(markup,/data-wbel-picker-tier/);
 for(const facet of ['element','jobGroup','sort','rarity','cost','effect'])assert.ok(markup.includes('name="draft-filter-'+facet+'"'));
 const publicResult=await get(path,null);assert.equal(publicResult.status,403);
 assert.doesNotMatch(await publicResult.text(),/picker|roster|drafting/i);
}
assert.match(draft,/aria-controls="wbel-draft-picker" data-draft-open-picker/);
assert.match(form,/data-wbel-core-clear hidden/);
assert.equal((await get('/wbel-unit-picker.v1.js',null)).status,403,'Private WBEL module uses existing asset gate');
for(const [route,name] of [['/wbel-draft-ui.v3.js','draft'],['/wbel-ui.v2.js','core']]){
 const script=await html(route);
 const shared=script.match(/import\s*\{([^}]+)\}\s*from ['"]\.\/wbel-unit-picker\.v1\.js['"]/);
 assert.ok(shared,name+' uses the shared picker');
 const imports=shared[1].split(',').map(value=>value.trim());
 for(const required of ['wbelUnitPicker','wbelUnitTile'])assert.ok(imports.includes(required),name+' imports '+required);
}
for(const [markup,key] of [[draft,'data-draft-roster'],[form,'data-wbel-data']]){
 const roster=JSON.parse(markup.match(new RegExp(key+'>(.*?)</script>','s'))[1]);
 const row=roster.UN_FF6_P_CLES;assert.equal(row.name,'Celes');
 assert.equal(roster.UN_LW_P_ALIA_01.eligible,false);
 assert.equal(roster.UN_LW_P_ALIA_01.tier,null);
 assert.match(row.portrait,/^\/art\//);assert.ok(row.job);
 assert(Object.values(roster).some(row=>row.eligible===false),'Banned roster records remain available to report on in owner views');
}
assert.doesNotMatch(await html('/party-formation'),/wbel-core-picker|wbel-unit-picker|wbel-draft-picker/);
const toModule=text=>'data:text/javascript;base64,'+Buffer.from(text).toString('base64');
const {wbelUnitMatches,wbelUnitPicker,wbelPickerResults}=await import(toModule(await html('/wbel-unit-picker.v1.js')));
assert.equal(wbelUnitMatches({name:'Étoile',job:'Black Mage'},'etoile mage'),true);
assert.equal(wbelUnitMatches({name:'Aster',job:'Knight'},'aster mage'),false);
const roster=JSON.parse(form.match(/data-wbel-data>(.*?)<\/script>/s)[1]);
const entries=Object.entries(roster);
assert.deepEqual(wbelPickerResults(entries,{query:'alabaster'}),[]);
assert(!wbelPickerResults(entries).some(([,row])=>row.eligible!==true));
const celes=roster.UN_FF6_P_CLES;
const matches=wbelPickerResults(entries,{query:'celes',element:celes.element,tier:celes.tier,group:celes.groups[0]});
assert.equal(matches[0]?.[0],'UN_FF6_P_CLES');
assert.deepEqual(wbelPickerResults(entries,{query:'celes',element:celes.element===1?2:1}),[]);
const costs=wbelPickerResults(entries,{sort:'cost-asc'}).map(([,row])=>row.cost).filter(Number.isInteger);
assert.deepEqual(costs,costs.toSorted((a,b)=>a-b));
const coreScript=await html('/wbel-ui.v2.js');
assert.match(coreScript,/\['I','II','III','IV','V','VI'\]/);
assert.match(coreScript,/data-wbel-ineligible/);
const css=await html('/wbel.v2.css').catch(()=>null) || await (await get('/style.css')).text();
assert.match(css,/wbel-core-slots\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
const picks=async (filters={},email=owner,draft=true)=>{
 const params=new URLSearchParams({view:'party-picks',slot:'unit',...(draft?{'draft-search':'1'}:{}),...filters});
 return get('/wbel/formation?'+params,email);
};
assert.equal((await picks({},null)).status,403);
const allDraft=await (await picks()).json();
assert.equal(allDraft.total,allDraft.items.length);
assert(allDraft.items.every(({id})=>roster[id]?.eligible===true));
assert(!allDraft.items.some(({id})=>id==='UN_LW_P_ALIA_01'));
for(const filters of [
 {q:'!stat_res=poison'},{q:'!buff=poison_atk'},{q:'!break=poison_res'},
 {'wbel-tier':'2',sort:'cost-desc'},{rarity:'UR',element:'Light',elementLogic:'or',sort:'job'}
]){
 const draft=await(await picks(filters)).json(), ordinary=await(await picks(filters,owner,false)).json();
 assert.equal(draft.total,ordinary.total,JSON.stringify(filters));
 assert.deepEqual(draft.items.slice(0,ordinary.items.length).map(({id,kitEvidence})=>({id,...(kitEvidence?{kitEvidence}:{})})),
   ordinary.items.map(({id,kitEvidence})=>({id,...(kitEvidence?{kitEvidence}:{})})),JSON.stringify(filters));
}
const listeners={};
let closed=0,restored=0,prevented=0;
const input={value:'nonempty query',focus(){},addEventListener:(name,fn)=>{listeners[name]=fn;}};
const list={addEventListener(){},querySelectorAll(){return[]}};
const dialog={open:false,querySelector:s=>s.endsWith('query]')?input:s.endsWith('list]')?list:{},
 showModal(){this.open=true;},close(){this.open=false;closed++;listeners.close();},
 addEventListener:(name,fn)=>{listeners[name]=fn;}};
const mounted=wbelUnitPicker(dialog);
mounted.open({focus(){restored++;}});
listeners.keydown({key:'Escape',preventDefault(){prevented++;}});
assert.deepEqual([closed,restored,prevented,input.value],[1,1,1,'nonempty query']);
console.log('WBEL dedicated unit pickers share tiles/search, use portrait/job metadata, and preserve anonymous/public gates.');
