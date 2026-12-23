import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}));}};
const cardHtml=await (await worker.fetch(new Request('https://workshop.test/party-formation?mode=2&unit=UN_PRS5_P_QUNT&card1=VC_LW_EXIA_02'),{DB})).text();
const panel=[...cardHtml.matchAll(/data-formation-equipped-stats="([^"]+)"/g)].map(x=>JSON.parse(x[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&'))).find(x=>x.name==='Two Dancing on a Holy Night');
assert.ok(panel);
const ele=panel.partyAbility.filter(x=>x.tags.includes('Lightning'));
assert.deepEqual(ele.filter(x=>/^MAG /.test(x.line)).map(x=>x.line),['MAG +70%']);
assert.ok(ele.every(x=>x.jobs.length===0),'the Lightning scope does not inherit the parallel job-group gate');
assert.ok(panel.partyAbility.some(x=>x.jobs.includes('Katana (main job)')&&!x.tags.includes('Lightning')));
const units=[
  {unit:'UN_PRS5_P_QUNT',card1:'VC_LW_EXIA_02'},
  {unit:'UN_LW_P_IBRA',card1:'VC_LW_EURP'},
  {unit:'UN_LW_P_PHBE',card1:'VC_LW_CHCB'},
];
async function report(slot){
  const res=await worker.fetch(new Request('https://workshop.test/api/v1/party-preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({members:units,inspect:slot,mode:'arena'})}),{DB});
  assert.equal(res.status,200);
  return res.json();
}
for(const slot of [1,2]){
  const data=await report(slot);
  assert.ok(data.effects.some(x=>x.counted&&x.source.includes('Two Dancing')&&x.type===23&&x.value===70));
  assert.ok(data.effects.some(x=>x.counted&&x.source.includes('Europa')&&x.type===65&&x.value===35));
}
const light=await report(3);
assert.ok(light.effects.some(x=>!x.counted&&x.source.includes('Two Dancing')&&x.type===23&&x.value===50));
assert.ok(light.effects.some(x=>!x.counted&&x.source.includes('Europa')&&x.type===65&&x.value===25));
console.log('Queen and Ibara receive verified Lightning card bonuses; Light Phoebe remains ineligible.');
