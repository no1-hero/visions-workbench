const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),{spawnSync}=require('node:child_process');
const root='http://127.0.0.1:4200',wb=root+'/_offline/wotv-record-workbench';
const queen='UN_PRS5_P_QUNT',base='UN_FF7_P_AERT',url=id=>wb+'?existing-test='+id;
const staged=process.env.WB_EXISTING_TEST_STAGE;
const extras=process.env.WB_EXISTING_TEST_STATS==='1';
function unpack(file){
 const v=spawnSync(process.env.SystemRoot+'/py.exe',['-3.12','-c','import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); assert z.namelist()==["edit-pack.json"]; assert z.testzip() is None; print(json.dumps(json.loads(z.read("edit-pack.json"))))',file],{encoding:'utf8',windowsHide:true});
 assert.equal(v.status,0,v.stderr);return JSON.parse(v.stdout);
}
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const p=await b.newPage({viewport:{width:Number(process.env.WB_EXISTING_TEST_WIDTH||1040),height:970},acceptDownloads:true}),errors=[];
 p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
 if(staged){
  const file=fs.readFileSync(staged+'/worker.mjs','utf8'),needle='const model=JSON.parse(',rest=file.slice(file.indexOf(needle)+needle.length); 
  const literal=/^"(?:[^"\\]|\\[\s\S])*"/.exec(rest)[0];
  await p.route(wb+'/data',r=>r.fulfill({body:JSON.parse(literal),contentType:'application/json'}));
  await p.route(wb+'/app.js',r=>r.fulfill({body:fs.readFileSync(staged+'/app.js'),contentType:'application/javascript'}));
 }
 await p.goto(wb+'?unit='+base);await p.locator('.unit-dossier-editor').waitFor();
 await p.getByRole('button',{name:'Create TEST unit',exact:true}).click();
 const cloneStamp=await p.evaluate(()=>testTargetState()),cloneStored=await p.evaluate(()=>localStorage.getItem(storeKey));
 assert(cloneStored);
 await p.getByRole('button',{name:'Edit existing TEST',exact:true}).click();
 const panel=p.locator('#existingTestPanel');
 assert.equal(await panel.getByRole('group',{name:'Existing TEST variants'}).count(),0); // aria-label is on the visible chooser, not an extra role.
 const chooser=panel.locator('[aria-label="Existing TEST variants"]');
 assert.equal(await chooser.locator('button').count(),7);
 await chooser.getByRole('button',{name:'Queen (TEST)',exact:true}).click();
 assert.equal(await panel.locator('[data-existing-test]').getAttribute('data-existing-test'),queen);
 await panel.getByText('Existing Launcher record: '+queen,{exact:true}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'Create TEST unit',exact:true}).count(),0);
 assert.equal(await panel.getByLabel('Raw HP, tier 1',{exact:true}).inputValue(),'389');
 const scope=panel.getByText('What can this TEST record edit?',{exact:true});
 await scope.press('Enter');
 const scopeText=await scope.locator('..').innerText();
 assert.match(scopeText,/Read-only here: job and board bonuses/);
 assert.match(scopeText,/Not checked here: whether a ZIP applies in-game/);
 if(extras)for(const field of ['HP','ATK','MAG','AGI','DEX','Luck'])assert.match(scopeText,new RegExp(field));

 if(extras){
  // The pre-expansion editor saved HP with the bare tier key.
  await p.evaluate(id=>localStorage.setItem(existingTestStorage(existingTestProfile(id)),
    JSON.stringify({'0':{before:389,after:390}})),queen);
  await p.goto(url(queen));
  assert.equal(await panel.getByLabel('Raw HP, tier 1',{exact:true}).inputValue(),'390');
  const values=[['ATK',82,83],['MAG',129,130],['AGI',30,31],['DEX',76,77],['Luck',73,74]];
  for(const [label,before,after] of values){
    const field=panel.getByLabel('Raw '+label+', tier 1',{exact:true});
    assert.equal(await field.inputValue(),String(before)); await field.fill(String(after));
  }
 }else await panel.getByLabel('Raw HP, tier 1',{exact:true}).fill('390');
 await panel.getByRole('button',{name:'Save to existing TEST draft'}).press('Enter');
 await panel.getByText('Saved browser draft for '+queen+'. Same TEST ID; no copy created.',{exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>testTargetState()),cloneStamp);
 await p.goto(url(queen));
 await panel.getByText('Existing Launcher record: '+queen,{exact:true}).waitFor();
 assert.equal(await panel.getByLabel('Raw HP, tier 1',{exact:true}).inputValue(),'390');
 assert.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),cloneStored);
 const existingSaved=await p.evaluate(id=>localStorage.getItem(existingTestStorage(existingTestProfile(id))),queen);
 await panel.getByRole('button',{name:'Review existing TEST edits'}).click();
 await panel.getByText('Raw HP, tier 1: 389 → 390',{exact:true}).waitFor();
 await panel.getByText('Validate and download ZIP',{exact:true}).click();
 const z=panel.locator('.review-zip');await z.getByLabel('Author',{exact:true}).fill('Disposable QA');
 const res=p.waitForResponse(r=>r.url().endsWith('/review-zip'),{timeout:55000});
 await z.getByRole('button',{name:'Validate',exact:true}).click();
 const ok=await res;assert.equal(ok.status(),200,ok.ok()?'':await ok.text());
 await z.getByText('Passed local validation.',{exact:false}).waitFor();
 const de=p.waitForEvent('download');await z.getByRole('button',{name:'Download ZIP locally',exact:true}).click();const d=await de;
 const output=unpack(await d.path());
 const expected=[['hp',389,390],...(extras?[['atk',82,83],['mag',129,130],['spd',30,31],['dex',76,77],['luk',73,74]]:[])];
 assert.deepEqual(output.changes,expected.map(([stat,before,after])=>({table:'Unit',iname:queen,field:'/status/0/'+stat,before,after})));
 if(extras)assert.deepEqual(Object.keys(JSON.parse(existingSaved)).sort(),['0','0:atk','0:dex','0:luk','0:mag','0:spd']);
 assert.deepEqual(output.new_rows,[]);assert.deepEqual(output.text,[]);
 assert.equal(await p.evaluate(id=>localStorage.getItem(existingTestStorage(existingTestProfile(id))),queen),existingSaved);
 assert.equal(await p.evaluate(()=>localStorage.getItem(storeKey)),cloneStored);
 await p.goto(url(base));await panel.getByText('That exact TEST ID is not available for editing. No other unit was selected.',{exact:true}).waitFor();
 assert.equal(await panel.getByRole('button',{name:'Save to existing TEST draft',exact:true}).count(),0);
 assert.deepEqual(errors,[]);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('Queen exact-ID '+(extras?'six base stats with legacy HP retained':'HP')+' save/reload/checker/ZIP; zero clones; Aerith original rejected and separate new-copy draft preserved; seven named variants available.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});