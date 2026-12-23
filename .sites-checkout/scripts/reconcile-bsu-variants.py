"""Read-only BSU reconciliation when imported; the CLI can refresh proposal JSON."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile

STAT_KEYS = ('hp', 'mp', 'ap', 'atk', 'mag', 'dex', 'spd', 'luk')


def reconcile_variants(proposal, archive, tracker, growth):
    with ZipFile(archive) as z:
        units = {row['iname']: row for row in json.loads(z.read('tables/Unit.json'))}
    proposals = {r[0]: [stat[1] for stat in r[4]] for r in proposal['units'] + proposal['collabs']}
    exact = tracker['status']['playtest']
    results = []
    for record in exact:
        if not record.get('baselineSlug'):
            continue
        original, test = (record[key].replace('-', '_').upper() for key in ('baselineSlug', 'slug'))
        assert original in units and test in units, record['name']
        before = [units[test]['status'][-1][key] for key in STAT_KEYS]
        original_before = [units[original]['status'][-1][key] for key in STAT_KEYS]
        baseline = proposals.get(original)
        after = [max(old, goal) for old, goal in zip(before, baseline)] if baseline else before[:]
        source = 'original-target-floor' if baseline else 'no-original-proposal'
        if test == 'UN_FF15_P_PRMT':
            assert before[5] == 121 and original_before[5] == 124
            assert ['Prompto (TEST)', 'DEX', 121, 124] in proposal['addenda']
            # Keep the existing addendum as the single apply/rollback row.
            after[5] = 124
            source = 'separate-addendum'
        extra = {}
        if test == 'UN_PRS5_P_QUNT':
            def basic(raw_hp, unit):
                row = growth['records'][unit]
                assert row['base']['hp'] == units[unit]['status'][-1]['hp']
                weight = sum(j['values']['hp'] * j['weight'] for j in row['jobs'])
                assert weight == 1_650_000
                return raw_hp + raw_hp * weight // 1_000_000
            assert before[0] == 2458 and baseline[0] == 1528
            assert basic(baseline[0], original) == basic(baseline[0], test) == 4049
            after[0] = baseline[0]
            extra['approvedHpOverride'] = {'basis':'Confirmed bruiser HP', 'basicBefore':basic(before[0],test),
                                          'basicAfter':basic(after[0],test)}
        results.append({'name':record['name'], 'originalId':original, 'testId':test,
                        'originalBefore':original_before, 'originalTarget':baseline,
                        'testBefore':before, 'testTarget':after, 'source':source, **extra})
    assert len(results) == 7 and len({row['testId'] for row in results}) == 7
    return results


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', type=Path)
    p.add_argument('--proposal', type=Path, default=Path('worker/rework-bsu-proposal.json'))
    p.add_argument('--tracker', type=Path, default=Path('worker/rework-tracker-data.json'))
    p.add_argument('--growth', type=Path, default=Path('worker/permanent-job-data.json'))
    args = p.parse_args()
    proposal = json.loads(args.proposal.read_text())
    proposal['variants'] = reconcile_variants(proposal, args.archive, json.loads(args.tracker.read_text()), json.loads(args.growth.read_text()))
    args.proposal.write_text(json.dumps(proposal, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main()
