import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const {default:worker,archiveAbilityValues,sourceEffectFields,tableData}=await import(
 'data:text/javascript;base64,'+Buffer.from(source+'\nexport {archiveAbilityValues,sourceEffectFields,tableData};').toString('base64'));
const [skills,effects,links]=await Promise.all(['abilities','effects','mastery-links'].map(tableData));
const get=(skill)=>archiveAbilityValues(skill,skills,effects,links,skill.data.type===3);
const names={192:'Bravery',193:'Faith'};
let morale=0,restores=0,threshold=0;
for(const skill of Object.values(skills)){
 const keys=Object.values(skill.effectIds??{}).flat();
 const rows=keys.flatMap(key=>sourceEffectFields(effects[key])).filter(row=>!row.linkedId&&Number.isFinite(row.value)&&row.value!==0);
 const expected=rows.map(row=>names[row.type]&&[1,2].includes(row.calc)?
  {name:names[row.type],amount:(row.value>0?'+':'')+String(row.value).replace('-','−'),kind:'stat'}:
  [2,3].includes(row.type)&&[10,11].includes(row.calc)&&row.value>0?
    {name:(row.type===3?'AP':'TP')+' recovery',amount:row.calc===10?'+'+row.value:row.value+'% of Max '+(row.type===3?'AP':'TP'),kind:'healing'}:null).filter(Boolean);
 const wrappers=keys.flatMap(key=>sourceEffectFields(effects[key])).filter(row=>row.type===514&&row.calc===30&&skills[row.linkedId]);
 if(!expected.length&&!wrappers.length)continue;
 const values=get(skill);
 for(const row of expected){
  assert.ok(values.some(v=>v.label===row.name&&v.value===row.amount),skill.name+' '+row.name+' '+row.amount);
  if(row.kind==='stat')morale++;else restores++;
 }
 for(const row of wrappers){
  const command=skills[row.linkedId];
  const recovered=Object.values(command.effectIds).flat().flatMap(key=>sourceEffectFields(effects[key])).filter(r=>[2,3].includes(r.type)&&[10,11].includes(r.calc)&&r.value>0);
  for(const recoveredRow of recovered){
   const pool=recoveredRow.type===3?'AP':'TP';
   assert.ok(values.some(v=>v.label===pool+' recovery'&&/trigger|when HP/i.test(v.scope)),skill.name+' linked '+pool);
   threshold++;
  }
 }
}
const shout=get(skills.SK_FFT_EC_RAMZ_C_02C);
assert.ok(shout.some(x=>x.label==='Bravery'&&x.value==='+20'&&x.turns===4&&x.scope==='Allies'));
assert.ok(shout.some(x=>x.label==='AP recovery'&&x.value==='+20'&&x.scope.endsWith('· Allies')));
assert.ok(shout.some(x=>x.label==='CT'&&x.value==='+30%'&&x.scope.endsWith('· Allies')));
assert.ok(!shout.some(x=>x.label==='Max AP'||x.kind==='unresolved'));
console.log(JSON.stringify({morale,restores,threshold}));
const DB={prepare(){return {bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const getPage=path=>worker.fetch(new Request('https://workshop.test'+path),{DB});
const formation=await (await getPage('/party-formation?unit=UN_LW_P_ALIA_01')).text();
assert.doesNotMatch(formation,/Total Accuracy|data-stat-key="total-accuracy"/);
assert.match(formation,/data-stat-key="hit"/);
assert.match(formation,/formation-active-buffs\.v12\.js/);
for(const path of ['/formation-buff-catalog.v7.json','/map-turn-engine.v21.js','/map-turn-actions.v49.js','/map-turn-launch.v62.js','/map-turn-ui.v60.js'])
 assert.equal((await getPage(path)).status,200,path);
const quest=await (await getPage('/party-formation?mode=1&unit=UN_LW_P_ALIA_01')).text();
assert.match(quest,/class="formation-quest-summary"[^>]*>[\s\S]*?data-stat-key="hp"/);
assert.match(quest,/Show all core stats &amp; resistances/);
assert.match(quest,/Stats Details/);
