import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile('dist/server/index.js','utf8');
const {default:worker,tableData,equipmentIndex,equipmentJobFamilies,gearFind,gearFits,gearMainJobBestowed}=await import(
 'data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {tableData,equipmentIndex,equipmentJobFamilies,gearFind,gearFits,gearMainJobBestowed};').toString('base64'));
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
async function get(path){
 const r=await worker.fetch(new Request('https://workshop.test'+path),{DB});
 assert.equal(r.status,200,path);return r;
}
const [index,groups,rules,units,gear]=await Promise.all([
 equipmentIndex(),equipmentJobFamilies(),tableData('team-rules'),tableData('units'),tableData('equipment')]);
const black=groups.get('black-mage');
assert.deepEqual([...black.types].sort((a,b)=>a-b),[5,19,21,22]);
assert.ok(groups.size>20);
const matches=q=>gearFind(Object.values(index),{q,equipTypes:black.types});
const staffs=matches('staves');
assert.ok(staffs.length>20);
assert.deepEqual(staffs.map(r=>r.id),matches('rods').map(r=>r.id));
assert.ok(staffs.every(r=>r.equipCategories.includes(5)&&!r.extraEquipRule));
assert.ok(!staffs.some(r=>r.id==='AF_FF5_ROD_001'),'unresolved special restriction is not advertised as generic');
assert.ok(staffs.some(r=>r.name==='Sage\'s Staff +6'));
for(const [_,job] of groups) {
 const fit=gearFind(Object.values(index),{equipTypes:job.types});
 assert.ok(fit.length&&fit.every(r=>r.equipCategories.some(k=>job.types.has(k))&&!r.extraEquipRule),job.label);
}
assert.ok(gearFits(gear.AF_LW_ROD_007_6,units.UN_LW_P_MDNA,rules));
const path='/equipment?equipJob=black-mage&q=staves&subtype=Staff';
const catalog=await (await get(path)).text();
assert.match(catalog,/name="equipJob"/);
assert.match(catalog,/Bestowed effects by main job/);
assert.match(catalog,/Showing bestowed effects specific to Black Mage/);
assert.match(catalog,/Whale Whisker \+6/);
assert.match(catalog,/MAG \+30%/);
assert.match(catalog,/Accuracy Rate \+15/);
assert.match(catalog,/Healing Power \+15/);
assert.match(catalog,/Miche/);
assert.doesNotMatch(catalog,/Sage&#39;s Staff \+6/);
const allStaff=await (await get('/equipment?q=staves&subtype=Staff')).text();
assert.match(allStaff,/Sage&#39;s Staff \+6/);
const matchRow=Object.values(index).find(item=>item.name==='Whale Whisker +6'&&gearMainJobBestowed(item,black,rules).length);
assert.ok(matchRow);
assert.ok(gearMainJobBestowed(matchRow,black,rules).every(row=>row.wearerLabel==='Miche'&&!row.scope.includes('active')));
assert.ok(gearMainJobBestowed(index.AF_LW_ROD_007_6,black,rules).length===0);
assert.match((await (await get(path+'&effect=Healing+Power&view=results')).json()).html,/Whale Whisker/);
assert.doesNotMatch((await (await get(path+'&effect=Reraise&view=results')).json()).html,/Whale Whisker/);
assert.match(catalog,/fromCatalog=equipJob|equipJob%3Dblack-mage/);
assert.doesNotMatch(catalog,/Exdeath&#39;s Giltstaff/);
for(const route of ['/party-formation','/unit-builder']){
 const pick=await (await get(route+'?view=party-picks&slot=gear1&member=1&unit=UN_LW_P_MDNA&for-unit=UN_LW_P_MDNA&q=staves')).json();
 assert.ok(pick.items.length>2);
 assert.equal(pick.equipJob,'black-mage');
 assert.ok(pick.items.some(x=>x.name.includes('Sage')&&x.detail.includes('Main job: Black Mage')));
 assert.ok(pick.items.every(x=>index[x.id]?.equipCategories.includes(5)));
}
const dossier=await (await get('/pages/un-lw-p-mdna?statsView=choices&slot=gear1')).json();
assert.ok(dossier.items.some(x=>x.id==='AF_LW_ROD_007_6'&&x.compatibility.includes('Main job: Black Mage')));
const staffId='AF_LW_ROD_032_6';
for(const [uid,slug,muted] of [['UN_LW_P_MICE','un-lw-p-mice',false],['UN_LW_P_MDNA','un-lw-p-mdna',true]]){
 const checks=['/party-formation','/unit-builder'].map(path=>path+'?view=party-picks&slot=gear1&member=1&unit='+uid+'&for-unit='+uid+'&q=Whale+Whisker&upgrade=6');
 checks.push('/pages/'+slug+'?statsView=choices&slot=gear1');
 for(const path of checks){
  const row=(await (await get(path)).json()).items.find(it=>it.id===staffId);
  assert.ok(row,path+' keeps staff equip eligibility separate from the granted effects');
  assert.deepEqual(row.wearerMechanics.map(({name,amount})=>name+' '+amount).sort(),['Accuracy Rate +15','Healing Power +15','MAG +30%']);
  assert.ok(row.wearerMechanics.every(effect=>effect.audience==='Eligible Black Mage wearers: Miche'&&effect.muted===muted));
  if(row.effects)assert.equal(row.effects.some(effect=>effect.conditionId==='APC_LW_ROD_032'),!muted);
 }
}
const giltstaff='AF_FF5_ROD_001';
assert.ok(gearFits(gear[giltstaff],units.UN_FF5_P_EXDT,rules));
assert.equal(gearFits(gear[giltstaff],units.UN_LW_P_MDNA,rules),false);
assert.match(await(await get('/equipment?q=giltstaff')).text(),/Exdeath only/);
for(const path of ['/party-formation','/unit-builder']){
 for(const [uid,allowed] of [['UN_LW_P_MDNA',false],['UN_FF5_P_EXDT',true]]){
   const q=new URLSearchParams({view:'party-picks',slot:'gear1',member:1,unit:uid,'for-unit':uid,q:'giltstaff'});
   const result=await(await get(path+'?'+q)).json();
   assert.equal(result.items.some(i=>i.id===giltstaff),allowed,path+' '+uid);
 }
}
assert.equal(dossier.items.some(i=>i.id===giltstaff),false);
const exdeath=await(await get('/pages/un-ff5-p-exdt?statsView=choices&slot=gear1')).json();
assert.ok(exdeath.items.some(i=>i.id===giltstaff&&i.compatibility.includes('Exdeath only')));
const assets=await (await get('/map-browser')).text();
const mapLaunch=assets.match(/\x22(\/map-turn-launch\.v\d+\.js(?:\?[^\x22]*)?)\x22/)?.[1];
assert.ok(mapLaunch,'Map Browser must load a versioned launch asset');
const mapLaunchResponse=await get(mapLaunch);
assert.match(mapLaunchResponse.headers.get('content-type')||'',/javascript/);
for(const path of ['/map-turn-launch.v61.js','/map-turn-ui.v59.js','/map-turn-actions.v48.js','/damage-calc.map-parity-v4.js','/import-buffs.picker-compat-v2.js','/archive.picker-compat-v2.css'])await get(path);
console.log('Black Mage staves, all archived main-job groups, catalog return filters, Formation/Calc and dossier pickers, and release assets verified.');
