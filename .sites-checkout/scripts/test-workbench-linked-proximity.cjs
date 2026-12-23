const a=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('node:fs');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
 const err=[];p.on('pageerror',e=>err.push(e.message));p.setDefaultTimeout(8500);await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2]){
  await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
  await p.route(root+'/data',async r=>{const response=await r.fetch();const j=await response.json();j.nativeLinkedProximity=JSON.parse(fs.readFileSync(process.argv[3]));await r.fulfill({response,json:j})});
 }
 const uid='UN_FF7_P_AERT',id='SK_FF7_EC_AERT_A_01B';
 const res=await p.goto(root+'?unit='+uid);const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 const scope=await p.evaluate(()=>Object.values(data.records).filter(r=>r.table==='Skill'&&proximityOptions(r).length).length);
 a.ok(scope>10,scope);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable linked distance');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last();
 const open=async()=>{await p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab'),{focusEffects:true}),id);await d.waitFor()};
 const panel=d.locator('[data-linked-distance-effects]');
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready()};
 const extract=()=>p.evaluate(id=>{
   const s='Skill:'+id,k=variants[unit.id]?.kit[s],c=copies[k],m=materializeFullFork(unit);
   if(!c||!m)return null;const action=m['Skill:'+c.iname],source=data.records[s].raw;
   return {action,source,buffs:Object.entries(m).filter(([k])=>k.includes('_PROX_'))};
 },id);
 await open();await panel.locator('summary').click();
 const select=panel.getByRole('combobox',{name:'Linked distance effect template'});
 const option=select.locator('option').filter({hasText:/Physical Proximity Res · Self.*SK_LW_NICL_M_3/}).first();
 await select.selectOption({value:await option.getAttribute('value')});await click(panel,'Add linked distance effect');
 await panel.getByRole('spinbutton',{name:'Initial reduction (%)',exact:true}).fill('7');
 await panel.getByRole('spinbutton',{name:'Maximum reduction (%)',exact:true}).fill('12');
 await panel.getByRole('spinbutton',{name:'Minimum distance (panels)',exact:true}).fill('2');
 await panel.getByRole('spinbutton',{name:'Maximum distance (panels)',exact:true}).fill('5');
 await click(d,'Review changes');
 a.match(await d.locator('[data-ability-workspace-zone="review"]').innerText(),/Physical Proximity Res 7→12% · 2–5 panels · Self/i);
 await save();const o=await extract();a.ok(o);a.equal(o.buffs.length,2);
 const buff=o.buffs.find(([k])=>k.startsWith('Buff:'))[1],rule=o.buffs.find(([k])=>k.startsWith('SkillExc:'))[1];
 a.deepEqual([buff.type1,buff.calc1,buff.val1,buff.val11,buff.id1],[364,1,7,12,rule.iname]);
 a.deepEqual([rule.reduce_dmg_dist_min,rule.reduce_dmg_dist_max],[2,5]);a.equal(o.action.s_buffs.at(-1),buff.iname);
 a.deepEqual(o.action.t_buffs,o.source.t_buffs);
 await open();const max=panel.getByRole('spinbutton',{name:'Maximum distance (panels)',exact:true});
 a.equal(await max.inputValue(),'5');await max.fill('1');await click(d,'Save to TEST');a.equal(await d.isVisible(),true);
 await click(d,'Cancel');a.deepEqual(await extract(),o);
 await open();await click(panel,'Remove linked distance effect');await save();const final=await extract();
 a.ok(!final||final.buffs.length===0);a.deepEqual(err,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],scope,'scoped linked distance recipients; owned Buff+SkillExc, exact values/link, invalid band, Cancel, remove/reload');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
