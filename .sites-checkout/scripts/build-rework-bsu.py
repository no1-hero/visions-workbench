"""Project BSU from the approved release ZIP, follow-up ZIP, and Unit archive ZIP."""
import csv
import io
import json
import re
import sys
from collections import OrderedDict
from pathlib import Path
from zipfile import ZipFile
from runpy import run_path
reconcile_variants = run_path(str(Path(__file__).with_name('reconcile-bsu-variants.py')))['reconcile_variants']

stats = ('HP', 'TP', 'AP', 'ATK', 'MAG', 'DEX', 'AGI', 'Luck')
fields = ('raw_before', 'raw_proposed', 'basic_before', 'basic_proposed')
units = OrderedDict()
track_labels = {}
with ZipFile(sys.argv[1]) as package:
    with package.open('02_All_Eight_Stats.csv') as source:
        for row in csv.DictReader(io.TextIOWrapper(source, encoding='utf-8-sig')):
            uid = row['unit_id']
            assert re.fullmatch(r'UN_[A-Z0-9_]+', uid) and row['rarity'] == 'UR' and '(TEST)' not in row['unit']
            key = row['track_1'], row['track_2']
            assert track_labels.setdefault(key, row['track']) == row['track']
            info = [uid, row['unit'], row['track'], row['reference']]
            unit = units.setdefault(uid, (info, {}))
            assert unit[0] == info and row['stat'] in stats and row['stat'] not in unit[1], uid
            vals = [int(row[field]) for field in fields]
            assert vals[1] >= vals[0] and vals[3] >= vals[2] and all(n > 0 for n in vals), uid
            unit[1][row['stat']] = vals
    with package.open('07_Prompto_TEST_Addendum.csv') as source:
        addendum = list(csv.DictReader(io.TextIOWrapper(source, encoding='utf-8-sig')))
assert len(units) == 114 and all(set(u[1]) == set(stats) for u in units.values())
assert sum(v[1] != v[0] for _, changes in units.values() for v in changes.values()) == 567
assert len(addendum) == 1
row, = addendum
assert row['unit_id'] == 'UN_FF15_P_PRMT' and row['stat'] == 'DEX'
out = {'stats': stats, 'units': [[*info, [values[key] for key in stats]] for info, values in units.values()],
       'addenda': [[row['unit'], row['stat'], int(row['raw_before']), int(row['raw_proposed'])]]}
# Consume the approved full scoped percentile rerun, with the no-op comparison retained.
with ZipFile(sys.argv[2]) as audit:
    def rows(name):
        with audit.open(name) as source:
            return list(csv.DictReader(io.TextIOWrapper(source, encoding='utf-8-sig')))
    proposed = {(r['unit_id'], r['stat']): r for r in rows('03_Draft_Raw_Diffs_Only.csv')}
    all_rows = rows('02_Eight_Stat_Comparison.csv')
assert len(proposed) == 120
collab_ids = {r['unit_id'] for r in all_rows}
assert len(collab_ids) == 44 and not collab_ids.intersection(units)
assert len({uid for uid, stat in proposed}) == 43
collabs = OrderedDict()
exceptions = set()
for r in all_rows:
    uid, stat = r['unit_id'], r['stat']
    assert re.fullmatch(r'UN_[A-Z0-9_]+', uid) and '(TEST)' not in r['unit']
    info = [uid, r['unit'], track_labels[r['track_1'], r['track_2']], r['reference']]
    unit = collabs.setdefault(uid, (info, {}, []))
    raw_before, basic_before = int(r['raw_dec6']), int(r['basic_dec6'])
    raw_after, basic_after = int(r['raw_candidate']), int(r['basic_candidate'])
    change = proposed.get((uid, stat))
    if change:
        assert change == r and raw_after > raw_before and basic_after > basic_before
        ceiling = int(r['band_high'])
        if raw_before <= ceiling < raw_after:
            exceptions.add((uid, stat))
            unit[2].append([stat, ceiling])
    else:
        assert (raw_after, basic_after) == (raw_before, basic_before)
    assert unit[0] == info and stat in stats and stat not in unit[1]
    unit[1][stat] = [raw_before, raw_after, basic_before, basic_after]
assert len(collabs) == 44 and all(set(row[1]) == set(stats) for row in collabs.values())
assert sum(vals[0] != vals[1] for _, changes, _ in collabs.values() for vals in changes.values()) == 120
assert {uid for uid, (_, changes, _) in collabs.items() if all(x[0] == x[1] for x in changes.values())} == {'UN_FF6_P_CLES'}
assert exceptions == {('UN_FMAM_P_EDWD', 'ATK'), ('UN_FF14_P_TNCR', 'ATK')}
out['collabs'] = [[*info, [values[stat] for stat in stats], flags] for info, values, flags in collabs.values()]
out['variants'] = reconcile_variants(out, sys.argv[3],
                                     json.loads(Path('worker/rework-tracker-data.json').read_text()),
                                     json.loads(Path('worker/permanent-job-data.json').read_text()))
Path('worker/rework-bsu-proposal.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
print(f"Prepared {len(units)} original and {len(collabs)} follow-up proposal rows, {len(stats)} stats each.")
