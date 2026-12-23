const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',gid='AF_FF7_ROD_000_6',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:true});p.setDefaultTimeout(11000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));if(process.argv[2]&&process.argv[2]!=='live')await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const resp=await p.goto(root+'?unit='+uid),ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,uid);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Aerith Guard Stick trigger');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const nav=p.getByRole('navigation',{name:'Kit editor sections'}),d=p.locator('dialog[open]').last(),card=p.locator('[data-workbench-gear="'+gid+'"]');
 async function go(){await p.locator('#kitTab').click();await click(nav,'Equipment');}
 async function open(){await go();const existing=p.locator('[data-workbench-gear-key="'+gid+'"]');if(await existing.count()){await existing.click();await click(card,'Edit equipment in TEST');}else{await click(p,'Browse eligible gear');const pick=p.locator('dialog[open]').last();await pick.getByRole('searchbox',{name:'Search eligible equipment'}).fill(gid);const tile=pick.locator('[data-formation-gear="'+gid+'"]');await tile.waitFor();await click(tile,'Edit equipment in TEST');}await d.locator('[data-gear-trigger-editor]').waitFor();}
 const source=async()=>p.evaluate(id=>data.records['Artifact:'+id].raw,gid);
 const state=()=>p.evaluate(id=>{const v=variants[unit.id],key=v.kit['Artifact:'+id],g=materializeFullFork(unit);if(!key||!g)return {key,valid:Boolean(g)};const item=g['Artifact:'+copies[key].iname],owned=item.passives_condition?.[0],gate=g['ArtifactPassivesCondition:'+owned],passive=g['Skill:'+item.skl1[0]],wrapper=passive&&g['Buff:'+passive.s_buffs[0]],child=wrapper&&g['Skill:'+wrapper.id1],buff=child&&g['Buff:'+child.t_buffs[0]];return {item,gate,passive,wrapper,child,buff,unit:g['Unit:'+copies[v.key].iname],issues:reviewTestLinks(unit).issues};},gid);
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.innerText());};
 await open();const base=await source();let box=d.locator('[data-gear-trigger-editor]');
 await click(box,'After non-damaging action: Accuracy');a.equal(await box.getByLabel('Accuracy bonus').inputValue(),'50');a.equal(await box.getByLabel('Diamond radius').inputValue(),'4');a.equal(await box.getByLabel('Height tolerance').inputValue(),'1');a.equal(await box.getByLabel('Turns',{exact:true}).inputValue(),'3');a.equal(await box.getByLabel('Decrement duration at').inputValue(),'1');
 await click(box,'Use this record');await save();
 await p.reload();await ready();await open();const x=await state();console.log('SAVED',JSON.stringify({item:x.item?.iname,gate:x.gate,child:x.child,buff:x.buff,issues:x.issues}));a.ok(x.item);
 a.deepEqual(x.gate.units,[x.unit.iname]);a.notEqual(x.unit.iname,uid);
 a.deepEqual([x.wrapper.type1,x.wrapper.timing,x.wrapper.chktiming],[547,0,0]);a.equal(x.wrapper.type2,undefined);
 a.deepEqual([x.child.target,x.child.selfsel,x.child.eff_s,x.child.eff_l,x.child.eff_h],[10,1,1,4,1]);a.equal(x.child.range_l,undefined);
 a.deepEqual([x.buff.val1,x.buff.val11,x.buff.turn,x.buff.timing,x.buff.chktgt,x.buff.chktiming],[50,50,3,2,0,1]);
 for(let n=1;n<=5;n++)a.deepEqual(x.item['skl'+n],[x.passive.iname,...base['skl'+n]]);
 a.deepEqual(await source(),base);a.equal(x.item.equip,base.equip);a.deepEqual(x.issues,[]);
 await p.keyboard.press('Escape');await card.locator('[data-owned-gear-trigger]').waitFor();a.match(await card.locator('[data-owned-gear-trigger]').innerText(),/raises Accuracy by 50/);
 if(process.argv[3]==='zip'){
  await p.locator('#reviewTab').click();const wait=p.waitForResponse(r=>r.url().endsWith('/review-zip'),{timeout:240000});
  const dl=p.waitForEvent('download',{timeout:240000}).catch(()=>null);await click(p,'Download Offline bundle (ZIP)');const rr=await wait;if(!rr.ok())throw Error((await rr.text()).slice(0,1000));await (await dl).saveAs(process.env.GUARD_QA_ZIP||require('node:path').join(require('node:os').tmpdir(),'workbench-guard-trigger-disposable.zip'));
 }
 await open();await click(box,'Edit after non-damaging action');await box.getByLabel('Accuracy bonus').fill('41');await click(box,'Use this record');await save();a.equal((await state()).buff.val11,41);
 await open();await click(box,'Remove triggered record');await save();await p.reload();await ready();
 const removed=await state();if(removed.item){a.equal(removed.gate,undefined);for(let n=1;n<=5;n++)a.deepEqual(removed.item['skl'+n],base['skl'+n]);}else a.ok(!removed.key);
 await open();a.deepEqual(await source(),base);a.deepEqual(errors,[]);console.log('PASS add, report, save/reload, edit, remove/reload, original unchanged',resp.headers()['x-workshop-local-revision']);
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

