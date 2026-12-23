#!/usr/bin/env python3
"""Read-only BSU audit. Report benchmark/role mismatches separately from stat gaps."""
import argparse
import collections
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
STATS = dict(zip(('HP','TP','AP','ATK','MAG','DEX','AGI','Luck'),
                 ('hp','mp','ap','atk','mag','dex','spd','luk'), strict=True))
BRUISER = 'physical_dps_bruiser'
ARNGRIM = 'UN_VKPF_P_ARUZ'
STERNE = 'UN_LW_P_STRN_02'
DEFINED_ROLES = {STERNE: BRUISER, ARNGRIM: BRUISER}
TANK_TRACKS = {'Physical Tank','Magic Tank'}

def load_index(z, table):
    rows = json.loads(z.read(f'tables/{table}.json'))
    out = {}
    for row in rows:
        previous = out.setdefault(row['iname'], row)
        if previous != row:
            raise ValueError(f"Conflicting {table} entries for {row['iname']}.")
    return out

def positive_hate(skill, buffs, permanent=False):
    sources = []
    for side in ('t_buffs','s_buffs'):
        for bid in skill.get(side, []):
            b = buffs.get(bid)
            if b is None:
                if permanent:
                    raise ValueError(f'Missing mastery effect: {bid}')
                continue
            if permanent and (b.get('timing') != 0 or b.get('turn')):
                continue
            for i in (k[4:] for k, t in b.items() if k.startswith('type') and t == 180 and k[4:].isdigit()):
                amount = b.get(f'val{i}1', b.get(f'val{i}', 0))
                if amount > 0:
                    sources.append({'effect':bid,'amount':amount,'side':side,'skill':skill['iname']})
    return sources

def basic(unit, jobs, weights):
    if not weights or not weights.get('jobs'):
        raise ValueError(f"No job growth mapping for {unit['iname']}")
    mapped = weights['jobs']
    archive_jobs = unit.get('jobsets', [])
    if any(j['originalJob'] not in archive_jobs for j in mapped):
        raise ValueError(f"Job mapping no longer matches: {unit['iname']}")
    ranks = []
    for j in mapped:
        rank = jobs[j['rankJob']]['ranks']
        if len(rank) != j['rankRows']:
            raise ValueError(f"Changed rank table length: {j['rankJob']}")
        ranks.append((rank[-1], j['weight']))
    raw = unit['status'][-1]
    return {label:raw[key]+raw[key]*sum(r.get(key,0)*w for r,w in ranks)//1_000_000
            for label,key in STATS.items()}

def audit(archive, config, growth, supplied_roles=None, audit_rules=None):
    with ZipFile(archive) as z:
        units, skills, buffs, boards, jobs = (load_index(z,t) for t in ('Unit','Skill','Buff','UnitAbilityBoard','Job'))
        names = json.loads(z.read('text/UnitName.json'))
    reverse = collections.defaultdict(list)
    for uid, u in units.items():
        if u.get('type') == 0 and '_P_' in uid:
            reverse[names.get(uid)].append(uid)
    rules = audit_rules or {}
    reviewed = rules.get('reviewed', {})
    overrides = set(rules.get('owner_approved_benchmark_switch', {}).get('unit_ids', []))
    roles = {**DEFINED_ROLES, **{uid: gate['role'] for uid,gate in reviewed.items()}, **(supplied_roles or {})}
    base = units[STERNE]['status'][-1]
    def similar_raw(uid):
        raw = units[uid]['status'][-1]
        return all(abs(raw[k]-base[k])*100 <= 5*base[k] for k in ('hp','atk'))
    def sources(uid):
        u = units[uid]
        mastery = u.get('mstskl', [])[-1:]
        passive = [v for mid in mastery for v in positive_hate(skills[mid], buffs, permanent=True)]
        panels = boards.get(uid, {}).get('panels', [])
        active = sorted({p.get('value') for p in panels if p.get('value') in skills} | ({u['limit']} if u.get('limit') in skills else set()))
        return passive, [v for sid in active if skills[sid].get('type') == 1 for v in positive_hate(skills[sid], buffs)]
    output=[]
    for cohort in ('units','collabs'):
        for uid, name, track, old_ref, values, *_ in config[cohort]:
            row={'unit_id':uid,'unit':name,'cohort':cohort,'track':track,'role':roles.get(uid),
                 'previous_benchmark':old_ref,'benchmark':old_ref,'issues':[]}
            output.append(row)
            try:
                if units[uid].get('rare') != 4:
                    raise ValueError('Not a UR in this export.')
                passive, active=sources(uid)
                near = similar_raw(uid)
                gate = reviewed.get(uid, {})
                row.update(party_buff_hate=passive,active_hate_examples=active,similar_raw_to_sterne=near)
                if gate and (gate.get('explicit') or near) and all(sid in skills for sid in gate['evidence']):
                    row.update(kit_evidence=gate['evidence'],role_reason=gate['why'])
                elif gate and not (supplied_roles or {}).get(uid):
                    row['role'] = None
                    row['issues'].append('Reviewed role evidence or raw similarity no longer matches this archive.')
                if row['role']==BRUISER:
                    if passive:
                        row['issues'].append('Defined bruiser has passive party-buff Hate; review role conflict.')
                        continue
                    ref=ARNGRIM
                    row['benchmark']=names[ref]
                    row['status']='confirmed-role'
                elif uid in overrides and near and not passive and old_ref=='Volke the Merciful Fist':
                    ref=ARNGRIM
                    row['benchmark']=names[ref]
                    row['status']='owner-approved-benchmark'
                elif old_ref=='Volke the Merciful Fist' and not passive:
                    row['status']='review-role' if near else 'outside-comparison-profile'
                    row['issues'].append('No passive party-buff Hate; switch only if the kit supports the defined bruiser role.' if near
                        else 'Raw HP or ATK is outside the 5% comparison screen; not part of this catch.')
                    ref=reverse[old_ref][0] if len(reverse[old_ref])==1 else None
                else:
                    ref=reverse[old_ref][0] if len(reverse[old_ref])==1 else None
                if track in TANK_TRACKS and not passive:
                    row['issues'].append('Tank track without passive party-buff Hate; confirm defined role against current kit.')
                if not ref:
                    row['issues'].append('No unambiguous existing benchmark.')
                    continue
                actual=basic(units[uid],jobs,growth.get(uid))
                target=basic(units[ref],jobs,growth.get(ref))
                if ref==ARNGRIM and sources(ref)[0]:
                    raise ValueError('Bruiser benchmark currently has passive party-buff Hate.')
                row['snapshot_mismatch']=[label for label, (_, proposed, *_tail) in zip(STATS,values,strict=True)
                    if units[uid]['status'][-1].get(STATS[label])!=proposed]
                row['stats']={label:{'unit':v,'benchmark':target[label],'delta':v-target[label],
                    'percent_delta':round(100*(v-target[label])/target[label],2) if target[label] else None}
                    for label,v in actual.items()}
                observation=rules.get('observed_basic', {}).get(uid)
                if observation:
                    observed=observation['stats']
                    before={label:v[2] for label,v in zip(STATS,values,strict=True)}
                    row['observed_basic']={'source':observation['source'],'stats':observed,
                        'matches_pre_bsu':all(before[k]==v for k,v in observed.items()),
                        'matches_archive_projection':all(actual[k]==v for k,v in observed.items())}
                    if row['observed_basic']['matches_pre_bsu'] and not row['observed_basic']['matches_archive_projection']:
                        row['issues'].append('Observed Basic matches pre-BSU; check client deployment before changing stats.')
                row['role_stat_check']={label:('below' if 100*actual[label]<95*target[label]
                    else 'above' if 100*actual[label]>105*target[label] else 'within')
                    for label in ('HP','ATK')} if ref==ARNGRIM else {}
            except (KeyError,ValueError) as e:
                row['status']='source-gap'
                row['issues'].append(str(e))
    return output

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('--roles',type=Path,help='JSON keyed by unit ID, e.g. {"UN_LW_P_STRN_02":"physical_dps_bruiser"}')
    p.add_argument('--unit',help='Restrict output to this exact archive unit ID.')
    p.add_argument('--json',action='store_true',help='Emit retained evidence and all eight normalized stat gaps.')
    args=p.parse_args()
    cfg=json.loads((ROOT/'worker/rework-bsu-proposal.json').read_text())
    growth=json.loads((ROOT/'worker/permanent-job-data.json').read_text())['records']
    roles=json.loads(args.roles.read_text()) if args.roles else None
    rules=json.loads((ROOT/'docs/bsu-role-benchmark-check.json').read_text())
    data=audit(args.archive,cfg,growth,roles,rules)
    if args.unit:
        data=[r for r in data if r['unit_id']==args.unit]
        if not data:
            p.error('Unit is not in the checked BSU rows.')
    if args.json:
        print(json.dumps(data,ensure_ascii=False,indent=2))
    else:
        counts=collections.Counter(r.get('status','unchanged-benchmark') for r in data)
        print(f'{len(data)} BSU rows; {dict(counts)}')
        for r in data:
            if r.get('status') in {'confirmed-role','owner-approved-benchmark'}:
                print(r['unit'],r['previous_benchmark'],'→',r['benchmark'],r['role_stat_check'])

if __name__=='__main__':
    main()
