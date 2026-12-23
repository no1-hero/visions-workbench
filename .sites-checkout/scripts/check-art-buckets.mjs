import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}));}};
const get=name=>worker.fetch(new Request('https://workshop.test/art/'+name),{DB:db});
const images=['vc-ref-vc-lw-ifrt-01.webp','unit-full-un-lw-p-glms.avif','workshop-leonis-splash-v3.webp','hk-hornet.png'];
await Promise.all(images.map(async name=>{
  const [res,expected]=await Promise.all([get(name),readFile(new URL('../worker/art/'+name,import.meta.url))]);
  assert.equal(res.status,200,name);
  assert.equal(res.headers.get('content-type'), 'image/'+(name.endsWith('.png')?'png':name.endsWith('.avif')?'avif':'webp'));
  assert.equal(res.headers.get('cache-control'),'public, max-age=3600');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),expected,name+' is byte-for-byte the source image');
}));
const old=await worker.fetch(new Request('https://workshop.test/formation-matchup.v4.js'),{DB:db});
const fresh=await worker.fetch(new Request('https://workshop.test/formation-matchup.v6.js'),{DB:db});
assert.equal(old.status,200);assert.equal(fresh.status,200);
assert.equal(await old.text(),await fresh.text(),'public compatibility URL shares payload');
assert.equal((await get('unknown-worker-art-123.webp')).status,404);
console.log('Vision Card, full unit, splash, and custom artwork bytes and public URLs preserved; asset aliases share payloads.');
