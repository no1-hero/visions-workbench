import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker}=await import('data:text/javascript;base64,'+source.toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(statements){return statements.map(()=>({results:[]}))}};
const origin='https://workshop.test';
const decode=href=>href.replaceAll('&amp;','&');
const get=async path=>{
  const response=await worker.fetch(new Request(new URL(path,origin)),{DB});
  assert.equal(response.status,200,path);
  return response;
};
const roster=async (path,params={})=>{
  const {html}=await (await get(path+'?'+new URLSearchParams({...params,view:'results'}))).json();
  return [...html.matchAll(/class="card has-art roster-tile[^"]*" href="([^"]+)"[^>]* title="([^"]+)"/g)].map(([,href,title])=>({href:decode(href),title}));
};
const header=html=>html.includes('<div class="unit-identity unit-roster-nav" role="group" aria-label="Filtered unit results">')?html:undefined;
const arrows=html=>[...(header(html)||'').matchAll(/<a class="unit-roster-arrow" rel="(prev|next)" href="([^"]+)" aria-label="(Previous|Next) unit: ([^"]+)"/g)]
  .map(([,direction,href,verb,title])=>({direction,href:decode(href),title}));
async function checkNeighbors(entries,index) {
  const current=entries[index];
  const html=await (await get(current.href)).text();
  const expected=[['prev',entries[index-1]],['next',entries[index+1]]].filter(([,entry])=>entry).map(([direction,entry])=>({direction,...entry}));
  assert.deepEqual(arrows(html),expected,current.href);
  for(const {direction,title} of expected){
    const link=[...(header(html)||'').matchAll(/<a class="unit-roster-arrow" rel="(prev|next)"[^>]*>([\s\S]*?)<\/a>/g)].find(x=>x[1]===direction);
    assert.ok(link?.[2].includes('<em class="unit-roster-arrow-name">'+title+'</em>'),title);
    const filename=link[2].match(/<img src="(\/art\/[^"?]+)\?v=2"/)?.[1];
    if(filename) assert.match((await get(filename)).headers.get('content-type'),/^image\//);
  }
  assert.equal((header(html)?.match(/is-unavailable/g)||[]).length,index===0||index===entries.length-1?1:0,current.href);
  return html;
}
const native=await roster('/units',{relation:'NieR:Automata',sort:'name-desc',layout:'horizontal'});
assert.ok(native.length>=3);
const twoB=native.findIndex(row=>row.href.startsWith('/pages/un-nier-p-2b?')||row.title==='2B');
assert.ok(twoB>=0);
const twoBHtml=await checkNeighbors(native,twoB);
assert.match(twoBHtml,/href="\/units\?relation=NieR%3AAutomata&amp;sort=name-desc&amp;layout=horizontal"/);
await checkNeighbors(native,0);
await checkNeighbors(native,native.length-1);
const normal=await roster('/units');
assert.equal(new URL(normal[0].href,origin).searchParams.get('fromRoster'),'');
await checkNeighbors(normal,0);
for(const sort of ['relation','job-group']){
  const grouped=await roster('/units',{sort});
  await checkNeighbors(grouped,Math.floor(grouped.length/2));
}
const custom=await roster('/custom-units',{relation:'Hollow Knight',sort:'name-desc'});
assert.equal(custom.length,3);
for(const index of custom.keys())await checkNeighbors(custom,index);
const poison=await roster('/units',{'kit-match':'poison-inflict',sort:'name-desc',layout:'horizontal'});
assert.ok(poison.length>=2);
assert.match(await checkNeighbors(poison,1),/href="\/units\?kit-match=poison-inflict&amp;sort=name-desc&amp;layout=horizontal"/);
const singleton=await roster('/units',{effect:'Float',q:'Hope'});
assert.equal(singleton.length,1);
assert.equal(header(await (await get(singleton[0].href)).text()),undefined);
const direct=new URL(native[twoB].href,origin).pathname;
for(const path of [direct,direct+'?fromRoster=&fromRosterTab=custom',direct+'?fromRoster=relation%3DHollow+Knight',direct+'?fromRoster=&fromRosterTab=wbel']){
  assert.equal(header(await (await get(path)).text()),undefined,path);
}
console.log('Report arrows match actual visible filtered links and group order, preserve source state, stop at endpoints, cover the Hollow Knight dossier, and stay hidden outside the eligible result set.');
