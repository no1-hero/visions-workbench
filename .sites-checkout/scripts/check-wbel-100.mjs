import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const mod=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const worker=(await import(mod(await readFile('dist/server/index.js')))).default;
const DB={prepare(){return{bind(){return this},async first(){return null}}},async batch(a){return a.map(()=>({results:[]}))}};
async function request(path){return worker.fetch(new Request('https://workshop.test'+path,{headers:{'oai-authenticated-user-email':'owner@example.test'}}),{DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'});}
async function html(path){const r=await request(path);assert.equal(r.status,200,path);return r.text();}
const h=await html('/wbel'), pool=await html('/wbel/units'), form=await html('/wbel/formation'), draft=await html('/wbel/draft'), org=await html('/wbel/organizer'), css=await html('/wbel.v1.css'), ui=await html('/wbel-draft-ui.v1.js');
const rules=mod(await html('/wbel-rules.v1.js'));
const {checkWbelLineup}=await import(rules);
const {newDraft,nextPick,seatCore,addPick,pickProblem,restoreDraft,firstQueued}=await import(mod((await html('/wbel-draft.v1.js')).replace('./wbel-rules.v1.js',rules)));
const actual=JSON.parse(draft.match(/data-draft-roster>(.*?)<\/script>/s)[1]);
const checks=[];
const test=async(name,fn)=>{try{await fn();checks.push({name,result:'pass'});}catch(error){checks.push({name,result:'fail',reason:error.message.slice(0,400)});}};
for(const [label,s,pattern] of [
 ['Hub identifies WBEL',h,/<h1>WBEL<\/h1>/],
 ['Hub links to Formation',h,/href="\/wbel\/formation"/],
 ['Hub links to Pool',h,/href="\/wbel\/units"/],
 ['Hub links to Draft',h,/href="\/wbel\/draft"/],
 ['Hub links to organizer',h,/href="\/wbel\/organizer"/],
 ['Hub warns about authority',h,/official availability/i],
 ['Pool has search',pool,/type="search"/],
 ['Pool has banned overlay',pool,/wbel-banned-overlay/],
 ['Pool keeps confirmed costs visible',pool,/WBEL cost/],
 ['Formation has exactly three slots',form,/data-formation-size="3"/],
 ['Formation retains a Flex tracker',form,/data-wbel-burned/],
 ['Formation links to Draft',form,/href="\/wbel\/draft"/]
])await test(label,()=>assert.match(s,pattern));
for(const n of [8,20,32,40])for(const order of ['linear','snake']){
  const n2=order==='snake'?n:1;
  await test(n+' '+order+' begins on seat one',()=>assert.deepEqual(nextPick(newDraft(n,order)),{round:1,seat:1,number:1}));
  await test(n+' '+order+' boundary between rounds',()=>assert.deepEqual(nextPick({...newDraft(n,order),picks:Array(n).fill({})}),{round:2,seat:n2,number:n+1}));
  await test(n+' '+order+' ends at six rounds',()=>assert.equal(nextPick({...newDraft(n,order),picks:Array(n*6).fill({})}),null));
}
const r={
 a:{name:'One',tier:1,element:1,cost:100,eligible:true}, b:{name:'Two',tier:2,element:2,cost:80,eligible:true}, c:{name:'Three',tier:3,element:3,cost:50,eligible:true},
 d:{name:'Light',tier:1,element:7,cost:120,eligible:true}, e:{name:'Dark',tier:2,element:8,cost:60,eligible:true},
 f:{name:'Other',tier:3,element:6,cost:75,eligible:true}, g:{name:'Flex III',tier:3,element:5,cost:60,eligible:true},
 h:{name:'Banned',eligible:false}, i:{name:'Review',eligible:null}, j:{name:'Another Light',tier:2,element:7,cost:60,eligible:true},
 k:{name:'Another Dark',tier:1,element:8,cost:80,eligible:true}, l:{name:'Flex II',tier:2,element:4,cost:66,eligible:true},
 m:{name:'Unknown Cost',tier:3,element:6,cost:null,eligible:true}
};
const core=['a','b','c','d','e','f'], team=['a','b','c'];
for(const [label,data,field,pattern] of [
 ['Legal exact core/lineup',{},'valid',true],
 ['No lineup loses validity',{team:[]},'teamIssues',/Choose three/],
 ['Missing core cannot pass',{core:[]},'coreIssues',/Choose six/],
 ['Duplicate in core',{core:['a','a','b','c','d','e']},'coreIssues',/only appear once/],
 ['Duplicate in lineup',{team:['a','a','c']},'teamIssues',/only appear once/],
 ['Banned in core',{core:['a','b','c','d','e','h']},'coreIssues',/banned/],
 ['Review in lineup',{team:['a','c','i']},'teamIssues',/needs confirmation/],
 ['Tier 1 cap core',{core:['a','b','c','d','k','f']},'coreIssues',/at most two/],
 ['Tier 1 cap lineup',{team:['a','d','c']},'teamIssues',/at most one/],
 ['Tier 2 required',{core:['a','d','c','f','g','m']},'coreIssues',/at least one Tier 2/],
 ['Tier 3 required',{core:['a','b','d','e','j','l']},'coreIssues',/at least one Tier 3/],
 ['Light max one',{core:['a','b','c','d','j','f']},'coreIssues',/one Light/],
 ['Dark max one',{core:['a','b','c','e','k','f']},'coreIssues',/one Dark/],
 ['Tier 1 needs Tier 3',{team:['a','b','e']},'teamIssues',/Bring a Tier 3/],
 ['At least two from core',{team:['a','g','l']},'teamIssues',/At least two/],
 ['Used flex cannot repeat',{team:['a','b','g'],burned:['g']},'teamIssues',/already been used/],
 ['Commander banned',{commander:true},'teamIssues',/Commander/],
 ['Cap exact legal',{cap:230},'valid',true],
 ['Cap one over',{cap:229},'teamIssues',/1 over/],
 ['Unknown cost not zero',{team:['a','b','m']},'cost',null]
])await test(label,()=>{const val=checkWbelLineup({core,team,...data},r)[field];if(pattern instanceof RegExp)assert.match(val.join(' '),pattern);else assert.equal(val,pattern);});
let s=addPick(newDraft(),r,'a');
for(const [label,f] of [
 ['Round-trip ordered pick',()=>assert.deepEqual(restoreDraft(s,r),s)],
 ['Rejected unknown schema',()=>assert.throws(()=>restoreDraft({...s,version:2},r))],
 ['Rejected fake seat',()=>assert.throws(()=>restoreDraft({...s,picks:[{...s.picks[0],seat:2}]},r))],
 ['Rejected fake round',()=>assert.throws(()=>restoreDraft({...s,picks:[{...s.picks[0],round:2}]},r))],
 ['Rejected fake pick number',()=>assert.throws(()=>restoreDraft({...s,picks:[{...s.picks[0],number:3}]},r))],
 ['Rejected non-string unit',()=>assert.throws(()=>restoreDraft({...s,picks:[{...s.picks[0],unit:1}]},r))],
 ['Rejected banned unit',()=>assert.throws(()=>addPick(s,r,'h'),/Banned/)],
 ['Rejected unconfirmed unit',()=>assert.throws(()=>addPick(s,r,'i'),/confirmation/)],
 ['Rejected already drafted unit',()=>assert.throws(()=>addPick(s,r,'a'),/Already drafted/)],
 ['Reject unsupported order',()=>assert.throws(()=>newDraft(8,'random'))],
 ['Queue skips banned and unavailable',()=>assert.equal(firstQueued(s,r,['h','a','b']),'b')],
 ['Seat core separate from other seats',()=>assert.deepEqual([seatCore(s,1),seatCore(s,2)],[['a'],[]])]
])await test(label,f);
const rosterUrl='/wbel/units?view=results&';
for(const [label,query,present,absent] of [
 ['Tier 2 finds Celes','q=Celes&wbel-tier=2',/T2 · 70 WBEL cost/],
 ['Tier 1 excludes Celes','q=Celes&wbel-tier=1',/roster-no-match/],
 ['Tier 3 excludes Celes','q=Celes&wbel-tier=3',/roster-no-match/],
 ['Search typo returns empty','q=Reisz&wbel-tier=banned',/roster-no-match/],
 ['Banned legacy route works','q=Riesz&wbel-tier=banned',/Banned/],
 ['Banned in main results','q=Riesz',/wbel-banned-overlay/],
 ['Resolved Ildyra no longer appears in review','q=Ildyra&wbel-tier=review',/roster-no-match/,/Needs confirmation/],
 ['Confirmed higher-cost Ildyra appears in main results','q=Ildyra',/T1 · 110 WBEL cost/,/Needs confirmation|T2 · 80 WBEL cost/],
 ['Price narrowing matches','q=Celes&cost=70',/T2 · 70 WBEL cost/],
 ['Matching element Water','q=Celes&element=Water',/T2 · 70 WBEL cost/],
 ['Matching shares retain WBEL origin','q=Celes',/fromRosterTab=wbel/],
 ['Sorted pool keeps banned and confirmed separate','q=Riesz&sort=name',/Banned/],
 ['No-match output does not invent records','q=definitely-no-unit',/roster-no-match/,/WBEL cost/]
])await test(label,async()=>{const payload=JSON.parse(await html(rosterUrl+query));assert.match(payload.html,present);if(absent)assert.doesNotMatch(payload.html,absent);});
for(const [label,s,p] of [
 ['Organizer puts evidence first',org,/id="wbel-pen"[\s\S]*id="wbel-playtest"[\s\S]*id="wbel-boundaries"/],
 ['Organizer keeps testing distinct from official rules',org,/testing, not draft recommendations[\s\S]*Confirm the official rules/],
 ['Organizer caveats lack of server maximum',org,/does not stack different abilities or apply battle caps/],
 ['Organizer separates source layers',org,/All-passives total<\/th><th[^>]*>Added by an ability<\/th><th[^>]*>Raw total/],
 ['Organizer links established Matchup Lab',org,/href="\/matchup-lab"/],
 ['Organizer offers CSV',org,/penetration-csv/],
 ['Organizer lists actual pool units',org,/Celes · T2 · 70/]
])await test(label,()=>assert.match(s,p));
await test('Organizer has exactly two mock-load links',()=>assert.equal([...org.matchAll(/>Open this team in Formation<\/a>/g)].length,2));
await test('Draft roster carries real Celes cost',()=>assert.equal(actual.UN_FF6_P_CLES.cost,70));
await test('Tampered unit cannot export evidence',async()=>assert.equal((await request('/wbel/organizer?view=penetration-csv&unit=bad')).status,400));
for(const [label,s,p] of [
 ['Mobile draft stacks panels',css,/@media\(max-width:740px\)[\s\S]*grid-template-columns:minmax\(0,1fr\)/],
 ['Draft has normal status region',draft,/data-draft-turn role="status"/],
 ['Draft has live feedback region',draft,/aria-live="polite"/],
 ['Draft capacity has an on-page slot',draft,/data-draft-capacity/],
 ['Draft exposes legal-only view',draft,/value="legal">Legal now/],
 ['Draft exposes names without accounts',draft,/data-draft-seat-name maxlength="40"/],
 ['Draft transfer preserves flex history',ui,/Your flex history and cap stay unchanged/],
 ['Draft file import caps input',ui,/f.size>250000/],
 ['Draft accessible pick names include the unit',ui,/wbelUnitTile\(r,\{label:'Pick '\+r.name/]
])await test(label,()=>assert.match(s,p));
assert.equal(checks.length,100);
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(checks,null,2)+'\n');
const failures=checks.filter(row=>row.result==='fail');
console.log((100-failures.length)+'/100 WBEL navigation, data, rules, draft, organizer, and accessibility structure checks passed.');
for(const f of failures)console.error(f.name+': '+f.reason);
assert.equal(failures.length,0);
