const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const click=(x,name)=>x.getByRole('button',{name,exact:true}).click();
const rows=[
  ['UN_FF7_P_AERT',2,'SK_MA_FF7_AERT_2','BUFF_MA_FF7_AERT_2_S','val21',20,25,/own MAG \+15%\/SPR \+25\/Non-Attack/,/Water Unit Allies' Max HP \+10%\/Water Attack \+15/],
  ['UN_NIER_P_ADAM',3,'SK_MA_NIER_ADAM_3','BUFF_MA_LW_ZIZA_2_S','val21',5,6,/Own Strike Attack \+6\/Evasion Rate \+30\/Enhances Secret of Striking/,/Water Unit Allies' Max HP \+10%\/Water Attack \+15/],
  ['UN_NIER_P_EVE',3,'SK_MA_NIER_EVE_3','BUFF_MA_LW_ZIZA_2_S','val21',5,7,/Own Strike Attack \+7\/Evasion Rate \+30\/Enhances Secret of Striking/,/Earth Unit Allies' Max HP \+10%\/Earth Attack \+15/],
];
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const [uid,rank,id,buff,field,old,amount,expected,ally] of rows){
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(10000);
 const faults=[];p.on('pageerror',e=>faults.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(id=>typeof unit!=='undefined'&&unit.id===id,uid);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Master Ability renderer QA');
 await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const panel=p.locator('.unit-dossier-masteries'),card=panel.locator('[data-mastery-rank="'+rank+'"]');
 const original=await card.locator('[data-progression-description]').textContent();a.match(original,ally);
 a.doesNotMatch(original,expected);
 if(await card.getAttribute('open')===null)await card.locator('summary').click();
 await click(card,'Open Master Ability '+rank+' in TEST editor');
 const d=p.locator('dialog[open]').last();await click(d,'Effects');
 const input=d.locator('[data-effect-record="Buff:'+buff+'"] [data-effect-value="'+field+'"]');
 a.equal(await input.inputValue(),String(old));
 await input.fill(String(amount));
 const generated=d.locator('[data-automatic-ability-description]');
 a.match(await generated.textContent(),expected);
 a.match(await generated.textContent(),ally);
 await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());
 await p.reload();await ready();
 await p.locator('#kit').getByRole('button',{name:'TEST kit',exact:true}).click();
 const got=await card.locator('[data-progression-description]').textContent();
 a.match(got,expected);a.match(got,ally);
 const facts=await card.locator('[aria-label="Effective Master Ability stats"]').innerText();
 a.match(facts,new RegExp(String(amount)));
 if(rank===3)a.ok(facts.indexOf('Strike Attack')<facts.indexOf('Evasion Rate'));
 const wired=await p.evaluate(({id,buff,field})=>{
   const k=variants[unit.id].kit['Skill:'+id],m=materializeFullFork(unit),s=m['Skill:'+copies[k].iname];
   const link=s?.s_buffs.find(x=>m['Buff:'+x]&&x!==buff);
   return {id:s?.iname,link,value:link&&m['Buff:'+link][field],source:data.records['Buff:'+buff].raw[field],unit:m['Unit:'+copies[variants[unit.id].key].iname].mstskl};
 },{id,buff,field});
 a.equal(wired.value,amount);a.equal(wired.source,old);a.equal(wired.unit[rank-1],wired.id);
 await p.locator('#kit').getByRole('button',{name:'Original kit',exact:true}).click();
 a.equal(await card.locator('[data-progression-description]').textContent(),original);
 a.deepEqual(faults,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],uid,'Master Ability',rank,'English order, pending and saved values, exact unit rank ownership, unchanged native copy');
 await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
