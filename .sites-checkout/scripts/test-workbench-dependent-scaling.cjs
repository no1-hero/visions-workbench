const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',ray='SK_FF7_EC_AERT_C_01B';
const read=t=>JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam/'+t+'.json'),'utf8').replace(/^\uFEFF/,'')).items;
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{
 const skills=read('Skill'),base104=skills.filter(r=>r.atk_base===104);a.equal(base104.length,1);const child=base104[0];a.equal(child.iname,'SK_LB_FF13_FANG_AD');a.equal(child.target,42);
 const extension=read('SkillExc').find(r=>r.add_skill===child.iname);a.equal(extension.iname,'SKE_LB_FF13_FANG_1');
 const parent=skills.find(r=>r.iname==='SK_LB_FF13_FANG');a(parent.strength.some(x=>x.type===104&&x.exc===extension.iname));
 const reaction=skills.filter(r=>r.atk_base===102);a.equal(reaction.length,8);a(reaction.every(r=>r.type===2&&r.slot===4&&r.timing===5&&r.target===12));
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable dependent scaling legacy QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'}),sel=d.locator('[data-path*="$specialScaling"]');
 const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:/^Active Abilities/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+ray+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Settings');};
 const snapshot=()=>p.evaluate(id=>{const k='Skill:'+id,r=data.records[k],copy=copies[variants[unit.id]?.kit[k]],m=materializeFullFork(unit);return {base:r.raw,raw:copy?m['Skill:'+copy.iname]:r.raw,holds:inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies))};},ray);
 await open();a(!(await sel.locator('option').allTextContents()).some(x=>/basis 104|Reaction 102/i.test(x)));
 a.deepEqual(await p.evaluate(c=>[specialOptions(c).some(x=>x[5].atk_base===104),specialOptions({...c,atk_base:1,target:12}).some(x=>x[5].atk_base===104)],child),[true,false]);
 const cost=d.locator('input[data-path=\'["cost_ap"]\']');await cost.fill(String(Number(await cost.inputValue())+1));await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
 // Recreate a preexisting legacy proposal using the exact saved draft schema and exact old native choice.
 const seeded=await p.evaluate(id=>{const owner='Skill:'+id,k=variants[unit.id].kit[owner],f=data.records[owner].fields.find(x=>x.path[0]===specialScalingPath);
 const option=f.choices.find(x=>JSON.parse(x.value).atk_base===104);
 if(!option?.legacy)throw Error('Expected preserved, non-selectable legacy option');
 const state=JSON.parse(localStorage.getItem(storeKey));state.draft[entryKey(unit.id,k,f.path)]={unit:unit.id,key:k,path:f.path,before:f.before,after:option.value};
 const raw=JSON.stringify(state);localStorage.setItem(storeKey,raw);return raw;},ray);
 await p.reload();await ready();a.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),seeded);
 const legacy=await snapshot();a.equal(legacy.raw.atk_base,104);a.deepEqual([legacy.raw.eff_val,legacy.raw.eff_val1],[-60,-25]);a.match(legacy.holds.join(' '),/Highwind-linked child damage.*no verified parent dependency/);
 await open();a.match(await sel.locator('option:checked').innerText(),/Highwind-linked.*legacy draft/i);a.equal(await d.locator('[data-fixed-rank=eff_val1]').isDisabled(),true);
 await sel.selectOption({label:'Ordinary scaling / original formula'});await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
 const restored=await snapshot();a.equal(restored.raw.atk_base,restored.base.atk_base);a.deepEqual({...restored.raw,iname:restored.base.iname,cost_ap:restored.base.cost_ap},restored.base);a.equal(restored.raw.cost_ap,restored.base.cost_ap+1);
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);console.log('PASS exact sole native Highwind / SkillExc / dependent 104 child; eight native reaction-102 rows; standalone 104 not offered, legacy intact and labelled, exact restore preserves unrelated AP cost.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
