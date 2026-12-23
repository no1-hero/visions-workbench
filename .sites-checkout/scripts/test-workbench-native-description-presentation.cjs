const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',ray='SK_FF7_EC_AERT_C_01B',donor='Buff:BUFF_CLT_FF7_AERT_1';
const click=(x,name)=>x.getByRole('button',{name,exact:true}).click();
(async()=>{ const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(11000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const res=await p.goto(root+'?unit=UN_FF7_P_AERT');
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&unit?.id);
 await ready();
 const early=await p.evaluate(ray=>{
   const base=data.records['Skill:'+ray],wording=exactRecordText(base,'Expr'),
     native=id=>workbenchDescriptionBuff(id),old=base.raw.t_buffs.map(id=>({id,raw:native(id)}));
   const after={type1:310,calc1:1,turn:3,timing:2,chktgt:0,chktiming:1,val1:-10,val11:-30};
   const pre={...after,timing:1};
   const build=rows=>workbenchAbilityDescription(base.raw,native,{baseline:base.raw,wording,pendingEffects:{t_buffs:rows}});
   return {
     casing:(()=>{
       const a=data.records['Skill:SK_FF7_BART_S_1'],wording=exactRecordText(a,'Expr'),
         raw=workbenchDescriptionBuff(a.raw.t_buffs[0]);
       return workbenchAbilityDescription(a.raw,native,{baseline:a.raw,wording,pendingEffects:{t_buffs:[{id:raw.iname,raw:{...raw,turn:4}}]}});
     })(),
     breaker:workbenchAbilityDescription({...base.raw,bbrk:3,ctbreak:1},native,{baseline:base.raw,wording}),
     old:build(old),post:build([...old,{id:'QA_after',raw:after}]),
     pre:build([...old,{id:'QA_before',raw:pre}]),
     both:build([...old,{id:'QA_before',raw:pre},{id:'QA_after',raw:{...after,type1:311,turn:4}}]),
     amended:build(old.map(r=>r.raw.type1===99?{...r,raw:{...r.raw,turn:4}}:r)),
     removed:build(old.filter(r=>r.raw.type1!==99)),
     moved:build([...old].reverse()),
     negative:build([...old,{id:'QA_while',raw:{...after,conds:[123]}}])
   };
 },ray);
 a.match(early.casing,/target & lowers ATK for 4 turns\.$/);
 a.doesNotMatch(early.casing,/target & Lowers/);
 a.match(early.breaker,/^Destroys any barrier that reduces Magic Dmg on .*?, then deals Dmg .*& cancels Ability Activation\.$/);
 a.match(early.post,/Immobilize for 3 turns & lowers Unit Attack Res for 3 turns\.$/);
 a.match(early.pre,/^Lowers target's Unit Attack Res for 3 turns, then deals Dmg/);
 a.match(early.both,/^Lowers target's Unit Attack Res for 3 turns, then deals Dmg .*Immobilize for 3 turns & lowers Area Attack Res for 4 turns/);
 a.match(early.amended,/Immobilize for 4 turns\.$/);a.equal((early.amended.match(/Immobilize/g)||[]).length,1);
 a.doesNotMatch(early.removed,/Immobilize/);a.match(early.removed,/reduces AP\.$/);
 a.equal(early.moved,early.old);a.equal(early.negative,early.old);
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable game prose QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last(),s=d.getByRole('region',{name:'Custom effects'});
 const desc=x=>x.locator('[data-automatic-ability-description]').first();
 const card=async()=>{
   await p.locator('#kitTab').click();await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
   const row=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+ray+'"]').first();
   if(await row.getAttribute('open')===null)await row.locator(':scope > summary').click();
   return row;
 };
 const edit=async()=>{await click(await card(),'Edit ability');await click(d,'Effects');await d.getByText('Add effect or link a template',{exact:true}).click();};
 const save=async()=>{await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await ready();};
 const select=async()=>{await p.locator('#kit').getByRole('button',{name:'TEST kit',exact:true}).click();};
 const phrase=/Immobilize for 3 turns & lowers Unit Attack Res for 3 turns\.$/;
 await edit();await click(s,'Add custom effect');await s.getByLabel('Custom effect type').selectOption(donor);
 const strength=s.getByRole('spinbutton',{name:'Max-rank strength',exact:true});
 a.ok(Number(await strength.getAttribute('min'))<=-30);
 await strength.fill('-30');await s.getByRole('spinbutton',{name:'Initial strength',exact:true}).fill('-20');
 await click(s,'Queue custom effect');a.match(await desc(d).innerText(),phrase);
 const spikes=d.locator('select[data-path*=csbrk]');
 const magic=d.locator('select[data-path*=bbrk]');
 await spikes.selectOption({label:'On'});
 a.match(await desc(d).innerText(),/^Destroys Magic Spikes on target, then deals/i);
 await magic.selectOption({label:'Magic'});
 const grouped=/^Destroys any barrier that reduces Magic Dmg \/ Magic Spikes on target, then deals/;
 a.match(await desc(d).innerText(),grouped);
 await save();await select();
 let row=await card();const expected=await desc(row).innerText();a.match(expected,phrase);
 a.doesNotMatch(expected,/-30|25%|On hit|Cast range/);
 a.match(expected,grouped);
 const effectRows=row.getByRole('region',{name:'Ability effects',exact:true});
 a.match(await effectRows.innerText(),/Unit Attack Res[\s\S]*30/i);
 a.equal(await effectRows.locator('.ability-archive-effect-group').count(),1);
 a.equal(await effectRows.locator('li').count(),3);
 await edit();const owned=s.locator('[data-custom-effect]');
 await owned.getByRole('spinbutton',{name:'Duration (turns)',exact:true}).fill('4');
 a.match(await desc(d).innerText(),/lowers Unit Attack Res for 4 turns\.$/);await click(d,'Cancel');
 a.equal(await desc(await card()).innerText(),expected);
 await edit();await click(owned,'Remove custom effect');
 await d.locator('select[data-path*=csbrk]').selectOption({label:'Off'});
 a.match(await desc(d).innerText(),/^Destroys any barrier that reduces Magic Dmg on target, then deals/);
 a.doesNotMatch(await desc(d).innerText(),/Magic Spikes/);
 await d.locator('select[data-path*=bbrk]').selectOption({label:'None'});
 a.equal(await desc(d).innerText(),early.old);
 await save();await select();row=await card();a.match(await row.innerText(),/Deals Dmg \(M\).*Immobilize for 3 turns/i);
 a.doesNotMatch(await row.innerText(),/Unit Attack Res[\s\S]*30/i);
 a.deepEqual(errors,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],'Ray pending, save/reload, Cancel, remove; before/after witnesses, no duplicated clauses or mechanical readouts');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
