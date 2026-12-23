const {chromium}=require('playwright'),a=require('node:assert/strict');
const base=process.env.WORKSHOP_ORIGIN??'http://127.0.0.1:4200', templates='visions-workshop:formation-templates:v1', rosterKey='visions-workshop:matchup-map-handoff:v1', scenarioKey='visions-workshop:matchup-scenario:v1';
(async()=>{const b=await chromium.launch({headless:true,executablePath:process.env.WS_BRAVE});try{
for(const width of [390,1920]){
 const c=await b.newContext({viewport:{width,height:900},hasTouch:width===390,isMobile:width===390});
 try{const p=await c.newPage(),errors=[];p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(e.message));
 const quick=p.locator('[data-lab-quick-opponent]'),map=p.locator('[data-lab-open-map]');
 const snap=()=>p.evaluate(([r,s])=>({roster:JSON.parse(sessionStorage.getItem(r)),scenario:JSON.parse(sessionStorage.getItem(s)),templates:localStorage.getItem('visions-workshop:formation-templates:v1')}),[rosterKey,scenarioKey]);
 const board=async()=>p.waitForFunction(()=>!document.querySelector('[data-lab-open-map]').disabled);
 const save=JSON.stringify([{name:'QA saved companion',search:'?unit=UN_FF4_P_KAIN'}]);
 const placement=async()=>{const toggle=p.getByText('Formation setup and placement menus',{exact:true});if(!await p.locator('[aria-label$=" starting position"]').first().isVisible())await toggle.click();};
 const point=name=>p.getByLabel(name+' starting position',{exact:true});
 const place=async name=>{const sel=point(name);const next=await sel.evaluate(x=>[...x.options].find(o=>o.value&&!o.disabled)?.value);a.ok(next,name);await sel.selectOption(next);return next;};
 await p.goto(base+'/matchup-lab');
 await p.evaluate(([key,value])=>localStorage.setItem(key,value),[templates,save]);
 await p.reload();
 await p.getByRole('button',{name:/Formation A source/}).click();
 await p.getByRole('button',{name:'QA saved companion',exact:true}).click();
 await quick.getByRole('button',{name:'Build a team for me',exact:true}).click();
 await board(); await map.click(); await p.waitForURL(/map-browser/);
 await p.getByText('Ancient Ruins I',{exact:true}).first().click(); await placement();
 const start=await snap(); a.deepEqual(start.roster.sides.b.units.map(u=>u.name),['Agrias','Sylvie','Adelard']);
 const old={}; for(const name of ['Kain','Agrias','Sylvie','Adelard'])old[name]=await place(name);
 const returnLink=p.locator('a[href*="/matchup-lab?"][href*="from=map-scenario"]').first();
 const href=await returnLink.getAttribute('href');a.ok(href);
 await p.goto(base+href);await board();
 a.ok(await quick.isVisible());a.ok(await quick.getByRole('button',{name:'Remove Sylvie'}).isVisible());
 a.match(await p.locator('[data-lab-pinned-notice]').innerText(),/Starting tiles: 4\/4/);
 await quick.getByRole('button',{name:'Remove Sylvie'}).click();await board();
 const control=quick.locator('[data-lab-opponent]');
 await p.waitForFunction(()=>[...document.querySelector('[data-lab-opponent]').options].some(o=>o.value==='UN_LW_P_MONT'));
 await quick.getByRole('searchbox',{name:'Search add a practice unit'}).fill('Mont Leonis');
 await quick.locator('[data-lab-combat-choices] button[value="UN_LW_P_MONT"]').click();
 await board();await map.click();await p.waitForURL(/map-browser/);await placement();
 const now=await snap();a.equal(now.scenario.map,start.scenario.map);a.equal(now.scenario.mode,start.scenario.mode);
 a.equal(now.templates,save);a.deepEqual(now.scenario.pair[0],start.scenario.pair[0]);
 a.deepEqual(now.roster.sides.b.units.map(u=>[u.slot,u.id]),[[1,start.roster.sides.b.units[0].id],[2,'UN_LW_P_MONT'],[3,start.roster.sides.b.units[2].id]]);
 for(const name of ['Kain','Agrias','Adelard'])a.equal(await point(name).inputValue(),old[name],name);
 const newName=now.roster.sides.b.units.find(u=>u.slot===2).name;
 a.equal(await point(newName).inputValue(),'');
 const sim=p.getByRole('button',{name:'Simulate turns',exact:true});
 a.equal(await sim.isEnabled(),false);
 await place(newName);a.equal(await sim.isEnabled(),true);
 await sim.click();await p.waitForFunction(()=>/Tick 0|Advance/.test(document.body.innerText));
 a.deepEqual(errors,[]);
 console.log('PASS '+width+': edit middle practice slot after real Map return; keep map, 3 unchanged starts and saved companion; re-place replacement and run.');
 }finally{await c.close();}
}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1)});