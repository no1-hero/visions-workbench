
"""Build the loopback WOTV Workbench from Tactician only. Never writes to Launcher."""
from pathlib import Path
from collections import defaultdict, deque
import argparse, hashlib, json, re, runpy
from datetime import datetime, timezone
from wotv_record_relationships import Index as WorkbenchRelationshipIndex

p=argparse.ArgumentParser()
p.add_argument('--launcher',required=True,type=Path)
p.add_argument('--project',default=Path.cwd(),type=Path)
locale_args=p.add_mutually_exclusive_group()
locale_args.add_argument('--launcher-text',type=Path,help='Read-only TextAsset extraction from the verified Tactician localization bundle')
locale_args.add_argument('--trace-launcher-text',action='store_true',help='Find and verify current Launcher localization in memory (requires UnityPy and pycryptodome)')
unit_args=p.add_mutually_exclusive_group()
unit_args.add_argument('--unit',action='append',default=[],metavar='UNIT_ID',help='Add a unit to the default roster; repeat for more')
unit_args.add_argument('--all-units',action='store_true',help='Add every named player unit that has its own ability board')
a=p.parse_args()
root=a.launcher.resolve()
project=a.project.resolve()
if root.name.casefold()!='tactician launcher' or root==project or root in project.parents:
    raise SystemExit('Select the Tactician Launcher root and a separate Workshop checkout.')
tables={'Unit':'Units','Job':'Jobs','JobLvTbl':'Job costs','JobMaterialItem':'Job cost curves','UnitAbilityBoard':'Unit boards',
 'Skill':'Abilities','SkillExc':'Skill extensions','Buff':'Effects','BuffCustomCondition':'Conditions',
 'UnitExStar':'Dream Enhancement','UnitExStarSkill':'Dream skills','UnitExStarSkillSet':'Dream skill sets',
 'UnitExStarReincarnation':'Reincarnation','Artifact':'Equipment','UnitAwakeRecipe':'Awakening',
 'UnitExStarLvup':'Dream costs','UnitAwakeCondition':'Awakening conditions'}
must={'Unit','Job','UnitAbilityBoard','Skill','SkillExc','Buff','BuffCustomCondition','UnitExStar','UnitExStarSkill','UnitExStarSkillSet'}
select=[('UN_FF7_P_AERT','Aerith',6),('UN_FF7_P_BART','Barret',2),('UN_FF7_P_CLUD','Cloud',5),
        ('UN_FF7_P_TIFA','Tifa',3),('UN_FF7_P_SPRT','Sephiroth',8),
        ('UN_NIER_P_N2TB','2B',3),('UN_NIER_P_N9TS','9S',5),('UN_NIER_P_N2TA','A2',2),
        ('UN_NIER_P_N2TB_01','2P',4),('UN_NIER_P_ADAM','Adam',6),('UN_NIER_P_EVE','Eve',4)]
manifest={}
def local(rel,required=True):
    f=(root/rel).resolve()
    if root not in f.parents: raise ValueError('Source escaped the launcher directory')
    if not f.is_file():
        if required: raise ValueError('Missing Launcher source: '+rel)
        return None
    stat=f.stat(); v=f.read_bytes(); check=f.stat()
    if stat.st_size!=check.st_size or stat.st_mtime_ns!=check.st_mtime_ns: raise ValueError('Launcher data changed during read: '+rel)
    manifest[rel]={'sha256':hashlib.sha256(v).hexdigest(),'size':len(v),
        'modified':datetime.fromtimestamp(check.st_mtime,timezone.utc).isoformat()}
    return v.decode('utf-8-sig')
def load(rel,required=True):
    result=local(rel,required)
    return json.loads(result) if result is not None else None

rows={}
for t in tables:
    d=load('offline/extracted/masterparam/'+t+'.json',t in must)
    if d is None:continue
    rs=d.get('items') if isinstance(d,dict) else d
    if not isinstance(rs,list): raise ValueError('Not a Tactician masterparam table: '+t)
    by={}
    for r in rs:
        if not isinstance(r,dict) or not isinstance(r.get('iname'),str):continue
        k=r['iname']
        if k in by and by[k]!=r:raise ValueError('Conflicting source ID '+t+':'+k)
        by[k]=r
    rows[t]=by
names=load('offline/content/names.json')
launcher_version=(local('offline/content/published_version',False) or '').strip()
labels=names.get('units',{})
# Extra roster units come from the same Launcher name list. A unit named on the
# command line must qualify; with --all-units the ones that don't are left out.
def roster_unit(id):
    row=rows['Unit'].get(id) or {}
    name=labels.get(id,{}).get('name') if isinstance(labels.get(id),dict) else None
    elem=row.get('elem')
    if not name or id not in rows['UnitAbilityBoard'] or not isinstance(elem,list) or len(elem)!=1:return None
    return id,name,elem[0]
core_units={x[0] for x in select}
chosen=set(core_units)
for id in (sorted(labels) if a.all_units else a.unit):
    if id in chosen:continue
    entry=roster_unit(id)
    if not entry:
        if a.all_units:continue
        raise SystemExit('Not a named player unit with its own ability board: '+id)
    select.append(entry);chosen.add(id)
for id,name,element in select:
    row=rows['Unit'].get(id)
    if labels.get(id,{}).get('name')!=name or not row or row.get('elem') != [element] or id not in rows['UnitAbilityBoard']:
        raise ValueError('Missing or wrong variant in Launcher: '+id)
if labels.get('UN_FF7AC_P_SPRT',{}).get('name')==labels['UN_FF7_P_SPRT']['name']:raise ValueError('Sephiroth identity conflict')

# Typed source joins; never pull arbitrary matches from player or economy data.
ordmap=defaultdict(list)
for t,rs in rows.items():
    for k in rs:ordmap[k].append(t)
def values(x,trail=()):
    if isinstance(x,dict):
        for k,v in x.items():
            if not (k=='iname' and not trail):yield from values(v,trail+(k,))
    elif isinstance(x,list):
        for i,v in enumerate(x):yield from values(v,trail+(i,))
    else:yield trail,x
def kinds(v,path):
    if v.startswith('SKE_'):return {'SkillExc'}
    if v.startswith('SK_'):return {'Skill'}
    if v.startswith('BUFF_'):return {'Buff'}
    if v.startswith('JBLV_'):return {'JobLvTbl'}
    if v.startswith(('JBMAT_','JM_EX')):return {'JobMaterialItem'}
    if v.startswith('JB_'):return {'Job'}
    if v.startswith('UESSET_'):return {'UnitExStarSkillSet'}
    if v.startswith('UESSK_'):return {'UnitExStarSkill'}
    if v.startswith('UES_'):return {'UnitExStar','UnitExStarReincarnation','UnitExStarLvup'}
    if v.startswith('AF_') and path and path[-1]=='trust':return {'Artifact'}
    if v.startswith('UN_AW_'):return {'UnitAwakeRecipe'}
    return set()
def refs(t,k,r):
    out=set();missing=set()
    if t=='Unit' and k in rows['UnitAbilityBoard']:out.add(('UnitAbilityBoard',k))
    if t=='Buff' and k in rows['BuffCustomCondition']:out.add(('BuffCustomCondition',k))
    for path,v in values(r):
        if not isinstance(v,str):continue
        allowed=kinds(v,path)
        targets=set(ordmap.get(v,())).intersection(allowed)
        out.update((kind,v) for kind in targets)
        if not targets and allowed & {'Skill','SkillExc','Buff','Job'}:missing.add((str(path[-1]),v))
    return sorted(out-{(t,k)}),sorted(missing)
graph={};incoming=defaultdict(set)
for t,table in rows.items():
    for k,r in table.items():
        pair=t,k
        linked,missing=refs(t,k,r)
        graph[pair]=(linked,missing)
        for other in linked:incoming[other].add(pair)

def ref_edit(t,path,v):
    if not path or not isinstance(v,str):return None
    options=set(ordmap.get(v,())).intersection(kinds(v,path))
    if len(options)!=1:return None
    to=next(iter(options))
    if t=='Job' and path[0] in {'lvtbl_main','lvtbl_sub'} and to=='JobLvTbl':return to
    if t=='JobLvTbl' and path[0] in {'gil','items'} and to=='JobMaterialItem':return to
    if t in {'Buff','Skill'} and to=='SkillExc':return to
    if t=='Buff' and len(path)==1 and re.fullmatch(r'id[1-8]',path[0]) and to=='Skill':return to
    if t=='SkillExc' and path[0] in {'targetBuff','serialSkill','add_skill'} and to in {'Buff','Skill'}:return to
    if t=='UnitExStarSkillSet' and path[0]=='skills' and to=='UnitExStarSkill':return to
    if t=='Unit' and path[0] in {'jobsets','ccsets','mstskl','atkskl','limit'} and to in {'Job','Skill'}:return to
    if t in {'Job','UnitExStarSkill'} and path[0] in {'sklinfos','skills'} and to=='Skill':return to
    if t=='Artifact' and re.fullmatch(r'skl[1-5]',path[0]) and to=='Skill':return to
    if t=='UnitAbilityBoard' and len(path)==3 and path[0]=='panels' and path[-1]=='value' and to in {'Skill','Buff'}:return to
    if t=='Skill' and path[0] in {'s_buffs','t_buffs','replace'} and to in {'Skill','Buff'}:return to
    return None

stats={'hp':'HP','mp':'TP','ap':'AP','atk':'ATK','mag':'MAG','def':'DEF','mnd':'SPR','dex':'DEX','spd':'AGI','luk':'Luck','hit':'Accuracy','avd':'Evasion','crt':'Crit Rate','crta':'Crit Evasion','mov':'Move','jmp':'Jump','dmax':'Damage Limit',
'iniap':'Initial AP modifier','range_l':'Maximum cast range','range_s':'Cast pattern','range_h':'Cast height','range_w':'Cast width','cost_ap':'AP cost','cost_mp':'TP cost','count':'Uses','charge':'Cast time','cap':'Skill level cap','eff_val':'Power value','eff_val1':'Power at max rank',
'turn':'Duration (turns)','rate':'Base application rate','jp':'JP cost','need_level':'Required job level','unlock_value':'Unlock value','move':'Move','jump':'Jump','sub_rate':'Subjob stat contribution','eff_rate':'Base effect rate','eff_rate1':'Max-level effect rate','eff_s':'Area pattern','eff_l':'Area radius','eff_h':'Area height','combo_num':'Hit count','combo_rate':'Combo rate','lvup_cost_rate':'Ability level cost rate','chktgt':'Check target','chktiming':'Check timing','scar':'Cost scaling','hp_cost':'HP cost','hp_cost_rate':'HP cost rate'}
skills=set(('range_l','range_s','range_h','range_w','cost_ap','cost_mp','count','charge','cap','lvup_cost_rate','eff_val','eff_val1','eff_val2','eff_val3','eff_val4','eff_val5','iniap'))
def editable(t,path,v):
    if not isinstance(v,int) or isinstance(v,bool) or not path or not isinstance(path[-1],str):return False
    f=path[-1]
    if t in {'Unit','UnitExStar','Artifact'}: return path[0]=='status' and len(path)==3
    if t=='Job': return (len(path)==1 and f in {'move','jump','sub_rate'}) or (path[0]=='ranks' and len(path)==3)
    if t=='JobMaterialItem':return path[0]=='items' and (len(path)==3 and f=='gil' or len(path)==4 and f=='num')
    if t in {'UnitExStarLvup','UnitExStarReincarnation'}:return len(path)==3 and path[0]=='curve' and f=='num'
    if t=='UnitAwakeRecipe':return len(path)==3 and path[0]=='awakes' and f=='ball'
    if t=='UnitAbilityBoard': return len(path)==3 and path[0]=='panels' and f in {'jp','need_level','unlock_value'}
    if t=='Skill':
        if len(path)==1:
            return f in skills or bool(re.fullmatch(r'(?:eff_[valrswhm]+[0-9]*|range_[smwh]+|(?:eff_rate|ct_spd|ira_val)[0-9]*|hp_cost(?:_rate)?|combo_(?:num|rate)|barrier|pierce|hit|bbrk)',f))
        return path[0]=='strength' and bool(re.fullmatch(r'(?:val|rate)[0-9]*',f))
    if t in {'Buff','SkillExc','BuffCustomCondition'}:
        if f in {'turn','rate','reduce_dmg_dist_min','reduce_dmg_dist_max','distance','turn_count'}:return True
        return bool(re.fullmatch(r'val[0-9]{0,3}',f))
    return False
def signature(t,path):
    return (t, tuple('*' if isinstance(v,int) else v for v in path))
bounds={}
from wotv_native_barrier import hit_barrier_bounds, hit_barrier_family
from wotv_native_piercing import editable as piercing_editable, signature as piercing_signature, witnesses as piercing_witnesses
piercing_index=piercing_witnesses(rows['Skill'].values())
barrier_bounds=hit_barrier_bounds(rows['Skill'].values())
# Categorical target/shape values need observed combinations, not a numeric interval.
shape_fields={'target':'Target code','eff_dst':'Effect destination code','range_m':'Minimum cast range','range_mh':'Recorded range-height parameter',
 'eff_type':'Ability effect type','atk_type':'Attack type','atk_base':'Attack basis','atk_formula':'Attack formula'}
geometry_fields={'range_s':('range_l','line','pierce'),'eff_s':('eff_l',)}
geometry_choices=defaultdict(lambda:defaultdict(set))
def geometry_signature(row,field):
    return field,tuple(row.get(k) for k in ('type','slot','timing','target','eff_type')+geometry_fields[field][1:])
for row in rows['Skill'].values():
    for f,context in geometry_fields.items():
        if type(row.get(f)) is int:
            radius=row.get(context[0])
            geometry_choices[geometry_signature(row,f)]['null' if radius is None else str(radius)].add(row[f])
shape_choices=defaultdict(set)
def shape_signature(row,field):
    return tuple(row.get(key) for key in ('slot','type','timing',*shape_fields) if key!=field)
for row in rows['Skill'].values():
    for f in shape_fields:
        if type(row.get(f)) is int:
            shape_choices[(f,shape_signature(row,f))].add(row[f])
for t,table in rows.items():
    for r in table.values():
        for path,v in values(r):
            if not editable(t,path,v):continue
            key=signature(t,path)
            bounds[key]=(min(bounds.get(key,(v,v))[0],v),max(bounds.get(key,(v,v))[1],v))

def label(t,k):
    if t=='Unit':return labels.get(k,{}).get('name',k)
    if t=='Artifact':
        value=names.get('artifacts',{}).get(k,{})
        return value.get('name',k) if isinstance(value,dict) else (value if isinstance(value,str) else k)
    if t=='UnitAbilityBoard':return labels.get(k,{}).get('name',k)+' · Ability board'
    if t=='UnitExStar':return 'Dream Enhancement · '+k
    return k # no English skill or description fallback from outside the Launcher
def field_label(r,path):
    last=stats.get(path[-1],path[-1])
    if path[0]=='status':return 'Tier '+str(path[1]+1)+' · '+last
    if path[0]=='ranks':return 'Rank '+str(path[1]+1)+' · '+last
    if len(path)>1 and path[0]=='items' and isinstance(path[1],int):return 'Rank step '+str(path[1]+1)+' / '+('Gil' if path[-1]=='gil' else r['items'][path[1]][path[2]].get('iname',path[2]))
    if path[0]=='panels':return 'Node '+str(r['panels'][path[1]]['panel_id'])+' · '+last
    return ' / '.join([*(str(x) for x in path[:-1]),str(last)])

# Keep the full trigger and its matching companion together; never mix fields
# drawn from different donor rows or introduce a condition ID absent from Tactician.
condition_fields=('conds','continues','chktgt','chktiming')
def trigger_shape(r):
    return (r.get('timing'),bool(r.get('turn')),tuple((r.get('type'+str(i)),r.get('calc'+str(i))) for i in range(1,9)))
def trigger_value(k,r):
    companion=rows['BuffCustomCondition'].get(k)
    if companion and (set(companion)-{'iname'})!={'content_condtions'}:
        return None
    return dict(native={n:r[n] for n in condition_fields if n in r},
      companion={n:v for n,v in companion.items() if n!='iname'} if companion else None)
def trigger_token(x):return json.dumps(x,sort_keys=True,separators=(',',':'))
def effect_value(row,n):
    return {f:row[f] for f in (f'type{n}',f'calc{n}',f'val{n}',f'val{n}1') if f in row}
def effect_shape(row,n):
    return (n,row.get('timing'),bool(row.get('turn')),json.dumps({k:row[k] for k in condition_fields if k in row},sort_keys=True),
        tuple((row.get(f'type{i}'),row.get(f'calc{i}')) for i in range(1,9) if i!=n))
def effect_ok(row,n):
    return (f'type{n}' in row and f'calc{n}' in row and f'val{n}' in row and f'val{n}1' in row
        and f'id{n}' not in row and f'tag{n}' not in row and row['iname'] not in rows['BuffCustomCondition'])
effects=defaultdict(dict)
for k,r in rows['Buff'].items():
    for n in range(1,9):
        if effect_ok(r,n):
            effect=effect_value(r,n)
            stable=(effect[f'type{n}'],effect[f'calc{n}'])
            effects[effect_shape(r,n)].setdefault(stable,(trigger_token(effect),k))
triggers=defaultdict(dict)
for k,r in rows['Buff'].items():
    x=trigger_value(k,r)
    if x is not None:
        triggers[trigger_shape(r)].setdefault(trigger_token(x),k)
def make_editable_record(t,k):
    pair=t,k; linked,missing=graph[pair];r=rows[t][k]
    fields=[]
    for path,val in values(r):
        rk=ref_edit(t,path,val)
        if rk:
            fields.append({'path':list(path),'name':field_label(r,path),'before':val,'kind':'reference','target':rk})
            continue
        if t=='Skill' and len(path)==1 and path[0] in geometry_fields and type(val) is int:
            f=path[0]
            allowed={radius:sorted(codes) for radius,codes in geometry_choices[geometry_signature(r,f)].items()}
            fields.append({'path':list(path),'name':stats[f],'kind':'choice',
                'before':val,'choices':sorted({code for codes in allowed.values() for code in codes}),
                'geometryRadius':geometry_fields[f][0],'byRadius':allowed})
            continue
        if t=='Skill' and len(path)==1 and path[0] in shape_fields and type(val) is int:
            choices=sorted(shape_choices[(path[0],shape_signature(r,path[0]))])
            if choices:
                fields.append({'path':list(path),'name':shape_fields[path[0]],'kind':'choice','before':val,'choices':choices})
            continue
        if t=='Skill' and len(path)==2 and path[0]=='barrier':
            sound=barrier_bounds.get(hit_barrier_family(r),{}).get(path[1])
            if sound:
                low,high=sound
                field_name={'ecut':'Magic barrier reduction (%)','val':'Barrier hit count'}[path[1]]
                fields.append({'path':list(path),'name':field_name,'before':val,'min':low,'max':high})
            continue
        if not editable(t,path,val):continue
        low,high=bounds[signature(t,path)]
        fields.append({'path':list(path),'name':field_label(r,path),'before':val,'min':low,'max':high})
    if t=='Skill' and piercing_editable(r,piercing_index):
        fields.append(dict(path=['$piercing'],name='Piercing (hit through targets)',kind='preset',
            before='{}',choices=[dict(value='{}',source=k),
            dict(value=trigger_token(dict(line=1,pierce=1)),source=piercing_index[piercing_signature(r)])]))
    if t=='Buff':
        for n in range(1,9):
            if not effect_ok(r,n):continue
            original=effect_value(r,n);before_effect=trigger_token(original)
            choices=[dict(value=before_effect,source=k)]
            for (typ,calc),(token,donor) in sorted(effects[effect_shape(r,n)].items()):
                if (typ,calc)!=(original[f'type{n}'],original[f'calc{n}']):
                    choices.append(dict(value=token,source=donor))
            if len(choices)>1:fields.append(dict(path=['$effect',n],name='Effect slot '+str(n)+' profile',
                kind='preset',lane=n,before=before_effect,choices=choices))
        trigger=trigger_value(k,r)
        if trigger is not None:
            before=trigger_token(trigger)
            opts=triggers[trigger_shape(r)]
            pairs=sorted(opts.items(),key=lambda x:(x[0]!=before,x[1]))
            if len(pairs)>1:
                fields.append(dict(path=['$trigger'],name='Status trigger and custom condition',kind='preset',before=before,
                    choices=[dict(value=v,source=k if v==before else donor) for v,donor in pairs]))
    parents=incoming[pair]
    return {'table':t,'id':k,'name':label(t,k),'raw':r,'fields':fields,
      'links':[t2+':'+k2 for t2,k2 in linked],
      'incomingCount':len(parents),'incoming':[t2+':'+k2 for t2,k2 in sorted(parents) if not t2=='Unit' or k2 in chosen],
      'missing':missing}

units=[]
included={}
for id,name,element in select:
    todo=deque([('Unit',id)]); seen=set()
    while todo:
        t,k=todo.popleft()
        if (t,k) in seen or (t=='Unit' and k!=id):continue
        seen.add((t,k))
        todo.extend(graph[t,k][0])
    ordered=sorted(seen,key=lambda r:(list(tables).index(r[0]),r[1]))
    extra=id not in core_units
    units.append({'id':id,'name':name,'element':element,'variant':'Player unit' if extra else 'NieR:Automata' if id.startswith('UN_NIER') else 'FFVII Remake INTERGRADE' if id.endswith('SPRT') else 'FFVII Remake',
        **({'extra':True} if extra else {}),'series':'other' if extra else 'nier' if id.startswith('UN_NIER') else 'ff7','tmr':rows['Unit'][id].get('trust'),
        'records':[t+':'+k for t,k in ordered],'boardNodes':len(rows['UnitAbilityBoard'][id].get('panels',[]))})
    for t,k in ordered:
        included[t+':'+k]=make_editable_record(t,k)

# Confirm the named FF7 pilot without inferring data from any old source.
base='SK_FF7_TIFA_M_2'; alt='SK_FF7_TIFA_M_2_B'; buff='SK_FF7_EC_TIFA_C_02B'
tifa=next(x for x in units if x['id']=='UN_FF7_P_TIFA')
variant_chain=all('Skill:'+i in tifa['records'] for i in (base,alt,buff)) and any(
 x.get('skill_base')==base and x.get('skill_after')==alt for x in rows['Skill'].get(buff,{}).get('replace',[]) if isinstance(x,dict))
pilot=[{'record':'Skill:'+i,'path':['range_l'],'before':rows['Skill'][i]['range_l'],'after':2} for i in (base,alt) if variant_chain and isinstance(rows['Skill'][i].get('range_l'),int)] 
if len(pilot)!=2:pilot=[]
# Recheck each source after graph work to reject a simultaneous launcher refresh.
for rel,s in manifest.items():
    f=(root/rel).resolve()
    if root not in f.parents or f.stat().st_size!=s['size'] or hashlib.sha256(f.read_bytes()).hexdigest()!=s['sha256']:
        raise ValueError('Source changed while building: '+rel)
fingerprint=hashlib.sha256(json.dumps({k:v['sha256'] for k,v in manifest.items()},sort_keys=True).encode()).hexdigest()
localization={}
for rel,expected in [('offline/translated/dlc/android/localize_ja/515017172','95b9ea997226e25cca3f69836c4ca623d799c43bca53216afc8ee9b0ec75016a'),('data/online/dlc/android/localize_ja/re/533544478','a5115f4f0e4f8bb0f57a474d3b8748ec405baa20590f0d8914182061d6daa3e0')]:
    asset=(root/rel).resolve()
    if root in asset.parents and asset.is_file() and hashlib.sha256(asset.read_bytes()).hexdigest()==expected:localization[rel]=expected
if len(localization)!=2:localization={}
locale_text={}
locale_provenance={}
verified_recovery_terms={}

# Only classify the already scoped, exact English Skill and Buff records.
# Keep these source search tags separate from editable gameplay fields.
def recovery_search_tags(included, skill_names, skill_text):
    skills={r['id']:r['raw'] for r in included.values() if r['table']=='Skill' and r['name']==skill_names.get(r['id'])}
    buffs={r['id']:r['raw'] for r in included.values() if r['table']=='Buff'}
    names=skill_names
    descs={r['id']:skill_text.get(r['id'],'') for r in included.values() if r['table']=='Skill'
        and any(f.get('table')=='SkillExpr' for f in r['fields'])}
    HP=r'(?:recover(?:s|ing)?|restor(?:e|es|ing))\s+(?:(?:an?|the|set|fixed|percentage|amount|of|own|target.?s|all(?:y|ies).?|party|and|\d+(?:\.\d+)?%?)\s+){0,12}HP\b|\bHP(?:/AP)?\s+recovery\b'
    TAKE=r'\b(?:when|upon|after|on)\s+(?:taking|receiving|being hit|being attacked|suffering)\b'
    HARM=r'\b(?:Damage|Dmg|hit|attack)\b'
    recover=re.compile(HP,re.I); taking=re.compile(TAKE,re.I); harm=re.compile(HARM,re.I)
    absorb=re.compile(r'\babsorbs?\s+(?:(?:a|the|set|certain|fixed|portion|percentage|amount|of)\s+){0,8}(?:HP\s+)?(?:Dmg|damage)\s+dealt\b|\bbestows?\s+(?:on\s+(?:self|target)\s+)?HP\s+Absorb\b',re.I)
    out={}
    for key,sk in skills.items():
     if not names.get(key):continue
     d=descs.get(key,'')
     clauses=re.split(r'\s*&\s*|<br\s*/?>|(?<=[.!?])\s+',d,flags=re.I)
     heals=[]
     for se in clauses:
      rec=recover.search(se);hit=taking.search(se)
      if not rec or not hit:continue
      if 'being ' not in hit[0].lower() and not harm.search(se,hit.end()):continue
      if rec.start()>hit.start() and rec.start()-hit.end()>95:continue
      if rec.start()<hit.start() and hit.start()-rec.end()>120:continue
      heals.append(se)
     # A reaction can describe the hit before "& recovers HP". Require an actual HP lane
     # tied to the post-hit trigger rather than borrowing words across effects blindly.
     if not heals and sk.get('slot')==4 and recover.search(d) and taking.search(d) and harm.search(d):
      for bid in sk.get('s_buffs',[])+sk.get('t_buffs',[]):
       b=buffs.get(bid,{})
       if b.get('timing')==2 and b.get('chktiming')==1 and any(b.get('type'+str(n))==1 for n in range(1,9)):
        heals=[d];break
     tags={}
     if heals:
      clause=heals[0]
      if re.search(r'2\+\s+instances? of (?:damage|dmg) at once',clause,re.I): label='Healback after 2+ damage instances at once'
      elif re.search(r'\bfalls?\b.{0,40}\b\d+%\b',clause,re.I):label='Healback after a hit crosses an HP threshold'
      elif re.search(r'taking.{0,55}\d+%',clause,re.I):label='Healback after a heavy hit'
      else:label='Healback when hit'
      limit=re.search(r'\((\d+) time(?:\(s\)|s)?\)',clause)
      if limit:label+=' · up to '+limit[1]+(' activation' if limit[1]=='1' else ' activations')
      tags['healback']=label
     if absorb.search(d) and (not sk.get('eff_dst') or re.search(r'\bHP (?:Dmg|damage) dealt\b',d,re.I)):
      tags['absorb']='HP Absorb from damage dealt'
     if tags:out[key]=tags

    effect_tags={}
    for k, tags in out.items():
        for bid in skills[k].get('s_buffs',[])+skills[k].get('t_buffs',[]):
            b=buffs.get(bid,{})
            for n in range(1,9):
                code=b.get('type'+str(n))
                if 'healback' in tags and code==1 and b.get('timing')==2 and b.get('chktiming')==1:
                    effect_tags.setdefault(bid,{})['healback']=tags['healback']
                if 'absorb' in tags and code==501 and b.get('calc'+str(n))==30 and b.get('chktiming')==2:
                    effect_tags.setdefault(bid,{})['absorb']=tags['absorb']
    return {'Skill':out,'Buff':effect_tags}

if a.launcher_text or a.trace_launcher_text:
    if a.trace_launcher_text:
        trace=runpy.run_path(str(Path(__file__).with_name('wotv-tactician-text-trace.py')))['trace_launcher_text']
        decoded=trace(root,launcher_version)
        localization={decoded['manifest_path']:decoded['manifest_sha256'],decoded['bundle_path']:decoded['bundle_sha256']}
    else:
        decoded=json.loads(a.launcher_text.read_text(encoding='utf-8-sig'))
    bundle=decoded.get('bundle_path')
    if not localization or localization.get(bundle)!=str(decoded.get('bundle_sha256','')).lower():
        raise ValueError('Derived text does not match the known Tactician localization bundle.')
    all_text=decoded.get('tables',{})
    if all_text.get('SkillName',{}).get('SK_FF7_TIFA_M_2')!='Omnistrike' or all_text.get('SkillName',{}).get('SK_FF7_TIFA_M_2_B')!='Omnistrike':
        raise ValueError('Tactician English skill-name proof for both Omnistrike IDs did not match.')
    expr=all_text.get('SkillExpr',{})
    if not all(isinstance(expr.get(k),str) and 'barrier' in expr[k].casefold() for k in ['SK_FF7_TIFA_M_2','SK_FF7_TIFA_M_2_B']):
        raise ValueError('Tactician English description proof for both Omnistrike IDs is missing.')
    localized={'Unit':('UnitName','UnitExpr'),'Job':('JobName','JobExpr'),'Skill':('SkillName','SkillExpr'),'Buff':('BuffName','BuffExpr'),'Artifact':('ArtifactName','ArtifactExpr','ArtifactFlvr')}
    def is_english_text(s):
        return isinstance(s,str) and len(s)<=12000 and bool(re.search(r'[a-zA-Z]',s)) and not bool(re.search(r'[぀-ヿ㐀-鿿]',s))
    TEXT_LABELS=('English name','English description','English flavor text')
    counts=defaultdict(int)
    for k,row in included.items():
        for i,table in enumerate(localized.get(row['table'],())):
            value=all_text.get(table,{}).get(row['id'])
            if not is_english_text(value) or value==row['id']:continue
            counts[table]+=1
            row['fields'].append({'kind':'text','table':table,'path':['$text',table],'name':TEXT_LABELS[i],'before':value})
            if i==0:row['name']=value
    verified_manifest=next((n for n in localization if n.startswith('offline/translated/dlc/android/localize_ja/')),None)
    if verified_manifest is None:raise ValueError('No pinned Tactician localization manifest.')
    if decoded.get('manifest_sha256') and (decoded.get('manifest_path')!=verified_manifest or decoded['manifest_sha256']!=localization[verified_manifest]):
        raise ValueError('Decoded English provenance points to a different Launcher manifest.')
    locale_provenance={'bundle':bundle,'sha256':localization[bundle],'textAssets':decoded.get('source_text_assets',{}),'counts':dict(counts),'manifest':verified_manifest,'manifestSha256':localization[verified_manifest],'decoder':decoded.get('decoder_path'),'decoderSha256':decoded.get('decoder_sha256')}

def template_effect_evidence(raw):
    labels=[]
    operations=set()
    def add(value):
        if value not in labels: labels.append(value)
    for n in range(1,9):
        type_=raw.get('type'+str(n))
        calc=raw.get('calc'+str(n))
        if type_ in (310,311,364,365):
            add({310:'Unit Attack Res',311:'Area Attack Res',
                 364:'Physical Proximity Res (proximity-based)',
                 365:'Magic Proximity Res (proximity-based)'}[type_])
        if type_==553 and calc==30:
            operations.add('seal')
            add('Seals follow-up attacks (counter follow-up prevention)')
        if type_==553 and calc==40:
            operations.add('protect')
            add('Protection against the follow-up seal')
        if type_ in (512,525,552) and calc==31:
            operations.add('remove')
            add('Removes active follow-up effects (counter follow-up removal)')
        if type_ in (512,525,552) and calc==30:
            operations.add('grant')
            add('Grants a follow-up effect')
    return ' / '.join(labels), sorted(operations)

def native_player_skill_ids(rows):
    player=set()
    for uid,u in rows['Unit'].items():
        if u.get('type')!=0:continue
        player.update(x for x in (u.get('atkskl'),u.get('limit')) if x)
        player.update(u.get('mstskl') or [])
        player.update(p['value'] for p in rows['UnitAbilityBoard'].get(uid,{}).get('panels',[]) if p.get('panel_effect_type')==1 and p.get('value') in rows['Skill'])
    for r in rows['Artifact'].values():
        if r.get('type') in (0,1,2) and r.get('equip'):
            for rank in range(1,6):player.update(r.get(f'skl{rank}') or [])
    while True:
        more={p.get('skill_after') for sid in player if sid in rows['Skill'] for p in rows['Skill'][sid].get('replace',[]) if p.get('skill_after')}
        if more<=player:return player
        player.update(more)

def native_raw_flag_index(rows,all_text):
    """Native player role witnesses for recorded flag presence and absence; no inferred mechanic."""
    by=defaultdict(dict)
    for sid in sorted(native_player_skill_ids(rows)):
        raw=rows['Skill'].get(sid)
        if not raw:continue
        for key in ('force_eq','range_buff','reftar'):
            value=raw.get(key)
            if value not in (None,1) or key in raw and value is None:continue
            ctx=json.dumps([raw.get(x) for x in ('type','slot','timing','eff_type')]+[key],separators=(',',':'))
            state=by[ctx].setdefault(value,{'id':sid,'name':all_text.get('SkillName',{}).get(sid) or sid,
                'label':'Native value 1' if value==1 else 'Not present','value':value,'count':0})
            state['count']+=1
    return {ctx:[states[None],states[1]] for ctx,states in by.items() if None in states and 1 in states}

def native_special_action_index(rows,all_text):
    """Exact player-reachable native command payloads with English mechanic evidence."""
    out=defaultdict(list)
    for sid in sorted(native_player_skill_ids(rows)):
        r=rows['Skill'].get(sid,{})
        if r.get('type')!=1:continue
        name=all_text.get('SkillName',{}).get(sid);desc=all_text.get('SkillExpr',{}).get(sid,'')
        if not name or not desc:continue
        for k in ('reflec','mafuken','chang','ctave','acbst','klsp','stl_val','invtag'):
            v=r.get(k); label=None
            if k=='reflec' and isinstance(v,dict) and v.get('type') in (1,3) and re.search(r'bestows? reflect\b',desc,re.I):
                count=v.get('ecnt');label=f"Reflect: {count} spell(s), {v.get('turn')} turns" if count else f"Reflect: {v.get('turn')} turns"
            elif k=='mafuken' and isinstance(v,dict) and v.get('type')==3 and re.search(r'bestows? runic blade',desc,re.I):
                label=f"Runic Blade: {v.get('ecnt')} spell(s), {v.get('turn')} turns"
            elif k=='chang' and v==1 and re.search(r'switches? own location with',desc,re.I):label='Swap positions with selected target'
            elif k=='ctave' and v==1 and re.search(r'averages? ct of targets',desc,re.I):label='Average CT of targets, excluding self'
            elif k=='acbst' and v==200 and re.search(r'increase[s]? (?:type )?chain effect',desc,re.I) and re.search(r'(?:ends chain|chain will end)',desc,re.I):
                label='Increase chain effect (native 200); ends chain at 5 or above'
            elif k=='klsp' and isinstance(v,list) and v and all(type(x) is int for x in v) and type(r.get('klspr')) is int:
                match=re.search(r'\bbestows? ([^.&]{1,100}?(?:Killer|Eater)(?:\s*/\s*[^.&]{1,50}?(?:Killer|Eater))*)',desc,re.I)
                if match:
                    v={'klsp':v,'klspr':r['klspr']};label=match.group(1).strip()+f" (native {r['klspr']})"
            elif k=='stl_val' and type(v) is int and type(r.get('stl_val1')) is int and re.search(r'chance of stealing an item',desc,re.I):
                v={'stl_val':v,'stl_val1':r['stl_val1']};label=f"Chance to steal item (native initial/max {v['stl_val']}/{v['stl_val1']})"
            elif k=='invtag' and v==[301] and re.search(r'does not affect targets with Float status',desc,re.I):
                label='Does not affect targets with Float status'
            if label is None:continue
            ctx=json.dumps([r.get(x) for x in ('type','slot','timing','eff_type','target')]+[k],separators=(',',':'))
            bucket=out[ctx]
            if not any(x['value']==v for x in bucket):bucket.append(dict(id=sid,name=name,label=label,value=v,description=desc))
    return dict(out)
def native_standalone_special_templates(rows, all_text):
    """Direct player-board commands with complete standalone native payloads."""
    proof=native_special_action_index(rows,all_text)
    proven={(key,item['id']) for key,bucket in proof.items() for item in bucket}
    out={}
    field_names={'cap':'Skill level cap','lvup_cost_rate':'Ability level cost rate','count':'Uses','cost_ap':'AP cost','cost_mp':'TP cost','range_l':'Maximum cast range','range_h':'Cast height','eff_l':'Area radius','eff_h':'Area height','ct_spd':'Cast speed (initial rank)','ct_spd1':'Cast speed (max rank)'}
    native_bounds={}
    for r in rows['Skill'].values():
        for key in field_names:
            v=r.get(key)
            if type(v) is int:
                lo,hi=native_bounds.get(key,(v,v));native_bounds[key]=(min(lo,v),max(hi,v))
    for sid in sorted(native_player_skill_ids(rows)):
        r=rows['Skill'].get(sid,{})
        if r.get('type')!=1 or not (r.get('ctave')==1 or r.get('chang')==1):continue
        if any(r.get(k) for k in ('s_buffs','t_buffs','strength','replace','wth','mafuken','barrier','reflec','kback','move')):continue
        if r.get('def_wep') and r['def_wep'] not in rows['Artifact']:continue
        name=all_text.get('SkillName',{}).get(sid);desc=all_text.get('SkillExpr',{}).get(sid,'')
        if not name or not (re.search(r'switches? own location with',desc,re.I) if r.get('chang') else re.search(r'averages? ct of targets',desc,re.I)):continue
        owners=[dict(unit=uid,panel=p['panel_id']) for uid,u in rows['Unit'].items() if u.get('type')==0 for p in rows['UnitAbilityBoard'].get(uid,{}).get('panels',[]) if p.get('panel_effect_type')==1 and p.get('value')==sid]
        if not owners:continue
        fields=[dict(path=[f],name=field_names[f],before=r[f],min=native_bounds[f][0],max=native_bounds[f][1]) for f in field_names if type(r.get(f)) is int]
        for f,label,text in [('SkillName','English name',name),('SkillExpr','English description',desc)]:
            fields.append(dict(kind='text',table=f,path=['$text',f],name=label,before=text))
        key='Skill:'+sid
        record=dict(table='Skill',id=sid,name=name,raw=r,fields=fields,links=[],incomingCount=len(owners),incoming=sorted({'UnitAbilityBoard:'+x['unit'] for x in owners}),missing=[])
        out[key]=dict(owners=owners,record=record)
    return out
def native_selectable_target_index(rows,all_text):
    out=defaultdict(list)
    for sid in sorted(native_player_skill_ids(rows)):
        row=rows['Skill'].get(sid,{})
        count=row.get('selectable_target_num')
        if row.get('type')!=1 or count not in (2,3) or not row.get('range_l') or row.get('eff_l') or row.get('eff_s'):continue
        name=all_text.get('SkillName',{}).get(sid)
        desc=all_text.get('SkillExpr',{}).get(sid,'')
        if not name or not re.search(r'\b(?:up to )?'+str(count)+r' (?:allies|targets|enemies|units)\b',desc,re.I):continue
        context=[row.get(k) for k in ('type','slot','timing','eff_type','target','range_s','eff_s','line','pierce')]
        out[json.dumps(context,separators=(',',':'))].append(dict(id=sid,name=name,text=desc,value=count))
    return dict(out)
def native_stack_limit_index(rows, all_text):
    """Skill.dupli is a stacking limit where exact English text confirms the native value."""
    out=defaultdict(list)
    for sid,row in rows['Skill'].items():
        name=all_text.get('SkillName',{}).get(sid)
        desc=all_text.get('SkillExpr',{}).get(sid,'')
        match=re.search(r'\bstackable up to (\d+) times\b',desc,re.I)
        if not name or not match or row.get('dupli')!=int(match.group(1)):continue
        context=[row.get(k) for k in ('type','slot','timing','eff_type','target')]+[bool(row.get(k)) for k in ('s_buffs','t_buffs')]
        out[json.dumps(context,separators=(',',':'))].append(dict(id=sid,name=name,text=desc,value=row['dupli']))
    return dict(out)
def native_ability_mechanic_index(rows, all_text):
    """Exact, contextual native movement/reaction values; use names with decoded evidence."""
    result={}
    damage_types={1:'Slash',2:'Pierce',3:'Strike',4:'Missile',5:'Magic'}
    for sid,r in sorted(rows['Skill'].items()):
        desc=all_text.get('SkillExpr',{}).get(sid,'')
        name=all_text.get('SkillName',{}).get(sid)
        if not name or not desc: continue
        for f in ('kback','move','react_d_det'):
            v=r.get(f)
            if f=='kback' and isinstance(v,dict) and v.get('dir') in (0,1) and v.get('val',0)>0:
                if not re.search(r'draw|pull' if v['dir'] else r'knock[ -]?back|knocks? back',desc,re.I): continue
                label=('Pull ' if v['dir'] else 'Knock back ')+str(v['val'])+' panel(s)'
                if v.get('rate',100)!=100:label+=' · '+str(v['rate'])+'% chance'
            elif f=='move' and isinstance(v,dict) and v.get('type')==2 and v.get('ismov')==1:
                if not re.search(r'(?:movement|moves?) to (?:the )?target',desc,re.I):continue
                label='Move to target panel · height '+str(v.get('height','not specified'))
            elif f=='react_d_det' and isinstance(v,list) and v and all(k in damage_types and re.search(r'\b'+damage_types[k]+r'\b',desc,re.I) for k in v):
                label=' / '.join(damage_types[k] for k in v)
            else:continue
            key=json.dumps([r.get('type'),r.get('slot'),r.get('eff_type'),r.get('react_d_type') if f=='react_d_det' else None,f],separators=(',',':'))
            bucket=result.setdefault(key,[])
            if not any(item['value']==v for item in bucket):
                bucket.append({'value':v,'id':sid,'name':name,'label':label})
    return result



def native_triggered_stat_payoffs(rows,all_text):
    """Donor values for a timed pure-stat payload; receiving trigger/conditions stay on the owned child."""
    out={}
    for sid in sorted(native_player_skill_ids(rows)):
        skill=rows['Skill'].get(sid,{})
        name=all_text.get('SkillName',{}).get(sid)
        if not name:continue
        for bid in (skill.get('s_buffs') or [])+(skill.get('t_buffs') or []):
            raw=rows['Buff'].get(bid,{})
            if raw.get('timing')!=2 or raw.get('chktgt')!=0 or not 0<raw.get('turn',0)<9999 or raw.get('conds') or raw.get('continues') or raw.get('id1') or raw.get('type2') or raw.get('rate') not in (None,100,200):continue
            if raw.get('calc1') not in (1,2,3):continue
            keys=('type1','calc1','val1','val11')
            if not all(type(raw.get(k)) is int for k in keys):continue
            payload={k:raw[k] for k in keys};group=str(raw['type1'])+':'+str(raw['calc1'])
            bucket=out.setdefault(group,{})
            bucket.setdefault(json.dumps(payload,separators=(',',':')),dict(id=bid,skill=sid,name=name,payload=payload))
    return {k:list(v.values()) for k,v in out.items()}
def native_status_chance_bounds(rows):
    rates=[r['rate'] for r in rows['Buff'].values() if type(r.get('rate')) is int and 0<=r['rate']<=100 and any(84<=r.get('type'+str(i),0)<=100 and r.get('calc'+str(i)) in (21,30) for i in range(1,9))]
    return dict(min=min(rates),max=max(rates),count=len(rates)) if rates else {}

def native_effect_timings(rows):
    index={}
    for raw in rows['Buff'].values():
        timing=raw.get('timing')
        if timing not in (0,1,2,4):continue
        shape=json.dumps(sorted((k,v) for k,v in raw.items() if k not in ('iname','timing','turn','turn_count','rate') and not re.fullmatch(r'val[1-8]1?',k)),ensure_ascii=True,separators=(',',':'))
        index.setdefault(shape,{}).setdefault(str(timing),raw['iname'])
    return {k:v for k,v in index.items() if len(v)>1}

def native_child_effect_bounds(rows):
    '''Exact native Buff numeric ranges, shared by new and existing owned graphs.'''
    values={}; durations={}; rates={}
    def add(index,key,value):
        if key in index:index[key]=[min(index[key][0],value),max(index[key][1],value)]
        else:index[key]=[value,value]
    for raw in rows['Buff'].values():
        pairs=[(raw.get('type'+str(i)),raw.get('calc'+str(i))) for i in range(1,9)]
        shape='|'.join(('%s:%s'%(t if t is not None else '',c if c is not None else '')) for t,c in pairs)
        for i,(t,c) in enumerate(pairs,1):
            if type(t) is not int or type(c) is not int or raw.get('id'+str(i)):continue
            for suffix in ('','1'):
                value=raw.get('val'+str(i)+suffix)
                if type(value) is int:add(values,'%s:%s:%s'%(t,c,suffix),value)
        turn=raw.get('turn');rate=raw.get('rate')
        if type(turn) is int and 0<turn<9999:add(durations,shape,turn)
        if type(rate) is int and 0<=rate<=100:add(rates,shape,rate)
    return {'values':values,'durations':durations,'rates':rates}

def native_linked_hit_stat_ramps(rows,all_text):
    '''Explicit damage-received stat-strength targetBuff links, never an inferred target.'''
    contexts={}
    for sid,r in sorted(rows['Skill'].items()):
        name=all_text.get('SkillName',{}).get(sid);desc=all_text.get('SkillExpr',{}).get(sid)
        if not name or not desc:continue
        for strength in r.get('strength',[]):
            if tuple(strength.get(k) for k in ('formula','dst','calc'))!=(0,10,0) or strength.get('type') not in (50,51,57):continue
            if strength['type'] in (50,57):
                if not sid.startswith(('SK_LW_','SK_FF','SK_NIER_','SK_MN','SK_FFT_')):continue
                expr=r'more (?:own actions|actions self has taken)|own action count' if strength['type']==50 else r'more (?:times self casts|own casts|times self has cast|casts)'
                if not re.search(expr,desc,re.I):continue
            if set(strength)!={'type','formula','dst','calc','val1','rate1','exc'}:continue
            if type(strength.get('val1')) is not int or strength['val1']<=0 or type(strength.get('rate1')) is not int or strength['rate1']<=0:continue
            extension=rows['SkillExc'].get(strength['exc'],{})
            if set(extension)!={'iname','targetBuff'} or len(extension['targetBuff'])!=1 or set(extension['targetBuff'][0])!={'iname'}:continue
            bid=extension['targetBuff'][0]['iname'];buff=rows['Buff'].get(bid)
            if not buff or bid not in r.get('s_buffs',[]):continue
            key=json.dumps([r.get(k) for k in ('type','slot','timing','eff_type')],separators=(',',':'))
            contexts.setdefault(key,[]).append({'source':sid,'name':name,'description':desc,'strength':strength,'extension':extension,'buff':buff,'condition':rows['BuffCustomCondition'].get(bid)})
    return {'contexts':contexts,'reserved':sorted(k for k in rows['SkillExc'] if k.startswith('SKE_WB_TEST_'))}

def native_hit_taken_scaling_index(rows,all_text):
    contexts={}; max_hits=0;max_bonus=0
    for sid,r in sorted(rows['Skill'].items()):
        name=all_text.get('SkillName',{}).get(sid); desc=all_text.get('SkillExpr',{}).get(sid)
        if not name or not desc or not re.search(r'number of times having taken damage|more times self has taken damage|more Dmg taken by self',desc,re.I):continue
        if r.get('type')!=1 or r.get('eff_type') not in (2,3) or r.get('atk_base') not in (1,3) or r.get('eff_dst',0)!=0:continue
        for row in r.get('strength',[]):
            if set(row)!={'type','formula','dst','calc','val1','rate1'} or tuple(row.get(k) for k in ('type','formula','dst','calc'))!=(51,0,0,0):continue
            cap=row['val1'];bonus=row['rate1']
            if type(cap) is not int or type(bonus) is not int or cap<=0 or bonus<=0:continue
            if not re.search(r'up to '+str(cap)+r' times?',desc,re.I):continue
            key=json.dumps([*(r.get(k) for k in ('type','slot','timing','eff_type','atk_base')),r.get('eff_dst',0)],separators=(',',':'))
            contexts.setdefault(key,[]).append({'id':sid,'name':name,'cap':cap,'bonus':bonus})
            max_hits=max(max_hits,cap);max_bonus=max(max_bonus,bonus)
    return {'contexts':contexts,'maxHits':max_hits,'maxBonus':max_bonus}

def native_cast_family_index(rows,all_text):
    result={}
    for sid,r in sorted(rows['Skill'].items()):
        if not sid.startswith(('SK_LW_','SK_FF','SK_NIER_','SK_MN','SK_FFT_')) or r.get('type')!=1 or r.get('timing')!=0 or r.get('ct_type') not in (2,3):continue
        name=all_text.get('SkillName',{}).get(sid);desc=all_text.get('SkillExpr',{}).get(sid)
        if not name or not desc or r.get('ct_lock') not in (1,3) or any(k.startswith('ct_spd') and k not in ('ct_spd','ct_spd1') for k in r):continue
        initial,maximum=r.get('ct_spd'),r.get('ct_spd1')
        if type(initial) is not int or type(maximum) is not int or initial<=0 or maximum<=0:continue
        key=str(r['ct_type'])+':'+str(r['ct_lock'])
        family=result.setdefault(key,{'initialMin':initial,'initialMax':initial,'maxMin':maximum,'maxMax':maximum,'witnesses':[]})
        family['initialMin']=min(family['initialMin'],initial);family['initialMax']=max(family['initialMax'],initial)
        family['maxMin']=min(family['maxMin'],maximum);family['maxMax']=max(family['maxMax'],maximum)
        family['witnesses'].append({'id':sid,'name':name,'initial':initial,'max':maximum})
    return result

def native_direct_counter_index(rows,all_text):
    # Exact player damage rows, verified by matching official English clauses.
    families={
        'actions':(50,0,r'more (?:own actions|actions self has taken)|own action count'),
        'enemyHits':(71,0,r'more times the target has taken damage'),
        'debuffs':(78,40,r'(?:more debuffs|number of debuffs)'),
        'koAllies':(1,0,r"number of KO'd allies|more allies are KO'd"),
    }
    result={}
    for key,(t,formula,expr) in families.items():
        contexts={};max_count=0;max_bonus=0
        for sid,r in sorted(rows['Skill'].items()):
            if not sid.startswith(('SK_LW_','SK_FF','SK_NIER_','SK_MN','SK_FFT_')):continue
            if r.get('type') not in (1,2) or r.get('slot') not in (1,2,4,6) or r.get('atk_base') not in (1,3) or r.get('eff_type') not in (2,3) or r.get('eff_dst',0)!=0:continue
            name=all_text.get('SkillName',{}).get(sid);desc=all_text.get('SkillExpr',{}).get(sid)
            if not name or not desc or not re.search(expr,desc,re.I):continue
            matching=[v for v in r.get('strength',[]) if tuple(v.get(k) for k in ('type','formula','dst','calc'))==(t,formula,0,0)]
            if len(matching)!=1:continue
            v=matching[0]
            if set(v)!=({'type','formula','dst','calc','val1','rate1','rate2'} if key=='koAllies' else {'type','formula','dst','calc','val1','rate1'}) or (key=='koAllies' and v.get('rate2')!=0) or type(v['val1']) is not int or type(v['rate1']) is not int or v['val1']<=0 or v['rate1']<=0:continue
            context=json.dumps([*(r.get(k) for k in ('type','slot','timing','eff_type','atk_base')),r.get('eff_dst',0)],separators=(',',':'))
            contexts.setdefault(context,[]).append({'id':sid,'name':name,'description':desc,'cap':v['val1'],'bonus':v['rate1']})
            max_count=max(max_count,v['val1']);max_bonus=max(max_bonus,v['rate1'])
        result[key]={'contexts':contexts,'maxCount':max_count,'maxBonus':max_bonus}
    return result

def native_missing_hp_scaling_index(rows,all_text):
    '''Native missing-caster-HP coefficient, with actual ordinary damage delivery context.'''
    out={}
    fields=('type','slot','timing','eff_type','atk_base')
    for sid,r in sorted(rows['Skill'].items()):
        n=r.get('hp_bonus')
        if type(n) is not int or n<=0 or r.get('type') not in (1,2) or r.get('atk_base') not in (1,3) or r.get('eff_type') not in (2,3) or r.get('eff_dst',0)!=0:continue
        desc=all_text.get('SkillExpr',{}).get(sid)
        name=all_text.get('SkillName',{}).get(sid)
        if not name or not desc or not re.search(r'amount of own HP lost|the lower own HP, the higher (?:the )?(?:Dmg|damage)',desc,re.I):continue
        key=json.dumps([*(r.get(k) for k in fields),r.get('eff_dst',0)],separators=(',',':'))
        group=out.setdefault(key,{'max':0,'witnesses':[]})
        group['max']=max(group['max'],n)
        if not any(x['value']==n for x in group['witnesses']):group['witnesses'].append({'id':sid,'name':name,'value':n})
    return out


def native_barrier_catalog(skills, names):
    # Keep a whole payload, including effect and motion assets, per distinct grant.
    seen=set()
    result=[]
    for sid, skill in sorted(skills.items()):
        barrier=skill.get('barrier')
        if not isinstance(barrier,dict) or not barrier:continue
        token=json.dumps(barrier,sort_keys=True)
        if token in seen:continue
        seen.add(token)
        result.append({'id':sid,'name':names.get(sid) or '', 'value':barrier})
    return result

def native_hit_barrier_index(rows, all_text):
    '''Exact hit-count grant payloads and recipient/phase evidence; no inferred timed or conditional barriers.'''
    result={}
    fields=('type','slot','timing','eff_type','target','selfsel','atk_type')
    types={1:'All damage',2:'Physical damage',3:'Magic damage'}
    for sid,r in sorted(rows['Skill'].items()):
        v=r.get('barrier')
        if r.get('type')!=1 or r.get('slot') not in (1,2,6) or r.get('timing')!=0 or r.get('eff_type') not in (2,4,10):continue
        if not isinstance(v,dict) or set(v) not in ({'type','mot','eff','val','tar','scut','ecut'},{'type','mot','eff','val','tar','scut','ecut','self'}):continue
        if v.get('type')!=3 or v.get('tar') not in types or ('self' in v and v['self']!=1):continue
        if not all(type(v.get(k)) is int for k in ('val','scut','ecut')) or not (v['val']>0 and 0<=v['scut']<=v['ecut']<=100 and v['ecut']>0):continue
        if not all(isinstance(v.get(k),str) and v[k] for k in ('mot','eff')):continue
        name=all_text.get('SkillName',{}).get(sid)
        desc=all_text.get('SkillExpr',{}).get(sid)
        if not name or not desc:continue
        clauses=re.split(r'\s*&\s*|;\s*|, then\s+',desc)
        for j,clause in enumerate(clauses):
            if not re.search(r'\b(?:bestows?|puts up|grants?|creates?)\b[^.;]*?\bbarrier\b',clause,re.I):continue
            tail=clause[re.search(r'\bbarrier\b',clause,re.I).start():]
            channel=re.search(r'\b(?:(Phys(?:ical)?|Magic(?:al)?)\s+)?(?:Dmg|damage)\b',tail,re.I)
            if not channel:continue
            observed=2 if (channel.group(1) or '').lower().startswith('phys') else 3 if (channel.group(1) or '').lower().startswith('magic') else 1
            if observed!=v['tar']:continue
            hit=re.search(r'\b(\d+)\s*(?:times?|hits?)\b',tail,re.I)
            if not hit or int(hit.group(1))!=v['val']:continue
            selfword=bool(re.search(r'\b(?:on|for|to) self\b',clause,re.I))
            allyword=bool(re.search(r'\b(?:on|for|to) (?:the )?allies\b',clause,re.I))
            if selfword and (v.get('self')==1 or r.get('target')==0):
                recipient='Caster'
            elif not selfword and not v.get('self') and r.get('target')==10 and (allyword or
                r.get('eff_type')==10 and j>0 and re.search(r'\b(?:recovers?|restores?)\s+HP\b.*\ballies\b',clauses[j-1],re.I)):
                recipient='Ability targets'
            else:continue
            ctx=json.dumps([r.get(k) for k in fields],separators=(',',':'))
            bucket=result.setdefault(ctx,[])
            if not any(x['value']==v for x in bucket):
                bucket.append({'value':v,'id':sid,'name':name,'recipient':recipient,
                    'label':types[v['tar']]+' barrier: '+str(v['ecut'])+'% / '+str(v['val'])+(' hit' if v['val']==1 else ' hits')+' / '+recipient})
            break
    return result

def native_authoring_index(rows):
    # Index exact removal operations independently of localized bundle names.
    status = {84:'Poison',85:'Blind',86:'Sleep',87:'Silence',88:'Paralysis',89:'Confusion',
        90:'Charm',91:'Petrify',92:'Toad',96:'Slow',97:'Stop',98:'Stun',99:'Immobilize',
        100:'Disable',101:'Berserk',102:'Doom',148:'Gradual Petrify',502:'Frostbite',549:'Curse'}
    removals = {}
    lengths = {}
    for bid, raw in rows['Buff'].items():
        for lane in range(1,9):
            code=raw.get('type'+str(lane))
            if code and raw.get('calc'+str(lane))==31:
                entry=removals.setdefault(str(code), {'status':status.get(code), 'sources':[]})
                entry['sources'].append([bid,lane])
    for raw in rows['Skill'].values():
        for lane in ('s_buffs','t_buffs','replace'):
            lengths[lane]=max(lengths.get(lane,0),len(raw.get(lane) or []))
    return {'removals':removals,'lengths':lengths,'shell':rows['Buff']['BUFF_LW_WHM_S_3_T']}

def native_heal_cleanse_index(rows, all_text):
    """Unconditional native cleanse bundles on healing Skills. Retain exact rows and delivery context."""
    status = {84:'Poison',85:'Blind',86:'Sleep',87:'Silence',88:'Paralysis',89:'Confusion',
        90:'Charm',91:'Petrify',92:'Toad',96:'Slow',97:'Stop',98:'Stun',99:'Immobilize',
        100:'Disable',101:'Berserk',102:'Doom',148:'Gradual Petrify',502:'Frostbite',549:'Curse'}
    esuna = [84,549,502,85,86,87,88,89,91,148,92,99,100,101,98]
    debuffs = ((142,33),(536,31),(537,31),(565,31),(566,31))
    buffs = rows['Buff']
    def lanes(b):
        return tuple((b.get('type'+str(i)),b.get('calc'+str(i))) for i in range(1,9) if 'type'+str(i) in b)
    result = {}
    seen = {}
    for ident,s in sorted(rows['Skill'].items()):
        if s.get('type')!=1 or s.get('target') not in (0,2,10,12):
            continue
        links = s.get('t_buffs',[])
        if not any(any(t==1 and c in (11,12) for t,c in lanes(buffs.get(bid,{}))) for bid in links):
            continue
        ctx = [s.get(k) for k in ('type','slot','target','timing','eff_type','selfsel')]
        for bid in links:
            raw=buffs.get(bid,{})
            sig=lanes(raw)
            if (not sig or raw.get('timing') not in (1,2) or bid in rows.get('BuffCustomCondition',{})
                or raw.get('chktgt',0)!=0 or raw.get('chktiming',1)!=1 or raw.get('rate',100)!=100
                or set(raw)-{'iname','timing','chktgt','chktiming','rate'}-
                    {prefix+str(i) for prefix in ('type','calc') for i in range(1,9)}):
                continue
            if sig==debuffs:
                family,label='debuff','Stat and damage debuffs'
            elif all(c==31 and (t in status or t==140) for t,c in sig):
                family,label='status',', '.join(dict.fromkeys(status[x] for t,c in sig for x in (esuna if t==140 else [t])))
            else:
                continue
            key=(tuple(ctx),raw['timing'],sig)
            representative=seen.setdefault(key,bid)
            item=result.setdefault(representative,{'raw':raw,'family':family,'label':label,'owners':[]})
            item['owners'].append({'context':ctx,'id':ident,'buff':bid,'name':all_text.get('SkillName',{}).get(ident) or ident})
    return result


def native_dispel_lane_index(rows, all_text):
    """Immutable dispel references with matching native use; no synthesized Buffs."""
    result={}
    for sid, skill in sorted(rows['Skill'].items()):
        text=all_text.get('SkillExpr',{}).get(sid,'')
        name=all_text.get('SkillName',{}).get(sid)
        if not name or not re.search(r'removes? all buffs',text,re.I): continue
        for lane in ('s_buffs','t_buffs'):
            for ident in skill.get(lane,[]):
                b=rows['Buff'].get(ident,{})
                if (b.get('timing') not in (1,2) or b.get('rate',100)!=100 or b.get('conds') or b.get('continues')
                    or any(b.get('id'+str(i)) for i in range(1,9)) or any(b.get('type'+str(i)) for i in range(5,9))
                    or [(b.get('type'+str(i)),b.get('calc'+str(i))) for i in range(1,5)]!=[(142,32),(95,31),(517,31),(518,31)]): continue
                if b['timing']==1 and not re.search(r'removes? all buffs.*then deals',text,re.I): continue
                item=result.setdefault(ident,{'raw':b,'owners':[]})
                shape=(skill.get('slot'),skill.get('type'),lane)
                if not any((o['slot'],o['type'],o['lane'])==shape for o in item['owners']):
                    item['owners'].append({'slot':shape[0],'type':shape[1],'lane':lane,'id':sid,'name':name})
    return result


def launcher_template_catalog(rows, all_text):
    """Read-only Skill/Buff discovery index; nothing here grants attach permission."""
    def english(table, iname):
        v=all_text.get(table,{}).get(iname)
        if (not isinstance(v,str) or v==iname or not re.search(r'[A-Za-z]',v)
                or re.search(r'[\u3040-\u30ff\u3400-\u9fff]',v)):
            return ''
        return re.sub(r'[\x00-\x1f\x7f]+',' ',v).strip()
    skills=[]
    parents=defaultdict(dict)
    for sid,skill in sorted(rows['Skill'].items()):
        i=len(skills)
        skills.append([sid,english('SkillName',sid),english('SkillExpr',sid),None,'',[],skill])
        for lane,mask in [('s_buffs',1),('t_buffs',2)]:
            for bid in (skill.get(lane) or []):
                if isinstance(bid,str) and bid in rows['Buff']:
                    parents[bid][i]=parents[bid].get(i,0)|mask
    buffs=[]
    for bid,raw in sorted(rows['Buff'].items()):
        labels,ops=template_effect_evidence(raw)
        buffs.append([bid,english('BuffName',bid),english('BuffExpr',bid),list(parents[bid].items()),labels,ops,raw])
    condition_rows=rows['BuffCustomCondition']
    def compact_groups(records,is_buff):
        grouped=defaultdict(list)
        def rank_shape(raw):
            if not is_buff:return [],{}
            names={}
            for n in range(1,9):
                typ,calc=raw.get('type'+str(n)),raw.get('calc'+str(n))
                # These source lanes use signed values of the same stat/operation.
                known=typ==95 and calc==30 or calc in (1,2,3) and typ in set(range(21,30))|set(range(42,51))|set(range(61,66))|{155,156,180,310,311,314,321,347,350}
                if known:
                    key='val'+str(n)+'1'
                    if type(raw.get(key)) is int and type(raw.get('val'+str(n))) is int:
                        names[key]=raw[key]
            return sorted(names),names
        for i,(rid,name,text,parents,labels,ops,raw) in enumerate(records):
            base={k:v for k,v in raw.items() if k!='iname'}
            condition={k:v for k,v in condition_rows.get(rid,{}).items() if k!='iname'} if is_buff else {}
            rank_keys,ranks=rank_shape(raw)
            for key in rank_keys:
                trial=base.pop(key)
                base[key]=('rank',1 if trial>0 else -1 if trial<0 else 0)
                first=key[:-1]
                if type(base.get(first)) is int:base[first]=('initial-rank',1 if base[first]>0 else -1 if base[first]<0 else 0)
            shape=json.dumps([base,condition],sort_keys=True,separators=(',',':'))
            grouped[shape].append((i,tuple(abs(ranks[k]) for k in rank_keys)))
        groups=[]
        for members in grouped.values():
            max_vec=tuple(map(max,zip(*(v for _,v in members)))) if members[0][1] else ()
            dominating=[i for i,v in members if v==max_vec]
            if dominating:
                primary=min(dominating,key=lambda i:(not bool(records[i][1]),not bool(records[i][2]),records[i][0]))
                groups.append([primary,[i for i,_ in members]])
                continue
            # When different lanes trade off, even the display must not imply a single best variant.
            exact=defaultdict(list)
            for i,v in members:exact[json.dumps({k:x for k,x in records[i][-1].items() if k!='iname'},sort_keys=True)].append(i)
            for ids in exact.values():
                groups.append([min(ids,key=lambda i:(not bool(records[i][1]),records[i][0])),ids])
        return groups
    return {'skills':skills,'buffs':buffs,'conditions':condition_rows,'distance':rows['SkillExc'],
        'skillGroups':compact_groups(skills,False),'buffGroups':compact_groups(buffs,True)}

if locale_provenance:
    verified_recovery_terms=recovery_search_tags(included,all_text['SkillName'],all_text['SkillExpr'])

# Native Line records define edges. Coordinates are reconstructed on the game's
# hex lattice, aligned to the center ring in the captured Ability Board.
line_rel='offline/extracted/masterparam/Line.json'
line_rows=load(line_rel,True)['items']
line_index={}
for line in line_rows:
    i=line['line_id']; endpoints=line['panel_id']
    if i in line_index or len(endpoints)!=2 or any(type(x) is not int for x in endpoints):
        raise ValueError('Invalid native board line '+str(i))
    line_index[i]=endpoints
hexpos={0:(0,0)}
ring_shifts=(0,11,17,22,28,33,39,44,49,54)
for size,shift in enumerate(ring_shifts,1):
    q,r=size,-size
    ring=[]
    for dq,dr in ((0,1),(-1,1),(-1,0),(0,-1),(1,-1),(1,0)):
        for _ in range(size):
            ring.append((q,r));q+=dq;r+=dr
    for i in range(len(ring)):
        hexpos[3*size*(size-1)+1+i]=ring[(i+shift)%len(ring)]
board_visuals={}
for u in units:
    board=rows['UnitAbilityBoard'][u['id']]
    ids={0}|{p['panel_id'] for p in board['panels']}
    coords={i:hexpos[i] for i in sorted(ids)}
    # Native screenshot disambiguates the two valid mirror directions for
    # the outer EX branch. Reraise (271) is directly above MAG Up (169);
    # the intervening MAG +8 (217) is half a hex to their right.
    ex_branch={217,270,271}
    incident={line['line_id'] for line in board['lines'] if ex_branch.intersection(line_index[line['line_id']])}
    if incident=={600,702,869} and 169 in ids and ex_branch<=ids:
        for i in ex_branch:
            q,r=coords[i];coords[i]=(q+1,r)
    if len(set(coords.values()))!=len(ids):raise ValueError('Duplicate board position: '+u['id'])
    edges=[]
    for line in board['lines']:
        i=line['line_id'];a,b=line_index[i]
        if not {a,b}<=ids:raise ValueError('Board line outside its own node set: '+u['id'])
        q,r=coords[a][0]-coords[b][0],coords[a][1]-coords[b][1]
        if max(abs(q),abs(r),abs(q+r))!=1:raise ValueError('Board line inconsistent with hex layout: '+u['id'])
        edges.append({'id':i,'from':a,'to':b})
    board_visuals[u['id']]={'positions':coords,'edges':edges}
if hashlib.sha256((root/line_rel).read_bytes()).hexdigest()!=manifest[line_rel]['sha256']:
    raise ValueError('Native board lines changed during build')

# The new display-only geometry must not move existing browser draft storage.
legacy_fingerprint=hashlib.sha256(json.dumps({k:v['sha256'] for k,v in manifest.items() if not k.endswith(('/JobMaterialItem.json','/Line.json'))},sort_keys=True).encode()).hexdigest()
# Display-only Dream evidence: pin files without changing the draft namespace.
dream_rel='offline/extracted/masterparam/'
dream_files=[dream_rel+'UnitExStarUnlockTbl.json',dream_rel+'UnitExStarRandom.json','offline/server/server.py']
unlock=load(dream_files[0])['items']
random_profiles=load(dream_files[1])['items']
server=local(dream_files[2])
verified=all(x in server for x in (
    "def exstar_roll(", "cap, low = param['status'][ex['unlock']], param['status'][0]",
    "add.get(s, 0) * ex['green_star'][s]", "def h_exstar_reincarnation(", "ex['lv'] = 1",
))
profile_ids={id for r in included.values() if r['table']=='UnitExStar' for id in r['raw'].get('randr',[])}
dream_rules={'caps':{x['count']:x['lv_cap'] for x in unlock if isinstance(x.get('lv_cap'),int)},
    'profiles':{x['iname']:x for x in random_profiles if x.get('iname') in profile_ids},
    'ruleVerified':verified,'files':{rel:manifest[rel]['sha256'] for rel in dream_files}}
for rel in dream_files:
    if hashlib.sha256((root/rel).read_bytes()).hexdigest()!=manifest[rel]['sha256']:
        raise ValueError('Dream source changed during build: '+rel)
suffix_blocks={}
for t in ('Unit','UnitAbilityBoard','Skill','Buff','SkillExc','Job','JobLvTbl','JobMaterialItem','UnitExStar','UnitExStarSkill','UnitExStarSkillSet','UnitExStarLvup','UnitExStarReincarnation','UnitAwakeRecipe','Artifact'):
    known=set(rows.get(t,{}))
    if t=='Buff':known.update(rows['BuffCustomCondition'])
    if t=='Unit':known.update(rows['UnitAbilityBoard'])
    prefixes={r['id'] for r in included.values() if r['table']==t}
    for k in known:
        for m in re.finditer(r'(?=[1-9][0-9]*$)',k):
            prefix=k[:m.start()]
            if prefix in prefixes:suffix_blocks.setdefault(t+':'+prefix,[]).append(k)
# Include only actual origin chains for jobs already in the scoped workbench.
# These are read-only curve sources, not newly editable job records.
job_growth_origins={}
for r in included.values():
    if r['table']!='Job':continue
    origin=r['raw'].get('origin')
    visited={r['id']}
    while origin and origin not in visited:
        visited.add(origin)
        parent=rows['Job'].get(origin)
        if not parent:break
        job_growth_origins['Job:'+origin]={k:parent[k] for k in ('iname','origin','ranks') if k in parent}
        origin=parent.get('origin')
def existing_test_profiles(unit_rows, boards, labels):
    """Display exact Launcher-labelled TEST identities; retain separate draft IDs."""
    hp_values=[tier['hp'] for row in unit_rows.values() for tier in row.get('status',[])
               if isinstance(tier,dict) and type(tier.get('hp')) is int]
    if not hp_values:
        return []
    limits={'min':min(hp_values),'max':max(hp_values)}
    primary=('atk','mag','spd','dex','luk')
    native_bounds={}
    for unit in unit_rows.values():
        for i,tier in enumerate(unit.get('status',[])):
            if not isinstance(tier,dict):
                continue
            for key in primary:
                v=tier.get(key)
                if type(v) is int:
                    low,high=native_bounds.get((i,key),(v,v))
                    native_bounds[i,key]=(min(low,v),max(high,v))
    profiles=[]
    for iname,label in labels.items():
        if not isinstance(label,dict):
            continue
        name=label.get('name')
        if not isinstance(name,str) or not re.search(r'\(TEST\)\s*$', name, re.I):
            continue
        row=unit_rows.get(iname)
        if not row or iname not in boards or not re.fullmatch(r'[A-Z][A-Z0-9_]+',iname):
            continue
        hp=[{'tier':i,'before':x['hp'],**limits} for i,x in enumerate(row.get('status',[]))
            if isinstance(x,dict) and type(x.get('hp')) is int]
        if hp:
            fields=[{'stat':'hp','label':'HP',**f} for f in hp]
            for i,tier in enumerate(row.get('status',[])):
                if not isinstance(tier,dict):
                    continue
                for key in primary:
                    v=tier.get(key)
                    if type(v) is not int or (i,key) not in native_bounds:
                        continue
                    low,high=native_bounds[i,key]
                    if low<high:
                        fields.append({'stat':key,'label':stats[key],'tier':i,'before':v,'min':low,'max':high})
            profiles.append({'id':iname,'name':name,'hp':hp,'stats':fields})
    return sorted(profiles,key=lambda x:(x['name'].casefold(),x['id']))

# Only native Skill lane/type uses and resolved distance extensions authorize a proximity template.
cross_kit_effects={}
cross_kit_usage=defaultdict(set)
for s in rows['Skill'].values():
    for lane in ('s_buffs','t_buffs'):
        for buff in s.get(lane,[]):
            cross_kit_usage[buff].add((lane,s.get('slot'),s.get('type')))
for bid,uses in cross_kit_usage.items():
    raw=rows['Buff'].get(bid)
    if not raw or 'timing' not in raw:
        continue
    active=[i for i in range(1,9) if f'type{i}' in raw]
    if not active or any(raw[f'type{i}'] not in (364,365) or raw.get(f'id{i}') not in rows['SkillExc']
                         or not any(k.startswith('reduce_dmg_dist_') for k in rows['SkillExc'][raw[f'id{i}']]) for i in active):
        continue
    baseline=trigger_value(bid,raw)
    if baseline is None or (25 in raw.get('conds',[]))!=bool(baseline['companion']):
        continue
    base_shape=set(baseline['native'])
    opts=triggers[trigger_shape(raw)]
    before=trigger_token(baseline)
    choices=[dict(value=v,source=bid if v==before else donor) for v,donor in opts.items()
             if set(json.loads(v)['native'])==base_shape]
    field=dict(path=['$trigger'],name='Paired condition',kind='preset',before=before,choices=choices)
    if len(choices)>1:
        fields=[field]
    else:
        fields=[]
    cross_kit_effects['Buff:'+bid]={'table':'Buff','id':bid,'name':'Proximity resistance',
        'raw':raw,'fields':fields,'links':[],'incoming':[],'uses':[list(u) for u in sorted(uses,key=str)],
        'condition':baseline['companion']}
# Export a new conditional TEST row only when the edited raw shape has
# an exact native conditioned twin (including all unrelated values and links).
condition_export_twins={}
for address,entry in included.items():
    if entry['table']!='Buff':
        continue
    trigger=next((f for f in entry['fields'] if f['path']==['$trigger']),None)
    if not trigger:
        continue
    for choice in trigger['choices']:
        if choice['value']==trigger['before']:
            continue
        wanted=json.loads(choice['value'])
        if not wanted.get('companion'):
            continue
        native=rows['Buff'].get(choice['source'])
        companion=rows['BuffCustomCondition'].get(choice['source'])
        if not native or not companion or 25 not in native.get('conds',[]):
            continue
        base={k:v for k,v in entry['raw'].items() if k!='iname' and k not in condition_fields}
        base.update(wanted['native'])
        # Preserve numeric differences as explicit deltas. Every other
        # native field must match, including the full trigger and effect types.
        template={k:v for k,v in native.items() if k!='iname'}
        if base.keys()!=template.keys() or any(base[k]!=template[k] and not (
                re.fullmatch(r'val[1-8]1?',k) and type(base[k]) is int and type(template[k]) is int)
                for k in base):
            continue
        if wanted['companion']!={k:v for k,v in companion.items() if k!='iname'}:
            continue
        condition_export_twins.setdefault(address,{})[choice['value']]={'effect':native,'companion':companion}
target_relation_notes={}
if locale_provenance:
    witnesses=[('SK_LW_BFI_EN_A_01','SK_LW_BFI_EN_A_01_B'),
               ('SK_LW_EC_MLNA_02_C_02B','SK_LW_EC_MLNA_02_C_02C')]
    for wide_id,narrow_id in witnesses:
        wide,narrow=rows['Skill'].get(wide_id,{}),rows['Skill'].get(narrow_id,{})
        equivalent=lambda row:{k:v for k,v in row.items() if k not in ('iname','target')}
        expr=all_text.get('SkillExpr',{})
        if (wide.get('target')==12 and narrow.get('target')==11 and
            equivalent(wide)==equivalent(narrow) and 'targets within range' in expr.get(wide_id,'') and
            'enemies within range' in expr.get(narrow_id,'')):
            target_relation_notes.setdefault('attackWitnesses',[]).append([wide_id,narrow_id])

def native_linked_proximity(rows):
    import re
    from collections import defaultdict
    def keyed(table):
        source=rows.get(table,{})
        if not isinstance(source,dict): return {r['iname']:r for r in source if 'iname' in r}
        return source
    buffs,extensions,skills=map(keyed,('Buff','SkillExc','Skill'))
    eligible={}
    for id,buff in buffs.items():
        ext=extensions.get(buff.get('id1'))
        if (buff.get('type1') not in (364,365) or buff.get('calc1')!=1 or
            any(re.fullmatch(r'type[2-8]',key) for key in buff) or buff.get('conds') or
            buff.get('continues') or buff.get('chktgt',0)!=0 or
            buff.get('chktiming')!=1 or buff.get('timing') not in (1,2) or
            not ext or set(ext)!= {'iname','reduce_dmg_dist_min','reduce_dmg_dist_max'}):continue
        if not all(isinstance(v,int) for v in [buff.get('val1'),buff.get('val11'),buff.get('turn'),ext['reduce_dmg_dist_min'],ext['reduce_dmg_dist_max']]):continue
        if not 0<=ext['reduce_dmg_dist_min']<=ext['reduce_dmg_dist_max']:continue
        eligible[id]={'buff':buff,'rule':ext,'uses':[]}
    for id,skill in skills.items():
        for lane in ('s_buffs','t_buffs'):
            for buff in skill.get(lane,[]) or []:
                if buff in eligible:
                    use=[lane,skill.get('type'),skill.get('timing'),skill.get('target'),skill.get('eff_type'),id]
                    if use not in eligible[buff]['uses']:eligible[buff]['uses'].append(use)
    return {id:entry for id,entry in sorted(eligible.items()) if entry['uses']}

payload={'nativeLinkedProximity':native_linked_proximity(rows),'nativeAbilityMechanicOptions':native_ability_mechanic_index(rows,all_text) if locale_provenance else {},'nativeHealCleanse':native_heal_cleanse_index(rows,all_text if locale_provenance else {}),'nativeDispelLaneSources':native_dispel_lane_index(rows,all_text) if locale_provenance else {},'targetRelationEvidence':target_relation_notes,'conditionExportTwins':condition_export_twins,'crossKitEffects':cross_kit_effects,'existingTests':existing_test_profiles(rows['Unit'],rows['UnitAbilityBoard'],labels),'recoverySearch':verified_recovery_terms,'jobGrowthOrigins':job_growth_origins,'dreamRules':dream_rules,'copySuffixBlocks':suffix_blocks,'localization':localization,'revision':fingerprint,'legacyRevision':legacy_fingerprint,'capture':datetime.now(timezone.utc).isoformat(),'launcherVersion':launcher_version,
    'source':'Tactician Launcher · offline/extracted/masterparam','namesSource':'Tactician Launcher · offline/content/names.json',
    'localeNote':('Launcher localization assets located (skillname.txt and skillexpr.txt); English ID-to-string mappings are not verified. Text fields remain read-only.' if localization else 'No verified decoded English skill-name or description table for this Launcher snapshot. Text fields remain read-only.'),
    'tables':{t:n for t,n in tables.items() if any(r['table']==t for r in included.values())},'files':manifest,'units':units,'records':included,'pilot':pilot,'localeProvenance':locale_provenance,'boardVisuals':board_visuals,'boardVisualSource':{'file':line_rel,'sha256':manifest[line_rel]['sha256'],'geometry':'Reconstructed hex coordinates; exact Launcher edges'}}

# The equipment proof has its own manifest. Adding it must not change the
# existing TEST draft namespace or imply a newer pinned unit/board snapshot.
eq_rel='offline/extracted/masterparam/ArtifactEquipCondition.json'
eq_contents=local(eq_rel)
eq_manifest=manifest[eq_rel]  # Read after the revision is fixed, like the passive table below.
conditions={r['iname']:r for r in json.loads(eq_contents)['items']}
passive_rel='offline/extracted/masterparam/ArtifactPassivesCondition.json'
passive_contents=local(passive_rel)
passive_manifest=manifest[passive_rel]  # Exact supplemental hash for owned gear-condition export.
passive_rows={r['iname']:r for r in json.loads(passive_contents)['items']}
artifact_names=names.get('artifacts',{})
equipment_index={}
def main_job_proof(unit):
    ids=[*(unit.get('jobsets') or [])[:1],*[q.get('m') for q in unit.get('ccsets',[]) if q.get('m')]]
    jobs=set()
    for id in ids:
        seen=set()
        while id and id not in seen and id in rows['Job']:
            jobs.add(id);seen.add(id);id=rows['Job'][id].get('origin')
    return jobs
def main_job_caps(unit):
    # The Formation equip class is from the primary job, never borrowed
    # from a subjob, even when another job shares its growth origin.
    id=(unit.get('jobsets') or [None])[0]
    return set(rows['Job'].get(id,{}).get('equips',[]))
unit_evidence={u['id']:(rows['Unit'][u['id']],main_job_proof(rows['Unit'][u['id']]),main_job_caps(rows['Unit'][u['id']])) for u in units}
known_fields={'iname','jobs','units','sex'}
for iid,item in rows['Artifact'].items():
    name=artifact_names.get(iid,{}).get('name','')
    cat=item.get('cat') or []
    kind=item.get('type')
    if not name or name==iid or not re.search(r'[A-Za-z]',name) or re.search(r'[\u3040-\u30ff\u3400-\u9fff]',name) or re.search(r'\b(?:dummy|test only)\b',name,re.I):continue
    if type(kind) is not int or kind not in (0,1,2) or not cat or not item.get('status') or not item.get('asset'):continue
    cid=item.get('equip')
    condition=conditions.get(cid) if cid else None
    if cid and (not condition or set(condition)-known_fields):continue
    eligible={}
    for uid,(unit,jobs,allowed) in unit_evidence.items():
        if not allowed.intersection(cat):continue
        if condition:
            if condition.get('jobs') and not jobs.intersection(condition['jobs']):continue
            if condition.get('units') and uid not in condition['units']:continue
            if 'sex' in condition and unit.get('sex')!=condition['sex']:continue
            if not any(k in condition for k in ('jobs','units','sex')):continue
        labels=['Main-job equipment class']
        if condition and condition.get('jobs'):labels.append('Equip job allowlist')
        if condition and condition.get('units'):labels.append('Named-unit allowlist')
        if condition and 'sex' in condition:labels.append('Equip restriction verified')
        eligible[uid]=labels
    if not eligible:continue
    final=item['status'][-1]
    if not isinstance(final,dict):continue
    grants=[]
    for j,gid in enumerate(next((item['skl'+str(i)] for i in range(6,0,-1) if 'skl'+str(i) in item),[])):
        labels=(all_text.get('SkillName',{}) if locale_provenance else {})
        descriptions=(all_text.get('SkillExpr',{}) if locale_provenance else {})
        conds=item.get('passives_condition') or []
        cond=conds[j] if j<len(conds) else None
        if not locale_provenance or gid not in rows['Skill'] or not is_english_text(labels.get(gid)):continue
        requirement=passive_rows.get(cond) if cond else None
        scope=[]
        if requirement:
            if requirement.get('units'):scope.append('Named units')
            if requirement.get('mainjobs'):scope.append('Main jobs')
            if requirement.get('elem'):scope.append('Elements')
        grant={'name':labels[gid],'description':descriptions.get(gid) if is_english_text(descriptions.get(gid)) else '',
          'restriction':', '.join(scope) or ('Additional restriction' if cond else '')}
        # Any other native condition keys may alter applicability.
        elems=requirement.get('elem') if requirement and set(requirement)=={'iname','elem'} else None
        if isinstance(elems,list) and elems and all(type(v) is int and 1<=v<=8 for v in elems):
            grant['elementCondition']={'id':cond,'allowed':elems}
        for key,field in [('mainjobs','mainJobCondition'),('units','unitCondition')]:
            allowed=requirement.get(key) if requirement and set(requirement)=={'iname',key} else None
            prefix='JB_' if key=='mainjobs' else 'UN_'
            table='Job' if key=='mainjobs' else 'Unit'
            if isinstance(allowed,list) and allowed and all(isinstance(v,str) and v.startswith(prefix) and v in rows[table] for v in allowed):
                grant[field]={'id':cond,'allowed':allowed}
        grants.append(grant)
    by_grant={}
    for tier in range(1,7):
        level=item.get('skl'+str(tier))
        if not isinstance(level,list):continue
        for j,gid in enumerate(level):
            if not isinstance(gid,str) or gid not in rows['Skill']:continue
            en=all_text.get('SkillName',{}).get(gid) if locale_provenance else None
            row=by_grant.setdefault((gid,j),{'id':gid,'ordinal':j+1,'tiers':[],
                'name':en if isinstance(en,str) and is_english_text(en) else None})
            row['tiers'].append(tier)
    equipment_index[iid]={'name':name,'type':kind,'trust':bool(item.get('trust')),'eligible':eligible,
        'grantTiers':list(by_grant.values()),
        'stats':{k:v for k,v in final.items() if type(v) is int and v},
        'grants':grants,'limited':any(item.get('passives_condition') or [])}
# A radius edit can reuse a native footprint without borrowing the donor's mechanics.
area_fields=('type','target','selfsel','eff_s','eff_l','eff_h')
area_witnesses={}
for native_id,native_skill in rows['Skill'].items():
    if native_skill.get('eff_s') is None or native_skill.get('eff_l') is None:
        continue
    geometry_key=json.dumps([native_skill.get(k) for k in area_fields],separators=(',',':'))
    area_witnesses.setdefault(geometry_key,native_id)
payload['formationAreaWitnesses']=area_witnesses
# One entry per exact present-key geometry; ownership/delivery is witness metadata.
targeting_keys=('range_s','range_l','range_m','range_h','range_w','eff_s','eff_l','eff_h','eff_w')
targeting_templates={}
for native_id,skill in sorted(rows['Skill'].items()):
    geometry={k:skill[k] for k in targeting_keys if k in skill}
    canonical=json.dumps(geometry,sort_keys=True,separators=(',',':'))
    fingerprint_key=hashlib.sha256(canonical.encode()).hexdigest()[:20]
    witness=[native_id,all_text.get('SkillName',{}).get(native_id) if locale_provenance else '',
        *[skill.get(k) for k in ('type','timing','target','selfsel','slot','eff_type')]]
    template=targeting_templates.setdefault(fingerprint_key,{'id':fingerprint_key,'geometry':geometry,'witnesses':[]})
    if template['geometry']!=geometry:raise ValueError('Targeting geometry identity collision')
    template['witnesses'].append(witness)
payload['targetingTemplates']=list(targeting_templates.values())
# These are complete local TEST delivery presets, not integer distance edits.
# The receiver's barrier, costs, motion and links are deliberately not copied.
receiver=rows['Skill'].get('SK_FF7_AERT_M_3',{})
cast_keys=('range_s','range_l','range_h','eff_s','eff_l','eff_h','eff_type')
cast_scope=('type','slot','timing','target','selfsel')
cast_presets={}
if (tuple(receiver.get(k) for k in cast_scope)==(1,1,0,10,1)
        and tuple(receiver.get(k) for k in cast_keys)==(None,None,None,2,1,1,1)
        and receiver.get('barrier',{}).get('type')==3 and receiver['barrier'].get('tar')==3):
    for distance,witness_id,expected in [
      (1,'SK_LW_RSNC_02_M_2',(0,1,1,0,1,1,4)),
      (2,'SK_FF10_TIDU_S_2',(1,2,1,0,1,1,4)),
    ]:
        witness=rows['Skill'].get(witness_id,{})
        if (tuple(witness.get(k) for k in cast_scope)==(1,1,0,10,1)
                and tuple(witness.get(k) for k in cast_keys)==expected
                and (distance!=1 or witness.get('barrier',{}).get('type')==3)):
            cast_presets[str(distance)]={'id':witness_id,'value':{k:witness[k] for k in cast_keys}}
payload['protectiveFamiliarCastPresets']=cast_presets
payload['nativeChildEffectBounds']=native_child_effect_bounds(rows)
payload['nativeEffectTimings']=native_effect_timings(rows)
payload['nativeLinkedHitStatRamps']=native_linked_hit_stat_ramps(rows,all_text) if locale_provenance else {}
payload['nativeTriggeredStatPayoffs']=native_triggered_stat_payoffs(rows,all_text) if locale_provenance else {}
payload['nativeStatusChanceBounds']=native_status_chance_bounds(rows)
payload['nativeSpecialActions']=native_special_action_index(rows,all_text) if locale_provenance else {}
from wotv_native_special_calculations import native_special_calculation_families
payload['nativeSpecialCalculationFamilies']=native_special_calculation_families(rows,graph,native_player_skill_ids(rows),all_text) if locale_provenance else []
from wotv_native_additional_actions import native_additional_action_templates
payload['nativeLinkedAdditionalActions']=native_additional_action_templates(rows,graph,payload['nativeSpecialCalculationFamilies'],all_text) if locale_provenance else {'templates':{},'reserved':[]}
# Exact engine Deserialize mapping of taatk/tamag; source revision and formula evidence stay separate.
engine_path=root/'game/wotv_Data/Managed/WOTV-Game.dll'
fix_path=root/'offline/extracted/masterparam/Fix.json'
if engine_path.is_file() and fix_path.is_file():
    fix_bytes=fix_path.read_bytes()
    fix={x['iname']:x['value'] for x in json.loads(fix_bytes)['items']}
    payload['nativeReactionBaseProof']={'engineSha256':hashlib.sha256(engine_path.read_bytes()).hexdigest(),'fixSha256':hashlib.sha256(fix_bytes).hexdigest(),'atkRate':fix['taatk'],'magRate':fix['tamag']}

payload['nativeSpecialTemplates']=native_standalone_special_templates(rows,all_text) if locale_provenance else {}
for key,template in payload['nativeSpecialTemplates'].items():
    payload['records'].setdefault(key,template['record'])
payload['nativeSelectableTargets']=native_selectable_target_index(rows,all_text) if locale_provenance else {}
payload['nativeStackLimits']=native_stack_limit_index(rows,all_text) if locale_provenance else {}
payload['nativeHitTakenScaling']=native_hit_taken_scaling_index(rows,all_text) if locale_provenance else {}
payload['nativeDirectCounterScaling']=native_direct_counter_index(rows,all_text) if locale_provenance else {}
payload['nativeMoveOwners']=sorted({re.sub(r'_\d+$','',r['charaId']) for r in rows['Unit'].values() if r.get('charaId')})
payload['nativeCastFamilies']=native_cast_family_index(rows,all_text) if locale_provenance else {}
payload['nativeMissingHpScaling']=native_missing_hp_scaling_index(rows,all_text) if locale_provenance else {}
payload['nativeAuthoring']=native_authoring_index(rows)
payload['nativeRawFlags']=native_raw_flag_index(rows,all_text)
payload['nativeBarrierGrants']=native_barrier_catalog(rows['Skill'],all_text.get('SkillName',{}) if locale_provenance else {})
payload['nativeHitBarriers']=native_hit_barrier_index(rows,all_text) if locale_provenance else {}
def native_item_attribute_index(rows,equip_conditions,passive_conditions,all_text,artifact_names):
    def english(table,id):
        value=all_text.get(table,{}).get(id)
        return value if isinstance(value,str) and re.search(r'[a-zA-Z]',value) and not re.search(r'[\u3040-\u30ff\u3400-\u9fff]',value) else ''
    examples={}
    for id,r in rows['Artifact'].items():
        key=r.get('equip');name=artifact_names.get(id,{}).get('name','')
        if key not in equip_conditions or not name or name==id:continue
        values=examples.setdefault(key,{})
        names=values.setdefault(str(r.get('type')),[])
        if len(names)<3 and name not in names:names.append(name)
    jobs={id:{'name':english('JobName',id),'origin':r.get('origin'),'equips':r.get('equips',[])} for id,r in rows['Job'].items()}
    units={id:{'name':english('UnitName',id),'sex':r.get('sex')} for id,r in rows['Unit'].items()}
    bestowed={}
    for item in rows['Artifact'].values():
        if item.get('trust')!=1:continue
        for i,cid in enumerate(item.get('passives_condition') or []):
            condition=passive_conditions.get(cid)
            if not condition or set(condition)!=set(['iname','units']) or not condition.get('units'):continue
            ranks=[(item.get('skl'+str(n)) or []) for n in range(1,6)]
            ids=[r[i] if len(r)>i else None for r in ranks]
            if len(set(ids))!=1 or not ids[0]:continue
            skill=rows['Skill'].get(ids[0])
            if not skill or skill.get('type')!=6 or skill.get('timing')!=1 or skill.get('eff_type')!=0 or skill.get('t_buffs') or not skill.get('s_buffs') or skill.get('strength') or skill.get('replace'):continue
            buffs=[rows['Buff'].get(id) for id in skill['s_buffs']]
            if any(not b or b.get('conds') or b.get('turn') or b.get('turn_count') or any(k.startswith('id') and k[2:].isdigit() for k in b) or b.get('timing')!=0 or b.get('chktgt')!=0 or b.get('chktiming')!=0 for b in buffs):continue
            identity=item['iname']+':'+str(i)
            bestowed[identity]={'artifact':item['iname'],'position':i,'ranks':ranks,'itemType':item.get('type'),'skill':skill,'buffs':buffs,'condition':condition,'name':english('SkillName',ids[0]),'description':english('SkillExpr',ids[0]),'itemName':artifact_names.get(item['iname'],{}).get('name','')}
    return {'equip':equip_conditions,'passive':passive_conditions,'examples':examples,'jobs':jobs,'units':units,'bestowed':bestowed}

payload['nativeItemAttributes']=native_item_attribute_index(rows,conditions,passive_rows,all_text if locale_provenance else {},artifact_names)
payload['formationEquipment']=equipment_index
# Keep the broader item editor records off the startup model. They are read
# on demand from the same decoded, manifest-pinned native Artifact table.
def native_artifact_editor_records(artifacts,equipment_index,stat_bounds,stat_names):
    records={}
    for id,meta in equipment_index.items():
        raw=artifacts.get(id)
        if not raw or raw.get('trust')==1:continue
        fields=[]
        for tier,values in enumerate(raw.get('status',[])):
            for key,value in values.items():
                zone=stat_bounds.get(('Artifact',('status','*',key)))
                if type(value) is not int or zone is None or not zone[0]<=value<=zone[1]:continue
                fields.append({'path':['status',tier,key],'name':f'Tier {tier+1} - {stat_names.get(key,key)}','before':value,'min':zone[0],'max':zone[1]})
        if not fields:continue
        links=sorted({'Skill:'+s for rank in range(1,7) for s in raw.get('skl'+str(rank),[]) if isinstance(s,str)})
        blocked=sorted(k for k in artifacts if k.startswith(id) and re.fullmatch(r'[1-9][0-9]*',k[len(id):]))
        records[id]={'table':'Artifact','id':id,'name':meta['name'],'raw':raw,'fields':fields,'links':links,'incomingCount':0,'incoming':[],'missing':[],
                     'eligibleUnits':sorted(meta['eligible']),'copySuffixBlocks':blocked}
    return records
artifact_editor_records=native_artifact_editor_records(rows['Artifact'],equipment_index,bounds,stats)
from copy import deepcopy
from wotv_native_ordinary_grants import native_ordinary_grant_index
def native_grant_record(t,k):
    return with_english_text(t,k,deepcopy(included[t+':'+k]) if t+':'+k in included else make_editable_record(t,k))
def with_english_text(t,k,record):
    if locale_provenance:
        for i,table in enumerate(localized.get(t,())):
            value=all_text.get(table,{}).get(k)
            if not is_english_text(value) or value==k:continue
            if not any(f.get('table')==table for f in record['fields']):
                record['fields'].append({'kind':'text','table':table,'path':['$text',table],'name':TEXT_LABELS[i],'before':value})
            if i==0:record['name']=value
    return record
for id,record in artifact_editor_records.items():with_english_text('Artifact',id,record)
artifact_grant_records=native_ordinary_grant_index(artifact_editor_records,rows,graph,passive_rows,native_grant_record)
print(len(artifact_grant_records),'unique lazy native equipment grant records')
from wotv_native_board_actions import native_board_action_index
board_actions,artifact_grant_records=native_board_action_index(rows,graph,native_grant_record,artifact_grant_records)
print(len(board_actions),'native player board ability sources;',len(artifact_grant_records),'shared lazy editor records')
payload['formationEquipmentProof']={'files':{eq_rel:eq_manifest,passive_rel:passive_manifest,
    'offline/extracted/masterparam/Artifact.json':manifest.get('offline/extracted/masterparam/Artifact.json'),
    'offline/extracted/masterparam/Job.json':manifest.get('offline/extracted/masterparam/Job.json'),
    'offline/content/names.json':manifest.get('offline/content/names.json')}}
if not equipment_index:raise ValueError('No verified formation equipment')
print(len(equipment_index),'read-only Launcher formation equipment rows')
if locale_provenance:payload['localeNote']='English names and descriptions are joined by exact record ID from the verified Launcher localization bundle. An absent string stays out.'
html=(project/'scripts/wotv-tactician-workbench.html').read_text(encoding='utf-8-sig')
script=(project/'scripts/wotv-tactician-workbench-client.js').read_text(encoding='utf-8-sig')
# Use the same pure parser and rounding as the Workshop calculator. This
# local bundle never uses the public Builder's unit/provider or storage.
def calculator_piece(file,start,end=None):
    source=(project/'worker'/file).read_text(encoding='utf-8-sig')
    first=source.index(start)
    stop=source.index(end,first+len(start)) if end else len(source)
    return source[first:stop].replace('export function ','function ').replace('export const ','const ').rstrip()
healing_core='\n'.join([
    calculator_piece('formation-damage-source.js','// Native WOTV-Game SkillParam.Deserialize','function damageUnitPortrait('),
    calculator_piece('battle-critical-math.js','const battleHealFloor'),
    calculator_piece('mastery-report.js','function sourceEffectFields(','const verifiedSterneActions='),
    calculator_piece('formation-damage-source.js','function workshopHealingAction(','function mapTripleReaperKoCt('),
    calculator_piece('damage-calc.js','export function forecastWorkshopHealing(','export function forecastCriticalChance(')
])
mirror_proof=calculator_piece('formation-workbench-provider.js','function workbenchMirrorOwner(','const privateLauncherModels=')
script=script.replace('/* Workbench mirror proof */',mirror_proof,1)
assert script.count("'use strict';")==1
script=script.replace("'use strict';","'use strict';\n// Workbench shared calculator core\n"+healing_core+'\n',1)
catalog=launcher_template_catalog(rows,all_text if locale_provenance else {})
payload['nativeBuffNames']={row[0]:row[1] for row in catalog['buffs'] if row[1]}
# Preserve exact child titles even when the source Skill isn't on a unit board.
def linked_skill_titles(catalog):
    buffs={x[0]:x[6] for x in catalog['buffs']}
    linked={row.get('id'+str(n)) for row in buffs.values() for n in range(1,9)}
    result={}
    for ident,name,expr,*_,raw in catalog['skills']:
        if not name or ident not in linked:continue
        keys=[bid for lane in ('s_buffs','t_buffs') for bid in raw.get(lane) or []]
        result[ident]={'name':name,'parts':[[buffs.get(key,{}).get(k) for k in ('type1','calc1','turn')] for key in keys]}
    return result
payload['linkedSkillTitles']=linked_skill_titles(catalog)
data=json.dumps(payload,ensure_ascii=True,separators=(',',':'))
asset=lambda v:json.dumps(v,ensure_ascii=True)
worker="""/* Generated local-only feature from the Tactician Launcher source folder. */
let workbenchRelationshipData;
function workbenchRelationshipPage(url,respond){
  const record=url.searchParams.get('record'),rawOffset=url.searchParams.get('offset')||'0';
  if(!/^(Unit|Job|UnitAbilityBoard|Skill|Buff|BuffCustomCondition|SkillExc|Artifact|UnitExStarSkillSet|UnitExStarSkill):[A-Za-z][A-Za-z0-9_-]{0,127}$/.test(record||'')||
      !/^[0-9]{1,6}$/.test(rawOffset))return new Response('Invalid record or offset',{status:400,headers:{'Cache-Control':'no-store'}});
  if(!workbenchRelationshipData){
    const graph=JSON.parse(RELATIONSHIPS);
    workbenchRelationshipData={graph,index:new Map(graph.rows.map(([type,id],i)=>[type+':'+id,i]))};
  }
  const {graph,index}=workbenchRelationshipData,n=index.get(record),offset=Number(rawOffset),size=18;
  const direction=url.searchParams.get('direction')==='outgoing'?'outgoing':'incoming';
  if(n===undefined)return new Response('No exact Launcher record',{status:404,headers:{'Cache-Control':'no-store'}});
  const references=graph[direction][n];
  const rows=references.slice(offset,offset+size).map(([other,role,paths])=>{
    const [table,id,name]=graph.rows[other];
    return {table,id,name,role:graph.roles[role],paths};
  });
  const [,id,name]=graph.rows[n];
  return respond('application/json',JSON.stringify({record,id,name,total:references.length,rows,next:offset+size<references.length?offset+size:null}));
}

let workbenchTemplateCatalog;
function readWorkbenchCatalog(){return workbenchTemplateCatalog??=JSON.parse(CATALOG);}
const workbenchEffectSearchFacts=new Map();
function workbenchNativeEffectSearchFacts(id,raw){
  if(workbenchEffectSearchFacts.has(id))return workbenchEffectSearchFacts.get(id);
  const names=[];
  for(const field of sourceEffectFields({data:raw})){
    const {type,calc,value,linkedId}=field, ailment=permanentAilments[type]?.[1]||(type===502?'Frostbite':'');
    const status=ailment||spellStatusNames[type];
    if(linkedId)continue;
    if(ailment&&[21,30].includes(calc)&&Number.isFinite(raw.rate)&&raw.rate>=0&&raw.rate<=100){
      names.push(ailment+' '+raw.rate+'% base chance');
    }else if(status&&calc===31)names.push('Removes '+status);
    else if(ailment&&calc===40)names.push('Nullifies '+ailment);
    else if(Number.isFinite(value)&&[1,2,3].includes(calc)){
      const label=spellEffectName(type,calc);
      if(label)names.push(label+' '+signedAmount(value)+
        (!archiveBraveFaithPoints(type,calc)&&([2,3].includes(calc)||spellPercent.has(type))?'%':''));
    }
  }
  const facts=[...new Set(names)].join(' / ');workbenchEffectSearchFacts.set(id,facts);return facts;
}
let workbenchGroupedCatalog;
function workbenchCatalogDisplayName(kind,row,index,trail=new Set()){
  const [id,name,, ,labels,,raw]=row;
  if(name)return name;
  if(kind==='Effect'){
    const names=[];
    for(const [i,f] of sourceEffectFields({data:raw}).entries()){
      const status=permanentAilments[f.type]?.[1]||spellStatusNames[f.type];
      const field=spellEffectName(f.type,f.calc);
      const operation=f.calc===31?(status||field)&&'Removes '+(status||field):
        f.calc===40&&status?'Nullifies '+status:
        [21,30].includes(f.calc)&&status?(permanentAilments[f.type]?'Inflicts ':'Grants ')+status:
        f.type===1&&[11,12].includes(f.calc)?'HP recovery':
        [2,3].includes(f.type)&&[10,11].includes(f.calc)?(f.type===3?'AP':'TP')+' recovery':
        f.type===3&&f.calc===20?'AP reduction':field;
      if(operation)names.push(operation);
    }
    const owner=(row[3]||[]).map(([i])=>index.skills[i]).find(x=>x?.[1]);
    return [...new Set(names)].join(' / ')||labels||(owner?'Effect of '+owner[1]:'Effect '+id);
  }
  if(trail.has(id))return id;
  const names=[];
  const damage=abilityDamageModifier(raw);
  if(damage!==null)names.push((spellAttackNames[raw.atk_det]||'Ability')+' damage');
  for(const bid of [...(raw.s_buffs||[]),...(raw.t_buffs||[])]){
    const b=index.buffById.get(bid);
    if(b){const n=workbenchCatalogDisplayName('Effect',b,index,new Set([...trail,id]));if(n!==bid)names.push(n);}
  }
  if(!names.length&&raw.replace?.length)names.push('Ability upgrade');
  return [...new Set(names)].slice(0,3).join(' / ')||id;
}
function getWorkbenchGroupedCatalog(){
  if(workbenchGroupedCatalog)return workbenchGroupedCatalog;
  const catalog=readWorkbenchCatalog();
  const index={buffById:new Map(catalog.buffs.map(row=>[row[0],row])),skillById:new Map(catalog.skills.map(row=>[row[0],row])),skills:catalog.skills};
  const groups=[],byID=new Map();
  const normalize=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim();
  for(const [kind,source,shape] of [['Ability',catalog.skills,catalog.skillGroups],['Effect',catalog.buffs,catalog.buffGroups]]){
    for(const [primary,ids] of shape){
      const row=source[primary],name=workbenchCatalogDisplayName(kind,row,index);
      const entries=ids.map(i=>source[i]);
      const names=[...new Set([name,...entries.map(x=>x[1]).filter(Boolean)].map(normalize))];
      const directHays=entries.map(x=>normalize([kind,x[0],workbenchCatalogDisplayName(kind,x,index),x[1],x[2],x[4],
        kind==='Effect'?workbenchNativeEffectSearchFacts(x[0],x[6]):''].join(' ')));
      const hays=entries.map((x,i)=>directHays[i]+(kind==='Effect'?' '+normalize((x[3]||[]).map(([n])=>catalog.skills[n].slice(0,3).join(' ')).join(' ')):''));
      const group={kind,row,name,entries,hays,names,directHays};
      for(const x of entries){const id=x[0].toUpperCase(),list=byID.get(id)||[];list.push(group);byID.set(id,list);}
      groups.push(group);
    }
  }
  groups.sort((a,b)=>a.name.localeCompare(b.name,'en')||a.row[0].localeCompare(b.row[0]));
  return workbenchGroupedCatalog={groups,byID,index,normalize,records:catalog.skills.length+catalog.buffs.length};
}
const workbenchStatFamilies=[
 ['accuracy',155,'Accuracy'],['evasion',156,'Evasion Rate'],['critical hit',158,'Critical Hit Rate'],
 ['critical evasion',159,'Critical Evasion Rate'],['healing power',347,'Healing Power'],
 ['def piercing',314,'DEF Piercing Rate'],['unit attack res',310,'Unit Attack Res'],['area attack res',311,'Area Attack Res']
];
const workbenchStatGroups=new Map();
function workbenchStatBrowse(c,spec){
  if(workbenchStatGroups.has(spec[0]))return workbenchStatGroups.get(spec[0]);
  const [term,type,name]=spec, buckets=new Map(), groupInfo=new Map();
  for(const g of c.groups){
    if(g.kind!=='Effect')continue;
    const [, , , , , ,raw]=g.row, fields=sourceEffectFields({data:raw});
    const matching=fields.filter(f=>f.type===type&&f.calc===1&&!f.linkedId&&Number.isFinite(f.value));
    if(!matching.length)continue;
    const sign=matching.every(f=>f.value>0)?'up':matching.every(f=>f.value<0)?'down':'other';
    const mixed=matching.length!==fields.length?'mixed':'only',bucket=term+':'+sign+':'+mixed;
    const label=name+(sign==='up'?' Up':sign==='down'?' Down':' · other values')+(mixed==='mixed'?' + other effects':'');
    if(!buckets.has(bucket))buckets.set(bucket,{id:bucket,kind:'Mechanic',name:label,sign,entries:[],sourceCount:0});
    const family=buckets.get(bucket);
    const technical=g.entries.every(row=>/^BUFF_BTL_/.test(row[0])||(row[3]?.length&&row[3].every(([i])=>/^SK_BTL_/.test(c.index.skills[i][0])||/quest.balancing skill/i.test(c.index.skills[i][2]))));
    family.entries.push({g,technical,values:matching.map(f=>f.value),turns:raw.turn??null,conditional:Boolean(raw.conds?.length||raw.continues?.length||raw.chktgt||raw.chktiming>1||matching.some(f=>f.tags?.length)||readWorkbenchCatalog().conditions[g.row[0]]),timing:raw.timing??null});
    family.sourceCount+=g.entries.length;
  }
  for(const family of buckets.values()){
    // Put ordinary records first; magnitude is meaningful within a direction,
    // but doesn't make a conditional or short-lived variant universally better.
    family.entries.sort((a,b)=>Number(a.technical)-Number(b.technical)||Number(a.conditional)-Number(b.conditional)||
      Math.max(...b.values.map(Math.abs))-Math.max(...a.values.map(Math.abs))||
      a.g.name.localeCompare(b.g.name,'en'));
  }
  const list=[...buckets.values()];workbenchStatGroups.set(term,list);return list;
}
// Native type and calc must belong to one Buff lane, not two unrelated slots.
function workbenchNativeTypeFilter(query){
  let type=null,calc=null;
  const pair=query.match(/^\\s*(\\d{1,4})\\s*\\/\\s*(\\d{1,4})\\s*$/);
  const text=pair?'':query.replace(/\\b(type|calc(?:ulation)?)\\s*[:=]?\\s*(\\d{1,4})\\b/gi,(all,key,n)=>{
    if(key.toLowerCase()==='type')type=Number(n);else calc=Number(n);
    return '';
  }).trim();
  if(pair){type=Number(pair[1]);calc=Number(pair[2]);}
  const active=type!==null||calc!==null;
  return {text,active,label:[type===null?'':'type '+type,calc===null?'':'calc '+calc].filter(Boolean).join(' / '),
    matches:raw=>!active||Array.from({length:8},(_,i)=>i+1).some(i=>
      Number.isInteger(raw?.['type'+i])&&(type===null||raw['type'+i]===type)&&(calc===null||raw['calc'+i]===calc))};
}
function searchWorkbenchGroupedCatalog(url,respond){
  const c=getWorkbenchGroupedCatalog(),query=(url.searchParams.get('q')||'').trim(), offset=Number(url.searchParams.get('offset')||0);
  const requested=url.searchParams.get('record');
  const familyID=url.searchParams.get('family'),kind=url.searchParams.get('kind')||'',sort=url.searchParams.get('sort')||'relevance';
  if(query.length>120||!Number.isSafeInteger(offset)||offset<0||offset>100000||(requested?.length||0)>123)
    return new Response('Invalid local catalog query.',{status:400});
  const render=(g,active=g.row)=>{
    const [id,n,text,parents,labels,,raw]=active;
    const owner=g.kind==='Effect'&&parents?.length?readWorkbenchCatalog().skills[parents[0][0]]:null;
    const effectRows=g.kind==='Ability'?[['Self',raw.s_buffs],['Target',raw.t_buffs]].flatMap(([lane,ids])=>(ids||[]).map(id=>{
      const b=c.index.buffById.get(id);
      return {id,lane,name:b?workbenchCatalogDisplayName('Effect',b,c.index):id,raw:b?.[6],summary:b&&workbenchNativeEffectSearchFacts(id,b[6])};
    })):[];
    return {id,kind:g.kind,name:workbenchCatalogDisplayName(g.kind,active,c.index),text:text.slice(0,600),labels,raw,owner:owner?.slice(0,3),
      representative:g.row[0],groupSize:g.entries.length,localized:Boolean(n),effects:effectRows,
      facts:g.kind==='Effect'?workbenchNativeEffectSearchFacts(id,raw):''};
  };
  if(requested){
    const g=c.byID.get(requested.toUpperCase())?.find(x=>!url.searchParams.get('kind')||x.kind===url.searchParams.get('kind')),active=g?.entries.find(x=>x[0].toUpperCase()===requested.toUpperCase());
    if(!active)return new Response('Launcher record not found.',{status:404});
    return respond('application/json',JSON.stringify({...render(g,active),variants:g.entries.map(x=>[x[0],x[1]])}));
  }
  if(!['','Ability','Effect'].includes(kind)||!['az','relevance'].includes(sort))return new Response('Invalid catalog filter.',{status:400});
  const native=workbenchNativeTypeFilter(query);
  const exact=c.byID.get(query.toUpperCase()),phrase=c.normalize(native.text),words=[...new Set(phrase.split(' ').filter(Boolean))];
  const familySpec=workbenchStatFamilies.find(([term])=>familyID?familyID.startsWith(term+':'):
    [term,term+' rate',term+' up',term+' down',term+' rate up',term+' rate down'].includes(phrase));
  if(familyID){
    const hit=familySpec&&workbenchStatBrowse(c,familySpec).find(f=>f.id===familyID);
    if(!hit)return new Response('Mechanic family not found.',{status:404});
    const size=18,rows=hit.entries.slice(offset,offset+size).map(({g,values,turns,conditional,timing,technical})=>({
      id:g.row[0],kind:g.kind,name:g.name,groupSize:g.entries.length,values,turns,conditional,timing,technical
    }));
    return respond('application/json',JSON.stringify({id:hit.id,name:hit.name,total:hit.entries.length,sourceTotal:hit.sourceCount,rows,next:offset+size<hit.entries.length?offset+size:null}));
  }
  if(familySpec&&!exact&&!native.active&&kind!=='Ability'){
    const direction=phrase.endsWith(' up')?'up':phrase.endsWith(' down')?'down':'';
    const families=workbenchStatBrowse(c,familySpec).filter(f=>!direction||f.sign===direction);
    const rows=families.map(f=>({id:f.id,kind:f.kind,name:f.name,groupSize:f.entries.length,sourceCount:f.sourceCount}));
    return respond('application/json',JSON.stringify({total:rows.length,sourceTotal:families.reduce((n,f)=>n+f.sourceCount,0),rows,next:null}));
  }
  const match=txt=>words.every(word=>txt.includes(word));
  const byEntry=(g,x,i)=>(!native.active||g.kind==='Effect'&&native.matches(x[6]))&&(!words.length||match(g.hays[i]));
  const groups=(exact||c.groups).filter(g=>(!kind||g.kind===kind)&&
    (exact||g.entries.some((x,i)=>byEntry(g,x,i))));
  if(sort==='relevance'&&!exact){
    const rank=g=>!words.length?(g.row[1]?0:1):
      g.names.includes(phrase)?0:g.names.some(n=>n.startsWith(phrase))?1:g.names.some(match)?2:g.directHays.some(match)?3:4;
    const ranks=new Map(groups.map(g=>[g,rank(g)]));
    groups.sort((a,b)=>ranks.get(a)-ranks.get(b));
  }
  const take=18, rows=groups.slice(offset,offset+take).map(g=>{
    const id=exact?g.entries.find(x=>x[0].toUpperCase()===query.toUpperCase())[0]:g.row[0];
    const matched=!exact&&(words.length||native.active)?g.entries.find((x,i)=>byEntry(g,x,i)):null;
    return {id,representative:g.row[0],name:g.name,kind:g.kind,groupSize:g.entries.length,matched:matched?.[0]||null};
  });
  return respond('application/json',JSON.stringify({total:groups.length,sourceTotal:c.records,rows,next:offset+take<groups.length?offset+take:null}));
}
let workbenchEffectTypes;
function workbenchNativeEffectTypes(){
  if(workbenchEffectTypes)return workbenchEffectTypes;
  const byType=new Map();
  for(const [id,,,,,,raw] of readWorkbenchCatalog().buffs){
    const seen=new Set();
    for(const field of sourceEffectFields({data:raw})){
      const {type,calc}=field;
      if(!Number.isInteger(type))continue;
      const row=byType.get(type)||{type,total:0,calcs:new Set(),labels:new Set()};
      if(!seen.has(type)){row.total++;seen.add(type);}
      if(Number.isInteger(calc))row.calcs.add(calc);
      const label=permanentAilments[type]?.[1]||spellStatusNames[type]||spellEffectName(type,calc);
      if(label)row.labels.add(label);
      byType.set(type,row);
    }
  }
  workbenchEffectTypes=[...byType.values()].map(({type,total,calcs,labels})=>({
    type,total,calcs:[...calcs].sort((a,b)=>a-b),
    label:labels.size?[...labels].sort().join(' / '):'Native type '+type
  })).sort((a,b)=>Number(a.label.startsWith('Native type '))-Number(b.label.startsWith('Native type '))||
    a.label.localeCompare(b.label,'en',{numeric:true})||a.type-b.type);
  return workbenchEffectTypes;
}
function workbenchExperimentalEffect(url,respond,rootId){
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(rootId)||url.searchParams.getAll('experiment').length!==1)
    return new Response('Invalid Launcher Buff ID',{status:400});
  const {index}=getWorkbenchGroupedCatalog(),catalog=readWorkbenchCatalog();
  const graph=new Map(),missing=[];
  const locate=(table,id)=>table==='Buff'?index.buffById.get(id)?.[6]:
    table==='Skill'?index.skillById.get(id)?.[6]:
    table==='SkillExc'?catalog.distance[id]:
    table==='BuffCustomCondition'?catalog.conditions[id]:undefined;
  const supported=['Buff','Skill','SkillExc'];
  function visit(table,id){
    const key=table+':'+id;
    if(graph.has(key))return key;
    if(graph.size>=64){missing.push('Dependency graph exceeds this local draft limit.');return null;}
    const raw=locate(table,id);
    if(!raw){missing.push(key);return null;}
    const node={table,id,raw,edges:[]};graph.set(key,node);
    const add=(path,target,value)=>{
      const dst=visit(target,value);
      if(dst)node.edges.push({path,to:dst});
    };
    if(table==='Buff'){
      if(locate('BuffCustomCondition',id))visit('BuffCustomCondition',id);
      for(let i=1;i<=8;i++){
        const field='id'+i,value=raw[field];
        if(typeof value!=='string'||!value)continue;
        const targets=supported.filter(t=>locate(t,value));
        if(targets.length===1)add([field],targets[0],value);
        else missing.push(key+' '+field+': '+value+(targets.length?' (more than one record type)':' (no linked record in the snapshot)'));
      }
    }
    if(table==='Skill'){
      for(const lane of ['s_buffs','t_buffs'])for(const [i,bid] of (raw[lane]||[]).entries())add([lane,i],'Buff',bid);
      for(const [i,edge] of (raw.replace||[]).entries())for(const field of ['skill_base','skill_after'])
        if(edge[field])add(['replace',i,field],'Skill',edge[field]);
      for(const [i,form] of (raw.strength||[]).entries())if(form.exc)add(['strength',i,'exc'],'SkillExc',form.exc);
    }
    if(table==='SkillExc'){
      for(const [i,target] of (raw.targetBuff||[]).entries())if(target.iname)add(['targetBuff',i,'iname'],'Buff',target.iname);
      for(const [i,skill] of (raw.serialSkill||[]).entries())if(skill)add(['serialSkill',i],'Skill',skill);
      if(raw.add_skill)add(['add_skill'],'Skill',raw.add_skill);
    }
    return key;
  }
  const row=index.buffById.get(rootId);
  if(!row)return new Response('Launcher Buff not found',{status:404});
  visit('Buff',rootId);
  const first=row[3][0],origin=first&&catalog.skills[first[0]];
  const parents=catalog.buffs.filter(b=>Array.from({length:8},(_,i)=>b[6]['id'+(i+1)]).includes(rootId))
    .slice(0,18).map(b=>{
      const p=b[3][0],skill=p&&catalog.skills[p[0]];
      return {id:b[0],name:b[1]||b[4]||skill?.[1]||b[0],text:skill?.[2]||''};
    });
  const name=row[1]||row[4]||origin?.[1]||rootId;
  return respond('application/json',JSON.stringify({revision:url.searchParams.get('revision'),root:'Buff:'+rootId,name,text:row[2]||origin?.[2]||'',parents,nodes:[...graph.values()],missing:[...new Set(missing)]}));
}
function searchWorkbenchTemplateCatalog(url,respond){
  const experimental=url.searchParams.get('experiment');
  if(experimental!==null)return workbenchExperimentalEffect(url,respond,experimental);
  if(url.searchParams.get('facets')==='type')
    return respond('application/json',JSON.stringify({types:workbenchNativeEffectTypes()}));
  if(url.searchParams.get('catalog')==='1')return searchWorkbenchGroupedCatalog(url,respond);
  const effectID=url.searchParams.get('uses');
  if(effectID!==null){
    const offset=Number(url.searchParams.get('offset')||0),limit=18;
    if(!effectID||effectID.length>123||!Number.isSafeInteger(offset)||offset<0||offset>100000)
      return new Response('Invalid effect reference query.',{status:400});
    const catalog=readWorkbenchCatalog();
    const effect=catalog.buffs.find(row=>row[0]===effectID);
    if(!effect)return new Response('Launcher effect not found.',{status:404});
    const refs=effect[3],rows=refs.slice(offset,offset+limit).map(([i,mask])=>{
      const [id,name,description,,,,skill]=catalog.skills[i];
      const fields=['slot','type','count','cost_ap','cost_mp','range_l','range_h','range_s','eff_s'];
      return {id,name,description:description.slice(0,1000),mask,
        fields:Object.fromEntries(fields.filter(k=>Object.hasOwn(skill,k)).map(k=>[k,skill[k]]))};
    });
    return respond('application/json',JSON.stringify({scope:'direct-skill-buff-links',id:effectID,total:refs.length,rows,
      next:offset+limit<refs.length?offset+limit:null}));
  }
  const query=(url.searchParams.get('q')||'').trim(),lane=url.searchParams.get('lane');
  const offset=Number(url.searchParams.get('offset')||0);
  if(!['s_buffs','t_buffs','replace'].includes(lane)||query.length>120||!Number.isSafeInteger(offset)||offset<0||offset>100000)
    return new Response('Invalid local catalog query.',{status:400});
  const normalize=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim();
  const native=workbenchNativeTypeFilter(query);
  const terms=[...new Set(normalize(native.text).split(' ').filter(Boolean))];
  if(!terms.length&&!native.active&&url.searchParams.get('browse')!=='1')return respond('application/json',JSON.stringify({total:0,rows:[],next:null}));
  const index=readWorkbenchCatalog();
  const result=[],isAbility=lane==='replace',role=lane==='s_buffs'?1:2;
  const phrase=normalize(native.text);
  const followIntent=/\bfollow up\b/.test(phrase)&&/\b(counter|seal|seals|prevent|prevention|remove|removes|removal|dispel|grant|grants)\b/.test(phrase);
  const wanted=!followIntent?null:/\b(seal|seals|prevent|prevention)\b/.test(phrase)?['seal']:
    /\b(remove|removes|removal|dispel)\b/.test(phrase)?['remove']:
    /\b(grant|grants)\b/.test(phrase)?['grant']:['seal','remove'];

  const receiverID=url.searchParams.get('receiver');
  const receiver=receiverID&&!isAbility?index.skills.find(row=>row[0]===receiverID)?.[6]:null;
  if(receiverID&&!receiver)return new Response('Invalid receiving ability.',{status:400});
  const eligibility=url.searchParams.get('eligible');
  if(eligibility!==null&&(!receiver||eligibility.length>32000))return new Response('Invalid effect eligibility query.',{status:400});
  const eligible=eligibility===null?null:new Set(eligibility.split(',').filter(Boolean));
  const allRecords=isAbility?index.skills:index.buffs;
  const records=eligible?allRecords.filter(row=>eligible.has(row[0])):allRecords;
  const exact=terms.length?allRecords.find(row=>row[0].toUpperCase()===query.toUpperCase()):null;
  for(const [id,name,text,parents,labels,ops,raw] of exact?(eligible&&!eligible.has(exact[0])?[]:[exact]):records){
    if(native.active&&(isAbility||!native.matches(raw)))continue;
    if(wanted&&!isAbility&&!wanted.some(op=>ops.includes(op)))continue;
    const contextual=(!isAbility&&terms.length&&!exact)?workbenchNativeEffectSearchFacts(id,raw):'';
    const identity=normalize(id+' '+name+' '+(labels||'')+' '+contextual), own=identity+' '+normalize(text), direct=(wanted&&!isAbility)||terms.every(s=>own.includes(s));
    let owner=null,priority=0;
    if(!isAbility){
      for(const [i,mask] of parents){
        const s=index.skills[i];
        if(receiver&&(!(mask&role)||s[6].slot!==receiver.slot||s[6].type!==receiver.type))continue;
        if(direct||terms.every(t=>(own+' '+normalize(s.join(' '))).includes(t))){
          if(!owner||(!(priority&role)&&(mask&role))){owner=s;priority=mask;}
          if(priority&role)break;
        }
      }
    }
    if((receiver||!direct)&&!owner)continue;
    const exactOwner=!isAbility&&terms.length&&parents.find(([i,mask])=>{
      const skill=index.skills[i];
      return skill[1]&&skill[1].toLowerCase()===query.trim().toLowerCase()&&(!receiver||((mask&role)&&skill[6].slot===receiver.slot&&skill[6].type===receiver.type));
    });
    if(exactOwner){owner=index.skills[exactOwner[0]];priority=exactOwner[1];}
    const rank=(exactOwner?-2:direct?(terms.every(t=>identity.includes(t))?0:2):4)+(!isAbility&&!(priority&role)?1:0);
    result.push({rank,id,name,labels:labels||'',text:text.slice(0,430),raw,owner:owner?[owner[0],owner[1],owner[2].slice(0,430),priority]:null,links:parents?.length||0,match:direct?'record':'linked-ability'});
  }
  result.sort((a,b)=>a.rank-b.rank||(a.name||a.id).localeCompare(b.name||b.id,'en')||a.id.localeCompare(b.id));
  const limit=18;
  const page=result.slice(offset,offset+limit).map(r=>native.active?{...r,nativeType:native.label}:r);
  return respond('application/json',JSON.stringify({total:result.length,rows:page,
    next:offset+limit<result.length?offset+limit:null}));
}

let workbenchLauncherAbilityModel,workbenchLauncherAbilityPayload;
function readWorkbenchAbilityPayload(){return workbenchLauncherAbilityPayload??=JSON.parse(DATA);}
function workbenchLauncherAbilityDetail(model,id){
  if(!workbenchLauncherAbilityModel||workbenchLauncherAbilityModel.revision!==model.revision){
    const skills=Object.create(null),effects=Object.create(null),catalog=readWorkbenchCatalog();
    // The existing renderer follows native links outside the editable roster as read-only.
    for(const [id,name,description,,,,raw] of catalog.skills)
      skills[id]={id,name,description,data:raw,effectIds:{self:raw.s_buffs||[],target:raw.t_buffs||[]}};
    for(const [id,name,description,,,,raw] of catalog.buffs){
      const condition=catalog.conditions[id];
      effects[id]={id,name,description,data:raw,...(condition?{conditions:condition}:{})};
    }
    workbenchLauncherAbilityModel={revision:model.revision,skills,effects,links:{launcherOnly:true,distance:catalog.distance}};

  }
  const {skills,effects,links}=workbenchLauncherAbilityModel,ability=skills[id];
  if(!ability)return null;
  const d=ability.data;
  let archiveValues=archiveAbilityValues(ability,skills,effects,links,id.startsWith('SK_MA_'));
  // KO packets with zero flat recovery take their amount from the ability's
  // strength curve. Reuse the normal parent renderer rather than labeling the
  // packet as zero recovery or treating the native effect as unknown.
  if(archiveValues.some(x=>x.kind==='unresolved')&&d.eff_type===10&&d.target===0&&d.strength?.length===1){
    const [curve]=d.strength;
    const childEffects=[...new Set([...ability.effectIds.self,...ability.effectIds.target])];
    const packets=childEffects.flatMap(b=>sourceEffectFields(effects[b]));
    const supported=new Set(['1:11','1:12','2:10','3:10','4:10']);
    if(curve.type===101&&curve.formula===40&&curve.dst===7&&curve.calc===0&&
       childEffects.length>0&&childEffects.every(b=>effects[b])&&packets.length&&
       packets.every(p=>p.value===0&&!p.linkedId&&p.conditions.length===1&&p.conditions[0]===24&&!p.tags.length&&supported.has(p.type+':'+p.calc))){
      const candidates=[];
      for(const parent of Object.values(skills)){
        const wrappers=[...new Set([...parent.effectIds.self,...parent.effectIds.target])]
          .flatMap(b=>sourceEffectFields(effects[b])).filter(p=>p.type===516&&p.calc===30&&p.linkedId);
        if(wrappers.length!==1||wrappers[0].linkedId!==id)continue;
        const bits=archiveAbilityValues(parent,skills,effects,links,parent.id.startsWith('SK_MA_'))
          .filter(row=>row.kind==='healing'&&row.scope==='On enemy KO · Self'&&/ per KO/.test(row.value));
        if(bits.length)candidates.push(bits);
      }
      if(candidates.length&&candidates.every(bits=>JSON.stringify(bits)===JSON.stringify(candidates[0])))
        archiveValues=[...archiveValues.filter(x=>x.kind!=='unresolved'),...candidates[0]];
    }
  }
  const tags=archiveAbilityEffectsBlock({abilityId:id,archiveValues},'Launcher source');
  return {effects:tags,aim:workbenchAbilityAim(d,ability.description)};
}
const workbenchGeometryFields=new Set(['target','range_s','range_l','range_m','range_h','range_w','eff_s','eff_l','eff_h','eff_w']);
function workbenchAbilityAim(d,description){
  let aim='';
  if([0,1].includes(d.type)&&(Number.isInteger(d.range_l)||d.range_s!==undefined||d.eff_s!==undefined||d.selfsel===1||d.target===0)){
    const flight=abilityTrajectoryData(d),range=d.range_l??0,area=d.eff_l??0;
    // Same aim/area distinction as map-turn-actions: rangeGeometry, directionFor,
    // inEffectArea and directionalLine. Never turn unknown codes into single tiles.
    const cast=d.range_s??0,effect=d.eff_s??0,minimumRange=d.range_m??0,width=d.range_w??1;
    const casterCenter=range===0&&(d.target===0||d.selfsel===1||area>0||/within (?:the )?area around (?:self|the caster)/i.test(description));
    const through=d.line===1&&d.pierce===1&&!area&&[0,1].includes(cast)&&!d.range_w;
    const directional=[10,11,13,14].includes(cast);
    const rangeShape=through&&cast===1?'rays':({0:'plus',1:'diamond',2:'square-cast-strip',10:'line',11:'two-wing',13:'fan',14:'directional-t'})[cast];
    // Area code 0 is Plus in native MasterParam data. Do not inherit a line,
    // diamond or square cast shape as the area shape.
    const directionalImpact=directional&&!area&&[2,3].includes(d.eff_type)&&[11,12].includes(d.target)&&!d.eff_dst&&d.selfsel!==1&&!d.move?.ismov&&!d.kback&&!(d.selectable_target_num>1);
    const areaShape=through?'line':area?({0:'plus',1:'diamond',2:'square',3:'sideways',5:'x',6:'box-diagonal-tips'})[effect]:directionalImpact?rangeShape:'single';
    const invalidDirection=directional&&(!range||
      (cast===10?![0,1,2,3].includes(width):minimumRange||d.line||d.pierce||
        (cast===14?range!==3||width!==2:width>1)));
    const unsupported=!rangeShape||!areaShape||(area>0&&![0,1,2,3,5,6].includes(effect))||
      ![minimumRange,range,area].every(v=>Number.isSafeInteger(v)&&v>=0)||minimumRange>range||
      range+area>18||invalidDirection||effect===6&&area>0&&area!==2||
      effect===3&&area>0&&(!range||![undefined,1,2].includes(d.eff_w))||
      !directional&&width>1;
    if(unsupported){
      // Non-local scope is not a finite radius. Display only the verified local footprint.
      if(cast===100||effect===100||effect===90){
        const scope=cast===100?'Map-wide cast':effect===100?'Map-wide effect':'Area code 90';
        const footprint=effect===90?'No verified footprint':effect===100?'Map-wide':
          area&&[0,1].includes(effect)?(effect===1?'Diamond':'Plus')+' radius '+area:'No recorded area radius';
        const fields=[['Cast pattern',cast===100?'Map-wide':'No recorded distance'],['Area pattern',footprint]];
        for(const [name,value] of [['Range Height',d.range_h],['Area Height',d.eff_h],['Recipient code',d.target]])
          if(Number.isSafeInteger(value))fields.push([name,value]);
        return '<div class="attack-aim" data-scope-diagram="'+(cast===100?'cast':effect===100?'effect':'unknown')+'"><h4>Targeting</h4>'+
          '<div class="bar"><strong>'+scope+'</strong> &#8594; <span>'+footprint+'</span></div>'+profileFields(fields)+
          '<p class="sub">No verified tile diagram for this pattern and radius.</p></div>';
      }
      const fields=[['Cast pattern',rangeShape||'Native code '+cast],['Maximum cast range',range+' tiles'],
        ['Minimum cast range',minimumRange+' tiles'],['Area pattern','Native code '+effect],['Area radius',area+' tiles']];
      for(const [name,value] of [['Range Height',d.range_h],['Area Height',d.eff_h],['Cast width',d.range_w],['Area width',d.eff_w]])
        if(Number.isInteger(value))fields.push([name,value]);
      return '<div class="attack-aim"><h4>Targeting</h4>'+profileFields(fields)+
        '<p class="sub">No verified tile diagram for this pattern and radius.</p></div>';
    }
    const details={...flight,rangeShape,range,minimumRange,rangeWidth:width,areaWidth:d.eff_w,
      rangeLabel:rangeShape==='plus'?'four-direction aim':undefined,areaShape,area,rangeHeight:d.range_h,
      areaHeight:d.eff_h,extent:Math.max(6,range+area),excludeSelf:cast===14,
      targets:d.selectable_target_num>1?d.selectable_target_num:undefined};
    const targeting=range>0||casterCenter?abilityTargeting(details):'';
    // Cast shape 2 and effect shape 2 are separate Map Browser rules.
    // An effect square includes corners even when the caster is the center.
    if(targeting&&casterCenter&&range===0&&d.eff_s===2&&area>0&&d.target===10&&d.selfsel===1){
      const fields=[['Range','Self (caster-centered)'],['Target Area','Allies around the caster'],
        ['Area size',area+' '+(area===1?'tile':'tiles')+' from the center'],
        ['Area pattern','Square'],
        ...(Number.isInteger(d.eff_h)?[['Area Height',d.eff_h]]:[])];
      aim='<div class="attack-aim"><h4>Targeting</h4>'+profileFields(fields)+
        abilityTargeting(details,[],false)+'</div>';
    }else if(targeting&&casterCenter&&!range&&!area&&d.target===0){
      aim='<div class="attack-aim"><h4>Targeting</h4>'+profileFields([['Range','Self'],['Target Area','Caster only']])+abilityTargeting(details,[],false)+'</div>';
    }else if(targeting)aim='<div class="attack-aim"><h4>Targeting</h4>'+targeting+'</div>';
    else {
      const nearby=range===0&&area>0&&d.target===10&&d.selfsel===1;
      if(nearby){
        const cost=[['AP Cost',d.cost_ap],['TP Cost',d.cost_mp],['Uses',d.count]].filter(([,v])=>Number.isFinite(v));
        const fields=[['Range','Self (caster-centered)'],['Target Area','Allies around the caster'],
          ['Area size',area+' '+(area===1?'tile':'tiles')+' from the center'],
          ...(Number.isInteger(d.eff_h)?[['Area Height',d.eff_h]]:[])];
        aim='<div class="vc-action-targeting"><h4>Targeting</h4><div class="vc-action-targeting-fallback">'+
          profileFields([...fields,['Area pattern',Number.isInteger(d.eff_s)?'Native code '+d.eff_s:'Not recorded']])+
          '<p class="sub">The caster anchor, ally recipient and saved area tuple are shown. No verified tile diagram for this pattern and radius.</p>'+
          (cost.length?attackCostPanel(cost):'')+'</div></div>';
      }else aim=cardActionTargeting(d,{strict:true,description:description});
    }
  }
  if(!aim){
    const fields=[['Cast range',Number.isSafeInteger(d.range_l)?d.range_l+' tiles':'Not recorded'],
      ['Effect radius',Number.isSafeInteger(d.eff_l)?d.eff_l+' tiles':'Not recorded']];
    if(Number.isSafeInteger(d.target))fields.push(['Recipient code',d.target]);
    return '<div class="attack-aim" data-targeting-summary="true"><h4>Targeting</h4>'+profileFields(fields)+
      '<p class="sub">This record has no drawable tile footprint.</p></div>';
  }
  return aim;
}
let workbenchArtifactEditorIndex;
let workbenchArtifactGrantRecords;
function readWorkbenchArtifactGrantRecords(){return workbenchArtifactGrantRecords??=JSON.parse(ARTIFACT_GRANT_RECORDS);}
let workbenchArtifactAppearanceIndex;
function workbenchOrdinaryArtifactRecord(id){
  workbenchArtifactEditorIndex??=JSON.parse(ARTIFACT_RECORDS);
  if(!Object.hasOwn(workbenchArtifactEditorIndex,id))return null;
  const record=workbenchArtifactEditorIndex[id],group=raw=>JSON.stringify([raw.type,raw.cat]);
  if(!workbenchArtifactAppearanceIndex){workbenchArtifactAppearanceIndex=new Map();for(const entry of Object.values(workbenchArtifactEditorIndex)){
    const key=group(entry.raw),assets=workbenchArtifactAppearanceIndex.get(key)||new Map();
    if(typeof entry.raw.asset==='string'&&!assets.has(entry.raw.asset))assets.set(entry.raw.asset,{source:entry.id,value:JSON.stringify({asset:entry.raw.asset}),label:entry.name+' ('+entry.raw.asset+')'});
    workbenchArtifactAppearanceIndex.set(key,assets);
  }}
  const choices=[...(workbenchArtifactAppearanceIndex.get(group(record.raw))||new Map()).values()];
  workbenchArtifactGrantRecords=readWorkbenchArtifactGrantRecords();
  const grantRecords=Object.fromEntries((record.grantRecords||[]).map(key=>[key,workbenchArtifactGrantRecords[key]]));
  const fields=choices.length>1?[...record.fields,{path:['$artifactAsset'],name:'Native appearance',kind:'preset',before:JSON.stringify({asset:record.raw.asset}),choices}]:record.fields;
  return {...record,fields,grantRecords};
}
let workbenchBoardActions;
function readWorkbenchBoardActions(){return workbenchBoardActions??=JSON.parse(BOARD_ACTIONS);}
function boardSourceProof(model,unitId,id){
  const u=model.units.find(x=>x.id===unitId),board=model.records['UnitAbilityBoard:'+unitId]?.raw;
  if(!u||!board)return null;
  workbenchBoardActions=readWorkbenchBoardActions();
  const proof=workbenchBoardActions[id];
  if(!proof||proof.carrier||proof.missing?.length||u.records.includes('Skill:'+id))return null;
  return board.panels.some(p=>{
    const raw=model.records['Skill:'+p.value]?.raw;
    return p.panel_effect_type===1&&raw?.slot===proof.slot&&raw?.type===proof.type;
  })?proof:null;
}
function boardSourceGroups(raw,text,buffs){
  const s=String(text||'').replace(/\\s+/g,' ').toLowerCase();
  const ally=/\\b(?:allies|ally|party members)\\b/,status=/\\b(?:poison|blind|sleep|silence|petrify|toad|immobilize|disable|berserk|stop|charm|confusion)\\b/;
  const clauses=s.split(/\\s+&\\s+|;\\s*|\\.\\s+/),groups=[];
  if(clauses.some(x=>/\\b(?:removes?|cleanses?)\\b/.test(x)&&status.test(x)&&/\\bfrom (?:an |the )?(?:allies|ally|party members)\\b/.test(x)))groups.push('cleanse');
  if(clauses.some(x=>ally.test(x)&&!/\\benemy|enemies\\b/.test(x)&&/\\b(?:raises?|bestows?|nullifies?)\\b/.test(x)&&
      /\\b(?:def(?:\\/spr)?|spr|evasion rate|barrier|protect|shell|damage reduction|physical dmg|magic dmg|attack res|slash\\/strike res|slash res|strike res|missile res|pierce res|(?:immobilize|disable|berserk)(?:\\/\\w+)+)\\b/.test(x)))groups.push('protect');
  if(clauses.some(x=>/\\b(?:halves?|decreases?|lowers?|reduces?)\\b[^.;]{0,64}\\bct\\b/.test(x)&&raw.target===12))groups.push('control');
  if(clauses.some(x=>ally.test(x)&&/\\b(?:recovers?|restores?|recovering)\\b/.test(x)&&/\\b(?:hp|ko)\\b/.test(x)))groups.push('sustain');
  if([...(raw.s_buffs||[]),...(raw.t_buffs||[])].some(id=>{
    const b=buffs.get(id)?.[6];
    return b&&Array.from({length:8},(_,i)=>i+1).some(i=>[512,525,552].includes(b['type'+i])&&b['calc'+i]===31||b['type'+i]===553&&b['calc'+i]===30);
  }))groups.push('counter');
  return groups;
}
function workbenchNativeBoardActions(url,respond){
  const model=readWorkbenchAbilityPayload(),unitId=url.searchParams.get('unit'),id=url.searchParams.get('id');
  if(!model.units.some(x=>x.id===unitId))return new Response('Invalid recipient.',{status:400});
  workbenchBoardActions=readWorkbenchBoardActions();
  if(id!==null){
    const proof=boardSourceProof(model,unitId,id);
    if(!proof)return new Response('Not a compatible standalone native board action.',{status:404});
    workbenchArtifactGrantRecords=readWorkbenchArtifactGrantRecords();
    const records=Object.fromEntries(proof.records.map(key=>[key,workbenchArtifactGrantRecords[key]]));
    if(proof.records.some(key=>!records[key]))return new Response('Native source graph incomplete.',{status:500});
    return respond('application/json',JSON.stringify({revision:model.revision,id,proof,records}));
  }
  const catalog=readWorkbenchCatalog(),buffs=new Map(catalog.buffs.map(r=>[r[0],r])),rows=[];
  for(const [sid,name,text,,,,raw] of catalog.skills){
    const proof=boardSourceProof(model,unitId,sid);if(!proof)continue;
    rows.push({id:sid,name:name||sid,description:text,groups:boardSourceGroups(raw,text,buffs),slot:proof.slot,type:proof.type,owners:proof.owners});
  }
  return respond('application/json',JSON.stringify({revision:model.revision,rows}));
}
// A larger roster is sent as names only. The page gets full records for the
// default units and for the units it asks for.
function workbenchUnitScope(model,asked){
  if(!model.units.some(u=>u.extra))return model;
  const wanted=new Set(asked),units=model.units.filter(u=>!u.extra||wanted.has(u.id));
  const sent=new Set(units.map(u=>'Unit:'+u.id)),keep=new Set(units.flatMap(u=>u.records)),owned=new Set(model.units.flatMap(u=>u.records));
  const records={};
  for(const [key,record] of Object.entries(model.records)){
    if(owned.has(key)&&!keep.has(key))continue;
    records[key]=record.incoming?.some(x=>x.startsWith('Unit:')&&!sent.has(x))?{...record,incoming:record.incoming.filter(x=>!x.startsWith('Unit:')||sent.has(x))}:record;
  }
  return {...model,units,records,roster:model.units.map(({id,name})=>({id,name}))};
}
let workbenchDataPayload;
async function wotvRecordWorkbenchPrototype(url,request) {
  const root='/_offline/wotv-record-workbench';
  if(url.origin!=='http://127.0.0.1:4200'||![root,root+'/data',root+'/app.js',root+'/ability-detail',root+'/template-search',root+'/relationships',root+'/artifact-source',root+'/board-actions'].includes(url.pathname))return new Response('Not found',{status:404});
  if(request.method!=='GET')return new Response('Read-only server',{status:405,headers:{Allow:'GET'}});
  const common={'Cache-Control':'no-store','X-Robots-Tag':'noindex','X-Content-Type-Options':'nosniff'};
  const respond=(type,body)=>new Response(body,{headers:{...common,'Content-Type':type+'; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
  if(url.pathname===root+'/data'){
    const asked=url.searchParams.get('units')||'';
    if(!/^[A-Za-z0-9_,]{0,6000}$/.test(asked))return new Response('Invalid unit list',{status:400,headers:common});
    if(!asked&&workbenchDataPayload)return respond('application/json',workbenchDataPayload);
    let model=workbenchUnitScope(readWorkbenchAbilityPayload(),asked?asked.split(','):[]);
    if(typeof rosterPortraitFor==='function')model={...model,units:model.units.map(u=>{
      const art=rosterPortraitFor({slug:u.id.toLowerCase().replaceAll('_','-')});
      return typeof art==='string'&&/^[a-zA-Z0-9_.-]+$/.test(art)?{...u,portrait:'/art/'+art}:u;
    })};
    const payload=new TextEncoder().encode(JSON.stringify(model));
    if(!asked)workbenchDataPayload=payload;
    return respond('application/json',payload);
  }
  if(url.pathname===root+'/board-actions'){
    if(url.searchParams.get('revision')!==REVISION)return new Response('Refresh the Workbench catalog.',{status:409,headers:common});
    return workbenchNativeBoardActions(url,respond);
  }
  if(url.pathname===root+'/artifact-source'){
    if(url.searchParams.get('revision')!==REVISION)return new Response('Refresh the Workbench catalog.',{status:409,headers:common});
    const id=url.searchParams.get('id'),unit=url.searchParams.get('unit');
    if(!/^[A-Za-z0-9_]{1,160}$/.test(id||''))return new Response('Not found',{status:404,headers:common});
    const record=workbenchOrdinaryArtifactRecord(id);
    if(!record?.eligibleUnits?.includes(unit))return new Response('Not found',{status:404,headers:common});
    return record?respond('application/json',JSON.stringify(record)):new Response('Not found',{status:404,headers:common});
  }
  if(url.pathname===root+'/relationships'){
    if(url.searchParams.get('revision')!==REVISION)return new Response('Refresh the Workbench catalog.',{status:409,headers:common});
    return workbenchRelationshipPage(url,respond);
  }
  if(url.pathname===root+'/template-search'){
    if(url.searchParams.get('revision')!==REVISION)return new Response('Refresh the Workbench catalog.',{status:409,headers:common});
    return searchWorkbenchTemplateCatalog(url,respond);
  }
  if(url.pathname===root+'/ability-detail'){
    const previewTuple=record=>Object.fromEntries(['target','selfsel','range_s','range_l','range_m','range_h','range_w','eff_s','eff_l','eff_h','eff_w','selectable_target_num','eff_type','eff_dst','line','pierce'].map(key=>[key,record[key]??null]));
    const id=url.searchParams.get('id'),unitId=url.searchParams.get('unit');
    const model=readWorkbenchAbilityPayload();
    const unit=model.units.find(u=>u.id===unitId);
    const template=model.nativeSpecialTemplates?.['Skill:'+id];
    const recipientBoard=model.records['UnitAbilityBoard:'+unitId]?.raw;
    const compatibleTemplate=unit&&template&&recipientBoard?.panels.some(p=>{
      const skill=model.records['Skill:'+p.value]?.raw;
      return p.panel_effect_type===1&&skill?.type===template.record.raw.type&&skill?.slot===template.record.raw.slot;
    });
    const boardProof=boardSourceProof(model,unitId,id);
    if(!unit?.records.includes('Skill:'+id)&&!compatibleTemplate&&!boardProof)return new Response('Not found',{status:404,headers:common});
    if(url.searchParams.get('revision')!==model.revision)return new Response('Refresh the Workbench to match its Launcher snapshot.',{status:409,headers:common});
    const geometry=url.searchParams.get('geometry'),cast=url.searchParams.get('cast'),castRange=url.searchParams.get('castRange'),templateID=url.searchParams.get('targetingTemplate');
    const rawTargeting=url.searchParams.get('rawTargeting'),rawPatch={};
    if(rawTargeting!==null){
      const reject=()=>new Response('Malformed inline targeting values',{status:422,headers:common});
      if(rawTargeting.length>500||url.searchParams.getAll('rawTargeting').length!==1)return reject();
      let values;
      try{values=JSON.parse(rawTargeting);}catch{return reject();}
      if(!values||typeof values!=='object'||Array.isArray(values))return reject();
      const keys=['target','selfsel','range_s','range_l','range_m','range_h','range_w','eff_s','eff_l','eff_h','eff_w','selectable_target_num','eff_type','eff_dst','line','pierce'];
      for(const [key,value] of Object.entries(values)){
        if(!keys.includes(key)||(value!==null&&(!Number.isSafeInteger(value)||value<0||value>65535)))return reject();
        rawPatch[key]=value;
      }
    }
    const mergePreview=(record)=>{
      for(const [key,value] of Object.entries(rawPatch)){
        if(value===null)delete record[key];
        else record[key]=value;
      }
      return record;
    };
    if(cast!==null){
      const option=id==='SK_FF7_AERT_M_3'&&/^[12]$/.test(cast)&&model.protectiveFamiliarCastPresets?.[cast];
      if(!option||geometry!==null||castRange!==null||templateID!==null||url.searchParams.getAll('cast').length!==1)
        return new Response('Unsupported TEST cast tuple',{status:422,headers:common});
      const raw=model.records['Skill:'+id].raw;
      const edited=mergePreview({...raw,...option.value});
      const aim=workbenchAbilityAim(edited,'');
      const label='<p class="sub">Choose a center tile within cast range. The Plus area affects allies around the selected tile, not around the caster.</p>';
      return respond('application/json',JSON.stringify({aim:aim+label,tuple:previewTuple(edited)}));
    }
    if(geometry!==null||castRange!==null||templateID!==null||rawTargeting!==null){
      const invalid=()=>new Response('Unsupported TEST targeting combination',{status:422,headers:common});
      if((geometry?.length||0)>280||url.searchParams.getAll('geometry').length>1)return invalid();
      let patch;
      try{patch=geometry===null?{}:JSON.parse(geometry);}catch{return invalid();}
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||(!Object.keys(patch).length&&castRange===null&&templateID===null&&rawTargeting===null))return invalid();
      if(boardProof)workbenchArtifactGrantRecords=readWorkbenchArtifactGrantRecords();
      const r=model.records['Skill:'+id]||template?.record||workbenchArtifactGrantRecords?.['Skill:'+id];
      if(!r?.raw)return new Response('Not found',{status:404,headers:common});
      const raw=r.raw,edited={...raw};
      if(templateID!==null){
        const template=/^[0-9a-f]{20}$/.test(templateID)&&model.targetingTemplates?.find(row=>row.id===templateID);
        if(!template||raw.type!==1||url.searchParams.getAll('targetingTemplate').length!==1)return invalid();
        for(const key of workbenchGeometryFields)if(key!=='target')delete edited[key];
        Object.assign(edited,template.geometry);
      }
      if(castRange!==null){
        const anchorKeys=['range_s','range_l','range_h','range_m','range_w'];
        if(!/^[1-9]$/.test(castRange)||url.searchParams.getAll('castRange').length!==1||
           raw.type!==1||raw.timing!==0||raw.target!==10||raw.selfsel!==1||!Number.isInteger(raw.eff_l)||raw.eff_l<1||
           anchorKeys.some(k=>Object.hasOwn(raw,k)||Object.hasOwn(patch,k)))return invalid();
        const distance=Number(castRange);
        Object.assign(edited,{range_s:distance===1?0:1,range_l:distance,range_h:1});
      }
      if((Object.hasOwn(patch,'line')||Object.hasOwn(patch,'pierce'))&&
         (patch.line!==1||patch.pierce!==1||!r.fields.some(f=>f.path[0]==='$piercing')))return invalid();
      for(const [key,value] of Object.entries(patch)){
        if(key==='line'||key==='pierce'){edited[key]=value;continue;}
        if(!Number.isSafeInteger(value)||!workbenchGeometryFields.has(key))return invalid();
        const f=r.fields.find(x=>x.path.length===1&&x.path[0]===key);
        if(!f||!(f.kind==='choice'?f.choices.includes(value):Number.isInteger(f.min)&&value>=f.min&&value<=f.max))return invalid();
        edited[key]=value;
      }
      mergePreview(edited);
      if(Number.isInteger(edited.range_m)&&Number.isInteger(edited.range_l)&&edited.range_m>edited.range_l)return invalid();
      // Observed delivery pairings are guidance for browser TEST previews.
      // The sandbox still validates native field codes and numeric bounds.
      // Reuse the original targeting renderer, but do not use description prose
      // to infer a recipient/self-centered shape after an authored target change.
      const description=rawTargeting===null&&edited.target===raw.target?(r.fields.find(x=>x.kind==='text'&&x.path[1]?.endsWith('Expr'))?.before||''):'';
      return respond('application/json',JSON.stringify({aim:workbenchAbilityAim(edited,description),tuple:previewTuple(edited)}));
    }
    return respond('application/json',JSON.stringify(workbenchLauncherAbilityDetail(model,id)));
  }
  if(url.pathname===root+'/app.js')return respond('application/javascript',CLIENT);
  return respond('text/html',HTML);
}
"""
relationship_index=WorkbenchRelationshipIndex(root)
if relationship_index.version!=launcher_version or any(
        manifest.get(f'offline/extracted/masterparam/{t}.json',{}).get('sha256')!=h
        for t,h in relationship_index.files.items()):
    raise ValueError('Relationship evidence does not match the same Launcher revision.')
def relationship_title(t,n):
    known=included.get(t+':'+n,{})
    if known.get('name') and known['name']!=n:
        return known['name']
    if t in ('Skill','Buff') and locale_provenance:
        return all_text.get(t+'Name',{}).get(n,'')
    bucket={'Unit':'units','UnitAbilityBoard':'units','Job':'jobs','Artifact':'artifacts'}.get(t)
    native=names.get(bucket,{}).get(n,{})
    return native.get('name','') if isinstance(native,dict) else native if isinstance(native,str) else ''
relationship_graph=relationship_index.compact(relationship_title)
worker=re.sub(r'\b(DATA|CLIENT|HTML|CATALOG|REVISION|RELATIONSHIPS|ARTIFACT_RECORDS|ARTIFACT_GRANT_RECORDS|BOARD_ACTIONS)\b',lambda m:{'DATA':asset(data),'CLIENT':asset(script),'HTML':asset(html),'CATALOG':asset(json.dumps(catalog,ensure_ascii=True,separators=(',',':'))),'REVISION':asset(fingerprint),'ARTIFACT_RECORDS':asset(json.dumps(artifact_editor_records,ensure_ascii=True,separators=(',',':'))),'ARTIFACT_GRANT_RECORDS':asset(json.dumps(artifact_grant_records,ensure_ascii=True,separators=(',',':'))),'BOARD_ACTIONS':asset(json.dumps(board_actions,ensure_ascii=True,separators=(',',':'))),'RELATIONSHIPS':asset(json.dumps(relationship_graph,ensure_ascii=True,separators=(',',':')))}[m.group()],worker)
out=project/'worker/wotv-record-workbench-local.js'
if root in out.resolve().parents:raise ValueError('Refusing to write into Launcher')
temp=out.with_suffix('.new')
with temp.open('x',encoding='utf-8') as f:f.write(worker)
temp.replace(out)
print('Tactician source fingerprint '+fingerprint)
for u in units:print(u['id'],len(u['records']),'linked records;',u['boardNodes'],'board nodes')
print(len(included),'unique rows;',len(manifest),'Launcher files read; no Launcher writes')
if locale_provenance:print('Pinned English strings:',locale_provenance['counts'])
