"""Observed fields for hit-count barriers in the decoded Launcher only."""
from collections import defaultdict

BARRIER_EDITABLE = frozenset(('ecut', 'val'))


def hit_barrier_family(record):
    barrier = record.get('barrier')
    if record.get('type') != 1 or not isinstance(barrier, dict) or barrier.get('type') != 3:
        return None
    if not all(type(barrier.get(k)) is int for k in ('tar', 'ecut', 'val')):
        return None
    if not (0 < barrier['ecut'] <= 100 and barrier['val'] > 0):
        return None
    # Keep native mode, slot, recipient, cast role and hit-based encoding together.
    return tuple(record.get(k) for k in ('type', 'slot', 'target', 'selfsel', 'timing', 'eff_type')) + (barrier['type'], barrier['tar'])


def hit_barrier_bounds(records):
    observed = defaultdict(lambda: defaultdict(list))
    for record in records:
        family = hit_barrier_family(record)
        if family is not None:
            for field in BARRIER_EDITABLE:
                observed[family][field].append(record['barrier'][field])
    return {key: {field: (min(values), max(values)) for field, values in lanes.items()}
            for key, lanes in observed.items()}