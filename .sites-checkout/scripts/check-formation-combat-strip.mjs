import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const read=(path)=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const path='/party-formation?view=party-stats&unit=UN_LW_P_STRN_02';
const p=await (await read(path+'&mode=4')).json();
const html=p.formationCards[0];
const strip=html.match(/<section class="formation-combat-strip"[\s\S]*?<\/section>/)?.[0];
assert.ok(strip);
assert.ok(html.indexOf('formation-combat-strip')>html.indexOf('formation-right'));
assert.ok(html.indexOf('formation-combat-strip')<html.indexOf('formation-action-footer'));
for(const [key,other] of [['asl','slash-pen'],['uar','unit-pen'],['aar','area-pen']]){
 assert.match(strip,new RegExp('data-stat-key="'+key+'"[^>]*data-combat-side="res"'));
 assert.match(strip,new RegExp('data-stat-key="'+other+'"[^>]*data-combat-side="pen"'));
}
const q=await (await read(path+'&mode=1')).json();
assert.doesNotMatch(q.formationCards[0],/class="formation-combat-strip"/);
assert.match(q.formationCards[0],/formation-quest-stat-breakdown[\s\S]*Resistances and matching piercing/);
console.log('Standard combat strip spans both columns; pairs preserved; Quest breakdown unchanged.');
