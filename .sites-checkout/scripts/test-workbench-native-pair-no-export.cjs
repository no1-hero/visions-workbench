const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',u='UN_NIER_P_N2TB', donor='BUFF_MA_LW_VNLA_3_S_2', buff='BUFF_MA_NIER_N2TB_S',skill='SK_MA_NIER_N2TB';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
const p=await b.newPage({viewport:{width:1440,height:950},acceptDownloads:false}),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(11000);await p.route(/review-zip|download/i,r=>r.abort());
const open=async()=>{await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
 await p.getByRole('searchbox',{name:'Find a record'}).fill(skill);
 await p.locator('[data-record-desk-key="Skill:'+skill+'"]').click();
 await p.locator('[data-record-desk-link="Buff:'+buff+'"]').click();};
await p.goto(root+'?unit='+u);
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable native paired condition');
await Promise.all([p.waitForURL(/pack=/),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);await open();
const both=()=>p.evaluate(({u,buff,donor})=>{const key=formRecord('Buff:'+buff),r=data.records['Buff:'+buff],entry=r.fields.find(x=>x.path[0]==='$trigger'),option=entry.choices.find(x=>x.source===donor);
 const twin=data.conditionExportTwins?.['Buff:'+buff]?.[option.value];
 return {k:key,raw:r.raw,value:option.value,twin,copy:copies[key]||null,condition:copies[key]?.conditionPair||null};
},{u,buff,donor});
const start=await both();a.equal(start.raw.conds,undefined);a.equal(start.twin.effect.iname,donor);a.deepEqual(start.twin.companion.content_condtions,[1,2,3]);
const select=p.locator('[data-inline-test-editor] select[data-path=\'["$trigger"]\']');
await select.selectOption(start.value);await p.getByRole('button',{name:'Save to TEST',exact:true}).click();
const saved=await both();a(saved.copy);a.equal(saved.copy.source,'Buff:'+buff);a.equal(saved.condition.iname,saved.copy.iname);a.deepEqual(saved.condition.fields,{content_condtions:[1,2,3]});
await p.reload();await open();a.deepEqual(await both(),saved);

await p.locator('#reviewTab').click();
const issue=name=>p.locator('[aria-label="Condition-pair check"]').first().locator('[data-condition-issue="'+name+'"]');
const check=p.locator('[aria-label="Condition-pair check"]').first();
a.equal(await check.getAttribute('data-issues'),'0');
const good=await p.evaluate(()=>({key:storeKey,value:localStorage.getItem(storeKey)}));
for(const variant of ['missing','id','values']){
 await p.evaluate(({good,iname,variant})=>{
  const state=JSON.parse(good.value);
  const c=Object.values(state.copies).find(row=>row.iname===iname);
  if(variant==='missing')delete c.conditionPair;
  if(variant==='id')c.conditionPair.iname='BUFF_MA_LW_VNLA_3_S_2';
  if(variant==='values')c.conditionPair.fields.content_condtions=[999];
  localStorage.setItem(good.key,JSON.stringify(state));
 },{good,iname:saved.copy.iname,variant});
 await p.reload();await p.locator('#reviewTab').click();
 a.equal(await issue(variant).count(),1,await check.innerText());
}
await p.evaluate(good=>localStorage.setItem(good.key,good.value),good);
await p.reload();await p.locator('#reviewTab').click();
a.equal(await check.getAttribute('data-issues'),'0');
a.deepEqual(errs,[]);
console.log('PASS 2B owned condition pair save/reload; missing, wrong ID, wrong values rejected; restore kept original');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
