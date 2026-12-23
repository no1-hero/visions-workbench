const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',aerith='UN_FF7_P_AERT',heal='SK_LB_FF7_AERT',tifa='UN_FF7_P_TIFA',omni='SK_FF7_TIFA_M_2_B';
const cases={
 '739efab5b6bf22791f7a':{eff_s:100,eff_h:99},
 'd511e75f75c42f63f897':{range_s:100,range_h:99,eff_s:1,eff_l:2,eff_h:99},
 'a7b6411387a7c02961bf':{range_s:100,range_h:99,eff_s:0,eff_l:1,eff_h:99},
 '5da7cf8fcdf70275e639':{range_s:100,range_h:99},
 '51e4ef11893d183a37ee':{eff_s:90}
};
const fields=['range_s','range_l','range_m','range_h','range_w','eff_s','eff_l','eff_h','eff_w'];
const click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const d=await(await fetch(root+'/data')).json();a.equal(d.targetingTemplates.length,293);
let grids=0;const noGrid=[];
for(let i=0;i<293;i+=10)await Promise.all(d.targetingTemplates.slice(i,i+10).map(async t=>{
 const res=await fetch(root+'/ability-detail?'+new URLSearchParams({unit:aerith,id:heal,revision:d.revision,targetingTemplate:t.id}));a.equal(res.status,200);
 const body=await res.json();for(const k of fields)a.equal(body.tuple[k],t.geometry[k]??null,k);
 if(body.aim.includes('ability-tile-grid'))grids++;
 else {a(cases[t.id]);a.deepEqual(t.geometry,cases[t.id]);a.match(body.aim,/No verified tile diagram/);noGrid.push(t.id);}
}));
a.equal(grids,288);a.deepEqual(noGrid.sort(),Object.keys(cases).sort());
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
await p.goto(root+'?unit='+aerith);await ready();
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable geometry QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
const dlg=p.locator('dialog[open]').last(),groups=p.getByRole('group',{name:'Unit dossier categories'});
const open=async(id)=>{await p.locator('#kitTab').click();await groups.getByRole('button',{name:/^Active Abilities/}).click();const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();await click(card,'Edit ability');await click(dlg,'Targeting');};
await open(heal);
const before=await p.evaluate(()=>testTargetState());
await dlg.getByText('Launcher targeting templates',{exact:true}).click();
const query=dlg.getByRole('searchbox',{name:'Find a targeting template'});
const live=dlg.getByRole('region',{name:'Live targeting preview'});
for(const id of Object.keys(cases)){
 const t=d.targetingTemplates.find(x=>x.id===id);
 await query.fill(t.witnesses[0][0]);const option=dlg.locator('[data-targeting-template="'+id+'"]');
 await option.waitFor();await option.click();
 await live.getByText('No verified tile diagram for this pattern and radius.',{exact:true}).waitFor();
 a.equal(await live.locator('.ability-tile-grid').count(),0);
 console.log('PASS real fallback picker',id);
}
a.equal(await p.evaluate(()=>testTargetState()),before);await click(dlg,'Cancel');a.equal(await p.evaluate(()=>testTargetState()),before);
await p.goto(root+'?unit='+tifa);await ready();
// Native choice evidence: shape 2 is seen at radius 1, shape 11 is not. Never claim game behavior from preview.
await open(omni);
const shape=dlg.locator('select[data-path=\'["range_s"]\']:visible'),radius=dlg.locator('input[data-path=\'["range_l"]\']:visible');
console.log('Omnistrike controls',await shape.count(),await radius.count(),await shape.locator('option').allTextContents());
a.equal(await radius.inputValue(),'1');await shape.selectOption('2');
await live.getByText(/cross with side strips|square|2 tiles|1 tile/i).first().waitFor();
let witness=await p.evaluate(id=>{const r=data.records['Skill:'+id],f=r.fields.find(x=>x.path[0]==='range_s');return [exactDeliveryGeometrySeen(r,f,2,x=>x.before),exactDeliveryGeometrySeen(r,f,11,x=>x.before),f.byRadius['1']];},omni);a.deepEqual(witness,[true,false,[0,2,10]]);
a.equal(await radius.inputValue(),'1');
await click(dlg,'Save to TEST');if(await dlg.isVisible())throw Error(await dlg.locator('.test-edit-feedback').innerText());await p.reload();await ready();
const result=await p.evaluate(id=>{const k='Skill:'+id,r=data.records[k].raw,c=copies[variants[unit.id]?.kit[k]],next=materializeFullFork(unit)['Skill:'+c?.iname];return [r,next];},omni);
a.deepEqual({...result[1],iname:result[0].iname,range_s:result[0].range_s},result[0]);a.equal(result[1].range_s,2);a.equal(result[1].range_l,1);
await open(omni);await shape.selectOption('11');await live.getByText(/No exact match in this ability.s delivery family/i).waitFor();a.equal(await radius.inputValue(),'1');await click(dlg,'Cancel');a.deepEqual(errors,[]);
console.log('PASS Build 12: 293 exact tuples, 288 grids, five real fallback choices with no invented geometry; Omnistrike native shape 2 radius 1 saves, shape 11 radius 1 is explicitly unverified and Cancel preserves shape 2.');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
