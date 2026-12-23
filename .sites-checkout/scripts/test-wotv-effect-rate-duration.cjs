const {chromium}=require('playwright'),a=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const unitID='UN_FF7_P_AERT',sid='SK_FF7_EC_AERT_C_01B',bid='BUFF_FF7_EC_AERT_C_01B',root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [390,1440]){
  const p=await b.newPage({viewport:{width,height:900},acceptDownloads:true}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(13000);
  const r=await p.goto(root+'?unit='+unitID),card=p.locator('[data-dossier-skill="'+sid+'"]').first(),d=p.locator('dialog[open]');
  const button=(label,where=d)=>where.getByRole('button',{name:label,exact:true});
  const field=key=>d.locator('input[data-path=\''+JSON.stringify([key])+'\']:visible');
  const preview=card.getByRole('region',{name:'Active TEST changes'});
  await card.locator(':scope > summary').click();await button('Edit ability',card).click();await button('Effects').click();
  await d.locator('[data-popup-record="Buff:'+bid+'"]').first().click();
  a.equal(await field('rate').inputValue(),'25');a.equal(await field('turn').inputValue(),'3');
  await field('rate').fill('30');await field('turn').fill('4');await button('Save to TEST').click();
  if(await d.count())await button('Cancel').click();
  await p.reload();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  a.match(await preview.innerText(),/Immobilize 30% base chance \(4 turns\)/i);
  a.deepEqual(await p.evaluate(({bid,sid})=>[data.records['Buff:'+bid].raw.rate,data.records['Buff:'+bid].raw.turn,data.records['Skill:'+sid].raw.t_buffs[1]],{bid,sid}),[25,3,bid]);
  await p.locator('#reviewTab').click();
  const review=p.locator('#review'), box=review.locator('.review-zip');
  const values=(row)=>review.locator('.review-edits .review-row').filter({hasText:row}).locator('.review-values strong').allTextContents();
  a.deepEqual(await values('Base application rate'),['25% base chance','30% base chance']);
  a.deepEqual(await values('Duration (turns)'),['3 turns','4 turns']);
  await box.locator(':scope > summary').click();await box.getByLabel('Author',{exact:true}).fill('Disposable QA');await button('Validate',box).click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.review-zip button')].some(n=>n.textContent==='Download ZIP locally'&&!n.disabled));
  const [dl]=await Promise.all([p.waitForEvent('download'),button('Download ZIP locally',box).click()]);
  const proc=spawnSync('py',['-3.12','-c','import json,zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; print(json.dumps(json.loads(z.read("edit-pack.json"))))',await dl.path()],{encoding:'utf8',windowsHide:true});
  a.equal(proc.status,0,proc.stderr);const pack=JSON.parse(proc.stdout);
  a.deepEqual(pack.changes,[]);
  const changed=pack.new_rows.find(x=>x.table==='Buff'&&x.copy_of===bid),skill=pack.new_rows.find(x=>x.table==='Skill'&&x.copy_of===sid);
  a.deepEqual([changed.rate,changed.turn,skill.t_buffs[1]],[30,4,changed.iname]);
  a.equal(skill.t_buffs[0],'BUFF_FF7_AERT_M_2');a.deepEqual(errors,[]);
  console.log(r.headers()['x-workshop-local-revision'],width,'Ray Immobilize: exact 30% / 4 turns, unchanged source, exact ZIP and sibling slot');await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
