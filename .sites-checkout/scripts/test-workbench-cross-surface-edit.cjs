const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const uid='UN_FF7_P_AERT',skill='SK_FF7_AERT_M_3',other='SK_CLT_FF7_AERT_1';
const click=(x,n)=>x.getByRole('button',{name:n,exact:true}).click();
(async()=>{
 const response=await fetch(root+'/data'),rev=response.headers.get('x-workshop-local-revision'),model=await response.json();
 const ts=model.targetingTemplates;
 a.ok(ts?.length>100);
 const canon=o=>JSON.stringify(Object.entries(o).sort((a,b)=>a[0].localeCompare(b[0])));
 a.equal(new Set(ts.map(t=>canon(t.geometry))).size,ts.length);
 const ids=ts.flatMap(t=>t.witnesses.map(w=>w[0]));a.equal(ids.length,17473);a.equal(new Set(ids).size,ids.length);
 const plus=ts.find(t=>t.witnesses.some(w=>w[0]==='SK_FF15_PRMT_M_3'));
 a.ok(plus.witnesses.some(w=>w[0]==='SK_CLT_LW_MORE_01_1'));
 a.equal(plus.geometry.eff_s,0);a.equal(plus.geometry.eff_l,2);a.equal(plus.geometry.eff_h,1);
 console.log('PASS '+ts.length+' exact geometries, '+ids.length+' unique witnesses, shared Plus footprint deduplicated');
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 const p=await b.newPage({viewport:{width:1920,height:925},acceptDownloads:false});p.setDefaultTimeout(7500);
 const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/\/(review-zip|download(?:\/|$))/i,x=>{exports.push(x.request().url());return x.abort()});
 await p.goto(root+'?unit='+uid);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable exact template checks');
 await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
 const nav=p.getByRole('group',{name:'Unit dossier categories'}),d=p.locator('dialog[open]').last();
 async function card(){
   if(!await nav.isVisible())await p.locator('#kitTab').click();
   await nav.getByRole('button',{name:/^Buffs/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+skill+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   return c;
 }
 let c=await card();await click(c,'Edit ability');
 await d.getByText('Launcher targeting templates',{exact:true}).click();
 await d.getByRole('searchbox',{name:'Find a targeting template'}).fill('SK_FF15_PRMT_M_3');
 const t=d.locator('[data-targeting-template="'+plus.id+'"]');
 a.equal(await t.count(),1);
 await t.click();
 const sources=d.getByText(/Launcher source abilities$/,{}).last();await sources.click();
 await d.getByText(/SK_CLT_LW_MORE_01_1/).waitFor();
 const live=d.getByRole('region',{name:'Live targeting preview'});
 await live.getByText(/plus, 2-tile radius/i).waitFor();
 const range=d.getByRole('spinbutton',{name:'Cast range',exact:true});
 a.equal(await range.getAttribute('min'),'0');a.equal(await range.getAttribute('max'),'9');a.equal(await range.inputValue(),'0');
 for(const n of [1,3,9]){
   await range.fill(String(n));
   await live.getByText(new RegExp(n+' tiles? \\(')).waitFor();
   await live.getByText(/plus, 2-tile radius/i).waitFor();
 }
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();c=await card();
 const aim=c.locator('.dossier-archive-aim[data-state=ready]').first();
 await aim.getByText('Exact saved targeting tuple',{exact:true}).click();
 const grid=aim.locator('.ability-tile-grid');a.equal(await grid.getAttribute('data-grid-radius'),'11');
 a.equal(await grid.locator('span').count(),529);
 for(const key of ['target','selfsel','range_s','range_l','range_h','eff_s','eff_l','eff_h']){
   await click(aim,'Edit '+key+' inline');
   const field=aim.getByRole('spinbutton',{name:'Edit '+key+' inline',exact:true});
   await field.waitFor();
   await field.blur();
 }
 for(const [key,value] of [['selfsel',0],['range_s',2],['range_l',4],['range_h',2],['eff_s',1]]){
   await click(aim,'Edit '+key+' inline');
   await aim.getByRole('spinbutton',{name:'Edit '+key+' inline',exact:true}).fill(String(value));
 }
 await aim.getByText(/diamond, 2-tile radius/i).waitFor();
 a.equal(await p.locator('dialog[open]').count(),0);
 await click(aim,'Save targeting to TEST');
 await aim.getByText(/Targeting saved to TEST/).waitFor();
 await p.reload();c=await card();await c.getByText(/diamond, 2-tile radius/i).waitFor();
 const exact=await p.evaluate(skill=>{
   const base=data.records['Skill:'+skill].raw,k=variants[unit.id].kit['Skill:'+skill],after=materializeFullFork(unit)['Skill:'+copies[k].iname];
   return {area:[base.eff_s,base.eff_l,base.eff_h,after.eff_s,after.eff_l,after.eff_h],
     cast:[base.range_l,after.range_s,after.range_l,after.range_h],selfsel:[base.selfsel,after.selfsel],source:base.barrier,edited:after.barrier};
 },skill);
 a.deepEqual(exact.area,[2,1,1,1,2,1]);a.deepEqual(exact.cast,[undefined,2,4,2]);a.deepEqual(exact.selfsel,[1,0]);a.deepEqual(exact.source,exact.edited);
 await click(c,'Edit ability');
 const normalRange=d.getByRole('spinbutton',{name:'Cast range',exact:true});
 const entered=await normalRange.inputValue();
 await normalRange.fill('6');
 await d.getByRole('region',{name:'Live targeting preview'}).locator('dd').getByText(/6 tiles/).waitFor();
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();c=await card();
 const outcome=await p.evaluate(skill=>{
   const key=variants[unit.id].kit['Skill:'+skill];
   const after=materializeFullFork(unit)['Skill:'+copies[key].iname];
   return [data.records['Skill:'+skill].raw.range_l??null,after.range_l,after.eff_s,after.eff_l,after.eff_h,after.barrier?.ecut];
 },skill);
 console.log('CROSS_SURFACE '+JSON.stringify({rev,inlineSaved:4,reopenedInput:entered,modalPreview:6,afterReload:outcome}));
 a.equal(entered,'4');a.deepEqual(outcome,[null,6,1,2,1,35]);
 const getState=()=>p.evaluate(id=>{const k=variants[unit.id].kit['Skill:'+id];return materializeFullFork(unit)['Skill:'+copies[k].iname]},skill);
 const saved=await getState();
 a.deepEqual([saved.range_s,saved.range_h,saved.selfsel],[2,2,0]);
 await click(c,'Edit ability');
 const recipient=d.locator('select[data-path*=target]:visible').first();
 a.deepEqual(await recipient.locator('option').allTextContents(),['Self','Selected ally','Allies in area']);
 await d.locator('input[data-path*=cost_mp]').fill('43');await click(d,'Save to TEST');
 await d.waitFor({state:'hidden'});await p.reload();c=await card();
 a.deepEqual(await getState(),{...saved,cost_mp:43});
 await click(c,'Edit ability');await recipient.selectOption({label:'Selected ally'});
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();c=await card();
 a.deepEqual(await getState(),{...saved,cost_mp:43,target:2});
 await c.locator('.dossier-archive-aim[data-state=ready]').first().getByText('Exact saved targeting tuple').click();
 a.match(await c.locator('[data-target-meaning="target"]').first().innerText(),/Selected ally/);
 await click(c,'Edit ability');await normalRange.fill('8');await click(d,'Cancel');
 a.deepEqual(await getState(),{...saved,cost_mp:43,target:2});
 await click(nav,'Record editor');
 const search=p.getByRole('searchbox',{name:'Find a record'});
 await search.fill(other);
 await p.locator('[data-record-desk-key="Skill:'+other+'"]').click();
 const desk=p.getByRole('region',{name:'Selected record editor'});
 await desk.getByRole('button',{name:'Targeting',exact:true}).click();
 await desk.getByRole('heading',{name:'Effect area',exact:true}).waitFor();
 const range2=desk.getByRole('spinbutton',{name:'Cast range',exact:true});
 await range2.fill('3');
 const preview2=desk.getByRole('region',{name:'Live targeting preview'});
 await preview2.locator('dd').getByText(/3 tiles/).waitFor();
 a.deepEqual(errors,[]);a.deepEqual(exports,[]);
 console.log('PASS range 1/3/9, area unchanged; inline Diamond saves in place; second skill Record editor shows same live controls; build '+rev);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
