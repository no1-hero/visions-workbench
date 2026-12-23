
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',id='AF_LW_KAT_018_5',twoB='UN_NIER_P_N2TB',seph='UN_FF7_P_SPRT';
const ctx=process.env.WB_ELEMENT_CANDIDATE?vm.createContext({Request,Response,URL}):null;
if(ctx)vm.runInContext(fs.readFileSync(process.env.WB_ELEMENT_CANDIDATE,'utf8'),ctx);
const table=name=>JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam',name+'.json'),'utf8').replace(/^\uFEFF/,'')).items;
const at=(rows,n)=>rows.find(r=>r.iname===n);
(async()=>{
 const api=ctx?await ctx.wotvRecordWorkbenchPrototype(new URL(root+'/data'),new Request(root+'/data')):await fetch(root+'/data');
 const data=await api.json(),gear=data.formationEquipment;
 const item=at(table('Artifact'),id),cond=at(table('ArtifactPassivesCondition'),item.passives_condition[0]),units=table('Unit');
 assert.deepEqual(Object.keys(cond).sort(),['elem','iname']);assert.deepEqual(cond.elem,[1,3]);
 assert(cond.elem.includes(at(units,twoB).elem[0]));assert(!cond.elem.includes(at(units,seph).elem[0]));
 assert(gear[id].eligible[twoB]);assert(gear[id].eligible[seph]);assert.deepEqual(gear[id].grants[0].elementCondition,{id:cond.iname,allowed:cond.elem});
 assert.equal(data.revision,'bf7c65cf9016cc5b8be64a70c06fd1b237b641e5b418bb4eec3a4eb352bc5a17');
 let matches=0,unknown=0;
 for(const row of Object.values(gear))for(const grant of row.grants||[]){if(grant.elementCondition)matches++;else if(grant.restriction)unknown++;}
 assert.equal(matches,65);assert.equal(unknown,790);
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [860,1440]){
  const p=await b.newPage({viewport:{width,height:920}}),errors=[],writes=[];
  p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',request=>{if(request.url().startsWith(root)&&request.method()!=='GET')writes.push(request.method());});
  if(ctx)await p.route(root+'**',async route=>{
    const u=new URL(route.request().url()),resp=await ctx.wotvRecordWorkbenchPrototype(u,new Request(u,{method:route.request().method()}));
    await route.fulfill({status:resp.status,headers:Object.fromEntries(resp.headers),body:await resp.text()});
  });
  for(const [u,wanted,label] of [[twoB,'applies','2B'],[seph,'nonmatch','Sephiroth']]){
   await p.goto(root+'?unit='+u);
   const nav=p.getByRole('navigation',{name:'Kit editor sections'});
   await nav.getByRole('button',{name:'Equipment',exact:true}).click();
   const snap=()=>p.evaluate(()=>JSON.stringify({...localStorage}));
   const old=await snap(),open=p.getByRole('button',{name:'Browse eligible gear'});
   await open.focus();await open.press('Enter');
   const modal=p.getByRole('dialog');const search=modal.getByRole('searchbox');
   assert(await search.evaluate(n=>n===document.activeElement));
   await search.fill('Emberwrit +5');
   const card=modal.locator('[data-formation-gear="'+id+'"]');
   const details=card.getByText('Item attributes',{exact:true});await details.focus();await details.press('Enter');
   const match=card.locator('[data-gear-grant-state="'+wanted+'"]');
   assert.match(await match.innerText(),new RegExp('Fire / Wind only.*'+(wanted==='applies'?'Applies to ':'Does not apply to ')+label));
   assert.match(await card.locator('[data-gear-grant-state="unrestricted"]').innerText(),/Slash ATK.*15/s);
   assert.equal(await card.getByRole('button',{name:'Equip to TEST'}).count(),0);
   assert(await modal.evaluate(n=>{const r=n.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+1;}));
   if(u===twoB){
    await search.fill('AF_LW_KAT_013');const unknownRow=modal.locator('[data-formation-gear="AF_LW_KAT_013"]');
    await unknownRow.getByText('Item attributes',{exact:true}).click();
    assert.match(await unknownRow.locator('[data-gear-grant-state="unknown"]').first().innerText(),/Applicability to 2B not verified/);
   }
   await p.keyboard.press('Escape');
   assert(!await modal.isVisible());assert(await open.evaluate(n=>n===document.activeElement));
   assert.equal(await snap(),old);
  }
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
  await p.close();console.log(width+'px PASS exact match, nonmatch, unrestricted and unknown; keyboard open/Escape/focus; no overflow or draft writes.');
 }
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
