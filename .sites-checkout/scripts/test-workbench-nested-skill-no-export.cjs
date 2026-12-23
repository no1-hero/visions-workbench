const {chromium}=require('playwright'),a=require('node:assert/strict');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const uid='UN_NIER_P_N2TB_01', skill='SK_NIER_N2TB_01_S_2_AD', parent='BUFF_NIER_N2TB_01_S_2_3',grant='SK_NIER_N2TB_01_S_2';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false});p.setDefaultTimeout(10000);await p.route(/review-zip|download/i,r=>r.abort());
 const err=[];p.on('pageerror',e=>err.push(e.message));
 await p.goto(url+'?unit='+uid);await p.locator('.unit-dossier-editor').waitFor();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable 2P nested Skill QA');
 await Promise.all([p.waitForURL(/pack=/),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);
 await p.locator('.unit-dossier-editor').waitFor();await p.locator('#kitTab').click();
 const read=()=>p.evaluate(({skill,parent,grant})=>{
   const ids=[skill,parent,grant].map((id,i)=>copies[formRecord((i===1?'Buff:':'Skill:')+id)]?.iname);
   const rows=variants[unit.id]&&materializeFullFork(unit);const [s,b,g]=ids;
   return {ids,range:rows?.['Skill:'+s]?.range_l,sourceRange:data.records['Skill:'+skill].raw.range_l,
     link:rows?.['Buff:'+b]?.id1,oldLink:data.records['Buff:'+parent].raw.id1,
     grant:[...(rows?.['Skill:'+g]?.s_buffs||[]),...(rows?.['Skill:'+g]?.t_buffs||[])],issues:reviewTestLinks(unit).issues};
 },{skill,parent,grant});
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
 const find=p.getByRole('searchbox',{name:'Find a record'});
 await p.getByRole('button',{name:'Effects',exact:true}).filter({visible:true}).last().click();
 await find.fill(parent);
 await p.locator('[data-record-desk-key="Buff:'+parent+'"]').click();
 const linked=p.locator('[data-record-desk-link="Skill:'+skill+'"]');
 await linked.click();
 a.equal(await p.locator('[data-inline-test-editor]').count(),0);
 await p.getByRole('button',{name:'Edit ability',exact:true}).click();
 a.equal(await p.locator('dialog[open]').count(),1);
 const range=p.locator('dialog[open] input[data-path=\'["range_l"]\']');
 a.equal(await range.inputValue(),'9');await range.fill('8');
 await p.getByRole('button',{name:'Save to TEST',exact:true}).click();
 const got=await read();a.equal(got.range,8);a.equal(got.sourceRange,9);a.equal(got.link,got.ids[0]);a.equal(got.oldLink,skill);a.ok(got.grant.includes(got.ids[1]));a.deepEqual(got.issues,[]);
 await p.reload();await p.waitForFunction(id=>typeof unit!=='undefined'&&unit?.id===id&&data?.records,uid);a.deepEqual(await read(),got);

 await p.locator('#reviewTab').click();
 const rangeProposal=p.locator('.review-row').filter({hasText:/Range/i});
 await rangeProposal.getByRole('button',{name:/Discard proposal/}).click();
 await p.reload();await p.waitForFunction(id=>typeof unit!=='undefined'&&unit?.id===id&&data?.records,uid);
 const restored=await read();
 a.notEqual(restored.range,8);a.equal(restored.sourceRange,9);a.equal(restored.oldLink,skill);
 a.deepEqual(err,[]);console.log('PASS 2P exact private nested Skill chain 9 to 8, reload, then discard/reload. No export.');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
