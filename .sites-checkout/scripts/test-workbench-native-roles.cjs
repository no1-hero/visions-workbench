const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
const p=await b.newPage({viewport:{width:1440,height:950}});p.setDefaultTimeout(6000);
const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
const data=await (await p.request.get(root+'/data')).json();
for(const u of data.units){
 const res=await p.goto(root+'?unit='+u.id);
 await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Abilities',exact:true}).click();
 const band=p.locator('[data-ability-group="50"]'),rows=band.locator('button[data-kit-record]');
 await band.waitFor();
 const set=data.records['UnitExStarSkillSet:'+data.records['Unit:'+u.id].raw.ex_star.skill_set_id];
 const expected=[...new Set(set.raw.skills.flatMap(id=>data.records['UnitExStarSkill:'+id].raw.skills).filter(id=>{const r=data.records['Skill:'+id].raw;return r.slot===3&&r.type===3}))].sort();
 a.deepEqual(await rows.evaluateAll(ns=>ns.map(n=>n.dataset.kitRecord.slice(6)).sort()),expected);
 const coords=await rows.evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().top));
 a.equal(new Set(coords).size,coords.length);
 console.log(res.headers()['x-workshop-local-revision'],u.name,expected.length,await p.locator('[data-ability-owner] details button').count(),await p.locator('[data-ability-group="60"] button').allTextContents());
 if(u.id==='UN_FF7_P_AERT'){
 await band.getByText(/Healer Passive Ability/).click();
 a.match(await p.locator('#kitDetail').innerText(),/Healer Passive Ability/);
 const child='SK_FF7_EC_AERT_A_01B_EN';
 const links=p.locator('[data-ability-owner="SK_FF7_EC_AERT_A_01B"] details');
 await links.locator('summary').click();
 await links.getByText('CT Up after Reraise',{exact:true}).click();
 a.match(await p.locator('#kitDetail').innerText(),/CT Up after Reraise/);
 await p.getByLabel('Filter Abilities records',{exact:true}).fill(child);
 await p.locator('.ability-catalog-band [data-kit-record="Skill:'+child+'"]').click();
 a.match(await p.locator('#kitDetail').innerText(),/CT Up after Reraise/);
 }
}
a.deepEqual(errors,[]);
}finally{await b.close()}})();
