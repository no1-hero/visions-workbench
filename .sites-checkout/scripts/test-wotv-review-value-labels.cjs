const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 for(const width of [390,1440]){
  const p=await b.newPage({viewport:{width,height:900}}),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(11000);
  const response=await p.goto(root);
  const card=p.locator('[data-dossier-skill="SK_FF7_EC_AERT_C_02B_B"]');
  const dialog=p.getByRole('dialog'),review=p.locator('#review'),edits=review.locator('.review-edits .review-row');
  const field=name=>dialog.locator('[data-path='+JSON.stringify(JSON.stringify([name]))+']');
  const save=async()=>{await dialog.getByRole('button',{name:'Save to TEST',exact:true}).click();await dialog.waitFor({state:'hidden'});};
  await card.locator(':scope > summary').click();
  await card.locator(':scope > .dossier-detail-controls').getByRole('button',{name:'Edit ability',exact:true}).click();
  a.equal(await field('cost_mp').inputValue(),'34');await field('cost_mp').fill('35');await save();
  if(!(await card.locator(':scope > .dossier-detail-controls').getByRole('button',{name:'Edit ability',exact:true}).isVisible()))await card.locator(':scope > summary').click();
  await card.locator(':scope > .dossier-detail-controls').getByRole('button',{name:'Edit ability',exact:true}).click();
  await dialog.getByRole('button',{name:'Effects',exact:true}).click();
  await dialog.locator('[data-popup-record="Buff:BUFF_FF7_AERT_M_1"]').first().click();
  a.equal(await field('val11').inputValue(),'210');await field('val11').fill('211');await save();
  await p.locator('#reviewTab').click();
  const cost=edits.filter({hasText:'TP cost'}),heal=edits.filter({hasText:'% MAG modifier'});
  a.deepEqual(await cost.locator('.review-value strong').allTextContents(),['34 TP','35 TP']);
  a.deepEqual(await heal.locator('.review-value strong').allTextContents(),['210% MAG modifier','211% MAG modifier']);
  for(const [row,raw] of [[cost,'cost_mp'],[heal,'val11']]){
   await row.getByText('Technical details',{exact:true}).press('Enter');
   a.match(await row.locator('details dl').innerText(),new RegExp(raw));
  }
  a.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await p.reload();await p.locator('#reviewTab').click();a.deepEqual(await heal.locator('.review-value strong').allTextContents(),['210% MAG modifier','211% MAG modifier']);
  a.deepEqual(errors,[]);console.log(response.headers()['x-workshop-local-revision'],width,'exact Review labels, raw fields, reload, and narrow layout passed');await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
