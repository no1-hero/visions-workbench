const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',skill='SK_FF7_EC_AERT_A_01B',payload='BUFF_FF7_EC_AERT_A_01B_EN';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({acceptDownloads:false,viewport:{width:1440,height:900}});p.setDefaultTimeout(8000);
const latest=[];p.on('pageerror',e=>latest.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
const res=await p.goto(root+'?unit='+uid);
const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit.id===id,uid);await ready();
const x=await p.evaluate(({skill,payload})=>{
  const rec=data.records['Skill:'+skill],base=rec.raw,native=i=>workbenchDescriptionBuff(i),wording=exactRecordText(rec,'Expr');
  const effects=base.t_buffs.map(id=>({id,raw:native(id)})),child=native(payload);
  const recompiled=(rows,baseAction=base)=>workbenchAbilityDescription(baseAction,native,{baseline:base,wording,pendingEffects:{t_buffs:rows}});
  const editedPayload={...child,val11:child.val11+10};
  const newMaterial={['Buff:'+payload]:editedPayload};
  const changed=effects.map(row=>row.raw.type1===515?{...row,raw:workbenchDescriptionBuff(row.id,newMaterial)}:row);
  const added={id:'QA_Regen',raw:{type1:81,calc1:11,val1:10,val11:15,timing:2,chktiming:2,chktgt:0,turn:3}};
  return {wording,unchanged:recompiled(effects),
          directAfter:recompiled([...effects,added]),
          newTiming:recompiled(changed),witness:changed.at(-1).raw.$descriptionRevival?.witness,
          editedPayload,withoutTrigger:recompiled(effects.filter(x=>x.raw.type1!==515))};
},{skill,payload});
a.equal(x.unchanged,x.wording);
a.match(x.directAfter,/bestows Regen on target for 3 turns & raises CT \(S\) after reviving with Reraise\.$/i);
a.match(x.newTiming,/raises CT after reviving with Reraise\.$/i);
a.doesNotMatch(x.newTiming,/CT \(S\)|on hit/i);
a.equal(x.witness[0].val11,x.editedPayload.val11);
a.doesNotMatch(x.withoutTrigger,/raises CT/);
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Reraise trigger wording QA');
await Promise.all([p.waitForURL(/pack=/),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);await ready();
await p.evaluate(payload=>popupTestEditor('Buff:'+payload,document.querySelector('#kitTab')),payload);
const d=p.locator('dialog[open]').last();
const input=d.locator('input[data-path=\'["val11"]\']').first();
await input.fill(String(x.editedPayload.val11));
await d.getByRole('button',{name:'Save to TEST',exact:true}).click();
if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
await p.reload();await ready();
await p.evaluate(skill=>popupTestEditor('Skill:'+skill,document.querySelector('#kitTab')),skill);
const generated=d.locator('[data-automatic-ability-description]');
a.match(await generated.innerText(),/raises CT after reviving with Reraise\.$/i);
a.doesNotMatch(await generated.innerText(),/CT \(S\)|on hit/i);
a.deepEqual(latest,[]);
console.log('PASS Build',res.headers()['x-workshop-local-revision'],'recursive Reraise trigger payload, immediate versus later phase, edited child save and reload, original English preserved');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
