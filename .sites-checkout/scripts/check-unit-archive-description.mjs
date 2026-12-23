import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile('dist/server/index.js','utf8');
const {default:worker,abilityDescriptionBlock,tableData,foldMasteryCombatModes}=await import('data:text/javascript;base64,'+
  Buffer.from(src+'\nexport {abilityDescriptionBlock,tableData,foldMasteryCombatModes}').toString('base64'));
const raw='A & B < C / Original (S).\nMode only: +20 on hit';
const block=abilityDescriptionBlock(null,[['Effects','Short rewritten text']],false,'Job name',raw);
assert.match(block,/A &amp; B &lt; C \/ Original \(S\)\.\nMode only: \+20/);
assert.match(block,/<strong class="ability-timing">on hit<\/strong>/);
assert.doesNotMatch(block,/Short rewritten text|Archive description:/i);
assert.match(abilityDescriptionBlock(null,[['Effects','Verified fallback for custom entry']]),/Verified fallback for custom entry/);
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(q){return q.map(()=>({results:[]}))}};
const skills=await tableData('abilities');
for(const slug of ['un-lw-p-fina-01','un-ff15-p-nctt','un-lw-p-strn-10']){
  const response=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
  assert.equal(response.status,200,slug);
  const html=await response.text();
  const desc=[...html.matchAll(/data-archive-ability-description style="white-space:pre-line">([\s\S]*?)<\/p>/g)];
  assert.ok(desc.length>5,slug+' serves archive descriptions');
  assert.doesNotMatch(html,/>Archive description:<\/strong>/i);
  if(slug==='un-lw-p-fina-01'){
    assert.ok(desc.some(([,x])=>/Own Light Res \+20/.test(x)), 'Dark Fina retains Light Res +20');
    assert.ok(desc.every(([,x])=>!/Guild Battle|Duel only/i.test(x)), 'Dark Fina does not show old PvP labels');
  }
  assert.ok(Object.keys(skills).length>1000);
}
console.log('Unit dossiers: archive wording is verbatim, no second description, fallback for missing records.');

assert.equal(foldMasteryCombatModes('Quests only: own AGI +10%'), 'Quests only: own AGI +10%');
assert.equal(foldMasteryCombatModes('Duel & Quests only: own Accuracy Rate +5'), 'Quests only: own Accuracy Rate +5');
assert.equal(foldMasteryCombatModes('Raises Luck, Guild Battles only: own Phys Dmg +10%'), 'Raises Luck. Own Phys Dmg +10%');
const sample=Object.values(skills).filter(x=>x.id.startsWith('SK_MA_')&&/guild battles?|guild wars?|arena|duels?/i.test(x.description??''));
assert.ok(sample.length>100);
for(const row of sample){
  const text=foldMasteryCombatModes(row.description);
  assert.doesNotMatch(text,/Guild Battles?|Guild Wars?|\bArena\b|\bDuels?\b/i,row.id);
  assert.deepEqual(text.match(/[+−-]?\d+(?:\.\d+)?%?/g),row.description.match(/[+−-]?\d+(?:\.\d+)?%?/g),row.id+' retains every value');
  if(/Quests? only/i.test(row.description))assert.match(text,/Quests? only/i,row.id);
}
const unrelated=abilityDescriptionBlock({abilityId:'SK_TEST'},[],false,'','Guild Battle only: lowers DEF');
assert.match(unrelated,/Guild Battle only: lowers DEF/);
console.log('Verified '+sample.length+' mastery descriptions preserve effects and Quest restrictions while dropping PvP labels.');
