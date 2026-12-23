import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const get=async url=>{
  const result=await worker.fetch(new Request('https://workshop.test'+url),{DB});
  assert.equal(result.status,200,url);
  return result;
};
const rairyuu=await (await get('/api/v1/mastery-abilities/un-lw-p-riry-01')).json();
assert.deepEqual(rairyuu.latest.groups.find(g=>g.scope==='On self KO · Enemies')?.values,[
  'Dmg Down (20% physical & magic) · 3 turns',
  'Poison · 67% base chance · 3 turns',
]);
assert.doesNotMatch(JSON.stringify(rairyuu.latest.groups),/9999/,'trigger sentinel must not leak into readable values');

const self='On self KO', ally='On ally KO', enemy='On enemy KO';
const duel=' · Duel only', guild=' · Guild Battle only', both=' · Guild Battle & Duel only';
const cases=[
  ['un-lw-p-alim',self,'Enemies',duel,'Move (−2) · 3 turns'],
  ['un-mn03-p-agla',ally,'Self',both,'Quicken'],
  ['un-lw-p-crlt',self,'Allies',both,'Powerful Protect (40% reduction) · 3 turns','Powerful Shell (40% reduction) · 3 turns'],
  ['un-lw-p-crlt',self,'Enemies',both,'Dmg Taken Up (20% physical & magic) · 3 turns'],
  ['un-lw-p-etre',self,'Allies',duel,'Restores 40% of Max HP'],
  ['un-lw-p-etre',self,'Enemies',duel,'Curse · 50% base chance · 3 turns'],
  ['un-lw-p-mont-03',self,'Enemies','','Dmg Down (20% physical & magic) · 3 turns','Seals Spike Destruction · 3 turns'],
  ['un-lw-p-rart',ally,'Self',both,'Range (+3) · 3 turns','ATK (+100%) · 3 turns','AGI (+100%) · 3 turns','DEF Piercing Rate (+50) · 3 turns','Unit Attack Res Piercing Rate (+50) · 3 turns','Bestows Phys Dmg Taken Up by Distance (4–9 panels) before attacking · 3 turns'],
  ['un-lw-p-naia',ally,'Self',both,'CT (+30)'],
  ['un-lw-p-elde-01',self,'Allies',guild,'Restores 40% of Max HP · once','CT (+10) · once'],
  ['un-lw-p-rsnc',ally,'Self','','CT (+30)'],
  ['un-fmam-p-roym',self,'Allies',duel,'Restores 40% of Max HP'],
  ['un-lw-p-llga',enemy,'Self',both,'CT (+30)'],
  ['un-lw-p-sdle',ally,'Self','','CT (+30)','Magic Damage Boost (+20%) · 3 turns'],
  ['un-lw-p-ordr-01',self,'Allies',guild,'Restores 40% of Max HP'],
  ['un-lw-p-ordr-01',self,'Enemies',guild,'Lowers CT (S)'],
  ['un-lw-p-biga',self,'Allies',both,'Absorbs 50% of damage dealt · 3 turns'],
  ['un-lw-p-zzan',ally,'Self',both,'Reraise (20% HP restored) · up to 2 times'],
  ['un-lw-p-zzan',self,'Enemies',both,'Removes all buffs · up to 2 times','Removes Haste · up to 2 times','Removes Physical Damage Boost · up to 2 times','Removes Magic Damage Boost · up to 2 times'],
];
for(const [slug,trigger,target,modes,...values] of cases){
  const data=await (await get('/api/v1/mastery-abilities/'+slug)).json();
  const scope=trigger+' · '+target+modes;
  assert.deepEqual(data.latest.groups.find(group=>group.scope===scope)?.values,values,slug+' '+scope);
  assert.doesNotMatch(JSON.stringify(data.latest.groups.filter(group=>group.scope.includes(' KO · '))),/\b9999?\b/,slug);
}
console.log('Rairyuu and all 15 peer units report verified KO-triggered effects, recipients, modes and limits.');
