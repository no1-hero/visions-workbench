"""Extract all direct Boost children, retaining their encoded fields and conditions."""
import json
import pathlib
import sys
rows=json.loads(pathlib.Path(sys.argv[1]).read_text())
refs={r.get('id'+k[4:]) for r in rows for k,v in r.items()
      if k.startswith('type') and v==559 and r.get('calc'+k[4:])==30}
out={r['iname']:{k:v for k,v in r.items() if k!='iname'} for r in rows if r['iname'] in refs}
pathlib.Path(sys.argv[2]).write_text(json.dumps(out,separators=(',',':'),sort_keys=True)+'\n')
print(f'{len(out)} direct Boost child records')
