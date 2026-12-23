import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const request=path=>worker.fetch(new Request(new URL(path,'https://workshop.test'),{headers:{'oai-authenticated-user-email':'owner@example.test'}}),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
async function charts(path){
  const url=new URL(path,'https://workshop.test');
  url.searchParams.set('view','results');
  const response=await request(url.pathname+url.search);
  assert.equal(response.status,200);
  const result=await response.json();
  return {summary:result.summary,html:result.visual??result.html};
}
function buttons(html,title){
  const panel=html.split('<summary>'+title+'</summary>')[1]?.split('</details>')[0]??'';
  return [...panel.matchAll(/<a href="([^"]+)" role="button" aria-pressed="(true|false)" aria-label="([^"]+)" data-spread-filter="([^"]+)" data-spread-value="([^"]+)"/g)]
    .map(([,href,pressed,label,key,value])=>({href:new URL(href.replaceAll('&amp;','&'),'https://workshop.test'),pressed:pressed==='true',label,key,value}));
}
async function toggle(path,title,key,{query,protectedParameter}={}){
  const first=await charts(path), before=buttons(first.html,title);
  const target=before.find(button=>button.key===key&&!button.pressed);
  assert.ok(target,path+' regular bar exists: '+JSON.stringify(before));
  const roster=/^\/(?:units|custom-units|wbel\/units)\?/.test(path);
  assert.match(target.label,roster?/^Filter by .+: \d+ of \d+, [\d.]+%$/:/^Filter by .+: \d+ of \d+(?:, [\d.]+%)?$/);
  assert.ok(!target.href.searchParams.has('view'));
  assert.ok(!target.href.searchParams.has('page'),'click always returns to page 1');
  assert.equal(target.href.searchParams.get(key),target.value);
  if(query)assert.equal(target.href.searchParams.get('q'),query);
  if(protectedParameter)assert.equal(target.href.searchParams.get(protectedParameter[0]),protectedParameter[1]);
  const after=await charts(target.href), same=buttons(after.html,title).find(row=>row.value===target.value);
  assert.ok(same?.pressed,path+' same category stays pressed');
  assert.ok(!same.href.searchParams.has(key),'repeat click clears the matching filter');
  const cleared=await charts(same.href);
  assert.equal(cleared.summary.replace(/ · \d+[–-]\d+$/,''),first.summary.replace(/ · \d+[–-]\d+$/,''));
}
await toggle('/units?q=Slime&layout=horizontal','Job group spread','jobGroup',{query:'Slime',protectedParameter:['layout','horizontal']});
await toggle('/units?q=Black&layout=vertical','Element spread','element',{query:'Black'});
await toggle('/custom-units?q=Ignis','Element spread','element',{query:'Ignis'});
await toggle('/wbel/units?q=Ildyra&wbel-tier=1','Element spread','element',{query:'Ildyra',protectedParameter:['wbel-tier','1']});
await toggle('/vision-cards?q=Anima&compare=VC_LW_ANIM_01','Rarity spread','rarity',{query:'Anima',protectedParameter:['compare','VC_LW_ANIM_01']});
await toggle('/equipment?q=Sword&upgrade=all','Equipment type spread','category',{query:'Sword',protectedParameter:['upgrade','all']});
await toggle('/espers?q=Dark&sort=name','Element spread','element',{query:'Dark',protectedParameter:['sort','name']});
const base=await charts('/units?q=Slime');
assert.equal(buttons(base.html,'Job group spread').length,17);
assert.equal(buttons(base.html,'Transcendence track spread').length,0,'no real track facet');
assert.equal(buttons((await charts('/cosmetics')).html,'Artwork coverage').length,0,'out of scope');
assert.equal(buttons((await charts('/units?q=does-not-exist-a4eee')).html,'Job group spread').length,0);
const first=await charts('/equipment');
const second=await charts('/equipment?page=2');
assert.deepEqual(buttons(first.html,'Equipment type spread'),buttons(second.html,'Equipment type spread'),'counts/links are based on full filtered records, not one page');

// Run the real delegated keyboard/click code with a small DOM fixture.
const client=await readFile('worker/import-buffs.js','utf8');
const slice=client.slice(client.indexOf('  const rosterVisual='),client.indexOf('  const refresh = async (params',client.indexOf('  const rosterVisual=')));
assert.ok(slice.includes('spreadButton'));
const listeners={}, fields=[{name:'q',type:'search',value:'Slime'},{name:'jobGroup',type:'hidden',value:''},{name:'rarity',type:'select-one',value:'',options:[{value:''},{value:'4'}]}];
let scheduled=0, consumed=0;
const doc={addEventListener:(type,fn)=>{listeners[type]=fn;}};
const target=(key,value)=>({dataset:{spreadFilter:key,spreadValue:value},closest:s=>s==='[data-spread-filter]'?button:null});
let button=target('jobGroup','Sword');
const click=(options={})=>listeners.click({target:button,button:0,preventDefault:()=>consumed++,...options});
runInNewContext(slice,{unitRoster:false,URLSearchParams,filterURL:()=>new URL('https://workshop.test/equipment'),liveFilters:{hasAttribute:key=>key==='data-reference-filters'},results:{contains:node=>node===button,querySelectorAll:()=>[]},document:doc,controls:fields,schedule:()=>scheduled++});
click();
assert.equal(fields[1].value,'Sword');
assert.equal(fields[0].value,'Slime');
assert.equal(scheduled,1);
click({ctrlKey:true});
assert.equal(scheduled,1,'modified click uses normal link');
button.click=()=>click();
listeners.keydown({target:button,key:' ',preventDefault:()=>consumed++});
assert.equal(fields[1].value,'');
assert.equal(scheduled,2,'keyboard Space activates the same filter exactly once');
listeners.keydown({target:button,key:' ',repeat:true,preventDefault:()=>consumed++});
assert.equal(scheduled,2,'holding Space does not toggle repeatedly');
button=target('rarity','3');
click();
assert.equal(scheduled,2,'invalid select value cannot masquerade as a facet');
button=target('rarity','4');
click();
assert.equal(fields[2].value,'4','real select is updated via same route');
assert.equal(scheduled,3);
assert.equal(consumed,5);
console.log('Clickable spreads: exact existing facet buttons, accessible keyboard toggle, preserved search/compare/layout, unchanged read-only summaries, and no per-page counts.');
