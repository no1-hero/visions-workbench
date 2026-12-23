"""Verify the max-level rendered kit data, including separately keyed TEST units."""
import gzip
import json
from pathlib import Path
from collections import Counter

def snapshot(name):
    with gzip.open(f'worker/api-data/{name}.json.gz') as stream:
        return json.load(stream)

units = snapshot('units')
abilities = snapshot('abilities')
pages = snapshot('unit-pages') | json.loads(Path('worker/unit-profiles.json').read_text())
counts = Counter()
for uid, unit in units.items():
    slug = uid.lower().replace('_','-')
    page = pages[slug]
    entries = [entry for section in page['sections'] for entry in section.get('entries', []) if 'raw' in entry]
    ids = [entry['raw']['abilityId'] for entry in entries]
    expected = {unit['resolvedAbilityIds'][i] for i in unit['abilityIds'] if i in unit['resolvedAbilityIds']}
    expected = {i for i in expected if abilities[i]['data']['type'] in (0,1,2) or
                (abilities[i]['data']['type']==3 and abilities[i]['data'].get('slot')==3)}
    assert set(ids)==expected and len(ids)==len(expected), uid
    counts['units'] += 1
    counts['kit entries'] += len(ids)
    counts['replaced kit entries'] += sum(i!=v and v in expected for i,v in unit['resolvedAbilityIds'].items())
    counts['replacement flags'] += len(unit['resolutionFlags'])
    counts['localization flags'] += sum(str(row[1]).startswith('Missing localization:') for section in page['sections'] if section['title']=='Data flags' for row in section['rows'])
    if uid=='UN_PRS5_P_VOLT':
        assert 'SK_PRS5_VOLT_R_1' not in ids
        entry=next(entry for entry in entries if entry['raw']['abilityId']=='SK_PRS5_EC_VOLT_C_01B')
        assert entry['ability']['name']=='A Perfect Ten!'
        assert entry['ability']['targeting']['range']==4 and entry['ability']['targeting']['rangeHeight']==1
        assert ['Hit','Guaranteed Hit'] not in entry['ability']['details']
        assert ['Conditional · Self · Slash Attack Res Piercing Rate','(30)'] in entry['rows']
        assert not any('Unit Attack Res Piercing Rate' in label for label,_ in entry['rows'])
print(dict(counts))
