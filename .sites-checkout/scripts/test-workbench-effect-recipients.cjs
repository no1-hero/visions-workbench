const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT',skill='SK_FF7_EC_AERT_A_01B',donor='BUFF_NIER_N2TA_M_2';
const click=(p,name)=>p.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 const p=await b.newPage({viewport:{width:1600,height:1000},acceptDownloads:false});p.setDefaultTimeout(7000);
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.route(/review-zip|download/i,r=>{errors.push(r.request().url());return r.abort()});
 const card=async()=>{
 const nav=p.getByRole('group',{name:'Unit dossier categories'});if(!await nav.isVisible())await p.locator('#kitTab').click();await nav.getByRole('button',{name:/^Buffs/}).click();
 const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+skill+'"]').first();
 if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();return c};
 for(const [label,self,target] of [['Caster only',true,false],['Selected target (can be caster if self-targeted)',false,true],['Caster and selected target (can be caster if self-targeted)',true,true]]){
 const response=await p.goto(root+'?unit='+uid);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable recipient '+label);
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
 const c=await card(),d=p.getByRole('dialog');
 const original=await p.evaluate(({skill,donor})=>[data.records['Skill:'+skill].raw,data.records['Buff:'+donor].raw],{skill,donor});
 await click(c,'Edit ability');await click(d,'Effects');
 const picker=d.getByRole('region',{name:'Add an effect by recipient'});
 await picker.getByRole('searchbox').fill('A120: Repair');
 const select=picker.getByLabel('Effect to link',{exact:true});
 a.equal(await select.inputValue(),donor);
 a.match(await picker.innerText(),/30% of max HP/);
 await picker.getByLabel('Effect recipient',{exact:true}).selectOption({label});
 a.match(await picker.innerText(),/whether the effect applies twice is unverified/);await click(picker,'Add linked effect');await click(d,'Save to TEST');
 if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 await p.reload();const current=await card();
 const actual=await p.evaluate(({skill,donor})=>{
 const k=variants[unit.id].kit['Skill:'+skill],id=copies[k].iname;
 return [data.records['Skill:'+skill].raw,data.records['Buff:'+donor].raw,materializeFullFork(unit)['Skill:'+id],id];
 },{skill,donor});
 a.deepEqual(actual.slice(0,2),original);
 const expected={...original[0],iname:actual[3]};
 if(self)expected.s_buffs=[donor];if(target)expected.t_buffs=[...original[0].t_buffs,donor];
 a.deepEqual(actual[2],expected);
 const text=await current.getByRole('region',{name:'Ability effects',exact:true}).innerText();
 a.equal((text.match(/30% of max HP/g)||[]).length,Number(self)+Number(target),text.slice(0,650));
 await click(current,'Edit ability');await click(d,'Effects');
 for(const [lane,show] of [['s_buffs',self],['t_buffs',target]]){
 const list=d.locator('[data-effect-lane="'+lane+'"] > ul');
 a.equal(await list.getByText(/30% of max HP/).count(),Number(show));
 }
 await click(d,'Cancel');await p.locator('#reviewTab').click();
 a.match(await p.locator('#review').innerText(),/30% of max HP/);
 console.log('PASS',response.headers()['x-workshop-local-revision'],label,actual[3]);
 }
 a.deepEqual(errors,[]);
}finally{await b.close()}})();
