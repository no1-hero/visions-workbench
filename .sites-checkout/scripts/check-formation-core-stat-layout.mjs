import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';

const db={
  prepare(){return{bind(){return this},async first(){return null}}},
  async batch(statements){return statements.map(()=>({results:[]}))}
};
const root='https://workshop.test';
const fetchPage=(path,params)=>worker.fetch(new Request(root+path+'?'+new URLSearchParams(params)),{DB:db});
function groups(markup){
  return Object.fromEntries([...markup.matchAll(/<dl class="formation-core formation-core-family" aria-label="([^"]+)">([\s\S]+?)<\/dl>/g)].map(([,label,block])=>[label,[...block.matchAll(/data-stat-key="([a-z-]+)"/g)].map(m=>m[1])]));
}
for(const [unit,mainStat,mode] of [
  ['UN_LW_P_RFAL','atk','4'],['UN_LW_P_RFAL','atk','1'],
  ['UN_FF5_P_EXDT','mag','4'],['UN_LW_P_GLMS','atk','4']
]){
  const response=await fetchPage('/party-formation',{unit,mode,view:'party-stats'});
  assert.equal(response.status,200);
  const {formationCards,html}=await response.json();
  const layouts=groups(formationCards[0]);
  assert.equal(layouts.Offense[0],mainStat);
  assert.deepEqual(layouts.Resources,['hp','mp','ap']);
  const sustainFixture=['UN_FF5_P_EXDT','UN_LW_P_GLMS'].includes(unit);
  assert.deepEqual(layouts.Defense,sustainFixture?['def','mnd','healing-power','reaction-block']:['def','mnd','reaction-block']);
  assert.deepEqual(layouts['Hit and critical stats'],['hit','avd','crt','crta','luk','dex']);
  assert.deepEqual(layouts['Timing and movement'],['spd','mov','jmp']);
  assert(!Object.values(layouts).flat().includes('dmax'));
  assert(!Object.values(layouts).flat().includes('range'));
  assert.match(html,/data-stat-detail-row="range"/);
  assert.match(html,/data-stat-detail-row="dmax"/);
  assert.match(formationCards[0],/data-stat-key="luk"[^>]*><dt>.*?Luck<\/dt><dd[^>]*>≈?[\d,]+/);
  assert.match(formationCards[0],/data-stat-key="dex"[^>]*><dt[^>]*>.*?DEX<\/dt><dd[^>]*>≈?[\d,]+/);
  if(mode==='1')assert.match(formationCards[0],/formation-quest-stat-breakdown/);
}
const report=await fetchPage('/party-formation',{unit:'UN_LW_P_RFAL'});
const markup=await report.text();
for(const text of ['>Cost</h3>','>Party actions</h3>','>Share &amp; export</h3>'])assert.ok(markup.includes(text));
assert.doesNotMatch(markup,/data-combat-single/);
const details=await(await fetchPage('/party-formation',{unit:'UN_LW_P_RFAL',view:'party-stats'})).json();
assert.match(details.html,/data-stat-detail-row="cpo".*?native-condition-poison[.]webp/);
assert.match(details.html,/data-stat-detail-row="eda".*?dark_32[.]webp/);
const reaction=async gear=>(await (await fetchPage('/party-formation',{unit:'UN_FF5_P_BATZ',mode:'4',view:'party-stats',...(gear?{gear1:gear}:{})})).json());
const noGear=await reaction();
const equipped=await reaction('AF_FF5_SWO_000_5');
assert.match(noGear.formationCards[0],/data-stat-key="reaction-block"[^>]*><dt><img[^>]+stat-reaction-block\.svg[^>]+>Reaction Block Rate<\/dt><dd>50%/);
assert.match(equipped.formationCards[0],/data-stat-key="reaction-block"[^>]*><dt><img[^>]+stat-reaction-block\.svg[^>]+>Reaction Block Rate<\/dt><dd>80%/);
assert.match(equipped.html,/Equipment bestowed · Liberty&#39;s Edge \+5 <b>\+30%/);
assert.doesNotMatch(equipped.formationCards[0],/data-stat-key="dmax"/);
const {calcStats}=await (await fetchPage('/unit-builder',{unit:'UN_LW_P_RFAL',view:'party-stats'})).json();
assert.doesNotMatch(calcStats[0],/data-calc-stat="luk"/,'Formation layout does not change the Unit Builder view');
console.log('Formation: Accuracy/Evasion, Crit/Crit Evasion, Luck/DEX, and Move/Jump appear in paired rows; compact Range is hidden.');
