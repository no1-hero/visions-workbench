import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code=await readFile('dist/server/index.js');
const {default:worker}=await import('data:text/javascript;base64,'+code.toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=(path,method='GET')=>worker.fetch(new Request('https://workshop.test'+path,{method}),{DB});
for(const path of ['/','/vision-cards','/units','/party-formation','/equipment','/map-browser']){
  const res=await get(path);
  assert.equal(res.status,200,path);
  assert.match(await res.text(),/<link rel="icon" href="\/workshop-crystal\.v1\.svg" type="image\/svg\+xml" sizes="any">/,path);
}
const img=await get('/workshop-crystal.v1.svg');
assert.equal(img.status,200);
assert.equal(img.headers.get('content-type'),'image/svg+xml');
assert.equal(img.headers.get('x-content-type-options'),'nosniff');
assert.match(img.headers.get('content-security-policy'),/sandbox/);
const source=await img.text();
assert.equal(source,await readFile('worker/workshop-crystal.svg','utf8'));
assert.doesNotMatch(source,/<(?:script|foreignObject)|\b(?:href|onload)=/i);
const head=await get('/workshop-crystal.v1.svg','HEAD');
assert.equal(head.status,200);
assert.equal(await head.text(),'');
assert.equal((await get('/wbel')).status,404);
console.log('Workshop crystal linked across six routes; standalone SVG, HEAD and visitor privacy pass.');
const dossier=await get('/pages/un-lw-p-vrrf');
assert.equal(dossier.status,200);
assert.match(await dossier.text(),/<dt>Main Job<\/dt><dd>(?:<a[^>]*>)?<span class="inline-archive-reference"[^>]*><img src="\/art\/job-group-[^"]+"[^>]*>[^<]*Sworn Eight/);
