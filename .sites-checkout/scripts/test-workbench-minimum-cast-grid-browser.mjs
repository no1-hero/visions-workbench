import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const origin='http://127.0.0.1:4200', root=origin+'/_offline/wotv-record-workbench';
const id='SK_FF7_EC_BART_C_02B';
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
  const p=await browser.newPage({viewport:{width:1600,height:1000},acceptDownloads:false});
  p.setDefaultTimeout(13000);
  await p.route(/review-zip|download/i,r=>r.abort());
  await p.goto(root+'?unit=UN_FF7_P_BART');
  await p.getByRole('textbox',{name:'New edit pack name'}).fill('Disposable minimum grid');
  await Promise.all([p.waitForURL(/pack=/),p.getByRole('button',{name:'Start edit pack',exact:true}).click()]);
  const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]').first();
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  await card.getByRole('button',{name:'Edit ability',exact:true}).click();
  const d=p.getByRole('dialog');
  await d.getByRole('button',{name:'Targeting',exact:true}).click();
  const grid=d.locator('.ability-tile-grid:visible').first();
  await grid.waitFor();
  assert.equal(await grid.locator('span.tile-range').count(),23);
  const min=d.locator('select[data-path*=range_m]:visible').first();
  await min.selectOption('2');
  await p.waitForFunction(()=>document.querySelector('dialog[open] .ability-tile-grid')?.querySelectorAll('span.tile-range').length===19);
  await d.getByRole('button',{name:'Cancel',exact:true}).click();
  await card.getByRole('button',{name:'Edit ability',exact:true}).click();
  await d.getByRole('button',{name:'Targeting',exact:true}).click();
  await grid.waitFor();
  assert.equal(await grid.locator('span.tile-range').count(),23);
  console.log('PASS: desktop Focused Shot+ grid excludes distance-1 squares immediately after editing minimum; Cancel and reopen restores the original grid.');
} finally {await browser.close()}
