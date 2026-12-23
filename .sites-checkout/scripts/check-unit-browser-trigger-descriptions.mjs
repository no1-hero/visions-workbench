import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,sourceAbilityReport}=await import(
 'data:text/javascript;base64,'+Buffer.from(src+'\nexport {tableData,sourceAbilityReport};').toString('base64'));
const [units,skills,effects,links]=await Promise.all(['units','abilities','effects','mastery-links'].map(tableData));
const ids=[...new Set(Object.values(units).flatMap(u=>[
 ...u.abilityIds,...Object.values(u.resolvedAbilityIds),...u.masteryAbilityIds,...Object.values(u.formationAbilityIds).flat()
]))].filter(id=>typeof id==='string'&&skills[id]);
assert.ok(ids.length>3345);
const report=id=>sourceAbilityReport(skills[id],skills,effects,links,id.startsWith('SK_MA_')?'mastery':'active');
const unresolved=ids.flatMap(id=>report(id).archiveValues.some(r=>r.label==='Triggered effect description unavailable')?[id]:[]);
assert.deepEqual(unresolved,[],'Every linked ability in the Unit Browser roster resolves without the generic trigger placeholder');
const poise=report('SK_FMAM_BRDL_S_2_B');
assert.ok(poise.archiveValues.some(r=>/40% or more of Max HP.*2 triggers/.test(r.scope)&&/HP recovery/i.test(r.label)&&/35%/.test(r.value)),'Poise gives the trigger, limit and heal');
assert.ok(poise.archiveValues.some(r=>/3–6 panels/.test(r.value)&&/10%/.test(r.value)),'Poise gives distance bounds and amount');
for(const label of ['Shell','Haste'])assert.ok(report('SK_DQTC_ZOMA_S_2').archiveValues.some(r=>r.label.includes(label)&&/Before damage/.test(r.scope)),label);
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
for(const [path,name,detail] of [['/pages/un-fmam-p-brdl','Poise',/40% or more of Max HP[\s\S]*?HP recovery \(Max HP\)[\s\S]*?35%/i],
 ['/pages/un-dqtc-p-zoma','Power of Despair',/Before damage[\s\S]*?Removes Shell[\s\S]*?Removes Haste|Before damage[\s\S]*?Removes Haste[\s\S]*?Removes Shell/]]){
 const response=await worker.fetch(new Request('https://workshop.test'+path),{DB});
 assert.equal(response.status,200,path);const html=await response.text();
 assert.ok(html.includes(name),name);
 assert.doesNotMatch(html,/Triggered effect description unavailable/,path);
 assert.ok(detail.test(html),name+' renders its linked archive values');
}
console.log(ids.length+' Unit Browser source records checked; zero generic trigger placeholders. Bradley and Zoma verified on served dossier routes.');
