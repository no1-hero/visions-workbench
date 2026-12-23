
const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
const heal='SK_LB_FF7_AERT',ray='SK_FF7_EC_AERT_C_01B',reraise='SK_FF7_EC_AERT_A_01B';
const click=(x,name)=>x.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(12000);
const err=[],exp=[];p.on('pageerror',e=>{err.push(e.message);console.log(e.stack)});await p.route(/review-zip|download/i,r=>{exp.push(r.request().url());return r.abort()});
if(process.env.WB_EDITOR_CANDIDATE)await p.route(root+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_EDITOR_CANDIDATE),contentType:'application/javascript'}));
const rev=(await p.goto(root+'?unit='+uid)).headers()['x-workshop-local-revision'];
await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable ability editor QA');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.locator('dialog[open]').last();
async function card(id,tab){
 await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:new RegExp('^'+tab)}).click();const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
 if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();return c;
}
async function open(id,tab,section){await click(await card(id,tab),'Edit ability');await click(d,section);}
async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);}
const read=id=>p.evaluate(id=>{const key='Skill:'+id,base=data.records[key].raw,c=copies[variants[unit.id]?.kit[key]];return {base,next:c&&materializeFullFork(unit)['Skill:'+c.iname]};},id);
await open(heal,'Active Abilities','Effects');
await d.getByText('Related native healing abilities',{exact:true}).click();
await d.getByText(/same 310% MAG heal/).waitFor();
await d.getByText(/physical and magic barrier/).waitFor();
await click(d,'Use Fleeting Summer Memories targeting only');await click(d,'Targeting');
await d.getByRole('region',{name:'Live targeting preview'}).getByText(/diamond, 2-tile radius/i).waitFor();
await save();let x=await read(heal);
a.deepEqual(x.next,{...x.base,iname:x.next.iname,eff_s:1,eff_l:2});
await open(heal,'Active Abilities','Effects');await d.getByText('Related native healing abilities',{exact:true}).click();await click(d,'Use Make a Wish targeting only');
await click(d,'Targeting');await d.getByRole('region',{name:'Live targeting preview'}).locator('dd').getByText(/3 tiles/).waitFor();await save();x=await read(heal);a.deepEqual(x.next,{...x.base,iname:x.next.iname,range_l:3,eff_s:1,eff_l:2});a.equal(x.next.barrier,undefined);
await open(ray,'Active Abilities','Targeting');await d.getByText('Additional targeting fields',{exact:true}).click();
for(const [label,value] of [['Additional area shape','2'],['Additional area radius','1'],['Additional area height','1']])await d.getByRole('spinbutton',{name:label,exact:true}).fill(value);
await save();x=await read(ray);a.deepEqual(x.next,{...x.base,iname:x.next.iname,eff_s:2,eff_l:1,eff_h:1});
await open(reraise,'Buffs','Effects');
const copies=d.getByRole('region',{name:'Copy effects between caster and targets'});await copies.getByRole('button',{name:'Copy to caster: Reraise',exact:true}).click();await copies.getByRole('button',{name:'Copy to caster: CT Up after Reraise',exact:true}).click();await save();
const c=await card(reraise,'Buffs');const effect=c.getByRole('region',{name:'Ability effects'}).first();
await effect.getByText('On resolve',{exact:true}).first().waitFor();await effect.getByText('After reviving with Reraise',{exact:true}).first().waitFor();
a.doesNotMatch(await effect.innerText(),/\bOn hit\b/i);
const compound=await p.evaluate(()=>{const r={timing:2,type1:104,calc1:11,type2:515,calc2:30};return [dossierTestEffectTiming({type:1},null,r,1),dossierTestEffectTiming({type:1},null,r,2),dossierTestEffectTiming({type:1},100,r,1)]});a.deepEqual(compound,['On resolve','After revival','On hit']);a.deepEqual(err,[]);a.deepEqual(exp,[]);
console.log('PASS',rev,'native Healing Wind geometry references preserve effects, missing Ray area controls save, and edited Reraise+ has separate resolution and post-revival cues.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
