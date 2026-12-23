"""Generate the compact Esper board snapshot from a verified game archive."""
import gzip,hashlib,json,re,sys
from pathlib import Path
from zipfile import ZipFile
p=Path(sys.argv[1])
with ZipFile(p) as z:
 def table(name):
    return {x['iname']:x for x in json.loads(z.read('tables/'+name+'.json'))}
 boards,units,levels,extra,recipes,buffs=map(table,('NetherBeastAbilityBoard','Unit','NBeastLvTbl','NBeastAddMaxSpTbl','NBeastAwakeRecipe','Buff'))
 extra={x['nb_lv_tbl']:x for x in extra.values()}
 names=json.loads(z.read('text/BuffName.json'))
 def build(key, board):
    series=units[key]['nb_lv_tbl']
    budgets=[]
    cumulative=0
    for stage,recipe in enumerate(recipes[key]['awakes'],1):
        level=recipe['lvcap']
        field='awake'+str(stage)
        cumulative+=sum(row.get('sp',0) for row in levels[series][field][:level])
        budgets.append([level,cumulative,sum(row.get('sp',0) for row in extra[series][field] if row['lv']<=level)])
    nodes=[]
    for node in board['panels']:
        ref=node['value']
        buff=buffs.get(ref,{})
        effects=[]
        for key,value in buff.items():
            if not re.fullmatch(r'type\d+',key):continue
            i=key[4:]
            effects.append([value,buff.get('calc'+i),buff.get('val'+i+'1',buff.get('val'+i)),buff.get('id'+i)])
        nodes.append([node['panel_id'],node['sp'],node.get('unlock_awake',1),ref,effects,names.get(ref)])
    return {'t':series,'budgets':budgets,'nodes':nodes,'lines':[x['line_id'] for x in board['lines']]}
 data={'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'boards':{k:build(k,b) for k,b in boards.items()}}
 Path('worker/api-data/esper-boards.json.gz').write_bytes(gzip.compress(json.dumps(data,separators=(',',':')).encode(),mtime=0))
