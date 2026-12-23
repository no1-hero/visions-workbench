import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import worker from '../dist/server/index.js';
const owner='formation-fixture@example.test';
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:owner};
const query='?unit=UN_LW_P_LSWL&p2-unit=UN_FF5_P_LENA&mode=4';
const choices=[['','All roles'],['dps','DPS'],['healer','Healer'],['tank','Tank']];
for(const path of ['/party-formation','/wbel/formation']){
 const url='https://workshop.test'+path+query;
 const request=(suffix='',auth=true)=>worker.fetch(new Request(url+suffix,{headers:auth?{'oai-authenticated-user-email':owner}:{}}),env);
 const response=await request();
 assert.equal(response.status,200);
 const html=await response.text();
 const group=html.match(/role="group" aria-label="Filter recommendations by role">([\s\S]*?)<\/div>/)?.[1];
 assert.ok(group,path);
 assert.equal((group.match(/data-formation-role-filter/g)||[]).length,4);
 for(const [key,label] of choices)assert.ok(group.includes('data-formation-role-filter="'+key+'" aria-pressed="'+(key==='')+'">'+label+'<'),path+' '+label);
 assert.doesNotMatch(group,/<select/);
 assert.match(group,/<button type="button"/);
 assert.match(html,/data-recommendation-role="healer"/);
 assert.match(html,/data-recommendation-role="dps"/);
 assert.match(html,/data-formation-role-empty role="status" hidden/);
 const stats=await(await request('&view=party-stats')).json();
 assert.match(stats.job25Recommendations,/Filter recommendations by role/);
 if(path.startsWith('/wbel'))assert.equal((await request('',false)).status,403);
}
const client=await readFile('worker/import-buffs.js','utf8');
const section=client.slice(client.indexOf("  let recommendationRoleFilter='';"),client.indexOf('  const formationEditor='));
assert.match(section,/addEventListener\('click'/);
const makeButtons=()=>choices.map(([id])=>({dataset:{formationRoleFilter:id},attrs:{},
 setAttribute(key,value){this.attrs[key]=value;},closest(){return this;}}));
const panels=['dps','healer'].map(role=>({dataset:{recommendationRole:role},hidden:false,querySelectorAll(){return []},querySelector(){return null}}));
const state={options:makeButtons(),empty:{hidden:true}};
const root={
 contains(node){return state.options.includes(node);},
 querySelectorAll(sel){return sel.includes('role-filter')?state.options:panels;},
 querySelector(){return state.empty;},
 addEventListener(kind,handler){assert.equal(kind,'click');state.click=handler;}
};
const painting=runInNewContext(section+'\npaintRecommendationRoles;', {job25Recommendations:root});
const check=(choice,visible,empty)=>{
 assert.deepEqual(state.options.filter(b=>b.attrs['aria-pressed']==='true').map(b=>b.dataset.formationRoleFilter),[choice]);
 assert.deepEqual(panels.filter(p=>!p.hidden).map(p=>p.dataset.recommendationRole),visible);
 assert.equal(state.empty.hidden,!empty);
};
const select=key=>state.click({target:state.options.find(btn=>btn.dataset.formationRoleFilter===key)});
painting();check('',['dps','healer'],false);
select('healer');check('healer',['healer'],false);
state.options=makeButtons();painting();check('healer',['healer'],false);
select('tank');check('tank',[],true);
select('');check('',['dps','healer'],false);
assert.match(client,/focused\?\.dataset\.formationRoleFilter/);
assert.match(client,/find\(option=>option\.dataset\.formationRoleFilter===focusedRoleFilter\)\?\.focus/);
const css=await readFile('worker/formation-redesign.css','utf8');
assert.match(css,/formation-role-options button\{min-block-size:44px;min-inline-size:44px/);
assert.match(css,/formation-role-options button:focus-visible/);
assert.match(css,/max-width:420px.*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
console.log('Normal/WBEL render the same role buttons on initial and refreshed views; selection, empty state, reset, redraw persistence, focus, and role filtering checks pass.');
