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
const expand=async id=>{const c=card(id);if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();return c};
const open=async id=>{await click(await expand(id),'Edit ability');await click(d,'Effects')};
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
 const edit=payload.new_rows.find(r=>r.copy_of===ray);
 a.deepEqual(edit,{table:'Skill',copy_of:ray,iname:ray+'1',bbrk:3});
 a.ok(!payload.new_rows.some(x=>x.table==='Buff'));console.log('ZIP',edit);await p.reload();
};

await click(await expand(ray),'Edit ability');
await click(d,'Effects');
const pick=d.locator('select[data-path*=bbrk]');
a.deepEqual(await pick.locator('option').allTextContents(),['None','All','Physical','Magic']);
a.equal(await pick.inputValue(),'0');await pick.selectOption({label:'Magic'});await save();
const live=await expand(ray);console.log((await live.innerText()).slice(0,460));
a.match(await live.innerText(),/Barrier break · Magic/);
a.match(await live.innerText(),/Immobilize/);a.match(await live.innerText(),/AP reduction/);
const original=await p.evaluate(id=>data.records['Skill:'+id].raw,ray);
a.ok(!Object.hasOwn(original,'bbrk'));a.deepEqual((await rows())['Skill:'+ray+'1'],{...original,iname:ray+'1',bbrk:3});
await click(live,'Edit ability');a.equal(await pick.inputValue(),'3');await click(d,'Cancel');
await zip();a.deepEqual(errors,[]);console.log('PASS');
}finally{await b.close()}})();
