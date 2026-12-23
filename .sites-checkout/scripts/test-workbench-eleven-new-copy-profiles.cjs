const {chromium}=require('playwright'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const live=await(await fetch(root+'/data')).json(),natives=new Map(JSON.parse(fs.readFileSync(path.join(process.env.WB_LAUNCHER,'offline/extracted/masterparam/Unit.json'),'utf8').replace(/^\uFEFF/,'')).items.map(r=>[r.iname,r]));a.equal(live.units.length,11);
const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const unit of live.units){
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false}),err=[];p.on('pageerror',e=>err.push(e.message));await p.route(/review-zip|download/i,r=>r.abort());p.setDefaultTimeout(12000);
 const ready=()=>p.waitForFunction(id=>typeof data!=='undefined'&&data?.records&&unit?.id===id,unit.id);
 await p.goto(root+'?unit='+unit.id);await ready();const before=live.records['Unit:'+unit.id].raw;a.deepEqual(before,natives.get(unit.id));
 await p.getByRole('button',{name:'Edit TEST stats',exact:true}).click();const d=p.getByRole('dialog');await d.getByRole('button',{name:'Highest tier',exact:true}).click();
 const tier=before.status.length-1,f=d.locator('input[data-path=\'["status",'+tier+',"hp"]\']');
 const value=before.status[tier].hp;const max=Number(await f.getAttribute('max')),min=Number(await f.getAttribute('min'));const next=value<max?value+1:value-1;a(next>=min);
 a.equal(await f.inputValue(),String(value));await f.fill(String(next));await d.getByRole('button',{name:'Save to TEST',exact:true}).click();await d.waitFor({state:'hidden'});await p.reload();await ready();
 const got=await p.evaluate(()=>{const u=unit.id,v=variants[u],c=copies[v.key],m=materializeFullFork(unit);return {source:data.records['Unit:'+u].raw,copy:c,raw:m['Unit:'+c.iname],level:v.level,recordCount:Object.keys(m).length};});
 a.deepEqual(got.source,before);a.notEqual(got.raw.iname,before.iname);a.equal(got.copy.source,'Unit:'+unit.id);a.equal(got.level,140);const expected=structuredClone(before);expected.iname=got.raw.iname;expected.status[tier].hp=next;
 // Native TEST clone may also carry an independently allocated board identity, but no other changed native stats.
 a.deepEqual(got.raw.status,expected.status);for(const k of ['jobsets','ccsets','mstskl','atkskl','trust'])a.deepEqual(got.raw[k],expected[k]);
 await p.getByRole('button',{name:'Edit TEST stats',exact:true}).click();await d.getByRole('button',{name:'Highest tier',exact:true}).click();a.equal(await f.inputValue(),String(next));await f.fill(String(value));await d.getByRole('button',{name:'Save to TEST',exact:true}).click();await p.reload();await ready();a.equal(await p.evaluate(()=>{const c=copies[variants[unit.id].key];return materializeFullFork(unit)['Unit:'+c.iname].status.at(-1).hp;}),value);
 a.deepEqual(err,[]);console.log('PASS',unit.id,unit.name,got.raw.iname,value,'to',next,'source unit unchanged, native job/board/link identity retained; reload/restore');await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

