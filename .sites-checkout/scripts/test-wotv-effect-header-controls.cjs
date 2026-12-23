const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{for(const width of [390,1440]){
 const p=await b.newPage({viewport:{width,height:900}});
 if(process.env.WB_HEADER_CANDIDATE){
  await p.route(root+'/app.js',r=>r.fulfill({path:'scripts/wotv-tactician-workbench-client.js',contentType:'application/javascript'}));
  await p.route(root+'?unit=UN_FF7_P_AERT',r=>r.fulfill({path:'scripts/wotv-tactician-workbench.html',contentType:'text/html'}));
 }
 await p.goto(root+'?unit=UN_FF7_P_AERT');
 await p.getByRole('navigation',{name:'Kit editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
 const controls=p.getByRole('group',{name:'Effects actions'});
 const add=controls.getByRole('button',{name:'Add an effect to an ability',exact:true}),hide=controls.getByRole('button',{name:/^(Show|Hide) subjob effects$/});
 const aBox=await add.boundingBox(),hBox=await hide.boundingBox();
 a.ok(aBox&&hBox);
 if(width===1440){a.equal(Math.round(aBox.y),Math.round(hBox.y));a.ok(aBox.x+aBox.width<=hBox.x+1);}
 else{a.ok(aBox.height>=44&&hBox.height>=44);a.ok(aBox.x+aBox.width<=width+1&&hBox.x+hBox.width<=width+1);}
 const pressed=await hide.getAttribute('aria-pressed');await hide.press('Enter');a.notEqual(await hide.getAttribute('aria-pressed'),pressed);
 await add.press('Enter');const dialog=p.getByRole('dialog');await dialog.getByRole('heading',{name:'Choose the receiving ability'}).waitFor();
 await dialog.getByRole('button',{name:'Cancel',exact:true}).press('Enter');a.ok(await add.evaluate(n=>n===document.activeElement));
 await p.getByRole('button',{name:'Full Launcher',exact:true}).click();a.equal(await hide.isVisible(),false);a.ok(await add.isVisible());
 console.log('PASS '+width+'px: grouped controls, keyboard, modal cancel, and full-catalog scope.');await p.close();
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
