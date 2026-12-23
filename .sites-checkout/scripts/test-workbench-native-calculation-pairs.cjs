const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',receiver='SK_FF7_AERT_M_3',recovery='BUFF_FF7_AERT_S_2',reduction='BUFF_FF7_AERT_M_2';
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const model=await(await fetch(root+'/data')).json();const look=async q=>{
const page=await(await fetch(root+'/template-search?'+new URLSearchParams({q,lane:'t_buffs',revision:model.revision}))).json();
return page;
};
const exact=(rec,type,calc)=>Array.from({length:8},(_,i)=>i+1).some(i=>rec.raw['type'+i]===type&&rec.raw['calc'+i]===calc);
for(const calc of [10,20]){
const r=await look('3/'+calc);a(r.total>0);a(r.rows.every(x=>exact(x,3,calc)));
}
a.equal((await look('3/9999')).total,0);
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[],out=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{out.push(r.request().url());return r.abort()});
await p.goto(root+'?unit='+uid);
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable AP native calculation QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.locator('dialog[open]').last(),key='Skill:'+receiver,group=p.getByRole('group',{name:'Unit dossier categories'});
const open=async()=>{await p.locator('#kitTab').click();await group.getByRole('button',{name:/^Buffs/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+receiver+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(d,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();};
const snapshot=async()=>{await p.waitForFunction(()=>typeof data!=="undefined"&&data?.records&&unit?.id);return p.evaluate(({key,recovery,reduction})=>{
const base=data.records[key].raw,items=materializeFullFork(unit),owner=copies[variants[unit.id]?.kit[key]],source=data.records['Buff:'+recovery].raw,other=data.records['Buff:'+reduction].raw;
return {base,source,other,ability:owner?items['Skill:'+owner.iname]:base,added:(owner?.attachments||[]).map(x=>({lane:x.lane,donor:copies[x.to].source,raw:items['Buff:'+copies[x.to].iname]}))};
},{key,recovery,reduction});};
const before=await snapshot();a.equal(before.source.type1,3);a.equal(before.source.calc1,10);a.equal(before.other.type1,3);a.equal(before.other.calc1,20);
const queue=async()=>{await click(d,'Add target effect');await d.getByRole('searchbox',{name:'Search templates'}).fill(recovery);const row=d.locator('[data-catalog-record="'+recovery+'"]');await row.waitFor();a.match(await row.innerText(),/AP recovery/i);a.doesNotMatch(await row.innerText(),/AP reduction/i);await click(row,'Use in TEST');await click(row.getByRole('group',{name:'Assign copied effect'}),'Ability targets');};
await open();await queue();await click(d,'Cancel');a.deepEqual(await snapshot(),before);
await open();await queue();await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();
const after=await snapshot();a.deepEqual(after.base,before.base);a.deepEqual(after.source,before.source);a.deepEqual(after.other,before.other);a.equal(after.added.length,1);const x=after.added[0];a.equal(x.donor,'Buff:'+recovery);a.equal(x.lane,'t_buffs');a.deepEqual({...x.raw,iname:recovery},before.source);a.deepEqual(after.ability.t_buffs,[...(before.base.t_buffs||[]),x.raw.iname]);a.deepEqual(after.ability.barrier,before.base.barrier);
const matches=await p.evaluate(({key,recovery})=>[matchingAbilityBuff(key,'t_buffs','Buff:'+recovery),matchingAbilityBuff(key,'s_buffs','Buff:'+recovery)],{key,recovery});a.deepEqual(matches,[true,false]);
await open();const remove=d.getByRole('button',{name:/^Remove attached effect:.*AP recovery/i});await remove.click();await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();const reverted=await snapshot();a.deepEqual(reverted.added,[]);a.deepEqual(reverted.base,before.base);a.deepEqual(reverted.source,before.source);a.deepEqual(reverted.ability.barrier,before.base.barrier);a.deepEqual(reverted.ability.t_buffs||[],before.base.t_buffs||[]);a.deepEqual(errors,[]);a.deepEqual(out,[]);console.log('PASS real Protective Familiar AP recovery type 3/calc 10 vs AP reduction calc 20, independent copied Buff, exact native payload, wrong Self nonmatch, Cancel/reload/remove and preserved barrier.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
