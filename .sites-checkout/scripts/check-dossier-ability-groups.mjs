import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async slug=>{
  const result=await worker.fetch(new Request('https://workshop.test/pages/'+slug),{DB});
  assert.equal(result.status,200,slug);
  return result.text();
};
const view=(html,id)=>html.split('data-report-view="report-'+id+'"')[1]?.split(/data-report-view="report-/)[0]||'';
const html=await get('un-lw-p-strn-10');
const buffs=view(html,'non-attack-abilities'), active=view(html,'active-abilities'), supports=view(html,'support-abilities');
assert.doesNotMatch(buffs,/Toad x Toad|Sparkle Cure/);
const activeGroup=(body,job)=>body.split('<h3>'+job+'</h3>')[1]?.split(/<div class="attack-report-group">/)[0]||'';
const magi=activeGroup(active,'Magi Striker · Subjob'),conjoiner=activeGroup(active,'Conjoiner · Subjob');
assert.match(magi,/data-skill-context="Magi Striker Subjob"[^>]*>[\s\S]*?Sparkle Cure/);
const sparkleSummary=magi.split('data-skill-name="Sparkle Cure"')[1]?.split('</summary>')[0]||'';
assert.match(sparkleSummary,/class="attack-tag tag-cast"[^>]*>Cast 360<[^]*class="attack-tag tag-heal"[^>]*>Heal 210%</);
assert.doesNotMatch(sparkleSummary,/tag-damage|DMG/);
assert.match(magi,/Base healing modifier: 210%/);
assert.match(magi,/Slash Attack Res \(\+25%\)[\s\S]*?for 3 turns/);
assert.match(magi,/Magic Attack Res \(\+25%\) for 3 turns/);
assert.match(conjoiner,/data-skill-context="Conjoiner Subjob"[^>]*>[\s\S]*?Toad x Toad/);
assert.match(conjoiner,/25% chance of inflicting Toad[\s\S]*?for 3 turns/);
const supportGroup=(body,job)=>body.split('<h3>'+job+'</h3>')[1]?.split(/<div class="attack-report-group dossier-support-group">/)[0]||'';
const assertSupportButton=(group,name)=>{
  assert.ok(group.includes('class="ability-name-button" data-ability-report="'+name+'" aria-haspopup="dialog">'+name+'</button>'),name);
};
assertSupportButton(supportGroup(supports,'Magi Striker · Subjob'),'Speed Booster');
assert.doesNotMatch(supports,/Spell Booster|not on Sterne’s archived board/);
const sterneConjoiner=supportGroup(supports,'Conjoiner · Subjob');
for(const name of ['Sensitive Savant','Conjoiner Lore'])assertSupportButton(sterneConjoiner,name);
assert.match(sterneConjoiner,/MAG[^<]*(?:30%)[\s\S]*?Hate[^<]*(?:5)/);
const lbln=view(await get('un-ffx2-p-lbln'),'support-abilities');
for(const [job,names] of [
  ['Sphere Thief · Main Job',['Black Magic Mastery']],
  ['Staff Mage · Subjob',['MAG Up Lv. 1','Defensive Staffskills']],
  ['Time Mage · Subjob',['Null CT Changes','Speed Cast']]
]){
  const group=supportGroup(lbln,job);
  for(const name of names)assertSupportButton(group,name);
}
const yuna=await get('un-ff10-p-yuna');
const yunaActive=view(yuna,'active-abilities');
assert.doesNotMatch(view(yuna,'non-attack-abilities'),/data-skill-name="Curada"/);
const curada=yunaActive.split('data-skill-name="Curada"')[1]?.split('</details>')[0]||'';
assert.match(curada,/tag-heal"[^>]*>Heal 210%/);
assert.match(curada,/Base healing modifier: 210%/);
console.log('Sterne heals and offensive status casts sit under the right Active subjobs; named Supports stay clickable in main/subjob groups on Sterne and Leblanc.');
