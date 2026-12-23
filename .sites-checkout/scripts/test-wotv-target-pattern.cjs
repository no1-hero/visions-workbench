const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const uid='UN_FF7_P_TIFA',skill='SK_FF7_TIFA_M_2';
(async()=>{
 const served=await fetch(root+'/app.js'),build=served.headers.get('x-workshop-local-revision');
 a.ok((await served.text()).includes('function populateGeometryChoices'),'geometry candidate is not served yet');
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [390,1440]){
  const p=await b.newPage({viewport:{width,height:950},acceptDownloads:true});
  p.setDefaultTimeout(12000);
  const open=async()=>{
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
   await p.getByRole('searchbox',{name:'Find a record'}).fill(skill);
   await p.locator('[data-record-desk-key="Skill:'+skill+'"]').click();
  };
  await p.goto(root+'?unit='+uid);await open();
  const host=p.locator('[data-inline-test-editor]');
  const pattern=host.locator('select[data-path=\'["range_s"]\']');
  const radius=host.locator('input[data-path=\'["range_l"]\']');
  await pattern.waitFor();
  a.equal(await pattern.inputValue(),'0');a.equal(await radius.inputValue(),'1');
  a.match(await pattern.evaluate(x=>x.closest('label').textContent),/Cast pattern/);
  a.doesNotMatch(await pattern.evaluate(x=>x.closest('label').textContent),/Minimum range/);
  a.equal(await pattern.locator('option[value="2"]').textContent(),'Recorded cast pattern 2');
  a.equal(await pattern.locator('option[value="11"]').count(),0);
  await radius.fill('3');
  await pattern.locator('option[value="11"]').waitFor({state:'attached'});
  await radius.fill('1');
  a.equal(await pattern.locator('option[value="11"]').count(),0);
  await pattern.selectOption('2');
  await host.getByRole('button',{name:'Save to TEST',exact:true}).click();
  await p.reload();await p.locator('.unit-dossier-editor').waitFor();
  const material=await p.evaluate(({uid,skill})=>{
   const key='Skill:'+skill,r=data.records[key].raw,c=copies[variants[uid].kit[key]];
   const x=materializeFullFork(unit)['Skill:'+c.iname];
   return [r.range_s,r.range_l,x.range_s,x.range_l];
  },{uid,skill});
  a.deepEqual(material,[0,1,2,1]);
  await p.locator('#reviewTab').click();
  const zip=p.locator('.review-zip');
  await zip.locator('summary').press('Enter');
  await zip.getByLabel('Author',{exact:true}).fill('Disposable QA');
  await zip.getByRole('button',{name:'Validate',exact:true}).click();
  const download=zip.getByRole('button',{name:'Download ZIP locally'});
  await p.waitForFunction(()=>[...document.querySelectorAll('.review-zip button')].some(x=>x.textContent==='Download ZIP locally'&&!x.disabled),{},{timeout:32000});
  const [file]=await Promise.all([p.waitForEvent('download'),download.press('Enter')]);
  const read=spawnSync('py',['-3.12','-c','import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(z.read("edit-pack.json").decode())',await file.path()],{encoding:'utf8',windowsHide:true});
  a.equal(read.status,0,read.stderr);
  const pack=JSON.parse(read.stdout),row=pack.new_rows.find(r=>r.table==='Skill'&&r.copy_of===skill);
  a.equal(row.range_s,2);a.equal(Object.hasOwn(row,'range_l'),false);
  const storage=await p.evaluate(()=>localStorage.getItem(storeKey));
  await p.evaluate(({uid,skill,storage})=>{
   const saved=JSON.parse(storage);
   const key='Skill:'+skill, target=saved.variants[uid].kit[key];
   const row=Object.values(saved.draft).find(d=>d.key===target&&d.path.join('.')==='range_s');
   row.after=11;
   localStorage.setItem(storeKey,JSON.stringify(saved));
  },{uid,skill,storage});
  await p.reload();await p.locator('.unit-dossier-editor').waitFor();
  a.equal(await p.evaluate(()=>sourceHeld.some(x=>x.path[0]==='range_s'&&x.before===0&&x.after===11&&x.geometryHeld)),true);
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  console.log(build+' / '+width+'px PASS pattern 2 at radius 1; exact ZIP; unsupported saved code held; original unchanged');
  await p.close();
 }}finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
