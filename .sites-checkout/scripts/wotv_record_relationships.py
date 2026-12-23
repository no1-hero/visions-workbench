"""Read-only exact Launcher relationship index for the Workbench Used by panel."""
import argparse
import collections
import dataclasses
import hashlib
import json
from pathlib import Path

TABLES = ('Unit','Job','UnitAbilityBoard','Skill','Buff','BuffCustomCondition',
          'SkillExc','Artifact','UnitExStarSkillSet','UnitExStarSkill')


@dataclasses.dataclass(frozen=True, order=True)
class Edge:
    source_table: str
    source_id: str
    path: str
    role: str
    target_table: str
    target_id: str


def native_refs(table, row):
    """Yield explicit relationship lanes only; never infer from labels or ID prefixes."""
    def value(key, targets, role):
        v = row.get(key)
        if isinstance(v, str):
            yield key, targets, role, v
        elif isinstance(v, list):
            for i, item in enumerate(v):
                if isinstance(item,str):
                    yield f'{key}/{i}', targets, role, item

    if table == 'Unit':
        yield '$same-iname', ('UnitAbilityBoard',), 'native board', row['iname']
        for key, targets, role in (
            ('jobsets', ('Job',), 'job assignment'), ('atkskl', ('Skill',), 'normal attack'),
            ('mstskl', ('Skill','Buff'), 'mastery assignment'), ('limit', ('Skill',), 'Limit Burst'),
            ('trust', ('Artifact',), 'Trust Master Reward')):
            yield from value(key,targets,role)
        for i, item in enumerate(row.get('ccsets', [])):
            for field in ('m','s'):
                if isinstance(item,dict) and isinstance(item.get(field),str):
                    yield f'ccsets/{i}/{field}', ('Job',), 'job upgrade', item[field]
        star = row.get('ex_star')
        if isinstance(star,dict) and isinstance(star.get('skill_set_id'),str):
            yield 'ex_star/skill_set_id', ('UnitExStarSkillSet',), 'Dream skill set', star['skill_set_id']
    elif table == 'Job':
        yield from value('origin',('Job',),'native job origin')
        # TODO(Codex WB-REL-02): connect Jobs -> Skill Sets through the selected
        # unit's board, preserving panel_id and applicable_job. An equip match
        # is a different relation. Verify Rune Knight and an unrelated board.
    elif table == 'UnitAbilityBoard':
        for i, panel in enumerate(row.get('panels',[])):
            if isinstance(panel.get('value'),str):
                yield f'panels/{i}/value', ('Skill','Buff'), 'board panel assignment', panel['value']
    elif table == 'Skill':
        yield from value('s_buffs',('Buff',),'Self effect')
        yield from value('t_buffs',('Buff',),'Target effect')
        for i, link in enumerate(row.get('replace',[])):
            for field, role in (('skill_base','upgrade base'),('skill_after','upgraded action')):
                if isinstance(link,dict) and isinstance(link.get(field),str):
                    yield f'replace/{i}/{field}', ('Skill',), role, link[field]
    elif table == 'Buff':
        if 25 in (row.get('conds') or []):
            yield 'conds/@25', ('BuffCustomCondition',), 'paired condition', row['iname']
        for i in range(1,9):
            v = row.get(f'id{i}')
            if not isinstance(v,str) or not v:
                continue
            if row.get(f'type{i}') in (364,365):
                yield f'id{i}', ('SkillExc',), 'distance extension', v
            else:
                yield f'id{i}', ('Skill','Buff','SkillExc'), 'typed effect dependency', v
    elif table == 'Artifact':
        for tier in range(1,7):
            yield from value(f'skl{tier}',('Skill','Buff'),f'tier {tier} bestowed record')
        # TODO(Codex WB-REL-03): group repeat same-item tier edges by exact
        # destination without erasing rank. Restrictions are a separate join:
        # test Whale Whisker +6 on Miche and Mediena; don't label both as recipients.
    elif table == 'UnitExStarSkillSet':
        yield from value('skills',('UnitExStarSkill',),'Dream skill group')
    elif table == 'UnitExStarSkill':
        yield from value('skills',('Skill',),'Dream action')
    elif table == 'SkillExc':
        for key,targets in [('serialSkill',('Skill',)),('add_skill',('Skill',)),('targetBuff',('Buff',))]:
            yield from value(key,targets,'extension '+key)


class Index:
    def __init__(self, launcher):
        root=Path(launcher).resolve(strict=True)
        if root.name.casefold()!='tactician launcher':
            raise ValueError('Use the current Tactician Launcher directory.')
        self.version=(root/'offline/content/published_version').read_text(encoding='utf-8-sig').strip()
        self.files={}
        self.rows={}
        self.conflicting=collections.defaultdict(set)
        for table in TABLES:
            p=root/'offline/extracted/masterparam'/f'{table}.json'
            payload=p.read_bytes()
            self.files[table]=hashlib.sha256(payload).hexdigest()
            group=next(v for v in json.loads(payload.decode('utf-8-sig')).values() if isinstance(v,list))
            ids={}
            for row in group:
                key=row.get('iname')
                if not isinstance(key,str) or not key:
                    continue
                if key in ids and ids[key]!=row:
                    self.conflicting[table].add(key)
                ids.setdefault(key,row)
            self.rows[table]=set(ids)-self.conflicting[table]
        self.from_key=collections.defaultdict(set)
        self.to_key=collections.defaultdict(set)
        self.held=collections.Counter()
        for table in TABLES:
            p=root/'offline/extracted/masterparam'/f'{table}.json'
            payload=p.read_bytes()
            if hashlib.sha256(payload).hexdigest()!=self.files[table]:
                raise ValueError(f'{table} changed during the scan; retry against one revision.')
            group=next(v for v in json.loads(payload.decode('utf-8-sig')).values() if isinstance(v,list))
            for row in group:
                source=row.get('iname')
                if not isinstance(source,str) or source not in self.rows[table]:
                    continue
                for path, candidates, role, target in native_refs(table,row):
                    found=[t for t in candidates if target in self.rows[t]]
                    if len(found)!=1:
                        # Unresolved or ambiguous references must not appear as verified uses.
                        self.held[(table,role,'ambiguous' if found else 'missing')]+=1
                        continue
                    edge=Edge(table,source,path,role,found[0],target)
                    self.from_key[table,source].add(edge)
                    self.to_key[found[0],target].add(edge)

    def compact(self, title_for):
        """Private build snapshot; integer identities keep both directions compact."""
        keys=sorted((t,n) for t,ids in self.rows.items() for n in ids)
        ids={k:i for i,k in enumerate(keys)}
        roles=sorted({e.role for links in self.from_key.values() for e in links})
        role_id={name:i for i,name in enumerate(roles)}
        def links_for(links,direction):
            groups=collections.defaultdict(set)
            for e in links:
                key=(e.target_table,e.target_id) if direction=='outgoing' else (e.source_table,e.source_id)
                groups[(ids[key],role_id[e.role])].add(e.path)
            return [[target,role,sorted(paths)] for (target,role),paths in sorted(groups.items())]
        return {'rows':[[*k,title_for(*k) or ''] for k in keys],
                'roles':roles,
                'outgoing':[links_for(self.from_key.get(k,()),'outgoing') for k in keys],
                'incoming':[links_for(self.to_key.get(k,()),'incoming') for k in keys]}

    def query(self, table, key):
        if key not in self.rows.get(table,()):
            raise KeyError(f'{table}:{key} is not an exact native identity')
        # WB-REL-01: browser coverage consumes these exact edges in the existing
        # Record editor, retains selected scope, and restores source focus on Back.
        # No transitive use or substring promotion; cover Healing Wind Self
        # nonmatch, wrong table, and Aerith's exact five TMR tier links.
        return {'table':table,'id':key,
                'outgoing':[dataclasses.asdict(e) for e in sorted(self.from_key.get((table,key),()))],
                'used_by':[dataclasses.asdict(e) for e in sorted(self.to_key.get((table,key),()))]}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--launcher',required=True)
    p.add_argument('--record',required=True,help='Exact TABLE:INAME (no prefix lookups)')
    a=p.parse_args()
    try:
        table,key=a.record.split(':',1)
        index=Index(a.launcher)
        report=index.query(table,key)
    except (OSError,ValueError,KeyError) as error:
        p.exit(1,f'{error}\n')
    print(json.dumps({'version':index.version,'source_sha256':index.files,**report},indent=2))


if __name__=='__main__':
    main()

