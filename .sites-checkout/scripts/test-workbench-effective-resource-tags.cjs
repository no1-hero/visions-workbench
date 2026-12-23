const assert=require('node:assert/strict'),{chromium}=require('playwright');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{const p=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:false});
 await p.route(/review-zip|download/i,r=>r.abort());
 if(process.argv[2])await p.route(root+'/app.js',r=>r.fulfill({path:process.argv[2],contentType:'application/javascript'}));
 const res=await p.goto(root+'?unit=UN_FF7_P_AERT');
 await p.waitForFunction(()=>typeof data!=='undefined'&&data?.records&&unit?.id);
 const x=await p.evaluate(()=>{
  const r=data.records['Skill:SK_FF7_AERT_P_1'].raw,b=data.records['Buff:'+r.s_buffs[0]].raw;
  const other=[1,3].map(i=>effectLaneDisplay({...b,type1:i},1));
  const effective=effectLaneDisplay({...b,val11:25},1);
  const action={...r,type:1,timing:0};
  return {base:effectLaneDisplay(b,1),effective,other,native:dossierTestEffectTiming(r,null,b),
    conditional:dossierTestEffectTiming(r,null,{...b,conds:[207]}),active:dossierTestEffectTiming(action,null,{...b,timing:2}),hit:dossierTestEffectTiming(action,30,{...b,timing:2})};
 });
 assert.deepEqual(x,{base:'Max TP +30%',effective:'Max TP +25%',other:['Max HP +30%','Max AP +30%'],native:'Passive',conditional:'Recorded timing',active:'On resolve',hit:'On resolve'});
 console.log('PASS Build',res.headers()['x-workshop-local-revision'],'resource tags use effective value and distinguish passive, condition, and resolve without inferring a landed-hit prerequisite');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
