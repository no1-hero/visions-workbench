const a=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench',heal='SK_LB_FF7_AERT',ray='SK_FF7_EC_AERT_C_01B';
const click=(box,name)=>box.getByRole('button',{name,exact:true}).click();
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:false});p.setDefaultTimeout(9000);
const errors=[],exports=[];p.on('pageerror',e=>errors.push(e.stack));
await p.route(/review-zip|download/i,r=>{exports.push(r.request().url());return r.abort()});
if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({body:fs.readFileSync(process.argv[2]),contentType:'application/javascript'}));
await p.goto(root+'?unit=UN_FF7_P_AERT');await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable description QA');
await Promise.all([p.waitForURL(/pack=/),click(p,'Start edit pack')]);
const d=p.locator('dialog[open]').last();
async function card(id){
 await p.locator('#kitTab').click();
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Active Abilities/}).click();
 const c=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
 if(await c.getAttribute('open')===null)await c.locator(':scope > summary').click();
 return c;
}
async function open(id,section){await click(await card(id),'Edit ability');await click(d,section);}
async function save(){await click(d,'Save to TEST');if(await d.isVisible())throw Error(await d.locator('.test-edit-feedback').innerText());await p.reload();await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);}
const desc=x=>x.locator('[data-automatic-ability-description]');
async function matches(x,re){const t=await desc(x).innerText();a.match(t,re);return t;}
await open(heal,'Effects');
const nativeHeal=await matches(d,/^Recovers HP \(L\) of allies within range & raises DEF for 3 turns\.$/);
await d.getByText('Related native healing abilities',{exact:true}).click();
await click(d,'Use Fleeting Summer Memories targeting only');
a.equal(await desc(d).innerText(),nativeHeal);
const value=d.locator('[data-heal-modifier]');await value.fill('305');
await matches(d,/^Recovers HP of allies within range/);
await d.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption('BUFF_LB_FF9_DAGR_1');
await matches(d,/^Removes stat and damage debuffs from allies within range, then recovers HP/);
await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');await d.locator('[data-native-barrier-choice]').click();
await matches(d,/bestows a barrier on allies within range that reduces Magic Dmg \(2 times\)/);
await click(d,'Targeting');
const range=d.locator('[data-path=\'["range_l"]\'],input[aria-label="Cast range"]').first();
const beforeRange=await desc(d).innerText();await range.fill('5');a.equal(await desc(d).innerText(),beforeRange);
await click(d,'Text');await d.locator('[data-test-ability-description]').fill('Custom QA wording, keep this verbatim.');
await save();
await p.locator('#kit').getByRole('button',{name:'TEST kit',exact:true}).click();
let c=await card(heal);
const out=await matches(c,/^Removes stat and damage debuffs from allies within range, then recovers HP/);
a.match(out,/raises DEF for 3 turns & bestows a barrier on allies within range that reduces Magic Dmg \(2 times\)/);
a.doesNotMatch(out,/Cast range|Target area|Cast height|Area height|Cost:|305%|50%|Custom QA/);
a.match(await c.getByRole('region',{name:'Ability effects',exact:true}).innerText(),/305%/);
await c.locator('.dossier-archive-aim[data-state=ready]').first().waitFor({state:'attached'});
a.match(await c.innerText(),/Custom ability text: Custom QA wording, keep this verbatim./);
const native=await c.locator('.dossier-original-reference .record-description').textContent();a.match(native,/HP/i);
await open(heal,'Effects');await value.fill('304');a.equal(await value.inputValue(),'304');
await click(d,'Cancel');a.match(await (await card(heal)).getByRole('region',{name:'Ability effects',exact:true}).innerText(),/305%/);
await open(heal,'Effects');
await d.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption('BUFF_LB_LW_RSNC_3');
await matches(d,/^Recovers HP of allies within range.*& removes stat and damage debuffs from allies within range/);
await save();await p.locator('#kit').getByRole('button',{name:'TEST kit',exact:true}).click();
await matches(await card(heal),/^Recovers HP of allies within range.*& removes stat and damage debuffs from allies within range/);
await open(heal,'Effects');
await d.getByRole('combobox',{name:'Cleanse debuffs',exact:true}).selectOption('');
await d.getByText('Add effect or link a template',{exact:true}).click();await click(d,'Add target effect');await click(d,'Remove TEST magic barrier');
a.doesNotMatch(await desc(d).innerText(),/reduces Magic Dmg|removes stat and damage debuffs/i);
await save();await p.locator('#kit').getByRole('button',{name:'TEST kit',exact:true}).click();
c=await card(heal);const trimmed=await matches(c,/^Recovers HP of allies within range & raises DEF for 3 turns\.$/);
a.doesNotMatch(trimmed,/reduces Magic Dmg|removes stat and damage debuffs/i);
await open(ray,'Settings');const original=await matches(d,/^Deals Dmg \(M\) to target based on caster's MAG stat & reduces AP & chance of inflicting Immobilize for 3 turns\.$/);
const ap=d.locator('[data-path=\'["cost_ap"]\']');const prior=Number(await ap.inputValue());await ap.fill(String(prior+1));
a.equal(await desc(d).innerText(),original);
await click(d,'Cancel');
a.deepEqual(errors,[]);a.deepEqual(exports,[]);
console.log('PASS: Game-style text omits numeric targeting and settings; Healing Wind heal, DEF, cleanse and barrier; original/custom wording and Ray AP control.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

