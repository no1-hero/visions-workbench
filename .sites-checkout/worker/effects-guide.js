// Build injects effectsGuideArchive from the verified archive's player-facing text.
const effectGuideKey=lookupText;
const effectGuideDescriptions = {
  'Beneficial statuses':'Positive conditions applied to a unit. Check the ability for duration and trigger limits.',
  'Harmful statuses':'Ailments and negative conditions. Their chances, durations, and restrictions depend on the ability.',
  'Offensive ability effects':'Damage, attack types, penetration, killers, chain effects and other offensive mechanics.',
  'Defensive ability effects':'Barriers, evasion, damage reduction, survival and revival mechanics.',
  'Stats & resources':'Core stats, AP and TP, costs, recovery and other resource modifiers.',
  'Turn order & targeting':'CT, ability activation, turns, hate, range and positioning.',
  'Resistances & debuff protection':'Damage resistances, chain resistance and protection against debuffs.',
  'Seals, removal & immunity':'Effects that remove, prevent, or nullify other effects.',
  'Named triggers & special effects':'Named effects and conditional mechanics from the skill and buff text.',
  'Attack Resistances':'Resistance by attack type, or by single-target and area coverage.',
  'Elemental Resistances':'Resistance against damage of a specific element or all elements.',
  'Evasion':'Accuracy, evasion, and modifiers that affect whether an attack lands.',
  'Critical Hits':'Critical chance, critical damage, and critical evasion.',
  'Penetration':'Effects that bypass the listed defense, resistance, or damage reduction.',
  'Healing & Recovery':'Healing power, received healing, and HP recovery modifiers.',
  'Damage Reduction':'Effects that reduce damage taken, distinct from attack and elemental resistance.',
  'Species Killers':'Damage-modifier bonuses against the listed target species.',
  'Element Eaters':'Damage-modifier bonuses against targets whose own element matches the effect. This is not elemental attack up.'
};
const effectGuideFeatured = new Set([
  'slash attack','pierce attack','strike attack','missile attack','magic attack','all attack',
  'all elem attack','def piercing rate','spr piercing rate','damage limit','reaction block rate',
  'barrier','physical barrier','magic barrier','physical dmg reduction','magic dmg reduction',
  'spiker','reflect','runic','unit attack res','area attack res','perfect phys evasion','perfect magic evasion',
  'ap cost rate','initial ap','acquired ap','healing power','max hp','max ap','max tp',
  'all debuff res','debuff reduction rate','elemental chain res','type chain res',
  'all elem attack res','buff turn extension','debuff turn extension'
]);
function effectGuideHref({q='',category=''}={}) {
  const p = new URLSearchParams();
  if(q)p.set('q',q);
  if(category)p.set('category',category);
  return '/effects-guide'+(p.size?'?'+p:'');
}
// Status IDs and unit-resistance fields are the archive values, independent
// from localized display text or the skill's generic "target" bucket.
const effectGuideStatus={
  Poison:[84,'cpo','Deals damage over time while the ailment lasts.'],
  Blind:[85,'cbl','Reduces the accuracy of affected attacks.'],
  Sleep:[86,'csl','Prevents the unit from acting; damage can wake the unit.'],
  Silence:[87,'cmu','Prevents the use of abilities that require casting magic.'],
  Paralysis:[88,'cpa','Can prevent the unit from acting on its turn.'],
  Confusion:[89,'ccf','The unit acts without player control and can attack allies.'],
  Charm:[90,'cch','Temporarily turns the unit against its own side.'],
  Petrify:[91,'cpe','Turns the unit to stone and prevents it from acting.'],
  Toad:[92,'cfr','Transforms the unit into a toad and limits its available actions.'],
  Haste:[95,null,'Speeds up CT gain.'],
  Slow:[96,'csw','Slows CT gain.'],
  Stop:[97,'cst','Stops CT gain while the status lasts.'],
  Stun:[98,null,'Prevents the unit from taking its next action.'],
  Immobilize:[99,'cdm','Prevents movement without preventing other actions.'],
  Disable:[100,'cda','Prevents actions without preventing movement.'],
  Berserk:[101,'cbe','Forces the unit to use normal attacks instead of selecting abilities.'],
  Doom:[102,'cdo','KOs the unit when the countdown expires.'],
  Revive:[103,null,'Returns a KO’d unit to battle.'],
  Reraise:[104,null,'Revives the unit after it is KO’d. The source sets the restored HP.'],
  Protect:[105,null,'Reduces physical damage received.'],
  Shell:[106,null,'Reduces magic damage received.'],
  Reflect:[107,null,'Reflects qualifying magic.'],
  Float:[110,null,'Raises the unit off the ground.'],
  'Instant Death':[111,'cdh','KOs the target immediately if the effect succeeds.'],
  Quicken:[112,null,'Advances the target’s turn by filling its CT gauge.'],
  Courage:[113,null,'Lets the unit survive a lethal hit at 1 HP while the effect is active.'],
  Curse:[549,null,'Prevents HP recovery while active.']
};
const effectGuideMechanics={
  'AP Auto-Restore':'Automatically restores AP while the effect lasts.',
  'AP Cost Rate':'Changes the amount of AP required to use abilities.',
  'Acquired AP':'Changes how much AP the unit gains.',
  'AP Dmg on Attack':'Removes AP from the recipient when the attack triggers the effect.',
  'AGI':'Changes turn frequency by changing CT gain.',
  'All Debuff Res':'Changes resistance to stat debuffs; this is not blanket status immunity.',
  'Barrier':'Absorbs or reduces qualifying incoming damage for the source’s specified number of hits.',
  'Boost':'Applies a combat-only modifier that can stack with a normal modifier to the same stat.',
  'Buff Turn Extension':'Changes how many turns eligible buffs last.',
  'Debuff Turn Extension':'Changes how many turns eligible debuffs last.',
  'CT':'Changes progress toward the unit’s next turn.',
  'Critical Dmg':'Changes damage dealt on a critical hit.',
  'Damage Limit':'Changes the maximum damage a hit can deal.',
  'Debuff Reduction Rate':'Changes how much an eligible stat debuff is weakened.',
  'Elemental Chain Res':'Reduces the effect of incoming elemental chains.',
  'Type Chain Res':'Reduces the effect of incoming attack-type chains.',
  'Guaranteed Hit':'The qualifying attack does not roll against normal evasion.',
  'Hate':'Changes how likely the unit is to be picked as a target.',
  'Healing Power':'Changes the amount of HP restored by healing the unit performs.',
  'Jump':'Changes the height difference the unit can traverse.',
  'Range':'Changes how far an eligible action can reach.',
  'Max AP':'Changes the largest AP pool the unit can hold.',
  'Max HP':'Changes the unit’s maximum health.',
  'Max TP':'Changes the largest TP pool the unit can hold.',
  'Reaction Block Rate':'Changes the chance of preventing a target’s reaction ability from activating.',
  'Regen':'Restores HP periodically while the effect lasts.',
  'Refresh':'Restores TP periodically while the effect lasts.',
  'Perfect Phys Evasion':'Avoids qualifying physical attacks while the effect applies.',
  'Remove All Buffs':'Dispels removable beneficial effects from the recipient.',
  'Remove All Debuffs':'Clears removable detrimental effects from the recipient.',
  'Physical Proximity Res':'Reduces physical damage received from the specified distance.',
  'Magic Proximity Res':'Reduces magic damage received from the specified distance.',
  'Post-Action Elemental Chain Continuation':'Continues the elemental chain after the triggering action.',
  'Post-Action Type Chain Continuation':'Continues the attack-type chain after the triggering action.'
};
function effectGuideSummary(name,group) {
  if(effectGuideStatus[name])return effectGuideStatus[name][2];
  if(effectGuideMechanics[name])return effectGuideMechanics[name];
  if(group==='Species Killers'&&name.endsWith(' Killer'))
    return 'Increases the attack’s damage modifier against '+name.slice(0,-7).toLowerCase()+' targets.';
  if(/^[\w-]+ Attack$/i.test(name))
    return 'Changes the damage modifier of '+name.slice(0,-7).toLowerCase()+' attacks.';
  if(/^(.+?) Piercing Rate$/i.test(name))
    return 'Bypasses part of the target’s '+name.replace(/ Piercing Rate$/i,'')+'.';
  if(/^(.+?) Damage Boost$/i.test(name))
    return 'Boosts qualifying '+name.replace(/ Damage Boost$/i,'').toLowerCase()+' damage.';
  if(/^(.+?) Damage Reduction for Wider Attack Area$/i.test(name))
    return 'Reduces incoming '+name.split(' ')[0].toLowerCase()+' damage from qualifying wider-area attacks.';
  // Localized record titles carry concrete timing, durations and conditions
  // for many triggered modifiers whose BuffExpr is blank. Preserve the
  // exact mechanics phrases; only normalize obvious compact game wording.
  const text=name.replace(/\bPhys\b/g,'Physical').replace(/\bDmg\b/g,'damage')
    .replace(/\bRes\b/g,'resistance').replace(/\b1 Turns\b/gi,'1 turn')
    .replace(/\b(\d+) Turns\b/g,'$1 turns');
  const condition=text.match(/^(.+?) (?:when|at) (.+)$/i);
  if(condition)return 'When '+condition[2].replace(/^below /i,'HP is below ')+', '+condition[1]+'.';
  return text+'.';
}
function effectGuideExample(value) {
  const text=normalizeWorkshopCombatWording(String(value)).trim();
  const initial=text.match(/^when ([^,;.!?]{2,125})[:,]\s+(.+)$/i);
  if(initial)return renderEffectGuideWhen(initial[1],initial[2]);
  // Only move a trailing clause for a single, plainly worded action.
  const trailing=text.match(/^((?:Raises|Reduces|Boosts|Lowers|Restores|Nullifies|Recovers|Bestows|Removes) [^.!,;&]+?) when (attacking|attacked|taking damage|dealing damage|being attacked)([.!?]?)$/i);
  if(trailing&&!/\b(?:and|or)\b/i.test(trailing[1]))return renderEffectGuideWhen(trailing[2],trailing[1]+trailing[3]);
  return '<p>'+e(text)+'</p>';
}
function renderEffectGuideWhen(condition,action) {
  return '<div class="effect-guide-when"><p><strong>When '+e(condition)+':</strong></p><p>'+
    e(action.charAt(0).toUpperCase()+action.slice(1))+'</p></div>';
}
// Ability reports are fetched only on their own view. Broad effect searches
// stay small even when a single effect appears on hundreds of different skills.
function effectGuideAbilitiesHref(group,name,params={}) {
  const query=new URLSearchParams({category:group,'ability-effect':name,...params});
  return '/effects-guide?'+query;
}
const effectGuideRoles={target:'Applied to targets',self:'Received by the caster',ally:'Received by allies',
  resist:'Changes resistance',innate:'Innate resistance',immune:'Nullifies',remove:'Removes',linked:'Other applications'};
function effectGuideStatusRecords(name,skill,buffs) {
  const type=effectGuideStatus[name]?.[0];
  if(!type||!skill)return [];
  const rows=[];
  for(const [scope,ids] of Object.entries(skill.effectIds||{}))for(const id of ids) {
    const data=buffs[id]?.data;
    if(!data)continue;
    for(const key of Object.keys(data)) {
      if(!/^type[0-9]+$/.test(key)||data[key]!==type)continue;
      const index=key.slice(4),calc=data['calc'+index],target=skill.data?.target;
      const recipient=scope==='self'||target===0?'self':[2,10].includes(target)?'ally':[1,11,12].includes(target)?'target':null;
      const role=calc===3?'resist':calc===40?'immune':calc===31?'remove':[21,30].includes(calc)?recipient:null;
      if(role)rows.push({id,role,recipient,rate:data.rate,turn:data.turn,value:data['val'+index+'1']??data['val'+index]});
    }
  }
  return rows;
}
async function renderEffectGuideAbilities(url) {
  const search=url.searchParams;
  const name=search.get('ability-effect');
  const entry=effectsGuideArchive().categories.find(([group])=>wikiSlug(group)===search.get('category'));
  const effect=entry?.[1].find(([label])=>label===name);
  const shell=body=>'<div class="canvas effect-guide-canvas reference-catalog"><section class="listing">'+
    workshopReferenceHeading('/effects-guide','Effects Guide')+body+'</section></div>';
  if(!effect)return layout('Effects Guide',shell('<p class="empty">No matching effect. <a href="/effects-guide">Back to Effects Guide</a></p>'),'/effects-guide',404);
  const group=wikiSlug(entry[0]);
  const status=effectGuideStatus[name];
  const requestedRole=search.get('role');
  const role=status&&Object.hasOwn(effectGuideRoles,requestedRole)&&(requestedRole!=='innate'||status[1])?requestedRole:'';
  const guideQ=search.get('guide-q')?.trim().slice(0,100)||'';
  const guideCategory=search.get('guide-category')?.trim().slice(0,80)||'';
  const hasGuide=search.get('from-guide')==='1';
  const guideParams=hasGuide?{'from-guide':'1',...(guideQ?{'guide-q':guideQ}:{}),...(guideCategory?{'guide-category':guideCategory}:{})}:{};
  const back=effectGuideHref(hasGuide?{q:guideQ,category:guideCategory}:{q:name,category:group});
  const ids=effect[6].abilities||[];
  const term=(search.get('ability-q')||'').trim().slice(0,100);
  const needle=effectGuideKey(term);
  const [abilities,effects,links,units]=ids.length
    ? await Promise.all(['abilities','effects','mastery-links','units'].map(tableData))
    : [{},{},{},{}];
  const abilityName=id=>playerArchiveName(abilityNames[id]||abilities[id]?.name,'');
  const unitAt=index=>units[effectsGuideArchive().unitIds[index]];
  const all=ids.map(idx=>effectsGuideArchive().abilityRefs[idx]).filter(([id])=>abilities[id]);
  const classified=new Map();
  if(status)for(const [id] of all)classified.set(id,effectGuideStatusRecords(name,abilities[id],effects));
  const hasRole=(id,kind)=>kind==='linked'?!classified.get(id)?.length:classified.get(id)?.some(row=>row.role===kind);
  const innate=status?.[1]?Object.values(units).flatMap(unit=>{
    const value=unit.statsByTier?.at(-1)?.[status[1]];
    return Number.isFinite(value)&&value>0&&(!term||effectGuideKey(unit.name).includes(needle))?[[unit,value]]:[];
  }).sort(([a],[b])=>a.name.localeCompare(b.name)):[];
  const innateCards=innate.map(([unit,value])=>'<article class="effect-guide-card"><h3>'+e(unit.name)+
    '</h3><p>Innate '+e(name)+' resistance: +'+e(value)+
    '</p></article>').join('');
  const scoped=role?all.filter(([id])=>hasRole(id,role)):all;
  const matching=(term?scoped.filter(([id,...source])=>needle&&(effectGuideKey(abilityName(id)).includes(needle)||
    source.some(index=>effectGuideKey(unitAt(index)?.name||'').includes(needle)))):scoped)
    .sort(([a],[b])=>abilityName(a).localeCompare(abilityName(b),'en',{numeric:true})||a.localeCompare(b));
  const pageSize=24, pages=Math.max(1,Math.ceil(matching.length/pageSize));
  const page=Math.min(pages,Math.max(1,Number.parseInt(search.get('page'),10)||1));
  const start=(page-1)*pageSize;
  const href=(n,s=term)=>effectGuideAbilitiesHref(group,name,{...guideParams,...(s?{'ability-q':s}:{}),...(role?{role}:{}),...(n>1?{page:n}:{})});
  const nav=pages>1?'<nav class="effect-guide-examples" aria-label="Ability report pages">'+
    (page>1?'<a href="'+e(href(page-1))+'">Previous</a>':'')+
    '<span>Page '+page+' of '+pages+'</span>'+
    (page<pages?'<a href="'+e(href(page+1))+'">Next</a>':'')+'</nav>':'';
  const reports=matching.slice(start,start+pageSize).map(([id,...source])=>{
    const record=abilities[id];
    const unitCount=source.length;
    const owners=source.slice(0,3).map(unitAt).filter(Boolean);
    const report=sourceAbilityReport(record,abilities,effects,links,id.startsWith('SK_MA_')?'mastery':'active',abilityName);
    const block=record.description?.trim()?abilityDescriptionBlock(report,[],false,'',record.description):catalogAbilityDescription(record,report);
    const skill=record.data||{};
    const manual=[7,8].includes(skill.type)||skill.type===1&&[1,2,5,6].includes(skill.slot)&&Number.isFinite(skill.count)&&skill.count>0;
    const targeting=manual?'<details class="effect-guide-targeting"><summary>Targeting</summary>'+
      cardActionTargeting(skill,{strict:true,description:record.description})+'</details>':'';
    const statusRows=(classified.get(id)||[]).filter(row=>!role||row.role===role);
    const statusEvidence=statusRows.map(row=>{
      const application=['self','target','ally'].includes(row.role);
      const value=application&&Number.isFinite(row.rate)?' · '+row.rate+'% base chance':
        row.role==='resist'&&Number.isFinite(row.value)?' · '+(row.value>0?'+':'')+row.value+' resistance':'';
      return '<li>'+e((application?'Attempts to apply '+name+' · ':'')+effectGuideRoles[row.role]+value+
        (row.turn?' · '+row.turn+' '+(row.turn===1?'turn':'turns'):'')+
        (!application&&row.recipient?' · '+({self:'caster',target:'targets',ally:'allies'})[row.recipient]:''))+
        '</li>';
    }).join('');
    const title=abilityName(id)||'Unnamed ability';
    const anchor=wikiSlug(id);
    const permalink=href(page)+'#'+anchor;
    const dossierLinks=source.slice(0,3).flatMap(index=>{
      const unit=unitAt(index);
      const unitId=effectsGuideArchive().unitIds[index];
      const slug=unit?.workshop?.slug||String(unitId||'').toLowerCase().replaceAll('_','-');
      const exact=unit&&catalog.get(slug);
      if(!exact||isTestVariant(exact)||apiId(slug)!==unitId)return [];
      const link=pathFor(exact)+'?'+new URLSearchParams({'effect-skill':id,'effect-return':permalink});
      return ['<a class="wiki-link" href="'+e(link)+'" aria-label="'+e('Open '+title+' on '+unit.name)+'">'+e(unit.name)+'</a>'];
    });
    return '<article class="effect-guide-card" tabindex="-1" id="'+e(anchor)+'"><h3>'+e(title)+'</h3>'+
      '<p class="effect-guide-meta"><a class="wiki-link" aria-label="'+e('Permalink: '+title+(owners.length?' ('+owners.map(unit=>unit.name).join(', ')+')':''))+'" href="'+e(permalink)+'">Permalink</a></p>'+
      (owners.length?'<p class="effect-guide-meta">Used by: '+e(owners.map(unit=>unit.name).join(', '))+
        (unitCount>owners.length?' and '+(unitCount-owners.length)+' more':'')+'</p>':'')+
      (dossierLinks.length?'<p class="effect-guide-meta">Open in Unit Browser: '+dossierLinks.join(' · ')+'</p>':'')+
      (statusEvidence?'<ul class="effect-guide-meta">'+statusEvidence+'</ul>':'')+block+targeting+'</article>';
  }).join('');
  const intro='<p><a href="'+e(back)+'">Back to '+e(name)+'</a></p><h2>'+e(name)+': source abilities</h2>'+
    '<p>Each report describes the whole ability, not just the effect you filtered by.</p>';
  const roles=status?'<nav class="effect-guide-examples" aria-label="Source roles">'+
    [['','All records'],...Object.entries(effectGuideRoles)].filter(([kind])=>!kind||(kind==='innate'?status[1]:all.some(([id])=>hasRole(id,kind)))).map(([kind,label])=>
      '<a'+(role===kind?' aria-current="page"':'')+' href="'+e(effectGuideAbilitiesHref(group,name,{...guideParams,...(kind?{role:kind}:{}),...(term?{'ability-q':term}:{})}))+'">'+e(label)+'</a>').join('')+'</nav>':'';
  const form=ids.length?'<form action="/effects-guide" method="get" class="effect-guide-examples" role="search" aria-label="Filter source abilities" data-live-panel="source-ability-results">'+
    '<input type="hidden" name="category" value="'+e(group)+'"><input type="hidden" name="ability-effect" value="'+e(name)+'">'+
    (role?'<input type="hidden" name="role" value="'+e(role)+'">':'')+
    Object.entries(guideParams).map(([key,value])=>'<input type="hidden" name="'+key+'" value="'+e(value)+'">').join('')+
    '<label>Find an ability or source unit <input type="search" name="ability-q" maxlength="100" value="'+e(term)+'"></label>'+
    livePanelSubmit('Search')+'<a data-live-clear'+(term?'':' hidden')+' href="'+e(href(1,''))+'">Clear search</a></form>':'';
  const summary=role==='innate'?innate.length+' unit resistance records':matching.length?'Showing '+(start+1)+'–'+Math.min(start+pageSize,matching.length)+' of '+matching.length.toLocaleString('en-US')+' abilities':'No matching abilities';
  const output=role==='innate'?(innateCards?'<div class="effect-guide-grid">'+innateCards+'</div>':'<p class="empty">No matching unit resistance records.</p>'):nav+(reports?'<div class="effect-guide-grid">'+reports+'</div>':
    '<p class="empty">'+(term||role?'No matching ability records for this view.':'This effect appears on a unit board.')+'</p>')+nav;
  const html=roles+output;
  if(search.get('view')==='filter-results')return json({html,summary});
  return layout(name+' source abilities',shell(intro+form+'<p id="source-ability-results-count" role="status" class="effect-guide-meta">'+summary+'</p><div id="source-ability-results">'+html+'</div>'),'/effects-guide');
}
function renderEffectsGuideContent(wikiTerms, url, searchIndex=false) {
  const search=url?.searchParams||new URLSearchParams();
  const rawQuery=(search.get('q')||'').slice(0,100).trim();
  const legacy=effectGuideKey(rawQuery)==='fatal hit survival revival';
  const q=legacy?'Immortal':rawQuery;
  const chosen=legacy?'':(search.get('category')||'').slice(0,80);
  const sort=search.get('sort')==='name'?'name':'guide';
  const order=['asc','desc'].includes(search.get('order'))?search.get('order'):'';
  const source=['wording','glossary'].includes(search.get('source'))?search.get('source'):'';
  const asc=order!=='desc'?1:-1;
  const sourceReturn={'from-guide':'1',...(q?{'guide-q':q}:{}),...(chosen?{'guide-category':chosen}:{})};
  const normalizedQuery=effectGuideKey(q);
  const tokens=normalizedQuery.split(' ').filter(Boolean);
  const relevance=row=>!tokens.length?0:effectGuideKey(row.name)===normalizedQuery?3:
    (row.searchAliases||row.aliases).some(alias=>effectGuideKey(alias)===normalizedQuery)?2:
    effectGuideKey(row.name).startsWith(normalizedQuery)?1:0;
  const categories=new Map(effectsGuideArchive().categories.map(([group,rows])=>[group,rows.map(
    ([name,aliases,texts,count,variants,core,provenance])=>({name,aliases:aliases.filter(alias=>!legacyPhysicalDmgReduction.test(alias)),searchAliases:aliases,texts,count,variants,core,provenance,about:''})
  )]));
  const seen=new Set();
  for(const [term,about] of Object.entries(wikiTerms)) {
    const k=effectGuideKey(term);
    const row=[...categories.values()].flat().find(r=>effectGuideKey(r.name)===k);
    if(row) {
      row.wiki=true;row.about=about;
      // All glossary links from earlier reports still use these exact IDs.
      row.id=wikiSlug(term);
    }
  }
  const individualStatusAliases={
    Courage:['Immortal','Immortal Spirit','Immortal Conviction'],
    Reraise:['Immortal','Immortal Dogma']
  };
  for(const row of categories.get('Beneficial statuses')) {
    if(individualStatusAliases[row.name])row.searchAliases=[...row.aliases,...individualStatusAliases[row.name]];
  }
  const definitions={
    'Species Killer':'When an attack hits the listed species, use the recorded species-killer modifier for that attack.',
    'Species Killer (Unspecified)':'The game label does not name the target species for this entry.',
    'Species Killer (Unspecified, Magic Attacks)':'Magic-attack variant. The game label does not name the target species.',
    'Species Killer (Unspecified, Physical Attacks)':'Physical-attack variant. The game label does not name the target species.',
    'Man Eater':'When an attack hits a human target, apply the recorded species-killer value.',
    'Man Eater Upon Magic Attack':'When a magic attack hits a human target, apply the recorded species-killer value.',
    'Man Eater Upon Phys Attack':'When a physical attack hits a human target, apply the recorded species-killer value.',
    'Fennes Killer':'When an attack hits a Fennes unit, apply the faction-specific modifier. Regular Lilyth and Ramada each have Fennes Killer +20 on their ability boards.',
    'Area Attack Res':'Resistance to attacks that affect an area.',
    'Unit Attack Res':'Resistance to single-target attacks.',
    'Physical Dmg Reduction':'Reduces incoming physical damage. This is separate from attack-type resistance.',
    'Magic Dmg Reduction':'Reduces incoming magic damage. This is separate from Magic Res.',
    'Perfect Magic Evasion':'Avoids qualifying magic attacks while the effect applies.',
    Reflect:'Reflects qualifying spells. The source ability determines the limit and duration.'
  };
  for(const [group,rows] of categories)for(const row of rows) {
    if(!row.about&&Object.hasOwn(definitions,row.name))row.about=definitions[row.name];
    if(!row.about&&group==='Element Eaters'){
      const match=row.name.match(/^(Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark) Eater(?: Upon (Magic|Phys) Attack)?$/i);
      if(match){
        const kind=match[2]==='Phys'?'a physical attack':match[2]==='Magic'?'a magic attack':'an attack';
        row.about='When '+kind+' hits a '+match[1]+' unit, apply the recorded element-eater value.';
      }
    }
    if(!row.about&&group==='Attack Resistances'&&/^(Slash|Pierce|Strike|Missile|Magic) Res$/.test(row.name))
      row.about='Resistance to attacks of the '+row.name.slice(0,-4)+' type.';
    if(!row.about&&group==='Elemental Resistances'&&/^(Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark) Res$/.test(row.name))
      row.about='Resistance to '+row.name.slice(0,-4)+' elemental damage.';
  }
  // Preserve explicit legacy IDs before assigning other IDs with the same normalized spelling.
  for(const rows of categories.values())for(const row of rows)if(row.id)seen.add(row.id);
  for(const rows of categories.values())for(const row of rows)if(!row.id){
    const base=wikiSlug(row.name)||'effect-entry';
    let id=base;for(let n=2;seen.has(id);n++)id=base+'-'+n;
    seen.add(id);row.id=id;
  }
  if(searchIndex)return [...categories].flatMap(([group,rows])=>rows.map(row=>({name:row.name,detail:group,aliases:row.aliases,href:effectGuideHref({q:row.name,category:wikiSlug(group)})+'#'+row.id})));
  const categoryKeys=new Map([...categories.keys()].map(group=>[wikiSlug(group),group]));
  const selected=categoryKeys.get(chosen)?chosen:'';
  const categoriesShown=[...categories].filter(([group])=>!selected||wikiSlug(group)===selected).map(([group,rows])=>[
    group,
    rows.filter(row=>{
      if(source==='wording'&&!row.texts.length||source==='glossary'&&!row.core)return false;
      if(!tokens.length)return true;
      if(normalizedQuery==='immortal')return row.name==='Courage'||row.name==='Reraise';
      const hay=effectGuideKey([row.name,...(row.searchAliases||row.aliases),row.about,...row.texts].join(' '));
      return tokens.every(t=>t.length<=2?hay.split(' ').includes(t):hay.includes(t));
    }).sort((a,b)=>
      sort==='name'?asc*a.name.localeCompare(b.name,'en',{numeric:true}):
      relevance(b)-relevance(a)||Number(!!b.wiki)-Number(!!a.wiki)||
      Number(effectGuideFeatured.has(effectGuideKey(b.name)))-Number(effectGuideFeatured.has(effectGuideKey(a.name)))||
      Number(b.core)-Number(a.core)||asc*a.name.localeCompare(b.name,'en',{numeric:true}))
  ]);
  const resultCount=categoriesShown.reduce((n,[,rows])=>n+rows.length,0);
  const countSummary=resultCount.toLocaleString('en-US')+' '+(resultCount===1?'effect':'effects')+(q?' found':'');
  const renderCard=(row,group)=>{
    const focused=Boolean(q||selected);
    const exampleIndex=focused&&row.about?row.texts.findIndex(value=>value!==row.about&&String(value).length<=210):-1;
    const inlineExample=exampleIndex>=0?row.texts[exampleIndex]:null;
    const remaining=inlineExample?row.texts.filter((_,i)=>i!==exampleIndex):row.texts;
    const more = remaining.length
      ? '<details class="effect-guide-sources"><summary>'+(inlineExample?'More game record examples':'Game record examples')+(row.variants>1?' · '+row.variants+' variants':'')+'</summary>'+
        (row.variants>row.texts.length?'<p class="effect-guide-meta">Showing '+row.texts.length+' examples.</p>':'')+
        remaining.map(effectGuideExample).join('')+'</details>':'';
    const roleLinks=effectGuideStatus[row.name]&&row.provenance.abilities?.length?
      '<nav class="effect-guide-examples" aria-label="'+e(row.name)+' source roles">'+
      Object.entries(effectGuideRoles).filter(([kind])=>['target','self','ally','resist','immune'].includes(kind)||kind==='innate'&&effectGuideStatus[row.name][1])
        .map(([kind,label])=>'<a href="'+e(effectGuideAbilitiesHref(group,row.name,{...sourceReturn,role:kind}))+'">'+e(label)+'</a>').join('')+'</nav>':'';
    const permalink=effectGuideHref({q:row.name,category:group})+'#'+row.id;
    return '<article class="effect-guide-card" id="'+e(row.id)+'"><div class="effect-guide-card-heading"><div class="workshop-effect-name">'+workshopGuideIcon(row.name)+'<h3>'+e(row.name)+'</h3></div>'+
      '<a class="effect-guide-permalink" aria-label="Link to '+e(row.name)+'" href="'+e(permalink)+'">Link</a></div>'+
      '<div class="effect-guide-summary">'+(!row.about&&row.texts[0]?'<small>Game record example</small>':'')+
        effectGuideExample(row.about||row.texts[0]||effectGuideSummary(row.name,group))+'</div>'+
      (areaPenMechanicLabel(row.name)?'<p>'+areaPenLink('Explore Area Pen')+'</p>':'')+
      (inlineExample?'<div class="workshop-effect-example"><small>Game record example</small>'+effectGuideExample(inlineExample)+'</div>':'')+
      '<p class="effect-guide-record-tags"><span>'+e(row.provenance.count+' '+(row.provenance.count===1?'unit':'units'))+'</span>'+
        (row.variants>1?'<span>'+row.variants+' variants</span>':'')+'</p>'+
      (row.aliases.length?'<div class="effect-guide-meta effect-guide-related"><span>'+(row.related?'Related skills':'Also search')+
        '</span><ul>'+row.aliases.map(alias=>'<li>'+e(alias)+'</li>').join('')+'</ul></div>':'')+
      (row.related?.length?'<div class="effect-guide-meta effect-guide-related"><span>See also</span><ul>'+row.related.map(term=>
          '<li><a class="wiki-link" href="'+e(effectGuideHref({q:term}))+'">'+e(term)+'</a></li>').join('')+'</ul></div>':'')+
      (!effectGuideStatus[row.name]&&row.provenance.sample.length?'<p class="effect-guide-meta effect-guide-unit-examples">'+(row.provenance.count>row.provenance.sample.length?'Including ':'')+e(row.provenance.sample.join(', '))+'</p>':'')+
      (row.name==='Boost'?renderEffectGuideWhen('Boost is active in battle','Its modifier is the only named effect that stacks with a normal modifier to the same stat. This does not change permanent stats.'):'')+
      more+roleLinks+(row.provenance.abilities?.length?'<p><a class="effect-guide-full-category" href="'+
        e(effectGuideAbilitiesHref(group,row.name,sourceReturn))+'">Full ability descriptions ('+row.provenance.abilities.length.toLocaleString('en-US')+')</a></p>':
        '<p class="effect-guide-meta">Source: unit board</p>')+'</article>';
  };
  const punctuationOnly=Boolean(q&&!tokens.length);
  const groups = punctuationOnly?'':categoriesShown.map(([group,rows])=>{
    if(!rows.length)return '';
    const id=wikiSlug(group);
    const descriptions=effectGuideDescriptions[group];
    return '<details class="effect-guide-category reference-result-group" id="effects-category-'+e(id)+'"'+
      (selected||q||source?' open':'')+'><summary><h2>'+e(group)+' <small class="effect-guide-group-total">'+rows.length.toLocaleString('en-US')+'</small></h2></summary>'+
      (descriptions?'<p class="effect-guide-note">'+e(descriptions)+'</p>':'')+
      '<div class="effect-guide-grid">'+rows.map(row=>renderCard(row,id)).join('')+'</div></details>';
  }).join('');
  const immortal=normalizedQuery==='immortal'?'<p class="reference-catalog-note" id="fatal-hit-survival-revival">“Immortal” is shorthand here, not a separate status. Compare Courage and Reraise below.</p>':'';
  const hintLinks=()=>'<nav class="effect-guide-examples" aria-label="Try a known effect"><span>Try:</span>'+
    ['Haste','Courage','Area Attack Res','DEF Piercing Rate'].map(term=>'<a href="'+e(effectGuideHref({q:term}))+'">'+e(term)+'</a>').join('')+'</nav>';
  const html=immortal+
    (!punctuationOnly&&!selected&&resultCount?'<nav class="effect-guide-jump vc-rarity-jump" aria-label="Effect categories">'+
      categoriesShown.filter(([,rows])=>rows.length).map(([name,rows])=>'<a href="'+e(effectGuideHref({q,category:wikiSlug(name)})+'#effects-category-'+wikiSlug(name))+'">'+e(name)+' <span>'+rows.length.toLocaleString('en-US')+'</span></a>').join('')+'</nav>':'')+
    (groups||'<div class="empty reference-empty-recovery"><p>'+(punctuationOnly?'Enter an effect name or a word to search.':'No effects match.')+'</p>'+
      (!punctuationOnly&&(selected||source)?'<a href="'+e(effectGuideHref({q}))+'" class="button client-enamel">Search all categories and sources</a>':
      hintLinks())+referenceFilterResetLink('/effects-guide')+'</div>')+
    (!punctuationOnly&&resultCount>24?'<p class="effect-guide-back"><a href="#effect-guide-search">Back to effect search</a></p>':'');
  const summary=punctuationOnly?'No searchable terms':countSummary;
  if(search.get('view')==='results')return {html,summary};
  const opt=(key,label,value,items,defaultValue='')=>referenceSelect(key,label,value,items,defaultValue);
  const controls='<div class="vc-main-controls effect-guide-primary-controls"><label>Find an effect<input id="effect-guide-search" type="search" name="q" placeholder="Try Haste, AP cost, or barriers" maxlength="100" value="'+e(q)+'"></label>'+
    opt('category','Category',selected,[['','All categories'],...categoryKeys])+
    opt('source','Effect reference',source,[['','Any source'],['wording','Has game record examples'],['glossary','Matched game glossary terms']])+
    '</div><details class="gear-filters effect-guide-display-controls"'+(sort!=='guide'||order?' open':'')+'><summary>Sort options</summary><div class="gear-filter-grid">'+
    opt('sort','Sort by',sort,[['guide','Guide order'],['name','Name']],'guide')+
    opt('order','Name order within groups',order,[['','Auto'],['asc','A–Z'],['desc','Z–A']])+
    '</div></details>';
  return referenceCatalogBody('/effects-guide',controls,html,summary,
    'Search includes all effects. Open a category to see every matching effect. Values in game record examples belong to that record, not every use of the effect.',true)+
    '<details class="effect-guide-scope"><summary>About this guide</summary><p>Entries require a link to at least one playable unit’s ability or board record. The guide groups numeric variants and omits translation-only labels. Open Full ability descriptions for all linked ability reports, including exact values, timing, and conditions where recorded.</p></details>';
}

// Proposal defaults are anchored to named max-level archive records.
// A shipped skill's exact data, not this table, always wins.
const proposalDamageTiers = Object.freeze([
  {tier:'Min',label:'Minimum',modifier:86,example:'Drain Evocation',id:'SK_LW_MKN_S_3',different:'Stone Throw (13%); Arrowfall (76%); Bio (125%)'},
  {tier:'XS',label:'Extra Small',modifier:86,example:'Hunt Down',id:'SK_FF7R_ELNA_S_2_AD'},
  {tier:'S',label:'Small',modifier:121,example:'Chill Out',id:'SK_ADSN_ADSN_S_1',different:'Body Slam +1 (131%)'},
  {tier:'M',label:'Medium',modifier:165,example:'Binding Javelin',id:'SK_LW_LLN_M_1_SUB',different:'Banishing Blade (170%); Freezing Blizzard (185%)'},
  {tier:'L',label:'Large',modifier:200,example:'Breakthrough',id:'SK_ADSN_ADSN_M_2',different:'Kacrack +1 (220%)'},
  {tier:'XL',label:'Extra Large',modifier:240,example:'Scorch +1',id:'SK_DQTC_EC_SLIM_C_04B',different:'Flare (260%)'},
  {tier:'XXL',label:'Double Extra Large',modifier:275,example:'Bird-Tiger Lasso Strike',id:'SK_SMN_LW_CHCB1_01'},
  {tier:'Max',label:'Maximum',modifier:275,example:'Dark Messenger (Diabolos)',id:'SK_SMN_DABL',different:'Apex Execution (320%); Black Mage Flare (322%)'}
]);
const proposalDamageTierFor=tier=>proposalDamageTiers.find(row=>row.tier===tier);
function proposalDamageDescription(value) {
  return value.replace(/\bDmg \((Min|XS|S|M|L|XL|XXL|Max)\)/g,(match,tier)=>{
    const row=proposalDamageTierFor(tier);
    return row?'Dmg ('+row.modifier+'%, '+tier+')':match;
  });
}
function damageTierGuide() {
  const body=proposalDamageTiers.map(({tier,label,modifier,example,different})=>
    '<tr><th scope="row">'+e(tier)+'</th><td>'+e(label)+'</td><td>'+e(modifier)+'%</td><td>'+e(example)+'</td><td>'+e(different||'—')+'</td></tr>').join('');
  return layout('Damage tiers','<div class="canvas effect-guide-canvas reference-catalog"><div class="pagebar"><a href="/effects-guide">Effects Guide</a></div>'+
    workshopHero('Damage tiers')+'<section class="article"><h2>Damage letter values</h2>'+
    '<p class="prose">These are the Workshop defaults for custom designs that only specify a damage letter. They match existing max-level ability records, but a single letter does not encode one exact value in the game. Min and XS share a Workshop default, as do Max and XXL. These labels are not hard limits or interchangeable in the original descriptions. For an archived ability, use its own recorded modifier.</p>'+
    '<div class="damage-tier-scroll" role="region" aria-label="Damage tier reference" tabindex="0"><table class="damage-tier-table">'+
    '<thead><tr><th scope="col">Tier</th><th scope="col">Meaning</th><th scope="col">Default</th><th scope="col">Archive match</th><th scope="col">Other values with this letter</th></tr></thead>'+
    '<tbody>'+body+'</tbody></table></div>'+
    '<p class="prose">The percentage is the base ability modifier before conditional bonuses, chains, or defenses; it is not final damage or a separate multiplier for each hit.</p></section>'+
    '<section class="article ability-other-scales" id="other-scales"><h2>Other ability scales</h2>'+
    '<p class="prose">Use the exact record first. The same letter can describe different formulas or amounts.</p>'+
    teamTable(['Effect','Number to read','Archive examples'],[
      ['CT Up','Percent of the full gauge added','S: +20% or +25%'],
      ['CT Down','Percent of current CT removed, when specified','S: 15% or 20%'],
      ['HP recovery','MAG-based potency or % of Max HP','M: 210 MAG potency or 40% Max HP'],
      ['Restore AP (20)','Flat AP restored immediately','+20 AP, up to Max AP'],
      ['AP Auto-Restore','% of Max AP per tick, with duration','S/M/L examples: 5%/10%/25% per tick'],
      ['TP recovery','Flat TP or % of Max TP','S examples: 15% or 25% Max TP'],
      ['Revive / Reraise','% of Max HP on return; success chance is separate','Reraise XS/M/L examples: 20%/40%/50% of Max HP']
    ],'Ability number scales')+'</section></div>','/effects-guide');
}

// One mechanic, multiple entry points; a reference inventory is not a recommendation.
const areaPenMechanicName='Area Attack Res Piercing Rate';
function areaPenMechanicHref(unit='',hit=''){
  const query=new URLSearchParams({mechanic:'area-pen'});
  if(unit)query.set('unit',unit);
  if(hit)query.set('hit',hit);
  return '/effects-guide?'+query;
}
const areaPenMechanicLabel=value=>/^(?:Area (?:Attack |Atk )?Res Piercing(?: Rate)?|Area Pen)(?:[\s+−()-]|$)/i.test(String(value??''));
function areaPenLink(label,unit=''){
  return '<a class="wiki-link" href="'+e(areaPenMechanicHref(unit))+'">'+e(label)+'</a>';
}
function areaPenRoots(unit){
  const ids=new Set();
  const add=x=>{if(typeof x==='string')ids.add(x);else if(Array.isArray(x))x.forEach(add);};
  add(unit.archive?.abilityIds);add(unit.abilityIds);add(Object.values(unit.formationAbilityIds||{}));
  add((unit.masteryAbilityIds||[]).slice(-1));add(unit.dreamEnhancements?.abilityIds);
  return [...new Set([...ids].map(id=>unit.resolvedAbilityIds?.[id]||id))];
}
function areaPenRootRows(id,abilities,effects){
  const rows=[],seen=new Set();
  const visit=(key,audience='',trail=[])=>{
    const seenKey=key+'|'+audience;
    if(seen.has(seenKey))return;
    seen.add(seenKey);
    const skill=Object.hasOwn(abilities,key)?abilities[key]:null;
    if(skill){
      for(const scope of ['self','target'])for(const buff of skill.effectIds?.[scope]||[]){
        const recipient=scope==='self'||skill.data?.target===0?'caster':[2,10].includes(skill.data?.target)?'allies':'target';
        visit(buff,trail.length?audience:recipient,[...trail,key]);
      }
      return;
    }
    const effect=Object.hasOwn(effects,key)?effects[key]:null;
    for(const f of sourceEffectFields(effect)){
      if(f.type===369&&f.calc===1&&Number.isFinite(f.value)&&f.value!==0&&!effect?.workshopPlaytest&&!abilities[id]?.workshopPlaytest){
        const root=abilities[id],attack=areaPenAttackLane(root);
        const phase=trail.length!==1?'Linked effect':[0,1,7,8].includes(root?.data?.type)?
          attack&&f.timing===1?'Before this hit':attack&&f.timing===2?'After this hit':'On cast':
          root?.data?.type===3&&root?.data?.slot===3?'Equipped support':'Recorded passive or unlock';
        rows.push({id,value:f.value,recipient:audience,phase,key,trail,turns:f.turns,conditions:f.conditions,
          source:effect?.liveBalance||root?.liveBalance?'Workshop overlay':'Archive'});
      }
      if(f.calc===30&&[512,526].includes(f.type)&&f.linkedId)visit(f.linkedId,audience,[...trail,key]);
    }
  };
  visit(id);return rows;
}
function areaPenAttackLane(ability){
  const d=ability?.data;
  if(!d||!(abilityDamageModifier(d)>0)||d.eff_dst)return null;
  return nativeAttackResistanceClass(d);
}
async function renderAreaPenMechanic(url,db){
  const [units,abilities,effects,gear,cards]=await Promise.all([
    listApiUnits(db),tableData('abilities'),tableData('effects'),equipmentIndex(),cardIndex()
  ]);
  const visible=units.filter(u=>u.archive&&u.workshop?.slug&&catalog.has(u.workshop.slug)&&
    !omittedFromUnitBrowser.has(u.workshop.slug)&&!isTestVariant(u.workshop)).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  const slug=url.searchParams.get('unit')||'',selected=visible.find(u=>u.workshop.slug===slug);
  const requested=url.searchParams.get('hit')||'',hit=['area','unit'].includes(requested)?requested:'';
  const cache=new Map(),fromRoot=id=>{
    if(!cache.has(id))cache.set(id,areaPenRootRows(id,abilities,effects));
    return cache.get(id);
  };
  const entries=visible.map(unit=>{const roots=areaPenRoots(unit);return {unit,roots,rows:roots.flatMap(fromRoot)};});
  const inspected=entries.find(entry=>entry.unit===selected),all=entries.filter(entry=>entry.rows.length),
    who=all.filter(entry=>entry.rows.some(row=>row.value>0));
  const list=(rows,render)=>'<ul>'+rows.map(row=>'<li>'+render(row)+'</li>').join('')+'</ul>';
  const disclosure=(label,html)=>'<details><summary>'+e(label)+'</summary>'+html+'</details>';
  const abilityName=id=>playerArchiveName(abilityNames[id]||abilities[id]?.name,'')||id;
  const proof=row=>e(abilityName(row.id)+' · '+(row.value>0?'+':'')+row.value+' · '+row.phase+' · '+(row.recipient||'recipient unconfirmed')+
    (row.turns?' · '+row.turns+' turns':'')+' · '+row.source)+disclosure('Source record','<p>'+e([...row.trail,row.key].join(' → '))+'</p>'+
    (row.conditions?.length?'<p>Recorded conditions: '+e(row.conditions.join(', '))+'</p>':''));
  const sources=(records,kind)=>Object.values(records).flatMap(item=>{
    const matches=item.effects?.filter(row=>areaPenMechanicLabel(row.name)&&Number.isFinite(row.value)&&row.value!==0)||[];
    return matches.length?[{kind,item,matches}]:[];
  });
  const browse=(rows,noun)=>disclosure(rows.length+' '+noun,list(rows,({kind,item,matches})=>
    '<a href="'+e(itemPath(kind,item))+'">'+e(item.name)+'</a> · '+matches.map(row=>
      e((row.value>0?'+':'')+row.value+' ('+row.scope.join(', ')+')')).join('; ')));
  const moves=inspected?.roots.filter(id=>areaPenAttackLane(abilities[id]))||[];
  const verdict=!selected?(slug?'No matching public unit.':'Choose a unit and a hit type.'):
    hit==='unit'?'Area Pen does not change the Unit Res lane.':
    hit!=='area'?'Choose a hit type to check which defense applies.':
    !moves.some(id=>areaPenAttackLane(abilities[id])==='area')?'No verified HP-damaging Area attack was found in this kit. Equipped actions can change the build.':
    inspected.rows.some(row=>row.value>0&&row.recipient==='caster')?'This kit has an Area attack and a recorded self source. Check whether that source is active for the hit.':
    'This kit has an Area attack, but no positive self source was found here. Items, cards or allies can still grant it.';
  const option=(key,label,wanted)=>'<option value="'+e(key)+'"'+(key===wanted?' selected':'')+'>'+e(label)+'</option>';
  const form='<form method="get" action="/effects-guide"><input type="hidden" name="mechanic" value="area-pen"><label>Unit <select name="unit">'+
    option('','Choose a public unit','')+visible.map(u=>option(u.workshop.slug,u.name,slug)).join('')+'</select></label> '+
    '<label>Hit type <select name="hit">'+[['','Choose a hit type'],['area','Area'],['unit','Unit']].map(([k,v])=>option(k,v,hit)).join('')+'</select></label> '+
    '<button class="button client-enamel" type="submit">Check</button></form>';
  return layout(areaPenMechanicName,'<div class="canvas effect-guide-canvas reference-catalog"><section class="listing">'+workshopReferenceHeading('/effects-guide',areaPenMechanicName)+
    '<p><a href="/effects-guide">All effects</a></p>'+
    '<section class="effect-guide-card"><h2>What does it change?</h2><p>Area Pen bypasses a portion of the target’s positive Area Attack Res on an Area hit. It does not bypass Unit Res, DEF, or other damage reduction.</p><p>Example: 25 Area Pen treats 40 Area Attack Res as 30 on that hit.</p></section>'+
    '<section class="effect-guide-card"><h2>Does it apply to my build?</h2>'+form+'<p>'+e(verdict)+'</p>'+
    (selected?'<p><a href="'+e(pathFor(selected.workshop))+'">'+e(selected.name)+' dossier</a> · <a href="/party-formation?unit='+e(selected.id)+'">Open in Formation</a></p>'+
      (moves.length?disclosure(moves.length+' verified damaging actions',list(moves,id=>e(abilityName(id)+' · '+areaPenAttackLane(abilities[id])))):'')+
      (inspected.rows.length?list(inspected.rows,proof):''):'')+'</section>'+
    '<section class="effect-guide-card"><h2>Who has it?</h2>'+disclosure(who.length+' public unit kits with a positive source',list(who,x=>areaPenLink(x.unit.name,x.unit.workshop.slug)))+'</section>'+
    '<section class="effect-guide-card"><h2>What grants it?</h2><p>Separate recorded sources, not loadout totals. Negative amounts reduce piercing.</p>'+
    disclosure(all.length+' recorded unit kits',all.map(x=>disclosure(x.unit.name,list(x.rows,proof))).join(''))+
    browse(sources(gear,'equipment'),'equipment records')+browse(sources(cards.records,'vision-cards'),'Vision Card records')+'</section></section></div>','/effects-guide');
}
