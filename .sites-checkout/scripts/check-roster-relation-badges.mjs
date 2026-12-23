import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {default:worker}=await import('data:text/javascript;base64,'+(await readFile('dist/server/index.js')).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=(path,args)=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(args)),{DB});
async function result(path,args){
 const r=await get(path,{view:'results',...args});
 assert.equal(r.status,200);
 return r.json();
}
const tested=[
 {path:'/units',q:'Hope',relation:'Final Fantasy XIII'},
 {path:'/custom-units',q:'Edea',relation:'Final Fantasy VIII'}
];
for(const {path,q,relation} of tested)for(const layout of ['horizontal','vertical']){
 const response=await result(path,{layout,q,sort:'name-desc'});
 const tile=[...response.html.matchAll(/<article class="roster-tile-group">([\s\S]*?)<\/article>/g)].find(x=>x[1].includes('data-roster-relation-link')&&x[1].includes(relation))?.[1];
 assert.ok(tile,path+' '+layout+' '+relation);
 const [main,badge]=[...tile.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map(x=>x[0]);
 assert.match(main,/href="\/pages\//,'portrait opens dossier');
 assert.doesNotMatch(main,/data-roster-relation-link/,'independent accessible link, not nested');
 assert.match(badge,/role="button" aria-pressed="false"/);
 assert.match(badge,/data-spread-filter="relation" data-spread-value="/);
 const href=new URL(badge.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'),'https://workshop.test');
 assert.equal(href.pathname,path);
 for(const [k,v] of Object.entries({q,layout,sort:'name-desc',relation}))assert.equal(href.searchParams.get(k),v,k);
 const selected=await result(path,Object.fromEntries(href.searchParams));
 assert.match(selected.html,/data-roster-relation-link\s+data-spread-filter="relation"/);
 const clear=selected.html.match(/<a\b[^>]*class="roster-relation roster-relation-link"[\s\S]*?aria-pressed="true"[\s\S]*?<\/a>/)?.[0];
 assert.ok(clear);
 const reset=new URL(clear.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&'),'https://workshop.test');
 assert.equal(reset.searchParams.has('relation'),false);
 assert.equal(reset.searchParams.get('q'),q);
}
const css=await readFile('worker/style.css','utf8'), client=await readFile('worker/import-buffs.js','utf8');
assert.match(css,/\.roster-browser \.roster-relation-link\{min-block-size:44px/);
assert.match(client,/data-roster-relation-link[^\n]*\n\s*liveFilters\.elements\.namedItem\('relation'\)\?\.focus/);
console.log('Roster relation labels are independent and toggle the exact existing relation on public and custom lists in both layouts.');
const owner={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const acct={'oai-authenticated-user-email':'owner@example.test'};
for(const [path,prefix] of [['/party-formation','picker-'],['/wbel/formation','picker-'],['/wbel/draft','draft-filter-']]){
 const http=await worker.fetch(new Request('https://workshop.test'+path,{headers:acct}),owner);
 assert.equal(http.status,200,path);
 const body=await http.text();
 const strips=[...body.matchAll(/class="formation-unit-filter-tools">([\s\S]*?)<details class="gear-filters formation-secondary-unit-filters"/g)].map(row=>row[1]);
 assert.ok(strips.length,path);
 assert.ok(strips.some(strip=>['rarity','cost'].every(key=>strip.includes('name="'+prefix+key+'"'))),path+' Rarity and cost are directly available');
 assert.doesNotMatch(body,new RegExp('name="'+prefix+'portrait"'));
 assert.ok(strips.some(strip=>strip.includes('name="'+prefix+'relation"')),path+' Relation is directly in the sort row '+strips.map(strip=>strip.match(/name="[^"]*relation"/)?.[0]));
}
for(const [path,draft] of [['/party-formation',false],['/wbel/formation',false],['/wbel/formation',true]]){
 const params=new URLSearchParams({view:'party-picks',slot:'unit',q:'Hope',relation:'Final Fantasy XIII',...(draft?{'draft-search':'1'}:{})});
 const response=await worker.fetch(new Request('https://workshop.test'+path+'?'+params,{headers:acct}),owner);
 assert.equal(response.status,200,path);
 const data=await response.json();
 assert.ok(data.items.length>0,path);
 assert.ok(data.items.some(row=>row.id==='UN_FF13_P_HOPE'),path+' keeps exact collab+name match');
 params.set('relation','Final Fantasy VIII');
 const other=await(await worker.fetch(new Request('https://workshop.test'+path+'?'+params,{headers:acct}),owner)).json();
 assert.ok(!other.items.some(row=>row.id==='UN_FF13_P_HOPE'),path+' excludes another collab');
}
console.log('Formation and WBEL expose Relation directly, retaining exact collab and name filters with eligibility enforced.');
