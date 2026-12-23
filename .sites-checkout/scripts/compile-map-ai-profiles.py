"""Link playable Unit.ai, buff_pri and debuff_pri to exact archive definitions."""
import gzip
import json
import pathlib
import re
import sys

units = json.load(gzip.open('worker/api-data/units.json.gz'))
rows = json.loads(pathlib.Path(sys.argv[1]).read_text())
priorities = {r['iname']: r['vals'] for r in json.loads(pathlib.Path(sys.argv[2]).read_text())
              if re.fullmatch(r'(DE)?BUFFPRI_[A-Z0-9_]+', r.get('iname', ''))
              and isinstance(r.get('vals'), list) and all(type(x) is int for x in r['vals'])}
profiles = {r['iname']: [r['ai'], r.get('buff_pri'), r.get('debuff_pri')]
            for r in rows if r.get('iname') in units and re.fullmatch(r'AI_[A-Z0-9_]+', r.get('ai') or '')}
pathlib.Path('worker/map-ai-profiles.json').write_text(json.dumps(
    {'units': profiles, 'priorities': priorities}, sort_keys=True, separators=(',', ':')) + '\n')
print(f'{len(profiles)} of {len(units)} roster units have explicit AI profiles; {len(priorities)} unique priority records.')
