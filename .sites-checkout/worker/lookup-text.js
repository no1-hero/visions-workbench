// Shared search folding deliberately leaves the original display labels untouched.
const lookupFold=value=>String(value??'').normalize('NFKD').replace(/\p{Diacritic}/gu,'')
  .replace(/['’‘ʼʻ‚‛\uFF07]/g,'').replace(/[\u2010-\u2015\u2212]/g,'-').toLowerCase().trim();
const lookupText=value=>lookupFold(value).replace(/[^\p{L}\p{N}]+/gu,' ').trim();

// These are picker discovery rules only. Equipped cards and archive reports
// retain their original values, effects and activities.
const vcPickerLabels={'job-points':'Job Points Up',elemental:'All Elemental Attack +15'};
const vcIsJobPointEffect=effect=>effect.effectType===194;
const vcIsElemental15=effect=>effect.effectType===50&&effect.calculation===1&&effect.value===15&&
  effect.scope?.[0]==='party'&&!effect.trigger&&!effect.conditionId;
// Newly verified display-only rows do not change existing browsing eligibility.
const vcPickerDiscoveryEffects=card=>(card?.effects??[]).filter(effect=>!effect.archiveDisplayOnly);
function vcJobPointsOnly(card){
  const effects=vcPickerDiscoveryEffects(card);
  return Boolean(effects.some(effect=>vcIsJobPointEffect(effect)&&effect.value>0)
    &&effects.every(vcIsJobPointEffect));
}
function vcPickerHiddenKind(card){
  if(vcJobPointsOnly(card))return 'job-points';
  // A Holo Mastery is a separate effect lane; don't infer it is immaterial.
  const effects=vcPickerDiscoveryEffects(card);
  if(!card?.mastery&&effects.some(vcIsElemental15)&&effects.every(effect=>vcIsElemental15(effect)||vcIsJobPointEffect(effect)))
    return 'elemental';
  return null;
}
function vcPickerIntent(text){
  const raw=String(text??'').trim();
  const tail=raw.match(/\s+([+-]?\d+(?:\.\d+)?%?)$/);
  const key=lookupText(tail?raw.slice(0,tail.index):raw);
  const amount=tail?' '+(tail[1].startsWith('+')||tail[1].startsWith('-')||tail[1].endsWith('%')?tail[1]:'+'+tail[1]):'';
  if(['acquired jp','acquired jp up','acquired job points','acquired job points up','job points','job points up'].includes(key))
    return {kind:'job-points',effect:'Acquired JP'+amount};
  if(['all elemental attack','all elemental attack up'].includes(key))
    return {kind:'elemental',effect:'All Elemental Attack'+amount};
  return null;
}
function vcPickerSearch(params={}){
  const typed=vcPickerIntent(params.q),effect=vcPickerIntent(params.effect);
  const explicit=String(params.effect??'').trim();
  const explicitAmount=explicit.match(/\s+([+-]?\d+(?:\.\d+)?%?)$/);
  const label=lookupText(explicitAmount?explicit.slice(0,explicitAmount.index):explicit);
  const accuracyAlias=['accuracy','aim','accuracy aim','aim accuracy'].includes(label)?
    'Accuracy Rate'+(explicitAmount?' '+(/^[+-]|%$/.test(explicitAmount[1])?'':'+')+explicitAmount[1]:''):null;
  const picked=params.effectFeatures||[];
  const pickerReveal=[typed?.kind,effect?.kind,picked.includes('jp')?'job-points':null,
    picked.includes('all-element-atk')?'elemental':null].filter(Boolean);
  return {...params,q:typed?'':params.q,effect:effect?.effect||accuracyAlias||params.effect||typed?.effect||'',literalEffect:true,literalEffectKind:(effect||(!params.effect?typed:null))?.kind,pickerReveal};
}
function vcPickerCanShow(item,query,reveal=[vcPickerIntent(query)?.kind]){
  return !item.pickerHidden||reveal.includes(item.pickerHidden)||
    reveal.includes('job-points')&&(item.hasJobPointsEffect||item.effects?.some(vcIsJobPointEffect))||
    vcPickerExactName(item,query);
}
function vcPickerExactName(item,query){
  const name=lookupText(item.canonicalName??item.name);
  return Boolean(name&&lookupText(query)===name);
}
function vcPickerEffectView(card,query,reveal){
  const showJobPoints=reveal?.includes('job-points')||vcPickerExactName(card,query);
  const view=rows=>showJobPoints?rows.map(row=>vcIsJobPointEffect(row)?{...row,name:'Acquired JP (Job Points)'}:row)
    :rows.filter(row=>!vcIsJobPointEffect(row));
  return {...card,effects:view(card.effects),...(card.mechanics?{mechanics:view(card.mechanics)}:{})};
}
