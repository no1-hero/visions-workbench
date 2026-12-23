import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const assets=readdirSync('worker/art').filter(s=>/^stat-[a-z-]+\.svg$/.test(s));
assert.equal(assets.length,23);
assert.ok(assets.includes('stat-reaction-block.svg'));
const drawings=new Set();
for(const name of assets){
 const response=await get('/art/'+name);
 assert.equal(response.status,200,name);
 assert.match(response.headers.get('content-type'),/^image\/svg\+xml/);
 assert.equal(response.headers.get('x-content-type-options'),'nosniff');
 const svg=await response.text();
 assert.match(svg,/<svg\b/);
 if(name.endsWith('-pen.svg'))assert.match(svg,/<circle\b/);
 drawings.add(svg.replace(/<title>.*?<\/title>/g,''));
}
assert.equal(drawings.size,assets.length);
assert.equal((await get('/art/stat-nonexistent.svg')).status,404);
const release=await get('/changelog');
assert.equal(release.status,200);
const html=await release.text();
assert.doesNotMatch(html,/\bv5\.(?:50|53)\b/);
assert.match(html,/Role-based recommendations/);
assert.match(html,/691 raw stat changes/);
for(const name of ['poison','charm','doom','frozen']){
 const response=await get('/art/native-condition-'+name+'.webp');
 assert.equal(response.status,200,name);
 assert.equal(response.headers.get('content-type'),'image/webp');
 assert.equal(Buffer.from(await response.arrayBuffer()).subarray(8,12).toString(),'WEBP');
}
console.log('23 distinct stat icons and native condition art served; penetration SVGs stay circular.');
