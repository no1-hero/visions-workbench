"""Compile exact active resource-on-critical effect chains from Buff.json."""
import json
import pathlib
import re
import sys

source = {row['iname']: row for row in json.loads(pathlib.Path(sys.argv[1]).read_text())}
fields = lambda row: [(k[4:], value) for k, value in row.items() if re.fullmatch(r'type\d+', k)]
out = {}
for parent in source.values():
    if (parent.get('timing'), parent.get('chktiming'), parent.get('rate')) != (2, 2, 200) or parent.get('turn') not in (3, 4):
        continue
    if any(parent.get(k) for k in ('conds', 'continues', 'chktgt')):
        continue
    for i, kind in fields(parent):
        child_id = parent.get('id'+i)
        if kind != 509 or parent.get('calc'+i) != 30 or parent.get('val'+i+'1') != 1 or parent.get('tag'+i):
            continue
        child = source.get(child_id, {})
        if child.get('timing') != 4 or child.get('chktiming') not in (1, 2) or child.get('conds') != [23] or child.get('rate') not in (None, 100):
            continue
        if any(child.get(k) for k in ('chktgt', 'turn', 'continues')) or len(fields(child)) != 1:
            continue
        j, lane = fields(child)[0]
        raw = child.get('val'+j+'1')
        if lane not in (3,4) or child.get('calc'+j) != 10 or type(raw) is not int or raw <= 0 or child.get('id'+j) or child.get('tag'+j):
            continue
        if lane == 4 and (raw % 10 or raw > 1000) or lane == 3 and raw > 100:
            continue
        out[child_id] = ['ap', raw] if lane == 3 else ['ct', raw // 10]
pathlib.Path(sys.argv[2]).write_text(json.dumps(out, sort_keys=True, separators=(',', ':'))+'\n')
print('Compiled', len(out), 'active AP/CT on-critical payloads.')
