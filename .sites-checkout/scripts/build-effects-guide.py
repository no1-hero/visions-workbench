"""Project player-facing effect labels from the verified WOTV archive.

Every published label requires evidence from a playable unit’s archived kit or board.
The generated index includes source-unit counts, examples, and exact ability IDs.
"""
import argparse
import gzip
from collections import Counter, defaultdict
from html import unescape
import json
from pathlib import Path
import re
import unicodedata
from zipfile import ZipFile

CATEGORY = [
    'Beneficial statuses', 'Harmful statuses', 'Offensive ability effects',
    'Defensive ability effects', 'Stats & resources', 'Turn order & targeting',
    'Resistances & debuff protection', 'Seals, removal & immunity',
    'Named triggers & special effects',
    'Attack Resistances', 'Elemental Resistances', 'Evasion',
    'Critical Hits', 'Penetration', 'Healing & Recovery', 'Damage Reduction', 'Species Killers', 'Element Eaters'
]
HARMFUL = '''Berserk|Blind|Charm|Chicken|Confusion|Curse|Disable|Doom|Frostbite|Gradual Petrify|Immobilize|Instant Death|Paralysis|Petrify|Poison|Silence|Sleep|Slow|Stop|Stun|Toad'''.split('|')
BENEFICIAL = '''AP Auto-Restore|Boost|Courage|Float|Haste|Innocence|Protect|Quicken|Regen|Refresh|Reraise|Shell'''.split('|')
SKIP_GLOSSARY = {
    'BUFF_CondAllStrenResist', 'BUFF_Effect', 'BUFF_Failure', 'BUFF_Unknown',
    'BUFF_ExeShieldTarget1', 'BUFF_ExeShieldTarget2', 'BUFF_ExeShieldTarget3',
    'BUFF_ReduceDmgDistDown', 'BUFF_ReduceDmgDistFar', 'BUFF_ReduceDmgDistNear',
    'BUFF_ReduceDmgDistUp', 'BUFF_Reduction', 'BUFF_Release',
    'BUFF_ReleaseReduceDmgDistDown', 'BUFF_ReleaseReduceDmgDistUp',
    'BUFF_StrengthSumRateDown', 'BUFF_OtherReduceMagDmgDist', 'BUFF_OtherReducePhyDmgDist',
    'BUFF_Buff', 'BUFF_Debuff', 'BUFF_Invalid', 'BUFF_CastTimeBuff', 'BUFF_CastTimeDebuff'
}
ALIASES = {
    'ap cost rate': ['AP Cost Reduction', 'AP Consumption', 'AP Consumption Reduction'],
    'debuff reduction rate': ['Debuff Weakening'], # Workshop terminology; not All Debuff Res.
    'physical dmg reduction': ['Phys Dmg Reduction', 'Physical Damage Reduction', 'Reduction of Phys Dmg Taken'],
    'magic dmg reduction': ['Magic Damage Reduction', 'Magical Damage Reduction'],
    'accuracy': ['Accuracy Rate', 'Hit Rate'], 'evasion': ['Evasion Rate', 'Evade'],
    'critical evasion': ['Critical Evasion Rate', 'Crit Evade'],
    'all-elem attack': ['All Elemental Attack', 'All Element Attack'],
    'all-elem attack res': ['All Elemental Res', 'All Elemental Resistance'],
    **{f'{el} res': [f'{el.title()} Attack Res'] for el in ('fire','ice','wind','earth','lightning','water','light','dark')},
    'non-elem attack': ['Non-elemental attack', 'Non-elemental damage'],
    'agi': ['Agility', 'Speed'], 'luck': ['LUK'],
    'spr': ['Spirit'], 'ct': ['Charge Time'],
    'damage limit': ['Damage cap'],
    'remove buff': ['Dispel Buff'], 'remove debuff': ['Esuna Debuff'],
    'area attack res': ['Area Res', 'AoE Res'],
    'unit attack res': ['Single-target Res'],
    'phys dmg reduction piercing rate': ['Physical Dmg Reduction Piercing Rate'],
}
# Exact localized spellings that the Workshop already uses interchangeably.
DISPLAY = {'??? killer': 'Species Killer (Unspecified)',
           '??? killer upon magic attack': 'Species Killer (Unspecified, Magic Attacks)',
           '??? killer upon phys attack': 'Species Killer (Unspecified, Physical Attacks)',
           'phys dmg reduction': 'Physical Dmg Reduction',
           'area res': 'Area Attack Res', 'all elemental res': 'All-elem Attack Res',
           'ap consumption down': 'AP Cost Rate', 'ap consumption reduction': 'AP Cost Rate',
           'magical dmg reduction': 'Magic Dmg Reduction'}
for _kind in ('Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark'):
    for _ending in ('attack res','res up','attack res up'):
        DISPLAY[f'{_kind.lower()} {_ending}'] = f'{_kind} Res'
for _kind in ('Slash','Pierce','Strike','Missile','Magic'):
    DISPLAY[f'{_kind.lower()} res up'] = f'{_kind} Res'
# Named labels supplied by currently shipped, source-linked report mappings, not loose display text.
ADDITIONAL = {
    'Physical Proximity Res': 'Defensive ability effects',
    'Magic Proximity Res': 'Defensive ability effects',
    'Physical Damage Reduction for Wider Attack Area': 'Defensive ability effects',
    'Magic Damage Reduction for Wider Attack Area': 'Defensive ability effects',
    'Physical Damage Boost': 'Offensive ability effects', 'Magic Damage Boost': 'Offensive ability effects',
    'Type Chain Res': 'Resistances & debuff protection', 'Elemental Chain Res': 'Resistances & debuff protection',
    'Remove All Buffs': 'Seals, removal & immunity', 'Remove All Debuffs': 'Seals, removal & immunity',
    'Barrier': 'Defensive ability effects', 'Physical Barrier': 'Defensive ability effects',
    'Magic Barrier': 'Defensive ability effects',
}
GENERIC_EXPRS = {'raises stats when equipped to unit.', 'bestows ability when equipped to unit.'}

def clean(s):
    s = unescape(s)
    s = re.sub(r'<br\s*/?>', ' ', s, flags=re.I)
    s = re.sub(r'</?(?:nobr|div|p|span|b|i|em|strong|color|size)(?=[\s=>/])[^>]*>', '', s, flags=re.I)
    s = s.replace('\u00ad','')
    return ' '.join(s.split()).strip()

def normalized(s):
    s = ''.join(c for c in unicodedata.normalize('NFKD',s) if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', s.lower().replace('’',"'").replace('−','-')).strip()

def latin_label(s):
    return 0 < len(s) <= 155 and bool(re.search(r'[A-Za-z]',s)) and not re.search(r'\{\d+\}|[<>]|\b(?:BUFF|SKE|SK|UN)_[A-Z0-9_]+\b',s)

def category(name,key=''):
    n=normalized(name)
    if n in [normalized(x) for x in HARMFUL]: return CATEGORY[1]
    if n in [normalized(x) for x in BENEFICIAL]: return CATEGORY[0]
    if key.startswith('BUFF_KillerElement') and not key.startswith('BUFF_KillerElementDamage'):
        return 'Element Eaters'
    if key.startswith('BUFF_KillerSpecies') or key == 'BUFF_OtherKillerSpecies' or n.startswith('species killer'):
        return 'Species Killers'
    if re.search(r'\b(?:seal(?:ed)?|nullif\w+|remov(?:e|al|es|ed)|dispel|esuna|unbreakable)\b',n):
        if ('unbreakable' in n or 'spiker destruction sealed' in n): return CATEGORY[3]
        return CATEGORY[7]
    if re.search(r'\b(?:piercing rate|penetration|res piercing)\b', n): return 'Penetration'
    if re.search(r'\b(?:critical|crit)\b', n): return 'Critical Hits'
    if re.search(r'\b(?:evasion|evade|accuracy|hit rate)\b', n) and 'guaranteed hit' not in n: return 'Evasion'
    if re.search(r'\b(?:damage|dmg) reduction\b', n): return 'Damage Reduction'
    if re.fullmatch(r'(?:(?:all )?attack(?: type| category)?|slash|pierce|strike|missile|magic|unit attack|area attack|area)(?: attack)? (?:res|resistance)(?: (?:up|down))?', n):
        return 'Attack Resistances'
    if re.fullmatch(r'(?:all[- ]elem(?:ental)?|fire|ice|wind|earth|lightning|water|light|dark)(?: attack)? (?:res|resistance)(?: (?:up|down))?', n):
        return 'Elemental Resistances'
    if re.search(r'\b(?:healing power|hp recovery|recovery power|healing received|healing done|hp absorb)\b', n):
        return 'Healing & Recovery'
    if key.startswith(('BUFF_Killer','UFF_Killer')) or re.search(r'\b(?:eater|killer|chain continuation|through-target|guaranteed hit|critical hit|damage limit|dmg limit|piercing rate|repeat scaling|dmg (?:up|boost)|damage (?:up|boost)|ignore negative)\b',n) or n in {'type chain','elemental chain'}:
        return CATEGORY[2]
    if re.search(r'barrier|spiker|runic|reflect|attack evasion rate|perfect .*evasion|(?:physical|phys|magic) (?:damage|dmg) (?:reduction|down|taken up)|proximity res|(?:unit|area) attack res$',n):
        return CATEGORY[3]
    if key.startswith(('BUFF_Resist','GL_BUFF_Elem')) or re.search(r'\b(?:res|resistance|debuff reduction rate|debuff weakening)\b',n):
        return CATEGORY[6]
    if re.search(r'\b(?:activation time|turn extension|cast(?:ing)? time|ct(?: (?:up|down|change))?|range|height|area buff|effect area|targeting|hate|ignore terrain|airborne)\b', n):
        return CATEGORY[5]
    if key.startswith(('BUFF_Attack','BUFF_Elem')) or re.search(r'(?:^| )attack(?: up| down)?$|\b(?:reaction block rate|critical dmg|hit rate|accuracy)\b',n):
        return CATEGORY[2]
    if key.startswith('BUFF_Other') or key.startswith('BUFFHEAL_') or re.fullmatch(r'(?:max )?(?:hp|tp|ap|atk|def|mag|spr|agi|dex|luck|move|jump)',n) or re.search(r'\b(?:consum(?:e|ption)|recover(?:y)?|cost|restor(?:e|ation)|gain|healing|evocation)\b',n):
        return CATEGORY[4]
    return CATEGORY[8]

def playable_guide_evidence(load):
    # The API snapshot already resolves the playable unit roster's EX upgrades.
    roster=json.loads(gzip.decompress(Path('worker/api-data/units.json.gz').read_bytes()))
    boards={r['iname']:r['panels'] for r in load('tables/UnitAbilityBoard')}
    skills={r['iname']:r for r in load('tables/Skill')}
    buffs={r['iname']:r for r in load('tables/Buff')}
    names=load('text/BuffName')
    api_skills=json.loads(gzip.decompress(Path('worker/api-data/abilities.json.gz').read_bytes()))
    referenced_by=defaultdict(set)
    owners=defaultdict(set)
    skill_owners=defaultdict(set)
    def ids(value):
        if isinstance(value,str) and (value in buffs or value in skills):
            yield value
        elif isinstance(value,list):
            for entry in value:yield from ids(entry)
        elif isinstance(value,dict):
            for key,entry in value.items():
                if key!='iname':yield from ids(entry)
    edge_cache={}
    def reachable(root):
        seen=set()
        pending=[root]
        while pending:
            key=pending.pop()
            if key in seen or key not in buffs and key not in skills:continue
            seen.add(key)
            if key not in edge_cache:
                edge_cache[key]=tuple(ids(buffs.get(key) or skills[key]))
            pending.extend(edge_cache[key])
        return seen
    reach_cache={}
    valid_roots=api_skills.keys() & skills.keys()
    for unit_id,unit in roster.items():
        root=unit.get('dreamEnhancements') or {}
        pending=set((unit.get('resolvedAbilityIds') or {}).values())|set(unit['abilityIds'])|set(unit['masteryAbilityIds'])|set(root.get('abilityIds',[]))
        pending.update(panel.get('value') for panel in boards.get(unit_id,[]) if panel.get('panel_effect_type')==2)
        for source in pending:
            if not isinstance(source,str):continue
            if source not in reach_cache:reach_cache[source]=reachable(source)
            for key in reach_cache[source]:
                if key in buffs:owners[key].add(unit_id)
                if key in skills:skill_owners[key].add(unit_id)
                if source in valid_roots:referenced_by[key].add((source,unit_id))
    # These numeric types are checked against linked, localized records. An
    # unknown type cannot promote a glossary label just because it resembles it.
    types={
      1:'Max HP',2:'Max TP',3:'Max AP',4:'CT',21:'ATK',22:'DEF',23:'MAG',24:'SPR',
      25:'DEX',26:'AGI',27:'Luck',28:'Move',29:'Jump',81:'Regen',82:'Refresh',83:'AP Auto-Restore',84:'Poison',
      85:'Blind',86:'Sleep',87:'Silence',88:'Paralysis',89:'Confusion',90:'Charm',
      91:'Petrify',92:'Toad',95:'Haste',96:'Slow',97:'Stop',98:'Stun',99:'Immobilize',
      100:'Disable',101:'Berserk',102:'Doom',103:'Revive',104:'Reraise',105:'Protect',
      106:'Shell',107:'Reflect',110:'Float',111:'Instant Death',112:'Quicken',
      113:'Courage',114:'Perfect Phys Evasion',115:'Perfect Magic Evasion',
      151:'Initial AP',152:'Range',155:'Accuracy',156:'Evasion',
      157:'Critical Dmg',158:'Critical Hit Rate',159:'Critical Evasion',180:'Hate',
      190:'Acquired AP',200:'All Debuff Res',300:'Buff Turn Extension',301:'Debuff Turn Extension',
      310:'Unit Attack Res',311:'Area Attack Res',312:'Damage Limit',314:'DEF Piercing Rate',
      316:'AP Cost Rate',319:'SPR Piercing Rate',347:'Healing Power',350:'Reaction Block Rate',
      356:'Type Chain Res',357:'Elemental Chain Res',363:'Debuff Reduction Rate',
      364:'Physical Proximity Res',365:'Magic Proximity Res',368:'Unit Attack Res Piercing Rate',
      369:'Area Attack Res Piercing Rate',372:'Phys Dmg Reduction Piercing Rate',373:'Magic Dmg Reduction Piercing Rate',
      517:'Physical Damage Boost',518:'Magic Damage Boost',527:'Physical Dmg Reduction',528:'Magic Dmg Reduction',
      532:'Physical Damage Reduction for Wider Attack Area',533:'Magic Damage Reduction for Wider Attack Area',
      549:'Curse',559:'Boost'
    }
    evidence=defaultdict(set)
    display_names={}
    ability_evidence=defaultdict(set)
    elements=('Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark')
    attack_types=('Slash','Pierce','Strike','Missile','Magic')
    typed_family={42+i:n for i,n in enumerate(elements)}|{61+i:n for i,n in enumerate(attack_types)}
    species={101:'Man Eater',102:'Esper Eater',103:'Beast Killer',104:'Demon Killer',
      105:'Dragon Killer',106:'Plantoid Killer',107:'Avian Killer',109:'Aquatic Killer',
      110:'Machina Killer',111:'Spirit Killer',112:'Reaper Killer',113:'Stone Killer'}
    def register(label,source,record):
        if label:
            label=DISPLAY.get(normalized(label),label)
            key=normalized(label)
            evidence[key].update(source)
            ability_evidence[key].update(referenced_by[record])
            display_names.setdefault(key,label)
    for key,who in owners.items():
        row=buffs[key]
        raw=clean(names.get(key,''))
        if latin_label(raw):
            root=re.sub(r'\s+[+−-]\s*\d[\d,]*(?:\.\d+)?%?$', '', raw)
            register(root,who,key)
            register(re.sub(r'\s+(?:Up|Down)$','',root,flags=re.I),who,key)
        for k,t in row.items():
            if not re.fullmatch(r'type\d+',k):continue
            i=k[4:];calc=row.get('calc'+i);tags=row.get('tag'+i,[])
            if not isinstance(tags,list):tags=[]
            if t==119 and calc==30:
                for tag in tags:
                    if isinstance(tag,int) and 2<=tag<=9:register(elements[tag-2]+' Eater',who,key)
            elif t in (120,122,126,130) and calc==30:
                for tag in tags:
                    if tag in species:
                        register(species[tag]+({126:' Upon Phys Attack',130:' Upon Magic Attack'}.get(t,'')),who,key)
                        register('Species Killer',who,key)
            elif t in typed_family and calc in (1,3):
                register(typed_family[t]+(' Res' if calc==3 else ' Attack'),who,key)
            elif t==50 and calc in (1,3):
                register('All-elem Attack Res' if calc==3 else 'All-elem Attack',who,key)
            elif t==142 and calc in (32,33):
                register('Remove All Buffs' if calc==32 else 'Remove All Debuffs',who,key)
            elif t in types and (not 81<=t<=115 or calc in (1,2,3,10,11,21,30,31,40)):
                register(types[t],who,key)
    for key,who in skill_owners.items():
        row=skills[key]
        if row.get('eff_type') in (2,3) and row.get('hit')==100:register('Guaranteed Hit',who,key)
        if row.get('bbrk') in (1,2,3):register('Barrier',who,key)
        for tag in row.get('klsp',[]):
            if tag in species: register(species[tag],who,key); register('Species Killer',who,key)
    families={name+' Res' for name in (*elements,*attack_types)}|{'All-elem Attack','All-elem Attack Res'}
    canonical=set(types.values())|families|{'Species Killer','Guaranteed Hit','Barrier','Remove All Buffs','Remove All Debuffs'}
    return owners,evidence,ability_evidence,referenced_by,roster,{k:label for k,label in display_names.items() if label in canonical}

# Same direct numeric status roles displayed by the Effects Guide. Keep
# linked/unclassified records separate instead of inferring application scope.
ROSTER_STATUS = {
    'Poison': (84,'cpo'), 'Blind': (85,'cbl'), 'Sleep': (86,'csl'),
    'Silence': (87,'cmu'), 'Paralysis': (88,'cpa'), 'Confusion': (89,'ccf'),
    'Charm': (90,'cch'), 'Petrify': (91,'cpe'), 'Toad': (92,'cfr'),
    'Haste': (95,None), 'Slow': (96,'csw'), 'Stop': (97,'cst'),
    'Stun': (98,None), 'Immobilize': (99,'cdm'), 'Disable': (100,'cda'),
    'Berserk': (101,'cbe'), 'Doom': (102,'cdo'), 'Revive': (103,None),
    'Reraise': (104,None), 'Protect': (105,None), 'Shell': (106,None),
    'Reflect': (107,None), 'Float': (110,None), 'Instant Death': (111,'cdh'),
    'Quicken': (112,None), 'Courage': (113,None), 'Curse': (549,None)
}
def roster_status_index(label,pairs,api_skills,raw_buffs,roster):
    if label not in ROSTER_STATUS:return {}
    effect_type,innate=ROSTER_STATUS[label]
    roles=defaultdict(set)
    if innate:
        for uid,record in roster.items():
            tiers=record.get('statsByTier') or []
            value=tiers[-1].get(innate) if tiers else None
            if isinstance(value,(int,float)) and value>0:roles['innate'].add(uid)
    by_skill=defaultdict(set)
    for aid,uid in pairs:by_skill[aid].add(uid)
    for aid,owners in by_skill.items():
        skill=api_skills.get(aid,{})
        target=(skill.get('data') or {}).get('target')
        for scope,ids in (skill.get('effectIds') or {}).items():
            for bid in ids:
                effect=raw_buffs.get(bid,{})
                for key,kind in effect.items():
                    if kind!=effect_type or not re.fullmatch(r'type[0-9]+',key):continue
                    calc=effect.get('calc'+key[4:])
                    recipient='self' if scope=='self' or target==0 else 'ally' if target in (2,10) else 'target' if target in (1,11,12) else None
                    role={3:'resist',40:'immune',31:'remove',21:recipient,30:recipient}.get(calc)
                    if not role:continue
                    if role in {'self','ally','target'} and effect.get('conds'):
                        roles['conditional'].update(owners)
                    roles[role].update(owners)
    return roles

def build(archive):
    load=lambda k: json.loads(archive.read(k+'.json'))
    glossary=load('text/Buff')
    names=load('text/BuffName')
    expr=load('text/BuffExpr')
    owners,evidence,ability_evidence,referenced_by,roster,canonical=playable_guide_evidence(load)
    records=set(owners)
    api_skills=json.loads(gzip.decompress(Path('worker/api-data/abilities.json.gz').read_bytes()))
    raw_buffs={r['iname']:r for r in load('tables/Buff')}
    rows={}
    def add(label,group,*,entry=False,description=None,alias=None,source=None,abilities=None):
        label=DISPLAY.get(normalized(label),label)
        k=normalized(label)
        row=rows.setdefault(k,dict(name=label,group=group,aliases=set(),texts=set(),count=0,core=not entry,owners=set(),abilities=set()))
        row['owners'].update(source or evidence.get(k,[]))
        row['abilities'].update(ability_evidence.get(k,[]) if abilities is None else abilities)
        if entry: row['count']+=1
        else: row['core']=True
        if description and normalized(description) not in GENERIC_EXPRS and normalized(description).strip('.') != k:
            row['texts'].add(description)
        if alias and normalized(alias)!=k: row['aliases'].add(alias)
    for k,v in glossary.items():
        # Birth/Relation killer strings are templates, not proof of an available effect.
        # Real records (e.g. Fennes Killer +20 from a unit board) enter below via BuffName.
        if k in SKIP_GLOSSARY or k.startswith('BUFF_KillerBirth') or k=='BUFF_CondKillerBirthDamage': continue
        label=clean(v)
        if not latin_label(label): continue
        if not evidence.get(normalized(DISPLAY.get(normalized(label),label))):continue
        add(label,category(label,k),alias=label)
    # Only infer a mechanical grouping from a localized label, not from a record suffix.
    # Variants with only a different explicit magnitude collapse into their present base label.
    for key,name in names.items():
        if key not in records: continue
        label=clean(name)
        if not latin_label(label):continue
        if re.fullmatch(r'(?:[-–—?*]+|None|No Effect|Unknown)(?:[ .!?]*)',label,re.I):continue
        if re.match(r'^(?:Ally|Enemy|Self|Target|Cost Limit):', label, re.I):
            continue # A scope plus several modifiers is not a standalone effect.
        scope_count=len(re.findall(r'\b(?:unit|enemy|ally|self|target)\b',label,re.I))
        direction_count=len(re.findall(r'\b(?:up|down|res)\b',label,re.I))
        signed_values=len(re.findall(r'[+−-]\s*\d+(?:\.\d+)?%?',label))
        if (',' in label and signed_values>=2) or (scope_count>=2 and direction_count>=2) or (
            '/' in label and direction_count>=2 and re.search(r'\bunit\b',label,re.I)):
            continue # Multiple distinct recipient or stat clauses are a bundle.
        clean_magnitude=re.sub(r'\s+[+−-]\s*\d[\d,]*(?:\.\d+)?%?$', '', label)
        base=clean_magnitude
        base=re.sub(r'\s+(?:Up|Down)$','',base,flags=re.I)
        base_key=normalized(base)
        alternatives={'accuracy rate':'Accuracy','evasion rate':'Evasion',
                      'critical evasion rate':'Critical Evasion','physical damage boost':'Physical Damage Boost',
                      'magic damage boost':'Magic Damage Boost'}
        c=DISPLAY.get(base_key,alternatives.get(base_key,base))
        if normalized(c) not in rows:
            c=DISPLAY.get(normalized(clean_magnitude),clean_magnitude)
        d=clean(expr.get(key,''))
        if not 0<len(d)<=1300 or re.search(r'<[^>]+>|\b(?:BUFF|SKE|SK|UN)_[A-Z0-9_]+\b',d):d=None
        add(c,category(c),entry=True,description=d,alias=label if normalized(clean_magnitude)==normalized(label) else None,source=owners[key],abilities=referenced_by[key])
    for name,group in ADDITIONAL.items():
        if evidence.get(normalized(name)):
            add(name,category(name) if group in {'Defensive ability effects','Offensive ability effects'} else group)
    for key,label in canonical.items():
        if key not in rows:add(label,category(label))
    for key,aliases in ALIASES.items():
        if key in rows: rows[key]['aliases'].update(aliases)
    # Merge explicitly equivalent abbreviated/expanded damage names without conflating different modifiers.
    for before,after in (('phys dmg reduction','physical dmg reduction'),
                         ('phys dmg reduction for wider attack area','physical damage reduction for wider attack area'),
                         ('magic dmg reduction for wider attack area','magic damage reduction for wider attack area')):
        if before not in rows or before==after or after not in rows:continue
        a,b=rows.pop(before),rows[after]
        b['aliases'].update([a['name'],*a['aliases']]);b['texts'].update(a['texts']);b['count']+=a['count']
        b['core']|=a['core']
        b['owners'].update(a['owners'])
        b['abilities'].update(a['abilities'])
    result=[]
    source_refs=[]
    source_index={}
    unit_ids_index=sorted(roster)
    unit_code={key:index for index,key in enumerate(unit_ids_index)}
    for name in CATEGORY:
        group=[]
        for row in sorted(rows.values(),key=lambda row:normalized(row['name'])):
            if row['group']!=name:continue
            # The guide indexes every eligible name, not every individual numerical skill variant.
            texts=sorted(row['texts'],key=lambda t:(len(t),t.casefold()))
            aliases=sorted(row['aliases']-{row['name']},key=str.casefold)
            examples={}
            for t in texts:
                # Do not show near-identical samples that differ only in quantities.
                signature=re.sub(r'(?<![A-Za-z])[-+]?\d+(?:\.\d+)?%?', '#', normalized(t))
                examples.setdefault(signature,t)
            assert row['owners'], row['name']
            verified=sorted({roster[uid]['name'] for uid in row['owners'] if roster[uid]['name']!=uid})
            matches=defaultdict(set)
            for skill_id,unit_id in row['abilities']:matches[skill_id].add(unit_id)
            sources=[]
            for key,unit_ids in sorted(matches.items()):
                ref=(key,*sorted(unit_code[uid] for uid in unit_ids))
                if ref not in source_index:
                    source_index[ref]=len(source_refs)
                    source_refs.append(ref)
                sources.append(source_index[ref])
            group.append([row['name'],aliases,list(examples.values())[:3],row['count'],len(texts),row['core'],
                          {'count':len(row['owners']),'sample':verified[:3],'abilities':sources,
                           'unitIndices':sorted(unit_code[uid] for uid in row['owners']),
                           'roleUnitIndices':{role:sorted(unit_code[uid] for uid in members) for role,members in
                               sorted(roster_status_index(row['name'],row['abilities'],api_skills,raw_buffs,roster).items())}}])
        result.append([name,group])
    return {'categories':result,'abilityRefs':source_refs,'unitIds':unit_ids_index,'recordCount':len(records),'joinedNameCount':sum(k in records for k in names),
            'guideCount':sum(len(rows) for _,rows in result)}

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('archive',type=Path)
    parser.add_argument('--output',type=Path,default=Path('worker/effects-guide-data.json'))
    opts=parser.parse_args()
    with ZipFile(opts.archive) as source: result=build(source)
    opts.output.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    print(result['guideCount'],'effect entries:',*[f'{name}: {len(rows)}' for name,rows in result['categories']],sep='\n')
