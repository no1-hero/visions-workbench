import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import worker from '../dist/server/index.js';

const owner='fixture@example.test';
const DB={prepare(){return {bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:owner};
const request=(route,filters={},privateRoute=false)=>worker.fetch(new Request('https://workshop.test'+route+'?'+new URLSearchParams(filters),{
  headers:privateRoute?{'oai-authenticated-user-email':owner}:{}}),env);
const html=async(route,privateRoute=false)=>{
  const response=await request(route,{mode:'4'},privateRoute);
  assert.equal(response.status,200,route);return response.text();
};
const regular=await html('/party-formation');
const league=await html('/wbel/formation',true);
const draft=await html('/wbel/draft',true);
for(const page of [regular,league]){
  const panel=page.split('data-party-unit-filters hidden>')[1].split('data-party-esper-filters')[0];
  assert.doesNotMatch(panel,/<select\b/);
  assert.match(panel,/name="picker-rarity" value="UR"[^>]+aria-label="Rarity: UR"[^>]*><span><img src="\/art\/UR_32.webp"/);
  assert.match(panel,/name="picker-sort" value="cost-asc"/);
  assert.match(panel,/name="picker-exact-job" value="Dragoon"/);
  assert.match(panel,/name="picker-job-slot" value="sub"/);
  assert.match(panel,/type="search" data-unit-choice-query/);
  assert.match(panel,/type="checkbox" name="picker-jobGroup" value="Katana"/);
  assert.match(panel,/type="checkbox" name="picker-element" value="Ice"/);
  assert.equal(panel.includes('name="picker-wbel-tier"'),page===league);
}
const draftPanel=draft.split('id="wbel-draft-picker"')[1].split('</dialog>')[0];
assert.doesNotMatch(draftPanel,/<select\b/);
assert.match(draftPanel,/type="radio" name="wbel-tier" data-wbel-picker-tier value="3"/);
assert.match(draftPanel,/type="radio" name="draft-availability" value="drafted"/);
assert.match(draftPanel,/type="radio" name="draft-filter-rarity" value="UR"/);
const query=async(route,filters={},privateRoute=false)=>{
  const response=await request(route,{view:'party-picks',slot:'unit',...filters},privateRoute);
  assert.equal(response.status,200);return response.json();
};
const o=await query('/party-formation',{q:'Joker',rarity:'UR'});
const j=o.items.find(item=>item.id==='UN_PRS5_P_JOKR');
assert.match(j.detail,/\bCost 90\b/);
const l=await query('/wbel/formation',{q:'Joker',rarity:'UR','wbel-tier':'1'},true);
assert.deepEqual(l.items.map(item=>item.id),['UN_PRS5_P_JOKR']);
assert.match(l.items[0].detail,/T1 · 110 WBEL cost/);
assert.equal((await query('/wbel/formation',{q:'Joker','wbel-tier':'2'},true)).total,0);
assert.equal((await query('/wbel/formation',{q:'Alaya the Alabaster'},true)).total,0);
const bronwell={q:'Bronwell','exact-job':'Dragoon','job-slot':'sub','equip-class':'3'};
assert.equal((await query('/party-formation',bronwell)).items[0]?.id,'UN_LW_P_BRWL');
assert.equal((await query('/party-formation',{...bronwell,'job-slot':'main'})).total,0);
const css=await readFile(new URL('../worker/style.css',import.meta.url),'utf8');
assert.match(css,/\.unit-picker-radio-option>input:focus-visible\+span/);
assert.match(css,/\.unit-picker-radio-option>span,\.unit-picker-choice>summary,\.unit-picker-find>input\{min-block-size:44px\}/);
console.log('Regular, WBEL and Draft unit picker controls avoid native selects. Confirmed Joker exact variant, 90 game vs 110 WBEL cost, tier and ban policy, Bronwell exact-job slot/equipment, and focus/touch styles.');

const main=await readFile(new URL('../worker/workshop-filter-state.js',import.meta.url),'utf8');
const mount=runInNewContext(main+'\nworkshopUnitPickerControls');
const listeners={},groupListeners={},queryListeners={};
const search={value:'',addEventListener:(event,fn)=>{queryListeners[event]=fn;}};
const labels=[{title:'Étoile',hidden:false},{title:'Knight',hidden:false}],chosen={value:'Knight',closest:()=>labels[1]};
const stateLabel={textContent:''},noMatch={hidden:true};
const group={open:false,addEventListener:(event,fn)=>{groupListeners[event]=fn;},
 querySelector:s=>s.includes('query')?search:s.includes('empty')?noMatch:s.includes('value')?stateLabel:chosen,
 querySelectorAll:()=>labels};
const job={value:''},slots=['','main','sub'].map(value=>({value,dataset:{filterDefault:''},checked:value==='sub'}));
const root={querySelector:()=>job,querySelectorAll:s=>s.includes('job-slot')?slots:[group],
 addEventListener:(event,fn)=>{listeners[event]=fn;}};
mount(root);
assert.equal(stateLabel.textContent,'Knight');
assert.deepEqual(slots.map(input=>[input.disabled,input.checked]),[[true,true],[true,false],[true,false]]);
job.value='Dragoon';listeners.input();
assert(slots.every(input=>!input.disabled));
search.value='etoile';queryListeners.input();
assert.deepEqual(labels.map(label=>label.hidden),[false,true]);assert.equal(chosen.value,'Knight');
search.value='impossible';queryListeners.input();assert.equal(noMatch.hidden,false);
groupListeners.toggle();assert.equal(search.value,'');assert(labels.every(label=>!label.hidden));
console.log('Search filters choices without deselecting them; an absent exact job resets and disables its companion slot filter.');
