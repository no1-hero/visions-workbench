import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const custom=await(await get('/custom-units')).text();
const standard=await(await get('/units')).text();
for(const key of ['igns','glds']){
  assert.match(custom,new RegExp('href="/pages/un-ff15-p-'+key+'"'));
  assert.doesNotMatch(standard,new RegExp('href="/pages/un-ff15-p-'+key+'"'));
}
const refs={arnt:'44edefa6c75c2b75',nctt:'c00c9dbff2f0d0b6',prmt:'bda8048078946ac6'};
for(const [key,hash] of Object.entries(refs)){
  assert.match(custom,new RegExp('href="/pages/un-ff15-p-'+key+'"'));
  const asset='ff15'+key+'-master.webp';
  const rosterAsset='unit-roster-un-ff15-p-'+key+'.webp';
  const card=[...custom.matchAll(/<a class="card has-art roster-tile"[^>]*>[\s\S]*?<\/a>/g)].map(m=>m[0])
    .find(html=>html.includes('/pages/un-ff15-p-'+key+'"'));
  assert.ok(card?.includes('src="/art/'+rosterAsset+'?v=2"'), key+' uses the exact TEST portrait on the browser card');
  const response=await get('/art/'+asset);
  assert.equal(response.status,200);
  assert.ok(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex').startsWith(hash));
  assert.doesNotMatch(standard,new RegExp('src="/art/'+asset.replace('.','\\.')+'(?:\\?v=2)?"'));
}
for(const key of ['arna','ncts','prmp']){
  assert.match(standard,new RegExp('href="/pages/un-ff15-p-'+key+'"'));
  assert.doesNotMatch(custom,new RegExp('href="/pages/un-ff15-p-'+key+'"'));
}
console.log('FFXV TEST browser portraits use each archive variant; original master assets remain intact.');
