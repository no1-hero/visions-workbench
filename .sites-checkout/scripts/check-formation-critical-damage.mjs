import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,renderPermanentSourceBreakdown,effectiveCriticalDamage}=await import('data:text/javascript;base64,'+
  Buffer.from(src+'\nexport {renderPermanentSourceBreakdown,effectiveCriticalDamage};').toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
const read=async params=>{
  const response=await worker.fetch(new Request('https://workshop.test/party-formation?'+new URLSearchParams({unit:'UN_FF10_P_TIDU',mode:4,'vision-mastery':0,inspect:1,...params})),{DB});
  assert.equal(response.status,200);
  return response.json();
};
const row=html=>html.split('data-stat-detail-row="crit-dmg"')[1]?.split('</tr>')[0]??'';
const plain=row((await read({view:'party-stats',support1:'SK_FF10_TIDU_P_1',support2:'SK_FF10_TIDU_P_1'})).html);
assert.match(plain,/Critical Damage/);
assert.equal((plain.match(/Base critical hit bonus <b>\+25/g)??[]).length,1);
const equipped={support1:'SK_FF10_TIDU_P_1',support2:'SK_FF10_TIDU_P_2'};
const hero=row((await read({view:'party-stats',...equipped})).html);
assert.match(hero,/Equipped support · [^<]+ <b>\+20/);
assert.match(hero,/Assumes a \+100 total cap/);
assert.equal(row((await read({view:'damage-formation-stats',...equipped})).html),hero);
assert.equal(effectiveCriticalDamage(45),45);
assert.equal(effectiveCriticalDamage(100),100);
assert.equal(effectiveCriticalDamage(140),100);
const rendered=row(renderPermanentSourceBreakdown({stats:[{
 key:'crit-dmg',name:'Critical Damage',status:'partial',value:140,effectiveValue:effectiveCriticalDamage(140),
 sources:[{source:'Base critical hit bonus',value:25},{source:'Modeled bonuses',value:115}]
}]},{},new Set()));
assert.match(rendered,/Before cap: <strong>\+140<\/strong> · Effective: <strong>\+100/);
assert.match(rendered,/<\/span>\+100<\/td>/);
console.log('Critical Damage: real support, shared Stats Details, exactly one baseline, and raw/applied cap separation verified.');
