import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';

const head=readFileSync(new URL('../worker/import-buffs.js',import.meta.url),'utf8').split('const import')[0];
const fn=head.match(/function swapFormationSlotFields[\s\S]*?^}/m)?.[0];
assert.ok(fn);
const swap=new Function(fn+';return swapFormationSlotFields')();
const p=new URLSearchParams({
  mode:'1',unit:'UN_LW_P_STRN_02','p2-unit':'UN_FFT_P_GFGR',
  gear1:'weaponA','p2-gear1':'weaponB','gear1-type':'weaponA:assault',
  'p2-gear3-observed':'tmrB:hp22','p2-trust-stones':'stonesB',
  'esper-board':'1,3,4','p2-esper-board':'5,8','support1':'passiveA','p2-reaction':'reactionB',
  'p2-card2':'cardB','p2-sub-rank':'standard','p2-reincarnation':'max',
  'statue-snake':'8',commander:'base','p2-commander-effects':'positionB',inspect:'2'
});
const keys=['unit','gear1','gear1-type','gear3-observed','trust-stones','esper-board','support1','reaction','card2','sub-rank','reincarnation'];
const original=new URLSearchParams(p);
swap(p,1,2,keys);
for(const k of keys){
  assert.deepEqual(p.getAll(k),original.getAll('p2-'+k),k);
  assert.deepEqual(p.getAll('p2-'+k),original.getAll(k),k);
}
swap(p,2,5,keys);
assert.equal(p.get('p5-unit'),'UN_LW_P_STRN_02');assert.equal(p.get('p2-unit'),null);
assert.equal(p.get('p5-esper-board'),'1,3,4');assert.equal(p.get('p2-esper-board'),null);
for(const k of ['mode','statue-snake','commander','p2-commander-effects','inspect'])assert.equal(p.get(k),original.get(k),k);
swap(p,5,2,keys);swap(p,2,1,keys);
assert.deepEqual([...p].sort(),[...original].sort());
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(n){return n.map(()=>({results:[]}))}};
const page=await worker.fetch(new Request('https://test.invalid/party-formation?unit=UN_LW_P_STRN_02&p2-unit=UN_FFT_P_GFGR&mode=4'),{DB:db});
assert.equal(page.status,200);
const html=await page.text();
assert.match(html,/data-formation-move-dialog/);
assert.deepEqual([...html.matchAll(/data-formation-move="(\d+)"/g)].map(m=>m[1]),['1','2']);
console.log('Slot moves preserve both loadouts and leave formation-wide settings untouched.');
