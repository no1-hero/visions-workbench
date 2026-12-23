
const {chromium}=require('playwright'), assert=require('node:assert/strict'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',id='UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:930}}),errors=[];p.setDefaultTimeout(12000);await p.route(/review-zip|download/i,r=>r.abort());p.on('pageerror',e=>errors.push(e.message));
 if(!process.env.WBTEST_LIVE){const q=process.env.WBCAND;
  await p.route(root+'?**',r=>r.fulfill({path:path.join(q,'scripts/wotv-tactician-workbench.html'),contentType:'text/html'}));
  await p.route(root+'/app.js',r=>r.fulfill({path:path.join(q,'scripts/wotv-tactician-workbench-client.js'),contentType:'application/javascript'}));
 }
 const cat=name=>p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name,exact:true});
 const d=await (await p.request.get(root+'/data')).json();
 const enter=async()=>{await p.goto(root+'?unit='+id);await cat('Skill Sets').click();};
 await enter();
 const sets=p.locator('.assigned-skill-set'),sub=p.locator('.skill-assignments [data-assignment=\'["jobsets",2]\']');
 const rune=sets.locator('[data-skill-set-role="Subjob 2"]');
 const values=()=>p.evaluate(()=>structuredClone({draft,copies,variants,formation}));
 const original=await values();
 const start=Date.now();
 await sub.getByRole('button',{name:'Open Rune Knight skill set',exact:true}).click();
 await rune.waitFor();const ms=Date.now()-start;
 assert.equal(await rune.getAttribute('aria-pressed'),'true');
 assert.match(await rune.innerText(),/Rune Knight/);
 assert.equal(await sub.getByRole('combobox').count(),0);
 const role=[...d.records['UnitAbilityBoard:'+id].raw.panels.entries()].filter(([i,n])=>(n.get_job??n.applicable_job)===3&&n.panel_effect_type===1).map(([i,n])=>({i,id:n.value,n:n.panel_id,raw:d.records['Skill:'+n.value]?.raw})).filter(n=>[1,2,3,4].includes(n.raw?.slot));
 assert.deepEqual((await sets.locator('[data-skill-set-slot]').evaluateAll(rs=>rs.map(r=>Number(r.dataset.skillSetSlot)).sort((a,b)=>a-b))),role.map(n=>n.n).sort((a,b)=>a-b));
 for(const [kind,size] of [['Actions',5],['Reactions',1],['Supports',2]])assert.match(await sets.locator('.skill-set-content').innerText(),new RegExp(kind+' \\('+size+'\\)'));
 assert.match(await sets.locator('.skill-set-content').innerText(),/Waterga Saber|Waterga Blade/);
 assert.deepEqual(await values(),original,'Navigation must not change a draft or Formation');
 await sets.getByRole('button',{name:'Open job details',exact:true}).click();
 await p.locator('.assigned-job').waitFor();assert.match(await p.locator('.assigned-job h2').first().innerText(),/Rune Knight/);
 await p.locator('.assigned-job').getByRole('button',{name:'Open skill set',exact:true}).click();
 assert.equal(await rune.getAttribute('aria-pressed'),'true');
 const row=n=>sets.locator('[data-skill-set-slot="'+role.find(x=>x.id===n).n+'"]');
 const skill={
   act:'SK_LW_MKN_WATR_S_1', actSwap:'SK_LW_MKN_S_3',
   rx:'SK_LW_MKN_R_1',rxNew:'SK_LW_TIM_R_1',
   sup:'SK_LW_MKN_P_2',supNew:'SK_LW_TIM_P_1',
 };
 const view=row(skill.act).locator('summary');
 await view.click();
 await row(skill.act).locator('[data-state="ready"]').waitFor({state:'attached'});
 await row(skill.act).getByRole('button',{name:'Open full ability record'}).click();
 await p.getByRole('button',{name:'Back to Subjob 2 skill set',exact:true}).click();
 assert.equal(await rune.getAttribute('aria-pressed'),'true');
 const oldData=await p.evaluate(()=>JSON.stringify(data.records['UnitAbilityBoard:UN_FF7_P_AERT'].raw));
 const change=async (a,z)=>{await row(a).getByRole('combobox').selectOption(z);assert.match(await sets.getByRole('status').innerText(),/Saved|Swapped/);};
 // Only a fresh Chromium context is modified, never the user's saved Aerith.
 await change(skill.act,skill.actSwap);
 assert.equal(await row(skill.actSwap).getByRole('combobox').inputValue(),skill.act,'Existing set member swapped, not duplicated');
 await change(skill.rx,skill.rxNew);
 await change(skill.sup,skill.supNew);
 assert(!(await row(skill.rx).getByRole('combobox').locator('option').evaluateAll(rs=>rs.some(r=>r.value==='SK_LW_MKN_WATR_S_1'))));
 const exact=await p.evaluate(({role,skill,id})=>{
   const graph=materializeFullFork(unit),key='UnitAbilityBoard:'+copies[variants[id].key].iname,board=graph[key],src=data.records['UnitAbilityBoard:'+id].raw;
   return {issues:reviewTestLinks(unit).issues,binding:graph['Unit:'+copies[variants[id].key].iname].jobsets[2],
    entries:Object.fromEntries([skill.act,skill.actSwap,skill.rx,skill.sup].map(k=>{const i=role.find(x=>x.id===k).i;return [k,{value:board.panels[i].value,same:JSON.stringify({...board.panels[i],value:src.panels[i].value})===JSON.stringify(src.panels[i])}]})),
    original:JSON.stringify(src),jobWrites:Object.keys(graph).filter(x=>x.startsWith('Job:')),skillWrites:Object.keys(graph).filter(x=>x.startsWith('Skill:'))};
 },{role,skill,id});
 assert.deepEqual(exact.issues,[]);assert.deepEqual(exact.skillWrites,[]);assert.deepEqual(exact.jobWrites,[]);
 assert.equal(exact.binding,'JB_LW_MKN_WATER');assert.equal(exact.original,oldData);
 for(const [a,z] of [[skill.act,skill.actSwap],[skill.actSwap,skill.act],[skill.rx,skill.rxNew],[skill.sup,skill.supNew]]){
   assert.equal(exact.entries[a].value,z);assert(exact.entries[a].same,'unlock/cost/node data must stay unchanged');
 }
 await p.locator('#reviewTab').click();
 const readiness=p.locator('.review-unit .local-pack-check');
 assert.equal(await readiness.getAttribute('data-issues'),'0');
 assert.match(await readiness.locator('summary').textContent(),/Launcher snapshot matches/);
 const gate=await p.evaluate(()=>{
   const u=unit, pairs=Object.entries(draft).filter(([,e])=>e.unit===u.id),rows=Object.entries(copies).filter(([,c])=>c.unit===u.id);
   const guaranteed=materializeFullFork(u)['UnitAbilityBoard:'+copies[variants[u.id].key].iname];
   const wrong=structuredClone(guaranteed),i=wrong.panels.findIndex(p=>p.open_item_id);wrong.panels[i].open_item_id='AB_OP_M1_21_FIRE';
   const stale=pairs.map(([k,e],index)=>[k,index===0?{...e,before:'not-the-Launcher-value'}:e]);
   const protectedRows=[...rows,['copy:999',{unit:u.id,source:'JobLvTbl:JBLV_LW_TIM_S_WATER',iname:'JBLV_LW_TIM_S_WATER1'}]];
   return {good:inspectLocalPackReadiness(u,pairs,rows),costAccepted:checkPackBoard(u,wrong),
     stale:inspectLocalPackReadiness(u,stale,rows),protected:inspectLocalPackReadiness(u,pairs,protectedRows)};
 });
 assert.deepEqual(gate.good,[]);
 assert.equal(gate.costAccepted,false,'Foreign element costs must be rejected');
 assert.match(gate.stale.join(' '),/Before value/);
 assert.match(gate.protected.join(' '),/outside the current edit-pack scope/);
 await p.reload();if(!await cat('Skill Sets').isVisible())await p.locator('#kitTab').click();await cat('Skill Sets').click();await rune.click();
 assert.equal(await row(skill.rx).getByRole('combobox').inputValue(),skill.rxNew);
 assert.equal(await row(skill.sup).getByRole('combobox').inputValue(),skill.supNew);
 await row(skill.rx).getByRole('button',{name:'Restore original',exact:true}).click();
 assert.equal(await row(skill.rx).getByRole('combobox').inputValue(),skill.rx);
 await p.locator('#undoDraft').click();
 assert.equal(await row(skill.rx).getByRole('combobox').inputValue(),skill.rxNew);
 await sets.locator('[data-skill-set-role="EX main job"]').click();
 const mainNode=d.records['UnitAbilityBoard:'+id].raw.panels.find(n=>n.value==='SK_FF7_AERT_S_2').panel_id;
 const main=sets.locator('[data-skill-set-slot="'+mainNode+'"]');
 await main.getByRole('button',{name:'Edit ability',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();
 for(const u of d.units){
   await p.goto(root+'?unit='+u.id);await cat('Skill Sets').click();
   for(const job of ['EX main job','Subjob 1','Subjob 2']){
     await sets.locator('[data-skill-set-role="'+job+'"]').click();
     const group={'EX main job':1,'Subjob 1':2,'Subjob 2':3}[job],nodes=d.records['UnitAbilityBoard:'+u.id].raw.panels;
     const expected=nodes.filter(n=>{
       const sk=d.records['Skill:'+n.value]?.raw;
       return n.panel_effect_type===1&&(n.get_job??n.applicable_job)===group&&
        (sk?.type===1&&[1,2].includes(sk.slot)||sk?.type===2&&sk.slot===4||sk?.type===3&&sk.slot===3);
     }).map(n=>n.panel_id).sort((a,b)=>a-b);
     assert.deepEqual(await sets.locator('[data-skill-set-slot]').evaluateAll(rs=>rs.map(r=>Number(r.dataset.skillSetSlot)).sort((a,b)=>a-b)),expected,u.name+' '+job);
     const optionLists=await sets.locator('[data-skill-set-slot] select').evaluateAll(list=>list.map(select=>[...select.options].map(o=>[o.value,o.textContent])));
     for(const opts of optionLists)assert.equal(new Set(opts.map(o=>o[1])).size,opts.length,u.name+' '+job+' contains duplicate display names');
   }
 }
 assert.deepEqual(errors,[]);
 console.log('Rune Knight opens in '+ms+' ms including browser automation; audited 33 job sets. Action swap, reaction/support replacement, persistence, restore, undo, TEST popup and shared/source isolation verified.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

