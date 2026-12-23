const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs/promises');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',ray='SK_FF7_EC_AERT_C_01B';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({acceptDownloads:true,viewport:{width:1440,height:950}});p.setDefaultTimeout(7000);
const response=await p.goto(root+'?unit=UN_FF7_P_AERT');console.log('build',response.headers()['x-workshop-local-revision']);
const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+ray+'"]');
if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
await card.getByRole('button',{name:'Edit ability',exact:true}).click();const d=p.getByRole('dialog');
await d.getByRole('button',{name:'Effects',exact:true}).click();
await d.locator('select[data-path*=bbrk]').selectOption({label:'Magic'});
await d.locator('[data-path='+JSON.stringify(JSON.stringify(['$piercing']))+']').selectOption('{"line":1,"pierce":1}');
await d.locator('select[data-path=\'["target"]\']').selectOption('11');
await d.locator('select[data-path=\'["range_s"]\']').selectOption('10');
await d.locator('input[data-path=\'["range_l"]\']').fill('5');

const input=d.locator('textarea[data-path*=SkillExpr]');const original=await input.inputValue();a.ok(original.length>10);
const edited=original+' TEST QA description.';await input.fill(edited);
await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
await p.reload();await p.waitForFunction(()=>data?.records);
await p.locator('#reviewTab').click();
const unit=p.locator('#review .review-unit').filter({hasText:'Aerith (TEST)'}).first();
const btn=unit.getByRole('button',{name:'Download Offline bundle (ZIP)',exact:true});
a.ok(await btn.isVisible());
a.equal(await unit.locator('input[name=author]').count(),0);
a.equal(await unit.locator('details.review-zip').count(),0);
a.ok(await unit.evaluate(n=>n.querySelector('.review-zip').getBoundingClientRect().top<n.querySelector('.review-columns').getBoundingClientRect().top));
const group=unit.locator('.review-record-group').filter({hasText:'Ray of the Ancients'});a.equal(await group.count(),1);
a.equal(await group.locator('.review-row').count(),6);
p.on('response',async res=>{if(res.url().endsWith('/review-zip')){console.log('response',res.status());if(!res.ok())console.log(await res.text());}});const [dl]=await Promise.all([p.waitForEvent('download',{timeout:75000}),btn.click()]).catch(async e=>{console.log('status',await unit.locator('.review-zip [role=status]').innerText());throw e});
a.equal(dl.suggestedFilename(),'wotv-test-offline-bundle.zip');
const rootPrefix='data/offline-server/mods/';
const py=require('node:child_process').spawnSync('python',['-c',[
 'import sys,zipfile,json,pathlib,subprocess',
 'launcher=pathlib.Path.cwd().parents[3]/"Tactician Launcher"',
 'mp=launcher/"offline/extracted/masterparam"',
 'prefix="data/offline-server/mods/"',
 'z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None',
 'names=z.namelist(); assert not any("handoff" in n or "/dlc/" in n or ".dlc" in n for n in names),names',
 'for n in names:',
 ' if "/masterparam/" in n:',
 '  base=json.loads((mp/pathlib.Path(n).name).read_text(encoding="utf-8-sig")); edited=json.loads(z.read(n)); assert edited["items"][:len(base["items"])]==base["items"],n',
 'check=subprocess.run([str(launcher/"offline/python/python.exe"),str(launcher/"offline/server/check_mods.py"),sys.argv[1],"--base",str(mp)],capture_output=True,text=True,encoding="utf8",errors="replace",timeout=40)',
 'assert check.returncode==0,check.stdout+check.stderr',
 'print(json.dumps({n:json.loads(z.read(n)) for n in names if n.endswith(".json")}))'
].join('\n'),await dl.path()],{encoding:'utf8',windowsHide:true,maxBuffer:30*1024*1024});
a.equal(py.status,0,String(py.stderr));const payload=JSON.parse(py.stdout);
a.equal(payload[rootPrefix+'text/SkillExpr.json'][ray+'1'],edited);
a.equal(payload[rootPrefix+'text/SkillName.json'][ray+'1'],'Ray of the Ancients');
a.equal(payload[rootPrefix+'text/UnitName.json']['UN_FF7_P_AERT1'],'Aerith');
a.ok(!Object.hasOwn(payload[rootPrefix+'text/SkillExpr.json'],ray));
const inherited=await p.evaluate(()=>compileOfflineText({new_rows:[
 {table:'Skill',copy_of:'SK_FF7_EC_AERT_C_01',iname:'SK_FF7_EC_AERT_C_011'},
 {table:'Skill',copy_of:'SK_FF7_AERT_M_3',iname:'SK_FF7_AERT_M_31'},
 {table:'Skill',copy_of:'SK_FF7_EC_AERT_C_01B',iname:'SK_FF7_EC_AERT_C_01B1'},
 {table:'Skill',copy_of:'SK_FF7_EC_AERT_C_02B_B',iname:'SK_FF7_EC_AERT_C_02B_B1'},
 {table:'Unit',copy_of:'UN_FF7_P_AERT',iname:'UN_FF7_P_AERT1'}
]},[]));
for(const id of ['SK_FF7_EC_AERT_C_011','SK_FF7_AERT_M_31','SK_FF7_EC_AERT_C_01B1','SK_FF7_EC_AERT_C_02B_B1'])a.ok(inherited.SkillName[id],id);
for(const id of ['SK_FF7_EC_AERT_C_011','SK_FF7_AERT_M_31'])a.ok(inherited.SkillExpr[id],id);
a.equal(inherited.UnitName.UN_FF7_P_AERT1,'Aerith');
const skills=payload['data/offline-server/mods/masterparam/Skill.json'];a.ok(skills);
a.equal(skills.items.find(x=>x.iname===ray+'1').bbrk,3);a.equal(skills.items.find(x=>x.iname===ray+'1').pierce,1);a.ok(!Object.hasOwn(skills.items.find(x=>x.iname===ray),'bbrk'));
a.deepEqual(Object.keys(payload).sort(),[
 ...['Skill','Unit','UnitAbilityBoard'].map(n=>rootPrefix+'masterparam/'+n+'.json'),
 ...['SkillName','SkillExpr','UnitName','UnitExpr'].map(n=>rootPrefix+'text/'+n+'.json')
].sort());
// Exercise the exact controls from Review, not a direct request to the checker.
await p.getByLabel('New edit pack name').fill('FF7');
await Promise.all([p.waitForURL(url=>Boolean(url.searchParams.get('pack'))),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);
await p.waitForFunction(()=>data?.records&&activeEditPack);
await p.locator('#reviewTab').click();
const namedPack=p.locator('#review > .panel').filter({has:p.getByRole('heading',{name:'FF7',exact:true})}).first();
const status=namedPack.locator('.review-zip [role=status]');
await namedPack.getByRole('button',{name:'Validate maintainer ZIP',exact:true}).click();
await p.waitForFunction(()=>/Ready to download\.|rejected|Piercing requires|does not resolve|cannot/i.test(
 document.querySelector('#review > .panel .review-zip [role=status]')?.textContent||''),null,{timeout:75000});
a.match(await status.innerText(),/^Ready to download\./);
const maintainer=namedPack.getByRole('button',{name:'Download maintainer ZIP',exact:true});
a.equal(await maintainer.isEnabled(),true);
const [out]=await Promise.all([p.waitForEvent('download',{timeout:15000}),maintainer.click()]);
const extract=require('node:child_process').spawnSync('python',['-c',`import sys,zipfile,io,json;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.testzip() is None;assert sorted(z.namelist())==["edit-pack.json","localization-handoff.json"];print(json.dumps({n:json.loads(z.read(n)) for n in z.namelist()}))`],{input:await fs.readFile(await out.path()),windowsHide:true});
a.equal(extract.status,0,String(extract.stderr));
const fixture=JSON.parse(extract.stdout),records=fixture['edit-pack.json'];
a.deepEqual(fixture['localization-handoff.json'].changes,[{unit:'UN_FF7_P_AERT',table:'SkillExpr',source_key:'SkillExpr:'+ray,source_text:original,target_key:'SkillExpr:'+ray+'1',text:edited}]);
const after=records.new_rows.find(r=>r.iname===ray+'1');
a.equal(after.line,1);a.equal(after.pierce,1);a.equal(after.target,11);a.equal(after.range_s,10);a.equal(after.range_l,5);
const bridge=records.new_rows.find(r=>r.replace?.some(x=>x.skill_after===after.iname));a.ok(bridge);
const board=records.new_rows.find(r=>r.table==='UnitAbilityBoard'),testUnit=records.new_rows.find(r=>r.table==='Unit');
a.equal(board.iname,testUnit.iname);a.ok(JSON.stringify(board).includes(bridge.iname));
a.deepEqual(records.text,[]);

for(const width of [1440,390]){await p.setViewportSize({width,height:950});a.ok(await maintainer.isVisible());const over=await namedPack.evaluate(n=>n.scrollWidth-n.clientWidth);a.ok(over<3,width+'px overflow '+over);}
console.log('PASS actual Offline and FF7 maintainer ZIP downloads preserve Ray TEST edits, copied links and English text');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
