# A through-hit is a geometry profile, not the Pierce damage category.
# Match the native targeting footprint; preserve damage, cast speed and effects.
PROFILE = ('type','timing','target','eff_type','range_s','range_l','range_h',
           'range_m','range_mh','range_w','eff_s','eff_l','eff_h','eff_w',
           'eff_dst','selfsel','selectable_target_num','move','kback')
KEYS = frozenset(('line','pierce'))

def signature(row):
    return tuple(repr(row.get(k)) for k in PROFILE)

def eligible(row, aim_patterns=(0,1)):
    return (row.get('type') == 1 and row.get('eff_type') == 2
            and row.get('target') in (11,12) and row.get('range_s') in aim_patterns
            and type(row.get('range_l')) is int and row['range_l'] > 0
            and not any(row.get(k) for k in ('eff_l','eff_dst','range_w','selfsel','selectable_target_num','move','kback')))

def witnesses(skills):
    return {signature(row): row['iname'] for row in skills if eligible(row)
            and all(type(row.get(k)) is int and row[k] == 1 for k in KEYS)}

def editable(row, index):
    return eligible(row) and not (KEYS & row.keys()) and signature(row) in index

def compatible(before, after, index):
    # Both recipient modes occur on native piercing actions.
    return (editable(before,index) and after.get('target') in (11,12)
            and eligible(after, aim_patterns=(0,1,10)))
