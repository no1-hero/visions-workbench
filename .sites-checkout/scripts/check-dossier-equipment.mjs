import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const db={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function dossier(slug){
  const response=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB:db});
  assert.equal(response.status,200,slug);
  const html=await response.text();
  assert.match(html,/<a href="#report-reaction-abilities">Reactions<\/a><a href="#report-equipment">Equipment<\/a>/,slug);
  const section=html.match(/data-report-view="report-equipment"[\s\S]*?(?=<\/div>\s*<\/div>\s*<\/div>\s*(?:<dialog|<\/div>))/)?.[0]||
    html.slice(html.indexOf('data-report-view="report-equipment"'),html.indexOf('id="unit-stats-dialog"'));
  assert.match(section,/Trust Master Reward/);
  assert.match(section,/Unit &amp; main-job equipment/);
  return section;
}
const hyoh=await dossier('un-lw-p-hyoo');
assert.match(hyoh,/Panther Helm/);
assert.match(hyoh,/class="vc-action-targeting"/);
assert.match(hyoh,/Main-job benefit/);
assert.doesNotMatch(hyoh,/Prompto.s Camera|Dragon Mail|Lion.s Fang/);
const aranea=await dossier('un-ff15-p-arnt');
assert.match(aranea,/Dragon Mail/);
assert.match(aranea,/Stoss Spear \+5 \(TEST\)/);
assert.doesNotMatch(aranea,/Stoss Spear \+[1-4] \(TEST\)/);
const sterne=await dossier('un-lw-p-strn-10');
assert.match(sterne,/Incarnation/);
assert.match(sterne,/Lion(?:’|'|&#39;)s Fang/);
assert.match(sterne,/Unit-specific benefit/);
console.log('Dossier Equipment tab order, TMR targeting, exact archive restrictions, and variant upgrade deduplication passed.');

for(const [original,test,id,q,synthetic] of [
 ['jokr','jokt','AF_PRS5_DAG_000_5','Rebel Knife','AF_DAG_PRS5_JOKR_2'],
 ['quen','qunt','AF_PRS5_FIS_000_5','Brass Knuckles','AF_FIS_PRS5_QUEN_2'],
 ['volt','vltt','AF_PRS5_SWO_000_6','Rapier','AF_SWO_PRS5_VOLT_2']
])for(const suffix of [original,test]){
 const section=await dossier('un-prs5-p-'+suffix);
 assert.match(section,new RegExp('href="/equipment/'+id+'"[^]*?Signature craftable'));
 assert.ok(!section.includes('href="/equipment/'+synthetic+'"'));
 const params=new URLSearchParams({view:'party-picks',slot:'gear1','for-unit':'UN_PRS5_P_'+suffix.toUpperCase(),'own-equipment':'1',q});
 const picked=await worker.fetch(new Request('https://workshop.test/party-formation?'+params),{DB:db});
 const body=await picked.json();
 assert.match(body.items.find(item=>item.id===id)?.detail||'',/Signature craftable/);
 assert.ok(!body.items.some(item=>item.id===synthetic));
}
const unrelated=await dossier('un-ff15-p-arnt');
assert.doesNotMatch(unrelated,/Signature craftable|Rebel Knife|Brass Knuckles/);
console.log('Signature craftables are discoverable for all six exact variants without synthetic duplicates.');
