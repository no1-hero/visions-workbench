import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const meta=JSON.parse(await readFile(new URL('../worker/unit-roster-art.json',import.meta.url),'utf8'));
assert.equal(Object.keys(meta).length,369);
assert.equal(Object.values(meta).filter(x=>x.source==='verified-archive').length,366);
assert.equal(Object.values(meta).filter(x=>x.source==='approved-custom').length,2);
assert.deepEqual(meta['un-ff9-p-zdan-01'], {asset:null,pictureId:'ff09zdan_01',source:'missing-exact'});
const src=await readFile(new URL('../dist/server/index.js',import.meta.url));
const {default:worker}=await import('data:text/javascript;base64,'+src.toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB:db});
const cards=[];
const proposals=JSON.parse(await readFile(new URL('../worker/hollow-knight-kits.json',import.meta.url),'utf8'));
for(const [path,count] of [['/units',325],['/custom-units',46]]){
  const html=await (await get(path)).text();
  assert.doesNotMatch(html,/href="\/pages\/un-ff9-p-zdan-01/);
  const matches=[...html.matchAll(/class="card has-art roster-tile" href="\/pages\/([a-z0-9-]+)"[^>]*>\s*<div class="roster-portrait"><img class="unit-art" src="\/art\/([^?]+)\?v=2"/g)];
  assert.equal(matches.length,count,path);
  for(const [,slug,file] of matches){
    assert.equal(proposals[slug]?.portrait??meta[slug]?.asset,file,slug);
    cards.push(slug);
  }
}
assert.equal(new Set(cards).size,371);
assert.ok(cards.includes('un-ff9-p-zdan'));
const zidane=await (await get('/search?q=Zidane&view=results')).text();
assert.match(zidane,/un-ff9-p-zdan/);
assert.doesNotMatch(zidane,/un-ff9-p-zdan-01/);
for(const slug of ['un-lw-p-bell','un-lw-p-mont-10','un-lw-p-strn-10','un-ff15-p-nctt','un-ff9-p-zdan']){
  const response=await get('/art/'+meta[slug].asset);
  assert.equal(response.headers.get('content-type'),'image/webp');
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.toString('ascii',12,16),'VP8X');
  assert.deepEqual([1+bytes.readUIntLE(24,3),1+bytes.readUIntLE(27,3)],[320,320]);
}
console.log('Archive roster thumbnails and all three Workbook portraits verified; only Zidane is listed in browser and search.');
