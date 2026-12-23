const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_C_01B',donor='BUFF_LW_WHM_S_3_T';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const op of ['add','replace']){
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(18000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());if(process.env.UI_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.UI_CANDIDATE,contentType:'application/javascript'}));
 await p.goto(root+'?unit='+uid);await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable old route '+op);await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last(),ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
 const open=async()=>{await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();await click(c,'Edit ability');await click(d,'Effects');};
 const snap=()=>p.evaluate(({id,donor})=>{const base=data.records['Skill:'+id].raw,c=copies[variants[unit.id]?.kit['Skill:'+id]],m=materializeFullFork(unit);return{base,skill:c?m['Skill:'+c.iname]:base,rows:m,originalDonor:data.records['Buff:'+donor]?.raw}}, {id,donor});
 await open();const start=await snap();const adv=d.locator('[data-effect-lane=t_buffs] .effect-native-lane-tools');await adv.locator(':scope > summary').click();
 if(op==='add')await click(adv,'Add TEST target effect');
 else{await click(adv.locator('[data-effect-index="0"]'),'Replace');await d.getByText('Replace Target 1 with a TEST copy',{exact:true}).waitFor();}
 const search=d.getByRole('searchbox',{name:'Search templates'});await search.waitFor();a.equal(await d.locator('.effect-native-link-picker').count(),0);
 await search.fill(donor);const row=d.locator('[data-catalog-record="'+donor+'"]').first();await row.waitFor();await click(row,'Use in TEST');await row.getByRole('group',{name:'Assign copied effect'}).waitFor();a.equal(await row.getByRole('button',{name:'Ability targets',exact:true}).count(),1);await click(row.getByRole('group',{name:'Assign copied effect'}),'Ability targets');
 if(op==='replace')await d.getByText(/Replace Target 1:/).waitFor();
 await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();const result=await snap();
 a.deepEqual(start.base,result.base);a.deepEqual(start.originalDonor,result.originalDonor);
 const lane=result.skill.t_buffs,at=op==='replace'?0:2,x=lane[at];a.notEqual(x,donor);a.equal(result.rows['Buff:'+x].type1,106);a.equal(result.rows['Buff:'+x].calc1,30);
 if(op==='replace'){a.equal(lane.length,2);a.equal(lane[1],start.base.t_buffs[1]);a.notEqual(lane[0],start.base.t_buffs[0]);}
 else{a.equal(lane.length,3);a.deepEqual(lane.slice(0,2),start.base.t_buffs);}
 a.deepEqual(errors,[]);console.log('PASS exact Advanced target source route',op,'independent Shell, same original and order');await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})

