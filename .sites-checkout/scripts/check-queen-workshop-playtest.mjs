import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const DB={prepare(){return {bind(){return this;},async first(){return null;}};},async batch(rows){return rows.map(()=>({results:[]}));}};
const origin='https://workshop.test';
function get(path,init){return worker.fetch(new Request(origin+path,init),{DB});}
const original='UN_PRS5_P_QUEN', test='UN_PRS5_P_QUNT';
const stat=(report,key)=>report.permanent.stats.find(row=>row.key===key);
const basics=({sources})=>sources.filter(row=>['Unit record','Max job rank projection','Workshop playtest · Basic adjustment'].includes(row.source)).reduce((sum,row)=>sum+row.value,0);
async function report(id,reincarnation='off',support1){
  const res=await get('/api/v1/party-preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({members:[{unit:id,reincarnation,support1}]})});
  assert.equal(res.status,200);
  return res.json();
}
const latest=await report(test);
assert.deepEqual(['hp','atk','mag'].map(key=>basics(stat(latest,key))),[4050,340,464]);
const base=await report(original);
assert.deepEqual(['hp','atk','mag'].map(key=>basics(stat(base,key))),[3500,309,319]);
assert.equal(stat(await report(test,'max'),'hp').value-stat(latest,'hp').value,6300);
const raw=await (await get('/api/v1/units/'+test)).json();
assert.deepEqual(['hp','atk','mag'].map(key=>raw.statsByTier.at(-1)[key]),[2458,163,202]);
const testProfile=await (await get('/pages/un-prs5-p-qunt')).text();
assert.match(testProfile,/Workshop playtest stats\. Live game stats are unchanged\./);
const basicHTML=testProfile.match(/class="client-base-stats">([^]*?)<\/section>/)?.[1];
for(const [label,value] of [['HP','4,050'],['ATK','340'],['MAG','464']])assert.ok(basicHTML.includes('<dt>'+label+'</dt><dd>'+value+'</dd>'));
const formation=await (await get('/party-formation?mode=2&unit='+test)).text();
assert.match(formation,/Job Lv\. Bonus[\s\S]+Workshop playtest/);
console.log('Queen TEST Workshop Basic 4,050 HP, 340 ATK, 464 MAG reaches dossiers and Formation; archive/native Queen and reincarnation are unchanged.');
const queenPiercingPath='/party-formation?mode=2&unit='+test+'&support1=SK_UES_C_PRS5_QUNT&vision-mastery=0';
const queenPiercing=await (await get(queenPiercingPath)).text();
assert.doesNotMatch(queenPiercing,/aria-label="Attack-only piercing"/);
for(const key of ['def-pen','spr-pen','unit-pen']){
  assert.match(queenPiercing,new RegExp('data-stat-detail-row="'+key+'"'));
}
assert.doesNotMatch(queenPiercing,/data-stat-detail-row="area-pen"/,'Mafreidyne is not permanent piercing');
assert.doesNotMatch(await (await get('/party-formation?mode=2&unit='+original)).text(),/Mafreidyne<\/strong> · Area Attack Res Piercing Rate \+40/);
console.log('Queen TEST shows equipped DEF/SPR/Unit +40 without a separate attack-only report.');
for(const id of [test,original]){
  const out=await (await get('/party-formation?mode=2&unit='+id+'&vision-mastery=0')).text();
  for(const key of ['magic-pen','strike-pen']){
    if(id!==test||key==='strike-pen')
      assert.match(out,new RegExp('data-stat-key="'+key+'"[^>]*><dt[^>]*>[\\s\\S]*?</dt><dd aria-label="No permanent bonus recorded">—</dd>'));
    assert.match(out,new RegExp('data-stat-detail-row="'+key+'"'));
  }
  assert.doesNotMatch(out,/data-stat-(?:key|detail-row)="(?:slash|pierce|missile)-pen"/);
}
const oldSupport='SK_LW_BEA_P_2', upgrade='SK_WORKSHOP_PRS5_QUNT_PHANTOM_SPIRIT';
assert.equal(stat(latest,'magic-pen')?.value,20);
assert.equal(stat(latest,'strike-pen')?.value||0,0);
const equipped=await report(test,'off',upgrade);
assert.equal(stat(equipped,'strike-pen')?.value,40);
assert.equal(stat(equipped,'mag').value-stat(latest,'mag').value,111);
assert.equal(stat(await report(test,'off',oldSupport),'strike-pen')?.value,40,'existing builds inherit the upgrade');
assert.equal(stat(await report(original,'off',oldSupport),'strike-pen')?.value||0,0);
assert.equal(stat(base,'magic-pen')?.value||0,0);
assert.match(testProfile,/Phantom Thieves’ Spirit/);
assert.doesNotMatch(await (await get('/pages/un-prs5-p-quen')).text(),/Phantom Thieves’ Spirit/);
const ma=await (await get('/api/v1/abilities/SK_MA_PRS5_QUNT')).json();
assert.ok(ma.data.replace.some(row=>row.skill_base===oldSupport&&row.skill_after===upgrade));
console.log('Queen TEST mastery: Magic Pen +20; equipped Phantom Thieves’ Spirit: MAG +111 and Strike Pen +40; legacy builds resolve it and regular Queen is unchanged.');
