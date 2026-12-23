import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=query=>worker.fetch(new Request('https://workshop.test/party-formation?'+new URLSearchParams(query)),{DB});
const report=async query=>(await (await get({view:'party-stats',...query})).json()).formationCost;

const empty=await report({});
assert.deepEqual(empty,{total:0,units:0,cards:0,espers:0,totalWithEspers:0,missingUnits:0,missingCards:0,missingEspers:0});
const base={mode:2,unit:'UN_LW_P_AKST',card1:'VC_LW_AKST'};
const single=await report({...base,esper:'UN_LW_S_ODIN_01'});
assert.equal(single.espers,40);
assert.equal(single.missingEspers,0);
assert.equal(single.total,single.units+single.cards);
assert.equal(single.totalWithEspers,single.total+40);
const preview=await (await get({...base,esper:'UN_LW_S_ODIN_01'})).text();
assert.match(preview,/>Unit \+ VC cost<\/dt>/);
assert.match(preview,/<dt>Espers<\/dt><dd data-formation-cost="espers">40<\/dd>/);
assert.match(preview,/<dt[^>]*>Total with Espers<\/dt><dd data-formation-cost="totalWithEspers">[\d,]+<\/dd>/);
const duplicate=await report({...base,esper:'UN_LW_S_ODIN_01','p2-unit':'UN_LW_P_ELDE','p2-esper':'UN_LW_S_ODIN_01'});
assert.equal(duplicate.espers,40);
const fourth={'p4-unit':'UN_LW_P_ELDE','p4-esper':'UN_LW_S_ODIN'};
assert.equal((await report({...base,...fourth})).espers,0);
assert.equal((await report({...base,...fourth,mode:1})).espers,40);
assert.equal((await report({...base,'p2-esper':'UN_LW_S_ODIN'})).espers,0);
console.log('Esper cost verified with active slots, empty slots and duplicates; existing unit + VC total unchanged.');
