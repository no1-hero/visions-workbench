'use strict';

// Tactician build 44, SkillExecuter.GetAvoidRate: Blinded is condition 5.
// Its grant value (37) increases the target's computed Avoid, not a hit-roll multiplier.
function wbelNativeBlindHit(input, potency){
  if(input.guaranteed&&!input.nullified)return 100;
  const {dex,luck,accuracy,targetAgi,targetLuck,evasion,bonus=0,facing='front'}=input;
  if(![dex,luck,accuracy,targetAgi,targetLuck,evasion,bonus,potency].every(Number.isFinite)||
    [dex,luck,targetAgi,targetLuck,potency].some(x=>x<0))return null;
  const pow100=(v,exponent)=>Math.floor(Math.fround(Math.fround(v**Math.fround(exponent))*100));
  const term=(v,exponent,weight)=>Math.trunc(weight*pow100(v,exponent)/10000);
  const hit=term(dex,.2,5500)+term(luck,.96,50)+accuracy+bonus+(({front:0,side:15,back:30})[facing]??0);
  const avoid=term(targetAgi,.9,110)+term(targetLuck,.96,50)+evasion;
  const effectiveAvoid=Math.max(-999,Math.min(999,avoid+Math.trunc(avoid*potency/100)));
  return Math.max(0,Math.min(100,Math.max(-999,Math.min(999,hit))-effectiveAvoid));
}
const waKitWindows={
  UN_LW_P_DRZA:{evade:60,typed:{5:60},nullified:true,note:'Utsusemi + Sign of Safeguarding'},
  UN_LW_P_FALM:{evade:60,typed:{5:60},nullified:true,note:'Utsusemi + Sign of Safeguarding'},
  UN_LW_P_DRIS:{evade:25,typed:{1:25},agi:25,basicAgi:66,note:'Deterrent Subterfuge + Shadow Dance (before two damage events)'},
  UN_FF7_P_YUFE:{evade:25,typed:{2:30},agi:30,basicAgi:62,nullified:true,note:'Subterfuge (Operative or ally) + Bloodbath + Brumal Form+'},
  UN_FFX2_P_RIKK:{evade:25,agi:25,basicAgi:62,note:'Cheer up!; select Guaranteed Hit nullification only after the below-70% damage trigger'}
};
const waRoot=document.querySelector('[data-wbel-accuracy]');
const waFmt=x=>Number.isFinite(x)?x.toLocaleString('en-US',{maximumFractionDigits:1}):'—';
const waNodes=(tag,props={},...children)=>{
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(props)){
    if(key==='text')node.textContent=value;
    else if(key==='class')node.className=value;
    else node.setAttribute(key,value);
  }
  node.append(...children);return node;
};
const waAvoid=s=>1.1*s.spd**.9+.5*s.luk**.96+s.avd;
const waAccuracy=s=>55*s.dex**.2+.5*s.luk**.96+s.hit;
const waFilterStorage='workshop.wbel.accuracy.filters.v1';
function waReadFilters(storage){
  try{
    const state=JSON.parse(storage.getItem(waFilterStorage)??'null');
    return state&&typeof state==='object'&&!Array.isArray(state)?state:null;
  }catch{return null;}
}
function waStoreFilters(storage,state){
  try{if(state)storage.setItem(waFilterStorage,JSON.stringify(state));else storage.removeItem(waFilterStorage);}catch{}
}
const waLayerLabels={
  supports:'Equipped passives',tmr:'TMR item',stones:'Stone rolls',stoneSets:'Stone sets',stonePerks:'Stone perks',
  esperRaw:'Esper raw stats',esperBoard:'Esper board',gear:'Gear raw stats',gearBestowed:'Gear bestowed',
  mainParty:'Main party VC',subParty:'Sub party VC',mainCardRaw:'Main VC raw',
  mainCardBestowed:'Main VC bestowed',subCardBestowed:'Sub VC bestowed',extraBestowed:'Extra Accuracy allowance'
};
function waLayerStats(recipe,enabled){
  if(!recipe?.base)return null;
  if(!enabled)return recipe.stats??recipe.high;
  const s={...recipe.base};
  for(const [id,patch] of Object.entries(recipe.layers))if(enabled.has(id))for(const [key,value] of Object.entries(patch))s[key]=(s[key]??0)+value;
  return s;
}

function waFormationExport(row, recipe, stats, enabled, context={}){
  if(!row?.id||!stats||!Object.values(stats).some(Number.isFinite))return null;
  const q=new URLSearchParams({mode:'4',inspect:'1',unit:row.id,reincarnation:'max','elder-awoken':'0','vision-mastery':'0'});
  const enabledLayer=id=>!enabled||enabled.has(id);
  const layers=Object.entries(recipe?.layers??{}).map(([id,delta])=>({label:waLayerLabels[id]??id,delta,on:enabledLayer(id)}));
  const snapshot={v:1,unit:row.id,side:context.side==='defender'?'Defender':'Attacker',source:context.source??'Comparable build projection',stats,
    base:recipe?.base??row.base??{},layers,notes:context.notes??[],gear:[]};
  // Observed or manually supplied totals can coexist with the recipe. They do not prove gear.
  if(recipe&&context.equip!==false){
    if(recipe.tmr&&enabledLayer('tmr')){q.set('gear3',recipe.tmr.id);snapshot.gear.push(recipe.tmr.name);}
    if(recipe.esperId&&enabledLayer('esperRaw')){q.set('esper',recipe.esperId);q.set('esper-stage','3');snapshot.gear.push(recipe.esper);}

    if(recipe.gearItem&&enabledLayer('gear')&&enabledLayer('gearBestowed')){
      const g=recipe.gearItem;q.set('gear1',g.id);q.set('gear1-type',g.id+':'+g.type);snapshot.gear.push(g.name+' (Aim)');
    }
    if(q.has('esper')&&recipe.esperBoard&&enabledLayer('esperBoard')){
      q.set('esper-board',recipe.esperBoard.nodes.join(','));snapshot.gear.push(recipe.esper+' board ('+recipe.esperBoard.spent+' SP)');
    }
    for(const card of recipe.cards??[]){
      const main=card.slot==='Main', available=main?(enabledLayer('mainCardRaw')||enabledLayer('mainCardBestowed')):enabledLayer('subCardBestowed');
      if(available){q.set(main?'card1':'card2',card.id);snapshot.gear.push(card.name);}
    }
    if(enabledLayer('supports'))(recipe.supportIds??[]).slice(0,2).forEach((id,i)=>{q.set('support'+(i+1),id);snapshot.gear.push(recipe.supports?.[i]??id);});
    if(recipe.subAgi&&enabledLayer('subParty'))snapshot.notes.push('Ally VC candidate: '+recipe.subAgi.name+' (+'+recipe.subAgi.percent+'% AGI if eligible).');
  }
  q.set('wb-projection',JSON.stringify(snapshot));
  return '/party-formation?'+q;
}

function waAssess(row,target,{facing='front',nullified=false,allAp=false,gear=0,specialist=false,attacker=null,blind=0,kit=false,typed={},investment=false,enabled=null}={}){
  const base=investment?waLayerStats(row.investment,enabled):(specialist&&row.accuracy?row.accuracy.stats:row.base);
  const manual=attacker?.id===row.id?attacker.values:null;
  const stats=base&&manual?{...base,...Object.fromEntries(Object.entries(manual).filter(([key])=>key!=='availableAp'))}:base;
  if(!stats||!target)return {normal:null,best:null,flag:'Unknown',alts:[],verified:false};
  const hitInput={dex:stats.dex,luck:stats.luk,accuracy:stats.hit+gear+(kit&&row.id==='UN_LW_P_HYOO'?30:0),targetAgi:target.spd,targetLuck:target.luk,
    evasion:target.avd,facing,nullified};
  const score=(input,type)=>{const x={...input,evasion:input.evasion+(typed[type]??0)};return blind?wbelNativeBlindHit(x,blind):forecastHitChance(x)?.value??null;};
  const normal=score(hitInput,row.moves.find(m=>m.slot==='Basic')?.attackType);
  const opening=Number.isFinite(row.opening)?Math.floor(stats.ap*row.opening/100):null;
  const ap=manual?.availableAp??(allAp?stats.ap:opening);
  const tested=row.moves.map(move=>({...move,hit:score({...hitInput,bonus:move.bonus,guaranteed:move.gh},move.attackType),
    usable:move.ap===0||(Number.isFinite(ap)?move.ap<=ap:null)}));
  const alts=tested.filter(m=>m.gh);
  const attacks=tested.filter(m=>m.usable===true&&Number.isFinite(m.hit));
  const best=attacks.sort((a,b)=>b.hit-a.hit||Number(a.slot==='Basic')-Number(b.slot==='Basic')||a.ap-b.ap||a.name.localeCompare(b.name,'en'))[0]??null;
  const unknownAp=!Number.isFinite(ap)&&tested.some(m=>m.ap>0);
  const flag=normal===null||!best||unknownAp?'Unknown':
    best.hit===0?'Accuracy failure':normal===0?'Normal hit fails · option found':'Scored';
  return {normal,best,flag,alts,tested,ap,verified:normal!==null&&Boolean(best)&&!unknownAp,manual:Boolean(manual&&Object.keys(manual).length),attackScore:waAccuracy({...stats,hit:hitInput.accuracy})};
}

function waCounterCategory(r){
  if(r.flag==='Unknown'||!Number.isFinite(r.best?.hit))return 'unknown';
  if(r.best.hit===0)return 'zero';
  if(!r.nullified&&r.tested?.some(m=>m.usable===true&&m.gh&&m.hit===100))return 'sure';
  if(r.normal===0)return 'rescued';
  return 'normal';
}
const waCounterLabels={
  zero:'No AP-ready hit',sure:'Guaranteed Hit available',rescued:'Move hits when ordinary attack cannot',
  normal:'Ordinary attack can hit',unknown:'Unknown'
};
const waHitBands=[
  ['0%',x=>x===0],['1–24%',x=>x>0&&x<25],['25–49%',x=>x>=25&&x<50],
  ['50–74%',x=>x>=50&&x<75],['75–99%',x=>x>=75&&x<100],['100%',x=>x===100],
  ['Unknown',x=>!Number.isFinite(x)]
];
function waChartSummary(data,kind){
  if(kind==='counter')return Object.entries(waCounterLabels).map(([id,label])=>[label,data.filter(r=>waCounterCategory(r)===id).length]);
  return waHitBands.map(([label,test])=>[label,data.filter(r=>test(r.normal)).length,
    data.filter(r=>test(r.flag==='Unknown'?null:r.best?.hit)).length]);
}
function waChartBars(data,kind){
  const rows=waChartSummary(data,kind), denominator=data.length;
  const note=kind==='counter'?'One category per unit. A Guaranteed Hit move must be affordable and survive nullification.':
    'Each series counts the same roster. Unknown stays separate from 0%.';
  const tip=waNodes('p',{text:note+' '+denominator+' filtered rows, including all pages.'});
  if(!denominator)return waNodes('div',{class:'wa-chart-content'},tip,waNodes('p',{text:'No matching units to chart.'}));
  const series=kind==='counter'?['Count']:['Ordinary','Best AP-ready'];
  const grid=waNodes('div',{class:'wa-chart-bars',role:'img','aria-label':series.join(' and ')+' counts by category; exact counts below'});
  const table=waNodes('table',{class:'wa-chart-table','aria-label':'Chart values'},
    waNodes('thead',{},waNodes('tr',{},...['Category',...series].map(t=>waNodes('th',{scope:'col',text:t})))));
  const body=waNodes('tbody',{});
  for(const [label,...values] of rows){
    grid.append(waNodes('div',{class:'wa-chart-band','aria-hidden':'true'},waNodes('span',{text:label}),waNodes('div',{class:'wa-chart-strips'},
      ...values.map((v,i)=>{
        const fill=waNodes('i',{class:'wa-chart-fill lane-'+i});fill.style.width=(100*v/denominator)+'%';
        return waNodes('span',{class:'wa-chart-track',title:series[i]+': '+v+' of '+denominator},fill,waNodes('b',{text:v}));
      }))));
    body.append(waNodes('tr',{},waNodes('th',{scope:'row',text:label}),...values.map(v=>waNodes('td',{text:v}))));
  }
  table.append(body);
  return waNodes('div',{class:'wa-chart-content'},tip,...(kind==='bands'?[waNodes('p',{class:'wa-chart-series'},waNodes('span',{text:'Ordinary'}),waNodes('span',{text:'Best AP-ready'}))]:[]),grid,waNodes('details',{},waNodes('summary',{text:'Exact chart values'}),table));
}
function waScoreScatter(data,reverse){
  const label=reverse?'Evasion score':'Accuracy score';
  const known=data.filter(r=>Number.isFinite(r.rating)&&Number.isFinite(r.best?.hit)&&r.flag!=='Unknown');
  if(!known.length)return waNodes('p',{text:'No scored rows for this chart.'});
  const min=Math.floor(Math.min(...known.map(x=>x.rating))/10)*10,max=Math.max(min+10,Math.ceil(Math.max(...known.map(x=>x.rating))/10)*10);
  const svgNode=(tag,props={},...children)=>{
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,v] of Object.entries(props)){if(key==='text')n.textContent=v;else n.setAttribute(key,v);}
    n.append(...children);return n;
  };
  const svg=svgNode('svg',{viewBox:'0 0 430 210',role:'img','aria-label':label+' against best AP-ready hit chance. '+known.length+' plotted units.'});
  const x=n=>55+350*(n-min)/(max-min),y=n=>175-145*n/100;
  for(const pct of [0,25,50,75,100]){
    svg.append(svgNode('line',{x1:55,x2:405,y1:y(pct),y2:y(pct),class:'wa-scatter-grid'}),
      svgNode('text',{x:48,y:y(pct)+4,'text-anchor':'end',text:pct+'%'}));
  }
  for(const v of [min,(min+max)/2,max])svg.append(svgNode('text',{x:x(v),y:193,'text-anchor':'middle',text:v}));
  svg.append(svgNode('text',{x:225,y:208,'text-anchor':'middle',text:label}));
  const table=waNodes('table',{class:'wa-chart-table','aria-label':'Exact chart points'},
    waNodes('thead',{},waNodes('tr',{},...['Unit','Tier',label,'Best hit'].map(t=>waNodes('th',{scope:'col',text:t})))));
  const body=waNodes('tbody',{});
  for(const r of known){
    const px=x(r.rating),py=y(r.best.hit),tier=r.row.tier,attrs={class:'wa-point tier-'+tier};
    const point=tier===2?svgNode('rect',{...attrs,x:px-3,y:py-3,width:6,height:6}):
      tier===3?svgNode('path',{...attrs,d:'M '+px+' '+(py-4)+' L '+(px+4)+' '+(py+3)+' L '+(px-4)+' '+(py+3)+' Z'}):
        svgNode('circle',{...attrs,cx:px,cy:py,r:3.3});
    point.append(svgNode('title',{text:r.row.name+': '+waFmt(r.rating)+' / '+r.best.hit+'%'}));svg.append(point);
    body.append(waNodes('tr',{},waNodes('th',{scope:'row',text:r.row.name}),waNodes('td',{text:tier??'-'}),
      waNodes('td',{text:waFmt(r.rating)}),waNodes('td',{text:r.best.hit+'%'})));
  }
  table.append(body);
  return waNodes('div',{class:'wa-chart-content'},waNodes('p',{text:'Best AP-ready hit % by '+label.toLowerCase()+'. '+known.length+' plotted; '+(data.length-known.length)+' unknown or not scored. A standing score is not hit chance.'}),
    svg,waNodes('p',{class:'wa-chart-key',text:'Tier 1: circles · Tier 2: squares · Tier 3: triangles'}),
    waNodes('details',{},waNodes('summary',{text:'Exact chart points'}),waNodes('div',{class:'wa-chart-point-table'},table)));
}

function waInit({rows,tiers,controls,version,archive}){
  const panel=waRoot, state={view:'specialist',page:0,reverse:false,failure:'all',chart:'bands'};const pageSize=16;
  const nav=panel.parentElement.querySelector('.wa-wbel-navigation'), desktop=matchMedia('(min-width: 821px)');
  const syncNav=()=>{if(nav)nav.open=desktop.matches;};
  syncNav();desktop.addEventListener('change',syncNav);
  const baseRows=rows.filter(r=>r.base);
  if(!baseRows.length){panel.textContent='No verified baseline builds in this snapshot.';return;}
  const el=(tag,props,...children)=>waNodes(tag,props,...children);
  const select=(label,items,labelText)=>{
    const s=el('select',{'aria-label':label});
    for(const [value,text] of items)s.append(el('option',{value,text}));
    return [s,el('label',{},labelText??label,s)];
  };
  const [target,targetLabel]=select('Evasion target',baseRows.map(r=>[r.id,r.name]));
  const [fixedAttacker,fixedAttackerLabel]=select('Fixed attacker',baseRows.filter(r=>r.investment).map(r=>[r.id,r.name]));
  if([...fixedAttacker.options].some(o=>o.value==='UN_LW_P_HYOO'))fixedAttacker.value='UN_LW_P_HYOO';
  const defaultAttacker=fixedAttacker.value;
  const powerful=r=>waAvoid(r.defenderInvestment?.high??r.base);
  target.value=[...baseRows].sort((a,b)=>powerful(b)-powerful(a)||a.name.localeCompare(b.name,'en'))[0].id;
  const tweak=el('fieldset',{class:'wa-overrides'},el('legend',{text:'Defender'}));
  const offsets={};let sharedAccuracy;
  for(const [key,name,min,max] of [['spd','Target AGI',0,9999],['luk','Target Luck',0,9999],['avd','Target Evasion',-999,999],['acc','Add Accuracy to all attackers',-999,999]]){
    const input=el('input',{type:'number',min,max,step:'1','aria-label':name,placeholder:'Use baseline'});
    offsets[key]=input;if(key==="acc"){sharedAccuracy=el("label",{},name,input);continue;}tweak.append(el('label',{},name,input));
  }
  const attackerOverride=el('fieldset',{class:'wa-overrides'},el('legend',{text:'Attacker'}));
  const customToggle=el('button',{type:'button',text:'Custom attacker','aria-expanded':'false','aria-controls':'wa-custom-inputs'});
  const customInputs=el('div',{class:'wa-custom-inputs',id:'wa-custom-inputs',hidden:''});
  const customHelp=el('p',{class:'wa-custom-help',text:'Enter the final displayed stats. No roster build, shared Accuracy, or equipment layers are added.'});
  const customFields={};
  for(const [id,label,min,max] of [['dex','Custom DEX',0,9999],['luk','Custom Luck',0,9999],['hit','Custom Accuracy',-999,999]]){
    const field=el('input',{type:'number',min,max,step:'1','aria-label':label});
    customFields[id]=field;customInputs.append(el('label',{},label.replace('Custom ',''),field));
  }
  const attackTypes=[['','General only'],['1','Slash'],['2','Pierce'],['3','Strike'],['4','Missile'],['5','Magic']];
  let customType='';
  const customTypeButtons=el('div',{class:'wa-custom-types',role:'group','aria-label':'Custom attack type'});
  const updateCustomType=id=>{
    customType=id;
    for(const chip of customTypeButtons.children)chip.setAttribute('aria-pressed',String(chip.dataset.attackType===id));
  };
  for(const [id,label] of attackTypes){
    const chip=el('button',{type:'button',text:label,'data-attack-type':id,'aria-pressed':String(!id)});
    chip.onclick=()=>{updateCustomType(id);changed();};customTypeButtons.append(chip);
  }
  customInputs.append(customTypeButtons);
  const customClear=el('button',{type:'button',text:'Clear custom attacker'});
  customInputs.append(customHelp,customClear);
  attackerOverride.append(customToggle,customInputs);
  let customActive=false;
  function setCustom(on){
    customActive=on;customInputs.hidden=!on;
    customToggle.setAttribute('aria-expanded',String(on));
    changed();
  }
  customToggle.onclick=()=>{setCustom(!customActive);if(customActive)customFields.dex.focus();};
  customClear.onclick=()=>{for(const input of Object.values(customFields))input.value='';updateCustomType('');setCustom(false);customToggle.focus();};
  const [attackerPicker,attackerLabel]=select('Attacker to override',[['','None / baseline'],...baseRows.map(r=>[r.id,r.name])]);
  attackerOverride.append(attackerLabel);
  const manualFields={};
  for(const [key,name,min,max] of [['dex','Attacker DEX',0,9999],['luk','Attacker Luck',0,9999],['hit','Attacker Accuracy',-999,999],['availableAp','Current attacker AP',0,999]]){
    const input=el('input',{type:'number',min,max,step:'1','aria-label':name,placeholder:'Use baseline'});
    input.disabled=true;manualFields[key]=input;attackerOverride.append(el('label',{},name,input));
  }
  if(sharedAccuracy)attackerOverride.append(sharedAccuracy);
  const overrideDialog=el('dialog',{class:'wa-override-dialog','aria-labelledby':'wa-override-title'},
    el('h2',{id:'wa-override-title',text:'Override matchup stats'}),
    el('p',{text:'Blank fields use the current build. Overrides change hit forecasts, not benchmark membership.'}),
    el('div',{class:'wa-override-grid'},tweak,attackerOverride));
  const openOverride=el('button',{type:'button',text:'Override stats',class:'wa-control-row','aria-haspopup':'dialog'});
  const doneOverride=el('button',{type:'button',text:'Done'});
  openOverride.onclick=()=>overrideDialog.showModal();
  doneOverride.onclick=()=>overrideDialog.close();
  overrideDialog.addEventListener('close',()=>openOverride.focus());
  const overrideHead=el('div',{class:'wa-override-actions'},overrideDialog.querySelector('h2'),doneOverride);
  const overrideBody=el('div',{class:'wa-override-body'},...overrideDialog.childNodes);
  overrideDialog.append(overrideHead,overrideBody);
  const formationLinks=new Map();
  let importedAttack=null;
  const formationControls=el('fieldset',{class:'wa-overrides wa-formation-import'},el('legend',{text:'Verify a Formation build'}));
  const formationEntry=el('input',{type:'text','aria-label':'Formation link',placeholder:'Paste a Workshop Formation link'});
  const formationFeedback=el('p',{role:'status',class:'wa-formation-status'});
  const formationLoad=role=>async()=>{
    try{
      const value=formationEntry.value.trim();
      if(!value)throw Error('Paste a Formation link first.');
      const link=new URL(value,location.origin);
      if(!['http:','https:'].includes(link.protocol)||link.username||link.password||
        !['/party-formation','/unit-builder','/party-formation-beta'].includes(link.pathname.replace(/\/$/,'')))throw Error('That is not a Workshop Formation link.');
      const id=link.searchParams.get('unit');
      if(!id||(role==='defender'?target.value!==id:!baseRows.some(r=>r.id===id)))throw Error(role==='defender'?'Slot 1 must match the chosen defender.':'Slot 1 must contain a legal attacker.');
      const requested=new URLSearchParams(link.search);
      requested.set('view','formation');
      formationFeedback.textContent='Checking Formation stats…';
      const response=await fetch('/wbel/accuracy?'+requested,{credentials:'same-origin'});
      const result=await response.json();
      if(!response.ok)throw Error(result.error??'Formation could not resolve this build.');
      if(role==='defender'&&target.value!==result.id)throw Error('Defender changed. Apply the matching Formation again.');
      const fields=Object.fromEntries(result.stats.filter(r=>Number.isFinite(r.value)).map(r=>[r.key,r.value]));
      if(role==='defender'){
        for(const key of ['spd','luk','avd'])offsets[key].value=fields[key]??(key==='avd'?0:'');
        formationLinks.set(result.id,result);
      }else{
        attackerPicker.value=result.id;
        for(const [key,input] of Object.entries(manualFields)){input.disabled=false;input.value=fields[key]??(key==='hit'?0:'');}
        importedAttack=result;
      }
      formationFeedback.textContent='Loaded Formation stats. '+(result.unresolved?.length?'Formation still flags '+result.unresolved.length+' unresolved notes.':'No unresolved Formation notes.');
      changed();
    }catch(error){formationFeedback.textContent=error.message;}
  };
  const loadDefender=el('button',{type:'button',text:'Load defender'});
  const loadAttacker=el('button',{type:'button',text:'Load attacker'});
  loadDefender.onclick=formationLoad('defender');loadAttacker.onclick=formationLoad('attacker');
  formationControls.append(el('label',{},'Formation link',formationEntry),el('div',{class:'wa-formation-actions'},loadDefender,loadAttacker),formationFeedback);
  overrideBody.append(formationControls);
  const check=(label,checked=false)=>{
    const box=el('input',{type:'checkbox','aria-label':label});
    box.checked=checked;return [box,el('label',{class:'wa-check'},box,label)];
  };
  let useCapture=false;
  const captureButton=el('button',{type:'button',text:'Use screenshot totals','aria-pressed':'false',hidden:''});
  captureButton.onclick=()=>{useCapture=!useCapture;changed();};
  const defenderSource=el('details',{class:'wa-method wa-source'});
  const defenderSourceHeading=el('summary',{text:'Defender sources'});
  defenderSource.append(defenderSourceHeading);
  const [nullify,nullifyLabel]=check('Target nullifies Guaranteed Hit');
  const [fullAp,fullApLabel]=check('Show attacks at full AP (later window)');
  const isSpecialist=r=>Boolean(r.base&&(r.inherent>=20||(r.accuracy?.gain??0)>=20));
  const enabled=new Set(Object.keys(waLayerLabels));
  const scoreOf=r=>{const s=waLayerStats(r?.investment,enabled);return s?waAccuracy(s):null;};
  const layerFilters=el('details',{class:'wa-method wa-layers wa-control-row'},el('summary',{text:'Investment layers'}));
  const layerStatus=el('p',{class:'wa-layer-status',role:'status'});
  const layerOff=el('p',{class:'wa-layer-off',hidden:''});
  const layerChecks=el('div',{class:'wa-layer-chips',role:'group','aria-label':'Toggle investment layers'});
  const layerButtons=new Map();
  const groups=[
    ['Unit and truststones',['supports','tmr','stones','stoneSets','stonePerks']],
    ['Esper and gear',['esperRaw','esperBoard','gear','gearBestowed','extraBestowed']],
    ['Vision Cards',['mainParty','subParty','mainCardRaw','mainCardBestowed','subCardBestowed']]
  ];
  for(const [heading,ids] of groups){
    const set=el('fieldset',{},el('legend',{text:heading}));
    layerChecks.append(set);
    for(const id of ids){
      const label=waLayerLabels[id];
    const button=el('button',{type:'button',text:label,'aria-pressed':'true'});
    button.onclick=()=>{if(enabled.has(id))enabled.delete(id);else enabled.add(id);changed();};
      layerButtons.set(id,button);set.append(button);
    }
  }
  const restore=el('button',{type:'button',text:'Restore full investment'});
  restore.onclick=()=>{for(const id of Object.keys(waLayerLabels))enabled.add(id);changed();};
  layerFilters.append(layerStatus,layerChecks,restore);
  const modelLabel=()=>enabled.size===layerButtons.size?'Full investment':'Selected layers';
  const anchors=rows.filter(r=>r.reviewedFailure&&Number.isFinite(scoreOf(r)));
  const benchmarkNote=el('p',{class:'wa-target'});
  function benchmark(){
    const cutoff=anchors.length?Math.max(...anchors.map(scoreOf)):null;
    benchmarkNote.textContent=cutoff===null?'Benchmark unavailable.':
      modelLabel()+' benchmark: '+anchors.map(r=>r.name+' '+waFmt(scoreOf(r))).join(' / ')+
      '. At/below '+waFmt(cutoff)+' matches.';
    return cutoff;
  }
  const blindButton=el('button',{type:'button',text:'Blind landed',class:'wa-control-row','aria-pressed':'false','data-wa-blind':''});
  const blindStrengths=[
    [20,'Initial rank only','Shadow in the Moonlight at initial strength','67%'],
    [50,'Standard max strength','Shadow in the Moonlight (max)','67%'],
    [60,'Initial rank only','Windstorm+ / Gloombound Trinity at initial strength','40% / 25%'],
    [80,'Strong max strength','Windstorm+ / Gloombound Trinity (max)','40% / 25%'],
  ];
  const [potency,potencyLabel]=select('Blind strength',blindStrengths.map(([n,stage])=>[n,n+' · '+stage]));potency.value='50';potency.disabled=true;
  const [kit,kitLabel]=check('Apply sourced kit buffs');
  blindButton.onclick=()=>{const on=blindButton.getAttribute('aria-pressed')==='true';blindButton.setAttribute('aria-pressed',String(!on));potency.disabled=on;changed();};
  const [facing,facingLabel]=select('Facing',[['front','Front'],['side','Side (+15)'],['back','Back (+30)']]);
  const [tier,tierLabel]=select('Tier',[['','All legal tiers'],['1','Tier 1'],['2','Tier 2'],['3','Tier 3']]);
  const q=el('input',{type:'search','aria-label':'Find a unit or main job',placeholder:'Name or main job',maxlength:'120'});
  const tabs=el('div',{class:'wa-tabs',role:'group','aria-label':'Accuracy report'});
  const viewNames={specialist:'Accuracy specialists',other:'Non-accuracy report',failures:'Accuracy Failures'};
  const defenseNames={specialist:'Evasion specialists',other:'Non-evasion report',failures:'Hard to hit'};
  const currentViewName=()=>(state.reverse?defenseNames:viewNames)[state.view];
  const isEvader=r=>Boolean(r.base&&((r.evade?.gain??0)>=20||(r.evadeInherent??0)>=20||(waKitWindows[r.id]?.evade??0)>=25));
  const directions=el('div',{class:'wa-direction',role:'group','aria-label':'Matchup direction'});
  const directionButtons=new Map();
  for(const [key,name] of [[false,'Compare attackers'],[true,'Compare defenders']]){
    const button=el('button',{type:'button',text:name,'aria-pressed':String(!key)});
    button.onclick=()=>{state.reverse=key;state.view='specialist';state.failure='all';changed();};
    directionButtons.set(key,button);directions.append(button);
  }
  const categoryNote=el('p',{class:'wa-category-note'});
  const reasons=el('div',{class:'wa-failure-reasons',role:'group','aria-label':'Filter by reason',hidden:''});
  const reasonNames={all:'All flagged',modeled:'No AP-ready hit',reviewed:'WBEL-reviewed',benchmark:'At/below benchmark'};
  const reasonMatches=(r,k)=>k==='all'?r.row.reviewedFailure||r.flag==='Accuracy failure'||r.benchmark:
    k==='modeled'?r.flag==='Accuracy failure':k==='reviewed'?r.row.reviewedFailure:k==='benchmark'&&r.benchmark;
  const reasonButtons=new Map();
  for(const [key,name] of Object.entries(reasonNames)){
    const b=el('button',{type:'button',text:name,'aria-pressed':String(key==='all')});
    b.onclick=()=>{state.failure=key;changed();};
    reasonButtons.set(key,b);reasons.append(b);
  }
  const compactViews={specialist:'Specialists',other:'Non-specialists',failures:'Failures'};
  for(const [view,name] of Object.entries(viewNames)){
    const button=el('button',{type:'button',text:compactViews[view],'aria-label':name,'aria-pressed':String(state.view===view),'data-wa-tab':view});
    button.onclick=()=>{state.view=view;state.failure='all';changed();};tabs.append(button);
  }
  const provenance=el('p',{class:'team-footnote',text:'WBEL roster snapshot: '+version+' (not live-checked). Workshop archive: '+(archive??'loaded Worker')+'. Legal snapshot counts: T1 '+tiers[1]+', T2 '+tiers[2]+', T3 '+tiers[3]+'.'});
  const blindList=el('details',{class:'wa-method wa-blind-list'},el('summary',{text:'Blind strength reference'}),
    el('p',{text:'All positive values in the installed game’s Blind Buff rows, at initial or max strength. The trigger chance shown is for the example, before Faith and resistance. Training records are not WBEL balance examples.'}));
  const blindRows=blindStrengths.map(([n,stage,move,p])=>{
    const use=el('button',{type:'button',text:String(n),'aria-label':'Use Blind strength '+n});
    use.onclick=()=>{potency.value=String(n);potency.disabled=false;blindButton.setAttribute('aria-pressed','true');changed();};
    return el('tr',{},el('th',{scope:'row'},use),el('td',{text:stage}),el('td',{text:move}),el('td',{text:p}));
  });
  blindList.append(el('div',{class:'wa-table-wrap'},el('table',{class:'wa-table','aria-label':'Blind strengths and example infliction rates'},
    el('thead',{},el('tr',{},...['Strength','Where it appears','Example','Base infliction'].map(text=>el('th',{scope:'col',text})))),el('tbody',{},...blindRows))));
  const summary=el('p',{class:'wa-summary',role:'status','data-wa-summary':''});
  const exportNotice=el('p',{class:'wa-export-notice',role:'status',hidden:''});
  const customResult=el('section',{class:'wa-custom-result','aria-label':'Custom attacker result',hidden:''});
  const selected=el('p',{class:'wa-target','data-wa-target':''});
  const note=el('details',{class:'wa-method'},el('summary',{text:'How this report scores a matchup'}),
    el('p',{text:'Blind landed uses the installed game’s calculation: add the Blind strength percent of calculated target avoidance, then subtract avoidance from Accuracy. Strength is not the chance to inflict Blind. Sourced kit buffs are a concurrent window; entered stats should be standing totals if this toggle is on. Conditional reactions and unverified ally or card bonuses are not auto-applied.'}),
    el('p',{text:'A specialist has at least +20 native flat Accuracy from standing kit beyond reincarnation or from one supported, equippable Accuracy passive. The specialist view equips that one tested passive; non-specialists use the no-support baseline. Guaranteed Hit alone does not make a specialist. This is an audit definition, not a league ruling.'}),
    el('p',{text:'Comparable defender builds use max jobs and boards, max reincarnation, standing passives, archive-filtered wearer card bonuses and the same stated investment allowances for every unit. The projection is not a claim about a unique equipped setup. Recorded screenshot totals are used as shown, without assigning them to unpictured items, cards, Espers or stones. Kit buffs and Guaranteed Hit nullification must be selected separately; these settings do not prove the capture conditions. Opening AP checks AP affordability only; terrain, reach, action order and AI priority still need match evidence. Main-job attacks, basic attacks, J25 and Limit Break are checked separately. Subjobs and linked/conditional attacks are not scored.'}),
    el('p',{text:'Modeled accuracy failure means the ordinary forecast and every scored AP-ready attack are 0% in the selected scenario. WBEL-reviewed accuracy failures are marked separately; a playable hit rate in one scenario does not clear them. A 0% ordinary forecast with a viable move is a separate flag. Missing evidence is Unknown, not a failure. Low nonzero odds are not hard failures. All forecasts start from the archived unit build. Attackers use max Madeen raw stats, verified supports and eligible personal Vision Card effects. Gear, board and party allowances are labeled separately; these comparable budgets do not prove a simultaneously equippable team. Turning off layers recomputes the projected stats and benchmark. AGI is shown but is not part of the attacker Hit formula. Benchmark membership is independent of opponent, Blind, AP and guaranteed hit; matchup columns show those separately. This is not a predicted win rate. No 450% aggregate or balance change is applied.'}),
    ...(controls.length?[el('p',{text:'Excluded examples: '+controls.map(x=>x.name+' ('+x.eligibility+')').join('; ')})]:[]));
  const graph=el('div',{class:'wa-results','data-wa-results':''});
  const charts=el('section',{class:'wa-charts wa-control-row',id:'wa-chart-detail','aria-label':'Matchup charts',hidden:''});
  const showCharts=el('button',{type:'button',text:'Charts','aria-label':'Compare with charts','aria-expanded':'false','aria-controls':'wa-chart-detail'});
  const chartMenu=el('div',{class:'wa-chart-menu',role:'group','aria-label':'Chart type'});
  const chartPanel=el('div',{class:'wa-chart-panel'});
  const chartButtons=new Map();
  let drawChart=()=>{};
  for(const [key,name] of [['bands','Hit-rate bands'],['counter','Counterplay'],['score','Score vs. hit']]){
    const b=el('button',{type:'button',text:name,'aria-pressed':String(key==='bands')});
    b.onclick=()=>{state.chart=key;drawChart();};
    chartButtons.set(key,b);chartMenu.append(b);
  }
  charts.append(chartMenu,chartPanel);
  let chartOpen=false;
  showCharts.onclick=()=>{
    chartOpen=!chartOpen;
    charts.hidden=!chartOpen;showCharts.setAttribute('aria-expanded',String(chartOpen));
    if(chartOpen)drawChart();
  };
  const table=el('table',{class:'wa-table','aria-label':'Exact hit chance report'});
  const tbody=el('tbody');
  const exactSubject=el('th',{scope:'col',text:'Attacker'});
  table.append(el('thead',{},el('tr',{},exactSubject,...['Ordinary','Best scored attack','Result'].map(text=>el('th',{scope:'col',text})))),tbody);
  const csv=el('button',{type:'button',text:'Export','aria-label':'Export filtered CSV'});
  const prev=el('button',{type:'button',text:'‹','aria-label':'Previous page'}),next=el('button',{type:'button',text:'›','aria-label':'Next page'}),pageText=el('span',{'aria-live':'polite'});
  prev.onclick=()=>{state.page--;render();};next.onclick=()=>{state.page++;render();};
  const filterState=el('div',{class:'wa-filter-state',hidden:''});
  const filterCue=el('span',{class:'wa-filter-cue'});
  const resetFilters=el('button',{type:'button',text:'Reset filters'});
  const filterFeedback=el('p',{class:'wa-filter-feedback','aria-live':'polite',hidden:''});
  filterState.append(filterCue,resetFilters);
  const scenario=el('details',{class:'wa-method wa-control-row'},el('summary',{text:'Matchup conditions'}),
    el('div',{class:'wa-controls'},facingLabel,tierLabel,fullApLabel,nullifyLabel,kitLabel),el('div',{class:'wa-blind-row'},blindButton,potencyLabel),blindList);
  const exactTable=el('details',{class:'wa-method wa-exact-data'},el('summary',{text:'Exact moves and sources'}),
    el('div',{class:'wa-table-wrap',tabindex:'0','aria-label':'Scrollable exact results'},table));
  exactTable.open=false;
  let renderExact=()=>{};
  exactTable.addEventListener('toggle',()=>{if(exactTable.open)renderExact();});
  const findCaption=el('span',{text:'Find attacker'});
  panel.replaceChildren(directions,el('div',{class:'wa-report-header'},tabs,filterState),categoryNote,reasons,el('div',{class:'wa-controls wa-primary-controls'},targetLabel,fixedAttackerLabel,
    el('label',{},findCaption,q),openOverride),el('div',{class:'wa-investment-row'},layerFilters,layerOff),filterFeedback,scenario,overrideDialog,selected,customResult,benchmarkNote,summary,
    el('div',{class:'wa-pages'},prev,pageText,next,csv,showCharts),exportNotice,charts,graph,exactTable,defenderSource,provenance,note);
  const changed=()=>{state.page=0;exportNotice.hidden=true;filterFeedback.hidden=true;render();saveFilters();};
  for(const node of [nullify,fullAp,facing,tier,potency,kit,fixedAttacker])node.addEventListener('change',changed);
  const targetInputs=[offsets.spd,offsets.luk,offsets.avd], targetDrafts=new Map();
  let targetId=target.value;
  const defaultTarget=target.value;
  let storage;
  try{storage=window.localStorage;}catch{}
  const saved=storage?waReadFilters(storage):null;
  const applySelect=(control,value)=>{if(typeof value==='string'&&[...control.options].some(o=>o.value===value))control.value=value;};
  function filterValues(){
    return {view:state.view,reverse:state.reverse,pinned:fixedAttacker.value,failure:state.failure,target:target.value,q:q.value.trim().slice(0,120),tier:tier.value,facing:facing.value,
      fullAp:fullAp.checked,nullify:nullify.checked,kit:kit.checked,capture:useCapture,
      blind:blindButton.getAttribute('aria-pressed')==='true',strength:potency.value,
      off:Object.keys(waLayerLabels).filter(id=>!enabled.has(id))};
  }
  function dirtyFilters(f){
    return f.view!=='specialist'||f.reverse||f.pinned!==defaultAttacker||f.failure!=='all'||f.target!==defaultTarget||Boolean(f.q)||Boolean(f.tier)||f.facing!=='front'||
      f.fullAp||f.nullify||f.kit||f.capture||f.blind||f.strength!=='50'||f.off.length>0;
  }
  function saveFilters(){
    const current=filterValues();
    if(storage)waStoreFilters(storage,dirtyFilters(current)?current:null);
  }
  if(saved){
    if(Object.hasOwn(viewNames,saved.view))state.view=saved.view;
    state.reverse=saved.reverse===true;
    if(Object.hasOwn(reasonNames,saved.failure))state.failure=saved.failure;
    applySelect(fixedAttacker,saved.pinned);
    applySelect(target,saved.target);targetId=target.value;
    applySelect(tier,saved.tier);applySelect(facing,saved.facing);applySelect(potency,saved.strength);
    if(typeof saved.q==='string')q.value=saved.q.slice(0,120);
    fullAp.checked=saved.fullAp===true;
    if(saved.target===target.value){
      nullify.checked=saved.nullify===true;kit.checked=saved.kit===true;
      useCapture=saved.capture===true&&Boolean(baseRows.find(r=>r.id===target.value)?.recordedTarget);
    }
    blindButton.setAttribute('aria-pressed',String(saved.blind===true));
    potency.disabled=saved.blind!==true;
    if(Array.isArray(saved.off))for(const id of saved.off)enabled.delete(id);
  }
  resetFilters.onclick=()=>{
    state.view='specialist';state.reverse=false;state.failure='all';fixedAttacker.value=defaultAttacker;
    if(target.value!==defaultTarget){target.value=defaultTarget;target.onchange();}
    q.value='';tier.value='';facing.value='front';fullAp.checked=false;nullify.checked=false;kit.checked=false;useCapture=false;
    blindButton.setAttribute('aria-pressed','false');potency.value='50';potency.disabled=true;
    for(const id of Object.keys(waLayerLabels))enabled.add(id);
    changed();
    filterFeedback.textContent='Filters reset. Entered stats are unchanged.';
    filterFeedback.hidden=false;
    q.focus();
  };
  target.onchange=()=>{
    targetDrafts.set(targetId,targetInputs.map(input=>input.value));
    targetId=target.value;
    const draft=targetDrafts.get(targetId)??[];
    targetInputs.forEach((input,i)=>{input.value=draft[i]??'';});
    nullify.checked=false;
    kit.checked=false;
    useCapture=false;
    changed();
  };

  for(const node of [q,...Object.values(offsets),...Object.values(manualFields),...Object.values(customFields)])node.addEventListener('input',changed);
  attackerPicker.onchange=()=>{importedAttack=null;for(const input of Object.values(manualFields)){input.value='';input.disabled=!attackerPicker.value;}changed();};
  const read=(key,fallback)=>{
    const field=offsets[key];return field.value===''||!field.validity.valid?fallback:field.valueAsNumber;
  };
  let exportRows=[],exportContext={},customExport=null;
  const line=(label,value)=>{
    const fill=el('span',{class:'wa-fill '+(value===0?'wa-zero':'')});
    if(Number.isFinite(value))fill.style.width=value+'%';
    return el('div',{class:'wa-bar'},el('span',{class:'wa-bar-label',text:label}),
      el('span',{class:'wa-track','aria-hidden':'true'},fill),el('strong',{text:Number.isFinite(value)?value+'%':'Unknown'}));
  };
  const formatMove=m=>m?m.name+' · '+m.slot+' · '+m.ap+' AP'+(m.gh?' · Guaranteed Hit':''):'Not scored';
  function render(){
    const cutoff=benchmark();
    const prefs=filterValues();
    const flags=[prefs.tier?'T'+prefs.tier:null,prefs.facing!=='front'?(prefs.facing==='side'?'Side facing':'Back facing'):null,
      prefs.fullAp?'Full AP':null,prefs.nullify?'No Guaranteed Hit':null,prefs.kit?'Kit buffs':null,
      prefs.capture?'Screenshot':null,prefs.blind?'Blind '+prefs.strength:null].filter(Boolean);
    filterState.hidden=!dirtyFilters(prefs);
    filterCue.textContent=flags.length?flags.join(' · '):'';
    for(const [id,button] of layerButtons)button.setAttribute('aria-pressed',String(enabled.has(id)));
    layerStatus.textContent=enabled.size+' of '+layerButtons.size+' layers on. Applies to both projected builds. Screenshot totals and entered stats are not decomposed.';
    const disabledLayers=[...layerButtons.keys()].filter(id=>!enabled.has(id));
    layerOff.hidden=!disabledLayers.length;
    layerOff.textContent='Layers off: '+disabledLayers.map(id=>waLayerLabels[id]).join(', ')+'.';
    restore.disabled=disabledLayers.length===0;
    const reverse=state.reverse, specialist=state.view==='specialist', failures=state.view==='failures';
    for(const [side,btn] of directionButtons)btn.setAttribute('aria-pressed',String(side===reverse));
    targetLabel.hidden=reverse;fixedAttackerLabel.hidden=!reverse;
    findCaption.textContent=reverse?'Find defender':'Find attacker';
    exactSubject.textContent=reverse?'Defender':'Attacker';
    const names=reverse?defenseNames:viewNames;
    for(const btn of tabs.children){
      const key=btn.dataset.waTab;
      btn.setAttribute('aria-pressed',String(key===state.view));btn.setAttribute('aria-label',names[key]);
      btn.title=reverse?(key==='specialist'?'At least +20 standing or support Evasion, or a sourced +25 kit buff':key==='other'?'Other defenders':'Defenders holding all scored AP-ready attacks to 0%'):(key==='specialist'?'At least +20 standing or support Accuracy, beyond reincarnation':key==='other'?'Other attackers':'Review flags, benchmark matches and modeled misses');
      btn.textContent=reverse&&key==='failures'?'Hard to hit':compactViews[key];
    }
    categoryNote.textContent=reverse?(failures?'Only defenders holding all scored AP-ready attacks to 0%.':specialist?
      'Specialists: +20 standing or passive Evasion, or a sourced +25 kit buff.':'Other defenders: not classified as Evasion specialists.'):
      (failures?'Review flags, benchmark matches and modeled 0% are distinct.':specialist?
      'Specialists: at least +20 standing or support Accuracy.':'Other attackers: no verified +20 Accuracy lane.');
    reasons.hidden=reverse||!failures;
    categoryNote.hidden=!failures;
    const t=baseRows.find(r=>r.id===target.value)??baseRows[0];
    const recorded=useCapture?t.recordedTarget:null, model=t.defenderInvestment;
    const projected=waLayerStats(model,enabled), native=recorded?.stats??projected??t.base;
    const buildSource=recorded?'WBEL Balance screenshot: '+recorded.file:model?'Comparable build projection ('+modelLabel()+')':'Workshop baseline only; comparable build unavailable';
    const fromOverride=targetInputs.some(x=>x.value!==''&&x.validity.valid);
    const attached=formationLinks.get(t.id);
    const formationStats=attached&&['spd','luk','avd'].every(k=>Number(offsets[k].value)===(attached.stats.find(r=>r.key===k)?.value??0)&&offsets[k].value!=='')?attached:null;
    const sourceLabel=formationStats?'Imported Formation stats (mode '+formationStats.mode+')':fromOverride?'Manual override on '+buildSource:buildSource;
    const sourceNote='';
    captureButton.hidden=!t.recordedTarget;
    captureButton.setAttribute('aria-pressed',String(Boolean(recorded)));
    captureButton.textContent=recorded?'Return to comparable build':'Use screenshot totals';
    const formationLedger=attachment=>el('details',{class:'wa-method'},el('summary',{text:'Formation source breakdown'}),
      ...attachment.stats.map(stat=>el('p',{text:stat.name+' '+stat.value+': '+stat.sources.map(x=>x.source+' '+(x.value>0?'+':'')+x.value).join('; ')})),
      ...(attachment.unresolved??[]).map(x=>el('p',{text:x.name+': '+x.reason})));
    const lineFor=s=>s.spd+' AGI / '+s.luk+' Luck / '+s.avd+' Evasion';
    const labels={spd:'AGI',dex:'DEX',luk:'Luck',hit:'Accuracy',avd:'Evasion',ap:'AP'};
    const statDeltas=patch=>Object.entries(patch).filter(([,v])=>v).map(([id,v])=>(v>0?'+':'')+v+' '+(labels[id]??id)).join(', ')||'No change';
    const ledger=recipe=>el('ul',{class:'wa-layer-ledger'},...Object.entries(recipe.layers).filter(([,v])=>Object.values(v).some(Boolean)).map(([id,patch])=>
      el('li',{},el('strong',{text:waLayerLabels[id]??id}),': '+statDeltas(patch)+(enabled.has(id)?'':' (off)'))));
    defenderSource.replaceChildren(defenderSourceHeading,...(formationStats?[formationLedger(formationStats)]:[]),
      ...(model?[el('p',{text:'Full projection, before buffs: '+lineFor(model.high)+'. With +45 gear: '+lineFor(model.low)+'.'}),ledger(model),
      el('p',{text:'Archive: '+model.esper+' (3-star max/R10), '+model.cards.map(x=>x.slot+' '+x.name+' ['+x.id+']').join('; ')+'. Equipped passives: '+(model.supports.join(', ')||'None verified')+'.'}),
      ...model.cards.map(card=>el('p',{text:card.slot+' VC: '+(card.raw?'raw AGI +'+card.raw.spd+', Luck +'+card.raw.luk+'; ':'')+
        (card.bestowed.map(b=>(b.value>=0?'+':'')+b.value+(b.calc===2?'%':'')+' '+({26:'AGI',27:'Luck',156:'Evasion'}[b.type])+' ['+b.buff+']').join(', ')||'no eligible standing AGI, Luck or Evasion bestowed')})),
      el('p',{text:model.tmr?'TMR raw AGI: +'+model.tmr.rawAgi+' ('+model.tmr.name+' ['+model.tmr.id+']). Speed stones: +3 raw AGI and +3 set AGI. Projected AGI assumes this slot is the raw gear winner.':'No eligible +8 AGI reference TMR mapped. Speed stones still contribute +6 AGI.'}),
      el('p',{text:'Shared inputs: 25 main / 13 sub party Evasion, 22 Esper board allowance, 45-58 gear, +6 AGI/+5 Evasion Speed stones, and Luck stones plus 42/21% party Luck. Gear and board amounts are budget assumptions, not named equipment or a proved board path.'})]:[]),
      ...(model?.subAgi?[el('p',{text:'Sub party AGI: '+model.subAgi.percent+'% from '+model.subAgi.name+(model.subAgi.elder?' (Elder)':'')+' ['+model.subAgi.buff+']; +'+model.subAgi.value+' AGI if the ally card is equipped.'})]:[]),
      ...(t.recordedTarget?[el('p',{text:'Original WBEL Balance '+t.recordedTarget.file+': '+lineFor(t.recordedTarget.stats)+'. The capture is a cross-check, not part of the projection.'}),captureButton]:[el('p',{text:'No verified screenshot for this unit.'})]));
    const window=kit.checked?waKitWindows[t.id]:null;
    const agiBuff=Math.round((window?.basicAgi??0)*(window?.agi??0)/100);
    const effective={spd:read('spd',native.spd)+agiBuff,luk:read('luk',native.luk),avd:read('avd',native.avd)+(window?.evade??0)};
    benchmarkNote.hidden=reverse||!failures;
    const eligible=rows.filter(r=>r.base&&(failures||(reverse?isEvader(r):isSpecialist(r))===specialist));
    const missing=reverse?[]:rows.filter(r=>!r.base);
    const matching=[...eligible,...(specialist?[]:missing)].filter(r=>
      (!tier.value||r.tier===Number(tier.value))&&[r.name,r.job??''].join(' ').toLocaleLowerCase().includes(q.value.trim().toLocaleLowerCase()));
    const attacker=attackerPicker.value?{id:attackerPicker.value,values:Object.fromEntries(Object.entries(manualFields).filter(([,n])=>n.value!==''&&n.validity.valid).map(([k,n])=>[k,n.valueAsNumber]))}:null;
    if(attacker&&importedAttack?.id===attacker.id){const ap=importedAttack.stats.find(row=>row.key==='ap')?.value;if(Number.isFinite(ap))attacker.values.ap=ap;}
    const scope={facing:facing.value,nullified:nullify.checked||Boolean(window?.nullified),allAp:fullAp.checked,gear:read('acc',0),specialist,attacker,kit:kit.checked,typed:window?.typed??{},blind:blindButton.getAttribute('aria-pressed')==='true'?Number(potency.value):0};
    const entered=Object.entries(customFields);
    const ready=customActive&&entered.every(([,input])=>input.value!==''&&input.validity.valid);
    customExport=null;customResult.hidden=reverse||!customActive;
    if(customActive&&!reverse){
      const heading=el('h3',{text:'Custom attacker'});
      const edit=el('button',{type:'button',text:'Edit stats'});
      edit.onclick=()=>{openOverride.click();customFields.dex.focus();};
      const header=el('div',{class:'wa-custom-result-head'},heading,edit);
      const report=el('p',{role:'status',class:'wa-custom-report'});
      if(ready){
        const {dex,luk,hit}=Object.fromEntries(entered.map(([id,field])=>[id,field.valueAsNumber]));
        const typedEvasion=scope.typed[Number(customType)]??0;
        const chance=wbelNativeBlindHit({dex,luck:luk,accuracy:hit,targetAgi:effective.spd,targetLuck:effective.luk,
          evasion:effective.avd+typedEvasion,facing:scope.facing},scope.blind);
        const type=attackTypes.find(([key])=>key===customType)?.[1]??'General only';
        report.textContent=waFmt(dex)+' DEX / '+waFmt(luk)+' Luck / '+waFmt(hit)+' Accuracy | '+type+
          (typedEvasion?' (+'+typedEvasion+' target Evasion)':'')+' | '+waFmt(chance)+'% ordinary hit';
        customExport={dex,luk,hit,type,chance};
      }else report.textContent='Enter DEX, Luck and Accuracy to calculate ordinary hit. Blank values are not treated as zero.';
      customResult.replaceChildren(header,report);
    }
    const fixed=baseRows.find(r=>r.id===fixedAttacker.value);
    const dataset=matching.map(row=>{
      if(reverse){
        const defenders=waLayerStats(row.defenderInvestment,enabled), stateWindow=kit.checked?waKitWindows[row.id]:null;
        const defense=defenders?{...defenders,spd:defenders.spd+Math.round((stateWindow?.basicAgi??0)*(stateWindow?.agi??0)/100),avd:defenders.avd+(stateWindow?.evade??0)}:null;
        const nullified=nullify.checked||Boolean(stateWindow?.nullified);
        const outcome=fixed?waAssess(fixed,defense,{...scope,nullified,typed:stateWindow?.typed??{},investment:true,enabled}):{flag:'Unknown',normal:null,best:null};
        return {row,...outcome,defense,nullified,rating:defenders?waAvoid(defenders):null,benchmark:false};
      }
      const rating=scoreOf(row);
      return {row,...waAssess(row,effective,{...scope,specialist:isSpecialist(row),investment:true,enabled}),nullified:scope.nullified,rating,
        benchmark:cutoff!==null&&Number.isFinite(rating)&&rating<=cutoff};
    }).sort((a,b)=>{
      const rank=x=>!reverse&&x.row.reviewedFailure?0:x.flag==='Accuracy failure'?1:x.flag.startsWith('Normal')?2:x.flag==='Unknown'?4:3;
      return rank(a)-rank(b)||((a.best?.hit??101)-(b.best?.hit??101))||((a.normal??101)-(b.normal??101))||a.row.name.localeCompare(b.row.name,'en');
    });
    const failed=dataset.filter(r=>r.flag==='Accuracy failure').length, normal=dataset.filter(r=>r.normal===0).length, unknown=dataset.filter(r=>r.flag==='Unknown').length;
    const reviewed=dataset.filter(r=>r.row.reviewedFailure).length, benchmarkCount=dataset.filter(r=>r.benchmark).length;
    exportRows=failures?dataset.filter(r=>reverse?r.flag==='Accuracy failure':reasonMatches(r,state.failure)):dataset;
    if(!reasons.hidden)for(const [key,button] of reasonButtons){
      button.setAttribute('aria-pressed',String(state.failure===key));
      button.textContent=reasonNames[key]+' ('+dataset.filter(r=>reasonMatches(r,key)).length+')';
    }
    drawChart=()=>{
      for(const [key,button] of chartButtons)button.setAttribute('aria-pressed',String(state.chart===key));
      chartPanel.replaceChildren(state.chart==='score'?waScoreScatter(exportRows,reverse):waChartBars(exportRows,state.chart));
    };
    if(chartOpen)drawChart();
    exportContext={target:t.name,source:sourceLabel,sourceFile:recorded?.file??'',modelSources:!recorded&&model?[model.esper,...(model.tmr?[model.tmr.name+' ['+model.tmr.id+']']:[]),...model.cards.map(c=>c.slot+' '+c.name+' ['+c.id+']'),...model.supports].join('; '):'',sha256:recorded?.sha256??'',evade:effective.avd,agi:effective.spd,luck:effective.luk,scope,layers:[...enabled]};
    exportContext.reverse=reverse;exportContext.fixed=fixed?.name??'';
    defenderSource.hidden=reverse;
    const count=exportRows.length, pages=Math.max(1,Math.ceil(count/pageSize));
    state.page=Math.min(pages-1,Math.max(0,state.page));
    selected.textContent=t.name+' target: '+waFmt(effective.spd)+' AGI / '+waFmt(effective.luk)+' Luck / '+waFmt(effective.avd)+' Evasion'+
      (formationStats?' | Formation import':fromOverride?' | Manual stats':recorded?' | Screenshot '+recorded.file:'.')+
      (Object.values(offsets).some(x=>!x.validity.valid)?' Out-of-range overrides are ignored.':'');
    const accountNotes=['Unmapped gear, Truststone and party bonuses remain modeled allowances, not a confirmed slot combination.'];
    const openFormation=(href,label='Open in Formation')=>href?el('a',{class:'button client-enamel',href,target:'_blank',rel:'noopener',text:label}):null;
    const attackerStats=row=>{
      const s=waLayerStats(row?.investment,enabled);
      const m=attacker?.id===row?.id?attacker.values:null;
      return s?{...s,...m,hit:(m?.hit??s.hit)+scope.gear+(scope.kit&&row.id==='UN_LW_P_HYOO'?30:0)}:null;
    };
    const attackNotes=row=>[...accountNotes, ...(scope.gear?['Added shared Accuracy: '+scope.gear]:[]),
      ...(scope.kit&&row.id==='UN_LW_P_HYOO'?['Active kit window: +30 Accuracy']:[])];
    const projectAttacker=row=>waFormationExport(row,row.investment,attackerStats(row),enabled,
      {source:attacker?.id===row.id?'Comparable projection with manual override':'Comparable build projection',notes:attackNotes(row)});
    const projectDefender=(row,stats,notes=accountNotes,source='Comparable build projection',equip=true)=>waFormationExport(row,row.defenderInvestment,stats,enabled,{side:'defender',source,notes,equip});
    if(reverse){
      const fixedBase=waLayerStats(fixed?.investment,enabled);
      const fixedStats=fixedBase&&attacker?.id===fixed?.id?{...fixedBase,...attacker.values}:fixedBase;
      selected.textContent=fixedStats?fixed.name+' attacker: '+waFmt(fixedStats.dex)+' DEX / '+waFmt(fixedStats.luk)+' Luck / '+waFmt(fixedStats.hit)+' Accuracy.'+(attacker?.id===fixed?.id?' Manual override.':''):'Select a fixed attacker.';
    }
    if(reverse&&fixed){
      selected.textContent+=' Projected build.';
      const link=openFormation(projectAttacker(fixed),'Open attacker in Formation');if(link)selected.append(' ',link);
    }else if(!reverse&&t){
      const link=openFormation(projectDefender(t,effective,[...accountNotes,...(window?[window.note]:[])],recorded?'Screenshot totals; equipment unverified':formationStats?'Entered Formation stat snapshot':sourceLabel,!recorded&&!formationStats),'Open target in Formation');
      if(link)selected.append(' ',link);
    }
    if(window||scope.blind)defenderSource.append(el('p',{text:
      (window?'Active: '+window.note+' ('+[agiBuff?'+'+agiBuff+' AGI':null,window.evade?'+'+window.evade+' general Evasion':null,...Object.entries(window.typed??{}).map(([type,n])=>'+'+n+' '+({1:'Slash',2:'Pierce',5:'Magic'}[type]??'typed')+' Evasion')].filter(Boolean).join(', ')+').':'')+
      (scope.blind?' Blind landed: +'+scope.blind+'% to calculated target avoidance.':'')}));
    summary.textContent=reverse?count+(count===1?' defender':' defenders')+' | '+exportRows.filter(r=>r.flag==='Accuracy failure').length+' at 0% best hit'+(unknown?' | '+unknown+' unknown':'')+'.':
      count+(count===1?' attacker':' attackers')+' | '+exportRows.filter(r=>r.flag==='Accuracy failure').length+' modeled | '+exportRows.filter(r=>r.row.reviewedFailure).length+' reviewed'+
      (failures?' | '+exportRows.filter(r=>r.benchmark).length+' at/below benchmark':'')+(unknown?' | '+unknown+' unknown':'')+'.';
    pageText.textContent=(state.page+1)+'/'+pages;prev.disabled=state.page===0;next.disabled=state.page===pages-1;csv.disabled=!count&&!customExport;
    const current=exportRows.slice(state.page*pageSize,(state.page+1)*pageSize);
    graph.replaceChildren(...(current.length?current.map(r=>el('section',{class:'wa-graph-row','data-wa-unit':r.row.id,'data-wa-result':r.flag,'data-wa-reviewed':String(!reverse&&r.row.reviewedFailure),'data-wa-modeled':String(r.flag==='Accuracy failure')},
      el('div',{class:'wa-name'},...(r.row.portrait?[el('img',{class:'wa-unit-portrait',src:r.row.portrait,width:'32',height:'32',alt:'',loading:'lazy',decoding:'async'})]:[]),r.row.slug?el('a',{href:'/pages/'+r.row.slug,text:r.row.name}):el('strong',{text:r.row.name}),el('small',{text:'T'+r.row.tier+' · '+(r.row.job??'Unmatched')}),...([openFormation(reverse?projectDefender(r.row,r.defense,[...accountNotes,...(scope.kit&&waKitWindows[r.row.id]?[waKitWindows[r.row.id].note]:[])]):projectAttacker(r.row))].filter(Boolean))),
      el('div',{class:'wa-bars'},line('Ordinary',r.normal),line('Best move',r.best?.hit)),
      el('div',{class:'wa-outcome'},...(!reverse&&failures&&r.benchmark?[el('small',{class:'wa-benchmark',text:'At/below benchmark: '+waFmt(r.rating)})]:[]),el('strong',{text:!reverse&&r.row.reviewedFailure?'Accuracy failure · WBEL review':r.flag}),el('small',{text:(!reverse&&r.row.reviewedFailure?'Model: '+r.flag+' · ':'')+formatMove(r.best)})))):[el('p',{text:failures?'No reviewed or modeled failures match this search and tier.':'No units match these filters.'})]));
    renderExact=()=>tbody.replaceChildren(...current.map(r=>{
      const info=el('details',{},el('summary',{text:formatMove(r.best)}));
      if(r.tested?.length)info.append(el('ul',{},...r.tested.map(m=>el('li',{text:formatMove(m)+(m.range!==null?' · Range '+m.range:'')+(m.uses!==null?' · '+m.uses+' uses':'')+' · '+waFmt(m.hit)+'%'+(m.usable===false?' · Not enough AP':m.usable===null?' · Opening AP unknown':'')+(scope.nullified&&m.gh?' · Nullified; rolls normally':'')}))));
      if(!reverse&&r.row.investment){
        const full=waLayerStats(r.row.investment,enabled);
        info.append(el('p',{text:modelLabel()+': '+full.spd+' AGI / '+full.dex+' DEX / '+full.luk+' Luck / '+full.hit+' Accuracy.'}),
          el('p',{text:r.row.investment.esper+'; '+r.row.investment.cards.map(x=>x.slot+' '+x.name).join('; ')+'. Supports: '+(r.row.investment.supports.join(', ')||'None verified')+'.'}),ledger(r.row.investment));
      }
      if(reverse&&r.defense)info.append(el('p',{text:'Defender: '+r.defense.spd+' AGI / '+r.defense.luk+' Luck / '+r.defense.avd+' Evasion. Standing score: '+waFmt(r.rating)+'.'}),ledger(r.row.defenderInvestment));
      if(!reverse&&r.row.id===importedAttack?.id&&r.manual)info.append(formationLedger(importedAttack));
      if(!reverse&&r.row.reviewedFailure)info.append(el('p',{text:'WBEL review flag. This does not replace the hit rates for the selected opponent and build.'}));
      if(r.flag==='Accuracy failure')info.append(el('p',{text:r.alts?.length?'Check the listed counter’s AP and availability before changing the kit.':'Review an opening-AP main attack first; J25 and Limit Break are alternative design slots, not assigned changes.'}));
      const who=el('th',{scope:'row',text:r.row.name});
      if(!reverse&&isSpecialist(r.row)&&r.row.accuracy)who.append(el('small',{text:r.row.accuracy.name+' · +'+r.row.accuracy.gain+' Accuracy'}));
      if(reverse&&Number.isFinite(r.rating))who.append(el('small',{text:'Evasion score '+waFmt(r.rating)}));
      if(!reverse&&Number.isFinite(r.attackScore))who.append(el('small',{text:'Accuracy score '+waFmt(r.attackScore)+' · '+(r.manual?'Entered build · ':'' )+(r.manual&&Number.isFinite(scope.attacker?.values.availableAp)?'Entered AP ':scope.allAp?'Max AP ':'Opening AP ')+waFmt(r.ap)}));
      const fork=openFormation(reverse?projectDefender(r.row,r.defense,[...accountNotes,...(scope.kit&&waKitWindows[r.row.id]?[waKitWindows[r.row.id].note]:[])]):projectAttacker(r.row));if(fork)who.append(fork);
      return el('tr',{},who,el('td',{text:Number.isFinite(r.normal)?r.normal+'%':'Unknown'}),el('td',{},info),el('td',{text:!reverse&&r.row.reviewedFailure?'Accuracy failure · WBEL review; model: '+r.flag:r.flag}));
    }));
    if(exactTable.open)renderExact();
  }
  function waReverseCsv(r,key){
    const {scope}=exportContext;
    const mode={
      'Attacker':exportContext.fixed,'Defender':r.row.name,'Tier':r.row.tier,'Main job':r.row.job,'Report':currentViewName(),
      'Accuracy group':isEvader(r.row)?'Evasion specialist':'Other defender','Target':r.row.name,
      'Target stat source':r.defense?'Comparable defender projection':'Unknown',
      'Projected loadout sources':r.row.defenderInvestment?.cards?.map(c=>c.slot+' '+c.name+' ['+c.id+']').join('; '),
      'Target AGI':r.defense?.spd,'Target Luck':r.defense?.luk,'Target Evasion':r.defense?.avd,
      'Facing':scope.facing,'AP window':scope.allAp?'Full AP':'Opening','AP budget':r.ap,'Added shared Accuracy':scope.gear,
      'Attacker override':r.manual?'Entered':'Baseline','Target nullifies Guaranteed Hit':r.nullified,'Blind strength':scope.blind,
      'Sourced kit window':scope.kit,'Ordinary hit %':r.normal,'Best AP-ready hit %':r.best?.hit,'Best attack':r.best?.name,
      'Best AP cost':r.best?.ap,'Any native Guaranteed Hit':r.alts?.map(x=>x.name).join('; '),
      'Modeled finding':r.flag==='Accuracy failure'?'Holds at 0%':r.flag,'Enabled layers':exportContext.layers.join('; '),
      'Snapshot':version,'Defender standing score':r.rating,'Counterplay category':waCounterLabels[waCounterCategory(r)]
    };
    return mode[key]??'';
  }
  csv.onclick=()=>{
    const failures=state.view==='failures';
    const safe=x=>'"'+String(x??'').replace(/^[=+@-](?=\D)/,"'$&").replaceAll('"','""')+'"';
    const heads=['Attacker','Defender','Tier','Main job','Report','Accuracy group','Target','Target stat source','Target screenshot','Target source SHA-256','Projected loadout sources','Target AGI','Target Luck','Target Evasion','Facing','AP window','AP budget','Added shared Accuracy','Attacker override','Target nullifies Guaranteed Hit','Blind strength','Sourced kit window','Ordinary hit %','Best AP-ready hit %','Best attack','Best AP cost','Any native Guaranteed Hit','Modeled finding','WBEL-reviewed accuracy failure','Investment score','At/below selected investment benchmark','Enabled layers','Snapshot','Entered DEX','Entered Luck','Entered Accuracy','Custom attack type','Defender standing score','Counterplay category'];
    const data=exportRows.map(r=>exportContext.reverse?heads.map(key=>waReverseCsv(r,key)): [r.row.name,exportContext.target,r.row.tier,r.row.job,currentViewName(),viewNames[isSpecialist(r.row)?'specialist':'other'],exportContext.target,exportContext.source,exportContext.sourceFile,exportContext.sha256,exportContext.modelSources,exportContext.agi,exportContext.luck,exportContext.evade,
      exportContext.scope.facing,exportContext.scope.allAp?'Full AP':'Opening',r.ap,exportContext.scope.gear,r.manual?'Entered':'Baseline',exportContext.scope.nullified,exportContext.scope.blind,exportContext.scope.kit,r.normal,r.best?.hit,
      r.best?.name,r.best?.ap,r.alts?.map(x=>x.name).join('; '),r.flag,r.row.reviewedFailure?'Yes':'',failures?r.rating??'Unknown':'',failures?(r.rating===null?'Unknown':r.benchmark?'Yes':'No'):'',exportContext.layers.join('; '),version,'','','','','',waCounterLabels[waCounterCategory(r)]]);
    if(customExport){
      const custom=Object.fromEntries([
        ['Attacker','Custom attacker'],['Report',currentViewName()],['Target',exportContext.target],
        ['Target stat source',exportContext.source],['Target screenshot',exportContext.sourceFile],['Target source SHA-256',exportContext.sha256],
        ['Target AGI',exportContext.agi],['Target Luck',exportContext.luck],['Target Evasion',exportContext.evade],
        ['Facing',exportContext.scope.facing],['Attacker override','Custom: entered final stats'],['Blind strength',exportContext.scope.blind],
        ['Sourced kit window',exportContext.scope.kit],['Ordinary hit %',customExport.chance],['Modeled finding','Custom ordinary hit only'],
        ['Snapshot',version],['Entered DEX',customExport.dex],['Entered Luck',customExport.luk],['Entered Accuracy',customExport.hit],
        ['Custom attack type',customExport.type]
      ]);
      data.unshift(heads.map(key=>custom[key]??''));
    }
    const url=URL.createObjectURL(new Blob([[heads,...data].map(x=>x.map(safe).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=el('a',{href:url,download:'wbel-'+(state.reverse?'defenders-':'')+state.view+'-accuracy.csv'});a.click();exportNotice.textContent='CSV ready · '+(exportRows.length+Number(Boolean(customExport)))+' rows · '+modelLabel();exportNotice.hidden=false;setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  render();
}
if(waRoot)fetch('/wbel/accuracy?view=data',{credentials:'same-origin'}).then(r=>{
  if(!r.ok)throw Error('Snapshot unavailable (HTTP '+r.status+')');return r.json();
}).then(waInit).catch(()=>{
  waRoot.textContent='Could not load the WBEL accuracy snapshot. Refresh to try again.';
});
