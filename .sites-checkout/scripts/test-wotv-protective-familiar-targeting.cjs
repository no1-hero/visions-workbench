const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',unit='UN_FF7_P_AERT',id='SK_FF7_AERT_M_3',ray='SK_FF7_EC_AERT_C_01B';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [1440,390]){
 const p=await b.newPage({viewport:{width,height:940}}),errors=[];p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
 await p.goto(root+'?unit='+unit);
 const start=await p.evaluate(()=>testTargetState());
 const cats=p.getByRole('group',{name:'Unit dossier categories'});
 if(!(await p.locator('[data-dossier-skill="'+id+'"]').isVisible()))await cats.getByRole('button',{name:/^Buffs/}).click();
 const card=p.locator('[data-dossier-skill="'+id+'"]');await card.locator(':scope > summary').click();
 await card.locator('[data-state="ready"]').waitFor({state:'attached'});
 const get=async scope=>{
   const pane=scope.locator('.dossier-archive-aim');await pane.locator('h4').waitFor();
   return pane.locator('.unit-fields div').filter({hasNotText:/^(TP Cost|AP Cost|Uses)/}).evaluateAll(xs=>xs.map(x=>[x.querySelector('dt').textContent,x.querySelector('dd').textContent]));};
 const facts=await get(card);
 a.deepEqual(facts,[['Range','Self (caster-centered)'],['Target Area','Allies around the caster'],['Area size','1 tile from the center'],['Area pattern','Square'],['Area Height','1']]);
 const grid=async scope=>scope.locator('.ability-tile-grid span').evaluateAll(cells=>cells.flatMap((e,i)=>e.className==='tile-effect'||e.className==='tile-caster'?[[i%13-6,Math.floor(i/13)-6,e.className]]:[]));
 const adjacent=[-1,0,1].flatMap(y=>[-1,0,1].map(x=>[x,y,x||y?'tile-effect':'tile-caster']));
 a.deepEqual(await grid(card),adjacent);
 await cats.getByRole('button',{name:'Record editor',exact:true}).click();
 const s=p.getByRole('searchbox',{name:'Find a record'}),panel=p.getByRole('region',{name:'Selected record editor'});
 await s.fill(id);await p.locator('[data-record-desk-key="Skill:'+id+'"]').click();
 a.deepEqual(await get(panel),facts);a.deepEqual(await grid(panel),adjacent);
 await s.fill(ray);await p.locator('[data-record-desk-key="Skill:'+ray+'"]').click();
 const spatial=await get(panel);a(spatial.some(([k,v])=>k==='Range'&&v==='4 tiles (plus)'));a(await panel.locator('.ability-tile-grid').count());
 a.equal(await p.evaluate(()=>testTargetState()),start);a.deepEqual(errors,[]);
 console.log(width+'px: Protective Familiar card/Record editor agree, exact caster-centered square grid; Ray retains verified grid; no draft writes');await p.close();
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
