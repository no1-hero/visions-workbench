const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',id='SK_FF7_AERT_P_1',donor='BUFF_LW_EC_VRED_C_02B';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(10000);const err=[];p.on('pageerror',e=>err.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
if(process.env.WB_CHILD_CANDIDATE){
 const dir=process.env.WB_CHILD_CANDIDATE;
 await p.route(root+'/app.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync(path.join(dir,'app.js'))}));
 await p.route(root+'/data',async r=>{const response=await r.fetch();await r.fulfill({json:{...(await response.json()),nativeChildEffectBounds:JSON.parse(fs.readFileSync(path.join(dir,'bounds.json')))}})});
}
await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable damage-taken response graph QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const d=p.locator('dialog[open]').last(),nav=p.getByRole('group',{name:'Unit dossier categories'});
console.log('categories',await nav.getByRole('button').allTextContents());
const open=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');await nav.getByRole('button',{name:/^Supports/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();};
await open();await click(d,'Add self effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(donor);
const row=d.locator('[data-catalog-record="'+donor+'"]');await row.waitFor();a.match(await row.innerText(),/Resolved to Lead the Sworn/);a.doesNotMatch(await row.innerText(),/No matching native delivery/);await click(row,'Use in TEST');await click(row.getByRole('group',{name:'Assign copied effect'}),'Caster');await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();
const result=await p.evaluate(({id,donor})=>{const key='Skill:'+id,base=data.records[key].raw,c=copies[variants[unit.id].kit[key]],m=materializeFullFork(unit),action=m['Skill:'+c.iname],link=c.attachments.find(x=>copies[x.to].source==='Buff:'+donor),root=m['Buff:'+copies[link.to].iname],child=m['Skill:'+root.id1],payload=child.t_buffs.map(x=>m['Buff:'+x]);return {base,action,root,child,payload,copy:copies[link.to]};},{id,donor});
a.equal(result.root.type1,514);a.equal(result.root.calc1,30);a.equal(result.child.target,0);a.equal(result.payload.length,2);a.deepEqual(result.payload.map(x=>x.conds),[[207],[207]]);a.deepEqual(result.payload.map(x=>[x.type1,x.calc1,x.turn,x.val11]),[[26,2,3,25],[501,30,3,50]]);a.deepEqual(result.action.s_buffs,[...result.base.s_buffs,result.root.iname]);a.notEqual(result.root.id1,'SK_LW_EC_VRED_C_02B_B');a.equal(result.copy.experimental.nodes.length,4);
await open();
const owned=d.locator('[data-added-record]').filter({hasText:/Edit TEST self/i}).last();await owned.waitFor();await owned.click();

const get=(id,field)=>d.locator('input[data-path]').filter({visible:true}).locator('xpath=self::*[contains(@data-path,"'+id+'") and contains(@data-path,"'+field+'")]');
const agi=get('BUFF_LW_EC_VRED_C_02B_B_1','val11'),turn=get('BUFF_LW_EC_VRED_C_02B_B_1','turn');
await agi.waitFor();a.ok(Number(await agi.getAttribute('max'))>200);
a.equal(await agi.inputValue(),'25');a.equal(await turn.inputValue(),'3');
await agi.fill('230');await turn.fill('4');await click(d,'Save to TEST');
await d.getByRole('navigation',{name:'Ability editor pages'}).waitFor();a.match(await d.locator('#test-edit-title').innerText(),/Leaf House Favorite/);a.equal(await p.locator('dialog[open]').count(),1);
await p.reload();await ready();
const updated=await p.evaluate(({id,donor})=>{const key='Skill:'+id,c=copies[variants[unit.id].kit[key]],m=materializeFullFork(unit),link=c.attachments.find(x=>copies[x.to].source==='Buff:'+donor),root=m['Buff:'+copies[link.to].iname],child=m['Skill:'+root.id1];return {root,child,payload:child.t_buffs.map(x=>m['Buff:'+x]),source:copies[link.to].experimental.nodes};},{id,donor});
a.deepEqual(updated.root,result.root);a.deepEqual(updated.child,result.child);a.deepEqual(updated.payload,[{...result.payload[0],val11:230,turn:4},result.payload[1]]);a.deepEqual(updated.source,result.copy.experimental.nodes);a.doesNotMatch((await p.evaluate(()=>inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies)))).join(' '),/Cross-kit attachments are browser-only/);
const sent=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');await click(p,'Formation View');const response=await sent;a.equal(response.status(),200,await response.text());
const graph=response.request().postDataJSON().privateFormation.kitEditorGraph;a.deepEqual(graph.rows['Skill:'+updated.child.iname],updated.child);a.deepEqual(graph.rows['Buff:'+updated.payload[0].iname],updated.payload[0]);
await p.locator('.formation-grid').waitFor();
const report=p.getByRole('region',{name:'Effective TEST kit from Workbench'});await report.getByText('Leaf House Favorite',{exact:false}).first().click();await report.getByText(/AGI \+230% \(4 turns\)/).first().waitFor();await report.getByText(/HP absorption \+50% \(3 turns\)/).first().waitFor();

await open();await d.locator('[data-added-record]').filter({hasText:/Edit TEST self/i}).last().click();
a.equal(await get('BUFF_LW_EC_VRED_C_02B_B_1','val11').inputValue(),'230');
await get('BUFF_LW_EC_VRED_C_02B_B_1','val11').fill('31');await click(d,'Cancel');
await p.reload();await ready();await open();await d.locator('[data-added-record]').filter({hasText:/Edit TEST self/i}).last().click();
a.equal(await get('BUFF_LW_EC_VRED_C_02B_B_1','val11').inputValue(),'230');
await get('BUFF_LW_EC_VRED_C_02B_B_1','val11').fill('1.5');await click(d,'Save to TEST');a.equal(await d.isVisible(),true);
await click(d,'Cancel');await p.reload();await ready();await open();await d.getByRole('button',{name:/^Remove attached effect:/}).click();await click(d,'Save to TEST');await p.reload();await ready();const restored=await p.evaluate(id=>{const key='Skill:'+id,r=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]],m=materializeFullFork(unit);return c?m['Skill:'+c.iname]:r;},id);a.deepEqual({...restored,iname:result.base.iname},result.base);a.deepEqual(err,[]);console.log('PASS native 514 wrapper and independent child Buff AGI 25 to 230 / 3 to 4 turns, exact sibling and trigger retained, save/reload/Cancel, noninteger rejected, Formation and remove; local only.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
