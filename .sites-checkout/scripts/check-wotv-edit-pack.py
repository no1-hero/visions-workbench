"""Read-only local preflight for orphenlegato's WOTV edit-pack draft contract."""
import argparse
import bisect
import collections
import copy
import hashlib
import json
import re
import runpy
import sys
from pathlib import Path

# Review ZIP invokes this under Python -I. Load the fixed repository sibling.
BARRIER_RULES = runpy.run_path(str(Path(__file__).with_name('wotv_native_barrier.py')))
hit_barrier_bounds = BARRIER_RULES['hit_barrier_bounds']
hit_barrier_family = BARRIER_RULES['hit_barrier_family']
PIERCING_RULES = runpy.run_path(str(Path(__file__).with_name('wotv_native_piercing.py')))

EDIT = {'Unit','UnitAbilityBoard','Skill','Buff','BuffCustomCondition',
        'SkillExc','UnitExStarSkill','UnitExStarSkillSet','UnitExStar'}
TABLES = EDIT | {'Job','JobLvTbl','JobMaterialItem','Artifact','ArtifactRandLot','UnitAwakeRecipe',
                 'UnitExStarReincarnation','UnitExStarLvup','UnitMaterialItem','ArtifactPassivesCondition',
                 'ArtifactEquipCondition'}
MASTER = 'offline/extracted/masterparam/'
PREFIX = (
    ('UESSET_',('UnitExStarSkillSet',)),('UESSK_',('UnitExStarSkill',)),
    ('UES_RNC_',('UnitExStarReincarnation',)),('UESR_',('UnitExStarReincarnation',)),('UES_',('UnitExStar','UnitExStarLvup')),
    ('SKE_',('SkillExc',)),('SK_',('Skill',)),('BUFF_',('Buff',)),
    ('JBLV_',('JobLvTbl',)),('JBMAT_',('JobMaterialItem',)),('JM_EX',('JobMaterialItem',)),
    ('JB_',('Job',)),('AF_',('Artifact',)),('UN_AW_',('UnitAwakeRecipe',)),('UN_',('Unit',)))
ID = re.compile(r'[A-Za-z][A-Za-z0-9_]{0,127}\Z')
VARIANT = re.compile(r'\s*\((?:TEST|Custom)\)\s*$',re.I)
CLONE_NAME = re.compile(r'_(?:TEST|CUSTOM)(?:_?\d+)?$',re.I)
ELEMENTS = dict(enumerate('FIRE ICE WIND SOIL THUNDER WATER SHIN DARK'.split(),1))
COND = {'conds','continues','chktgt','chktiming'}
GEOMETRY_SELECTORS={'range_s':('range_l','line','pierce'),'eff_s':('eff_l',)}
DISTS = {'reduce_dmg_dist_min','reduce_dmg_dist_max'}
SHAPE = {'target','eff_dst','range_m','range_mh','eff_type','atk_type','atk_base','atk_formula'}
LEX = {'UnitName':'Unit','UnitExpr':'Unit','SkillName':'Skill','SkillExpr':'Skill',
       'BuffName':'Buff','BuffExpr':'Buff',
       'ArtifactName':'Artifact','ArtifactExpr':'Artifact','ArtifactFlvr':'Artifact'}
ENGLISH_EXTRACTION_PIN = '75f0e1aab7cbb821a6bedf4fc3af6b738f40370d7c4dc5be2ecace9cd116ad1c'
MAX_PACK = 2_000_000
MAX_ENTRIES = 2000
LOCALE_BUNDLE = 'data/online/dlc/android/localize_ja/re/533544478'
LOCALE_MANIFEST = 'offline/translated/dlc/android/localize_ja/515017172'
LOCALE_PINS = {
    LOCALE_BUNDLE:'a5115f4f0e4f8bb0f57a474d3b8748ec405baa20590f0d8914182061d6daa3e0',
    LOCALE_MANIFEST:'95b9ea997226e25cca3f69836c4ca623d799c43bca53216afc8ee9b0ec75016a',
}


def unique(pairs):
    out = {}
    for k,v in pairs:
        if k in out:
            raise ValueError(f'duplicate JSON key: {k}')
        out[k] = v
    return out


def decode(raw):
    def bad(s):
        raise ValueError(f'not a JSON number: {s}')
    return json.loads(raw.decode('utf-8-sig'),object_pairs_hook=unique,parse_constant=bad)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def exact(x,y):
    # Object member order is not significant; boolean/number and null/missing are distinct.
    return json.dumps(x,sort_keys=True,allow_nan=False)==json.dumps(y,sort_keys=True,allow_nan=False)


def leaves(v,path=()):
    if isinstance(v,dict):
        for k,x in v.items():
            if path or k!='iname':
                yield from leaves(x,path+(k,))
    elif isinstance(v,list):
        for i,x in enumerate(v):
            yield from leaves(x,path+(i,))
    else:
        yield path,v


def signatures(t,path):
    return t,tuple('*' if type(x) is int else x for x in path)


def paths(old,new,p=()):
    if type(old) is not type(new):
        raise ValueError(f'{p}: field type changed')
    if isinstance(old,dict):
        if old.keys()!=new.keys():
            raise ValueError(f'{p}: adding or removing nested fields is not verified')
        for k,v in old.items():
            yield from paths(v,new[k],p+(k,))
    elif isinstance(old,list):
        if len(old)!=len(new):
            raise ValueError(f'{p}: adding or removing list slots is not verified')
        for i,v in enumerate(old):
            yield from paths(v,new[i],p+(i,))
    elif not exact(old,new):
        yield p,old,new


def field_at(row,field):
    if not isinstance(field,str) or not field:
        raise ValueError('field must be a non-empty string')
    if not field.startswith('/'):
        parts=[field]
    else:
        parts=field[1:].split('/')
        if any(re.search(r'~(?![01])',p) for p in parts):
            raise ValueError('bad JSON Pointer escape')
        parts=[p.replace('~1','/').replace('~0','~') for p in parts]
    if parts[0]=='iname':
        raise ValueError('record IDs cannot be edited')
    pos=row
    resolved=[]
    for part in parts:
        if isinstance(pos,list):
            if not re.fullmatch(r'0|[1-9]\d*',part) or int(part)>=len(pos):
                raise ValueError('field does not exist')
            part=int(part)
        elif not isinstance(pos,dict) or part not in pos:
            raise ValueError('field does not exist')
        resolved.append(part)
        pos=pos[part]
    return tuple(resolved),pos


def set_field(row,p,value):
    x=row
    for k in p[:-1]:
        x=x[k]
    x[p[-1]]=value


def kinds(t,p,v):
    if not isinstance(v,str) or not v:
        return ()
    if t in ('ArtifactEquipCondition','ArtifactPassivesCondition'):
        return ()  # These name the units and jobs an item works for; they don't own them.
    f=p[0]
    if t=='Unit':
        if f=='jobsets' or f=='ccsets' and p[-1] in ('m','s'):
            return ('Job',)
        if f in ('atkskl','mstskl','limit'):
            if v.startswith(('SK_','BUFF_')) or len(p)==1:
                return ('Skill','Buff')
        if f=='trust':
            return ('Artifact',)
        if f=='awake_tbl_id':
            return ('UnitAwakeRecipe',)
    if t=='Artifact' and f=='rtype':
        return ('ArtifactRandLot',)
    if t=='Job' and f=='origin':
        return ('Job',)
    if t=='UnitAbilityBoard' and len(p)==3 and f=='panels' and p[-1]=='value':
        return ('Skill','Buff')
    if t=='Skill' and f in ('s_buffs','t_buffs'):
        if len(p)==2 or v.startswith(('BUFF_','SK_')):
            return ('Buff',)
    if t=='SkillExc' and f in ('serialSkill','add_skill','targetBuff'):
        if len(p)<=2 or v.startswith(('BUFF_','SK_')):
            return ('Buff',) if f=='targetBuff' else ('Skill',)
    if t=='UnitExStarSkillSet' and f=='skills':
        return ('UnitExStarSkill',)
    if t=='UnitExStarSkill' and f=='skills':
        return ('Skill',)
    for prefix,targets in PREFIX:
        if v.startswith(prefix):
            return targets
    return ()


def numeric(t,p):
    f=p[-1]
    if not isinstance(f,str):
        return False
    if t in ('Unit','UnitExStar'):
        return len(p)==3 and p[0]=='status'
    if t=='UnitAbilityBoard':
        return len(p)==3 and p[0]=='panels' and f in ('ival','jp','need_level','unlock_value')
    if t=='Skill':
        return ((len(p)==1 and bool(re.fullmatch(
            r'range_[lsmwh]+|cost_[am]p|count|charge|cap|iniap|lvup_cost_rate|eff_[valrswhm]+[0-9]*|'
            r'(?:eff_rate|ct_spd|ira_val)[0-9]*|hp_cost(?:_rate)?|combo_(?:num|rate)|barrier|pierce|hit|bbrk|ctbreak|csbrk|crt_hit',f)))
            or (p[0]=='strength' and bool(re.fullmatch(r'(?:val|rate)\d*',f))))
    if t in ('Buff','SkillExc','BuffCustomCondition'):
        return f in {'turn','rate','distance','turn_count'}|DISTS or bool(re.fullmatch(r'val\d{0,3}',f))
    return False


def reference_edit(t,p):
    f=p[0]
    if t=='Unit':
        return f in ('atkskl','mstskl','limit','ex_star')
    if t=='UnitAbilityBoard':
        return len(p)==3 and f=='panels' and p[-1]=='value'
    if t=='Skill':
        return f in ('s_buffs','t_buffs','replace') or len(p)==1
    if t=='Buff':
        return len(p)==1 and bool(re.fullmatch(r'id[1-8]',f))
    if t=='SkillExc':
        return f in ('serialSkill','add_skill','targetBuff')
    return t in ('UnitExStarSkill','UnitExStarSkillSet') and f=='skills'


class Baseline:
    def __init__(self,root,localized=None):
        self.root=Path(root).resolve(strict=True)
        if self.root.name.casefold()!='tactician launcher':
            raise ValueError('baseline must be the Tactician Launcher root')
        self.stats={}
        self.files={}
        self.rows={}
        self.scope={}
        self.english={}
        self.dir=(self.root/MASTER).resolve()
        self.version=self.read('offline/content/published_version').decode('utf-8-sig').strip()
        names=decode(self.read('offline/content/names.json'))['units']
        self.scope={k:v['name'] for k,v in names.items() if isinstance(v,dict)
                    and isinstance(v.get('name'),str) and VARIANT.search(v['name'])}
        self.paths=sorted(self.dir.glob('*.json'))
        self.foreign=[]
        for file in self.paths:
            t=file.stem
            raw=self.read(MASTER+file.name)
            if t in ('ArtifactPassivesCondition','ArtifactEquipCondition'):
                self.foreign.append((t,raw))  # Retain external-reference safeguards.
            if t not in TABLES:
                self.foreign.append((t,raw))
                continue
            data=decode(raw)
            rr=data.get('items') if isinstance(data,dict) else data
            if not isinstance(rr,list):
                raise ValueError(f'{t}: not a Launcher master table')
            for row in rr:
                n=row.get('iname') if isinstance(row,dict) else None
                if not isinstance(n,str):
                    continue
                k=t,n
                if k in self.rows and not exact(self.rows[k],row):
                    raise ValueError(f'conflicting baseline iname: {k}')
                self.rows[k]=row
        missing=EDIT|{'Job'}
        missing-=set(t for t,_ in self.rows)
        if missing:
            raise ValueError(f'missing required tables: {sorted(missing)}')
        self.locale_evidence=None
        if localized:
            raw=Path(localized).read_bytes()
            d=decode(raw)
            for p,h in LOCALE_PINS.items():
                if sha(self.read(p))!=h:
                    raise ValueError('English localization provenance does not match current Launcher assets')
            if (d.get('bundle_path')!=LOCALE_BUNDLE or d.get('bundle_sha256')!=LOCALE_PINS[LOCALE_BUNDLE]
                or sha(raw)!=ENGLISH_EXTRACTION_PIN):
                raise ValueError('English extraction is not from the pinned Launcher bundle and manifest')
            english=d.get('tables',{})
            if any(english.get('SkillName',{}).get(k)!='Omnistrike' or
                   'barrier' not in english.get('SkillExpr',{}).get(k,'').casefold()
                   for k in ('SK_FF7_TIFA_M_2','SK_FF7_TIFA_M_2_B')):
                raise ValueError('English extraction failed Tifa spot checks')
            self.english={f'{t}:{i}':s for t in LEX for i,s in english.get(t,{}).items()
                          if isinstance(s,str) and s!=i and re.search('[A-Za-z]',s)
                          and not re.search('[\u3040-\u30ff\u3400-\u9fff]',s)}
            self.locale_evidence=sha(raw)
        self.bounds={}
        self.shapes=collections.defaultdict(set)
        self.effect_lanes=collections.defaultdict(set)
        self.triggers=set()
        self.condition_shapes=set()
        self.condition_pairs=set()
        for (t,n),row in self.rows.items():
            for p,v in leaves(row):
                if type(v) is int and numeric(t,p):
                    key=signatures(t,p)
                    if t=='Buff' and re.fullmatch(r'val\d+',p[-1]):
                        slot=p[-1][3:4]
                        key+=(row.get('type'+slot),row.get('calc'+slot))
                    lo,hi=self.bounds.get(key,(v,v))
                    self.bounds[key]=(min(lo,v),max(hi,v))
            if t=='Skill':
                for lane in ('s_buffs','t_buffs'):
                    for effect in row.get(lane,[]):
                        if isinstance(effect,str):
                            self.effect_lanes[effect].add((row.get('type'),row.get('slot'),lane))
                for f in SHAPE|GEOMETRY_SELECTORS.keys():
                    if type(row.get(f)) is int:
                        self.shapes[self.shape(row,f)].add(row[f])
            if t=='Buff':
                self.triggers.add(self.trigger(row))
            if t=='BuffCustomCondition':
                self.condition_shapes.add(tuple(sorted(set(row)-{'iname'})))
                buff=self.rows.get(('Buff',n))
                if buff:
                    self.condition_pairs.add((self.trigger(buff),self.condition_payload(row)))
        self.barrier_bounds=hit_barrier_bounds(row for (table,_),row in self.rows.items() if table=='Skill')
        self.base_graph=self.graph(self.rows)
        self.base_owners=self.owners(self.base_graph)
        self.latest()
        self.fingerprint=sha(''.join(f'{k}\0{v}\n' for k,v in sorted(self.files.items())).encode())

    def read(self,rel):
        f=(self.root/rel).resolve(strict=True)
        if self.root not in f.parents:
            raise ValueError('baseline input escaped Tactician Launcher')
        a=f.stat()
        raw=f.read_bytes()
        b=f.stat()
        if (a.st_size,a.st_mtime_ns)!=(b.st_size,b.st_mtime_ns):
            raise ValueError(f'baseline changed during read: {rel}')
        self.stats[f]=(b.st_mtime_ns,b.st_size)
        self.files[rel]=sha(raw)
        return raw

    def latest(self):
        if sorted(self.dir.glob('*.json'))!=self.paths:
            raise ValueError('master table files changed during validation')
        for f,p in self.stats.items():
            s=f.stat()
            if (s.st_mtime_ns,s.st_size)!=p:
                raise ValueError(f'baseline changed during validation: {f.name}')

    @staticmethod
    def shape(row,f):
        if f in GEOMETRY_SELECTORS:
            # These are geometry selector codes, not the minimum or inner radius.
            # TODO(Codex WB-GEO-01, after viewer client handoff): align the shared
            # editor labels and comparator with these native fields. A spoke or
            # beam shape ID may exceed its radius; do not compare range_s to range_l.
            # Match only native uses in the receiving action's geometry context.
            keys=('type','slot','timing','target','eff_type')+GEOMETRY_SELECTORS[f]
            return f,tuple((k,row.get(k)) for k in keys)
        return f,tuple((k,row.get(k)) for k in sorted(SHAPE|{'type','timing','slot'}) if k!=f)

    @staticmethod
    def trigger(row):
        return json.dumps({k:row[k] for k in COND if k in row},sort_keys=True)

    @staticmethod
    def condition_payload(row):
        return json.dumps({k:v for k,v in row.items() if k!='iname'},sort_keys=True)

    @staticmethod
    def graph(rows,selected=None):
        out={key:set() for key in (rows if selected is None else selected)}
        for t,n in out:
            row=rows[t,n]
            key=t,n
            pairs=([('UnitAbilityBoard',n)] if t=='Unit' else
                   [('BuffCustomCondition',n)] if t=='Buff' else [])
            out[key].update(k for k in pairs if k in rows)
            for p,v in leaves(row):
                for target in kinds(t,p,v):
                    if (target,v) in rows:
                        out[key].add((target,v))
        return out

    @staticmethod
    def owners(graph):
        out=collections.defaultdict(set)
        for key in graph:
            if key[0]!='Unit':
                continue
            queue=[key]
            seen=set()
            while queue:
                k=queue.pop()
                if k in seen:
                    continue
                seen.add(k)
                out[k].add(key[1])
                queue.extend(graph[k]-seen)
        return out

    def external_users(self,key):
        t,n=key
        if t in ('Unit','UnitAbilityBoard'):
            return []
        token=json.dumps(n,ensure_ascii=True).encode()
        return [table for table,raw in self.foreign if token in raw]


def custom_condition_required(buff):
    return any(25 in (buff.get(k) or []) for k in ('conds','continues'))


def native_record_errors(table,row,rows):
    """Only explicit Orphen/engine failure rules; no observed-value or donor-combination whitelist."""
    errors=[]
    def add(detail):errors.append(detail)
    def check_refs(values,target,field):
        for value in values or []:
            if not isinstance(value,str) or (target,value) not in rows:
                add(f'{field}: missing {target} {value!r}')
    n=row.get('iname')
    if table=='Buff':
        if custom_condition_required(row) and ('BuffCustomCondition',n) not in rows:
            add(f'condition 25 in conds or continues requires BuffCustomCondition {n}')
        if any(re.fullmatch(r'type(?:9|[1-9]\d+)',k) for k in row):
            add('Buff supports at most 8 effect slots')
        for i in range(1,9):
            if row.get(f'type{i}') not in (364,365):continue
            ref=row.get(f'id{i}')
            if not ref:continue  # Orphen WARN: missing ID, not ERROR
            ext=rows.get(('SkillExc',ref)) if isinstance(ref,str) else None
            if not ext or 'reduce_dmg_dist_min' not in ext or 'reduce_dmg_dist_max' not in ext:
                add(f'id{i}: missing SkillExc {ref!r} or reduce_dmg_dist_min/max')
    if table=='Skill':
        for k in ('s_buffs','t_buffs','ct_buffs','cs_buffs'):
            check_refs(row.get(k),'Buff',k)
        for edge in row.get('replace') or []:
            if not isinstance(edge,dict) or set(edge)!={'skill_base','skill_after'}:
                add('replace: expected skill_base and skill_after');continue
            for k in ('skill_base','skill_after'):check_refs([edge[k]],'Skill',f'replace.{k}')
        for e in row.get('strength') or []:
            if isinstance(e,dict) and e.get('exc'):check_refs([e['exc']],'SkillExc','strength.exc')
    if table=='Unit':
        check_refs(row.get('mstskl'),'Skill','mstskl')
    return errors


def validate(pack,b,allow_native_tmr=False):
    errors=[]
    def issue(code,where,detail):
        errors.append({'code':code,'at':where,'detail':str(detail)})
    head={'title','notes','changes','new_rows','text'}
    # Continue accepting earlier user ZIPs without requiring or emitting the legacy metadata.
    if not isinstance(pack,dict) or set(pack) not in (head,head|{'author'}):
        issue('format','pack','Expected title, notes, changes, new_rows and text.')
        return errors
    for f in ('title','notes'):
        if not isinstance(pack[f],str) or not pack[f].strip():
            issue('format',f,'Expected non-empty text.')
    for f in ('changes','new_rows','text'):
        if not isinstance(pack[f],list) or len(pack[f])>MAX_ENTRIES:
            issue('format',f,'Expected a list with at most '+str(MAX_ENTRIES)+' entries.')
    if errors:
        return errors
    if not any(pack[f] for f in ('changes','new_rows','text')):
        issue('format','pack','Pack is empty.')
        return errors
    rows=dict(b.rows)
    forks={}
    marked=set(b.scope)
    affected={}
    mutations=[]
    text_targets=set()

    def address(key):
        return ':'.join(key)

    def row_key(x, new=False):
        permitted=EDIT|{'Artifact'} if new and allow_native_tmr else EDIT
        if not isinstance(x.get('table'),str) or x['table'] not in permitted:
            raise ValueError('table is outside the permitted stat/ability/effect/board scope')
        n=x.get('iname')
        if not isinstance(n,str) or not ID.fullmatch(n):
            raise ValueError('invalid iname')
        return x['table'],n

    added_target_pairs=[]
    resized_effects=[]
    authored_replacements=[]
    piercing_index=None
    combined_line_aim=set()
    for i,x in enumerate(pack['new_rows']):
        where=f'new_rows[{i}]'
        try:
            if not isinstance(x,dict) or not {'table','copy_of','iname'}<=x.keys():
                raise ValueError('a new row must name table, copy_of and iname')
            k=row_key(x,new=True)
            n=x['copy_of']
            if not isinstance(n,str) or (k[0],n) not in b.rows:
                raise ValueError('copy_of must exist in the same baseline table')
            if k in rows:
                raise ValueError('new iname already exists or duplicates another entry')
            source=(k[0],n)
            old=b.rows[source]
            fields={f:v for f,v in x.items() if f not in {'table','iname','copy_of'}}
            # A field can be native without appearing on this donor. Use the table
            # surface; never require a recorded value, slot count, or matching donor.
            known=set().union(*(row.keys() for (table,_),row in b.rows.items() if table==k[0]))
            if not fields.keys()<=known:
                raise ValueError('new_rows contains unknown native field(s)')
            resized={f for f in fields if f in old and isinstance(old[f],list) and isinstance(fields[f],list) and len(old[f])!=len(fields[f])}
            typed_mechanics={f for f in fields if f in old and isinstance(old[f],dict) and isinstance(fields[f],dict) and old[f].keys()!=fields[f].keys()}
            authored_replace=False
            missing=set()
            if any(exact(old[f],v) for f,v in fields.items() if f in old):
                raise ValueError('new_rows must omit identical fields')
            if k[0]=='Unit':
                suffix=k[1][len(n):] if k[1].startswith(n) else ''
                if not (CLONE_NAME.search(k[1]) or re.fullmatch(r'[1-9]\d*',suffix)):
                    raise ValueError('unverified TEST/Custom unit identity; use a TEST/Custom suffix or a numbered copy of its source')
                marked.add(k[1])
            new=copy.deepcopy(old)
            new.update(fields)
            diffs=[d for f,v in fields.items() if f in old and f not in resized and f not in typed_mechanics and not (f=='replace' and authored_replace) for d in paths(old[f],v,(f,))]
            new['iname']=k[1]
            rows[k]=new
            forks[k]=source
            for side in resized:
                resized_effects.append((k,where,side))
            affected[k]=where
            mutations.extend((k,where,*d) for d in diffs)
            if missing:
                added_target_pairs.append((k,where,source,pair))
        except (ValueError,TypeError) as e:
            issue('new_row',where,e)

    writes=collections.defaultdict(list)
    for i,x in enumerate(pack['changes']):
        where=f'changes[{i}]'
        try:
            if not isinstance(x,dict) or set(x)!={'table','iname','field','before','after'}:
                raise ValueError('expected table, iname, field, before and after')
            k=row_key(x)
            if k not in b.rows:
                raise ValueError('target must exist in baseline; put copied-row edits in new_rows')
            p,old=field_at(b.rows[k],x['field'])
            if not exact(old,x['before']):
                issue('stale_before',where,f'{address(k)} {x["field"]} does not match the baseline')
                continue
            if exact(old,x['after']):
                raise ValueError('after is identical to before')
            diffs=list(paths(old,x['after'],p))
            if any(p[:len(q)]==q or q[:len(p)]==p for q in writes[k]):
                raise ValueError('duplicate or overlapping changes')
            if k not in affected:
                rows[k]=copy.deepcopy(b.rows[k])
            writes[k].append(p)
            set_field(rows[k],p,x['after'])
            mutations.extend((k,where,*d) for d in diffs)
            affected[k]=where
        except (ValueError,TypeError) as e:
            issue('change',where,e)

    for i,x in enumerate(pack['text']):
        where=f'text[{i}]'
        try:
            if not isinstance(x,dict) or set(x)!={'key','before','after'}:
                raise ValueError('expected key, before and after')
            key=x['key']
            if not isinstance(key,str) or any(not isinstance(x[f],str) or not x[f].strip() for f in ('before','after')):
                raise ValueError('expected a string key and non-empty English values')
            if not b.english:
                issue('locale_unverified',where,'English extraction unavailable; text is not validated.')
                continue
            if key not in b.english:
                issue('locale_key',where,'Use a verified, qualified English key (for example SkillExpr:INAME). New keys have no Before baseline.')
                continue
            if key in text_targets:
                raise ValueError('duplicate text key')
            text_targets.add(key)
            if not exact(b.english[key],x['before']):
                issue('stale_before',where,'English Before does not match the Launcher text.')
                continue
            if x['before']==x['after'] or not re.search('[A-Za-z]',x['after']) or re.search('[\u3040-\u30ff\u3400-\u9fff]',x['after']):
                raise ValueError('requires a changed English name or description')
            table,n=key.split(':',1)
            k=LEX[table],n
            if k not in b.rows:
                raise ValueError('English key has no corresponding current master record')
            if table=='UnitName' and not VARIANT.search(x['after']):
                raise ValueError('existing TEST/Custom unit name must retain its marker')
            affected.setdefault(k,where)
        except (ValueError,TypeError) as e:
            issue('text',where,e)

    after_graph={**b.base_graph,**b.graph(rows,affected)}
    after_owners=b.owners(after_graph)
    base_reverse=collections.defaultdict(set)
    for frm, targets in b.base_graph.items():
        for k in targets:
            base_reverse[k].add(frm)
    external_cache={}
    def protected_reverse(k):
        seen=set()
        todo=[k]
        while todo:
            item=todo.pop()
            if item in seen:
                continue
            seen.add(item)
            t,n=item
            if t=='Unit' and n not in b.scope:
                return f'also used by original unit {n}'
            if t not in ('Unit','UnitAbilityBoard'):
                if item not in external_cache:
                    external_cache[item]=b.external_users(item)
                if external_cache[item]:
                    return 'also referenced outside the unit kit: '+', '.join(external_cache[item][:4])
            for incoming in base_reverse[item]:
                if not b.base_owners.get(incoming):
                    return 'also referenced by an unowned baseline record: '+address(incoming)
                todo.append(incoming)
        return None

    for k,where in affected.items():
        t,n=k
        owners=after_owners.get(k,set())
        unapproved=owners-marked
        if unapproved or (not owners and k not in forks):
            issue('test_scope',where,f'{address(k)} must be reachable only from TEST/Custom units; '
                  +(f'protected owners: {", ".join(sorted(unapproved)[:5])}' if unapproved else 'no owning unit proved'))
        if k in forks and len(owners)>1 and not unapproved:
            # New records are isolated by receiving unit, not just by TEST/Custom scope.
            # Unchanged native dependencies can still be shared without being recopied.
            issue('test_ownership',where,f'{address(k)} is shared by multiple TEST/Custom units: '
                  +', '.join(sorted(owners)[:5])+'. Use one copy per receiving unit.')
        if k not in forks:
            # Same-pack unlinking cannot make a formerly original row editable in place.
            before=b.base_owners.get(k,set())
            alt=protected_reverse(k)
            if not before or not before<=b.scope.keys() or alt:
                issue('protected_baseline',where,alt or 'the row is not proved exclusive to existing TEST/Custom units')
        if t=='Unit' and k in forks and ('UnitAbilityBoard',forks[k][1]) in b.rows and ('UnitAbilityBoard',n) not in forks:
            issue('board_pair',where,'a copied unit needs its own same-iname copy of its native board')

    # Native-only preview must prove the complete TMR chain. This gate is
    # separate from the default Orphen/ZIP policy and never allows in-place gear edits.
    tmr_forks=[k for k in forks if k[0]=='Artifact']
    tmr_trust_links=set()
    if tmr_forks:
        if len(tmr_forks)!=1:
            issue('native_tmr','new_rows','Exactly one equipment fork is allowed per native TMR preview.')
        else:
            key=tmr_forks[0]
            donor=b.rows[forks[key]]
            new_artifact=rows[key]
            where=affected[key]
            ranks={f'skl{i}' for i in range(1,6)}
            changed={f for f in donor if f!='iname' and not exact(donor[f],new_artifact.get(f))}
            owners=after_owners.get(key,set())
            # The graph alone does not prove the edge is the owned TMR field.
            owner_id=next(iter(owners)) if len(owners)==1 else None
            owner=('Unit',owner_id)
            source_unit=b.rows.get(forks.get(owner))
            board=('UnitAbilityBoard',owner_id)
            chain=(owner in forks and source_unit and source_unit.get('trust')==donor.get('iname')
                   and rows[owner].get('trust')==new_artifact.get('iname')
                   and forks.get(board)==('UnitAbilityBoard',source_unit.get('iname')))
            if not chain:
                issue('native_tmr_owner',where,'A TMR copy requires one same-source TEST unit trust assignment and its copied native board.')
            if not exact(donor.get('trust'),1) or changed!=ranks:
                issue('native_tmr_fields',where,'Only all five existing skill ranks of a native trust:1 artifact may differ; all other equipment data is frozen.')
            pairs=[]
            for field in sorted(ranks):
                old_list,new_list=donor.get(field),new_artifact.get(field)
                if not isinstance(old_list,list) or not isinstance(new_list,list) or len(old_list)!=len(new_list):
                    continue
                replaced=[(old,new) for old,new in zip(old_list,new_list) if not exact(old,new)]
                if len(replaced)==1 and all(isinstance(v,str) for v in replaced[0]) and old_list.count(replaced[0][0])==1:
                    pairs.append(replaced[0])
            matched=False
            if len(pairs)==5 and len(set(pairs))==1:
                old_skill,new_skill=pairs[0]
                skill=('Skill',new_skill)
                native_skill=b.rows.get(('Skill',old_skill))
                target_skill=rows.get(skill)
                matched=(native_skill is not None and target_skill is not None and forks.get(skill)==('Skill',old_skill)
                         and owners and after_owners.get(skill,set())==owners
                         and all(exact(native_skill.get(f),target_skill.get(f)) for f in ('type','slot')))
            if not matched:
                issue('native_tmr_skill',where,'Every native rank must replace its same donor ability in place with one same-owner, matching-type/slot TEST Skill copied from that exact donor.')
            if chain and matched and exact(donor.get('trust'),1) and changed==ranks:
                tmr_trust_links.add((owner,new_artifact['iname']))

    for k,where,p,old,new in mutations:
        t,n=k
        if t=='Artifact' and k in tmr_forks:
            # Every artifact field and rank has been checked as a whole above.
            continue
        if t=='Unit' and p==('trust',) and isinstance(new,str) and (k,new) in tmr_trust_links:
            continue
        row=rows[k]
        field=p[-1]
        base=b.rows[forks.get(k,k)]
        if t=='UnitAbilityBoard' and len(p)==3 and p[0]=='panels' and field in ('open_item_id','lvup_item_id'):
            if not isinstance(new,str) or not re.fullmatch(r'AB_[A-Z0-9_]+',new):
                issue('board_cost',where,f'invalid board cost reference {new!r}')
            continue
        if t=='Buff' and p[0] in COND:
            continue
        if t=='Skill' and len(p)==1 and field in (SHAPE|GEOMETRY_SELECTORS.keys()) and type(new) is int:
            continue
        if t=='Skill' and len(p)==2 and p[0]=='barrier' and type(new) is int:
            continue
        if type(new) is int and numeric(t,p):
            continue
        if isinstance(old,str) and isinstance(new,str) and reference_edit(t,p):
            native=tuple(v for v in kinds(t,p,old) if (v,old) in b.rows)
            if len(native)!=1 or native[0] not in kinds(t,p,new) or (native[0],new) not in rows:
                issue('reference',where,f'{p} does not resolve to an existing {"/".join(native) or "same-type"} iname: {new!r}')
            continue
        issue('field_scope',where,f'{p}: field is unsupported or outside the permitted scope')

    for k,where in affected.items():
        t,n=k
        row=rows[k]
        for p,v in leaves(row):
            targets=kinds(t,p,v)
            # Native legacy links are not silently grandfathered in new copied records.
            if k in forks and targets and not any((target,v) in rows for target in targets):
                issue('reference',where,f'{p}: unresolved copied {"/".join(targets)} reference {v!r}')
        if t=='UnitAbilityBoard':
            unit=rows.get(('Unit',n))
            baseline_unit=b.rows.get(forks.get(('Unit',n),('Unit',n)))
            own=b.rows.get(('UnitAbilityBoard',baseline_unit.get('iname'))) if baseline_unit else None
            panels=own.get('panels') if own else None
            selected=row.get('panels')
            if not unit or not isinstance(panels,list) or not isinstance(selected,list) or len(panels)!=len(selected):
                issue('board_cost',where,'cannot establish the owning unit’s exact native board and cost lanes')
                continue
            elems={ELEMENTS[x] for x in unit.get('elem',[]) if x in ELEMENTS}
            if not elems:
                issue('board_cost',where,'owning unit element is not verified')
            for j,(p,q) in enumerate(zip(panels,selected)):
                if p.get('panel_id')!=q.get('panel_id'):
                    issue('board_cost',where,f'panel {j} no longer matches the native panel ID')
                for f in ('open_item_id','lvup_item_id'):
                    v=q.get(f)
                    suffix=v.rsplit('_',1)[-1] if isinstance(v,str) else None
                    if (p.get(f)!=v or (suffix in ELEMENTS.values() and suffix not in elems)
                            or (v is not None and ('UnitMaterialItem',v) not in b.rows)):
                        issue('board_cost',where,f'UnitAbilityBoard:{n}.panels[{j}].{f}={v!r}: must use the owner’s exact element-matched native cost ID')
        for detail in native_record_errors(t,row,rows):
            issue('native_record',where,detail)
        # An orphan companion is a WARN in the installed checker, not a failure.
    b.latest()
    # Distinct rows/errors are stable across runs and useful to a calling tool.
    return list({(e['code'],e['at'],e['detail']):e for e in errors}.values())


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--launcher',type=Path,required=True)
    p.add_argument('--english',type=Path,help='existing pinned Launcher English extraction; required to validate text')
    p.add_argument('--expect-baseline',help='previously recorded Launcher baseline SHA-256')
    p.add_argument('--fingerprint',action='store_true',help='report baseline provenance without reading a pack')
    p.add_argument('pack',type=Path,nargs='?')
    a=p.parse_args()
    try:
        if a.fingerprint==bool(a.pack):
            raise ValueError('choose either --fingerprint or one edit-pack JSON file')
        b=Baseline(a.launcher,a.english)
        report={'status':'baseline' if a.fingerprint else 'pass-local',
                'baseline':{'source':'Tactician Launcher, not server-verified','version':b.version,
                            'sha256':b.fingerprint,'files':b.files,
                            'english_extraction_sha256':b.locale_evidence},
                'limitations':['Local preflight only; no server approval, apply, or equivalence claimed.',
                    'No live server dataset or official checker was supplied.',
                    'Without a prior fingerprint, copied rows have no exact-before assertion in the pack format.',
                    'Field pointers, numbered/new TEST identifiers, and qualified locale keys are local conventions.']}
        if a.expect_baseline and a.expect_baseline.lower()!=b.fingerprint:
            report.update(status='rejected-local',errors=[{'code':'stale_baseline','at':'baseline','detail':'Launcher fingerprint differs from the supplied fingerprint.'}])
        elif a.pack:
            if a.pack.suffix.lower()!='.json' or a.pack.stat().st_size>MAX_PACK:
                raise ValueError('expected one .json file within the local checker’s size limit')
            report['errors']=validate(decode(a.pack.read_bytes()),b)
            if report['errors']:
                report['status']='rejected-local'
        print(json.dumps(report,ensure_ascii=True,indent=2))
        return 1 if report['status']=='rejected-local' else 0
    except (ValueError,KeyError,TypeError,OSError,RecursionError) as e:
        print(json.dumps({'status':'input-unverified','error':str(e)},ensure_ascii=True,indent=2))
        return 2


if __name__=='__main__':
    sys.exit(main())
