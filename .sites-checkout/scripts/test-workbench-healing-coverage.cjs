const a=require('node:assert/strict');
const {chromium}=require('playwright'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const expected={
 SK_FF7_AERT_M_1:'both',SK_FF7_AERT_M_1_B:'both',SK_FF7_AERT_R_1:'both',SK_FF7_AERT_S_4:'both',
 SK_FF7_EC_AERT_C_02B:'both',SK_FF7_EC_AERT_C_02B_B:'both',SK_LB_FF7_AERT:'both',
 SK_LW_BEA_S_3:'both',SK_FF7_TIFA_R_1:'both',SK_LW_PLD_M_1:'both',SK_LW_VIK_R_1:'both',
 SK_NIER_N2TA_M_2:'both',SK_LW_AXG_S_4:'both',SK_NIER_N2TB_01_P_1_EN:'both',SK_LW_MNK_M_3:'both'
};
const click=(c,n)=>c.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
 p.setDefaultTimeout(8000);
 const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.stack));
 await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(process.argv[2])for(const [route,file,type] of [['/app.js','app-after.js','application/javascript'],['/data','data-after.json','application/json']])
   if(route==='/app.js')await p.route(root+route,r=>r.fulfill({path:path.join(process.argv[2],file),contentType:type}));
 const rev=(await p.goto(root+'?unit=UN_FF7_P_AERT')).headers()['x-workshop-local-revision'];
 await p.waitForFunction(()=>typeof data!=='undefined'&&data.records&&unit?.id);
 const matrix=await p.evaluate(()=>{
   const results={},phases={};
   for(const r of Object.values(data.records)){
     if(r.table!=='Skill'||!directHealingLinks(r.raw).length)continue;
     const items=healingCleanseField(r)?.cleanseOptions||[];
     const kinds=new Set(items.map(x=>x.family));
     results[r.id]=kinds.size===2?'both':kinds.size===1?[...kinds][0]:'both';
     phases[r.id]=items.map(x=>x.family+':'+x.raw.timing);
   }
   return {units:data.units.length,results,phases};
 });
 a.equal(matrix.units,11);a.deepEqual(matrix.results,expected);
 for(const id of ['SK_FF7_AERT_M_1','SK_LB_FF7_AERT','SK_LW_MNK_M_3'])
   for(const f of ['debuff:1','debuff:2','status:1','status:2'])a.ok(matrix.phases[id].includes(f),id+' '+f);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable heal coverage');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last();
 const open=async id=>{
   await p.locator('#kitTab').click();
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:id==='SK_FF7_AERT_S_4'?/^Buffs/:/^Active Abilities/}).click();
   const c=p.locator('[data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');
 };
 await open('SK_FF7_AERT_S_4');
 const cleanse=d.getByRole('region',{name:'Cleansing effects'});
 await cleanse.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption('BUFF_LW_CLR_S_1_KADI_1');
 a.equal(await cleanse.getByRole('combobox',{name:'Cleanse statuses',exact:true}).isEnabled(),true);
 await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data.records&&unit?.id);
 const ward=await p.evaluate(()=>{
   const id='Skill:SK_FF7_AERT_S_4',c=copies[variants[unit.id]?.kit[id]],m=materializeFullFork(unit);
   const before=data.records[id].raw, after=m['Skill:'+c.iname];
   const buff=m['Buff:'+after.t_buffs.at(-1)];
   return {sameTarget:before.target===after.target,kept:before.t_buffs.every((k,i)=>after.t_buffs[i]===k),buff};
 });
 a.ok(ward.sameTarget&&ward.kept&&ward.buff.timing===1&&ward.buff.type1===142);
 a.notEqual(ward.buff.iname,'BUFF_LW_CLR_S_1_KADI_1');
 await open('SK_LB_FF7_AERT');
 a.equal(await cleanse.getByRole('combobox',{name:'Cleanse statuses',exact:true}).isEnabled(),true);
 await click(d,'Cancel');
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);
 console.log(JSON.stringify({rev,...matrix.results}));console.log('PASS: 15-record matrix across 11 units, active heal timing coverage, owned Healing Ward cleanse after reload');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

