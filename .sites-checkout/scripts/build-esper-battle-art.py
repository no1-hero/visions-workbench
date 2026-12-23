"""Install the archive's exact small in-battle Esper portraits by unit ID."""
import csv
import gzip
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

worker = Path('worker')
espers = json.loads(gzip.decompress((worker / 'api-data/team-rules.json.gz').read_bytes()))['espers']
portraits = {}
with ZipFile(sys.argv[1]) as archive:
    for row in csv.DictReader(io.TextIOWrapper(archive.open('index.csv'), encoding='utf-8-sig')):
        esper = row['iname']
        if row['kind'] != 'esper' or esper not in espers:
            continue
        picture = row['picture_id']
        if not re.fullmatch(r'[a-z0-9_]+', picture) or not re.fullmatch(r'[A-Z0-9_]+', esper):
            raise ValueError('Invalid Esper art reference')
        files = [name for name in row['files'].split() if Path(name).name == picture + '_s.webp']
        if not files:
            continue
        raw = archive.read(files[0])
        if esper in portraits or any(archive.read(name) != raw for name in files[1:]):
            raise ValueError(f'Conflicting Esper art: {esper}')
        filename = 'esper-battle-' + esper.lower().replace('_', '-') + '.webp'
        (worker / 'art' / filename).write_bytes(raw)
        portraits[esper] = filename
(worker / 'esper-battle-art.json').write_text(json.dumps(portraits, sort_keys=True, indent=2) + '\n')
print(f'{len(portraits)}/{len(espers)} Espers have exact in-battle portraits')
