const a=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',click=(h,n)=>h.getByRole('button',{name:n,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:1440,height:920},acceptDownloads:false});p.setDefaultTimeout(9000);const errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const uid='UN_FF7_P_AERT',id='SK_LB_FF7_AERT',res=await p.goto(root+'?unit='+uid);
 const ready=()=>p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);await ready();
 await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable Maiden geometry');await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);await ready();
 const d=p.locator('dialog[open]').last();
 const open=async()=>{await p.evaluate(id=>popupTestEditor('Skill:'+id,document.querySelector('#kitTab')),id);await click(d,'Targeting');await d.getByText('Launcher targeting templates',{exact:true}).click();};
 await open();
 await d.getByRole('searchbox',{name:'Find a targeting template'}).fill('Fate of an Inherited Life');
 const selection=d.locator('[data-targeting-template="272a10ca08ce135d020f"]');await selection.waitFor();
 a.match(await selection.innerText(),/geometry only/i);
 await selection.click();
 const live=d.getByRole('region',{name:'Live targeting preview'});
 await live.getByText(/four diagonal corner panels/i).waitFor();
 const grid=live.locator('.ability-tile-grid');
 const footprint=await grid.evaluate(g=>{
   const n=Number(g.dataset.gridRadius),w=2*n+1;
   return [...g.children].flatMap((c,i)=>c.classList.contains('tile-effect')?[[i%w-n,Math.floor(i/w)-n]]:[]);
 });
 a.equal(footprint.length,13);
 const expected=[];for(let dy=-2;dy<=2;dy++)for(let x=-2;x<=2;x++)if(Math.max(Math.abs(x),Math.abs(dy))<=1||Math.abs(x)===2&&Math.abs(dy)===2)expected.push([x,dy-3]);
 a.deepEqual(footprint,expected);
 await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();await ready();
 const raw=await p.evaluate(id=>{
   const k='Skill:'+id,c=copies[variants[unit.id]?.kit[k]],m=materializeFullFork(unit);
   return {origin:data.records[k].raw,after:m?.['Skill:'+c?.iname]};
 },id);
 a.deepEqual(['range_s','range_l','range_h','eff_s','eff_l','eff_h'].map(k=>raw.after[k]),[1,3,1,6,2,1]);
 for(const key of ['target','selfsel','t_buffs','s_buffs','cost_ap','cost_mp'])a.deepEqual(raw.after[key],raw.origin[key],key);
 a.deepEqual(errors,[]);
 console.log('PASS',res.headers()['x-workshop-local-revision'],'Fate of an Inherited Life found across targeting contexts, exact 13 tiles, saved geometry only');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
