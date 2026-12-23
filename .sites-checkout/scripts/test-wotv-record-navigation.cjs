const {chromium}=require('playwright'),a=require('node:assert/strict');
const url='http://127.0.0.1:4200/_offline/wotv-record-workbench?unit=UN_FF7_P_AERT';
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
for(const width of [390,1440]){
 const p=await b.newPage({viewport:{width,height:900}}),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(10000);
 const r=await p.goto(url);
 await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:'Record editor',exact:true}).click();
 const list=p.getByRole('region',{name:'Record list'}),find=list.getByRole('searchbox'),result=list.locator('[data-record-desk-key]'),active=list.locator('[data-record-desk-key][aria-pressed=true]');
 const next=list.getByRole('button',{name:'Next record',exact:true}),prev=list.getByRole('button',{name:'Previous record',exact:true});
 const hp='Skill:SK_FF7_EC_AERT_C_02B_B',row=k=>list.locator('[data-record-desk-key="'+k+'"]');
 const draft=()=>p.evaluate(()=>localStorage.getItem(storeKey));
 const before=await draft();
 await find.fill(hp.split(':')[1]);await row(hp).click();a.equal(await next.isDisabled(),true);a.equal(await prev.isDisabled(),true);
 await find.clear();
 const order=await result.evaluateAll(xs=>xs.map(x=>x.dataset.recordDeskKey)),idx=order.indexOf(hp);a.ok(idx>0&&idx<order.length-1);
 const editor=p.getByRole('region',{name:'Selected record editor'});
 const cost=editor.locator('[data-path=\'["cost_mp"]\']:visible');await cost.fill('35');
 await next.click();a.equal(await active.getAttribute('data-record-desk-key'),hp);
 a.match(await editor.innerText(),/Save to TEST or cancel this edit before switching records/);
 a.equal(await draft(),before);
 await cost.fill('34');
 await row(hp).press('ArrowDown');a.equal(await active.getAttribute('data-record-desk-key'),order[idx+1]);
 a.equal(await active.evaluate(e=>document.activeElement===e),true);
 await active.press('Home');a.equal(await active.getAttribute('data-record-desk-key'),order[0]);a.equal(await prev.isDisabled(),true);
 await active.press('End');a.equal(await active.getAttribute('data-record-desk-key'),order.at(-1));a.equal(await next.isDisabled(),true);
 await prev.click();a.equal(await active.getAttribute('data-record-desk-key'),order.at(-2));
 a.equal(await draft(),before);a.deepEqual(errs,[]);
 console.log(r.headers()['x-workshop-local-revision'],width,'filtered scoped navigation, keyboard focus, boundaries and dirty draft guard passed');
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
