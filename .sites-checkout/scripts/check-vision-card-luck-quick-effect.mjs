import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,cardIndex,vcFind,vcFilterParams}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport {cardIndex,vcFind,vcFilterParams};').toString('base64'));
const db={prepare(){return{bind(){return this;},async first(){return null;},async all(){return{results:[]};}};},async batch(q){return q.map(()=>({results:[]}));}};
const request=async path=>{
  const url=new URL(path,'https://workshop.test');
  const res=await worker.fetch(new Request(url),{DB:db});
  if(res.status!==303)return res;
  return worker.fetch(new Request(new URL(res.headers.get('location'),url)),{DB:db});
};
const panel=/<div class="vc-featured-group" role="group" aria-label="Stats and utility">[^]*?data-vc-feature="luck"/;
const {records}=await cardIndex();
const ids=vcFind(Object.values(records),vcFilterParams(new URLSearchParams('vc-feature=luck'))).map(x=>x.id).sort();
assert(ids.includes('VC_FF7AC_MV2'),'The Back of a Hero has a Luck effect');
assert(!ids.includes('VC_FF7_MV3'),'Gears of a New Fate raw Luck does not qualify');
assert(ids.every(id=>records[id].effects.some(x=>x.effectType===27&&x.calculation===2)));
for(const route of ['/vision-cards?vc-feature=luck','/party-formation','/unit-builder']){
  const res=await request(route);
  assert.equal(res.status,200);
  assert.match(await res.text(),panel,route);
}
for(const path of ['/party-formation','/unit-builder'])for(const slot of ['card1','card2']){
  const f=await (await request(path+'?view=party-picks&slot='+slot+'&vc-feature=luck')).json();
  assert(f.items.some(x=>x.id==='VC_FF7AC_MV2'));
  assert(!f.items.some(x=>x.id==='VC_FF7_MV3'));
  assert(f.items.every(x=>ids.includes(x.id)));
  const both=await (await request(path+'?view=party-picks&slot='+slot+'&vc-feature=luck&vc-feature=agi')).json();
  assert(both.items.some(x=>x.id==='VC_FF7AC_MV2'));
  assert(both.items.length<f.items.length);
}
console.log('Luck in Stats & Utility: '+ids.length+' exact catalog matches; raw-only negative control, both picker slots and AND with Agility verified.');
