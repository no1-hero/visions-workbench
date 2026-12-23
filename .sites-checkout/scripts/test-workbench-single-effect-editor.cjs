const {chromium}=require('playwright'),a=require('node:assert/strict');
const origin=process.env.WORKBENCH_TEST_ORIGIN||'http://127.0.0.1:4200';
const root=origin+'/_offline/wotv-record-workbench', uid='UN_FF7_P_AERT';
const click=(host,name)=>host.getByRole('button',{name,exact:true}).click();
(async()=>{
 let rev;
 for(let i=0;i<90;i++){
  const s=await fetch(origin+'/_offline/status').then(r=>r.json());
  if(s.build==='failed')throw Error('Build failed');
  const app=await fetch(root+'/app.js',{cache:'no-store'});
  if(s.build==='ready'&&(await app.text()).includes('An upgrade needs its own activation route')){rev=app.headers.get('x-workshop-local-revision');break;}
  await new Promise(r=>setTimeout(r,1600));
 }
 a.ok(rev,'candidate not ready');
 const b=await chromium.launch({executablePath:process.env.WORKBENCH_CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{
  const p=await b.newPage({viewport:{width:1920,height:925},acceptDownloads:false});p.setDefaultTimeout(14000);
  const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route(/\/(review-zip|download(?:\/|$))/i,r=>{exports.push(r.request().url());return r.abort()});
  await p.goto(root+'?unit='+uid);
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable screenshot editor regression');
  await Promise.all([p.waitForURL(/\bpack=/),click(p,'Start edit pack')]);
  const d=p.locator('dialog[open]').last(),menu=p.getByRole('group',{name:'Unit dossier categories'});
  const open=async id=>{
   await menu.getByRole('button',{name:/^Active Abilities/}).click();
   const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
   if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
   await click(c,'Edit ability');await click(d,'Effects');
  };
  await open('SK_LB_FF7_AERT');
  const target=d.locator('[data-effect-lane="t_buffs"]');
  a.equal(await target.getByRole('combobox').count(),0);
  a.equal(await target.getByRole('button',{name:/^Add target effect$/i}).count(),0);
  a.match(await target.innerText(),/retains its original heal and DEF/);
  const summary=d.getByText('Copy a template or link an upgrade',{exact:true});await summary.click();
  a.equal(await d.getByRole('button',{name:'Add target effect',exact:true}).count(),1);
  await click(d,'Add upgrade');
  // The shared effect search remains available. No additional upgrade picker should open.
  a.deepEqual(await d.getByRole('searchbox').evaluateAll(xs=>xs.map(x=>x.getAttribute('aria-label'))),['Find an effect to link']);
  await click(d,'Open Target effects');
  await d.getByRole('button',{name:'Add Aerith TEST Shell (3 turns)',exact:true}).waitFor();
  await d.getByRole('button',{name:'Add 50% magic barrier (2 hits)',exact:true}).waitFor();
  await d.evaluate(x=>x.scrollTop=x.scrollHeight);
  a.equal(await d.getByRole('button',{name:'Cancel',exact:true}).evaluate(x=>{
    const r=x.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===x;
  }),true,'scrolled editor toolbar must not cover Cancel');
  await click(d,'Add Aerith TEST Shell (3 turns)');await click(d,'Add 50% magic barrier (2 hits)');
  await click(d,'Save to TEST');await d.waitFor({state:'hidden'});
  await p.reload();
  await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records);
  const state=await p.evaluate(()=>{
   const k=variants[unit.id].kit['Skill:SK_LB_FF7_AERT'],x=copies[k];
   const s=materializeFullFork(unit)['Skill:'+x.iname];
   return {links:s.t_buffs,barrier:s.barrier,original:data.records['Skill:SK_LB_FF7_AERT'].raw.t_buffs};
  });
  a.deepEqual(state.original,['BUFF_LB_FF7_AERT_1','BUFF_LB_FF7_AERT_2']);
  a.deepEqual(state.links,[...state.original,'BUFF_LB_FF7_AERT_21']);
  a.deepEqual([state.barrier.tar,state.barrier.ecut,state.barrier.val],[3,50,2]);
  console.log('PASS screenshot workflow: one Target picker, no direct dropdown on Healing Wind, upgrade redirects, Cancel unobscured, original links retained after reload');
  if(!await menu.isVisible())await p.locator('#kitTab').click();
  const nav=p.getByRole('navigation',{name:'Kit editor sections'});await click(nav,'Abilities');
  const entry=p.locator('[data-kit-record="Skill:SK_LW_TIM_M_3"]').first();await entry.click();
  await click(p.locator('#kitDetail'),'Edit ability');await click(d,'Effects');
  const self=d.locator('[data-effect-lane="s_buffs"]'),adv=self.locator('.effect-native-lane-tools');
  await adv.locator('summary').click();
  await click(adv,'Link original self Buff');
  const search=adv.getByRole('searchbox',{name:'Search direct self source links'});
  await search.fill('not-a-real-source-zzzz');
  await adv.getByText('No direct links match this search.',{exact:true}).waitFor();
  a.equal(await adv.locator('[data-direct-buff]').count(),0);
  await search.fill('AGI');const direct=adv.locator('[data-direct-buff]').first();
  const id=await direct.getAttribute('data-direct-buff');a.ok(id);
  await direct.click();await click(adv,'Link to Self');
  await click(d,'Save to TEST');await d.waitFor({state:'hidden'});await p.reload();
  await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records);
  const exact=await p.evaluate(()=>{
   const base='Skill:SK_LW_TIM_M_3';
   const owned=Object.values(copies).filter(c=>c.unit===unit.id&&c.source===base);
   const material=materializeFullFork(unit);
   const active=owned.filter(x=>material?.['Skill:'+x.iname]);
   return [data.records[base].raw.s_buffs,active.map(x=>material['Skill:'+x.iname].s_buffs)];
  });
  a.deepEqual(exact[0]||[],[]);a.deepEqual(exact[1],[[id]]);a.deepEqual(errors,[]);a.deepEqual(exports,[]);
  console.log('PASS advanced searchable direct link stays distinct and preserves stock; build '+rev);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
