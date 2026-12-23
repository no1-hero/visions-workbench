import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const harness=source+'\nexport {formationAbilityRows,formationDossierReports,listApiUnits,tableData};';
const {default:worker,formationAbilityRows,formationDossierReports,listApiUnits,tableData}=
  await import('data:text/javascript;base64,'+Buffer.from(harness).toString('base64'));
const db={
  prepare(){return {bind(){return this;},async first(){return null;}};},
  async batch(statements){return statements.map(()=>({results:[]}));}
};
async function get(path){
  const response=await worker.fetch(new Request(new URL(path,'https://workshop.test')),{DB:db});
  assert.equal(response.status,200,path);
  return response;
}
const reports=html=>[...html.matchAll(/data-party-ability="([^"]+)"[^>]*>[^<]+<\/button><template data-party-ability-description>([\s\S]*?)<\/template>(?=<button type="button" data-party-ability|<\/dd>)/g)];
const fixture=new URLSearchParams({unit:'UN_LW_P_STRN_10','p2-unit':'UN_LW_P_BELL','p3-unit':'UN_LW_P_JEDN_04'});
const live=await (await get('/party-formation?view=party-stats&'+fixture)).json();
const expectations=[
  ['un-lw-p-strn-10',['Hidden Art: Kurobara','Hidden Art: Shishi','Western Art: Shokuzai','Forbidden Art: Kokushin']],
  ['un-lw-p-bell',['Belle&#39;s Special Full Course','Mysterious Charm','Gently, Like a Caress','Medicine from Sensei']],
  ['un-lw-p-jedn-04',['Flame Guard Command','Indomitable Pursuit','Breaking Rainbow Blade','Bushido: Flame Vein']]
];
async function verify(card,slug,names){
  const dossier=await (await get('/pages/'+slug)).text();
  assert.deepEqual(reports(card).map(match=>match[1]),names,slug);
  for(const [,name,markup] of reports(card)){
    assert.match(markup,/class="ability-description"/,name);
    assert.match(markup,/ability-description-joined/);
    assert.doesNotMatch(markup,/mastery-effect-grid|data-full-ability-description/);
    if(name==='Flame Guard Command')assert.match(markup,/before attacking[\s\S]*on Critical Hit[\s\S]*seals target/);
    assert.ok(dossier.includes(markup),slug+' → '+name+' must reuse the exact public unit report');
  }
}
for(const [i,[slug,names]] of expectations.entries())await verify(live.formationCards[i],slug,names);
const full=await (await get('/party-formation?'+fixture)).text();
assert.deepEqual(reports(full).map(match=>match[1]),expectations.flatMap(([,names])=>names));
for(const [slug,name] of [['un-prs5-p-jokr','Full Power!'],['un-prs5-p-jokt','Full Power! Enhanced']]){
  const preview=await (await get('/party-formation?view=party-stats&unit='+slug)).json();
  await verify(preview.formationCards[0],slug,['We Have to Survive!',name,'Eigaon','Riot Gun']);
}

// The dossier must use the exact board replacement, not the similarly named archive move.
const patchedCases=[
  ['un-vkpf-p-lzrd','Darkga [Necromancer]','SK_WORKSHOP_DEC12_LW_EC_BLM_A_06B_VKPF_P_LZRD',1,/Dark Res[\s\S]*(?:reduces AP|lowers AP|AP Damage)/i],
  ['un-lw-p-slva',"Shelva's Twilight Veil",'SK_WORKSHOP_DEC12_LW_EC_CLR_A_02_LW_P_SLVA',2,/(Light\/Dark Res|Light Res[\s\S]*Dark Res)/i]
];
const patchedRoster=await listApiUnits(db);
for(const [slug,name,id,count,effect] of patchedCases){
  const unit=patchedRoster.find(row=>row.workshop?.slug===slug);
  const dossier=await (await get('/pages/'+slug)).text();
  const map=await formationDossierReports(unit);
  const result=await (await get('/party-formation?view=party-stats&unit='+slug)).json();
  const matching=reports(result.formationCards[0]).filter(([,label])=>label.replaceAll('\u2019',"'")===name);
  assert.equal(matching.length,count,slug);
  assert.match(map.get(id).markup,effect);
  for(const [,,markup] of matching){
    assert.equal(markup,map.get(id).markup);
    assert.ok(dossier.includes(markup),slug+' exact rendered dossier markup');
  }
  if(slug==='un-vkpf-p-lzrd'){
    assert.ok(map.has('SK_LW_BLM_DARK_M_5'),'ordinary Darkga remains separate');
    assert.notEqual(map.get('SK_LW_BLM_DARK_M_5').markup,map.get(id).markup);
    assert.doesNotMatch(dossier,/Thundaga \[Disposer\]/);
  }else assert.doesNotMatch(dossier,/Dual Veil: Dark &amp; Earth/);
}
let total=0;
const [units,skills]=await Promise.all([listApiUnits(db),tableData('abilities')]);
for(const unit of units){
  const dossier=await formationDossierReports(unit);
  for(const [label,rows] of formationAbilityRows(unit,skills)){
    for(const row of rows){
      assert.ok(dossier.has(row.id)||dossier.has(row.original),unit.name+' → '+label+' → '+row.name);
      total++;
    }
  }
}
assert.ok(total>1200);
console.log('Exact unit dossier markup verified for Formation samples and regular/TEST variants; '+total+' Formation abilities matched across the roster.');
