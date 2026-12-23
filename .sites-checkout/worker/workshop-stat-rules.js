// Bounded, data-only comparison grammar. Never executes a query as JavaScript.
const workshopStatRuleLength=320;
const workshopStatAliases={agi:'spd',agility:'spd',luck:'luk',evasion:'avd',evade:'avd',accuracy:'hit',acc:'hit',aim:'hit',
  spirit:'mnd',spr:'mnd',tp:'mp',crit:'crt',critevasion:'crta',move:'mov',jump:'jmp'};

const workshopRuleNames={hp:'HP',mp:'TP',ap:'AP',atk:'ATK',def:'DEF',mag:'MAG',mnd:'SPR',dex:'DEX',spd:'AGI',luk:'Luck',
  hit:'Accuracy',avd:'Evasion',crt:'Critical Rate',crta:'Critical Evasion',mov:'Move',jmp:'Jump'};
const workshopRuleShortNames={health:'hp',maxhp:'hp',maxap:'ap',maxtp:'mp',attack:'atk',defense:'def',defence:'def',magic:'mag',
  speed:'spd',dexterity:'dex',critrate:'crt',critical:'crt',criticalrate:'crt',criticalhitrate:'crt',criticalevasion:'crta'};
const workshopRuleNumbers={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,
  twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
function normalizeWorkshopStatRule(input){
  return input.normalize('NFKC').toLowerCase().replace(/[−–]/g,'-').replace(/≥/g,'>=').replace(/≤/g,'<=').replace(/≠|<>/g,'!=').replace(/=>/g,'>=').replace(/=</g,'<=').replace(/:(?=\s*[+-]?\d)/g,' >= ')
    .replace(/&&/g,' and ').replace(/\|\|/g,' or ')
    .replace(/\b\d{1,3}(?:,\d{3})+\b/g,n=>n.replaceAll(',','')).replace(/[,;]+/g,' and ')
    .replace(/(\d)\s*%/g,'$1').replace(/\b(\d+(?:\.\d+)?)\s*\+(?=\s*(?:and\b|or\b|\)|$))/g,'>= $1')
    .replace(/\b(\d+(?:\.\d+)?)\s+or\s+(more|higher|greater|above)\b/g,'>= $1')
    .replace(/\b(\d+(?:\.\d+)?)\s+or\s+(less|lower|fewer|below)\b/g,'<= $1')
    .replace(/\b(?:is\s+)?(?:greater than or equal to|more than or equal to|at least|no less than|not below|minimum(?: of)?)\b/g,' >= ')
    .replace(/\b(?:is\s+)?(?:less than or equal to|at most|no more than|not above|maximum(?: of)?)\b/g,' <= ')
    .replace(/\b(?:is\s+)?(?:more than|greater than|higher than|over|above)\b/g,' > ')
    .replace(/\b(?:is\s+)?(?:less than|lower than|fewer than|under|below)\b/g,' < ')
    .replace(/\b(?:is not equal to|not equal to|does not equal|isn't|is not)(?=\s+(?!missing\b|present\b|recorded\b))/g,' != ')
    .replace(/\b(?:is equal to|equal to|equals|exactly)\b/g,' = ')
    .replace(/\bis\b(?=\s+(?:[+-]?(?:\d|\.)|negative\b|minus\b|zero\b|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|eleven\b|twelve\b|thirteen\b|fourteen\b|fifteen\b|sixteen\b|seventeen\b|eighteen\b|nineteen\b|twenty\b|thirty\b|forty\b|fifty\b|sixty\b|seventy\b|eighty\b|ninety\b))/g,' = ')
    .replace(/\b(?:max(?:imum)?\s+(?:health|hit points)|hit points|health points)\b/g,'hp')
    .replace(/\bmax(?:imum)?\s+(hp|ap|tp)\b/g,'$1')
    .replace(/\bcrit(?:ical)?\s+(?:hit\s+)?rate\b/g,'critrate')
    .replace(/\bcrit(?:ical)?\s+evasi(?:on|ve)\b/g,'critevasion')
    .replace(/\b(?:accuracy|evasion|crit(?:ical)?)\s+rate\b/g,'$1')
    .replace(/\b(?:is\s+)?(?:not recorded|not listed|unrecorded|unlisted|unknown)\b/g,'missing')
    .replace(/\b(?:is\s+)?(?:recorded|listed)\b/g,'present')
    .replace(/\bis\s*(?=[<>!=])/g,' ').replace(/\bis\s+(missing|present)\b/g,'$1').trim();
}
function workshopFuzzyStat(name,fields){
  const synonyms={...workshopStatAliases,...workshopRuleShortNames};
  if(fields.includes(name))return name;
  if(Object.hasOwn(synonyms,name)&&fields.includes(synonyms[name]))return synonyms[name];
  if(!/^[a-z]{3,24}$/.test(name??''))return '';
  const candidates=[...fields.map(k=>[k,k]),...Object.entries(synonyms).filter(([,key])=>fields.includes(key))];
  const distance=(a,b)=>{
    if(a.length===b.length){
      const diff=[...a].map((x,i)=>x===b[i]?-1:i).filter(i=>i>=0);
      return diff.length===1||(diff.length===2&&diff[0]+1===diff[1]&&a[diff[0]]===b[diff[1]]&&a[diff[1]]===b[diff[0]]);
    }
    if(Math.abs(a.length-b.length)!==1)return false;
    const [short,long]=a.length<b.length?[a,b]:[b,a];
    let i=0;while(i<short.length&&short[i]===long[i])i++;
    return short.slice(i)===long.slice(i+1);
  };
  const prefixes=new Set(candidates.filter(([term])=>term.startsWith(name)).map(([,key])=>key));
  if(prefixes.size===1)return [...prefixes][0];
  if(prefixes.size>1)return '';
  const nearby=new Set(candidates.filter(([term])=>term.length>=3&&distance(name,term)).map(([,key])=>key));
  return nearby.size===1?[...nearby][0]:'';
}

function workshopStatRules(source,fields){
  const raw=String(source??'').trim();
  if(!raw)return {error:'',match:()=>true,comparisons:[]};
  const invalid=message=>({error:message,match:()=>false,comparisons:[]});
  if(raw.length>workshopStatRuleLength)return invalid('Stat rule is too long.');
  const input=normalizeWorkshopStatRule(raw);
  const scan=/\s*([a-z][a-z0-9-]*|[+-]?(?:\d{1,6}(?:\.\d{1,4})?|\.\d{1,4})|>=|<=|!=|==|[<>=()&|!])/gy;
  const tokens=[];
  while(scan.lastIndex<input.length){
    const result=scan.exec(input);
    if(!result)return invalid('Use stat comparisons, AND, OR, NOT, or parentheses.');
    tokens.push(result[1]);
  }
  let i=0;
  const visible=tokens.map(token=>({and:'AND','&':'AND',or:'OR','|':'OR',not:'NOT','!':'NOT'})[token]||token);
  const comparisons=[],fieldsUsed=new Set();
  const take=(...expected)=>expected.includes(tokens[i])?(i++,true):false;
  const one=()=>{
    if(take('(')){
      const nested=or();
      if(!take(')'))throw Error('Close the open parenthesis.');
      return nested;
    }
    let absent=take('missing');
    if(take('has','with'))absent=take('no');
    const name=tokens[i], nameIndex=i++;
    const key=workshopFuzzyStat(name,fields);
    if(!key)throw Error(name?'Unknown or ambiguous stat: '+name+'. Try a name such as HP, ATK, or AGI.':'Enter a stat name.');
    fieldsUsed.add(key);visible[nameIndex]=workshopRuleNames[key]||key.toUpperCase();
    if(absent||take('missing'))return row=>!Number.isFinite(row[key]);
    if(take('present'))return row=>Number.isFinite(row[key]);
    if(i===tokens.length||['and','&','or','|',')'].includes(tokens[i])){visible[nameIndex]+=' present';return row=>Number.isFinite(row[key]);}
    const shorthand=/^[+-]?(?:\d|\.\d)/.test(tokens[i]||'');
    const op=shorthand?'>=':tokens[i++];
    if(!['>=','<=','>','<','=','==','!='].includes(op))throw Error('Choose a comparison for '+name+', such as at least 10.');
    const start=i;
    let word=tokens[i++],wanted;
    if(/^[+-]?(?:\d{1,6}(?:\.\d{1,4})?|\.\d{1,4})$/.test(word??'')){wanted=Number(word);}
    else{
      const sign=['negative','minus'].includes(word)?-1:1;
      if(sign<0)word=tokens[i++];
      if(!word||!word.split('-').every(x=>Object.hasOwn(workshopRuleNumbers,x)))throw Error('Enter a number after '+op+'.');
      const parts=word.split('-');
      const first=workshopRuleNumbers[parts[0]];
      if(parts.length===1&&first>=20&&first%10===0&&workshopRuleNumbers[tokens[i]]>0&&workshopRuleNumbers[tokens[i]]<10)parts.push(tokens[i++]);
      const extra=workshopRuleNumbers[parts[1]];
      if(parts.length>2||(parts.length===2&&!(first>=20&&first%10===0&&extra>0&&extra<10)))throw Error('Enter a number after '+op+'.');
      wanted=sign*(first+(extra||0));
    }
    visible[start]=(shorthand?'>= ':'')+String(wanted);for(let j=start+1;j<i;j++)visible[j]='';
    comparisons.push({key,op,value:wanted});
    return row=>{
      const actual=row[key];
      if(!Number.isFinite(actual))return false;
      return ({'>=':actual>=wanted,'<=':actual<=wanted,'>':actual>wanted,'<':actual<wanted,
        '=':actual===wanted,'==':actual===wanted,'!=':actual!==wanted})[op];
    };
  };
  const unary=()=>{if(take('not','!')){const inner=unary();return row=>!inner(row);}return one();};
  const and=()=>{const parts=[unary()];while(take('and','&'))parts.push(unary());return row=>parts.every(test=>test(row));};
  const or=()=>{const parts=[and()];while(take('or','|'))parts.push(and());return row=>parts.some(test=>test(row));};
  try{
    const evaluate=or();
    if(i!==tokens.length)throw Error('Join comparisons with AND or OR.');
    return {error:'',match:row=>evaluate(row||{}),comparisons,fieldsUsed:[...fieldsUsed],interpreted:visible.filter(Boolean).join(' ').replace(/\( /g,'(').replace(/ \)/g,')')};
  }catch(e){return invalid(e.message);}
}
function workshopAppendStatRequirement(existing,key,op,value,fields){
  const number=String(value??'').trim();
  if(!fields.includes(key)||!['>=','<=','>','<','=','!='].includes(op)||!/^[+-]?\d{1,6}(?:\.\d{1,4})?$/.test(number))
    return {error:'Choose a stat, an operator, and a numeric value.'};
  const field=({spd:'AGI',luk:'Luck',hit:'Accuracy',avd:'Evasion',mnd:'SPR',mp:'TP'})[key]||key;
  const term=field+' '+op+' '+number, current=String(existing??'').trim();
  const rule=current?'('+current+') AND '+term:term;
  const {error}=workshopStatRules(rule,fields);
  return error?{error}:{rule,error:''};
}
function workshopStatRuleInput(value,facets,basis,{showFields=true,exampleRule,label='Stat rule'}={}){
  if(!facets.length)return '';
  const keys=facets.map(([key])=>key);
  const example=exampleRule??(keys.includes('hp')?'HP at least 500':keys.includes('spd')?'AGI above 5':(workshopRuleNames[keys[0]]||keys[0].toUpperCase())+' at least 10');
  const parsed=workshopStatRules(value,keys),error=parsed.error;
  return '<div class="workshop-stat-rule-control"><label>'+e(label)+' <input type="text" name="stat-rule" data-workshop-stat-rule="'+e(keys.join(','))+
    '" maxlength="'+workshopStatRuleLength+'" placeholder="'+e(example)+'" value="'+e(value||'')+'"'+(error?' aria-invalid="true"':'')+'></label>'+
    '<p class="gear-filter-note">Try “HP at least 500”, “AGI above 5”, or “SPR missing”. Join rules with AND or OR. '+e(basis)+
    (showFields?' Fields: '+e(facets.map(([key,label])=>(workshopStatAliases[label.toLowerCase()]===key?label:key.toUpperCase())).join(', '))+'.':'')+'</p>'+
    '<p data-stat-rule-feedback role="status"'+(error||parsed.interpreted?'':' hidden')+'>'+e(error||(parsed.interpreted?'Using: '+parsed.interpreted:''))+'</p></div>';
}
function workshopSyncStatRule(field){
  const feedback=field?.closest('.workshop-stat-rule-control')?.querySelector('[data-stat-rule-feedback]');
  if(!feedback)return;
  const {error,interpreted}=workshopStatRules(field.value,field.dataset.workshopStatRule.split(','));
  const message=error||(interpreted?'Using: '+interpreted:'');
  feedback.hidden=!message;
  if(feedback.textContent!==message)feedback.textContent=message;
  if(error)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid');
}
