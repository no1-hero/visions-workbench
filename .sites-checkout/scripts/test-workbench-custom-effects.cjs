
const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',sid='SK_FF7_AERT_M_3',key='Skill:'+sid;
const click=(x,name)=>x.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(9000);
const errors=[],exports=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});

const res=await p.goto(root+'?unit='+uid);console.log('build',res.headers()['x-workshop-local-revision'],'served');
await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable authoring QA');
await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.locator('dialog[open]').last(),s=d.getByRole('region',{name:'Custom effects'});
async function open(){
 await p.locator('#kitTab').click();
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Buffs/}).click();
 const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+sid+'"]').first();if(!await c.getAttribute('open')&&await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
 await click(c,'Edit ability');await click(d,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();await s.waitFor();
}
const state=async()=>{await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);return p.evaluate(({uid,key})=>{
 const k=variants[uid]?.kit[key],all=k&&materializeFullFork(unit),skill=k&&all['Skill:'+copies[k].iname],links=copies[k]?.attachments||[];
 const added=Object.fromEntries(links.map(l=>{const c=copies[l.to];return [l.lane,{mark:l.localCustom,id:c.iname,donor:c.source,row:all['Buff:'+c.iname],original:data.records[c.source].raw}]}));
 return {base:data.records[key].raw,skill,added,rows:all?Object.keys(all):[],held:k&&inspectLocalPackReadiness(unit,Object.entries(draft),Object.entries(copies))};
},{uid,key});};
async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());}
await open();await click(s,'Add custom effect');
const type=s.getByLabel('Custom effect type'),who=s.getByLabel('Custom effect recipient'),find=s.getByRole('searchbox');
console.log('Target options:',await type.locator('option').allTextContents());
await find.fill('zzzz');a.ok(await type.isDisabled());await find.fill('');
const candidates=await type.locator('option').evaluateAll(xs=>xs.slice(1).map(x=>[x.value,x.text]));
a.ok(candidates.length>=2,'Multiple authored types are available');
const [donor,caption]=candidates.find(x=>/DEF |res|Shell/i.test(x[1]))||candidates[0];
await type.selectOption(donor);
const field=s.getByRole('spinbutton',{name:'Max-rank strength',exact:true}),label=await field.getAttribute('aria-label');
const before=Number(await field.inputValue()),lo=Number(await field.getAttribute('min')),hi=Number(await field.getAttribute('max'));a.ok(lo<hi);
await field.fill(String(hi+1));await click(s,'Queue custom effect');a.equal((await state()).skill,undefined);
const first=before+5<=hi?before+5:before-5;
await field.fill(String(first));a.match(await s.locator('[data-custom-effect-preview]').innerText(),new RegExp(String(first)));await click(s,'Queue custom effect');
a.match(await s.innerText(),/queued/);a.equal((await state()).skill,undefined);
await save();await p.reload();
let out=await state();const add=out.added.t_buffs;console.log('Saved!',caption,label,before,first,add);
a.ok(add.mark);a.notEqual(add.id,add.original.iname);
a.deepEqual(out.skill,{...out.base,iname:out.skill.iname,t_buffs:[add.id]});
const changedKeys=Object.keys(add.row).filter(k=>k!=='iname'&&add.row[k]!==add.original[k]);a.equal(changedKeys.length,1);
a.equal(add.row[changedKeys[0]],first);
a.match(out.held.join(' '),/Custom effects are local TEST only/);
await open();const card=s.locator('[data-custom-effect]');const reopen=card.getByRole('spinbutton',{name:label,exact:true});a.equal(await reopen.inputValue(),String(first));
const second=Math.min(hi,first+3)>first?first+3:Math.max(lo,first-3);await reopen.fill(String(second));await save();await p.reload();out=await state();
a.equal(out.added.t_buffs.row[changedKeys[0]],second);a.equal(out.added.t_buffs.id,add.id);a.deepEqual(out.added.t_buffs.original,add.original);
await open();await click(s.locator('[data-custom-effect]'),'Remove custom effect');await save();await p.reload();out=await state();a.deepEqual(out.added,{});a.ok(!out.rows.includes('Buff:'+add.id));a.ok(!out.skill||JSON.stringify(out.skill.barrier)===JSON.stringify(out.base.barrier));
await open();await click(s,'Add custom effect');
await find.fill('Immobilize');
const imm=await type.locator('option').evaluateAll(xs=>xs.slice(1).find(x=>/Immobilize/.test(x.text))?.value);
a.ok(imm);await type.selectOption(imm);
const rate=s.getByRole('spinbutton',{name:'Base chance (%)',exact:true}),duration=s.getByRole('spinbutton',{name:'Duration (turns)',exact:true});
a.equal(await rate.getAttribute('max'),'100');await rate.fill('101');await click(s,'Queue custom effect');a.deepEqual((await state()).added,{});
await rate.fill('40');await duration.fill('4');a.match(await s.locator('[data-custom-effect-preview]').innerText(),/40%.*4 turns/);
await click(s,'Queue custom effect');await save();await p.reload();out=await state();
a.equal(out.added.t_buffs.row.rate,40);a.equal(out.added.t_buffs.row.turn,4);
a.equal(out.added.t_buffs.original.rate,25);a.deepEqual(out.skill.barrier,out.base.barrier);
await open();await click(s.locator('[data-custom-effect]'),'Remove custom effect');await save();await p.reload();
await open();await click(s,'Add custom effect');await who.selectOption('s_buffs');if(await type.isDisabled())a.match(await s.innerText(),/No editable choices match/);await click(d,'Cancel');
a.deepEqual(errors,[]);a.deepEqual(exports,[]);
console.log('PASS custom target authoring, out-of-range rejection, exact values, same-row update, removal, barrier preservation, self eligibility feedback and no export');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

