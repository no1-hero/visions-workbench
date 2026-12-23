const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const base='http://127.0.0.1:4200',wb=base+'/_offline/wotv-record-workbench';
const names=['Non-elemental','Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'];
const tabs=['Active Abilities','Buffs','Supports','Reactions'];
const slug=id=>id.toLowerCase().replaceAll('_','-');
const titleElement=(text)=>{const code=names.indexOf(text);return [text,text+' damage', code>0?'/art/'+text.toLowerCase()+'_32.webp':null]};
const ids=['SK_LW_LAN_M_3','SK_LB_NIER_N9TS','SK_NIER_N2TA_S_4','SK_FF7_EC_AERT_C_01B','SK_FF7_CLUD_S_4','SK_LW_MSW_S_3','SK_LW_NIN_WIND_M_1','SK_FF7_SPRT_EN_A_01B','SK_LW_SWN_M_5','SK_LB_NIER_N9TS_B','SK_LW_MKN_WATR_S_1'];
const invariant=(r)=>{const all=r.all;assert.equal(new Set(all).size,all.length,r.name+' duplicate Heal chip');assert.deepEqual(r.leading,all,r.name+' heals all before name');assert.deepEqual(r.right,[],r.name+' no Heal % on right');};
async function exactDonor(u,id,donorPage) {
 const route='/pages/'+slug(u.id)+'?effect-skill='+encodeURIComponent(id);
 return donorPage.evaluate(async path=>{
  const response=await fetch(path);if(!response.ok)throw new Error(path+' '+response.status);
  const doc=new DOMParser().parseFromString(await response.text(),'text/html');
  const anchor=doc.querySelector('[data-effect-source-anchor]')?.dataset.effectSourceAnchor;
  if(!anchor)return null;
  const card=doc.getElementById(anchor);if(!card)throw new Error('Missing exact anchor '+anchor);
  return [...card.querySelectorAll('summary .tag-element')].map(e=>[e.textContent,e.title,e.querySelector('img')?.getAttribute('src')??null]);
 },route);
}
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const snapshot=await(await fetch(wb+'/data')).text(),api=JSON.parse(snapshot);
 assert(api.units.length>1);
 let checked=0,exact=0,wheals=0,dheals=0,iconCount=0;
 for(const u of api.units){
  const context=await browser.newContext({viewport:{width:Number(process.env.WB_ROSTER_WIDTH||1440),height:1000}}),p=await context.newPage(),donor=await context.newPage(),errors=[];
  p.setDefaultTimeout(10000);donor.setDefaultTimeout(10000);
  p.on('pageerror',e=>errors.push(e.message));donor.on('pageerror',e=>errors.push(e.message));
  if(process.env.WB_ROSTER_STAGED)await p.route(wb+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.env.WB_ROSTER_STAGED),contentType:'application/javascript'}));
  await Promise.all([p.goto(wb+'?unit='+u.id,{waitUntil:'domcontentloaded'}),donor.goto(base+'/pages/'+slug(u.id),{waitUntil:'domcontentloaded'})]);
  await p.locator('.unit-dossier-editor').waitFor();
  const saved=await p.evaluate(()=>JSON.stringify(localStorage));
  const expectedIds=await p.evaluate(()=>unitDossierSourceRows(unit).map(x=>x.id).sort());
  const donorCards=await donor.locator('.attack-report-row').evaluateAll(rows=>rows.map(r=>{
   const s=r.querySelector('summary'),title=s.querySelector('.attack-row-title'),name=title.querySelector('.attack-row-name');
   const tags=[...s.querySelectorAll('.tag-heal')].filter(e=>/^Heal [\d.]+%$/.test(e.textContent));
   return {name:name.textContent,all:tags.map(e=>e.textContent),leading:tags.filter(e=>title.contains(e)&&(e.compareDocumentPosition(name)&Node.DOCUMENT_POSITION_FOLLOWING)).map(e=>e.textContent),right:tags.filter(e=>!title.contains(e)).map(e=>e.textContent),
    elem:[...title.querySelectorAll('.tag-element')].map(e=>e.textContent)};
  }));
  assert(donorCards.length>0,u.id);
  donorCards.forEach(r=>{invariant(r);dheals+=r.all.length});
  const records=[];
  for(const tab of tabs){
   await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:new RegExp('^'+tab)}).click();
   const rendered=await p.locator('[data-dossier-skill]').evaluateAll(rows=>rows.map(r=>{
    const e=r.querySelector('summary'),t=e.querySelector('.unit-dossier-row-title'),name=t.querySelector('strong');
    const tags=[...e.querySelectorAll('[data-chip="heal"]')].filter(x=>/^Heal [\d.]+%$/.test(x.textContent));
    return {id:r.dataset.dossierSkill,name:name.textContent,
      all:tags.map(x=>x.textContent),leading:tags.filter(x=>t.contains(x)&&(x.compareDocumentPosition(name)&Node.DOCUMENT_POSITION_FOLLOWING)).map(x=>x.textContent),
      right:tags.filter(x=>!t.contains(x)).map(x=>x.textContent),
      elements:[...t.querySelectorAll('[data-chip="element"]')].map(n=>[n.textContent,n.title,n.querySelector('img')?.getAttribute('src')??null]),
      wrongSide:e.querySelectorAll(':scope>.unit-dossier-chips [data-chip="element"]').length};
   }));
   records.push(...rendered);
  }
  assert.deepEqual(records.map(x=>x.id).sort(),expectedIds,u.id+' must cover every rendered dossier ability');
  const uRaw=api.records['Unit:'+u.id].raw;
  for(const row of records){
   checked++;
   const r=api.records['Skill:'+row.id].raw;
   const canHaveElement=[2,3].includes(r.eff_type)&&Number.isFinite(r.eff_val1??r.eff_val);
   const values=canHaveElement?(r.elem_pri===1?uRaw.elem:r.elem):[];
   const expected=[...new Set(Array.isArray(values)?values:[])].filter(n=>Number.isInteger(n)&&n>=0&&n<names.length).map(n=>titleElement(names[n]));
   assert.deepEqual(row.elements,expected,u.id+' '+row.id);
   assert.equal(row.wrongSide,0,row.name);
   invariant(row);wheals+=row.all.length;iconCount+=row.elements.filter(row=>row[2]).length;
  }
  const corpus=records.filter(r=>r.elements.length&&donorCards.some(x=>x.name===r.name&&x.elem.length));
  const lookup=[...new Set([...ids.filter(id=>records.some(r=>r.id===id)),...corpus.slice(0,3).map(x=>x.id)])];
  let unitExact=0;
  const donorMatches=await Promise.all(lookup.map(id=>exactDonor(u,id,donor)));
  for(const [i,actual] of donorMatches.entries()){
   if(actual===null)continue;
   const id=lookup[i];
   assert.deepEqual(records.find(r=>r.id===id).elements,actual,u.id+' actual exact donor '+id);
   exact++;unitExact++;
  }
  assert(unitExact>0,u.id+' must have at least one exact ability match to donor');
  assert.deepEqual(errors,[]);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage)),saved,u.id+' no draft writes');
  console.log(u.name+': '+records.length+' Workbench ability cards, '+unitExact+' exact donor joins');
  await context.close();
 }
 assert(wheals>0&&dheals>0&&iconCount>0,'must actually exercise positives on both pages');
 assert.equal(await(await fetch(wb+'/data')).text(),snapshot);
 console.log(JSON.stringify({units:api.units.length,checked,exact,wheals,dheals,iconCount}));
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});