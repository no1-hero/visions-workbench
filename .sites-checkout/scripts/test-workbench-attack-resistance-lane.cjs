const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_C_01B';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/ Program Files/Google/Chrome/Application/chrome.exe'.replace(' /','/').replace('/ ','/')});
try{const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(16000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());if(process.env.UI_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.UI_CANDIDATE,contentType:'application/javascript'}));
const res=await p.goto(root+'?unit='+uid);await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable attack resistance lane');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.locator('dialog[open]').last(),ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
const open=async()=>{await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Targeting');};
await open();
const row=d.locator('[data-targeting-comparison-field=mitigation]'),after=row.locator('td').nth(1);
await after.getByText('Unit Attack Res / Unit Attack Res Piercing',{exact:true}).waitFor();
const range=d.locator('input[data-path=\'["range_l"]\']'),pattern=d.locator('select[data-path=\'["range_s"]\']'),pierce=d.locator('select[data-path=\'["$piercing"]\']');
await range.fill('5');await pierce.selectOption('{"line":1,"pierce":1}');await pattern.selectOption('10');await after.getByText('Area Attack Res / Area Attack Res Piercing',{exact:true}).waitFor();
await pattern.selectOption('0');await after.getByText('Unit Attack Res / Unit Attack Res Piercing',{exact:true}).waitFor();
await pattern.selectOption('10');await after.getByText('Area Attack Res / Area Attack Res Piercing',{exact:true}).waitFor();
await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();await ready();await open();await after.getByText('Area Attack Res / Area Attack Res Piercing',{exact:true}).waitFor();await click(d,'Cancel');
const state=await p.evaluate(id=>{const base=data.records['Skill:'+id].raw,c=copies[variants[unit.id].kit['Skill:'+id]],m=materializeFullFork(unit);return{base,skill:m['Skill:'+c.iname],proof:[nativeAttackResistanceClass({range_s:11}),nativeAttackResistanceClass({range_s:12}),nativeAttackResistanceClass({range_s:14}),nativeAttackResistanceClass({range_s:1,eff_l:1}),nativeAttackResistanceClass({range_s:1,line:1,pierce:1}),nativeAttackResistanceClass({eff_s:90}),nativeAttackResistanceClass({eff_s:100})]}},id);
a.deepEqual(state.proof,['area','area','area','area','unit','area','area']);a.equal(state.skill.range_s,10);a.equal(state.skill.pierce,1);
if(!process.env.UI_CANDIDATE){const req=p.waitForResponse(x=>x.url().endsWith('/unit-builder/import')&&x.request().method()==='POST');await click(p,'Formation View');const rsp=await req;a.equal(rsp.status(),200);const panel=p.locator('#workbenchFormationPanel');await panel.locator('.formation-grid').waitFor();const calc=p.waitForResponse(x=>x.url().endsWith('/unit-builder/import')&&x.request().postDataJSON()?.privateFormation?.surface==='workbench-calculator');await click(panel,'Open TEST Calculator');let out=await calc;a.equal(out.status(),200);const obj=await out.json(),move=obj.inputs.attackers[0].moves.find(x=>x.id===state.skill.iname);a(move);a.equal(move.size,'area');}
a.deepEqual(errors,[]);console.log('PASS',res.headers()['x-workshop-local-revision'],'same skill piercing aim 0 Unit / aim 10 Area, refresh, native flags 90/100 and laser family; calculator when served');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
