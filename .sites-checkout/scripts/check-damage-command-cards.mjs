import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const get=(path,params={})=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(params)),{DB});
const resp=await get('/party-formation',{view:'damage-inputs',unit:'UN_LW_P_STRN_02',mode:'4'});
assert.equal(resp.status,200);
const data=await resp.json();
const maps=Object.fromEntries(data.attacker.moves.map(move=>[move.name,move]));
assert.equal(maps['Normal Attack'].isNormalAttack,true);
assert.equal(maps['Infinite Light'].isLimitBreak,true);
assert.ok(maps['Infinite Light'].cardTags.some(tag=>tag.style==='damage'&&/DMG/.test(tag.label)));
for(const name of ['Aegis Crush','Claws of the Winged Lion','Convergence+','Hundred Edges','Time Sealer']){
 const row=maps[name];assert.ok(row,name);assert.equal(row.isNormalAttack,false);
 assert.ok(row.cardTags.some(tag=>tag.style==='damage'),name);
 assert.ok(row.cardTags.some(tag=>tag.style==='uses'),name);
 assert.ok(row.cardTags.some(tag=>tag.style==='ap'||tag.style==='tp'),name);
 assert.ok(row.cardTags.some(tag=>tag.style==='scaling'),name);
 assert.ok(row.cardEffects.every(tag=>tag.key.startsWith('effect:')&&!/description unavailable/i.test(tag.label)),name);
}
assert.ok(maps['Hundred Edges'].cardEffects.some(e=>e.label), 'Archive effects should be visible');
const page=await (await get('/damage-calculator')).text();
assert.match(page,/data-damage-picker-attack-group[\s\S]*?<h3 id="damage-picker-attack-heading">Attack<\/h3>/);
assert.match(page,/data-damage-picker-normal-heading hidden>Abilities<\/h3>/);
assert.doesNotMatch(page,/data-damage-picker-normal-heading hidden>Other attacks/);
const dossier=await get('/pages/un-lw-p-strn-02');
assert.equal(dossier.status,200);
assert.match(await dossier.text(),/Claws of the Winged Lion/);
console.log('Calculator command cards show archive-backed stats and effects for Wing of Destiny, with Normal Attack separated and no targeting panels.');
