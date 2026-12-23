"""Install Vision Card and Esper art from the Dec 6 WotV art ZIP by game ID."""
import csv
import gzip
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

archive = Path(sys.argv[1])
out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path('worker')
vc = json.loads(Path('worker/catalog-art.json').read_text())['ids']['vision-cards']
esper_ids = json.loads(gzip.decompress(Path('worker/api-data/team-rules.json.gz').read_bytes()))['espers']
esper = {}
reference = {}
staged = {}
def stage(z, row, file_suffix, source_size, out_file, target_size):
    pic = row['picture_id']
    if not re.fullmatch(r'[a-z0-9_]+',pic) or not re.fullmatch(r'[a-z0-9_-]+\.webp',out_file):
        raise ValueError('Unexpected artwork identifier')
    match = [p for p in row['files'].split() if p.rsplit('/',1)[-1] == pic+file_suffix]
    if not match: raise ValueError((row['iname'], match))
    raw = z.read(match[0])
    # The archive indexes identical aliases in some regional folders.
    if any(z.read(alias)!=raw for alias in match[1:]):
        raise ValueError((row['iname'], 'conflicting art', match))
    with Image.open(io.BytesIO(raw)) as im:
        if im.format != 'WEBP' or im.size != (source_size, source_size):
            raise ValueError((row['iname'], match, im.size))
        if source_size != target_size:
            im.thumbnail((target_size,target_size),Image.Resampling.LANCZOS)
            buffer=io.BytesIO()
            im.save(buffer,'WEBP',quality=73,method=5)
            raw=buffer.getvalue()
    if out_file in staged and staged[out_file]!=raw: raise ValueError('Filename collision: '+out_file)
    staged[out_file]=raw

with ZipFile(archive) as z:
    rows={}
    with z.open('index.csv') as fp:
        for r in csv.DictReader(io.TextIOWrapper(fp,encoding='utf-8-sig')):
            id=r['iname']
            if id not in vc and id not in esper_ids: continue
            if id in rows: raise ValueError('Duplicate source record: '+id)
            rows[id]=r
    for id in vc:
        r=rows[id]
        filename='vc-ref-'+id.lower().replace('_','-')+'.webp'
        stage(z,r,'_full.webp',1024,filename,224)
        reference[id]=filename
    for id in esper_ids:
        r=rows[id]
        if r['kind']!='esper': raise ValueError('Not an Esper record: '+id)
        filename='esper-archive-'+id.lower().replace('_','-')+'.webp'
        stage(z,r,'_m.webp',512,filename,192)
        esper[id]=filename
print(f'{len(vc)} Vision Cards, {len(esper)} Espers, {sum(len(i) for i in staged.values())} bytes')
if str(out)!='-':
    (out/'art').mkdir(parents=True,exist_ok=True)
    for filename,raw in staged.items(): (out/'art'/filename).write_bytes(raw)
    (out/'vc-reference-art.json').write_text(json.dumps(reference,indent=2,sort_keys=True)+'\n')
    (out/'esper-art.json').write_text(json.dumps(esper,indent=2,sort_keys=True)+'\n')

