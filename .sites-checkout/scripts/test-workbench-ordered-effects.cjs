const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
const p=await b.newPage({viewport:{width:1440,height:950}});p.setDefaultTimeout(5000);
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
const response=await p.goto(root+'?unit='+uid);console.log('build',response.headers()['x-workshop-local-revision']);
const comet='SK_LW_TIM_M_3',ray='SK_FF7_EC_AERT_C_01B';
const card=id=>p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]');
const d=p.getByRole('dialog'),click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
const expand=async id=>{if(!await card(id).count())await p.locator('#kitTab').click();const c=card(id);if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();return c};
const open=async id=>{if(!await card(id).count())await p.locator('#kitTab').click();await click(await expand(id),'Edit ability');await click(d,'Effects')};
const lane=side=>d.locator('[data-effect-lane="'+side+'"]'),self=lane('s_buffs'),target=lane('t_buffs');
const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload()};
const rows=()=>p.evaluate(()=>projectRecords());
const zip=async()=>{
 await p.locator('#reviewTab').click();console.log('review',await p.locator('[data-effect-order]').allInnerTexts());
 const pack=await p.evaluate(()=>wholeEditPack({title:'QA',author:'QA',notes:'Disposable'}));
 const res=await p.request.post(root+'/review-zip',{headers:{origin:'http://127.0.0.1:4200','x-workbench-export':'validate'},data:{revision:await p.evaluate(()=>data.revision),pack},timeout:60000});
 if(!res.ok())throw Error((await res.text()).slice(0,800));
 const proc=require('node:child_process').spawnSync('python',['-c','import sys,zipfile,io;z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read()));assert z.namelist()==["edit-pack.json"];sys.stdout.buffer.write(z.read("edit-pack.json"))'],{input:await res.body(),windowsHide:true});
 a.equal(proc.status,0,String(proc.stderr));const payload=JSON.parse(proc.stdout);
 a.deepEqual(payload.new_rows,pack.new_rows);a.deepEqual(payload.changes,[]);a.deepEqual(payload.text,[]);
 const actual=await rows();a.equal(payload.new_rows.length,Object.keys(actual).length);
 for(const {table,copy_of,...fields} of payload.new_rows){
 const source=await p.evaluate(k=>data.records[k].raw,table+':'+copy_of);
 a.deepEqual({...source,...fields},actual[table+':'+fields.iname]);
 }
 console.log('ZIP',payload.new_rows.map(r=>r.iname));await p.reload();
};
const advanced=async lane=>{const pane=lane.locator('.effect-native-lane-tools');if(await pane.getAttribute('open')===null)await pane.locator(':scope > summary').click();};
await open(comet);await advanced(self);await click(self,'Link original self Buff');
const choose=async (i,action)=>{
 const picker=self.locator('.effect-native-link-picker'),option=picker.locator('[data-direct-buff]').nth(i-1);
 const id=await option.getAttribute('data-direct-buff');await option.click();
 const text=await self.innerText();a.ok(text.includes('From '));await click(self,action);return id;
};
const first=await choose(1,'Link to Self');await save();
a.match(await (await expand(comet)).innerText(),/AGI\s*\+20% \(3 turns\)/);
const initial=await rows(),ck=Object.keys(initial).find(k=>k.startsWith('Skill:'+comet));a.deepEqual(initial[ck].s_buffs,[first]);await zip();
await open(comet);await advanced(self);await click(self,'Link original self Buff');const second=await choose(1,'Link to Self');await save();
await expand(comet);a.deepEqual((await rows())[ck].s_buffs,[first,second]);
await open(comet);await advanced(self);await click(self.locator('[data-effect-index="1"]'),'Move up');await save();
const reordered=await (await expand(comet)).innerText();a.ok(reordered.indexOf('Area Attack Res')>=0&&reordered.indexOf('Area Attack Res')<reordered.indexOf('AGI'));a.deepEqual((await rows())[ck].s_buffs,[second,first]);await zip();
await open(comet);await advanced(self);await click(self.locator('[data-effect-index="0"]'),'Replace');const third=await choose(1,'Replace Self link');await save();
a.match(await (await expand(comet)).innerText(),/DEF Piercing Rate/);a.deepEqual((await rows())[ck].s_buffs,[third,first]);
await open(ray);await advanced(target);await click(target.locator('[data-effect-index="1"]'),'Remove');await save();
console.log('ray',(await (await expand(ray)).innerText()).slice(0,350));
const result=await rows(),rk=Object.keys(result).find(k=>k.startsWith('Skill:'+ray));
a.deepEqual(result[rk].t_buffs,['BUFF_FF7_AERT_M_2']);a.deepEqual(result[ck].s_buffs,[third,first]);await zip();
a.deepEqual(errors,[]);console.log('PASS');
}finally{await b.close()}})();
