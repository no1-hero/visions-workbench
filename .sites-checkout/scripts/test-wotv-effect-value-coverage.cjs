const {chromium}=require('playwright'),a=require('node:assert/strict');
const root='http://127.0.0.1:4200/_offline/wotv-record-workbench';
const fixtures=[
 ['UN_NIER_P_N9TS','SK_NIER_N9TS_M_1_B',['ATK -43% (3 turns) / MAG -43% (3 turns)','Stun 25% base chance (1 turn)']],
 ['UN_NIER_P_N9TS','SK_NIER_N9TS_S_4',['DEF -25 (3 turns) / AGI -25% (3 turns)']],
 ['UN_FF7_P_CLUD','SK_FF7_CLUD_S_1',['Slash Res -25 (3 turns)']],
 ['UN_FF7_P_AERT','SK_FF7_AERT_S_2',['AP recovery 20']],
 ['UN_FF7_P_AERT','SK_FF7_EC_AERT_C_02B_B',['HP recovery 210% MAG modifier','SPR +15 (3 turns)']],
 ['UN_FF7_P_AERT','SK_FF7_EC_AERT_C_01B',['AP reduction 20','Immobilize 25% base chance (3 turns)']],
];
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 for(const width of [390,1440]){
 const p=await b.newPage({viewport:{width,height:900}}),errs=[];
 p.on('pageerror',e=>errs.push(e.message));
 for(const [unit,id,expected] of fixtures){
  await p.goto(root+'?unit='+unit);
  const card=p.locator('.unit-dossier-job-group > [data-dossier-skill="'+id+'"]');
  await p.locator('.unit-dossier-editor').waitFor();
  if(id==='SK_FF7_AERT_S_2')await p.getByRole('group',{name:'Unit dossier categories'}).getByRole('button',{name:/^Buffs/}).click();
  const before=await p.evaluate(()=>testTargetState());
  if(await card.getAttribute('open')===null)await card.locator(':scope > summary').click();
  await card.getByRole('button',{name:'Edit ability',exact:true}).click();
  const d=p.getByRole('dialog');
  await d.getByRole('group',{name:'Ability editor sections'}).getByRole('button',{name:'Effects',exact:true}).click();
  const actual=await d.locator('select[data-path^=\'["t_buffs",\'] option:checked').allTextContents();
  for(const value of expected)a.ok(actual.some(s=>s.includes(value)),id+': expected '+value+' in '+JSON.stringify(actual));
  await d.getByRole('button',{name:'Cancel',exact:true}).click();
  a.equal(await p.evaluate(()=>testTargetState()),before);
  a.ok(await card.getByRole('button',{name:'Edit ability',exact:true}).evaluate(node=>node===document.activeElement));
 }
 a.deepEqual(errs,[]);
 const n=await p.evaluate(()=>({
    attack:effectLaneDisplay({type1:21,calc1:2,val1:12,val11:24},1,{rankRange:true}),
    stop:effectLaneDisplay({type1:97,calc1:30,rate:25,turn:30},1),
    sentinel:effectLaneDisplay({type1:98,calc1:30,rate:200,turn:1},1),
    protect:effectLaneDisplay({type1:105,calc1:30,val1:30,val11:30,turn:3},1),
    slash:effectLaneDisplay({type1:61,calc1:1,val1:-10,val11:-25,turn:3},1)
 }));
 a.deepEqual(n,{attack:'ATK +24% · initial rank +12%',stop:'',sentinel:'',protect:'',slash:'Slash ATK -25 (3 turns)'});
 console.log('PASS '+width+'px: six actual cards; timing, percentages vs points, unknown fields, focus and unchanged draft');
 await p.close();
 }
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
