const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',id='BUFF_UES_MAG_HEAL_01';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [390,1920]){
 const p=await b.newPage({viewport:{width,height:925}}),errors=[];p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 if(process.env.WB_EFFECT_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({path:process.env.WB_EFFECT_CANDIDATE,contentType:'application/javascript'}));
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 const before=await p.evaluate(()=>testTargetState());
 await p.getByRole('searchbox',{name:'Filter Effects records'}).fill(id);
 await p.locator('[data-kit-record="Buff:'+id+'"]').first().click();
 const detail=p.locator('#kitDetail');
 a.equal(await detail.getByRole('button',{name:'Copy to TEST draft',exact:true}).count(),0);
 a.match(await detail.locator('.effect-edit-scope').innerText(),/link it to Reincarnation 2 Healer Passive Ability/);
 const names=['Physical Damage Reduction','Magic Damage Reduction','Physical Damage Reduction for Wider Attack Area','Magic Damage Reduction for Wider Attack Area'];
 for(const [i,name] of names.entries()){
  const lane=detail.locator('[data-effect-lane="'+(i+1)+'"]');
  a.equal(await lane.getByRole('heading').innerText(),name);
  a.equal(await lane.locator('[data-parsed-effect]').innerText(),name+' +5% · initial rank +1%');
  a.deepEqual(await lane.locator('input[type=number]').evaluateAll(ns=>ns.map(n=>n.value)),['1','5']);
  await lane.getByText('Source fields',{exact:true}).press('Enter');
  a.match(await lane.locator('.effect-lane-source code').innerText(),new RegExp(id+' · type'+(i+1)+'=' + [527,528,532,533][i]));
 }
 const scope=detail.getByRole('heading',{name:'Used by in this unit',exact:true});
 const values=detail.getByRole('heading',{name:'Effect values',exact:true});
 const advanced=detail.locator('.advanced-effect-fields');
 a.ok(await scope.evaluate((head,other)=>Boolean(head.compareDocumentPosition(other)&Node.DOCUMENT_POSITION_FOLLOWING),await values.elementHandle()));
 a.equal(await detail.getByRole('heading',{name:"Used by in this unit's kit",exact:true}).count(),0);
 a.equal(await advanced.evaluate(d=>d.open),false);
 a.equal(await detail.getByLabel(/Application flag/).isVisible(),false);
 await advanced.locator(':scope > summary').press('Enter');
 a.match(await detail.innerText(),/Application flag \(source value 200, not a percent\)/);
 a.equal(await p.locator('.effect-tree-heading').count()>0,true);
 a.equal(await p.evaluate(()=>testTargetState()),before);a.deepEqual(errors,[]);await p.close();
 console.log('PASS '+width+'px Effects: original Healer passive trace shows four verified names, %s and exact source paths; no draft changes.');
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
