// Commander is a separate slot and stacking layer, not a deployed unit.
// Exact condition records join to the server's base and enhanced skill IDs.
// JP mode numbers are retained for provenance, not used as live-server gates.
const commanderAllModes=new Set(['UN_LW_P_GRSR_04','UN_LW_P_MONT']);
// Private-server client, Lv. 140 Commander Abilities, verified in-game.
const guardianOfArdra='UN_LW_P_MONT_10';
const guardianCommanderScopes={1:{all:true},2:{elementIds:[3]},3:{jobGroups:['SWA','BSW','GUN']}};
function commanderEffectScope(id,group){
  if(id===guardianOfArdra)return guardianCommanderScopes[group];
  return commanderConditions.profiles[id]?.groups[group];
}
function commanderActionMatch(action,unit){
  if(!action)return false;
  const scope=action.scope;
  if(!scope)return null;
  if(scope.side==='enemy')return false; // Preview has no opposing roster.
  if(scope.all)return true;
  const main=unit?.jobs?.[0]?.id;
  const groups=main&&workshopJobGroups.byJob[main];
  const job=scope.jobGroups?(groups?.length?scope.jobGroups.some(g=>groups.includes(g)):null):true;
  const element=scope.elementIds?(unit?.elementIds?.length?scope.elementIds.some(n=>unit.elementIds.includes(n)):null):true;
  if(job===false||element===false)return false;
  return job===null||element===null?null:true;
}
function commanderScopeLabel(scope){
  if(!scope)return '';
  if(scope.all)return 'All allies';
  return scope.jobGroups?.map(g=>workshopJobGroups.labels[g]).join(' / ')||
    scope.elementIds?.map(n=>elements[n-1]).join(' / ')|| (scope.side==='enemy'?'Enemy units':'');
}
const commanderGroupInput=/^(?:0|[123](?:,[123]){0,2})$/;
function commanderReport(member,party,mode){
  const id=member.params.get('commander');
  const profile=id&&Object.hasOwn(commanderData.profiles,id)?commanderData.profiles[id]:null;
  if(!profile)return null;
  const name=commanderData.names[id];
  const duplicate=party.some(row=>row.items.unit?.id===id);
  const enhanced=member.params.get('commander-rank')!=='120';
  const manual=member.params.get(teamKey(member.number,'commander-effects'));
  const scope=Number(member.params.get('commander-mode'));
  const baseAction=profile.actions[enhanced?'enhanced':'base']||null;
  const sourceAction=commanderConditions.profiles[id]?.action;
  const action=baseAction&&sourceAction?{...baseAction,scope:{...sourceAction,side:baseAction.scope?.side||'ally'}}:baseAction;
  const modeUnavailable=id===guardianOfArdra&&mode!==1;
  const verifiedMode=id===guardianOfArdra?mode===1:commanderAllModes.has(id)||commanderConditions.profiles[id]?.jpMode===0;
  const overridden=!!(manual&&commanderGroupInput.test(manual)&&scope===mode);
  const groupMatches=Object.fromEntries(Object.keys(profile.groups).map(group=>{
    const effectScope=commanderEffectScope(id,group);
    return [group,(duplicate||modeUnavailable)?false:overridden?manual.split(',').includes(group):
      effectScope?commanderActionMatch({scope:effectScope},member.items.unit):null];
  }));
  const eligibleGroups=Object.keys(groupMatches).filter(group=>groupMatches[group]===true);
  const groups=overridden||verifiedMode?eligibleGroups:[];
  const entries=[];
  for(const [group,record] of Object.entries(profile.groups)){
    const rows=new Map();
    for(const tier of enhanced?['base','enhanced']:['base']){
      const skill=record[tier];
      for(const data of skill.buffs){
        for(const row of sourceEffectFields({data})){
          const key=JSON.stringify([row.type,row.calc,row.tags,row.linkedId,row.conditions,row.timing,row.turns,data.continues||[]]);
          const prior=rows.get(key)||{...row,value:0,records:[],conditional:!!(row.linkedId||row.conditions.length||row.timing||row.turns||data.continues?.length)};
          prior.records.push({skill:skill.id,buff:data.iname,value:row.value??null,tier});
          if(Number.isFinite(row.value)&&prior.value!==null)prior.value+=row.value;else prior.value=null;
          rows.set(key,prior);
        }
      }
    }
    for(const row of rows.values()){
      // The client labels this row Frostbite Res, despite the old generic type-502 label.
      const stat=id===guardianOfArdra&&group==='1'&&row.type===502&&row.calc===3?'frz':null;
      const name=stat?'Frostbite Res':commanderEffectLabel(row);
      entries.push({...row,name,...(stat?{stat}:{}),group:Number(group),applies:groups.includes(group),
        modeled:!row.tags.length&&!row.conditional&&Number.isFinite(row.value)});
    }
  }
  return {id,name,mode,enhanced,duplicate,groups,eligibleGroups,groupMatches,verifiedMode,modeUnavailable,scope:groups.length?(manual&&scope===mode?'confirmed by player':'client verified'):'not applied',
    sourceSha256:commanderData.sha256,action,entries};
}
function commanderEffectLabel(row){
  const {type,calc,tags}=row;
  const killer=type===120||type===126||type===130?{101:'Man Eater',102:'Esper Killer',103:'Beast Killer',104:'Demon Killer',105:'Dragon Killer',107:'Avian Killer',109:'Aquatic Killer',110:'Machina Killer',112:'Reaper Killer',113:'Stone Killer'}[tags[0]]:null;
  return killer?(type===130?'Magic ':type===126?'Physical ':'')+killer:
    permanentAilments[type]?.[1]&&calc===3?permanentAilments[type][1]+' Res':
    permanentCombatLabels[permanentCombatKey(type,calc)]||dossierOffense(type,calc,tags)?.[1]||
    (type===50&&calc===3?'All Elemental Res':({151:'Initial AP',502:'Single-hit Resistance',532:'Physical Dmg Reduction for Wider Attack Area',533:'Magic Dmg Reduction for Wider Attack Area',511:'Damage Reduction vs. target species',535:'Additional effect (not verified)'})[type]||spellEffectName(type,calc)||'Untranslated effect');
}
function commanderPortrait(id){
  return id?rosterPortraitFor({slug:id.toLowerCase().replaceAll('_','-')}):null;
}
function commanderSelect(params,mirror=false){
  const id=params.get('commander');
  const art=commanderPortrait(id),name=commanderData.names[id];
  const select='<select '+(mirror?'data-formation-commander hidden':'name="commander" hidden')+'><option value="">None</option>'+
    Object.entries(commanderData.names).sort((a,b)=>a[1].localeCompare(b[1],'en')).map(([value,label])=>{
      const src=commanderPortrait(value);
      return '<option value="'+e(value)+'"'+(src?' data-portrait="/art/'+e(src)+'"':'')+(id===value?' selected':'')+'>'+e(label)+'</option>';
    }).join('')+'</select>';
  return '<div class="commander-picker"><button type="button" class="commander-tile" data-open-commander aria-haspopup="dialog" aria-label="'+
    e(name?'CMDR: Change commander to '+name:'CMDR: Choose a commander')+'" title="'+e(name||'Choose a commander')+'"><b>CMDR</b><img data-commander-portrait alt="" width="56" height="56"'+
    (art?' src="/art/'+e(art)+'"':' hidden')+'><span data-commander-empty'+(art?' hidden':'')+' aria-hidden="true">+</span></button>'+
    '<button type="button" class="loadout-remove-x" data-commander-clear aria-label="Remove commander" title="Remove commander"'+(name?'':' hidden')+'>×</button>'+select+'</div>';
}
function commanderPickerData(members,mode){
  const party=members.filter(m=>m.items.unit).map(m=>({slot:m.number,id:m.items.unit.id,name:teamName(m.items.unit),portrait:partyUnitPortrait(m.items.unit)}));
  const representative=members.find(m=>m.items.unit)||{...members[0],items:{unit:{id:''}}};
  const actual=representative.params.get('commander');
  const rows=Object.entries(commanderData.names).map(([id,name])=>{
    const reportFor=original=>{
      const params=new URLSearchParams(original.params);
      params.set('commander',id);
      if(id!==actual){params.delete(teamKey(original.number,'commander-effects'));params.delete('commander-rank');}
      return commanderReport({...original,params},members,mode===4?2:mode);
    };
    const report=reportFor(representative);
    const portrait=commanderPortrait(id);
    const targetGroups=members.filter(m=>m.items.unit).map(m=>({slot:m.number,matches:reportFor(m).groupMatches}));
    const effectGroups=Object.keys(commanderData.profiles[id].groups).map(group=>({
      group:Number(group),restriction:commanderScopeLabel(commanderEffectScope(id,group)),
      targets:targetGroups.filter(p=>p.matches[group]===true).map(p=>p.slot),
      complete:targetGroups.every(p=>p.matches[group]!==null)
    }));
    const targets=targetGroups.filter(p=>Object.values(p.matches).includes(true)).map(p=>p.slot);
    // A recipient can count in both sections. Never use the current
    // allied party as a stand-in for enemy-targeted actions.
    const actionMatches=members.filter(m=>m.items.unit).map(m=>({slot:m.number,match:commanderActionMatch(report.action,m.items.unit)}));
    const abilityTargets=report.duplicate||report.modeUnavailable?[]:actionMatches.filter(p=>p.match===true).map(p=>p.slot);
    const effectComplete=effectGroups.every(g=>g.complete);
    const abilityComplete=report.duplicate||actionMatches.every(p=>p.match!==null);
    const targetCount=effectGroups.reduce((count,g)=>count+g.targets.length,abilityTargets.length);
    return {id,name,portrait:portrait?'/art/'+portrait:null,slot:party.find(p=>p.id===id)?.slot||null,targets,effectGroups,
      abilityTargets,targetCount,countComplete:effectComplete&&abilityComplete,activeInMode:!report.modeUnavailable,
      mode:id===guardianOfArdra?'Quest':report.verifiedMode?'All':'Unverified on this server',
      action:report.action?{name:report.action.name,description:report.action.description,
        restriction:commanderScopeLabel(report.action.scope),side:report.action.scope?.side}:null,
      effects:report.entries.map(row=>({name:row.name,group:row.group,amount:Number.isFinite(row.value)?signedAmount(row.value)+(row.calc===2||spellPercent.has(row.type)?'%':''):'—'}))
    };
  });
  return {party,rows};
}
function renderCommanderPicker(){
  return '<dialog class="commander-dialog" closedby="any" aria-labelledby="commander-selection-title"><header class="client-modal-title">'+
    '<h2 id="commander-selection-title">Commander Selection</h2><div class="picker-title-actions"><button type="button" class="button client-enamel" data-commander-picker-clear hidden>× Remove selection</button><form method="dialog"><button class="button client-enamel" aria-label="Close Commander Selection">×</button></form></div></header>'+
    '<div class="commander-dialog-layout"><section class="commander-controls" aria-label="Commander filters"><div class="commander-toolbar">'+
    '<label>Commander name <input type="search" data-commander-query autocomplete="off"></label><label><input type="checkbox" data-commander-targets-only> Verified targets only</label>'+
    '<fieldset class="commander-sort"><legend class="sr-only">Sort commanders</legend><label><input type="radio" name="commander-sort" value="targets" checked><span>Effect Matches</span></label><label><input type="radio" name="commander-sort" value="name"><span>Name</span></label></fieldset></div></section><aside class="commander-preview" data-commander-preview aria-label="Commander preview" aria-live="polite"></aside>'+
    '<section class="commander-choices" aria-label="Commander results"><p data-commander-status role="status"></p><div class="commander-choice-grid" data-commander-grid aria-label="Available commanders"></div>'+
    '<footer class="commander-set"><div><strong data-commander-name></strong><span data-commander-mode-label></span></div><button type="button" class="button client-enamel" data-commander-set disabled>Set commander</button></footer></section></div></dialog>';
}
function renderCommanderReport(report){
  if(!report)return '';
  const hint=report.duplicate?'The same unit cannot be both Commander and deployed. No Commander effects applied.':
    report.modeUnavailable?'This Commander only applies in Quest.':
    report.groups.length?'Included effects stack with other sources.':
    report.eligibleGroups.length?'Job or element matches, but this mode is unverified on the server. Effects are not added unless confirmed.':
    'No recipient match is verified for this preview. Recorded bonuses are shown but not added.';
  return '<section class="team-report party-commander-report"><h3>Commander · '+e(report.name)+'</h3><p>'+e(hint)+'</p>'+
    teamTable(['Group','Effect','Amount','Applies'],report.entries.map(row=>[
      row.group,row.name,Number.isFinite(row.value)?signedAmount(row.value)+(row.calc===2||spellPercent.has(row.type)?'%':''):'—',
      row.applies?(row.modeled?'Included or listed by source':'Shown separately'):'Not applied']),'Commander effects')+
    (report.action&&!report.modeUnavailable?'<h4>'+e(report.action.name)+'</h4><p><strong>Triggered in battle.</strong> '+e(report.action.description||'The archive does not provide the localized trigger.')+'</p>':'')+'</section>';
}
