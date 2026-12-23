
const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',unitId='UN_FF7_P_AERT',normal='SK_FF7_AERT_ATK',flower='SK_CLT_FF7_AERT_1';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:950}}),errors=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
const app=process.env.WB_POTENCY_STAGED||process.env.WB_EFFECT_STAGED;
if(app)await p.route(root+'/app.js',r=>r.fulfill({path:app,contentType:'application/javascript'}));
const d=await(await p.request.get(root+'/data')).json(),raw=d.records['Skill:'+normal].raw;
a.equal(raw.eff_val,-30);a.equal(raw.eff_val1,-30);
const card=p.locator('[data-dossier-skill="'+normal+'"]'), dlg=p.getByRole('dialog'), max=dlg.locator('input[data-path=\'["eff_val1"]\']'), hint=dlg.locator('[data-damage-offset-help="eff_val1"]');
async function open(){
 if(await card.getAttribute('open')===null)await card.locator('summary').click();
 await card.getByRole('button',{name:'Open in TEST editor',exact:true}).click();
}
await p.goto(root+'?unit='+unitId);await p.locator('.unit-dossier-editor').waitFor();
a.match(await card.locator('summary').innerText(),/DMG 70%/);
await open();
a.equal(await max.inputValue(),'-30');a.match(await hint.innerText(),/100 − 30 = 70%\. Not final damage/);
a(await dlg.getByText('(English meaning unverified)',{exact:false}).count(),'Unverified settings must remain explicit');
await max.fill('-29');a.match(await hint.innerText(),/= 71%/);a.match(await dlg.locator('.test-edit-chips').innerText(),/DMG 71%/);
await dlg.getByRole('button',{name:'Save to TEST',exact:true}).click();a(!await dlg.isVisible());
await p.reload();await p.locator('.unit-dossier-editor').waitFor();await open();
a.equal(await max.inputValue(),'-29');a.match(await hint.innerText(),/= 71%/);a.match(await dlg.locator('.test-edit-chips').innerText(),/DMG 71%/);
await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
a.deepEqual((await(await p.request.get(root+'/data')).json()).records['Skill:'+normal].raw,raw);
await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Equipment',exact:true}).click();
await p.locator('[data-gear-ability="'+flower+'"]').getByRole('button',{name:'Edit granted ability in TEST',exact:true}).click();
a.equal(await dlg.locator('[data-damage-offset-help]').count(),0);a.equal(await dlg.locator('[data-chip="damage"]').count(),0);
a.deepEqual(errors,[]);console.log('PASS Normal Attack: -30/70%, raw TEST -29/71% persisted; original unchanged. Flowers non-damage and unknown option labels protected.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
