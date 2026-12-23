import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const request=path=>worker.fetch(new Request(new URL(path,'https://workshop.test'),{headers:{'oai-authenticated-user-email':'owner@example.test'}}),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});
const count=s=>Number(s.replaceAll(',',''));
async function compare(path, query={}){
 const url=new URL(path,'https://workshop.test');
 for(const [key,value] of Object.entries(query))url.searchParams.set(key,value);
 url.searchParams.set('view','results');
 const res=await request(url.pathname+url.search);
 assert.equal(res.status,200,path);
 const result=await res.json();
 const html=result.visual??result.html;
 const matches=[...html.matchAll(/<details([^>]*data-catalog-spread-compare[^>]*)>([\s\S]*?)<\/details>/g)];
 assert.equal(matches.length,1,path);
 const [,attrs,panel]=matches[0];
 assert.doesNotMatch(attrs,/\sopen(?:\s|=|$)/,'comparison is collapsed by default');
 assert.match(panel,/<caption>[^<]+ distribution<\/caption>/);
 assert.match(panel,/<th scope="col">Current results<\/th><th scope="col">Full catalog<\/th>/);
 const [,a,b]=panel.match(/<tfoot><tr><th scope="row">Total records<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr><\/tfoot>/);
 const [current,full]=[count(a),count(b)];
 const rows=[...panel.matchAll(/<tbody>|<\/tbody>|<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].filter(x=>x[1]&&x[1]!=='Total records');
 for(const [i,total] of [[2,current],[3,full]])assert.equal(rows.reduce((n,row)=>n+count(row[i]),0),total,path);
 const chart=panel.match(/<figure[^>]*data-catalog-share-chart>([\s\S]*?)<\/figure>/)?.[1]??'';
 const meters=[...chart.matchAll(/data-chart-series="(current|baseline)"[^>]*><span>[^<]+<\/span><meter min="0" max="100" value="([^"]+)"/g)];
 for(const [series,denom,cell] of [['current',current,2],['baseline',full,3]]){
   const values=meters.filter(row=>row[1]===series).map(row=>Number(row[2]));
   assert.equal(values.length,denom?rows.length:0,'absent denominator is not rendered as zero');
   values.forEach((value,index)=>assert.equal(value,100*count(rows[index][cell])/denom,'chart matches each exact count and own denominator'));
 }
 if(!current&&full)assert.match(chart,/Current results<\/span><span class="workshop-chart-no-series">No data/);
 const summary=Number(result.summary.match(/^([\d,]+)/)[1].replaceAll(',',''));
 assert.equal(current,summary,path+' must count all matched results, not the visible page');
 return {current,full,panel,rows};
}
for(const [path,q] of [['/units','Slime'],['/custom-units','Ignis'],['/wbel/units','Ildyra'],
 ['/vision-cards','Anima'],['/equipment','Sword'],['/espers','Dark']]){
 const unfiltered=await compare(path);
 const filtered=await compare(path,{q});
 assert.ok(filtered.current>0&&filtered.current<filtered.full,path+' meaningful narrowed set');
 assert.equal(filtered.full,unfiltered.full,path+' query never changes baseline');
 const none=await compare(path,{q:'no-such-name-5213abc'});
 assert.equal(none.current,0,path);
 assert.equal(none.full,filtered.full,path);
 assert.match(none.panel,/No records match the current filters/);
 assert.ok(none.rows.some(row=>count(row[2])===0&&count(row[3])>0),path);
}
const tier=await compare('/wbel/units',{'wbel-tier':'1'});
const banned=await compare('/wbel/units',{'wbel-tier':'banned'});
assert.match(tier.panel,/Baseline: listed WBEL units excluding banned units/);
assert.ok(tier.current>0&&tier.current<tier.full);
assert.match(banned.panel,/all banned units/);
assert.ok(banned.full>0&&banned.full<tier.full);
const needs=await compare('/wbel/units',{'wbel-tier':'review',q:'Ildyra'});
assert.match(needs.panel,/awaiting confirmation/);
assert.equal(needs.full,0);
const preferred=await compare('/equipment'), all=await compare('/equipment',{upgrade:'all'}), page2=await compare('/equipment',{upgrade:'all',page:'2'});
assert.ok(all.full>preferred.full);
assert.equal(all.panel,page2.panel,'comparison does not depend on page');
const noFit=await compare('/vision-cards',{'vc-fit':'team'});
assert.equal(noFit.current,0);
assert.match(noFit.panel,/regardless of team fit or eligibility/);
const html=await (await request('/vision-cards?q=Anima&compare=VC_LW_ANIM_01')).text();
assert.match(html,/data-catalog-spread-compare/);
assert.match(html,/data-(?:catalog-pin|compare-pin)/,'individual item comparison survives');
console.log('Catalog spread comparison: same-scope baseline on six routes, observed full counts on empty and paged results, honest eligibility, and existing item pins.');
const spread=async(path,title)=>{
 const response=await (await request(path+(path.includes('?')?'&':'?')+'view=results')).json();
 const html=response.visual??response.html;
 return [...html.matchAll(/<details[^>]*data-spread-panel="([^"]+)"[^>]*>[\s\S]*?<\/details>/g)].find(r=>r[1]===title)?.[0]??'';
};
const relations=await spread('/units?q=Hope','Relation spread');
assert.match(relations,/data-spread-filter="relation" data-spread-value="Final Fantasy XIII"/);
assert.match(relations,/q=Hope[\s\S]*relation=Final\+Fantasy\+XIII|relation=Final\+Fantasy\+XIII[^"]*q=Hope/);
const audiences=await spread('/vision-cards?q=Anima','Effect audience spread');
assert.match(audiences,/not an eligibility check/);
assert.match(audiences,/Party ability/);
assert.doesNotMatch(audiences,/data-spread-filter=/);
const gearRarity=await spread('/equipment?q=Sword','Rarity spread');
assert.match(gearRarity,/data-spread-filter="rarity"/);
const boardCoverage=await spread('/espers?q=Dark','Board and evocation coverage');
assert.match(boardCoverage,/Board and evocation/);
assert.doesNotMatch(boardCoverage,/data-spread-filter=/);
console.log('Additional panels: real Relation and rarity click paths, informational card audience and Esper archive coverage.');
