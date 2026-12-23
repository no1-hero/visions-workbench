"""Build the shared unit-page data from the Workshop export."""
import gzip
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

archive = ZipFile(sys.argv[1])
def table(name):
    rows = json.loads(archive.read(f'tables/{name}.json'))
    return {x['iname']: x for x in rows}
def snapshot(name):
    return json.loads(gzip.decompress(Path(f'worker/api-data/{name}.json.gz').read_bytes()))
units, abilities, gear = map(snapshot, ['units', 'abilities', 'equipment'])
boards, jobs, conditions, buffs, rawunits = map(table, ['UnitAbilityBoard','Job','ArtifactPassivesCondition','Buff','Unit'])
curated = json.loads(Path('worker/unit-profiles.json').read_text())
# English names transcribed from the in-game Ability Set screen.
abilities['SK_FF15_IGNS_P_1']['name'] = "Advisor's Insight"
abilities['SK_FF15_IGNS_P_1']['description'] = ("Raises ATK/MAG/DEF Piercing Rate/SPR Piercing Rate/All Elemental Res/"
    "Evasion Rate/Slash Attack Res Piercing Rate (40).")
template = curated['un-lw-p-strn-10']
stats = template['penetration']['stats']
codes = {int(code) for code, _ in stats}
def effects(skillids, unconditional=False):
    result = {}
    for skillid in skillids:
        skill = abilities.get(skillid,{})
        attached = skill.get('effectIds',{})
        for bid in attached.get('self',[]) + attached.get('target',[]):
            b = buffs.get(bid,{})
            if unconditional and (b.get("conds") or (b.get("turn") or 0) > 0):
                continue
            values = {}
            for i in range(1,10):
                code = b.get(f'type{i}')
                if code in codes and b.get(f'calc{i}') == 1:
                    values[code] = b.get(f'val{i}1',b.get(f'val{i}',0))
            if values:
                result[bid] = values
    return result
def summed(parts):
    totals = {}
    for values in parts.values():
        for code, value in values.items():
            totals[code] = totals.get(code,0) + value
    return totals
def group(title,rows):
    return dict(title=title,rows=rows)
def resist(title,names,keys,base):
    return group(title,[[name,f"({base[key]:+d}%)" if base.get(key) else '—'] for name,key in zip(names.split('|'),keys.split())])
def generate(u,slug):
    uid=u['id']
    raw=rawunits[uid]
    jobids=raw.get('jobsets',[])
    categories=set(jobs.get(next(iter(jobids),''),{}).get('equips',[]))
    base=(u.get('statsByTier') or [{}])[-1]
    jobrows=[[label,j['name']] for label,j in zip(['Main Job','Sub Job 1','Sub Job 2'],u['jobs'])]
    main=group('Unit Details',[['Cost',u.get('cost')],*jobrows])
    statrows=[[label,base.get(k,0)] for label,k in zip('HP TP AP ATK MAG DEF SPR AGI DEX Luck Move Jump Accuracy Evasion'.split(),'hp mp ap atk mag def mnd spd dex luk mov jmp hit avd'.split())]
    overview=[group('BASE STATS',[sum(statrows[i:i+4],[]) for i in range(0,len(statrows),4)])]
    mapping = u['resolvedAbilityIds']
    flags = u['resolutionFlags'][:]
    fixed=[]
    enhancements=[]
    for title,ids in [('Master Ability',u.get('masteryAbilityIds',[])[-1:]),('Transcendence',(u.get('dreamEnhancements') or {}).get('abilityIds',[]))]:
        ids=list(dict.fromkeys(mapping[i] for i in ids if i in mapping))
        fixed.append(dict(name=title,values=summed(effects(ids, True))))
        enhancements.extend([[title,abilities.get(i,{}).get('description') or abilities.get(i,{}).get('name') or i] for i in ids])
    overview.append(group('Master Ability & Enhancements',enhancements))
    advanced=dict(title='Advanced Statistics',entries=[
        resist('Type Res','Slash|Pierce|Strike|Missile|Magic','asl api abl ash ama',base),
        resist('Elemental Res','Fire|Ice|Wind|Earth|Lightning|Water|Light|Dark','efi eic ewi eea eth ewa esh eda',base),
        resist('Status Ailment Res','Poison|Frostbite|Blind|Sleep|Silence|Paralysis|Confusion|Petrify|Toad|Charm|Slow|Stop|Immobilize|Disable|Berserk|Doom|Stun','cpo frz cbl csl cmu cpa ccf cpe cfr cch csw cst cdm cda cbe cdo stn',base)])
    panels={p['value']:p for p in boards.get(uid,{}).get('panels',[]) if isinstance(p.get('value'),str)}
    support=[]; defaults=[]; sections=[main,advanced]; sets={}
    seen=set()
    scopes={}
    for base_id in dict.fromkeys(u.get('abilityIds',[])):
        i=mapping.get(base_id)
        if not i or i in seen: continue
        seen.add(i)
        sk=abilities.get(i)
        if not sk: continue
        d=sk['data']; name=sk['name']; desc=sk['description'] or '—'
        kind=d.get('type')
        if kind not in (0,1,2,3) or (kind==3 and d.get('slot')!=3):continue
        if name==i or not sk['description']:
            flags.append("Missing localization: " + i + " (" + ", ".join(k for k,missing in [('name',name==i),('description',not sk['description'])] if missing) + ")")
        rows=[['Effects',desc]]
        for bid,values in effects([i]).items():
            conditional=buffs[bid].get('conds') or buffs[bid].get('turn',0)>0
            scope='Cast-only' if kind in (0,1) else 'Conditional' if kind==2 or conditional else 'Permanent while equipped'
            source='Self' if bid in sk['effectIds']['self'] else 'Target'
            for code,value in values.items():
                label=dict(stats)[str(code)]
                rows.append([scope+' · '+source+' · '+label, f'({value})'])
                scopes.setdefault(scope,[]).append([name+' · '+source+' · '+label,f'({value})'])
        raw = dict(abilityId=i,parameters=d, effects={side:{b:buffs.get(b) for b in bids} for side,bids in sk['effectIds'].items()})
        if kind==3:
            support.append(dict(id=i,name=name,values=summed(effects([i], True))))
            if panels.get(base_id,{}).get('get_job')==1: defaults.append((base_id,i))
            sets.setdefault('Support Abilities',[]).append(dict(title=name,rows=rows,raw=raw))
        else:
            label='Sub Abilities' if d.get('slot')==2 else 'Attack-Type Abilities' if d.get('eff_type')==2 else 'Buffs & Other Abilities'
            if kind==2: label='Reaction Abilities'
            if kind==0: label='Normal Attack'
            detail=[[k,d[v]] for k,v in [('AP Cost','cost_ap'),('TP Cost','cost_mp'),('Uses','count'),('Activation Time','ct_spd1')] if v in d]
            ab=dict(name=name,details=detail)
            if d.get('hit')==100: detail.append(['Hit','Guaranteed Hit'])
            if d.get('range_s',0) in (0,1,10) and d.get('eff_s',0) in (0,1,5):
                ab['targeting']=dict(rangeShape={0:'plus',1:'diamond',10:'line'}[d.get('range_s',0)],range=d.get('range_l',0),areaShape='line' if d.get('range_s')==10 else {0:'plus',1:'diamond',5:'x'}[d.get('eff_s',0)] if d.get('eff_l') else 'single',area=d.get('eff_l',0))
                ab['targeting'].update({k:d[v] for k,v in [('rangeHeight','range_h'),('areaHeight','eff_h'),('targets','selectable_target_num')] if v in d})
            else: rows.append(['Range',d.get('range_l',0)])
            sets.setdefault(label,[]).append(dict(title='',rows=rows,ability=ab,raw=raw))
    defaults.sort()
    defaults=[i for _,i in defaults]
    options={'weapon':[],'armor':[]}; personal=[]
    for id,item in gear.items():
        d=item['data']
        if d.get('trust') or d.get('type') not in (0,1,2) or not categories.intersection(d.get('cat',[])): continue
        conds=d.get('passives_condition',[])
        specific=d.get('type')==0 and any(conditions.get(c,{}).get('units')==[uid] for c in conds)
        if not specific and not (id.endswith('_6') or id.endswith('_1') and id[:-2] in gear and not any(id[:-1]+str(n) in gear for n in range(2,7))):continue
        ids=next((d[f'skl{n}'] for n in range(6,0,-1) if d.get(f'skl{n}')),[])
        allowed=[]
        for index,i in enumerate(ids):
            if abilities.get(i,{}).get('data',{}).get('type')!=6:continue
            if index<len(conds):
                c=conditions.get(conds[index],{})
                if not (uid in c.get('units',[]) or set(u['elementIds'])&set(c.get('elem',[])) or set(jobids[:1])&set(c.get('mainjobs',[]))):continue
            allowed.append(i)
        eff=effects(allowed)
        if specific or eff:
            itemname="Lion's Fang" if id=='AF_LW_SPE_STRN_10' else item['name']
            opt=dict(id=id,name=itemname,effects=eff)
            options['weapon' if d['type']==0 else 'armor'].append(opt)
            if specific:personal.append(opt)
    pref=next((o for o in personal if o['id']=='AF_LW_SPE_STRN_10'),personal[-1] if personal else {})
    slots=[dict(id=k,label=label,options=options[k],default=pref.get('id') if k=='weapon' else None) for k,label in [('weapon','Weapon'),('armor','Armor / Accessory')]]
    for i in range(2):
        slots.append(dict(id='support'+str(i+1),label='Support Ability '+str(i+1),options=support,default=defaults[i] if i<len(defaults) else None))
    for label in ['Support Abilities','Reaction Abilities','Normal Attack','Equipment','Buffs & Other Abilities','Attack-Type Abilities','Sub Abilities']:
        if label=='Equipment':
            if personal:sections.append(group(label,[['Personal Weapon',o['name']] for o in personal]))
        elif sets.get(label):sections.append(dict(title=label,entries=sets[label]))
    if scopes:sections.append(dict(title='Penetration by Ability',entries=[group(scope,rows) for scope,rows in scopes.items()]))
    if flags:sections.append(group('Data flags', [['Record',flag] for flag in flags]))
    return dict(title=u['name'],overview=overview,sections=sections,penetration=dict(stats=stats,fixed=fixed,slots=slots))
pages={}
for page in json.loads(Path('worker/roster.json').read_text()):
    slug=page['slug']; u=units.get(slug.upper().replace('-','_'))
    if not u:continue
    model=generate(u,slug)
    if slug in curated:
        original=curated[slug]
        old_sections={section['title']:section for section in original['sections']}
        original['sections']=[old_sections.get(section['title'],section) if section['title'] in ('Advanced Statistics','Equipment') else section for section in model['sections']]
        for title in ('Party Buff','Personal Buff'):
            if title in old_sections:original['sections'].insert(next((j for j,x in enumerate(original['sections']) if x['title']=='Attack-Type Abilities'),len(original['sections'])),old_sections[title])
        old_slots={slot['id']:slot for slot in original['penetration']['slots']}
        original['penetration']['slots']=[old_slots[slot['id']] if slot['id'] in ('weapon','armor') else slot for slot in model['penetration']['slots']]
        original['penetration']['fixed']=model['penetration']['fixed']
        continue
    pages[slug]=model
Path('worker/unit-profiles.json').write_text(json.dumps(curated,ensure_ascii=False,indent=2)+'\n')
Path('worker/api-data/unit-pages.json.gz').write_bytes(gzip.compress(json.dumps(pages,separators=(',',':')).encode(),mtime=0))
print(len(pages),'generated profiles')
