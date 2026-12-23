const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const fixtures=[
 ['UN_FF7_P_AERT','SK_FF7_AERT_M_2','SK_FF7_EC_AERT_C_01B','BUFF_FF7_EC_AERT_C_01B','Immobilize'],
 ['UN_FF7_P_BART','SK_FF7_BART_M_1','SK_FF7_EC_BART_C_02B','BUFF_FF7_EC_BART_C_02B','Slow']
];
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const [id,ability,twin,donor,label] of fixtures){
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 const reply=await p.goto(root+'?unit='+id);p.setDefaultTimeout(9500);
 const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit?.id===id&&data?.records,id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable status application QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),cat=p.getByRole('group',{name:'Unit dossier categories'});
 const card=async()=>{await p.locator('#kitTab').click();await click(p.locator('#kit'),'Unit');
   await cat.getByRole('button',{name:/^Active Abilities/}).click();
   const family=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+twin+'"]').first();
   if(await family.getAttribute('open')===null)await family.locator(':scope > summary').click();
   const row=family.locator('[data-dossier-skill="'+ability+'"]');
   if(!await row.isVisible())await family.getByText(/Show ability versions/).click();
   return row;
 };
 const edit=async()=>{await click(await card(),'Edit ability');await click(d,'Effects');};
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();};
 const attach=async()=>{await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');
   await d.getByRole('searchbox',{name:'Search templates'}).fill(donor);
   const row=d.locator('[data-catalog-record="'+donor+'"]');await click(row,'Use in TEST');
   await click(row.getByRole('group',{name:'Assign copied effect'}),'Ability targets');
 };
 const snap=()=>p.evaluate(({ability,donor})=>{
   const key='Skill:'+ability,base=data.records[key].raw,src=data.records['Buff:'+donor].raw,
     copy=copies[variants[unit.id]?.kit[key]],m=materializeFullFork(unit);
   const owned=(copy?.attachments||[]).map(link=>({lane:link.lane,native:copies[link.to].source,raw:m['Buff:'+copies[link.to].iname]}));
   return {base,src,skill:copy?m['Skill:'+copy.iname]:base,owned};
 },{ability,donor});
 const before=await snap();a.equal(before.src.rate,25);a.ok(before.src.turn>0);
 await edit();await attach();await click(d,'Cancel');a.deepEqual(await snap(),before);
 await edit();await attach();await save();
 const added=await snap();a.equal(added.owned.length,1);const x=added.owned[0];
 a.equal(x.lane,'t_buffs');a.equal(x.native,'Buff:'+donor);
 a.deepEqual({...x.raw,iname:donor},before.src);a.deepEqual(added.skill.t_buffs,[...(before.base.t_buffs||[]),x.raw.iname]);
 a.deepEqual(added.skill.s_buffs,before.base.s_buffs);
 const relations=await p.evaluate(({ability,donor})=>{
   const source='Skill:'+ability,f='Buff:'+donor;
   return [Boolean(matchingAbilityBuff(source,'t_buffs',f)),Boolean(matchingAbilityBuff(source,'s_buffs',f)),Boolean(matchingAbilityBuff(source,'t_buffs','Buff:BUFF_FRIENDMATCH_001'))];
 },{ability,donor});
 a.deepEqual(relations,[true,false,false]);
 const sentinel=await p.evaluate(()=>{
   const raw=data.records['Buff:BUFF_FF7_EC_AERT_A_01B_2'].raw;
   return {rate:raw.rate,label:effectLaneDisplay(raw,1,{rankRange:true})};
 });
 a.equal(sentinel.rate,200);a.doesNotMatch(sentinel.label,/200%/);
 await edit();
 const removed=d.getByRole('button',{name:/^Remove attached effect:/});
 a.match(await removed.getAttribute('aria-label')??await removed.innerText(),new RegExp(label,'i'));
 await removed.click();await save();
 const after=await snap();a.deepEqual(after.owned,[]);a.deepEqual(after.base,before.base);a.deepEqual(after.src,before.src);
 a.deepEqual(after.skill.t_buffs,before.skill.t_buffs);a.deepEqual(errors,[]);
 console.log('PASS',reply.headers()['x-workshop-local-revision'],id,label,'25% authored, target link and duration exact, Cancel and remove/reload');
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
