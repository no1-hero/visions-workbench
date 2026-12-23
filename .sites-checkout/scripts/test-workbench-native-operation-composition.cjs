const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const click=(p,n)=>p.getByRole('button',{name:n,exact:true}).click();
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const [uid,id] of [['UN_FF7_P_AERT','SK_LB_FF7_AERT'],['UN_FF7_P_AERT','SK_MA_FF7_AERT_2']]){
 const p=await b.newPage({viewport:{width:1560,height:940},acceptDownloads:false});
 p.setDefaultTimeout(7500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route(/review-zip|download/i,r=>r.abort());
 const res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);
 await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable heal regression '+id);
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
 const open=async()=>{
   await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');
   if(id.startsWith('SK_MA')){
     const card=p.locator('.unit-dossier-masteries [data-mastery-rank="2"]');
     if(await card.getAttribute('open')===null)await card.locator('summary').click();
     await click(card,'Open Master Ability 2 in TEST editor');await click(d,'Effects');return;
   }
   const c=p.locator('[data-dossier-skill="'+id+'"]').first();
   for(const tab of ['Active Abilities','Buffs']){
     await nav.getByRole('button',{name:new RegExp('^'+tab)}).click();
     const show=p.getByRole('button',{name:'Show subjob abilities',exact:true});
     if(await show.isVisible())await show.click();
     if(await c.count())break;
   }
   for(const ancestor of await c.locator('xpath=ancestor-or-self::details').all()){
     if(await ancestor.getAttribute('open')===null)await ancestor.locator(':scope > summary').click();
   }
   await c.getByRole('button',{name:'Edit ability',exact:true}).first().click();await click(d,'Effects');
 };
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready()};

 const active=id.startsWith('SK_LB'),lane=active?'t_buffs':'s_buffs';
 const donor=active?'BUFF_LW_MNK_M_2_T':'BUFF_MA_FF7_AERT_2_S';
 const read=()=>p.evaluate(({id,lane})=>{
   const orig=data.records['Skill:'+id].raw,c=copies[variants[unit.id]?.kit['Skill:'+id]],m=c&&materializeFullFork(unit);
   const action=c?m['Skill:'+c.iname]:orig;
   return {orig,action,extra:(action[lane]||[]).slice(orig[lane]?.length||0).map(k=>m['Buff:'+k]),children:(c?.attachments||[]).map(a=>m['Buff:'+m['Buff:'+copies[a.to].iname].id1])};
 },{id,lane});
 const base=(await read()).orig;
 const compose=async()=>{await open();await d.locator('.workbench-effect-composer > summary').first().click()};
 await compose();await click(d,'Add custom effect');
 await d.getByRole('combobox',{name:'Custom effect recipient'}).selectOption(lane);
 for(const key of [donor,'BUFF_CHRT_M_01_EN']){
   await d.getByRole('searchbox',{name:'Find a custom effect'}).fill(key);
   const row=d.locator('[data-custom-effect-references] [data-catalog-record="'+key+'"]');
   await click(row,'Use in TEST');
   if(key===donor){
     await row.getByText('Choose one operation',{exact:true}).click();
     await row.locator('[data-native-operation="'+(active?3:2)+'"]').click();
     await row.getByText(/operation [23]$/).first().waitFor();
     if(!active){
       const maxRank=row.locator('[data-native-parameter='+JSON.stringify(JSON.stringify(['val11']))+']');
       await maxRank.fill('21');
     }
   }else await row.getByRole('button',{name:/Copy native wrapper: Warhorse/}).click();
   await click(row.getByRole('group',{name:'Assign copied effect'}),active?'Ability targets':'Caster');
 }
 await click(d,'Review changes');await save();
 const x=await read();a.deepEqual(x.orig,base);a.deepEqual(x.action[lane].slice(0,-2),base[lane]);
 const [part,carrier]=x.extra;
 a.equal(part.type1,active?86:24);a.equal(part.calc1,active?31:1);a.equal(part.type2,undefined);
 if(!active)a.deepEqual([part.val1,part.val11],[20,21]);
 a.equal(carrier.type1,509);a.equal(x.children[1].type1,531);a.equal(x.children[1].calc1,30);
 await compose();await click(d,'Move earlier');await save();
 const y=await read();a.deepEqual(y.extra,[carrier,part]);
 const wait=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');
 await click(p,'Formation View');const response=await wait;a.equal(response.status(),200);
 const graph=response.request().postDataJSON().privateFormation.kitEditorGraph;
 for(const b of [carrier,part,x.children[1]])a.deepEqual(graph.rows['Buff:'+b.iname],b);
 for(const expected of [[carrier],[]]){
   await compose();await d.getByRole('button',{name:/^Remove attached effect:/}).last().click();await save();
   const z=await read();a.deepEqual(z.extra,expected);a.deepEqual(z.orig,base);
 }
 a.deepEqual((await read()).action[lane],base[lane]);a.deepEqual(errors,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],id,'operation + linked carrier, reorder, Formation, independent removal');
 await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

