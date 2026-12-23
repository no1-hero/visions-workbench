const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',
 uid='UN_FF7_P_AERT',owner='SK_FF7_AERT_M_3',leaf='BUFF_FF5_E_EXDT_M_2_3_EN',wrapper='BUFF_FF5_E_EXDT_M_2_3';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
function candidateEndpoint(){
 const source=fs.readFileSync(path.join(process.cwd(),'worker/wotv-record-workbench-local.js'),'utf8');
 const marker='function readWorkbenchCatalog(){return workbenchTemplateCatalog??=JSON.parse(';
 const start=source.indexOf(marker)+marker.length;
 let end=start+1;
 for(;end<source.length;end++){if(source[end]==='\\'){end++;continue;}if(source[end]==='"')break;}
 const catalog=JSON.parse(JSON.parse(source.slice(start,end+1)));
 const index={buffById:new Map(catalog.buffs.map(row=>[row[0],row])),skillById:new Map(catalog.skills.map(row=>[row[0],row]))};
 const insert=fs.readFileSync(path.join(path.dirname(process.argv[2]),'worker-insert.js'),'utf8');
 const fn=insert.slice(0,insert.indexOf('function searchWorkbenchTemplateCatalog'));
 return (id,revision)=>new Function('getWorkbenchGroupedCatalog','readWorkbenchCatalog','REVISION',fn+
   'return workbenchExperimentalEffect;')(()=>({index}),()=>catalog,revision)(new URL(root+'/template-search?experiment='+id),(type,body)=>new Response(body,{headers:{'Content-Type':type}}),id);
}
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(11000);
 const faults=[];p.on('pageerror',e=>faults.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2]){
   await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 }
 const res=await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit.id===id,uid);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable imported effect graph QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),nav=d.getByRole('navigation',{name:'Ability editor pages'});
 const open=async()=>{
   await p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab')),owner);
   await click(nav,'Effects');
   await d.getByText('Add effect or link a template',{exact:true}).click();
 };
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();};
 const read=()=>p.evaluate(({owner,wrapper,leaf})=>{
   const u=unit,key='Skill:'+owner,v=variants[u.id],host=copies[v?.kit[key]],m=materializeFullFork(u),links=host?.attachments||[];
   return {host:host&&m?.['Skill:'+host.iname],native:data.records[key].raw,links:links.map(l=>{
      const c=copies[l.to],row=m?.['Buff:'+c.iname],child=row?.id1&&m['Buff:'+row.id1];
      return {lane:l.lane,source:c.source,expected:row&&c.experimental.nodes.find(n=>n.id===row.id1)?.id,row,child,label:sourceFor(l.to)?.name};
   }),rawSource:[data.records['Buff:'+wrapper]?.raw,data.records['Buff:'+leaf]?.raw],
   holds:host&&inspectLocalPackReadiness(u,Object.entries(draft),Object.entries(copies))};
 },{owner,wrapper,leaf});
 await open();
 const barrierState=d.locator('select[data-path*="$nativeAbility:barrier"]').first();
 a.match(await d.locator('[data-automatic-ability-description]').innerText(),/Magic Dmg/);
 await barrierState.selectOption({label:'None (remove this barrier)'});
 a.equal(await d.locator('[data-automatic-ability-description]').innerText(),'No remaining effects.');
 await click(d,'Add target effect');
 await d.getByRole('searchbox',{name:'Search templates'}).fill(leaf);
 const row=d.locator('[data-catalog-record="'+leaf+'"]');
 await click(row,'Use in TEST');
 await click(row,'Copy native wrapper: Malevolent Tree\'s Power');
 const destination=row.getByRole('group',{name:'Assign copied effect'});
 await row.getByLabel('Name in this TEST ability').fill('Aerith - Reraise Removal Seal');
 await click(destination,'Both');
 const pending=await d.locator('[data-automatic-ability-description]').innerText();
 a.match(pending,/successful attacks for 4 turns/);
 a.doesNotMatch(pending,/reduces Magic Dmg/);
 await save();
 const x=await read();a.ok(x.host);a.equal(x.links.length,2);
 a.deepEqual(x.links.map(row=>row.lane).sort(),['s_buffs','t_buffs']);
 for(const l of x.links){
   a.equal(l.source,'Buff:'+wrapper);a.equal(l.row.type1,509);a.equal(l.child.type1,541);
   a.equal(l.row.turn,4);a.equal(l.child.turn,3);a.equal(l.row.id1,l.child.iname);
   a.notEqual(l.row.id1,leaf);a.match(l.row.iname,/BUFF_WB_TEST_SK_FF7_AERT_M_3_/);a.equal(l.label,'Aerith - Reraise Removal Seal');
 }
 a.notEqual(x.links[0].child.iname,x.links[1].child.iname);a.equal(x.host.barrier,undefined);a.equal(x.native.barrier.val,3);
 for(const k of ['selfsel','target','eff_s','eff_l','eff_h','count','cost_mp'])a.deepEqual(x.host[k],x.native[k],k);
 a.match(x.holds.join(' '),/Cross-kit attachments are browser-only/);
 await open();
 const records=d.getByText('Added to this TEST record',{exact:true});
 await records.waitFor();
 const removals=d.getByRole('button',{name:/^Remove attached effect:/});
 a.equal(await removals.count(),2);await removals.first().click();await save();
 const y=await read();a.equal(y.links.length,1);a.deepEqual(y.links[0],x.links[1]);a.deepEqual(x.rawSource,y.rawSource);
 await open();await click(d,'Add target effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(leaf);
 await click(row,'Use in TEST');await click(destination,'Ability targets');
 await save();const z=await read();const direct=z.links.find(l=>l.source==='Buff:'+leaf);
 a.ok(direct);a.equal(direct.lane,'t_buffs');a.equal(direct.row.type1,541);a.equal(direct.row.turn,3);a.equal(direct.row.id1,undefined);
 a.equal(z.host.barrier,undefined);await open();
 await barrierState.selectOption({label:'Original native setting'});
 await save();const restored=await read();a.deepEqual(restored.host.barrier,x.native.barrier);
 a.deepEqual(restored.links,z.links);a.deepEqual(faults,[]);
 console.log('PASS Build',res.headers()['x-workshop-local-revision'],'exact source search, choose wrapper or leaf, queue either/both from same row, owned copies of all dependencies, save/reload/remove, unchanged barrier and original rows');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

