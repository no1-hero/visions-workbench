"""Generate 320 px browser portraits by exact Unit and picture ID."""
import csv
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

from PIL import Image

root = Path('worker')
roster = json.loads((root / 'roster.json').read_text())
visuals = json.loads((root / 'visuals.json').read_text())
# The owner explicitly approved the current portraits for these custom units.
approved = {'UN_LW_P_MONT_10', 'UN_LW_P_STRN_10'}
# The archive indexes regular Zidane art for this ID, not the Trance picture.
no_exact_art = {'UN_FF9_P_ZDAN_01'}
output = {}
assets = {}
with ZipFile(sys.argv[1]) as archive:
    rows = {}
    with archive.open('index.csv') as index:
        for row in csv.DictReader(io.TextIOWrapper(index, encoding='utf-8-sig')):
            if row['kind'] != 'unit':
                continue
            if row['iname'] in rows:
                raise ValueError('Duplicate Unit record: ' + row['iname'])
            rows[row['iname']] = row
    for unit in roster:
        slug = unit['slug']
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', slug):
            raise ValueError('Unexpected Unit slug: ' + slug)
        unit_id = slug.upper().replace('-', '_')
        row = rows[unit_id]
        picture = row['picture_id']
        expected = picture + '_m.webp'
        source_paths = [path for path in row['files'].split()
                        if path.rsplit('/', 1)[-1] == expected]
        if not source_paths:
            if unit_id not in no_exact_art:
                raise ValueError(f'No exact portrait for {unit_id}: {expected}')
            output[slug] = {'asset': None, 'pictureId': picture, 'source': 'missing-exact'}
            continue
        if unit_id in approved:
            original = (root / 'art' / visuals[slug]['art']).read_bytes()
            source = 'approved-custom'
        else:
            # Use the JP archive's lapis asset rather than the global regional variant
            # when both files have the same exact picture ID.
            canonical = next((path for path in source_paths if path.startswith('unit/lapis/')), None)
            chosen = canonical or source_paths[0]
            original = archive.read(chosen)
            if not canonical and any(archive.read(path) != original for path in source_paths[1:]):
                raise ValueError(f'Conflicting variants for {unit_id}: {source_paths}')
            source = 'verified-archive'
        with Image.open(io.BytesIO(original)) as base:
            if source == 'verified-archive' and (base.format != 'WEBP' or base.size != (512, 512)):
                raise ValueError(f'Unexpected portrait size for {unit_id}: {base.size}')
            image = base.convert('RGBA')
        bounds = image.getchannel('A').getbbox()
        if not bounds:
            raise ValueError('Blank portrait: ' + unit_id)
        image = image.crop(bounds)
        scale = 288 / max(image.size)
        image = image.resize(tuple(max(1, round(n * scale)) for n in image.size), Image.Resampling.LANCZOS)
        square = Image.new('RGBA', (320, 320))
        square.paste(image, ((320 - image.width) // 2, (320 - image.height) // 2))
        buffer = io.BytesIO()
        square.save(buffer, format='WEBP', quality=69, method=4)
        filename = 'unit-roster-' + slug + '.webp'
        assets[filename] = buffer.getvalue()
        output[slug] = {'asset': filename, 'pictureId': picture, 'source': source}
        if source == 'verified-archive':
            output[slug]['archivePath'] = chosen
for filename, data in assets.items():
    (root / 'art' / filename).write_bytes(data)
(root / 'unit-roster-art.json').write_text(json.dumps(output, indent=2, sort_keys=True) + '\n')
print(f'{len(assets)} portraits generated from {len(output)} exact unit records, {sum(map(len, assets.values())):,} bytes.')
