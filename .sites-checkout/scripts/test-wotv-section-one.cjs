const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [390,1440]){
 const p=await b.newPage({viewport:{width,height:890}});p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 const cats=p.getByRole('group',{name:'Unit dossier categories'}),d=p.getByRole('dialog');
 const before=await p.evaluate(()=>testTargetState());
 const prayer=p.locator('.unit-dossier-job-group > [data-dossier-skill="SK_FF7_EC_AERT_C_02B_B"]');
 await prayer.locator(':scope > summary').press('Enter');
 a.match(await prayer.locator(':scope > summary').innerText(),/Holy Prayer[\s\S]*EX \+ MA2/);
 const no=['SK_FF7_AERT_M_1','SK_FF7_AERT_M_1_B','SK_FF7_EC_AERT_C_02B','SK_FF7_EC_AERT_A_01'];
 for(const id of no)a.equal(await p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').count(),0,id);
 await prayer.getByText('Show ability versions',{exact:true}).click();
 for(const id of no.slice(0,3))a.ok(await prayer.locator('[data-dossier-skill="'+id+'"]').isVisible(),id);
 const only=prayer.locator(':scope > [aria-label="Ability actions"]').getByRole('button',{name:'Edit ability',exact:true});a.equal(await only.count(),1);
 await only.press('Enter');a.ok(await d.getByText('Use and targeting',{exact:true}).isVisible());
 await d.getByRole('button',{name:'Cancel',exact:true}).press('Enter');a.equal(await only.evaluate(e=>document.activeElement===e),true);
 await cats.getByRole('button',{name:/^Buffs/}).click();
 a.equal(await p.locator('.unit-dossier-job-group > [data-dossier-skill="SK_FF7_EC_AERT_A_01"]').count(),0);
 const reraise=p.locator('.unit-dossier-job-group > [data-dossier-skill="SK_FF7_EC_AERT_A_01B"]');a.ok(await reraise.isVisible());
 await reraise.locator(':scope > summary').click();await reraise.getByText('Show ability versions',{exact:true}).click();
 a.ok(await reraise.getByText('Base ability: Reraise',{exact:true}).isVisible());
 await cats.getByRole('button',{name:'Equipment',exact:true}).click();
 await p.locator('[data-gear-ability="SK_CLT_FF7_AERT_1"]').getByRole('button',{name:'Edit ability',exact:true}).click();
 await d.getByRole('button',{name:'Effects',exact:true}).click();
 await d.getByRole('button',{name:'Add target effect',exact:true}).click();
 const existing=d.getByRole('button',{name:'Existing effects',exact:true});if(await existing.getAttribute('aria-pressed')!=='true')await existing.click();
 const box=d.getByRole('searchbox',{name:'Search templates'}),catalog=d.getByRole('region',{name:'All Launcher records'});
 await box.fill('zzzzzzdefinitenocatalogterm');await catalog.getByText('No Launcher records match this search.',{exact:true}).waitFor();
 await box.fill('BUFF_FF7R_RFUS_S_2_2');
 await catalog.getByText('Can attach · local preview only',{exact:true}).waitFor();
 await box.fill('haste');await catalog.getByText('Found · reference only for this slot',{exact:true}).first().waitFor();
 await d.getByRole('button',{name:'Cancel',exact:true}).click();
 a.equal(await p.evaluate(()=>testTargetState()),before);
 await p.goto(root+'?unit=UN_FF7_P_TIFA');
 const list=p.locator('.kit-nav');await list.getByRole('button',{name:'Abilities',exact:true}).click();
 const browse=p.getByText(/Browse all .* abilities/);if(await browse.count())await browse.click();
 await p.getByRole('searchbox',{name:'Filter Abilities records'}).fill('Omnistrike');
 await p.locator('[data-kit-record^="Skill:"]').filter({hasText:'Omnistrike'}).first().click();
 const pane=p.locator('#kitDetail');a.equal(await pane.getByRole('button',{name:'Edit ability',exact:true}).count(),1);
 await pane.getByRole('button',{name:'Edit ability',exact:true}).click();
 a.ok(await d.getByRole('group',{name:'Ability editor sections'}).isVisible());
 await d.getByRole('button',{name:'Cancel',exact:true}).click();
 a.deepEqual(errors,[]);
 console.log(width+'px PASS explicit EX/MA2/Dream families, cancel focus, catalog miss vs locked vs preview, Tifa shares Edit ability');
 await p.close();
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
