const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:940}});p.setDefaultTimeout(7000);
 if(process.env.WBTEST_NO_EXPORT==='1')await p.route(/review-zip|download/i,r=>r.abort());
 const source=await (await p.request.get(root+'/data')).json(), d=p.getByRole('dialog');
 const see=async (id,tab)=>{
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:new RegExp('^'+(tab||'Active Abilities'))}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]');
   if(!await c.count()&&tab)await p.getByRole('button',{name:new RegExp('^'+tab)}).first().click();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();return c;
 };
 const specimens=[
   {id:'SK_LB_NIER_N2TA',field:'kback',target:{rate:100,val:1,dir:0,ds:0},expected:'Knock back 1 panel'},
   {id:'SK_NIER_N2TB_01_R_1',field:'react_d_det',target:[4],expected:'Reacts to Missile',tab:'Reactions'},
   {id:'SK_LW_BEA_S_1',field:'move',target:{type:2,flock:2,height:2,ismov:1},expected:'Move to target panel · height 2'}
 ];
 const visited=[];
 for(const it of specimens){
   const owner=source.units.find(u=>u.records.includes('Skill:'+it.id));a.ok(owner,it.id);
   const res=await p.goto(root+'?unit='+owner.id);console.log('build',res.headers()['x-workshop-local-revision'],it.id);
   await p.locator('#kitTab').click();
   await p.waitForFunction(()=>data?.records&&document.querySelector('.unit-dossier-hero'));
   const row=await see(it.id,it.tab);await row.getByRole('button',{name:'Edit ability',exact:true}).click();
   await d.getByRole('button',{name:'Effects',exact:true}).click();
   const select=d.locator('select[data-path*="'+it.field+'"]');
   const opts=await select.locator('option').evaluateAll(os=>os.map(o=>[o.value,o.textContent]));
   const option=opts.find(([o])=>{const x=JSON.parse(o)[it.field];return require('node:util').isDeepStrictEqual(x,it.target)});
   a.ok(option,JSON.stringify(opts));await select.selectOption(option[0]);await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
   if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
   await p.reload();await p.waitForFunction(()=>data?.records&&document.querySelector('.unit-dossier-hero'));
   await p.locator('#kitTab').click();
   const edited=await see(it.id,it.tab);a.ok((await edited.innerText()).includes(it.expected),await edited.innerText());
   await p.locator('#reviewTab').click();a.ok((await p.locator('#review .review-unit').allInnerTexts()).some(x=>x.includes(option[1])));
   if(process.env.WBTEST_NO_EXPORT==='1'){
     const state=await p.evaluate(({id,field})=>{
       const key='Skill:'+id,graph=materializeFullFork(unit);
       const owned=Object.keys(copies).filter(k=>sourceFor(k)?.id===id)
           .map(k=>graph['Skill:'+copies[k]?.iname]).filter(row=>row&&Object.hasOwn(row,field));
       return {values:owned.map(row=>row[field]),original:data.records[key].raw};
     },{id:it.id,field:it.field});
     a.ok(state.values.some(value=>require('node:util').isDeepStrictEqual(value,it.target)),JSON.stringify(state.values));
     a.deepEqual(state.original,source.records['Skill:'+it.id].raw);
   }
   visited.push(it);
 }
 if(process.env.WBTEST_NO_EXPORT==='1'){
   console.log('PASS movement and reaction edit, reload, Review and exact TEST rows; no export');
   return;
 }
 const q=await p.evaluate(()=>({pack:wholeEditPack({title:'QA',notes:'Disposable'}),revision:data.revision}));
 const zip=await p.request.post(root+'/review-zip',{headers:{origin:'http://127.0.0.1:4200','x-workbench-export':'validate'},data:{revision:q.revision,pack:q.pack},timeout:60000});if(!zip.ok())throw Error(await zip.text());
 const z=require('node:child_process').spawnSync('python',['-c','import sys,zipfile,io;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.namelist()==["edit-pack.json"];sys.stdout.buffer.write(z.read("edit-pack.json"))'],{input:await zip.body(),windowsHide:true});
 a.equal(z.status,0,String(z.stderr));const exact=JSON.parse(z.stdout);a.deepEqual(exact.changes,[]);
 for(const it of visited){const changed=exact.new_rows.find(x=>x.copy_of===it.id);a.deepEqual(changed[it.field],it.target);}
 console.log('PASS exact movement and reaction edits, save, reload, Review and ZIP');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});