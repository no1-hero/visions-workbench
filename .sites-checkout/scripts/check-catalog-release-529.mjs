import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,cardIndex}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {cardIndex};').toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const request=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
async function get(path){const r=await request(path);assert.equal(r.status,200,path);return r.text();}
const chart=(text,title,total,memberships=total)=>{
 const section=text.split('<summary>'+title+'</summary>')[1]?.split('</details>')[0];
 assert.ok(section,title);
 const bars=[...section.matchAll(/<progress max="(\d+)" value="(\d+)" aria-label="([^"]+)"/g)];
 assert.ok(bars.length,title);
 assert.ok(bars.every(r=>Number(r[1])===total&&r[3].includes(' of '+total)));
 assert.equal(bars.reduce((a,r)=>a+Number(r[2]),0),memberships,title);
 return {section,bars};
};
const rosterTitles=['Element spread','Job group spread','Transcendence track spread'];
for(const [route,titles,filter,full,filtered] of [
 ['/units',rosterTitles,'element=Light',325,43],
 ['/custom-units',rosterTitles,'q=Ignis',46,1],
 ['/espers',['Element spread'],'q=Dark',81,14],
 ['/cosmetics',['Artwork coverage'],'art=yes',243,240],
 ['/materia',['Stone position spread'],'kind=stones&slot=I',42,7],
 ['/vision-cards',['Rarity spread'],'element=7',332,26],
 ['/equipment',['Equipment type spread'],'q=Sword&page=2',812,94]
]){
 async function results(q=''){const d=JSON.parse(await get(route+'?view=results'+(q?'&'+q:'')));return d.visual??d.html;}
 const [all,shown,none]=await Promise.all([results(),results(filter),results('q=__must_not_match_f6209__')]);
 for(const title of titles){chart(all,title,full,route==='/units'&&title==='Job group spread'?341:full);chart(shown,title,filtered);}
 assert.doesNotMatch(none,/data-workshop-data-viz/);
 if(route==='/units'){
   const complete=chart(all,'Job group spread',325,341);
   assert.match(complete.section,/bars can sum above the unique unit count · 325 unique matching units/);
   assert.doesNotMatch(complete.section,/>All job groups</);
   const slimeResult=await results('q=Slime');
   const slime=chart(slimeResult,'Job group spread',1,17);
   assert.equal(slime.bars.length,17);
   assert.ok(slime.bars.every(row=>Number(row[2])===1));
   assert.equal(new Set(slime.bars.map(row=>row[3])).size,17);
   assert.match(all,/role proxy, not an assigned role/);assert.match(all,/Starlight Elena[\s\S]{0,150}Magic Evasion/);assert.doesNotMatch(all,/Trance Zidane/);}
 if(route==='/custom-units')assert.match(shown,/Ignis[\s\S]{0,150}Physical Attacker/);
 if(route==='/materia')assert.doesNotMatch(await results('kind=sets'),/Stone position spread/);
}
const names=['Physical Damage Taken Up','Magic Damage Taken Up'], id='VC_LW_ANIM_01';
const card=(await cardIndex()).records[id];
const effects=card.effects.filter(r=>names.includes(r.name));
assert.deepEqual(effects.map(r=>r.name),names);
for(const e of effects){
 assert.deepEqual(e.elementIds,[7,8]);assert.equal(e.value,10);assert.equal(e.mainCardOnly,true);assert.equal(e.trigger,true);
 assert.match(e.triggerLabel,/First 5 turns.*After a hit: 1 turn/);
}
const cardPage=await get('/vision-cards/'+id);
assert.match(cardPage,/Main Card only[^<]*First 5 turns[^<]*After a hit: 1 turn/);
for(const name of names)assert.ok(cardPage.includes(name),name);
const equipped=async slot=>{
 const html=await get('/party-formation?mode=2&unit=UN_LW_P_PHBE&'+slot+'='+id);
 return [...html.matchAll(/data-formation-equipped-stats="([^"]+)"/g)].map(m=>JSON.parse(m[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&amp;','&')))
   .find(x=>/Dark Anima/.test(x.name));
};
const [main,sub]=await Promise.all([equipped('card1'),equipped('card2')]);
assert.ok(main&&sub);
for(const name of names){assert.ok(JSON.stringify(main.limitedBestowed).includes(name));assert.ok(!JSON.stringify(sub.limitedBestowed).includes(name));}
const chocobo=(await get('/espers/UN_LW_S_CHCB1')).split('id="evocation-magic">')[1];
for(const s of ['Poison','Blind','Paralysis','Confusion','Stun'])assert.match(chocobo,new RegExp('Removes '+s,'i'));
assert.doesNotMatch(chocobo,/Removal target not described|5 effects not described/);
const cb=(await get('/espers/UN_LW_S_CBCL')).split('id="evocation-magic">')[1];
assert.match(cb,/Ruby Light[\s\S]*?<span>Reflect<\/span> <strong>1 spell<\/strong> <small>3 turns<\/small>/);
assert.equal((await request('/wbel')).status,404);
const css=await get('/archive.picker-compat-v2.css');
assert.match(css,/\[data-roster-visual\]\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(css,/@media\(max-width:900px\)\{\[data-roster-visual\]\{grid-template-columns:minmax\(0,1fr\)/);
const changes=await get('/changelog');
const newest=changes.match(/<li><span class="workshop-release-chip">v5\.31<\/span><span>([^<]+)<\/span><\/li>/)?.[1];
assert.match(newest??'',/more Quick Effects filters/);
assert.doesNotMatch(newest,/WBEL|local draft|league evidence scroller/);
console.log('Seven catalog reports, role-proxy lookup, Dark Anima main/sub, Esper invocations, and WBEL privacy verified.');
