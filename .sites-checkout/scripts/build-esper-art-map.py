"""Link archived Esper records to their artwork, without guessing variants."""
import gzip
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

with ZipFile(sys.argv[1]) as source:
    units = {r['iname']:r for r in json.loads(source.read('tables/Unit.json'))}
    cards = json.loads(source.read('tables/VisionCard.json'))
espers = json.loads(gzip.decompress(Path('worker/api-data/team-rules.json.gz').read_bytes()))['espers']
catalog = json.loads(Path('worker/catalog-art.json').read_text())
linked = defaultdict(set)
for card in cards:
    card_art = catalog['ids']['vision-cards'].get(card['iname'])
    esper_id = card.get('first_bonus_unit')
    if card_art and esper_id in espers:
        linked[esper_id].add(card_art)
mapped = {}
for record in espers:
    # An explicit card-to-Esper record link distinguishes palette variants
    # sharing a character asset key (e.g. Floateye and Golden Ahriman).
    if len(linked[record]) == 1:
        mapped[record] = next(iter(linked[record]))
        continue
    key = units[record].get('charaId','').lower()
    asset = 'vc-'+key+'.webp'
    if re.fullmatch(r'[a-z0-9_]+',key) and asset in catalog['images']:
        mapped[record] = asset
Path('worker/esper-art.json').write_text(json.dumps(mapped,indent=2)+'\n')
print(f'{len(mapped)} / {len(espers)} Espers have associated artwork matched from the source records')
