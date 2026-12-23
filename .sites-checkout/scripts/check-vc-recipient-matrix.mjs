import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const query={mode:'2',unit:'UN_LW_P_ELSR','p2-unit':'UN_LW_P_BELL','p3-unit':'UN_LW_P_PHBE',
 card1:'VC_LW_SERL',card2:'VC_FFT_MV1','p2-card1':'VC_LW_CHCB1_01'};
const get=async params=>partyBuilder(new URL('https://workshop.test/party-formation?'+new URLSearchParams(params)),db);
const {vcRecipientMatrix:matrix}=await (await get({...query,view:'party-stats'})).json();
assert(matrix);
for(const [card,slot] of [['Elsirelle','Main'],['Elsirelle','Sub'],['Belle','Main']])assert.match(matrix,new RegExp('vc-recip-badge">'+slot+'</span> Unit [12] '+card));
assert.equal((matrix.match(/class="vc-recip-card"/g)||[]).length,3);
for(const name of ['Elsirelle','Belle','Phoebe'])assert(matrix.includes(name));
assert(matrix.includes('AGI'),matrix);
assert.match(matrix,/data-recipient-state="No"[^>]+no standing party effect/);
assert.match(matrix,/aria-label="Exact party effects"/);
assert.match(await (await get(query)).text(),/party-abilities-dialog[\s\S]*?data-vc-recipient-matrix><section class="vc-recip-panel"/);
console.log('Three exact recipients, three equipped Main/Sub card rows, AGI eligibility, and both complete and refreshed render paths passed.');
