import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const project=new URL('../',import.meta.url);
const bundle=await readFile(new URL('dist/server/index.js',project),'utf8');
const moduleSource=await readFile(new URL('worker/formation-active-buff-data.js',project),'utf8');
const temp=await mkdtemp(join(tmpdir(),'workshop-active-buffs-'));
try{
  const modulePath=join(temp,'worker.mjs');
  await writeFile(modulePath,bundle+'\n'+(bundle.includes('function formationActiveBuffCatalog(')?'':moduleSource)+'\nexport {tableData,formationActiveBuffCatalog,formationActiveBuffDelta,formationActiveBuffProjection,formationActiveBuffOrder,formationMainJobBuffs,formationBuffApplied,formationBuffUnitKey};');
  const {tableData,formationActiveBuffCatalog,formationActiveBuffDelta,formationActiveBuffProjection,formationActiveBuffOrder,formationMainJobBuffs,formationBuffApplied,formationBuffUnitKey}=await import(pathToFileURL(modulePath));
  const [skills,effects,units]=await Promise.all(['abilities','effects','units'].map(tableData));
  const catalog=formationActiveBuffCatalog(skills,effects,units);
  assert.ok(catalog.length>500,'catalog contains hundreds of recorded abilities rather than a tiny hand list');
  assert.equal(catalog.length,new Set(catalog.map(e=>e.id)).size,'catalog IDs remain unique');
  const playerId=/\b(?:SK|BUFF|UN|JB|AF|VC|QE|SKE)_[A-Z0-9_]+\b/;
  assert.ok(catalog.every(row=>[row.name,row.source,...row.notes].every(label=>!playerId.test(label))),'only internal keys keep raw IDs');
  const shishiEffect=catalog.find(row=>row.scope==='Self'&&row.aliases.includes('SK_LW_STRN_10_S_2'));
  assert.ok(shishiEffect?.notes.some(note=>/Follow-up attack:.*86% modifier.*Removes Physical Dmg Reduction/.test(note)),'triggered archive payload reads like a battle effect');
  const allies=catalog.find(e=>e.scope==='Affected allies'&&e.aliases.includes('SK_FFT_EC_RAMZ_C_02B'));
  assert.equal(allies.name,'Shout+');
  assert.equal(allies.duration,4);
  assert.equal(allies.source,'Ramza');
  const values=formationActiveBuffDelta(allies,{atk:501,mag:408,def:12});
  assert.equal(values.find(x=>x.key==='atk').amount,60);
  assert.equal(values.find(x=>x.key==='atk').delta,300);
  assert.equal(values.find(x=>x.key==='atk').after,801);
  assert.equal(values.find(x=>x.key==='mag').delta,244);
  assert.equal(values.find(x=>x.key==='def').delta,25);
  assert.equal(formationActiveBuffDelta(allies,{}).find(x=>x.key==='atk').delta,null);
  assert.ok(allies.notes.some(x=>x.includes('Protect')&&x.includes('25%')));
  assert.ok(values.some(row=>row.key==='brv'&&row.amount===20&&row.delta===20),'Shout+ Bravery is a timed point grant');
  assert.ok(allies.notes.some(note=>note.includes('Recovers 20 AP')&&note.includes('CT (+30)')));
  assert.ok(!allies.stats.some(row=>row.key==='ap'),'AP recovery never raises Max AP');
  const alayaBuff=formationMainJobBuffs(catalog,{unit:'UN_LW_P_ALIA_01'}).find(row=>row.name==='Dancing Flower Blessing'&&row.scope==='Affected allies');
  assert.ok(alayaBuff?.includesCaster);
  const area=alayaBuff.stats.find(row=>row.key==='aar');
  assert.equal(area.amount,30);
  const lesser={stats:[{...area,amount:20}]};
  assert.equal(formationActiveBuffProjection([alayaBuff,lesser],{},{aar:64}).find(row=>row.key==='aar').after,94,'same ordinary Area Res lane uses +30 only');

  assert.ok(catalog.some(e=>e.scope==='Self'&&e.aliases.includes('SK_LW_BSP_S_2')));
  assert.ok(!catalog.some(e=>e.aliases.includes('SK_FFT_RAMZ_M_1')));
  const overlap=formationActiveBuffDelta({stats:[{key:'atk',basis:'base-percent',amount:60},{key:'atk',basis:'flat',amount:50}]},{atk:500});
  assert.ok(overlap.every(row=>row.overlap&&row.delta===null));
  const base={atk:428,mag:408,def:12}, stats={atk:971,mag:600,def:30};
  const withShout=formationActiveBuffProjection([allies],base,stats);
  assert.deepEqual(withShout.find(x=>x.key==='atk'),{key:'atk',label:'ATK',unit:'flat',before:971,delta:256,overlap:false,after:1227});
  assert.equal(withShout.find(x=>x.key==='def').after,55);
  assert.deepEqual(formationActiveBuffProjection([],base,stats),[]);
  assert.equal(stats.atk,971);
  assert.equal(formationActiveBuffProjection([allies,allies],base,stats).find(x=>x.key==='atk').after,null);
  assert.equal(formationActiveBuffProjection([allies],base,{}).find(x=>x.key==='atk').after,null);
  const resist=(key,label,amount)=>({key,label,amount,unit:'%',basis:'flat'});
  const light=resist('light-res','Light Res',20), dark=resist('dark-res','Dark Res',20);
  const layered=formationActiveBuffProjection([
    {stats:[light,dark]},
    {stats:[resist('light-res','Light Res',15),resist('lightning-res','Lightning Res',25)]},
    {stats:[resist('dark-res','Dark Res',10)]}
  ],{}, {'light-res':6,'dark-res':12,'lightning-res':6});
  assert.deepEqual(layered.map(row=>row.after),[null,null,31],'unverified overlapping standing effects stay unresolved; unrelated stats apply');
  const jobs=[{id:'main',name:'M'},{id:'sub',name:'S'}], context={unit:'unit',jobs};
  const record=(name,scope,job)=>({id:name,name,scope,jobs:job?[{...job,unit:'unit'}]:[]});
  const sort=formationActiveBuffOrder([record('A','Self',jobs[0]),record('B','Self',jobs[1]),
    record('C','Affected allies',jobs[0]),record('D','Affected allies',jobs[1]),record('E','Affected allies')],context);
  assert.deepEqual(sort.map(({row})=>row.id),['C','A','D','B','E']);
  assert.deepEqual(sort.map(({group})=>group.title),['Main job · M','Main job · M','Subjob · S','Subjob · S','Other effects']);
  const ramza={unit:'UN_FFT_P_RAMZ',label:'Ramza'};
  const ownRamza=formationMainJobBuffs(catalog,ramza);
  const ramzaResolved=new Set(units[ramza.unit].formationAbilityIds.mainActives.map(id=>units[ramza.unit].resolvedAbilityIds[id]||id));
  assert.ok(ownRamza.some(row=>row.name==='Shout+'&&row.aliases.includes('SK_FFT_EC_RAMZ_C_02C')));
  assert.ok(ownRamza.every(row=>row.aliases.some(id=>ramzaResolved.has(id))));
  assert.ok(!ownRamza.some(row=>row.aliases.includes('SK_LW_BSP_S_2_INIT')));
  const perrene=formationMainJobBuffs(catalog,{unit:'UN_LW_P_PRNE_01'});
  assert.ok(perrene.some(row=>row.name==='Ogre Form'));
  assert.ok(!perrene.some(row=>row.name==='Shout+'));
  assert.deepEqual(formationMainJobBuffs(catalog,{unit:'unknown'}),[]);
  const duplicateBase={name:'Shared',duration:3,stats:[{key:'atk',basis:'base-percent',amount:20}],mainUnitIds:['test'],aliases:['same']};
  const duplicateRows=[
    {...duplicateBase,id:'same:ally',scope:'Affected allies',includesCaster:true},
    {...duplicateBase,id:'same:self',scope:'Self'},
    {...duplicateBase,id:'different:self',scope:'Self',aliases:['other']},
    {...duplicateBase,id:'outside',scope:'Self',mainUnitIds:['other']}
  ];
  const unique=formationMainJobBuffs(duplicateRows,{unit:'test'});
  assert.deepEqual(unique.map(row=>row.id),['same:ally','different:self']);
  assert.deepEqual(unique[0].previousIds,['same:self']);
  const attackOnlyFixtures=[
    ['UN_LW_P_ALIA_01','Stag Impact','strike-pen',40],
    ['UN_F13L_P_LTNG','Area Sweep','area-pen',40],
    ['UN_FF5_P_FRIS','Pirate Raid','def-pen',50]
  ];
  for(const [unit,name,key,amount] of attackOnlyFixtures){
    const found=formationMainJobBuffs(catalog,{unit}).find(row=>row.name===name);
    assert.ok(found?.stats.some(stat=>stat.key===key&&stat.amount===amount&&stat.attackOnly&&stat.duration===null),unit+' '+name);
    assert.equal(formationActiveBuffProjection([found],{},{[key]:20}).find(row=>row.key===key).after,20+amount);
    assert.equal(formationActiveBuffProjection([found],{},{}).find(row=>row.key===key).after,amount);
  }
  assert.ok(catalog.filter(entry=>entry.stats.some(stat=>stat.attackOnly)&&entry.mainUnitIds.length).length>20);
  const caster={...ramza,slot:1}, alaya={unit:'UN_LW_P_ALIA_01',slot:2}, third={unit:'UN_LW_P_PRNE_01',slot:3};
  const formation=[caster,alaya,third], byCaster=new Map(formation.map(ctx=>[ctx.slot,new Set()]));
  const targets=new Map();
  const here=recipient=>formationBuffApplied({recipient,formation,options:ctx=>formationMainJobBuffs(catalog,ctx),
    selected:source=>byCaster.get(source.slot),targetFor:(_caster,row)=>targets.get(row.id)});
  const shout=ownRamza.find(row=>row.name==='Shout+'&&row.scope==='Affected allies');
  assert.ok(shout.includesCaster&&!shout.singleAlly);
  const stag=formationMainJobBuffs(catalog,alaya).find(row=>row.name==='Stag Impact');
  byCaster.get(caster.slot).add(shout.id);
  byCaster.get(alaya.slot).add(stag.id);
  assert.ok(here(alaya).some(({row,caster})=>row.id===shout.id&&caster.unit===ramza.unit));
  assert.ok(here(third).some(({row})=>row.id===shout.id));
  assert.ok(here(caster).some(({row})=>row.id===shout.id));
  assert.ok(!here(third).some(({row})=>row.id===stag.id),'attack-only self effect is not an ally buff');
  assert.ok(!here(caster).some(({row})=>row.id===stag.id),'caster does not receive another unit’s self effect');
  const applied=formationActiveBuffProjection(here(alaya).map(({row})=>row),{atk:428},{atk:971});
  assert.equal(applied.find(x=>x.key==='atk').after,1227,'ally buff uses recipient Basic');
  assert.equal(applied.find(x=>x.key==='strike-pen').after,40);
  targets.set(shout.id,[formationBuffUnitKey(third)]);
  assert.ok(here(third).some(({row})=>row.id===shout.id),'confirmed area recipient receives buff');
  assert.ok(!here(alaya).some(({row})=>row.id===shout.id),'unchecked allies no longer receive guessed area buff');
  assert.ok(!here(caster).some(({row})=>row.id===shout.id),'caster can be excluded when not in selected area');
  targets.delete(shout.id);
  byCaster.get(caster.slot).delete(shout.id);
  assert.ok(!here(alaya).some(({row})=>row.id===shout.id),'disabling source removes recipient buff');
  const shishi=catalog.find(row=>row.scope==='Another ally'&&row.name==='Hidden Art: Shishi'&&row.mainUnitIds.length);
  assert.ok(shishi.singleAlly&&!shishi.includesCaster);
  formation[0]={unit:shishi.mainUnitIds[0],slot:1};
  byCaster.get(caster.slot).add(shishi.id);
  targets.set(shishi.id,formationBuffUnitKey(third));
  assert.ok(here(third).some(({row})=>row.id===shishi.id),'selected recipient receives single-target buff');
  assert.ok(!here(alaya).some(({row})=>row.id===shishi.id),'other ally does not receive single-target buff');
  assert.ok(!here(formation[0]).some(({row})=>row.id===shishi.id),'another-ally effect is not applied to caster');
  formation.pop();
  assert.ok(!here(alaya).some(({row})=>row.id===shishi.id),'replacing/removing recipient does not silently retarget');
  console.log(`Verified ${catalog.length} archive-backed active buff choices (${catalog.filter(e=>e.scope!=='Self').length} ally-targeted), Shout+, self scope, unknown basis, and stacking guard.`);
}finally{await rm(temp,{recursive:true,force:true});}
