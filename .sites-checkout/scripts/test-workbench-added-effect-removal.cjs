const {chromium}=require('playwright'),a=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const ray='SK_FF7_EC_AERT_C_01B',heal='SK_LB_FF7_AERT',ids=['BUFF_ICGM_M_03_RE1','BUFF_NIER_N2TB_01_M_3_T'];
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false});p.setDefaultTimeout(8000);const errors=[]; p.on('pageerror',e=>errors.push(e.message));
await p.route(/review-zip|download/i,r=>{errors.push(r.request().url());return r.abort()});
if(process.env.WBFIX)await p.route(root+'/app.js',r=>r.fulfill({path:path.join(process.env.WBFIX,'app-after.js'),contentType:'application/javascript'}));
const rev=(await p.goto(root+'?unit=UN_FF7_P_AERT')).headers()['x-workshop-local-revision'];
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable effect removal QA');
await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.getByRole('dialog'), values=d.locator('.inline-effect-values');
async function open(id){await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Effects');}
async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);}
const state=()=>p.evaluate(id=>{const s='Skill:'+id,k=variants[unit.id]?.kit[s],raw=data.records[s].raw;return {original:raw.t_buffs,effective:(k&&materializeFullFork(unit)?.['Skill:'+copies[k].iname]||raw).t_buffs};},ray);
await p.waitForFunction(()=>typeof unit!=='undefined'&&unit?.id);const baseline=await state();
await open(ray);const target=d.locator('[data-effect-lane="t_buffs"]');
a.equal(await values.getByRole('button',{name:/Remove added effect/}).count(),0);
await target.locator('.effect-native-lane-tools > summary').click();
for(const id of ids){await click(target,'Link original target Buff');await target.getByRole('searchbox',{name:'Search direct target source links'}).fill(id);await target.locator('[data-direct-buff="'+id+'"]').click();await click(target,'Link to Target');}
await save();a.deepEqual((await state()).effective,[...baseline.original,...ids]);
await open(ray);
const before=values.getByRole('button',{name:/Remove added effect: Dispels buffs \(before damage\)/});
await before.click();await values.getByRole('status').waitFor();
a.doesNotMatch(await d.locator('[data-automatic-ability-description]').innerText(),/Dispels buffs \(before damage\)/);
await click(d,'Cancel');await open(ray);await before.click();await save();
a.deepEqual(await state(),{original:baseline.original,effective:[...baseline.original,ids[1]]});
await open(ray);await values.getByRole('button',{name:/Remove added effect: Dispels buffs \(after damage\)/}).click();await save();
a.deepEqual(await state(),baseline);
await open(heal);const cleanses=d.getByRole('region',{name:'Cleansing effects'});
await cleanses.getByText('Cleanse debuffs details',{exact:true}).click();
await cleanses.getByText(/Removes stat and damage debuffs\. Before resolution/).first().waitFor();
const pick=cleanses.getByRole('combobox',{name:'Cleanse statuses',exact:true});await pick.selectOption('BUFF_LB_LW_FINA_02_1');
await cleanses.getByText(/Removes Curse\. Before resolution/).first().waitFor();await save();await open(heal);
await cleanses.getByRole('combobox',{name:'Cleanse statuses',exact:true}).selectOption('');await save();
a.deepEqual(errors,[]);console.log('PASS',rev,'ordered links remove independently; original slots protected; cancel and reload; cleanse details and persistence');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});