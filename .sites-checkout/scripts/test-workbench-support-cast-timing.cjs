const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(8500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const uid='UN_FF7_P_AERT',refocus='SK_FF7_AERT_S_2',ray='SK_FF7_EC_AERT_C_01B',res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 const coverage=await p.evaluate(()=>Object.values(data.records).filter(r=>r.table==='Skill'&&castTempoField(r)).length);
 a.ok(coverage>100);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable support cast');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),mode=d.getByRole('combobox',{name:'Cast timing mode',exact:true});
 const open=async id=>{await p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab')),id);await d.waitFor();await click(d,'Settings');};
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready()};
 const dataFor=id=>p.evaluate(id=>{const k='Skill:'+id,c=copies[variants[unit.id]?.kit[k]],r=data.records[k].raw;return {base:r,actual:c?materializeFullFork(unit)?.['Skill:'+c.iname]:r};},id);
 const formation=()=>p.evaluate(async()=>{const snap=await buildPrivateFormationSnapshot(unit);
 const r=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...snap,surface:'workbench-component',search:''}})});
 return [r.status,r.ok?'ok':(await r.text()).slice(0,350)];});
 await open(refocus);a.equal(await mode.inputValue(),'instant');await mode.selectOption('cast');
 await d.getByRole('spinbutton',{name:'Cast speed (initial rank)',exact:true}).fill('180');
 await d.getByRole('spinbutton',{name:'Cast speed (max rank)',exact:true}).fill('340');
 a.match(await d.locator('.test-edit-chips').innerText(),/Cast 340/);
 await click(d,'Review changes');a.match(await d.locator('[data-ability-workspace-zone="review"]').innerText(),/Cast · 180 initial \/ 340 max/);
 await save();let q=await dataFor(refocus);
 a.deepEqual([q.actual.ct_type,q.actual.ct_spd,q.actual.ct_spd1],[1,180,340]);a.equal(q.base.ct_type,undefined);
 for(const k of ['target','eff_type','t_buffs','s_buffs','cost_ap','cost_mp'])a.deepEqual(q.actual[k],q.base[k],k);
 if(!process.argv[2]){const f=await formation();a.equal(f[0],200,f[1]);}
 await open(refocus);a.equal(await mode.inputValue(),'cast');await mode.selectOption('instant');await save();q=await dataFor(refocus);a.equal(q.actual.ct_type,undefined);
 await open(ray);a.equal(await mode.inputValue(),'cast');await mode.selectOption('instant');await save();q=await dataFor(ray);
 a.equal(q.base.ct_type,1);a.equal(q.actual.ct_type,undefined);a.equal(q.actual.ct_spd1,undefined);
 if(!process.argv[2]){const f=await formation();a.equal(f[0],200,f[1]);}
 await open(ray);await mode.selectOption('cast');await click(d,'Cancel');q=await dataFor(ray);a.equal(q.actual.ct_type,undefined);
 await open('SK_FF7_AERT_P_1');a.equal(await mode.count(),0);await click(d,'Cancel');
 a.deepEqual(errors,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],coverage,'scoped cast controls: support instant→cast→instant, damage cast→instant, exact rank values, reload, Cancel, passive negative',process.argv[2]?'candidate browser':'live Formation');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
