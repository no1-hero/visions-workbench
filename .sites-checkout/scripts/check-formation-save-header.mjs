import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker,unitJobGroups,tableData,rosterJobGroupLabels,teamCondition}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle+'\nexport {unitJobGroups,tableData,rosterJobGroupLabels,teamCondition};').toString('base64'));
const [units,rules]=await Promise.all([tableData('units'),tableData('team-rules')]);
const slime=units.UN_DQTC_P_SLIM;
assert.equal(unitJobGroups(slime).length,rosterJobGroupLabels().length);
for(const condition of Object.values(rules.cardConditions)){
  if(!condition?.iname?.startsWith('VLC_')||!condition.mainjobs?.length||condition.elem||condition.units||condition.jobs||condition.births)continue;
  if(!condition.iname.match(/^VLC_(?:GL_)?(?:SWA|SWB|SWC|BSW|AXE|LAN|BOW|GUN|FIS|DAG|NIN|KAT|RDA|RDB|MAC|GLO|BOK)(?:_|[QDG]?$)/))continue;
  assert.equal(teamCondition(condition,slime,rules,condition.scope||2,true),true,condition.iname);
}
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(l){return l.map(()=>({results:[]}))}};
const html=await (await worker.fetch(new Request('https://workshop.test/party-formation?mode=2&unit=UN_DQTC_P_SLIM'),{DB:db})).text();
assert.match(html,/<dialog[^>]+data-unit-builds[^>]+aria-labelledby="unit-builds-title"/);
assert.match(html,/<dialog[^>]+data-formation-name-dialog[^>]+aria-labelledby="formation-name-title"/);
assert.match(html,/<dialog[^>]+data-formation-manage-dialog[^>]+aria-labelledby="formation-manage-title"/);
assert.match(html,/data-formation-template-manage aria-haspopup="dialog" disabled/);
assert.doesNotMatch(html,/<details data-formation-template-manage/);
assert.match(html,/job-group-all[^>]*aria-label="All job groups"[^>]*>All<\/span>/);
const js=await (await worker.fetch(new Request('https://workshop.test/import-buffs.formation-save-header-v1.js'),{DB:db})).text();
assert.match(js,/const nameDialog=document.querySelector\('\[data-formation-name-dialog\]'\)/);
console.log('Formation name dialog is distinct from unit-build and manage dialogs; Slime announces All and matches every standard job group.');
