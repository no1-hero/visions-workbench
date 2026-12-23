const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const id='SK_FF7_EC_AERT_C_01B',master=path.resolve(__dirname,'../../../../Game data and tables/master game folder/Tactician Launcher/offline/extracted/masterparam');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true});p.setDefaultTimeout(20000);
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 const card=p.locator('[data-dossier-skill="'+id+'"]').first(),dlg=p.getByRole('dialog');
 const edit=async()=>{
  await p.locator('.unit-dossier-editor').waitFor();
  if(!await card.count())await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  await card.getByRole('button',{name:'Edit ability',exact:true}).click();
 };
 const toggle=dlg.locator('[data-path='+JSON.stringify(JSON.stringify(['$piercing']))+']');
 const save=async()=>{await dlg.getByRole('button',{name:'Save to TEST',exact:true}).click();await dlg.waitFor({state:'hidden'});};
 await edit();a.equal(await toggle.inputValue(),'{}');
 const aim=dlg.getByRole('option',{name:'Four-direction aim',exact:true});
 a.equal(await aim.getAttribute('value'),'0');
 a.equal(await aim.evaluate(o=>o.selected),true);
 await toggle.selectOption('{"line":1,"pierce":1}');
 await dlg.locator('select[data-path=\'["target"]\']').selectOption('11');
 await dlg.locator('input[data-path=\'["cost_ap"]\']').fill('21');
 await dlg.locator('input[data-path=\'["range_l"]\']').fill('5');
 await save();
 await card.locator(':scope > .unit-dossier-ability-body .dossier-archive-aim[data-state="ready"]').waitFor();
 a.match(await card.locator(':scope > .unit-dossier-ability-body').innerText(),/Enemies only[\s\S]+Immobilize[\s\S]+5 tiles[\s\S]+Piercing line/);
 a.equal(await card.getByText('Active TEST ability',{exact:true}).count(),0);
 await p.reload();await edit();a.equal(await toggle.inputValue(),'{"line":1,"pierce":1}');
 a.equal(await dlg.locator('select[data-path=\'["range_s"]\']').inputValue(),'0');
 await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
 const pack=await p.evaluate(()=>compileReviewEditPack(unit,Object.entries(draft).filter(([,d])=>d.unit===unit.id),Object.entries(copies).filter(([,c])=>c.unit===unit.id),{title:'QA',author:'QA',notes:'Disposable Piercing test'}));
 const skill=pack.new_rows.find(r=>r.table==='Skill'&&r.copy_of===id);a.ok(skill);a.equal(skill.copy_of,id);
 a.deepEqual(Object.keys(skill).sort(),['copy_of','cost_ap','iname','line','pierce','range_l','table','target']);
 a.equal(skill.line,1);a.equal(skill.pierce,1);a.equal(skill.cost_ap,21);a.equal(skill.target,11);a.equal(skill.range_l,5);
 await p.locator('#reviewTab').press('Enter');
 const form=p.locator('.review-zip');await form.locator('summary').press('Enter');
 await form.getByLabel('Author',{exact:true}).fill('Disposable QA');
 await form.getByRole('button',{name:'Validate',exact:true}).click();
 await form.getByText('Passed local validation for Offline files only.',{exact:false}).waitFor({timeout:60000});
 a.ok(await form.getByRole('button',{name:'Download ZIP locally'}).isDisabled());
 const table=path.join(master,'Skill.json'),original=read(table);
 const dl=p.waitForEvent('download',{timeout:60000}); await form.getByRole('button',{name:'Download Skill.json',exact:true}).click();
 const edited=read(await (await dl).path());
 const donor=original.items.find(r=>r.iname===id);
 const link=pack.new_rows.find(r=>r.table==='Skill'&&r.copy_of==='SK_FF7_EC_AERT_C_01');
 const donorLink=original.items.find(r=>r.iname===link.copy_of);
 a.deepEqual(Object.keys(link).sort(),['copy_of','iname','replace','table']);
 a.deepEqual(link.replace,[{skill_base:'SK_FF7_AERT_M_2',skill_after:skill.iname}]);
 a.deepEqual(edited,{...original,items:[...original.items,{...donor,iname:skill.iname,cost_ap:21,line:1,pierce:1,target:11,range_l:5},{...donorLink,iname:link.iname,replace:link.replace}]});
 const board=pack.new_rows.find(r=>r.table==='UnitAbilityBoard'),testUnit=pack.new_rows.find(r=>r.table==='Unit');
 a.equal(board.iname,testUnit.iname);
 a.ok(board.panels.some(x=>x.ability===link.iname||Object.values(x).includes(link.iname))||JSON.stringify(board).includes(link.iname));
 for(const mode of ['zip','missing flag','out-of-range']){
  const result=await p.evaluate(async({pack,mode})=>{
   const row=pack.new_rows.find(r=>r.table==='Skill');
   if(mode==='missing flag')delete row.line;
   if(mode==='out-of-range')row.range_l=999;
   const nativeOnly=mode!=='zip';
   const r=await fetch('/_offline/wotv-record-workbench/review-zip',{method:'POST',
    headers:{'content-type':'application/json','x-workbench-export':nativeOnly?'validate-native':'validate'},
    body:JSON.stringify({revision:data.revision,pack,...(nativeOnly?{nativeOnly:true}:{})})});
   return [r.status,await r.text()];
  },{pack,mode});if(mode==='zip')a.equal(result[0],200);else{a.equal(result[0],422,result[1]);a.match(result[1],mode==='out-of-range'?/range|observed/:/Piercing requires/);}
 }
 await p.reload();await edit();await toggle.selectOption('{}');await save();
 await p.reload();await edit();a.equal(await toggle.inputValue(),'{}');a.equal(await dlg.locator('input[data-path=\'["cost_ap"]\']').inputValue(),'21');
 const typed=await p.evaluate(()=>{
  const material={'SkillExc:SKE_QA':{reduce_dmg_dist_min:2,reduce_dmg_dist_max:5}};
  return [527,528,532,533,364,365].map(type=>effectLaneDisplay({type1:type,calc1:type<500?1:30,val1:20,id1:'SKE_QA'},1,{material}));
 });
 a.match(typed[0],/^Physical Damage Reduction /);a.match(typed[1],/^Magic Damage Reduction /);
 a.match(typed[2],/^Physical Damage Reduction for Wider Attack Area /);a.match(typed[3],/^Magic Damage Reduction for Wider Attack Area /);
 a.match(typed[4],/^Physical Proximity Res 20%.*2–5 panels/);a.match(typed[5],/^Magic Proximity Res 20%.*2–5 panels/);
 console.log('Ray Enemies only + Piercing updates the same card, saves, exports, and reverts; all six DR categories resolved.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
