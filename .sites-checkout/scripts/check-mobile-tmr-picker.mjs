import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=(query={})=>worker.fetch(new Request('https://workshop.test/party-formation?'+new URLSearchParams(query)),{DB});
const html=await(await get()).text();
assert.match(html,/data-party-tmr-actions role="group" aria-label="Sort TMRs" hidden/);
for(const [key,label] of [['spd','Highest AGI'],['hp','Highest HP'],['name','Name A–Z']])
 assert.ok(html.includes('data-tmr-sort="'+key+'" aria-pressed="false">'+label));
const fixture={view:'party-picks',slot:'gear3',q:'Sky-Soaring Boots','for-unit':'UN_LW_P_BELL',unit:'UN_LW_P_BELL'};
for(const [sort,order] of [['spd','desc'],['hp','desc'],['name','asc']]){
 const {items}=await(await get({...fixture,sort,order})).json();
 assert.equal(items[0]?.id,'AF_ACC_LW_ELSR_02_1');
}
const chooser=await readFile('worker/party-member-ux.js','utf8');
assert.match(chooser,/results\.inert=true;results\.setAttribute\('aria-busy','true'\)/);
assert.match(chooser,/cacheKey=requestUrl\.href/);
assert.match(chooser,/request!==sequence\|\|!dialog\.open/);
assert.match(chooser,/scroll:captureScroll\(\)/);
assert.match(chooser,/data-party-tmr-actions/);
console.log('TMR buttons render, named item passes each sort, search guards stale results and remembers scroll.');
