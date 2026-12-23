"""Compile deterministic, timed on-attack removal payloads from the private Buff table."""
import json
import pathlib
import re
import sys
rows={x['iname']:x for x in json.loads(pathlib.Path(sys.argv[1]).read_text())}
names={95:'haste',104:'reraise',105:'protect',106:'shell',113:'courage',142:'dispel',517:'physical-boost',518:'magic-boost',
    83:'ap-auto-restore',364:'distance:physical',365:'distance:magical',527:'stat:pdr',
    528:'stat:mdr',532:'wide:physical',533:'wide:magical',509:'attack-grants'}
index={}
for p in rows.values():
    if p.get('timing')!=2 or p.get('chktiming')!=2 or p.get('rate')!=200 or not p.get('turn') or p.get('chktgt') or p.get('conds') or p.get('continues'):
        continue
    for field,t in p.items():
        if t!=509 or not re.fullmatch(r'type\d+',field):
            continue
        i=field[4:]
        if p.get('calc'+i)!=30 or p.get('val'+i+'1',p.get('val'+i))!=1 or p.get('tag'+i):
            continue
        child_id=p.get('id'+i); c=rows.get(child_id,{})
        if c.get('timing') not in (1,2) or c.get('chktiming') not in (1,2) or c.get('rate') not in (None,100) or any(c.get(k) for k in ('turn','chktgt','conds','continues')):
            continue
        compiled=[]
        for f,kind in c.items():
            if not re.fullmatch(r'type\d+',f):
                continue
            j=f[4:]
            if (c.get('chktiming')==2 and kind not in (83,364,365,527,528,532,533,509)) or kind not in names or c.get('id'+j) or c.get('tag'+j) or c.get('calc'+j) not in ((31,32) if kind in (364,365) else (32,) if kind==142 else (31,)):
                compiled=[]
                break
            if names[kind] not in compiled:
                compiled.append(names[kind])
        if compiled:
            index[child_id]=['before' if c['timing']==1 else 'after',compiled]
pathlib.Path(sys.argv[2]).write_text(json.dumps(index,sort_keys=True,separators=(',',':'))+'\n')
print(f'{len(index)} deterministic removal payloads')
