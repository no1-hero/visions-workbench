
const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_A_01B',key='Skill:'+id;
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(9000);
const err=[],exp=[];p.on('pageerror',e=>{err.push(e.message);console.log(e.stack)});await p.route(/review-zip|download/i,r=>{exp.push(r.request().url());return r.abort()});
if(process.env.WB_CASTER_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_CASTER_CANDIDATE),contentType:'application/javascript'}));
const res=await p.goto(root+'?unit='+uid);
const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
await ready();
console.log('witnesses',await p.evaluate(key=>Object.fromEntries([...mirroredLaneSources(data.records[key],'s_buffs')].map(([id,s])=>[id,s.id])),key));
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable caster and target copy');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.locator('dialog[open]').last(),region=d.getByRole('region',{name:'Copy effects between caster and targets'});
const lane='s_buffs';async function open(section){
 await p.locator('#kitTab').click();
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Buffs/}).click();
 const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
 if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
 await click(card,'Edit ability');await click(d,section);
}
async function state(){await ready();return p.evaluate(key=>{
 const base=data.records[key].raw,k=variants[unit.id]?.kit[key],c=copies[k],next=c&&materializeFullFork(unit)['Skill:'+c.iname];
 return {base,next,wrapper:data.records['Buff:'+base.t_buffs[1]].raw,block:c&&inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies))};
},key)}
async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();}
await open('Effects');const copy=region.getByRole('button',{name:/^Copy to caster:/});
console.log('Copy labels',await region.innerText());a.equal(await copy.count(),2);
a.ok(await copy.first().isEnabled());await copy.first().click();a.equal((await state()).next,undefined,'queued is not saved');
a.equal(await copy.count(),1);await copy.first().click();await save();
const out=await state();a.deepEqual(out.next,{...out.base,iname:out.next.iname,s_buffs:out.base.t_buffs});a.equal(out.wrapper.id1,'SK_FF7_EC_AERT_A_01B_EN');
a.match(out.block.join(' '),/Mirrored effect delivery is local TEST only/);
await open('Effects');a.equal(await region.getByRole('button',{name:/^Already applies to caster:/}).count(),2);
await click(d,'Targeting');const caster=d.getByRole('button',{name:'Allow targeting the caster',exact:true});
a.equal(await caster.getAttribute('aria-pressed'),'true');await caster.click();a.equal(await caster.getAttribute('aria-pressed'),'false');await save();
let changed=await state();a.deepEqual(changed.next,{...out.next,selfsel:0});
await open('Targeting');a.equal(await caster.getAttribute('aria-pressed'),'false');await caster.click();await save();
changed=await state();a.deepEqual(changed.next,out.next);
a.deepEqual(err,[]);a.deepEqual(exp,[]);
console.log('PASS',res.headers()['x-workshop-local-revision'],'Reraise+ copied both observed target Buffs to caster; original plus CT carrier intact; caster eligibility flag round-trips without changing the target lane');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
