// An archive comparison, a proposal and a server observation are different evidence.
function masteryReportEvidence(unit){
  const queen=unit.id==='UN_PRS5_P_QUNT';
  return {archive:{date:apiSource.exportDate,basis:'Verified archive export'},
    proposal:{path:'/rework-tracker?system=balance-proposals'},
    server:unit.workshopServerPatch?{status:'Reconstructed from the Dec. 12 implementation notes and matched proposals',basis:unit.workshopServerPatch.basis,confirmed:['Supported note-backed rows are used by Workshop.'],notConfirmed:['Raw deployed game record IDs and quest scripts were not exported.']}:queen?{status:'Reported by the server team',
      confirmed:['Status screen: 4,050 HP / 340 ATK / 464 MAG',
        'Master Ability: Magic Attack Res Piercing Rate +20; existing effects kept',
        'Phantom Thieves’ Spirit replaces only Queen (TEST)’s Warrior’s Spirit: existing HP/ATK, MAG +24%, Strike Attack Res Piercing Rate +40'],
      notConfirmed:['Removal of Unit Attack Res Piercing Rate on Gifted and Upstanding Student Enhanced',
        'Queen-only Unit Attack Res Piercing Rate +20 on Brass Knuckles +5']}:
      {status:'No separately verified server evidence in this report'}};
}
function masteryRankComparison(unit,skills,effects,links){
  const ids=unit.masteryAbilityIds??[], resolve=id=>{
    const actual=unit.resolvedAbilityIds?.[id]||id;
    return masteryArchiveOverrides.get(actual)||skills[actual]||skills[id];
  };
  const [old,next]=ids.length>=3?[resolve(ids[1]),resolve(ids[2])]:[];
  if(!old||!next)return {status:'No archived MA2 → MA3 pair'};
  const report=a=>sourceAbilityReport(a,skills,effects,links,'mastery',id=>abilityNames[id]||skills[id]?.name||null);
  const [before,after]=[report(old),report(next)];
  const scopes=r=>new Map(r.groups.map(({scope,values})=>[scope,values]));
  const [a,b]=[scopes(before),scopes(after)];
  const delta=[...new Set([...a.keys(),...b.keys()])].map(scope=>{
    const prior=a.get(scope)??[],current=b.get(scope)??[];
    return {scope,added:current.filter(x=>!prior.includes(x)),removed:prior.filter(x=>!current.includes(x)),
      inherited:current.filter(x=>prior.includes(x))};
  });
  const names=r=>new Map((r.data.replace??[]).map(({skill_base,skill_after})=>[skill_base,skill_after]));
  const [prevUp,nextUp]=[names(old),names(next)], name=id=>id?playerArchiveName(abilityNames[id]||skills[id]?.name,'Unnamed ability'):null;
  const upgrades=[...new Set([...prevUp.keys(),...nextUp.keys()])].filter(id=>prevUp.get(id)!==nextUp.get(id)).map(id=>
    ({ability:name(id),before:name(prevUp.get(id)||id),after:name(nextUp.get(id)||id)}));
  return {status:unit.workshopServerPatch?'Reconstructed Dec. 12 MA2 → MA3':'Archived MA2 → MA3',beforeRank:2,afterRank:3,delta,upgrades,
    unresolvedBefore:before.unresolved,unresolvedAfter:after.unresolved,
    hasUnclassifiedConditions:before.missingMasteryContext||after.missingMasteryContext||
      delta.some(g=>g.scope.includes('Archive activation condition')||g.scope.includes('not verified')),
    beforeDescription:old.description,afterDescription:next.description,
    benchmark:masteryIsolatedDamage(before,after)};
}
function masteryIsolatedDamage(before,after){
  // Only an isolated standing DEF/SPR and corresponding DR-piercing change is
  // scored here. No stat is inferred from a conditional, linked, or upgraded move.
  const lanes=[['physical','DEF Piercing Rate','(?:Physical|Phys) (?:Damage|Dmg) Reduction Piercing Rate','DEF'],
    ['magical','SPR Piercing Rate','Magic (?:Damage|Dmg) Reduction Piercing Rate','SPR']];
  const stat=(r,label)=>{
    const pattern=new RegExp('^'+label+' \\(\\+([0-9]+)\\)$','i');
    const matches=(r.groups.find(g=>g.scope==='Self')?.values??[]).map(v=>v.match(pattern)).filter(Boolean);
    return matches.length>1?null:Number(matches[0]?.[1]??0);
  };
  return lanes.flatMap(([mode,defLabel,drLabel,defense])=>{
    const values=[stat(before,defLabel),stat(after,defLabel),stat(before,drLabel),stat(after,drLabel)];
    if(values.includes(null))return [];
    const [oldDef,newDef,oldDr,newDr]=values;
    if(oldDef===newDef&&oldDr===newDr)return [];
    const input={mode,base:1200,modifier:165,brave:97,faith:147,def:55,hits:1};
    const cases=[[0,9999],[20,9999],[50,9999],[50,900]].map(([reduction,cap])=>{
      const roll=(defPen,damageReductionPen)=>balanceDamageCalculator({...input,defPen,damageReductionPen,damageReduction:reduction,damageCap:cap}).total;
      const from=roll(oldDef,oldDr),to=roll(newDef,newDr);
      return {reduction,cap,before:from,after:to,percent:from?Math.round((to/from-1)*1000)/10:null};
    });
    return [{mode,defense,input,defPiercing:{before:oldDef,after:newDef},drPiercing:{before:oldDr,after:newDr},cases}];
  });
}

async function trackerBalanceEvidence(url,proposal,db){
  const [units,skills,effects,links]=await Promise.all(['units','abilities','effects','mastery-links'].map(tableData));
  const sorted=Object.values(units).sort((a,b)=>a.name.localeCompare(b.name));
  const requested=apiId(url.searchParams.get('unit'));
  const selected=(requested&&Object.hasOwn(units,requested)?units[requested]:null)??units.UN_LW_P_YERM;
  const comparison=masteryRankComparison(selected,skills,effects,links);
  const evidence=masteryReportEvidence(selected);
  const slug=selected.id.toLowerCase().replaceAll('_','-'), apiLink='/api/v1/mastery-abilities/'+slug;
  const textList=rows=>'<ul>'+rows.map(row=>'<li>'+e(row)+'</li>').join('')+'</ul>';
  const prefix='/rework-tracker?system=balance-evidence';
  const hitScope=url.searchParams.get('hit')==='area'?'area':'unit';
  const candidateResponse=await penetration(db,new URLSearchParams({unitId:slug}));
  const {contributions=[]}=candidateResponse.ok?await candidateResponse.json():{};
  const penName={def:'DEF',spr:'SPR',slashRes:'Slash',pierceRes:'Pierce',strikeRes:'Strike',missileRes:'Missile',magicRes:'Magic',
    unitAttackRes:'Unit',areaAttackRes:'Area',physDmgReduction:'Physical DR',magicDmgReduction:'Magic DR'};
  const relevant=contributions.filter(row=>!row.hitLane||row.hitLane===hitScope);
  const sourcesByPhase=new Map([
    ['standing',['Standing self grants',[]]],['equipped-support',['When the support ability is equipped',[]]],
    ['unlock',['Reincarnation or trial unlocks',[]]],['conditional',['Conditional and mode-dependent',[]]],
    ['before-damage',['Before damage',[]]],['after-damage',['On hit / after damage',[]]],
    ['cast',['When the ability is used',[]]],['anti-penetration',['Anti-penetration: lowers the target’s piercing',[]]],
    ['other',['Other recipient or unresolved source',[]]]
  ]);
  const provenanceLabel=from=>({'archive':from?.date?'Archive · '+from.date:'Archive',
    'confirmed-overlay':from?.date?'Confirmed Workshop overlay · '+from.date:'Confirmed Workshop overlay',
    'test':'Workshop (TEST) overlay, not live-game evidence'})[from?.layer]??'Needs confirmation';
  const modeLabel=mode=>{
    const archive={'pvp-only':'PvP only','quest-only':'Quest only','unclassified':'needs confirmation'}[mode.archiveScope];
    const workshop={'all-workshop-modes':'all Workshop modes','quest-only':'Quest only','needs-confirmation':'needs confirmation'}[mode.workshopScope];
    return 'Archive mode: '+archive+'; Workshop: '+workshop;
  };
  for(const row of relevant){
    for(const context of row.contexts.length?row.contexts:[null]){
      const key=row.operation==='reduce-piercing'&&context?.recipient==='target'?'anti-penetration':
        context?.mode&&context.phase==='conditional'?'conditional':
        row.operation==='grant'&&context?.recipient==='self'&&sourcesByPhase.has(context.phase)?context.phase:'other';
      const details=[context?.recipient==='self'?'Self':context?.recipient==='target'?'Target':null,
        context?.durationTurns?context.durationTurns+' turns':null,...(context?.gates??[]),
        context?.mode?modeLabel(context.mode):null,context?.verification==='needs-confirmation'?'Trigger needs confirmation':null,
        'Amount: '+provenanceLabel(row.amountProvenance),
        context?.abilityProvenance?.layer!==row.amountProvenance.layer&&context?.abilityProvenance?
          'Ability: '+provenanceLabel(context.abilityProvenance):null].filter(Boolean);
      sourcesByPhase.get(key)[1].push(penName[row.stat]+' '+signedAmount(row.amount)+' · '+
        playerArchiveName(context?.ability,'Unnamed ability')+' · '+details.join(' · '));
    }
  }
  const penSections=[...sourcesByPhase.values()].filter(([,rows])=>rows.length).map(([label,rows])=>
    '<h3>'+e(label)+'</h3>'+textList([...new Set(rows)])).join('');
  const diff=comparison.delta?.filter(g=>g.scope!=='Ability upgrades'&&(g.added.length||g.removed.length));
  const diffRows=diff?.length?diff.map(g=>'<h3>'+e(g.scope)+'</h3>'+
    textList([...g.added.map(x=>'MA3 adds: '+x),...g.removed.map(x=>'MA2 only: '+x)])).join(''):
    '<p>'+e(comparison.beforeRank?'No changes in the reliably labeled effect rows. See the archived text and named upgrades.':comparison.status)+'</p>';
  const scenario=comparison.benchmark?.length?comparison.benchmark.map(run=>'<article><h3>'+e(run.mode==='physical'?'Physical hit':'Magical hit')+'</h3><p>'+
    e('1,200 base attack power · 165% modifier · one landed hit · 55 '+run.defense+' · '+(run.mode==='physical'?'97 Bravery':'147 combined Faith')+' · no gear, chains, crit or map bonuses.')+
    '</p><p>'+e(run.defense+' penetration '+run.defPiercing.before+' → '+run.defPiercing.after+' · Damage reduction penetration '+run.drPiercing.before+' → '+run.drPiercing.after)+
    '</p>'+textList(run.cases.map(r=>r.reduction+'% target DR'+(r.cap===900?' · 900 damage cap':'')+': '+r.before.toLocaleString('en-US')+' → '+r.after.toLocaleString('en-US')+
      (r.percent===null?'':' ('+(r.percent>0?'+':'')+r.percent+'%)')))+'</article>').join(''):
    '<p>No isolated standing DEF/SPR or damage-reduction penetration change to score here. This is not an MA3 power rating.</p>';
  return layout(proposal.title,'<main class="canvas client-frame rework-tracker rework-comparison"><header class="client-titlebar"><h1>Balance Evidence</h1></header><div class="rework-body">'+
    '<nav class="rework-jumps"><a class="wiki-link" href="/rework-tracker">Rework Tracker</a> <a class="wiki-link" href="/rework-tracker?system=penetration-budget">Penetration proposal and CSV</a> <a class="wiki-link" href="/rework-tracker#guild-war-evidence">Historical usage</a></nav>'+
    '<form action="/rework-tracker"><input type="hidden" name="system" value="balance-evidence">'+
    '<label>Unit <select name="unit">'+sorted.map(u=>'<option value="'+e(u.id.toLowerCase().replaceAll('_','-'))+'"'+(u.id===selected.id?' selected':'')+'>'+e(u.name)+'</option>').join('')+
    '</select></label> <label>Hit scope <select name="hit"><option value="unit"'+(hitScope==='unit'?' selected':'')+'>Unit</option><option value="area"'+(hitScope==='area'?' selected':'')+'>Area</option></select></label> <button class="button client-enamel">Review</button></form>'+
    '<section class="rework-section"><h2>'+e(selected.name)+' · Evidence</h2><p><strong>Archive:</strong> '+e(apiSource.exportDate)+' · <a class="wiki-link" href="/pages/'+slug+'">Unit dossier</a> · <a class="wiki-link" href="'+apiLink+'">Structured report</a></p>'+
    '<p><strong>Proposal:</strong> <a class="wiki-link" href="'+e(evidence.proposal.path)+'">Balance proposals</a>, not proof of server deployment.</p>'+
    '<p><strong>Verified server:</strong> '+e(evidence.server.status)+'.</p>'+(evidence.server.confirmed?textList(evidence.server.confirmed):'')+
    (evidence.server.notConfirmed?'<h3>Needs confirmation</h3>'+textList(evidence.server.notConfirmed):'')+'</section>'+
    '<section class="rework-section"><h2>Penetration sources · '+(hitScope==='unit'?'Unit hit':'Area hit')+'</h2><p>Only one hit scope can apply. Source candidates are not a loadout total. Check attack type, equipped support, activation, and the exact move in the <a class="wiki-link" href="/damage-calculator">Damage Calculator</a>.</p>'+
    (penSections||'<p>No penetration sources found in the selected unit records.</p>')+'</section>'+
    '<section class="rework-section"><h2>MA2 → MA3</h2>'+diffRows+
    (comparison.upgrades?.length?'<h3>Changed upgrades</h3>'+textList(comparison.upgrades.map(row=>row.ability+': '+row.before+' → '+row.after)):'')+
    (comparison.delta?'<details><summary>Inherited effects</summary>'+textList(comparison.delta.flatMap(g=>g.inherited.map(v=>v+' · '+g.scope)))+'</details>'+
      '<details><summary>Full archive descriptions</summary><h3>MA2</h3><p>'+e(comparison.beforeDescription)+'</p><h3>MA3</h3><p>'+e(comparison.afterDescription)+'</p></details>':'')+
    (comparison.unresolvedBefore||comparison.unresolvedAfter||comparison.hasUnclassifiedConditions?'<p>Not all linked details or activation rules are classified. The archive descriptions are retained above; missing fields are not zero.</p>':'')+'</section>'+
    '<section class="rework-section"><h2>Matched damage benchmarks</h2>'+scenario+
    '<p>These isolate standing penetration changes, not the entire MA3 or WBEL strength. A real comparison also needs legal builds, role execution, AP/turn timing, the move’s activation, and named opponents. Historical Global Guild War usage is a separate Top 10 / Top 50 evidence layer, not WBEL results.</p></section></div></main>',
    prefix,200,true);
}
