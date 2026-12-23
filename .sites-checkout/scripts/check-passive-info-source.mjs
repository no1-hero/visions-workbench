import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const get=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const base='/party-formation?unit=UN_LW_P_FINA_01';
const response=await get(base+'&view=party-stats');
assert.equal(response.status,200);
const {supportSlots}=await response.json();
const required=['Scholarly Intuition','Knowledge Reserves','Devout Intuition','Demonic Secrets'];
for(const name of required){
  const row=supportSlots[0].choices.find(option=>option.name===name);
  assert.ok(row,name);
  assert.ok(row.info.description||row.info.effects.length,name+' has archive details');
  assert.ok(row.info.effects.every(effect=>!effect.includes('BUFF_')),name+' has no raw buff IDs');
}
const baseResponse=await get(base);
assert.equal(baseResponse.status,200);
const html=await baseResponse.text();
assert.match(html,/data-ability-info="\{&quot;description&quot;:/);
assert.match(html,/class="party-ability-set-dialog party-passive-info-dialog" aria-labelledby="party-passive-info-title"/);
assert.match(html,/aria-label="Close passive details"/);
console.log('Dark Fina’s four passive explanations come from archive records and are available at first render and after a loadout refresh.');
