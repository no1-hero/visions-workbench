import assert from 'node:assert/strict';
const origin=new URL(process.env.WORKSHOP_TEST_ORIGIN||'http://127.0.0.1:4200/');
assert.equal(origin.hostname,'127.0.0.1','Only test the authorized local Workshop.');
async function request(route,query){
  const url=new URL(route,origin); url.search=new URLSearchParams(query);
  const response=await fetch(url);assert.equal(response.status,200,String(url));return response;
}
for(const route of ['/party-formation','/wbel/formation']){
  const pick=async (slot,q,more={})=>(await request(route,{mode:'4',view:'party-picks',slot,'for-unit':'UN_FF10_P_YUNA','gear-upgrade':'6',q,...more})).json();
  const wrongJob=await pick('gear1','Durandal');
  assert.equal(wrongJob.total,0); assert.match(wrongJob.gearNearMatch.reason,/Summoner of Spira cannot equip/);
  const wrongSlot=await pick('gear1','Reminiscent Hairpin');
  assert.equal(wrongSlot.total,0); assert.match(wrongSlot.gearNearMatch.reason,/slot 3/);
  const filtered=await pick('gear1','Tide Ring',{rarity:'1'});
  assert.equal(filtered.total,0); assert.equal(filtered.gearRecovery.key,'rarity');
  assert.equal(filtered.gearRecovery.total,(await pick('gear1','Tide Ring')).total);
  assert.equal((await pick('gear1','never a real item xyz',{rarity:'1'})).gearRecovery,undefined);
  const card='Pitch-Black Chains of Grudge: Dark Anima';
  const damage={'vc-feature':'physical-dmg-taken'};
  assert.equal((await pick('card1',card,damage)).total,1);
  const sub=await pick('card2',card,damage);
  assert.equal(sub.total,0);assert.match(sub.cardNearMatch.reason,/in Main, not Sub/);
  const attack={'vc-feature':'resistance'};
  for(const slot of ['card1','card2']){
    assert.ok((await pick(slot,'A Blessed Sun Rises',attack)).items.some(row=>row.id==='VC_LW_OBRN_01'));
    assert.equal((await pick(slot,'Duet',attack)).total,0);
  }
}
const positive=await (await request('/vision-cards',{q:'A Blessed Sun Rises','vc-feature':'resistance'})).text();
const negative=await (await request('/vision-cards',{q:'Duet','vc-feature':'resistance'})).text();
assert.match(positive,/Attack Type Res/);assert.match(positive,/A Blessed Sun Rises/);
assert.doesNotMatch(negative,/Duet of Katana and Staff|Duet of Spear and Sword/);
console.log('Formation, WBEL and catalog: legal positives, precise wrong-job/slot/Main explanations, exact-count relaxation, and Attack Type Res positive/nonmatch passed.');
