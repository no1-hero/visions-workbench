"""Rebuild the archive projections in isolation and check every indexed record."""
import gzip
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

repo = Path(__file__).resolve().parents[1]
source = Path(sys.argv[1]).resolve(strict=True)
entries = ('units','abilities','effects','equipment','vision-cards')
with TemporaryDirectory() as scratch:
    directory = Path(scratch)
    (directory / 'worker').mkdir()
    shutil.copyfile(repo / 'worker/roster.json', directory / 'worker/roster.json')
    subprocess.run([sys.executable, str(repo/'scripts/build-api-data.py'), str(source)],
                   cwd=directory, check=True, env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
    for name in entries:
        relative = Path('worker/api-data') / f'{name}.json.gz'
        read = lambda file: json.loads(gzip.decompress(file.read_bytes()))
        original, rebuilt = read(repo / relative), read(directory / relative)
        if original != rebuilt:
            bad = sorted(k for k in original.keys() | rebuilt.keys() if original.get(k) != rebuilt.get(k))
            raise SystemExit(f'{name}: {len(bad)} mismatches, first: {bad[:8]}')
        print(f'{name}: {len(rebuilt)} records match the archive projection')
