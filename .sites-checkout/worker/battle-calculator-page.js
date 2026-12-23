const battleCheckTools={
  healing:{title:'Healing',desc:'Estimate MAG- or max-HP-based healing, with Healing Power and Faith.',fields:[
    ['mag','MAG',500,0,99999],['modifier','Heal modifier (%)',120,0,1000],['caster','Caster Faith',97,0,100],['target','Target Faith',97,0,100],
    ['health','Target max HP',5000,0,999999],['hpRate','HP-based heal (%)',25,0,100],['up','Healing Power Up',0,0,200],['down','Healing Power Down',0,0,200]],
    note:'MAG-based healing applies both units’ Faith. The HP-based branch uses no Faith, and applies Up minus Down. Enter the combined Healing Power from both units. The result is before overheal.'},
  critical:{title:'Critical Rate',desc:'Compare attacker DEX and Crit against target Luck and Critical Evasion.',fields:[
    ['dex','Attacker DEX',250,0,9999],['crit','Attacker Crit',20,-300,300],['luck','Target Luck',300,0,9999],['avoid','Target Critical Evasion',0,-300,300]],
    note:'Uses the workbook’s Critical Rate model. The practical chance is capped from 0% to 100%, conditional on the attack hitting.'},
  accuracy:{title:'Hit Rate',desc:'Estimate whether a move lands, including the workbook’s Blind adjustment.',fields:[
    ['dex','Attacker DEX',250,0,9999],['luck','Attacker Luck',300,0,9999],['accuracy','Attacker Accuracy',20,-300,300],['targetAgi','Target AGI',100,0,999],['targetLuck','Target Luck',300,0,9999],['evasion','Target Evasion',30,-300,300],['bonus','Additional move accuracy',0,-100,300],['goal','Target hit chance (%)',100,1,100]],
    toggles:[['blind','Attacker is Blinded'],['guaranteed','Guaranteed Hit is active']],
    note:'Blind halves the attacker accuracy term, including additional move accuracy. Facing applies separately. For Guaranteed Hit that has been nullified, leave Guaranteed Hit unchecked.'},
  status:{title:'Status Chance',desc:'Estimate the chance to apply a status from its base rate, the target’s resistance, and both units’ Faith.',fields:[
    ['base','Base activation rate (%)',67,0,200],['res','Target status resistance',0,-200,200],['caster','Caster Faith',97,0,100],['target','Target Faith',50,0,100]],
    note:'Conditional on the attack landing. Does not simulate reactions, separate hit checks, or explicit immunity effects.'},
  penetration:{title:'Pen Checker',desc:'See how many points of one defensive layer survive an imperil and penetration.',fields:[
    ['base','Starting resistance or DEF/SPR',30,-300,300],['down','Flat reduction',0,0,500],['pen','Piercing rate (%)',80,0,100]],
    note:'Flat reduction applies first. Pierce only reduces a positive remainder. Rounded to the same whole points as Damage Calculator.'},
  chaining:{title:'Chaining',desc:'Estimate a multi-hit total from prior type and elemental chains and chain resistance.',fields:[
    ['damage','Damage input',24776,0,99999999],['hits','Hits',3,1,20],['typeLinks','Existing type chain links',2,0,20],['elementLinks','Existing elemental chain links',2,0,20],['typeRes','Type Chain Res',0,-100,100],['elementRes','Elemental Chain Res',0,-100,100]],
    toggles:[['selfChain','Damage input already includes the move’s own chain, but no prior links',true],['noType','Do not apply type chains'],['noElement','Do not apply elemental chains']],
    note:'Equal damage per hit. Each applicable chain grows by one link per hit, up to 20 links per lane and +400% damage combined. Damage limit and other combat layers are not applied.'}
};

const rawBattleChecks=['critical','accuracy','status','penetration','chaining'];
const battleToolButton=(path,label)=>'<a class="button client-enamel" href="'+path+'">'+label+'</a>';
function battleCalculatorFields(key) {
  const tool=battleCheckTools[key];
  const outputId=key==='healing'?'calculator-result':'combat-check-result-'+key;
  const field=([name,label,value,min,max])=>'<label>'+label+'<input type="number" name="'+name+'" value="'+value+'" min="'+min+'" max="'+max+'" step="'+(['damage','hits','typeLinks','elementLinks','goal'].includes(name)?1:'any')+'" required></label>';
  const groups={
    healing:[['Magic heal',['mag','modifier','caster','target']],['Percentage heal',['health','hpRate']],['Healing Power',['up','down']]],
    accuracy:[['Attacker',['dex','luck','accuracy','bonus']],['Target',['targetAgi','targetLuck','evasion']],['Hit chance goal',['goal']]],
    critical:[['Attacker',['dex','crit']],['Target',['luck','avoid']]],
    status:[['Effect',['base','res']],['Faith',['caster','target']]],
    penetration:[['Defensive layer',['base','down','pen']]],
    chaining:[['Attack',['damage','hits']],['Type chain',['typeLinks','typeRes']],['Element chain',['elementLinks','elementRes']]]
  };
  const settings=(tool.toggles??[]).map(([name,label,checked])=>'<label class="turn-overflow"><input type="checkbox" name="'+name+'"'+(checked?' checked':'')+'> '+label+'</label>').join('')+(key==='accuracy'?'<label>Facing<select name="facing"><option value="front">Front · +0</option><option value="side">Side · +15</option><option value="back">Back · +30</option></select></label>':'');
  const affinityField=(name,label)=>field([name,label,0,0,9999]);
  const affinity=key==='critical'||key==='accuracy'?'<details class="calculator-advanced battle-raw-options"><summary>Affinity adjustments</summary><fieldset><legend>Add only bonuses not included above</legend>'+
    affinityField('affDex','Attacker affinity DEX')+(key==='accuracy'?affinityField('affLuck','Attacker affinity Luck')+affinityField('affAgi','Target affinity AGI'):'')+
    affinityField('affTargetLuck','Target affinity Luck')+'</fieldset></details>':'';
  const otherPens=key==='penetration'?'<details class="calculator-advanced battle-raw-options"><summary>Compare more layers</summary>'+[
    ['type','Attack type resistance'],['element','Elemental resistance'],['scale','Unit or area resistance']
  ].map(([prefix,label])=>'<fieldset><legend>'+label+'</legend>'+field([prefix+'Base','Starting resistance',0,-300,300])+field([prefix+'Down','Flat reduction',0,0,500])+field([prefix+'Pen','Effective piercing rate (%)',0,0,100])+'</fieldset>').join('')+'</details>':'';
  const formula=key==='healing'?'<p><strong>Magic:</strong> Floor MAG × skill modifier × Healing Power, then apply both units’ Faith and floor again. <strong>Percentage:</strong> Max HP × heal rate × Healing Power.</p>':
    key==='critical'?'<p>25 × DEX<sup>0.35</sup> + Crit − 20 × target Luck<sup>0.37</sup> − target Critical Evasion.</p>':'';
  return '<section class="battle-check-content" data-battle-check="'+key+'">'+
    '<div class="battle-check-layout"><form class="turn-tool-form battle-check-form" aria-label="'+tool.title+' inputs">'+
    groups[key].map(([label,names])=>'<fieldset><legend>'+label+'</legend>'+names.map(name=>field(tool.fields.find(f=>f[0]===name))).join('')+'</fieldset>').join('')+
    (settings?'<fieldset><legend>Options</legend>'+settings+'</fieldset>':'')+affinity+otherPens+calculatorActions(outputId)+'</form>'+
    '<section class="damage-panel battle-check-output" id="'+outputId+'" aria-labelledby="'+outputId+'-title"><h3 id="'+outputId+'-title">'+(key==='healing'?'Projected healing':'Result')+'</h3><dl aria-live="polite" data-battle-check-output></dl>'+
    (key==='chaining'?'<details data-chain-breakdown hidden><summary>Per-hit breakdown</summary><table class="turn-sheet"><thead><tr><th scope="col">Hit</th><th scope="col">Chain multiplier</th><th scope="col">Estimated damage</th></tr></thead><tbody></tbody></table></details>':'')+
    '</section></div><details class="calculator-advanced calculator-method"><summary>Formula &amp; assumptions</summary><p>'+tool.note+'</p>'+formula+'</details><noscript>Calculations require JavaScript.</noscript></section>';
}
function damageCombatChecks(selected=''){
  return '<details class="damage-panel turn-tool battle-combat-checks" id="combat-checks" data-combat-checks'+(rawBattleChecks.includes(selected)?' open':'')+'>'+
    '<summary>Combat checks <span>Use exact values without loading a build.</span></summary><div class="battle-raw-checks">'+rawBattleChecks.map(key=>
      '<details class="calculator-advanced battle-raw-check" id="combat-check-'+key+'"'+(selected===key?' open':'')+'><summary>'+battleCheckTools[key].title+'</summary>'+battleCalculatorFields(key)+'</details>'
    ).join('')+'</div></details><script type="module" src="/battle-calculators.v2.js"></script>';
}
function workshopBattleCalculator(key){
  if(key&&key!=='healing')return null;
  const healing=key==='healing',title=healing?'Healing Calculator':workshopTurnTitle;
  const lead=healing?'Compare a spell’s MAG-based heal with a percentage heal.':workshopTurnLead;
  const tools=healing&&standaloneTurnCalculatorPublic?battleToolButton('/battle-calculators',workshopTurnTitle):battleToolButton('/damage-calculator','Damage Calculator');
  const content=healing?battleCalculatorFields(key):workshopTurnTool()+
    '<p class="battle-guide-footnote">Check whether speed gives you two turns in a row. For damage, crit, hit rate, status, penetration and chains, use Damage Calculator.</p>';
  return layout(title,'<section class="canvas client-frame damage-calc turn-tool battle-guide">'+
    '<header class="client-titlebar damage-title"><h1'+(healing?'':' id="ct-tool-title"')+'>'+e(title)+'</h1>'+
    '<p class="workshop-page-lead">'+e(lead)+'</p><nav class="damage-title-links" aria-label="Related Workshop tools">'+tools+'</nav></header>'+content+'</section>'+
    (healing?'<script type="module" src="/battle-calculators.v2.js"></script>':''),'/battle-calculators',200,true);
}
