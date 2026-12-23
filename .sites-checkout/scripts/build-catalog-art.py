"""Generate private catalog thumbnails using only exact game asset references."""
import base64
import ctypes as c
import gzip
import hashlib
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile
from PIL import Image

records_path, artwork_path = map(Path, sys.argv[1:])
library = c.CDLL('libarchive.so.13')

def bind(name, result, *args):
    fn = getattr(library, name)
    fn.argtypes, fn.restype = args, result
    return fn

P, S, I = c.c_void_p, c.c_char_p, c.c_int
handle = bind('archive_read_new', P)()
bind('archive_read_support_format_7zip', I, P)(handle)
assert bind('archive_read_open_filename', I, P, S, c.c_size_t)(handle, bytes(artwork_path), 65536) == 0
next_entry = bind('archive_read_next_header', I, P, c.POINTER(P))
name = bind('archive_entry_pathname', S, P)
size = bind('archive_entry_size', c.c_int64, P)
read = bind('archive_read_data', c.c_ssize_t, P, P, c.c_size_t)
skip = bind('archive_read_data_skip', I, P)
key = lambda value: value.lower() if isinstance(value, str) and re.fullmatch(r'[a-z0-9_]+',value.lower()) else None
lookup = {}
with ZipFile(records_path) as z:
    for kind, table, field, folder in [
        ('equipment', 'Artifact', 'asset', 'Equipment'),
        ('vision-cards', 'VisionCard', 'icon', 'Cards')
    ]:
        catalog = json.loads(gzip.decompress(Path(f'worker/api-data/{kind}.json.gz').read_bytes()))
        lookup[kind] = {
            r['iname']: folder + ':' + key(r[field])
            for r in json.loads(z.read('tables/'+table+'.json'))
            if r['iname'] in catalog and key(r.get(field))
        }

needed = {k for group in lookup.values() for k in group.values()}
images = {}
entry = P()
while True:
    status=next_entry(handle, c.byref(entry))
    if status==1: break
    if status!=0: raise ValueError('Cannot read artwork archive')
    match=re.fullmatch(r'(Cards|Equipment) - WOTV-CALC_files/([a-z0-9_]+)_card\.webp',name(entry).decode())
    asset=match[1]+':'+match[2] if match else None
    if asset not in needed or not 0 < size(entry) <= 2_000_000:
        skip(handle)
        continue
    if asset in images: raise ValueError('Duplicate artwork asset: '+asset)
    count=size(entry)
    data=c.create_string_buffer(count)
    offset=0
    while offset<count:
        chunk=read(handle,c.cast(c.byref(data,offset),P),count-offset)
        if chunk<=0: raise ValueError('Truncated art asset '+asset)
        offset+=chunk
    im=Image.open(io.BytesIO(data.raw))
    if im.format!='WEBP' or im.width*im.height>2_000_000: raise ValueError('Unexpected image '+asset)
    im=im.convert('RGBA')
    im.thumbnail((72,72),Image.Resampling.LANCZOS)
    out=io.BytesIO()
    im.save(out,'WEBP',quality=61,method=6,exact=False)
    prefix, name_key=asset.split(':')
    filename=('equipment-' if prefix=='Equipment' else 'vc-')+name_key+'.webp'
    images[asset]=(filename,base64.b64encode(out.getvalue()).decode())

bind('archive_read_free', I, P)(handle)
mapping={kind:{rid:images[k][0] for rid,k in rows.items() if k in images} for kind,rows in lookup.items()}
print({kind: (len(mapping[kind]),len(rows)) for kind,rows in lookup.items()}, 'distinct assets:',len(images))
packed={'archiveSha256':hashlib.sha256(artwork_path.read_bytes()).hexdigest(),
        'recordsSha256':hashlib.sha256(records_path.read_bytes()).hexdigest(),
        'ids':mapping,'images':dict(images.values())}
Path('worker/catalog-art.json').write_text(json.dumps(packed,separators=(',',':'),sort_keys=True)+'\n')
