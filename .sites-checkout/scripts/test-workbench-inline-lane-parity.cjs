const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const click=(h,name)=>h.getByRole('button',{name,exact:true}).click();
(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
 for(const [uid,id,tab,lane,expected] of [
 ['UN_FF7_P_AERT','SK_FF7_EC_AERT_A_01B','Buffs','s_buffs','BUFF_FF7_EC_AERT_A_01B_1'],
 ['UN_FF7_P_AERT','SK_FF7_EC_AERT_A_01B','Buffs','s_buffs','BUFF_FF7_EC_AERT_A_01B_2'],
 ['UN_NIER_P_N2TA','SK_NIER_N2TA_M_3','Buffs','t_buffs','BUFF_NIER_N2TA_M_3_S_2'],
 ['UN_NIER_P_N2TA','SK_NIER_N2TA_M_3','Buffs','t_buffs','BUFF_NIER_N2TA_M_3_S_3'],
 ['UN_FF7_P_SPRT','SK_FF7_SPRT_S_1','Active Abilities','s_buffs','BUFF_FF7_SPRT_S_1'],
 ['UN_NIER_P_N9TS','SK_NIER_EC_N9TS_C_01B','Active Abilities','s_buffs','BUFF_NIER_EC_N9TS_C_01B'],
 ['UN_NIER_P_ADAM','SK_NIER_P_ADAM_5_C','Active Abilities','t_buffs','BUFF_LW_EC_MNK_A_01B_S_1_ADAM']]){
 const p=await b.newPage({viewport:{width:1600,height:1000},acceptDownloads:false});p.setDefaultTimeout(8500);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>{errors.push(r.request().url());return r.abort()});
 const response=await p.goto(root+'?unit='+uid);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable mirror '+id);
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const d=p.locator('dialog[open]').last();
 async function open(){
  await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:new RegExp('^'+tab)}).click();
  const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
  if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
  await click(c,'Edit ability');await click(d,'Effects');
 }
 await open();
 const actions=d.getByRole('button',{name:lane==='s_buffs'?/^Copy to caster:/:/^Copy to targets:/});
 console.log(id,await actions.allTextContents());
 const pos=await p.evaluate(({id,lane,expected})=>data.records['Skill:'+id].raw[lane==='s_buffs'?'t_buffs':'s_buffs'].indexOf(expected),{id,lane,expected});
 a.ok(pos>=0);await actions.nth(pos).click();await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 await p.locator('#reviewTab').click();
 const row=p.locator('#review [data-effect-order="'+lane+'"]').first();await row.waitFor({state:'attached'});
 a.match(await row.textContent(),new RegExp(expected));
 await p.reload();await p.locator('#kitTab').click();await open();
 await click(d,'Cancel');
 const snap=await p.evaluate(()=>buildPrivateFormationSnapshot(unit));
 const link=snap.actions.find(a=>a.key==='Skill:'+id);
 a.ok(link.lanePlan[lane].includes(expected));
 const send=async snapshot=>p.evaluate(async snap=>{
   const res=await fetch('/unit-builder/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({privateFormation:{...snap,search:'',surface:'workbench-component'}})});
   return [res.status,res.ok?'ok':(await res.text()).slice(0,280)];
 },snapshot);
 const wrong=structuredClone(snap),edited=wrong.actions.find(a=>a.key==='Skill:'+id);
 const index=edited.lanePlan[lane].indexOf(expected);
 edited.next[lane][index]=edited.lanePlan[lane][index]='BUFF_MISSING_UNVERIFIED';
 a.equal((await send(wrong))[0],400);
 const result=await send(snap);console.log('Formation',result);
 a.equal(result[0],200);
 await p.getByText('Formation View',{exact:true}).first().click();
 await p.locator('[data-workbench-formation-mount] [data-party-form]').waitFor({state:'attached'});
 a.deepEqual(errors,[]);console.log('PASS',response.headers()['x-workshop-local-revision'],id,lane);await p.close();
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
