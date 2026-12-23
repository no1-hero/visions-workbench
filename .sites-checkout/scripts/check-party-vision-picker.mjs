import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const bundle=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {partyBuilder,tableData,cardIndex,vcFilterParams,vcFind,gearFind,visionCardCatalog,pickerCardGrantedActions,cardCoversFormation,cardEffectDisplay,cardPartySubValue,vcPickerSearch,vcPickerHiddenKind,vcPickerCanShow}=await import('data:text/javascript;base64,'+Buffer.from(bundle+'\nexport {partyBuilder,tableData,cardIndex,vcFilterParams,vcFind,gearFind,visionCardCatalog,pickerCardGrantedActions,cardCoversFormation,cardEffectDisplay,cardPartySubValue,vcPickerSearch,vcPickerHiddenKind,vcPickerCanShow};').toString('base64'));
const db={prepare(){return{bind(){return this},async first(){return null}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const cards=await tableData('vision-cards');
const {records}=await cardIndex();
const expected=Object.values(cards).filter(item=>(item.data.status?.length||item.data.card_buffs?.length)&&
  records[item.id]&&!vcPickerHiddenKind(records[item.id])).map(x=>x.id).sort();
const expectedIds=new Set(expected);
const findCardIds=params=>{
  const query=vcPickerSearch(vcFilterParams(new URLSearchParams(params)));
  const visible=Object.values(records).filter(card=>vcPickerCanShow({...card,pickerHidden:vcPickerHiddenKind(card)},query.q,query.pickerReveal));
  return vcFind(visible,query).filter(row=>expectedIds.has(row.id)).map(row=>row.id);
};
const parameters=[new URLSearchParams({rarity:'4',mastery:'yes',cost:'60',sort:'name',order:'desc'}),
  new URLSearchParams({scope:'party',effect:'AGI',stat:'atk',min:'25',sort:'atk'}),
  new URLSearchParams({scope:'party',mode:'1',sort:'release',order:'asc'}),
  new URLSearchParams('element=1&element=6&elementLogic=or'),
  new URLSearchParams('element=1&element=6&elementLogic=and'),
  new URLSearchParams('jobGroup=Fists&jobGroup=Black%20Mage&jobLogic=or')];
const effects=[{scope:['party'],elementIds:[1]},{scope:['party'],elementIds:[6]}];
const synthetic=[{id:'split',name:'A',effects},{id:'shared',name:'B',effects:[{scope:['party'],elementIds:[1,6]}]},
  {id:'open',name:'C',effects:[{scope:['party'],elementIds:[]}]}];
const elementMatches=(mode)=>gearFind(synthetic,{elementIds:[1,6],elementLogic:mode}).map(row=>row.id);
assert.deepEqual(elementMatches('or'),['split','shared']);
assert.deepEqual(elementMatches('and'),['shared']);
assert.deepEqual(vcFilterParams(new URLSearchParams('element=1')).elementIds,[1],'legacy single-element links still work');
const catalog=await (await visionCardCatalog(new URL('https://workshop.test/vision-cards?element=4&element=7&elementLogic=or'))).text();
assert.match(catalog,/name="element" value="4" aria-label="Earth" checked/);
assert.match(catalog,/name="element" value="7" aria-label="Light" checked/);
assert.match(catalog,/name="elementLogic" value="or" data-filter-default="and" aria-label="Element restrictions: Any selected" checked/);
const catalogUrl='https://workshop.test/vision-cards';
const unfiltered=await (await visionCardCatalog(new URL(catalogUrl))).text();
const filterForm=unfiltered.match(/<form[^>]*\bdata-reference-filters\b[^>]*>([\s\S]*?)<\/form>/)?.[1]||'';
for(const field of ['q','effect','rarity','sort','order'])
  assert(filterForm.includes('name="'+field+'"'),field+' catalog control is available');
const more=filterForm.split('<details class="vc-more-filters">')[1]?.split('</details>')[0]||'';
for(const field of ['stat','min','scope','cost','mastery','job','mainOnly','mode'])assert(more.includes('name="'+field+'"'));
assert.match(filterForm,/vc-icon-facet/);
assert.match(filterForm,/All selected/);
assert.match(filterForm,/Any selected/);
assert.match(filterForm,/data-filter-clear/);
assert.match(unfiltered,/vc-catalog-grid/);
const deepLink=await (await visionCardCatalog(new URL(catalogUrl+'?cost=60&element=1&jobLogic=or'))).text();
assert.match(deepLink,/<details class="vc-more-filters" open>/);
assert.match(deepLink,/name="element" value="1" aria-label="Fire" checked/);
const css=await readFile(new URL('../worker/style.css',import.meta.url),'utf8');
assert.match(css,/\.vc-icon-facet :is\(input,\.vc-filter-sr\)\{position:absolute/);
assert.match(css,/\.vc-icon-facet label:has\(:focus-visible\)/);
assert.match(css,/@media\(max-width:600px\)\{\s*\.vc-quick-filters/);
for(const path of ['/unit-builder','/party-formation']){
  const pick=async(slot,extra={})=>(await partyBuilder(new URL(path+'?'+new URLSearchParams({view:'party-picks',slot,...extra}),'https://workshop.test'),db)).json();
  const markup=await (await partyBuilder(new URL('https://workshop.test'+path),db)).text();
  const panel=markup.split('data-party-card-filters hidden>')[1]?.split('party-pick-results-head')[0]||'';
  for(const key of ['rarity','sort','order','stat','min','effect','scope','cost','mastery','element','elementLogic','job','mainOnly','card-mode','jobGroup','jobLogic','sort-limited-party','cover-party','grants-action'])
    assert(panel.includes('name="'+key+'"'),key+' picker control missing');
  for(const slot of ['card1','card2']){
    for(const params of parameters){
      const picker=new URLSearchParams(params);
      const mode=picker.get('mode');
      if(mode){picker.delete('mode');picker.set('card-mode',mode);}
      picker.set('mode','3');
      picker.set('view','party-picks');
      picker.set('slot',slot);
      const filtered=await (await partyBuilder(new URL(path+'?'+picker,'https://workshop.test'),db)).json();
      assert.deepEqual(filtered.items.map(item=>item.id),findCardIds(params),slot+' parity for '+params);
      if(params.get('effect')&&filtered.total){
        assert(filtered.items[0].matchEffects?.length);
        assert.match(filtered.items[0].matchStat,/^ATK /);
      }
    }
    const result=await pick(slot,{page:'99'});
    assert.equal(result.paginated,false);
    assert.equal(result.page,1);
    assert.equal(result.pages,1);
    assert.equal(result.total,expected.length);
    assert.deepEqual(result.items.map(x=>x.id).sort(),expected);
    const search=await pick(slot,{q:'A2 the Deserter'});
    assert.equal(search.paginated,false);
    assert.equal(search.total,1);
    assert.equal(search.items[0].id,'VC_NIER_MV2');
    assert.equal(search.items[0].cost,60);
    assert.match(search.items[0].detail,/Holo Mastery/);
    assert.doesNotMatch(search.items[0].detail,/Elder Awoken/);
    assert(result.items.every(item=>!item.detail.includes('Elder Awoken eligible')));
    for(const row of result.items)assert.equal(row.detail.includes('Holo Mastery'),Boolean(cards[row.id].data.mastery_id));
    for(const mode of ['1','2','3','4'])assert.match((await pick(slot,{q:'A2 the Deserter',mode})).items[0].detail,/Holo Mastery/);
  }
  const lightning={member:'1',mode:'2',unit:'UN_PRS5_P_QUNT','p2-unit':'UN_LW_P_IBRA','p3-unit':'UN_LW_P_JEDN'};
  const sorted=await pick('card1',{'sort-limited-party':'1',...lightning});
  const counts=sorted.items.map(row=>row.limitedPartyCount);
  assert.ok(counts[0]>0&&counts.every((n,i)=>i===0||counts[i-1]>=n));
  const incomplete=await pick('card1',{...lightning,'p3-unit':'','cover-party':'1'});
  assert.equal(incomplete.total,0);assert.equal(incomplete.coverageMissing,1);
  for(const slot of ['card1','card2']){
    const covered=await pick(slot,{...lightning,'p3-unit':'UN_LW_P_PHBE','cover-party':'1','sort-limited-party':'1'});
    assert.ok(covered.total>0&&covered.total<expected.length);
    assert.ok(covered.items.every(row=>row.partyCoverage===3));
    assert.ok(covered.items.every((row,i)=>i===0||covered.items[i-1].limitedPartyCount>=row.limitedPartyCount));
  }
  const actionFormation={mode:'2',unit:'UN_LW_P_PHBE','p2-unit':'UN_PRS5_P_QUNT','grants-action':'1'};
  for(const slot of ['card1','card2']){
    const result=await pick(slot,{...actionFormation,member:'2','for-unit':'UN_LW_P_PHBE'});
    assert.ok(result.total>0&&result.items.every(row=>row.grantedActions.length),slot+' only offers playable granted actions');
    assert.ok(result.items.find(row=>row.id==='VC_LW_PRNE_01')?.grantedActions.some(row=>row.name==='Holy Night Trinity'),
      slot+' Fist card grants Queen the correct action, even with stale for-unit metadata');
    assert.match(result.fitMessage,/Queen/);
    const other=await pick(slot,{...actionFormation,member:'1',q:'Holy Night', 'for-unit':'UN_PRS5_P_QUNT'});
    assert.ok(!other.items.some(row=>row.id==='VC_LW_PRNE_01'),'a Fist teammate does not grant the action to this wearer');
    const empty=await pick(slot,{...actionFormation,member:'3'});
    assert.equal(empty.total,0);
    assert.match(empty.fitMessage,/Choose a unit in this slot/);
  }
  const gear=await pick('gear1');
  assert(gear.paginated&&gear.pages>1&&gear.items.length===24);
  console.log(path+': both VC slots show all '+expected.length+' records, search works, gear pagination stays unchanged.');
}

const units=await tableData('units');
const actionRow={abilityId:'move',name:'Arena move',scope:['active'],verifiedGrant:true,conditionId:'arena'};
const actionRules={cardConditions:{arena:{scope:2}},unitMeta:{}};
assert.deepEqual(pickerCardGrantedActions({effects:[actionRow]},units.UN_LW_P_PHBE,actionRules,[2,3]),
  [{id:'move',name:'Arena move',modes:['Arena']}]);
assert.deepEqual(pickerCardGrantedActions({effects:[actionRow]},units.UN_LW_P_PHBE,actionRules,[3]),[]);
assert.deepEqual(pickerCardGrantedActions({effects:[{...actionRow,conditionId:'unknown'}]},units.UN_LW_P_PHBE,actionRules,[2]),[]);
const party=[units.UN_PRS5_P_QUNT,units.UN_LW_P_IBRA,units.UN_LW_P_PHBE];
const sample={id:'synthetic',name:'Synthetic',data:{}};
const coverageRules={cards:{synthetic:[['arena',[[23,2,40,false]]],['guild-lightning',[[23,2,40,false]]]]},
  cardConditions:{arena:{scope:2},'guild-lightning':{scope:3,elem:[5]}},unitMeta:{},subBuff:[]};
const covers=(slot,mode)=>cardCoversFormation(sample,slot,1,new URLSearchParams(),party,coverageRules,mode,{});
assert.equal(covers('card1',2),true);
assert.equal(covers('card1',3),false,'guild effect does not reach Light Phoebe');
assert.equal(covers('card1',4),false,'combined mode does not count an Arena-only result');
assert.equal(covers('card2',2),false,'unknown sub-slot scaling is not claimed');
coverageRules.subBuff.push({buff:23,card_ratios:[500]});
assert.equal(covers('card2',2),true);
coverageRules.cards.synthetic=[['lightning',[[23,2,40,false]]],['light',[[26,2,10,false]]]];
coverageRules.cardConditions={lightning:{elem:[5]},light:{elem:[7]}};
assert.equal(covers('card1',4),true,'different qualifying party bonuses can reach different units');
console.log('New VC shortcuts honor real party scope, element, separate modes and usable sub-card scaling.');

const visor=async extra=>(await visionCardCatalog(new URL('https://workshop.test/vision-cards?'+new URLSearchParams(extra)))).json();
const three=new URLSearchParams('view=results&vc-fit=team&vc-mode=2&vc-unit=UN_PRS5_P_QUNT&vc-unit=UN_LW_P_IBRA&vc-unit=UN_LW_P_PHBE');
three.set('q','Two Dancing');three.set('effect','MAG');
const vcTeam=await visor(three);
assert.match(vcTeam.fitLabel,/Current Formation · Arena · Queen \(TEST\), Ibara, Phoebe/);
assert.match(vcTeam.html,/2\/3 units get a party bonus/);
assert.match(vcTeam.html,/MAG \+70%/);
assert.match(vcTeam.html,/For Queen \(TEST\), Ibara/);
assert.doesNotMatch(vcTeam.html,/For Queen \(TEST\), Ibara, Phoebe/);
const fit=await visor({view:'results','vc-fit':'team','vc-mode':'4','vc-unit':'UN_FFT_P_GFGR',sort:'rarity'});
assert.match(fit.fitLabel,/Ranked by useful stats/);
assert.match(fit.html,/relevant unit–stat matches/);
assert.doesNotMatch(fit.html,/href="\/vision-cards\/VC_LW_GVR2(?:[?"])/);
const rawMad=await visor({view:'results',q:'Mad Flames of Gun and Axe'});
assert.match(rawMad.html,/href="\/vision-cards\/VC_LW_GVR2(?:[?"])/,'exact lookup is not subject to recommendation judgment');
const focusMissing=await visor({view:'results','vc-fit':'team'});
assert.match(focusMissing.html,/No Formation loaded/);
const broad=await visor({view:'results','vc-fit':'general'});
assert.match(broad.fitLabel,/unrestricted party bonuses/);
assert.ok(!broad.html.includes('/vision-cards/VC_LW_EXIA_02'),'all party rows of Two Dancing are restricted');
const actionOnly=await visor({view:'results',q:'Two Dancing',scope:'active'});
assert.match(actionOnly.html,/Christmas Triple Strike/);
assert.match(actionOnly.html,/Granted ability · .*Gloves/);
console.log('Vision Card discovery identifies eligible recipients and exposes actual effects, restrictions, and actions.');
const quickHTML=await (await visionCardCatalog(new URL('https://workshop.test/vision-cards?vc-feature=magic'))).text();
for(const key of ['agi','unit','area','element-res','resistance','attack','magic','dr','wide','proximity'])
  assert.match(quickHTML,new RegExp('<input type="checkbox"[^>]+data-vc-feature="'+key+'"'));
assert.match(quickHTML,/data-vc-feature="magic" checked/);
assert.match(quickHTML,/name="vc-feature-logic" value="and"[^>]+checked/);
assert.match(quickHTML,/name="vc-feature-logic" value="or"/);
const pairs=new URLSearchParams([['vc-feature','magic'],['vc-feature','area']]);
for(const mode of ['and','or']){
  pairs.set('vc-feature-logic',mode);
  const recordsWithBoth=vcFind(Object.values(records),vcFilterParams(pairs));
  assert.ok(recordsWithBoth.some(card=>card.id==='VC_LW_EXIA_02'),'Two Dancing matches both rules');
  assert.ok(recordsWithBoth.every(card=>{
    const match=type=>card.matchEffects.some(row=>row.effectType===type);
    return mode==='and'?match(23)&&match(311):match(23)||match(311);
  }));
  if(mode==='or')assert.ok(recordsWithBoth.some(card=>card.matchEffects.every(row=>row.effectType!==311)));
}
const quickFind=key=>vcFind(Object.values(records),vcFilterParams(new URLSearchParams({'vc-feature':key})));
for(const [key,types] of Object.entries({agi:[26],unit:[310],area:[311],'element-res':[42,43,44,45,46,47,48,49,50],resistance:[61,62,63,64,65],attack:[21],magic:[23],dr:[527,528],wide:[532,533],proximity:[364,365]})){
  const matches=quickFind(key);
  if(['agi','unit','area','element-res','resistance','attack','magic'].includes(key))assert.ok(matches.length,key);
  assert.ok(matches.every(card=>card.matchEffects.length&&card.matchEffects.every(row=>types.includes(row.effectType))),key);
}
assert.ok(quickFind('element-res').every(card=>card.matchEffects.every(row=>row.calculation===3)));
assert.equal(cardEffectDisplay({name:'Agility',value:10.8,percent:true}),'Agility +11%');
assert.equal(cardEffectDisplay({name:'Agility',value:10.2,percent:true}),'Agility +11%');
const quickArea=await visor({'view':'results','q':'Two Dancing','vc-feature':'area'});
assert.match(quickArea.html,/Area Attack Res/);
const quickMagic=await visor({'view':'results','q':'Two Dancing','vc-feature':'magic'});
assert.match(quickMagic.html,/MAG \+70%/);
const wideOnly=await visor({'view':'results','q':'Two Dancing','vc-feature':'wide'});
assert.match(wideOnly.summary,/^0 /,'a card with ordinary Area Res does not appear under Wideguard');
console.log('Quick effect buttons distinguish raw stat gains, attack resistance, and three damage-reduction families.');

// Both picker surfaces use the catalog filters, but expose the value at this
// slot's rank and show exactly who receives that same matching party effect.
const fixtureMembers={member:'1',mode:'2',unit:'UN_PRS5_P_QUNT','p2-unit':'UN_LW_P_IBRA','p3-unit':'UN_LW_P_PHBE'};
const fixtureTeam=[units.UN_PRS5_P_QUNT,units.UN_LW_P_IBRA,units.UN_LW_P_PHBE];
const {rules:fixtureRules}=await cardIndex();
const fractionalCandidates=Object.values(records).flatMap(card=>card.effects
  .filter(row=>row.scope.includes('party')&&!row.trigger&&row.effectType===26&&row.calculation===2)
  .flatMap(row=>[false,...(cards[card.id]?.data?.ex_awake_item_id&&!cards[card.id]?.data?.mastery_id?[true]:[])].map(elder=>
    ({card,elder,value:cardPartySubValue(26,2,row.value,fixtureRules,elder)}))))
  .filter(row=>Number.isFinite(row.value)&&!Number.isInteger(row.value));
const fractionalCard=fractionalCandidates.find(row=>Math.abs(row.value-10.8)<1e-9)||fractionalCandidates[0];
assert.ok(fractionalCard,'expected a real card with fractional sub-slot AGI');
console.log(fractionalCard.card.name+': '+fractionalCard.value+'% raw, '+Math.ceil(fractionalCard.value)+'% shown.');
const fixtureEffects=await tableData('effects');
for(const path of ['/unit-builder','/party-formation']){
  const pick=async(slot,extra={})=>(await partyBuilder(new URL(path+'?'+new URLSearchParams([
    ...Object.entries({view:'party-picks',slot,...fixtureMembers}),...(extra instanceof URLSearchParams?extra:Object.entries(extra))
  ]),'https://workshop.test'),db)).json();
  const markup=await (await partyBuilder(new URL('https://workshop.test'+path),db)).text();
  const panel=markup.split('data-party-card-filters hidden>')[1]?.split('party-pick-results-head')[0]||'';
  assert.match(panel,/name="vc-fit" value="team"/);
  assert.match(panel,/name="vc-fit" value="general"/);
  for(const key of ['agi','unit','area','element-res','resistance','attack','magic','dr','wide','proximity'])
    assert.match(panel,new RegExp('<input type="checkbox"[^>]+data-vc-feature="'+key+'"'));
  for(const feature of ['area','element-res']){
    const result=await pick('card1',{'vc-feature':feature});
    assert.deepEqual(result.items.map(row=>row.id),quickFind(feature).filter(row=>expectedIds.has(row.id)).map(row=>row.id));
  }
  const multi=new URLSearchParams([['vc-feature','magic'],['vc-feature','wide'],['q','Two Dancing']]);
  for(const [logic,total] of [['and',0],['or',1]]){
    multi.set('vc-feature-logic',logic);
    assert.equal((await pick('card1',multi)).total,total,logic+' '+path);
  }
  const fractional=await pick('card2',{q:fractionalCard.card.name,'elder-awoken':fractionalCard.elder?'1':'0','vc-feature':'agi'});
  assert.ok(fractional.items.find(item=>item.id===fractionalCard.card.id)?.partyAbilities.some(row=>row.featured&&row.line.endsWith('+'+Math.ceil(fractionalCard.value)+'%')));
  const mag={'vc-fit':'team','vc-feature':'magic',q:'Two Dancing'};
  for(const [slot,rank,value] of [['card1','0',70],['card2','0',35],['card2','1',35]]){
    const p=await pick(slot,{...mag,'elder-awoken':rank});
    assert.equal(p.total,1,slot+' '+rank);
    const vc=p.items[0], matched=vc.partyAbilities.find(row=>row.featured);
    assert.equal(vc.partyCoverage,2);assert.equal(vc.partySize,3);
    assert.equal(matched.line,'MAG +'+value+'%');
    assert.match(matched.restrictions,/Lightning/);
    assert.deepEqual(matched.recipients,['Queen (TEST)','Ibara']);
  }
  for(const [rank,value] of [['0',25],['1',30]]){
    const result=await pick('card2',{...mag,q:'Roaring Thunderclap','elder-awoken':rank});
    assert.equal(result.total,1);
    assert.equal(result.items[0].partyAbilities.find(row=>row.featured).line,'MAG +'+value+'%');
  }
  assert.equal((await pick('card1',{...mag,'vc-feature':'wide'})).total,0);
  assert.equal((await pick('card1',{...mag,'vc-fit':'general'})).total,0);
  assert.equal((await pick('card1',{...mag,'cover-party':'1'})).total,0,'the matching MAG must cover each party member');
  for(const slot of ['card1','card2']){
    const all=await pick(slot), covered=await pick(slot,{'cover-party':'1'});
    const expected=all.items.filter(row=>cardCoversFormation(cards[row.id],slot,1,new URLSearchParams(),fixtureTeam,fixtureRules,2,fixtureEffects)).map(row=>row.id);
    assert.deepEqual(covered.items.map(row=>row.id),expected,'unfiltered coverage still agrees with Formation scaling');
    console.log(path+' '+slot+': '+covered.total+' full-coverage choices match the existing Formation calculation.');
  }
}

const portraitFixture={member:'1',mode:'2',unit:'UN_LW_P_SAKR','p2-unit':'UN_LW_P_FINA_01','p3-unit':'UN_DQTC_P_SLIM'};
const portraitPicker=async(slot,extra={})=>(await partyBuilder(new URL('/party-formation?'+new URLSearchParams({
  view:'party-picks',slot,...portraitFixture,...extra}),'https://workshop.test'),db)).json();
for(const slot of ['card1','card2']){
  const soup=(await portraitPicker(slot,{q:'My Special Soup'})).items.find(row=>row.id==='VC_LW_AKST');
  assert.equal(soup.partyCoverage,3);
  assert.deepEqual(soup.partyRecipients.map(({slot,name})=>[slot,name]),[[1,'Sakura'],[2,'Dark Fina'],[3,'Slime']]);
  assert.ok(soup.partyRecipients.every(row=>row.art.startsWith('/art/')),slot+' uses actual roster art');
  const partial=(await portraitPicker(slot,{q:'My Special Soup','p2-unit':''})).items.find(row=>row.id==='VC_LW_AKST');
  assert.deepEqual(partial.partyRecipients.map(row=>row.slot),[1,3],'keep actual formation slot IDs');
}
const five=(await portraitPicker('card1',{q:'My Special Soup',mode:'1','p4-unit':'UN_LW_P_FINA_01','p5-unit':'UN_DQTC_P_SLIM'})).items.find(row=>row.id==='VC_LW_AKST');
assert.deepEqual(five.partyRecipients.map(row=>row.slot),[1,2,3,4,5],'one portrait per slot, even if a unit repeats');
const despair=(await portraitPicker('card1',{q:'A Soul of Despair Across Time'})).items.find(row=>row.id==='VC_LW_GRZA_01');
for(const stat of [/MAG \+60/,/Accuracy Rate \+20/,/AGI \+15%/,/Healing Power \+9/])assert.ok(despair.partyAbilities.some(row=>stat.test(row.line)),JSON.stringify(despair.partyAbilities));
const outsideArena=(await portraitPicker('card1',{mode:'1',q:'A Soul of Despair Across Time'})).items.find(row=>row.id==='VC_LW_GRZA_01');
assert.ok(outsideArena.partyAbilities.some(row=>/Healing Power \+9/.test(row.line)&&!row.activeInMode&&!row.recipients.length));
console.log('VC portraits: My Special Soup reaches Sakura, Dark Fina and Slime in Main and Sub. All four Despair effects remain visible, with Arena-only Healing labeled by mode.');
