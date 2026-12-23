"""Project exact species IDs for the playable unit index from an archive."""
from hashlib import sha256
import gzip
import json
from pathlib import Path
import sys
from zipfile import ZipFile

source = Path(sys.argv[1])
with gzip.open('worker/api-data/units.json.gz') as indexed:
    playable = json.load(indexed).keys()
with ZipFile(source) as archive:
    units = json.loads(archive.read('tables/Unit.json'))

species = {row['iname']: row['species'] for row in units
           if row['iname'] in playable and row.get('species')}
result = {'sha256': sha256(source.read_bytes()).hexdigest(), 'units': species}
Path('worker/damage-unit-species.json').write_text(
    json.dumps(result, sort_keys=True, separators=(',', ':')) + '\n')
print(f'Indexed {len(species)} exact unit species records.')
