
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900}}),err=[];p.setDefaultTimeout(8000);p.on('pageerror',e=>err.push(e.message));
 if(!process.env.WBTEST_LIVE){const c=process.env.WBCAND,path=require('node:path');await p.route(root+'?**',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));await p.route(root+'/app.js',r=>r.fulfill({path:path.join(c,'scripts/wotv-tactician-workbench-client.js'),contentType:'text/javascript'}));}
 const E='UN_NIER_P_EVE',A='UN_NIER_P_ADAM',P='UN_NIER_P_N2TB_01';
 await p.goto(root+'?unit='+E);const ds=p.locator('.unit-dossier-editor');
 for(const id of [A,P,E]){
  await p.locator('#units [data-unit="'+id+'"]').click();await ds.getByRole('button',{name:'Create TEST unit',exact:true}).click();
  await ds.getByText('Shared subjobs unchanged',{exact:false}).waitFor();
 }
 const snapshot=()=>p.evaluate(([E,A,P])=>{
   const fx='Buff:BUFF_LW_EC_MNK_C_02C', u=findUnit(E), names={};
   function inspect(id){
      const v=variants[id],records=materializeFullFork(findUnit(id)),source=id===E?'Skill:SK_MA_NIER_EVE_3':id===A?'Skill:SK_MA_NIER_ADAM_3':null;
      const read=k=>copies[v.kit[k]]?.iname??data.records[k]?.id;
      const exact=(table,id)=>records[table+':'+id]??data.records[table+':'+id]?.raw;
      const ma=source&&exact('Skill',read(source));
      const enhanced=ma?.replace.find(x=>x.skill_after===read('Skill:SK_LW_EC_MNK_C_02C'));
      const buff=enhanced&&exact('Skill',enhanced.skill_after).s_buffs[0];
      return {id:v.key,ma:ma?.iname,enhanced:enhanced?.skill_after,buff,value:buff&&exact('Buff',buff).val11,sub:records['Unit:'+copies[v.key].iname].jobsets.slice(1),thief:JSON.stringify(data.records['Job:JB_LW_THI_SOIL'].raw),total:Object.keys(records).length,issues:reviewTestLinks(findUnit(id)).issues};
   }
   return {eve:inspect(E),adam:inspect(A),peer:inspect(P),native:data.records[fx].raw.val11,baseMA:data.records['Skill:SK_MA_NIER_EVE_3'].raw.replace,review:Object.values(draft).map(x=>[x.unit,copies[x.key]?.iname,x.path,x.before,x.after])};
 },[E,A,P]);
 const s=await snapshot();
 assert.equal(s.eve.value,60);assert.equal(s.adam.value,60);assert.equal(s.eve.buff,s.adam.buff);assert(s.eve.sub.includes('JB_LW_THI_SOIL')&&s.peer.sub.includes('JB_LW_THI_SOIL'));
 const dlg=p.getByRole('dialog'),links=()=>dlg.locator('section').filter({has:p.getByRole('heading',{name:'Edit a linked TEST record',exact:true})});
 await ds.getByRole('button',{name:'Open Master Ability 3 in TEST editor'}).click();
 await links().getByRole('button',{name:'Upgraded ability · Ironfist Mastery',exact:true}).click();
 const leaf=links().locator('[data-popup-record="Buff:BUFF_LW_EC_MNK_C_02C"]');
 await leaf.click();
 const input=dlg.locator('input[data-path=\'["val11"]\']');assert.equal(await input.inputValue(),'60');
 await input.fill('61');await dlg.getByRole('button',{name:'Save to TEST'}).click();
 await dlg.waitFor({state:'hidden'});
 const after=await snapshot();assert.equal(after.eve.value,61);assert.notEqual(after.eve.buff,after.adam.buff);assert.equal(after.native,60);
 assert.deepEqual(after.adam,s.adam);assert.deepEqual(after.peer,s.peer);assert.deepEqual(after.baseMA,s.baseMA);
 assert.deepEqual(after.eve.issues,[]);assert.deepEqual(after.review,[[E,after.eve.buff,['val11'],60,61]]);
 await p.reload();await ds.waitFor();assert.deepEqual(await snapshot(),after);assert.deepEqual(err,[]);
 console.log(JSON.stringify({eve:[s.eve.value,after.eve.value],adam:after.adam.value,native:after.native,shared:after.eve.sub.filter(j=>after.peer.sub.includes(j)),persisted:true}));
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

