// Compact public report for humans and plain HTTP readers. The tracker retains the detailed source data.
const handoffRows=[
 ['Aileen (TEST)',[
  ['aileen-01','Drill Impact','240%; DEF −38 before damage','240%; Earth Res −48 for 3 turns before damage. Separate Critical Dmg Res break: check.'],
  ['aileen-02','Soil Works','165%; no DEF break','165%; DEF −25 before damage. Duration TBD.'],
  ['aileen-03','Analysis','Area Attack Res Piercing +40','Removed. DEF Piercing +40 and Earth-ally CT stay.'],
  ['aileen-04','Elemental Spear +5/+6','No Area Attack Res Piercing','+20 for non-collaboration Earth spear main jobs. Existing effects stay.'],
  ['aileen-05','Power Custom','Phys Dmg Reduction Piercing +30','Removed. Defensive effects stay.'],
  ['aileen-06','Reincarnation / Master Weaponsmith','Phys Dmg Reduction Piercing +20 / Pierce Attack Res Piercing +40','Unchanged.']
 ]],
 ['Aranea (TEST)',[
  ['aranea-07','Highwind','240%; Pierce Res −50 before damage; move-only Pierce Attack Res Piercing +40','200%; Pierce Res −38 for 3 turns after damage; move-only Pierce +40 removed. Pre-hit DEF Piercing and Reraise removal stay.'],
  ['aranea-08','Stoss Spear +5 (TEST)','Pierce Attack Res Piercing +20','+15. Limited Unit and Phys Dmg Reduction Piercing +20 stay.'],
  ['aranea-09','Aerial Supremacy / Dragoon Dive','DEF Piercing +30; Unit Attack Res Piercing +30; Dragoon Dive charges','Unchanged; do not add its +30 DEF to Highwind’s +40 on the same hit.']
 ]],
 ['Prompto (TEST)',[
  ['prompto-10','Raw DEX','121','124 under BSU. Regular Prompto is already at 124.'],
  ['prompto-11','Customized Scope+','Unit Attack Res Piercing +40','Removed. Missile Attack Res Piercing +40 and DEF Piercing +40 stay.'],
  ['prompto-12','Piercer','Move-only Missile Attack Res Piercing +40','Removed. DEF Piercing +40 stays.'],
  ['prompto-13','Valiant +5 (TEST)','Phys Dmg Reduction Piercing +20','Removed. Unit Attack Res Piercing +20 and DEF Piercing +20 stay.'],
  ['prompto-14','Dark Parabellum / Trigger-Happy','Pre-hit Unit Attack Res Piercing +20 / pre-hit Missile Res −38','Unchanged. Dark Parabellum with Valiant reaches +40 Unit on that move.'],
  ['prompto-15','Chain imperils','Multiple chain imperils','Exact redundant records to confirm.']
 ]],
 ['Joker (TEST)',[
  ['joker-16','Take Your Heart','Unit Attack Res Piercing +40','Removed; separate weapon grant below.'],
  ['joker-17','Rebel Knife','No Joker-only Unit Attack Res Piercing','+20 for Joker on the craftable weapon.'],
  ['joker-18','Reincarnation / Riot Gun','Phys Dmg Reduction Piercing +20 on both','Remove the Reincarnation grant. Riot Gun keeps its move-only +20.']
 ]],
 ['Queen (TEST)',[
  ['queen-19','Gifted and Upstanding Student Enhanced','Unit Attack Res Piercing +40','Removed; separate weapon grant below.'],
  ['queen-20','Brass Knuckles','No Queen-only Unit Attack Res Piercing','+20 for Queen. One grant if carried to +6.'],
  ['queen-21','Mafreidyne','Area Attack Res Piercing +40','Stays. Orphen reported 4,050 HP / 340 ATK / 464 MAG, Master Ability Magic Attack Res Piercing +20, and Phantom Thieves’ Spirit (MAG +24%, Strike Attack Res Piercing +40). Regular kit unchanged.']
 ]],
 ['Violet (TEST)',[
  ['violet-22','Rapier +6','Archive ends at +5; no Area Attack Res Piercing','New +6: Violet-only Area Attack Res Piercing +20. Keeps existing weapon effects; no new Slash.'],
  ['violet-23','Sword Dance / A Perfect Ten!','Unit Attack Res Piercing +30 per action','Keeps +30 in each action’s own damage window.']
 ]],
 ['Noctis (TEST)',[
  ['noctis-24','Heir to the Lucian Throne','Unit Attack Res Piercing +40; separate CT +15%','Remove the +40; keep CT +15%, up to three triggers.'],
  ['noctis-25','Warp-Strike / Warp-Strike+','CT +10% to +25%','Same scaling. Once per action, not per hit.'],
  ['noctis-26','Sky Hammer','Area Attack Res Piercing +40; target-count scaling','Stays. Adds +50 / +25 / +0 skill power at 1 / 2 / 3+ targets.'],
  ['noctis-point-warp','Point-Warp (max level)','Barrier omitted from handoff','After landing, Noctis (TEST) alone gains a 50% all-damage barrier for 4 hits. Everything else unchanged.']
 ]],
 ['Ignis (custom)',[
  ['ignis-27','Advisor’s Insight','Unit Attack Res Piercing +40','Removed. No equipment grant.'],
  ['ignis-28','Reincarnation','Phys and Magic Dmg Reduction Piercing +20 each','Both removed.'],
  ['ignis-29','Mark','One ally follow-up; Unit Attack Res Piercing +20; two chain reductions','Stays. +20 Unit is on the follow-up only.']
 ]],
 ['Gladiolus (custom)',[
  ['gladiolus-30','Royal Shield','Area Attack Res Piercing +40; DEF and Slash Piercing +20','Remove +40 Area only. No equipment grant.'],
  ['gladiolus-31','Reincarnation','Phys Dmg Reduction Piercing +20','Removed.']
 ]],
 ['Vision Card',[
  ['christmas-32','Christmas Triple Strike','200%; range 5; select up to 3','121% (S); range 4; select up to 2. Guaranteed Hit, MAG scaling, 28 AP and 2 uses stay. Native skills first on Auto (verify).']
 ]]
];
// One short implementation or regression check per proposal record.
const handoffChecks={
 'aileen-01':['Mapping needed','Restore Earth Res Down from Original Drill Impact. Check the separately linked Critical Dmg Res Down before editing it.'],
 'aileen-02':['Mapping needed','Add DEF Down without replacing Critical Evasion Down or Earth Res Down. Confirm the DEF Down duration.'],
 'aileen-03':['Proposed edit','Remove only the permanent Area grant; test that Earth-ally CT still triggers.'],
 'aileen-04':['Mapping needed','Apply one limited bestowed effect per rank. Test an eligible Earth spear main and a collaboration wearer; preserve +6 Reaction Block Rate.'],
 'aileen-05':['Proposed edit','Remove the +30 piercing grant; leave the barrier and other defenses intact.'],
 'aileen-06':['Keep / verify','Check that Reincarnation +20 and Master Weaponsmith +40 still apply in their own piercing categories.'],
 'aranea-07':['Proposed edit','Match Original’s damage and post-hit Pierce Res Down on TEST only. Check Reraise removal still happens before damage.'],
 'aranea-08':['Proposed edit','Change the TEST +5 Pierce grant only; verify both retained +20 effects.'],
 'aranea-09':['Keep / verify','Test an immediate Highwind and a charged Dragoon Dive. Verify DEF grants do not incorrectly add on Highwind.'],
 'prompto-10':['BSU only','Apply raw DEX through the BSU CSV once. Do not change regular Prompto.'],
 'prompto-11':['Proposed edit','Delete the Unit grant as a whole. Keep both +40 grants on the passive.'],
 'prompto-12':['Proposed edit','Remove the move-only Missile grant; retain DEF Piercing.'],
 'prompto-13':['Proposed edit','Remove Physical DR Piercing from the TEST weapon; keep its Unit and DEF grants.'],
 'prompto-14':['Keep / verify','Check Valiant +20 and Dark Parabellum +20 on the same hit. Leave Trigger-Happy’s pre-hit break intact.'],
 'prompto-15':['Hold','No blanket removal. Identify the exact redundant chain imperil records before editing.'],
 'joker-16':['Proposed edit','Remove only the passive Unit grant; handle the Rebel Knife separately.'],
 'joker-17':['Mapping needed','Add the limited effect to the craftable Rebel Knife family, not the synthetic Lv99 item. Keep it craftable.'],
 'joker-18':['Proposed edit','Check Riot Gun retains its archived +20 and timing after the Reincarnation copy is removed.'],
 'queen-19':['Proposed edit','Remove the full Unit grant from the TEST Dream Enhancement; do not edit the regular kit.'],
 'queen-20':['Mapping needed','Use the craftable weapon family and verify the effect is Queen-only and counted once.'],
 'queen-21':['Keep / verify','Keep Area Piercing action-specific. Check against the reported TEST kit; do not reapply the BSU HP change.'],
 'violet-22':['Mapping needed','Base +6 on archived +5. Test the +20 Area effect on Violet only and no additional Slash grant.'],
 'violet-23':['Keep / verify','Test Sword Dance and the evade counter separately. Neither +30 Unit carries into the other action.'],
 'noctis-24':['Proposed edit','Remove the permanent Unit grant. Check +15% CT on two or more simultaneous damage instances, up to three procs.'],
 'noctis-25':['Keep / verify','Check both archive CT endpoints and one grant when a resolved action hits multiple times.'],
 'noctis-point-warp':['Keep / verify','Confirm the barrier applies after landing, to Noctis (TEST) only. Its purpose is to discourage repeat casts, not to change Auto priority. Regular Noctis is unchanged.'],
 'noctis-26':['Keep / verify','Check one, two and three targets. The listed bonus adds to skill power; it is not a direct damage multiplier.'],
 'ignis-27':['Proposed edit','Remove permanent Unit Piercing without moving it to equipment.'],
 'ignis-28':['Proposed edit','Remove both +20 DR Piercing entries without replacements.'],
 'ignis-29':['Keep / verify','Keep both chain reductions and one follow-up. The +20 Unit grant applies to that follow-up, not the opening hit.'],
 'gladiolus-30':['Proposed edit','Remove the Area grant only; preserve DEF and Slash on Royal Shield.'],
 'gladiolus-31':['Proposed edit','Remove the Reincarnation DR Piercing grant without replacing it.'],
 'christmas-32':['Mapping needed','Test range, the two-target limit and Guaranteed Hit. On Auto, check native skill first and the VC ability as a fallback.']
};
function trackerShortHandoff(url) {
  const origin='https://visions-workshop.compassionatebush5.chatgpt.site';
  const proposal='/rework-tracker?system=balance-proposals';
  const handoff='/balance-handoff';
  const raw=workshopRawKitProposal();
  const refs=new Map([...raw.units,raw.visionCardAbility].flatMap(u=>u.changes.map(c=>[
    c.changeId,proposalAbilityRefs({changes:[c]})
  ])));
  const ref=id=>origin+proposal+'#source-'+id;
  const scope='BSU: 691 Raw stat edits across 159 records. Eligible regular versions of TEST units are included as separate records; TEST-only kit changes stay on TEST.';
  const sources=[
    ['BSU Raw CSV','/rework-tracker?system=bsu-all&download=raw'],
    ['Kit / weapon / VC change CSV',proposal+'&download=csv'],
    ['BSU rollback CSV','/rework-tracker?system=bsu-all&download=rollback']
  ];
  const headers={'cache-control':'no-store','x-content-type-options':'nosniff'};
  const format=url.searchParams.get('format');
  if(format==='md'||format==='md-download'){
    const body=['# WOTV balance proposals','Before = archive. After = proposal unless noted. CSVs are change manifests, not game imports.',scope,
      ...sources.map(([name,href])=>'['+name+']('+origin+href+')'),
      '[HTML checklist download]('+origin+handoff+'?format=html)',
      ...handoffRows.flatMap(([unit,rows])=>['## '+unit,...rows.map(([key,label,before,after])=>{
        const [status,description]=handoffChecks[key];
        const records=refs.get(key)||[];
        return ['### '+key+' | '+label,'- Before: '+before,'- After: '+after,'- Status: '+status,'- Description: '+description,
          ...(records.length?['- Ability refs: '+records.map(r=>'['+r.id+']('+ref(r.id)+')').join(', ')]:[])].join('\n');
      })])
    ].join('\n\n');
    return new Response(body+'\n',{headers:{...headers,'content-type':'text/plain; charset=utf-8',
      ...(format==='md-download'?{'content-disposition':'attachment; filename="wotv-balance-changes.md"'}:{})}});
  }
  const rendered=handoffRows.map(([unit,rows])=>'<section><h2>'+e(unit)+'</h2><table aria-label="'+e(unit+' before and after')+'"><thead><tr><th scope="col">Ability / gear</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>'+
    rows.map(([key,label,before,after])=>{
      const [status,description]=handoffChecks[key];
      const records=refs.get(key)||[];
      const name=records.length?'<a href="'+e(ref(records[0].id))+'">'+e(label)+'</a>':e(label);
      return '<tr id="'+e(key)+'" data-change-id="'+e(key)+'"><th scope="row"><input type="checkbox"'+(status==='Hold'?' disabled':'')+' aria-label="'+e('Mark '+unit+' '+label+' checked')+'"> '+name+
        (records.length?'<details><summary>Ability refs</summary>'+records.map(r=>'<a class="ref" href="'+e(ref(r.id))+'">'+e(r.id)+'</a>').join('')+'</details>':'')+
        '</th><td data-state="Before">'+e(before)+'</td><td data-state="After">'+e(after)+'<small><b>'+e(status)+'</b> · '+e(description)+'</small></td></tr>';
    }).join('')+'</tbody></table></section>').join('');
  const sourceLinks=sources.map(([name,href])=>'<a href="'+e(origin+href)+'">'+e(name)+'</a>').join(' · ');
  return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>WOTV balance proposals · Visions Workshop</title><link rel="canonical" href="'+e(origin+handoff)+'"><link rel="alternate" type="text/plain" href="'+e(origin+handoff+'?format=md')+'" title="Markdown text">'+
    '<style>:root{color-scheme:dark;font:16px/1.45 system-ui,sans-serif;background:#261e19;color:#fff0d7;--before:#3f362c;--after:#303b30;--line:#7f684d}*{box-sizing:border-box}body{max-width:68rem;margin:auto;padding:clamp(.7rem,3vw,1.8rem)}h1,h2{color:#fff0cb;font-family:Georgia,serif;margin:0 0 .4rem}h1{font-size:clamp(1.8rem,5vw,2.55rem)}h2{font-size:1.22rem}p{margin:.34rem 0}a{color:#ffe0a2;text-underline-offset:.15em}a:focus-visible{outline:2px solid #ffe0a2;outline-offset:2px}small{display:block;margin:.25rem 0;font-weight:400;font-size:.84em;color:#d2dcc7}input[type=checkbox]{accent-color:#a6b57b;margin:0 .28rem 0 0}label,summary{cursor:pointer}details{margin-top:.2rem;font-size:.8em;font-weight:400}.ref{display:block}section{margin:.75rem 0;padding:.5rem .65rem;background:#332b24;border:1px solid var(--line);border-radius:.3rem}table{width:100%;table-layout:fixed;border-collapse:collapse;text-align:left;font-size:.89rem}th,td{vertical-align:top;padding:.4rem .48rem;border-bottom:1px solid #675640;overflow-wrap:anywhere}thead th:first-child{width:23%}thead th:nth-child(2),td[data-state=Before]{background:var(--before);color:#f0d6ae}thead th:nth-child(3),td[data-state=After]{background:var(--after);color:#e5f1d5}td[data-state=After]{font-weight:550}@media(max-width:600px){table{font-size:.8rem}th,td{padding:.28rem .25rem}thead th:first-child{width:25%}}</style></head><body><main>'+
    '<h1>WOTV balance implementation checklist</h1><p>Before = archive. After = proposal unless noted. CSVs are change manifests, not game imports.</p><p>'+e(scope)+'</p>'+
    '<nav aria-label="Proposal data">'+sourceLinks+' · <a href="'+e(origin+handoff+'?format=md')+'">Bot-readable text</a> · <a href="'+e(origin+handoff+'?format=html')+'">Download HTML</a></nav>'+
    '<section><h2>BSU</h2><p><label><input type="checkbox"> Apply the Raw CSV to the listed regular and TEST record IDs.</label></p><p><label><input type="checkbox"> Verify all 691 resulting values and retain the rollback CSV.</label></p></section>'+
    rendered+workshopSourceCredit()+'</main></body></html>',{headers:{...headers,'content-type':'text/html; charset=utf-8',
      ...(format==='html'?{'content-disposition':'attachment; filename="wotv-balance-checklist.html"'}:{}),
      'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
}
