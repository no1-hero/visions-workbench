import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile('dist/server/index.js','utf8');
const mod='data:text/javascript;base64,'+Buffer.from(source+'\nexport {tableData,cardIndex,vcPickerCanShow,vcPickerEffectView,vcPickerHiddenKind,vcPickerSearch,vcJobPointsOnly,vcFeaturedEffect,visionMasteryData};').toString('base64');
const {default:worker,tableData,cardIndex,vcPickerCanShow,vcPickerEffectView,vcPickerHiddenKind,vcPickerSearch,vcJobPointsOnly,vcFeaturedEffect,visionMasteryData}=await import(mod);
const DB={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}}}},async batch(rows){return rows.map(()=>({results:[]}))}};
const env={DB,WORKSHOP_OWNER_EMAIL:'owner@example.test'};
const get=(path,p={},owner=false)=>worker.fetch(new Request('https://workshop.test'+path+'?'+new URLSearchParams(p),{headers:owner?{'oai-authenticated-user-email':'owner@example.test'}:{}}),env);
async function json(path,params,owner=false){const r=await get(path,params,owner);assert.equal(r.status,200,path);return r.json();}
const lion='VC_LW_LATER',lionName='The Lion Castle Reborn',folded=' THE LION CASTLE—REBORN ';
const apCard='VC_LW_JOBCRYSTAL', regionCard='VC_LW_CHCB1_01', elemental='VC_BLES_MV1';
const hybrids=['VC_ADSN_MV2','VC_ADSN_MV1','VC_LW_COMIC','VC_LW_USER2','VC_LW_GREEN'];
const {records}=await cardIndex();
const archive=await tableData('vision-cards');
const effectRows=(card)=>card.effects.filter(row=>row.effectType===194);
assert.equal(Object.values(records).filter(row=>effectRows(row).length).length,13);
assert.deepEqual(Object.values(records).filter(vcJobPointsOnly).map(row=>row.id),[lion]);
assert.ok(Object.values(visionMasteryData.modes).flat().some(row=>row[0]===lion&&row[4].type1===194&&row[4].val1===50));
const ids=Object.values(archive).filter(c=>(c.data.status?.length||c.data.card_buffs?.length)&&![lion,elemental].includes(c.id)).map(c=>c.id).sort();
assert.equal(ids.length,328);
assert.deepEqual(Object.values(records).filter(row=>vcPickerHiddenKind(row)==='elemental').map(row=>row.id),[elemental]);
for(const [path,owner] of [['/party-formation',false],['/unit-builder',false],['/wbel/formation',true]]){
  for(const slot of ['card1','card2']){
    const pick=(params)=>json(path,{view:'party-picks',slot,...params},owner);
    const baseline=await pick();
    assert.deepEqual(baseline.items.map(x=>x.id).sort(),ids,path+' no longer filters by geography');
    assert.ok(baseline.items.some(x=>x.id===regionCard));
    for(const id of hybrids)assert.ok(baseline.items.some(x=>x.id===id),'combat hybrid still browsable: '+id);
    assert.ok(!baseline.items.some(x=>x.mechanics.some(m=>m.effectType===194)));
    for(const q of [lionName,folded]){
      const result=(await pick({q,continuous:'1'})).items.find(x=>x.id===lion);
      assert.ok(result?.pickerHidden==='job-points',path+' flags the exact reward-only card');
      assert.ok(result.mechanics.some(row=>row.effectType===194&&row.name.includes('Job Points')));
    }
    for(const q of ['Lion Castle',lion,lionName+' Golem'])assert.ok(!(await pick({q})).items.some(x=>x.id===lion));
    const mixed=(await pick({q:'Job Crystal'})).items.find(x=>x.id===apCard);
    assert.ok(mixed&&!mixed.pickerHidden,'mixed card is not labeled reward-only');
    assert.ok(mixed.mechanics.some(m=>m.effectType===190),'Acquired AP stays combat-relevant');
    assert.ok(mixed.mechanics.some(m=>m.effectType===194),'exact hybrid card name can reveal JP');
    const generic=(await pick({q:'Job'})).items.find(x=>x.id===apCard);
    assert.ok(generic.mechanics.some(m=>m.effectType===190)&&!generic.mechanics.some(m=>m.effectType===194));
        for(const params of [{q:'Job Points'},{q:'Acquired JP Up'},{effect:'Job Points'},{effect:'Acquired JP'},{'vc-feature':'jp'}]){
      const found=(await pick(params)).items;
      for(const id of [lion,apCard])assert.ok(found.some(row=>row.id===id),JSON.stringify(params)+' reveals JP cards');
      assert.ok(found.find(row=>row.id===elemental)?.mechanics.some(row=>row.effectType===194&&row.name.includes('Job Points')),
        'a Job Points search reveals BLOODY ESCAPE because it has the actual effect');
    }
    for(const params of [{q:'All Elemental Attack'},{q:'All Elemental Attack +15'},{effect:'All Elemental Attack'},{effect:'All Elemental Attack +15'},{'vc-feature':'all-element-atk'}]){
      const found=(await pick(params)).items;
      for(const id of [elemental,...hybrids])assert.ok(found.some(row=>row.id===id),JSON.stringify(params)+' reveals exact family');
      assert.ok(!found.some(row=>row.id===lion));
    }
    assert.equal((await pick({q:' bloody-escape '})).items.find(row=>row.id===elemental)?.pickerHidden,'elemental');
    assert.ok(!(await pick({q:'Bloody'})).items.some(row=>row.id===elemental));
    const savedElemental=await (await get(path,{unit:'UN_PRS5_P_QUNT',[slot]:elemental},owner)).text();
    assert.match(savedElemental,new RegExp('data-party-remove-field="'+slot+'"[^>]+title="Remove [^"]+"\\s*>'));

    const html=await (await get(path,{unit:'UN_PRS5_P_QUNT',[slot]:lion},owner)).text();
    assert.match(html,new RegExp('data-party-remove-field="'+slot+'"[^>]+title="Remove [^"]+"\\s*>'),path+' existing '+slot+' remains equipped');
  }
}
for(const slot of ['card1','card2']){
  const dossier=await json('/pages/un-prs5-p-qunt',{statsView:'choices',slot});
  const target=dossier.items.find(x=>x.id===lion),hybrid=dossier.items.find(x=>x.id===apCard);
  assert.ok(target?.pickerHidden==='job-points'&&vcPickerCanShow(target,folded)&&!vcPickerCanShow(target,''));
  assert.ok(hybrid&&!hybrid.pickerHidden&&vcPickerCanShow(hybrid,''));
  assert.ok(!vcPickerEffectView(hybrid,'Job').mechanics.some(row=>row.effectType===194));
  assert.ok(vcPickerEffectView(hybrid,'Job Crystal').mechanics.some(row=>row.effectType===194));
  const card=dossier.items.find(x=>x.id===elemental);
  assert.equal(card.pickerHidden,'elemental');
  assert.ok(!vcPickerCanShow(card,'Bloody'));
  assert.ok(vcPickerCanShow(card,'Bloody Escape'));
  assert.ok(vcPickerCanShow(card,'All Elemental Attack'));
  assert.ok(vcPickerCanShow(card,'Job Points'));
  assert.ok(vcPickerEffectView(card,'',['job-points']).mechanics.some(row=>row.effectType===194));
  assert.ok(vcPickerEffectView(hybrid,'',vcPickerSearch({effect:'Job Points'}).pickerReveal).mechanics.some(row=>row.effectType===194));
}
const keys={
  'all-element-atk':[[50],1], 'element-res':[[42,43,44,45,46,47,48,49,50],3],
  resistance:[[61,62,63,64,65],3],jp:[[194],2],hp:[[1],2],accuracy:[[155],1],evasion:[[156],1],
  crit:[[158],1],'def-spr':[[22,24],1],'acquired-ap':[[190],2],healing:[[347],1],reaction:[[350],1],
  'physical-dmg-up':[[517],30],'magic-dmg-up':[[518],30],'physical-dmg-taken':[[565],30],'magic-dmg-taken':[[566],30]
};
const archivedDamageCards={
  'physical-dmg-up':['VC_LW_ANIM_01','VC_LW_LVAT_01'],
  'magic-dmg-up':['VC_LW_ALIA_03'],
  'physical-dmg-taken':['VC_LW_ANIM_01'],
  'magic-dmg-taken':['VC_LW_ANIM_01']
};
const counts={};
for(const [key,[types,calculation]] of Object.entries(keys)){
  const expected=Object.values(records).filter(row=>row.effects.some(effect=>types.includes(effect.effectType)&&effect.calculation===calculation));
  const reveal=vcPickerSearch({effectFeatures:[key]}).pickerReveal;
  const dataset=expected.filter(row=>(archive[row.id]?.data?.status?.length||archive[row.id]?.data?.card_buffs?.length)
    &&vcPickerCanShow({...row,pickerHidden:vcPickerHiddenKind(row)},'',reveal));
  counts[key]=expected.length;
  if(archivedDamageCards[key])assert.deepEqual(expected.map(row=>row.id).sort(),archivedDamageCards[key],key+' exact cards');
  assert.ok(counts[key]>0,key+' has archive-backed records');
  const route=await json('/party-formation',{view:'party-picks',slot:'card1','vc-feature':key});
  assert.deepEqual(route.items.map(row=>row.id).sort(),dataset.map(row=>row.id).sort(),key+' picker matches exact archive effect types/calculation');
  const result=await json('/vision-cards',{view:'results','vc-feature':key});
  assert.match(result.summary,new RegExp('^'+expected.length+' Vision Card'),key+' catalog effect count');
  assert.match(result.html,/vc-catalog-grid/);
}
assert.ok(vcFeaturedEffect('all-element-atk',{effectType:50,calculation:1}));
assert.ok(!vcFeaturedEffect('all-element-atk',{effectType:50,calculation:3}));
assert.ok(vcFeaturedEffect('element-res',{effectType:50,calculation:3}));
assert.ok(!vcFeaturedEffect('element-res',{effectType:50,calculation:1}));
assert.ok(!vcFeaturedEffect('jp',{effectType:190,calculation:2}));
assert.ok(!vcFeaturedEffect('acquired-ap',{effectType:194,calculation:2}));
for(const [path,params] of [['/vision-cards',{}],['/party-formation',{}],['/pages/un-prs5-p-qunt',{statsView:'choices',slot:'card1'}]]){
  const response=await get(path,params);
  const html=params.statsView?(await response.json()).controls:await response.text();
  for(const key of Object.keys(keys).filter(key=>!['jp','all-element-atk'].includes(key)))assert.ok(html.includes('data-vc-feature="'+key+'"'),path+' includes control '+key);
  assert.doesNotMatch(html,/data-vc-feature="(?:jp|all-element-atk)"/);
  for(const label of ['Physical Dmg Up','Magic Dmg Up','Physical Dmg Taken','Magic Dmg Taken'])assert.ok(html.includes('>'+label+'<'),path+' renders '+label);
  assert.match(html,/>Attack Res</);
}
console.log('Archive-verified Quick Effects counts:',JSON.stringify(counts));
const defaultCatalog=await json('/vision-cards',{view:'results'});
assert.match(defaultCatalog.summary,/^332 Vision Cards of 334/);
assert.doesNotMatch((await json('/vision-cards',{view:'results',q:'Lion Castle'})).html,/The Lion Castle Reborn/);
assert.match((await get('/vision-cards/'+lion)).status.toString(),/^200$/);
for(const params of [{q:lionName},{q:folded},{q:'Job Points'},{effect:'Acquired JP'},{'vc-feature':'jp'}]){
  const result=await json('/vision-cards',{view:'results',...params});
  assert.match(result.html,/The Lion Castle Reborn/,'catalog reveal: '+JSON.stringify(params));
  assert.match(result.html,/Acquired JP/);
}
for(const params of [{q:'Bloody Escape'},{q:'All Elemental Attack'},{effect:'All Elemental Attack'},{q:'Job Points'}]){
  assert.match((await json('/vision-cards',{view:'results',...params})).html,/BLOODY ESCAPE/,'catalog reveal: '+JSON.stringify(params));
}
assert.doesNotMatch((await json('/vision-cards',{view:'results',q:'Bloody'})).html,/BLOODY ESCAPE/);
assert.equal((await get('/vision-cards/'+elemental)).status,200);
for(const id of hybrids){
  const result=await json('/vision-cards',{view:'results',q:id});
  assert.ok(result.html.includes(id),'compound card remains available to ordinary ID search: '+id);
}
for(const [route,owner] of [['/party-formation',false],['/unit-builder',false],['/wbel/formation',true]]){
  for(const key of ['physical-dmg-taken','magic-dmg-taken']){
    const main=await json(route,{view:'party-picks',slot:'card1','vc-feature':key},owner);
    const sub=await json(route,{view:'party-picks',slot:'card2','vc-feature':key},owner);
    assert.ok(main.items.some(item=>item.id==='VC_LW_ANIM_01'));
    assert.ok(!sub.items.some(item=>item.id==='VC_LW_ANIM_01'),'Dark Anima damage taken effects are main card only');
  }
}
for(const key of ['physical-dmg-up','magic-dmg-up','physical-dmg-taken','magic-dmg-taken']){
  for(const type of [527,528,532,533])for(const calculation of [30,31])assert.ok(!vcFeaturedEffect(key,{effectType:type,calculation}));
}
assert.ok(!vcFeaturedEffect('physical-dmg-up',{effectType:517,calculation:31}));
assert.ok(!vcFeaturedEffect('magic-dmg-up',{effectType:518,calculation:31}));
const ui=await (await get('/import-buffs.picker-compat-v2.js',{'card-picker':'damage-modifiers-v3'})).text();
new (await import('node:vm')).Script(ui);
for(const check of ["vcPickerEffectView(row,gearQuery.q,gearQuery.pickerReveal)","All Elemental Attack +15","vcPickerCanShow(option,query)"])assert.ok(ui.includes(check));
console.log('Default picker hides only Lion Castle and BLOODY ESCAPE; exact names and explicit effects reveal, compound cards preserved, equipped selections and public catalog direct links preserved.');
