"""Replace existing roster thumbnails with larger, exactly named unit art from the supplied 7z."""
import ctypes as c
import io
import json
import re
import sys
from pathlib import Path
from PIL import Image

archive = Path(sys.argv[1])
art = Path('worker/art')
known = {v.get('art') for v in json.loads(Path('worker/visuals.json').read_text()).values()}
library = c.CDLL('libarchive.so.13')

def bind(name, result, *args):
    fn = getattr(library, name)
    fn.argtypes, fn.restype = args, result
    return fn

P, S, I = c.c_void_p, c.c_char_p, c.c_int
handle = bind('archive_read_new', P)()
bind('archive_read_support_format_7zip', I, P)(handle)
assert bind('archive_read_open_filename', I, P, S, c.c_size_t)(handle, bytes(archive), 65536) == 0
next_entry = bind('archive_read_next_header', I, P, c.POINTER(P))
name = bind('archive_entry_pathname', S, P)
size = bind('archive_entry_size', c.c_int64, P)
read = bind('archive_read_data', c.c_ssize_t, P, P, c.c_size_t)
skip = bind('archive_read_data_skip', I, P)
entry = P()
upgraded = {}
while True:
    status = next_entry(handle, c.byref(entry))
    if status == 1:
        break
    if status != 0:
        raise ValueError('Cannot read portrait archive')
    match = re.fullmatch(r'Units - WOTV-CALC_files/([a-z0-9_]+)_card\.webp', name(entry).decode())
    file = match[1] + '.webp' if match else None
    count = size(entry)
    if not file or file not in known or not (0 < count <= 100_000):
        skip(handle)
        continue
    target = art / file
    if not target.is_file():
        skip(handle)
        continue
    data = c.create_string_buffer(count)
    offset = 0
    while offset < count:
        chunk = read(handle, c.cast(c.byref(data, offset), P), count - offset)
        if chunk <= 0:
            raise ValueError('Truncated portrait: '+file)
        offset += chunk
    img = Image.open(io.BytesIO(data.raw))
    if img.format != 'WEBP' or img.width*img.height > 256*256:
        raise ValueError('Unexpected portrait: '+file)
    with Image.open(target) as old:
        if img.width*img.height <= old.width*old.height:
            continue
    # Keep the supplied pixel dimensions. Optimize only encoding for the loaded browser.
    out = io.BytesIO()
    img.save(out, 'WEBP', quality=74, method=3)
    upgraded[file] = (img.size, len(out.getbuffer()) - target.stat().st_size)
    target.write_bytes(out.getvalue())
bind('archive_read_free', I, P)(handle)
print(f'Upgraded {len(upgraded)} existing thumbnails, +{sum(x[1] for x in upgraded.values()):,} encoded bytes')
