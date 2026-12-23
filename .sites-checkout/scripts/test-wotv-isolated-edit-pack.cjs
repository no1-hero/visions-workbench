const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const wb='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const A='UN_FF7_P_AERT', T='UN_FF7_P_TIFA', Q='UN_PRS5_P_QUNT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const d=await (await fetch(wb+'/data')).json();
 for(const width of [390,1440]){
  const ctx=await b.newContext({viewport:{width,height:1000},acceptDownloads:true});
  const p=await ctx.newPage(), errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(12000);
  const go=async(id,pack='')=>p.goto(wb+'?unit='+id+(pack?'&pack='+pack:''));
  const hp=async delta=>{
   await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
   const f=p.locator('#kitDetail input[type=number][data-path*="hp"]:enabled').first();
   const [before, path]=await f.evaluate(e=>[Number(e.value),JSON.parse(e.dataset.path)]);
   await f.fill(String(before+delta));await f.press('Tab');return {before,after:before+delta,path};
  };
  await go(A);await hp(3);
  const main=await p.evaluate(()=>storeKey);
  const general=await p.evaluate(k=>localStorage.getItem(k),main);assert(general);
  await p.getByLabel('New edit pack name').fill('Unrelated plan');
  await p.getByRole('button',{name:'Start edit pack',exact:true}).click();await p.waitForURL(/pack=/);
  const other=new URL(p.url()).searchParams.get('pack');await hp(5);
  await p.getByRole('button',{name:'Back to general drafts'}).click();await p.waitForURL(wb);
  await p.getByLabel('New edit pack name').fill('Two-unit handoff');
  await p.getByRole('button',{name:'Start edit pack',exact:true}).click();await p.waitForURL(/pack=/);
  const pack=new URL(p.url()).searchParams.get('pack');assert.notEqual(pack,other);
  await p.getByRole('button',{name:'Review whole pack'}).click();
  let block=p.locator('.review-zip');await block.locator('summary').click();
  await block.getByLabel('Author',{exact:true}).fill('Disposable QA');
  await block.getByRole('button',{name:'Validate',exact:true}).click();
  await block.getByText('This edit pack has no changes.',{exact:true}).waitFor();
  await go(A,pack);const a=await hp(1);await go(T,pack);const t=await hp(2);
  if(width===1440){ await go(T,pack);
  await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
  await p.getByRole('searchbox',{name:'Find a record'}).fill('SK_FF7_TIFA_M_2');
  await p.locator('[data-record-desk-key="Skill:SK_FF7_TIFA_M_2"]').click();
  const range=p.locator('[data-inline-test-editor] input[data-path=\'["range_l"]\']');
  assert.equal(await range.inputValue(),'1');await range.fill('2');
  await p.getByRole('button',{name:'Save to TEST',exact:true}).click(); }
  await p.getByRole('button',{name:'Edit existing TEST',exact:true}).click();
  const native=p.locator('#existingTestPanel');
  await native.getByRole('button',{name:'Queen (TEST)',exact:true}).click();
  const qhp=native.getByLabel('Raw HP, tier 1',{exact:true});
  const qb=Number(await qhp.inputValue());await qhp.fill(String(qb+1));
  await native.getByRole('button',{name:'Save to existing TEST draft'}).click();
  await native.getByText(/Saved browser draft/).waitFor();
  await p.getByRole('button',{name:'Back to general drafts'}).click();await p.waitForURL(wb);
  await p.getByLabel('Saved edit packs').selectOption(pack);await p.getByRole('button',{name:'Open edit pack'}).click();await p.waitForURL(/pack=/);
  await p.getByRole('button',{name:'Review whole pack'}).click();
  assert.equal(await p.locator('.review-zip').count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  block=p.locator('.review-zip');await block.locator('summary').click();
  assert.equal(await block.getByLabel('Pack title').inputValue(),'Two-unit handoff');
  await block.getByLabel('Author',{exact:true}).fill('Disposable QA');
  const waiting=p.waitForResponse(r=>r.url()===wb+'/review-zip',{timeout:55000});
  await block.getByRole('button',{name:'Validate',exact:true}).click();
  const r=await waiting;assert.equal(r.status(),200,r.ok()?'':await r.text());
  const dw=p.waitForEvent('download');await block.getByRole('button',{name:'Download ZIP locally'}).click();const file=await dw;
  const res=spawnSync(process.env.SystemRoot+'/py.exe',['-3.12','-c',"import json,sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);assert z.namelist()==['edit-pack.json'] and z.testzip() is None;print(json.dumps(json.loads(z.read('edit-pack.json'))))",await file.path()],{encoding:'utf8',windowsHide:true});
  assert.equal(res.status,0,res.stderr);const out=JSON.parse(res.stdout);
  assert.deepEqual(out.changes,[{table:'Unit',iname:Q,field:'/status/0/hp',before:qb,after:qb+1}]);assert.deepEqual(out.text,[]); if(width===1440)console.log(JSON.stringify(out.new_rows.filter(x=>x.table==='Skill')));assert.deepEqual(out.new_rows.map(x=>x.table).sort(),[...(width===1440?Array(4).fill('Skill'):[]),'Unit','Unit','UnitAbilityBoard','UnitAbilityBoard']); if(width===1440)assert.equal(out.new_rows.find(x=>x.table==='Skill'&&x.copy_of==='SK_FF7_TIFA_M_2').range_l,2);
  for(const [id,expected] of [[A,a],[T,t]]){
   const u=out.new_rows.find(x=>x.copy_of===id&&x.table==='Unit'),board=out.new_rows.find(x=>x.copy_of===id&&x.table==='UnitAbilityBoard');
   assert(u&&board);assert.equal(u.iname,board.iname);
   assert.equal(expected.path.reduce((o,k)=>o[k],u),expected.after);
   assert.equal(expected.path.reduce((o,k)=>o[k],d.records['Unit:'+id].raw),expected.before);
  }
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),main),general);
  const stale=p.locator('.review-zip').getByRole('button',{name:'Download ZIP locally'});
  const p2=await ctx.newPage();await p2.goto(wb+'?unit='+A+'&pack='+pack);
  await p2.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Stats',exact:true}).click();
  const f=p2.locator('#kitDetail input[type=number][data-path*="hp"]:enabled').first();
  await f.fill(String(a.after+1));await f.press('Tab');
  await block.getByText(/changed in another tab/).waitFor();assert(await stale.isDisabled());
  assert.deepEqual(errs,[]);await ctx.close();console.log(width+'px: pack starts empty, reopens, exact two-unit ZIP, no other drafts, cross-tab stale protection.');
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});

