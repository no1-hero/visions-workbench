const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',uid='UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{for(const width of [1440,390]){
 const p=await b.newPage({viewport:{width,height:920},acceptDownloads:false}),err=[];p.setDefaultTimeout(18000);p.on('pageerror',e=>err.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());await p.goto(root+'?unit='+uid);await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
 const independent=await p.evaluate(()=>{const types=new Set(skillSetBoardRows(data.records['UnitAbilityBoard:'+unit.id]).map(({slot})=>slot.slot+'|'+slot.type));return {revision:data.revision,local:Object.entries(data.records).filter(([k,r])=>r.table==='Skill'&&types.has(r.raw.slot+'|'+r.raw.type)&&eligibleForeignAbility(unit,k)).map(([k,r])=>({id:r.id,groups:[...abilityTemplateGoals(r)]}))}});
 const list=await(await fetch(root+'/board-actions?'+new URLSearchParams({unit:uid,revision:independent.revision}))).json();a.ok(list.rows.length>3000);const expected=new Map(list.rows.map(r=>[r.id,r.groups]));for(const r of independent.local)expected.set(r.id,r.groups);
 const before=await p.evaluate(()=>testTargetState());await p.getByRole('button',{name:'Record editor',exact:true}).click();await p.getByRole('button',{name:'Import from another kit',exact:true}).click();
 const d=p.getByRole('dialog'),search=d.getByRole('searchbox'),count=d.getByRole('status'),selected=d.locator('[data-cross-ability-template]');await count.getByText(/Pick a goal or search/).waitFor();
 const choose=id=>d.locator('[data-template-goal="'+id+'"]').click(),listed=id=>d.locator('[data-cross-ability-template="Skill:'+id+'"]');
 for(const [goal,id,yes]of [['cleanse','SK_LW_MNK_M_2',true],['cleanse','SK_FF7_CLUD_M_1',false],['protect','SK_NIER_N2TB_S_2',true],['protect','SK_LW_PLD_M_4_SUB',false],['control','SK_LW_THI_M_2',true],['all','SK_ADSN_ADSN_M_1',true]]){
  await choose(goal);await search.fill(id); if(yes)await listed(id).waitFor();else a.equal(await listed(id).count(),0);
 }
 await search.fill('');const ids=[...expected.keys()];await choose('all');a.equal(Number((await count.innerText()).match(/^\d+/)[0]),ids.length);
 if(width===1440){const seen=new Set();while(true){for(const k of await selected.evaluateAll(es=>es.map(x=>x.dataset.crossAbilityTemplate.slice(6)))){a(!seen.has(k));seen.add(k);}const next=d.getByRole('button',{name:'More templates',exact:true});if(!(await next.count()))break;await next.click()}a.deepEqual([...seen].sort(),ids.sort());}
 await choose('counter');const counter=ids.filter(id=>expected.get(id).includes('counter'));if(counter.length)a.equal(Number((await count.innerText()).match(/^\d+/)[0]),counter.length);else a.match(await count.innerText(),/None of the eligible/);
 await choose('all');await search.fill('Sorcerous Shuffle');await listed('SK_ADSN_ADSN_M_1').waitFor();a.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));a.deepEqual(err,[]);
 await d.getByRole('button',{name:'Cancel',exact:true}).click();a.deepEqual(await p.evaluate(()=>testTargetState()),before);
 console.log('PASS',width+'px',ids.length,'unique compatible actions; exact goals, source-specific search and cancellation, counter matches',counter.length);await p.close();
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
