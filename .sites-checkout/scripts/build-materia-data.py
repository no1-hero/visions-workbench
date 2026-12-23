"""Project the public WotV-Calc JP materia export into the Workshop's max-roll catalog."""
import hashlib,json,gzip,re,sys
from zipfile import ZipFile
from pathlib import Path
raw=Path(sys.argv[1]).read_bytes()
data=json.loads(raw)
game_path=Path(sys.argv[2])
with ZipFile(game_path) as archive:
    game_skills={row['iname']:row for row in json.loads(archive.read('tables/Skill.json'))}
    game_buffs={row['iname']:row for row in json.loads(archive.read('tables/Buff.json'))}
allowed_calcs={'fixe':1,'percent':2,'resistance':3}
# The game Skill and Buff rows are the authority for cap and effect values.
# Calc provides the English type keys and the per-UR-stone eligibility/ranges.
for entry in data['skills']:
    skill=game_skills[entry['dataId']]
    values=[]
    for effect in skill.get('s_buffs',[]):
        buff=game_buffs[effect]
        for key in buff:
            if not re.fullmatch(r'type\d+',key):
                continue
            j=key[4:]
            values.append((buff['calc'+j],buff.get('val'+j),buff.get('val'+j+'1',buff.get('val'+j))))
    calc_values=[(allowed_calcs[e['calcType']],e['minValue'],e['maxValue']) for e in entry['effects']]
    if values!=calc_values or skill['cap']!=entry['maxLevel']:
        raise ValueError('Materia record differs from the game archive: '+entry['dataId'])

stat={'HP':'hp','TP':'mp','AP':'ap','ATK':'atk','MAG':'mag','DEF':'def','SPR':'mnd','AGI':'spd','DEX':'dex','LUCK':'luk','ACCURACY':'hit','EVADE':'avd','CRITIC_RATE':'crt','CRITIC_EVADE':'crta'}
def fixed(value):
    return value[-1] if isinstance(value,list) else value
records={}
for m in data['materia']:
    t=m['types'][0]
    stats={}
    for row in [*t['mainStat'],*(t.get('subStats',[[]])[-1])]:
        key=stat.get(row['type'])
        if key: stats[key]=stats.get(key,0)+fixed(row['max'])
    records[m['dataId']]={'slot':m['slots'][0],'rarity':m['rarity'],'group':t['group'],'stats':stats,'skills':t['skills'],'maxSkill':m['maxSkill'],
        'reference':{'image':m['image'],'mainStat':t['mainStat'],'subStats':t['subStats']}}
skills={}
for s in data['skills']:
    rows=[]
    for e in s['effects']:
        if e.get('target')!='self' or not e.get('type'):continue
        v=e.get('maxValue',e.get('value',e.get('minValue')))
        if isinstance(v,(int,float)):rows.append([e['type'],e.get('calcType','fixe'),v])
    skills[s['dataId']]=rows
out={'source':'https://wotv-calc.com/JP/other/materia','url':'https://wotv-calc.com/api/jp/materia/_.json','sha256':hashlib.sha256(raw).hexdigest(),'gameSha256':hashlib.sha256(game_path.read_bytes()).hexdigest(),
     'stones':records,'sets':{g['dataId']:g['bonus'] for g in data['materiaGroup']},'skills':skills,
     'skillReference':{s['dataId']:{'maxLevel':s['maxLevel'],'effects':s['effects']} for s in data['skills']}}
Path('worker/api-data/materia.json.gz').write_bytes(gzip.compress(json.dumps(out,separators=(',',':')).encode(),mtime=0))
