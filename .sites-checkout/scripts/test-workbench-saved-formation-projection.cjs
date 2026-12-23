
const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',first='SK_FF7_AERT_M_3',donor='Buff:BUFF_CLT_FF7_AERT_1';
const click=(x,n)=>x.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(9000);
 const err=[],exports=[];p.on('pageerror',e=>err.push(e.message));await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
 const res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
 await ready();
 const firstName=await p.evaluate(id=>data.records['Skill:'+id].name,first);
 const picked=await p.evaluate(({first,donor})=>{
   const rows=unitDossierSourceRows(unit);
   return rows.filter(x=>x.id!==first&&![1,3].includes(x.group)&&[2,10].includes(x.r.raw.target)&&customEffectTemplate(unit,x.r,'t_buffs',donor))
     .map(x=>[x.id,x.tab,x.r.name]);
 },{first,donor});
 console.log('Compatible sibling contexts',picked);a.ok(picked.length,'source-backed second ability');
 const [second,secondTab,name]=picked[0];
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable two owners isolation');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const tabs=p.getByRole('group',{name:'Unit dossier categories'}),d=p.locator('dialog[open]').last(),s=d.getByRole('region',{name:'Custom effects'});
 async function open(id,tab){
   await p.locator('#kitTab').click();await tabs.getByRole('button',{name:new RegExp('^'+tab)}).click();
   const row=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]');
   if(await row.getAttribute('open')===null)await row.locator(':scope > summary').click();
   await click(row,'Edit ability');await click(d,'Effects');await s.waitFor();
 }
 async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();}
 async function attach(id,tab){
   await open(id,tab);await click(s,'Add custom effect');
   await s.getByLabel('Custom effect type').selectOption(donor);
   await s.getByRole('spinbutton',{name:'Max-rank strength',exact:true}).fill('30');
   await click(s,'Queue custom effect');await save();
 }
 const read=()=>p.evaluate(({ids,donor})=>{
  const all=materializeFullFork(unit),v=variants[unit.id];
  return {owners:ids.map(id=>{const source='Skill:'+id,owner=copies[v.kit[source]],slot=owner?.attachments?.find(x=>x.localCustom),owned=slot&&copies[slot.to],skill=owner&&all['Skill:'+owner.iname];
    return {base:data.records[source].raw,copyId:owned?.iname,value:owned&&all['Buff:'+owned.iname].val11,skill};}),
   native:data.records[donor].raw,generated:Object.keys(all)};
 },{ids:[first,second],donor});

 await attach(first,'Buffs');
 await open(first,'Buffs');await click(d,'Targeting');
 const cast=d.getByRole('spinbutton',{name:'Cast range',exact:true});a.equal(await cast.inputValue(),'0');
 await cast.fill('2');await save();
 const snap=await p.evaluate(async()=>{const x=await buildPrivateFormationSnapshot(unit);return {comparison:x.comparison,actions:x.actions}});
 const saved=snap.actions.find(x=>x.key==='Skill:'+first);a.equal(saved.next.range_l,2);
 const target=saved.next.t_buffs.at(-1);a.equal(saved.buffs[target].row.val11,30);
 const resp=p.waitForResponse(r=>r.url().endsWith('/unit-builder/import')&&r.request().method()==='POST');
 await click(p,'Formation View');
 const reply=await resp,projected=await reply.json();a.equal(reply.status(),200,projected.error);a.equal(projected.kind,'workbench-formation');
 await p.getByText('Original to TEST changes',{exact:true}).click();
 const evidence=p.locator('details').filter({has:p.getByText('Original to TEST changes',{exact:true})}).last();
 const escapedName=firstName.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const line=await evidence.getByText(new RegExp(escapedName+'.*Target effects')).innerText();
 a.match(line,/\+30\b/);a.doesNotMatch(line,/\+25\b/);
 a.match(await evidence.getByText(new RegExp(escapedName+'.*Cast range')).innerText(),/2 tiles/);
 a.deepEqual(err,[]);a.deepEqual(exports,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],'saved range 2 and edited +30 both reach the actual Formation View; comparison uses edited rather than donor value.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
