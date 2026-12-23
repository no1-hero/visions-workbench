const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',u='UN_NIER_P_N2TB', donor='BUFF_MA_LW_VNLA_3_S_2', buff='BUFF_MA_NIER_N2TB_S',skill='SK_MA_NIER_N2TB';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true}),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(11000);
const folder=process.env.WB_PAIRED_CAND;
if(folder){const w=fs.readFileSync(path.join(folder,'worker','wotv-record-workbench-local.js'),'utf8');const m=w.match(/const model=JSON\.parse\((.+)\);/);a(m);
 const data=JSON.parse(JSON.parse(m[1]));await p.route(root+'/data',r=>r.fulfill({body:JSON.stringify(data),contentType:'application/json'}));
 await p.route(root+'/app.js',r=>r.fulfill({path:path.join(folder,'scripts','wotv-tactician-workbench-client.js'),contentType:'application/javascript'}));
}
const open=async()=>{await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
 await p.getByRole('searchbox',{name:'Find a record'}).fill(skill);
 await p.locator('[data-record-desk-key="Skill:'+skill+'"]').click();
 await p.locator('[data-record-desk-link="Buff:'+buff+'"]').click();};
await p.goto(root+'?unit='+u);await open();
const both=()=>p.evaluate(({u,buff,donor})=>{const key=formRecord('Buff:'+buff),r=data.records['Buff:'+buff],entry=r.fields.find(x=>x.path[0]==='$trigger'),option=entry.choices.find(x=>x.source===donor);
 const twin=data.conditionExportTwins?.['Buff:'+buff]?.[option.value];
 return {k:key,raw:r.raw,value:option.value,twin,copy:copies[key]||null,condition:copies[key]?.conditionPair||null};
},{u,buff,donor});
const start=await both();a.equal(start.raw.conds,undefined);a.equal(start.twin.effect.iname,donor);a.deepEqual(start.twin.companion.content_condtions,[1,2,3]);
const select=p.locator('[data-inline-test-editor] select[data-path=\'["$trigger"]\']');
await select.selectOption(start.value);await p.getByRole('button',{name:'Save to TEST',exact:true}).click();
const saved=await both();a(saved.copy);a.equal(saved.copy.source,'Buff:'+buff);a.equal(saved.condition.iname,saved.copy.iname);a.deepEqual(saved.condition.fields,{content_condtions:[1,2,3]});
const combo=Boolean(process.env.WB_PAIRED_COMBO);
let changedSkill;
if(combo){
 const cats=p.getByRole('group',{name:'Unit dossier categories'});
 await cats.getByRole('button',{name:/^Active Abilities/}).click();
 const card=p.locator('[data-dossier-skill="SK_NIER_N2TB_M_2"]');
 if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
 await card.getByRole('button',{name:'Edit ability',exact:true}).click();
 const d=p.getByRole('dialog'),cost=d.locator(`input[data-path='["cost_ap"]']`);
 a.equal(await cost.inputValue(),'30');
 await cost.fill('31');await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
 changedSkill=await p.evaluate(()=>copies[formRecord('Skill:SK_NIER_N2TB_M_2')]?.iname);
 a.match(changedSkill,/^SK_NIER_N2TB_M_2[1-9]\d*$/);
}
await p.reload();await open();a.deepEqual(await both(),saved);
await p.locator('#reviewTab').click();const box=p.locator('.review-zip');await box.locator('summary').click();
await box.getByLabel('Author',{exact:true}).fill('Disposable QA');await box.getByRole('button',{name:'Validate',exact:true}).click();
const download=box.getByRole('button',{name:'Download ZIP locally'});
await p.waitForFunction(()=>document.querySelector('.review-zip button[type=submit]')&&!document.querySelector('.review-zip button[type=submit]').disabled);
if(await download.isDisabled())throw Error(await box.getByRole('status').innerText());
const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
const cmd=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await file.path()],{encoding:'utf8',windowsHide:true});
a.equal(cmd.status,0,cmd.stderr);const pack=JSON.parse(cmd.stdout),nn=pack.new_rows.filter(x=>x.iname===saved.copy.iname);
a.deepEqual(nn.map(x=>[x.table,x.copy_of]),[['Buff',donor],['BuffCustomCondition',donor]]);
if(combo){
 a.deepEqual(pack.changes,[]);
 a.deepEqual(pack.new_rows.find(x=>x.iname===changedSkill),{table:'Skill',copy_of:'SK_NIER_N2TB_M_2',iname:changedSkill,cost_ap:31});
 console.log('PASS combined one-file pack: 2B Whirling Vortex AP cost + independent paired Master Ability condition');
}
a.deepEqual(errs,[]);console.log('PASS 2B independent condition pick, same receiver ID on both rows, reload, locally validated one-JSON ZIP');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
