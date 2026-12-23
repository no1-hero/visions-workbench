"""Project unconditional numeric unit board panels from the server game archive."""
import collections
import hashlib
import json
import sys
import zipfile
from pathlib import Path

source = Path(sys.argv[1])
with zipfile.ZipFile(source) as z:
    unit_boards = json.loads(z.read('tables/UnitAbilityBoard.json'))
    units = json.loads(z.read('tables/Unit.json'))
    skills = {r['iname']: r for r in json.loads(z.read('tables/Skill.json'))}
    buffs = {r['iname']: r for r in json.loads(z.read('tables/Buff.json'))}
ids = {r['slug'].upper().replace('-', '_')
       for r in json.loads(Path('worker/roster.json').read_text())}
# Direct flat and percent panels, plus explicitly passive max-rank EX stat nodes.
# Other skill unlocks, conditionals and linked effects stay out of the subtotal.
core = {1, 2, 3, 21, 22, 23, 24, 25, 26, 27, 28, 29, 155, 156, 157, 158, 159, 312}
boards = {}
for board in unit_boards:
    key = board['iname']
    if key not in ids:
        continue
    totals = collections.Counter()
    ex_totals = collections.Counter()
    skipped = 0
    seen = set()

    def numeric_fields(buff, max_rank=False):
        if (not buff or any(buff.get(k) for k in
                ('turn', 'timing', 'chktgt', 'chktiming', 'cond', 'conds', 'continues', 'rate'))):
            return []
        if any(v for k,v in buff.items() if k.startswith('tag')):
            return []
        fields = []
        for i in range(1, 8):
            type_, calc, value = (buff.get(f'{k}{i}') for k in ('type', 'calc', 'val'))
            if not type_:
                continue
            if buff.get(f'id{i}'):
                return []
            if max_rank:
                value = buff.get(f'val{i}1', value)
            if value:
                fields.append((type_,calc,value))
        if any(t not in core or c not in (1,2) or not isinstance(v,int) for t,c,v in fields):
            return []
        return fields

    for panel in board['panels']:
        effect_type = panel.get('panel_effect_type')
        if effect_type not in (2, 3):
            continue
        if panel['panel_id'] in seen or panel.get('need_level', 0) > 25:
            skipped += 1
            continue
        seen.add(panel['panel_id'])
        if effect_type == 2:
            fields = numeric_fields(buffs.get(panel.get('value'), {}))
            dest = totals
        else:
            # EX stat nodes link a maxable self passive, not a learned action.
            skill = skills.get(panel.get('value'), {})
            ids_ = [*skill.get('s_buffs', []), *skill.get('t_buffs', [])]
            is_ex_stat = (skill.get('type') == 3 and skill.get('slot') == 9 and
                          skill.get('cap') == 20 and skill.get('timing') == 1 and
                          skill.get('eff_type', 0) == 0 and skill.get('target', 0) == 0 and
                          panel.get('unlock_value') == 5 and 15 < panel.get('need_level', 0) <= 25 and
                          panel.get('applicable_job') == 1)
            sources = [numeric_fields(buffs.get(k, {}), max_rank=True) for k in dict.fromkeys(ids_)] if is_ex_stat else []
            fields = [f for source in sources for f in source] if sources and all(sources) else []
            dest = ex_totals
        if not fields:
            skipped += 1
            continue
        for t,c,v in fields:
            dest[t,c] += v
    if totals or ex_totals or skipped:
        boards[key] = {'effects': [[t,c,v] for (t,c),v in sorted(totals.items())],
                       'exEffects': [[t,c,v] for (t,c),v in sorted(ex_totals.items())],
                       'excluded': skipped}
ranges = {}
for unit in units:
    key = unit['iname']
    value = skills.get(unit.get('atkskl'), {}).get('range_l')
    if key in ids and isinstance(value, int) and value > 0:
        ranges[key] = value
packed = {'sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
          'units': dict(sorted(boards.items())), 'basicAttackRange': dict(sorted(ranges.items()))}
Path('worker/permanent-unit-board.json').write_text(json.dumps(packed, ensure_ascii=False, separators=(',', ':')) + '\n')
print(f'{len(boards)} board records, {sum(r["excluded"] for r in boards.values())} non-core or unsupported panels excluded')
