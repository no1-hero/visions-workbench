import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const fixtureToken='a1'.repeat(24);
const digest=createHash('sha256').update(fixtureToken).digest('hex');
const src=await readFile('dist/server/index.js','utf8');
const substituted=src.replace(/(const wbelOrganizerShareDigest=')[0-9a-f]{64}(')/,(_m,a,b)=>a+digest+b);
assert.notEqual(src,substituted,'Worker includes organizer share gate');
const worker=(await import('data:text/javascript;base64,'+Buffer.from(substituted).toString('base64'))).default;
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return {results:[]}}}},async batch(a){return a.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const get=(path,email)=>worker.fetch(new Request('https://workshop.test'+path,{headers:email?{'oai-authenticated-user-email':email}:{}}),env);
const hidden=['/wbel/matches','/WBEL/matches','/wbel/matches?view=results','/wbel-match-ledger.v1.js','/wbel-matches-ui.v1.js','/wbel/units?view=filter-results','/wbel/draft','/wbel/formation?view=damage-inputs','/wbel/organizer','/wbel/organizer?view=penetration-csv','/wbel-rules.v1.js','/wbel-draft.v1.js','/wbel-ui.v1.js'];
const hubPanel=/<div class="client-titlebar">[\s\S]*?<\/div><(?:section|div) class="wbel-content wbel-main-panel/;
assert.match(await (await get('/wbel','owner@example.test')).text(),hubPanel);
for(const who of [null,'reader@example.test']){
  for(const path of ['/wbel','/wbel/','/WBEL','/wbel?view=filter-results']){
    const page=await get(path,who);
    assert.equal(page.status,404,path);
    assert.match(page.headers.get('cache-control'),/no-store/);
    assert.match(page.headers.get('x-robots-tag'),/noindex/);
    assert.equal(await page.text(),'Page not found');
  }
  for(const path of hidden){
    const res=await get(path,who);
    assert.equal(res.status,403,path);
    assert.match(res.headers.get('cache-control'),/no-store/);
    assert.doesNotMatch(await res.text(),/data-draft-roster|data-wbel-data|UN_LW_P_HYOO|Hyoh|penetration evidence|Mock matchup/);
  }
  const chg=await get('/changelog',who);
  assert.doesNotMatch(await chg.text(),/WBEL-only scope, updated Aileen/);
  for(const path of ['/','/units','/damage-calculator','/party-formation','/rework-tracker','/pages/un-ff7r-p-zack?fromRosterTab=wbel']){
    const res=await get(path,who);
    assert.equal(res.status,200,path);
    assert.doesNotMatch(await res.text(), /(?:href|action)="\/wbel(?:["/?#])/i,path);
  }

}
const ownerHomeResponse=await get('/','owner@example.test');
assert.match(ownerHomeResponse.headers.get('cache-control'),/private.*no-store/);
assert.match(ownerHomeResponse.headers.get('vary'),/oai-authenticated-user-email/);
const ownerHome=await ownerHomeResponse.text();
assert.equal([...ownerHome.matchAll(/href="\/wbel"/g)].length,2,'owner keeps desktop and mobile WBEL navigation');
const ownerTracker=await (await get('/rework-tracker','owner@example.test')).text();
assert.match(ownerTracker,/Review organizer tools and league readiness/);
const ownerUnit=await (await get('/pages/un-ff7r-p-zack?fromRosterTab=wbel','owner@example.test')).text();
assert.match(ownerUnit,/href="\/wbel\/units"/,'owner retains WBEL roster return');
for(const [path,match] of [['/wbel',/League tools for the organizer/],['/wbel/units',/League cost is separate/],['/wbel/draft',/saved only in this browser/],['/wbel/formation',/Game cost and league cost are separate/],['/wbel/organizer',/What penetration does this unit bring/],['/wbel/organizer?view=penetration-csv',/Penetration lane/]]){
  const res=await get(path,'owner@example.test');
  assert.equal(res.status,200,path);
  assert.match(await res.text(),match,path);
}
const ownerFormation=await get('/party-formation','owner@example.test');
assert.match(ownerFormation.headers.get('cache-control'),/private.*no-store/);
assert.match(await ownerFormation.text(),/data-party-picker-rules href="\/wbel\/formation"/);
const leagueFormation=await (await get('/wbel/formation','owner@example.test')).text();
assert.match(leagueFormation,/Return to standard Formation/);
assert.match(leagueFormation,/WBEL cost/);
assert.doesNotMatch(await (await get('/party-formation')).text(),/data-party-picker-rules/);
console.log('WBEL visibility checks passed: anonymous, non-owner, and owner, including CSV, picker and draft assets');

const alias='/wbel/organizer/'+fixtureToken;
const anon=await get(alias);
assert.equal(anon.status,200);
assert.match(anon.headers.get('cache-control'),/private.*no-store/);
assert.match(anon.headers.get('x-robots-tag'),/noindex.*nofollow/);
assert.equal(anon.headers.get('referrer-policy'),'no-referrer');
const page=await anon.text();
assert.ok(page.includes('action="'+alias+'#wbel-pen"'));
assert.ok(page.includes('href="'+alias+'?'));
assert.match(page,/href="\/party-formation\?unit=/);
assert.doesNotMatch(page,/href="\/wbel\/(?:units|draft|formation|matches)(?=["?])/);
assert.doesNotMatch(page,/href="\/wbel"/,'unlisted report does not link the owner hub');
assert.doesNotMatch(page,/data-match-desk|wbel-match-ledger|wbel-matches-ui|Match reporting/i,'unlisted report does not load private match tools');
assert.doesNotMatch(await (await get(alias,'owner@example.test')).text(),/href="\/wbel"/,'unlisted report keeps the same isolated navigation for owners');
const csv=await get(alias+'?view=penetration-csv');
assert.equal(csv.status,200);
assert.match(csv.headers.get('content-type'),/text\/csv/);
assert.equal(csv.headers.get('referrer-policy'),'no-referrer');
const sheet=await csv.text();
assert.match(sheet,/Penetration lane/);
assert.match(page,/All-passives total/);
assert.match(page,/Slash Attack Res Piercing Rate<\/th><td>80%<small[^>]*>0% before passives · Knight Lore \+40%; Merciless Heart \+40%<\/small><\/td><td>Extreme Nova \+40%/);
assert.match(sheet,/"Hyoh","Slash Attack Res Piercing Rate","0","80","","","","","120"/);
assert.match(sheet,/"Hyoh","Slash Attack Res Piercing Rate","","","Merciless Heart","40","",""/);
assert.match(sheet,/"Hyoh","Slash Attack Res Piercing Rate","","","Knight Lore","40","",""/);
assert.doesNotMatch(sheet,/Bloodthirsty Swordsman/,'resolved passive upgrade replaces the base passive; do not double-count');
const formationReport=await get('/wbel/formation?unit=UN_LW_P_HYOO&mode=4&view=damage-inputs&vision-mastery=0&support1=SK_LW_EC_HYOO_C_02B&support2=SK_LW_KNT_P_2','owner@example.test');
assert.equal(formationReport.status,200);
assert.equal((await formationReport.json()).attacker.stats['slash-pen'],80,'matches Formation with both legal penetration passives');

assert.match(sheet,/"Hyoh","Slash Attack Res Piercing Rate","","","","","Extreme Nova","40"/);
assert.match(page,/Area Attack Res Piercing Rate<\/th><td>40%<\/td><td>Extreme Nova \+40%/);
assert.match(page,/Extreme Nova \+40%<\/td><td class="wbel-pen-total">120%<\/td>/);
assert.match(page,/Area Attack Res Piercing Rate<\/th><td>40%<\/td><td>Extreme Nova \+40%<\/td><td class="wbel-pen-total">80%/);
assert.match(page,/DEF Piercing Rate<\/th><td>15%<\/td><td>—<\/td><td class="wbel-pen-total">15%/);

assert.equal((await get('/wbel/organizer/'+'00'.repeat(24))).status,403);
assert.equal((await get('/wbel/organizer?token='+fixtureToken)).status,403);
assert.equal((await get(alias+'/extra')).status,403);
assert.equal((await worker.fetch(new Request('https://workshop.test'+alias,{method:'POST'}),env)).status,403);
for(const path of ['/', '/wbel','/changelog','/sitemap.xml']){
  const res=await get(path);
  assert.ok(!(await res.text()).includes(alias),path+' never lists the share link');
}
console.log('Unlisted organizer link: only exact GET enables the report, unit filter and CSV; ordinary and prep URLs remain restricted.');

const overview='/wbel?organizer='+fixtureToken;
for(const who of [null,'owner@example.test','reader@example.test']){
  const response=await get(overview,who);
  assert.equal(response.status,200);
  assert.match(response.headers.get('x-robots-tag'),/noindex.*nofollow/);
  assert.match(response.headers.get('cache-control'),/private.*no-store/);
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  const html=await response.text();
  assert.match(html,/Draft six/);
  assert.ok(html.includes('href="'+alias+'"'));
  assert.doesNotMatch(html,/(?:href|action)="\/wbel(?:["]|\/(?:units|draft|formation|events?|event-desk|matches)\b)/);
  assert.doesNotMatch(html,/data-wbel-data|data-draft-roster|data-match-desk/);
}
assert.equal((await get('/wbel?organizer='+'02'.repeat(24))).status,404);
assert.equal((await get('/wbel/draft?organizer='+fixtureToken)).status,403);
assert.equal((await worker.fetch(new Request('https://workshop.test'+overview,{method:'POST'}),env)).status,404);
console.log('Unlisted overview works for link holders without exposing owner routes.');

// Search controls live in the protected report, and the native buttons keep
// a working GET path even when search JavaScript is unavailable.
assert.match(page, /<details[^>]+data-wbel-penetration-picker>/);
assert.match(page, /aria-label="Search eligible units"/);
assert.match(page, /type="submit" name="unit" value="UN_LW_P_HYOO" aria-current="true"/);
assert.doesNotMatch(page, /<select name="unit"/);
const celesReport=await (await get(alias+'?unit=UN_FF6_P_CLES')).text();
assert.match(celesReport,/type="submit" name="unit" value="UN_FF6_P_CLES" aria-current="true"/);
assert.match(celesReport,/href="\/party-formation\?unit=UN_FF6_P_CLES"/);
assert.doesNotMatch(celesReport,/value="UN_LW_P_HYOO" aria-current/);
const unknown=await (await get(alias+'?unit=NOT_ON_LEAGUE_SHEET')).text();
assert.match(unknown,/Choose an eligible unit from the sheet/);
assert.doesNotMatch(unknown,/aria-current="true"/);
assert.equal((await get(alias+'?unit=NOT_ON_LEAGUE_SHEET&view=penetration-csv')).status,400);
const commanderSort=await (await get('/party-formation')).text();
assert.match(commanderSort,/<fieldset class="commander-sort"[\s\S]*?name="commander-sort" value="targets" checked[\s\S]*?name="commander-sort" value="name"/);
assert.doesNotMatch(commanderSort,/<select data-commander-sort/);

const {runInNewContext}=await import('node:vm');
const script=page.match(/<script>(\(\(\) => \{\s+const picker = document.querySelector\('\[data-wbel-penetration-picker\]'\);[\s\S]*?)<\/script>/)?.[1];
assert.ok(script,'exercise the actual delivered search script');
const control=(props={})=>Object.assign({
  events:{}, focused:0, addEventListener(k,fn){this.events[k]=fn;}, focus(){this.focused++;}
},props);
const summary=control(), search=control({value:'',hidden:true}), stat={textContent:''};
const fixtures=['Hýoh · Tier 1 · Cost 100','Celes · Tier 2 · Cost 90','Hyoh (TEST) · Tier 3 · Cost 80'].map(textContent=>{
  const button=control({clicked:0,click(){this.clicked++;}});
  return {textContent,hidden:false,button,querySelector(){return button;}};
});
const picker=control({
  open:true,
  querySelector(sel){return {'summary':summary,input:search,'[role=status]':stat}[sel];},
  querySelectorAll(){return fixtures;}
});
runInNewContext(script,{document:{querySelector(){return picker;}}});
assert.equal(search.hidden,false);
picker.events.toggle();
assert.equal(search.focused,1);
search.value='hyoh tier 1';search.events.input();
assert.deepEqual(fixtures.map(row=>row.hidden),[false,true,true]);
assert.equal(stat.textContent,'1 eligible unit');
let prevented=0;
const key=(k,target=search)=>picker.events.keydown({key:k,target,preventDefault(){prevented++;}});
key('ArrowDown');
assert.equal(fixtures[0].button.focused,1);
key('Enter');
assert.equal(fixtures[0].button.clicked,1);
search.value='not present';search.events.input();
assert.equal(stat.textContent,'No eligible units match.');
key('Enter');
assert.equal(fixtures[0].button.clicked,1);
search.value='';search.events.input();
assert.equal(stat.textContent,'3 eligible units');
key('Escape',fixtures[0].button);
assert.equal(picker.open,false);
assert.equal(summary.focused,1);
assert.equal(prevented,4);
console.log('Private penetration route: eligible links, selected URL, keyboard and no-JS field contract; Commander radio markup checked.');
