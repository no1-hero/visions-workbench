"""Compile exact timed, enemy on-hit debuffs from the War of the Visions Buff archive."""
import json
import pathlib
import re
import sys

source = {r['iname']:r for r in json.loads(pathlib.Path(sys.argv[1]).read_text())}
lanes = {347:(1,'healing-power','Healing Power'), 314:(1,'def-pen','DEF Piercing Rate'),
    319:(1,'spr-pen','SPR Piercing Rate'), 321:(1,'slash-pen','Slash Attack Res Piercing Rate'),
    323:(1,'pierce-pen','Pierce Attack Res Piercing Rate'), 325:(1,'strike-pen','Strike Attack Res Piercing Rate'),
    327:(1,'missile-pen','Missile Attack Res Piercing Rate'), 329:(1,'magic-pen','Magic Attack Res Piercing Rate'),
    368:(1,'unit-pen','Unit Attack Res Piercing Rate'), 369:(1,'area-pen','Area Attack Res Piercing Rate'),
    372:(1,'physical-dr-pen','Physical Dmg Reduction Piercing Rate'),
    373:(1,'magic-dr-pen','Magic Dmg Reduction Piercing Rate')}
# These archived decreases are explicitly granted to landed attacks.
# Attack type power (calc 1) is not resistance (calc 3).
lanes.update({192:(1,'brv','Bravery'),158:(1,'crt','Critical Hit Rate'),
    61:(1,'atk-type-1','Slash Attack'),62:(3,'api','Pierce Attack Res'),
    310:(1,'uar','Unit Attack Res'),356:(1,'type-chain-res','Type Chain Res')})
# These exact on-hit lane records use either upkeep encoding. Do not
# admit activation-timing variations for unrelated payloads.
hit_check_one = {62,310,356}
# Only lanes that the triggering hit's damage formula consumes. Timing-6
# wrappers, conditional payloads and distance curves are separate.
opening_lanes = {310:(1,'uar','Unit Attack Res'),311:(1,'aar','Area Attack Res'),
    356:(1,'type-chain-res','Type Chain Res'),357:(1,'element-chain-res','Elemental Chain Res'),
    **{42+i:(3,key,name+' Res') for i,(key,name) in enumerate(zip(
        ('efi','eic','ewi','eea','eth','ewa','esh','eda'),('Fire','Ice','Wind','Earth','Lightning','Water','Light','Dark')))},
    **{61+i:(3,key,name+' Attack Res') for i,(key,name) in enumerate(zip(
        ('asl','api','abl','ash','ama'),('Slash','Pierce','Strike','Missile','Magic')))}}
fields = lambda row: [(k[4:],v) for k,v in row.items() if re.fullmatch(r'type\d+',k)]
def exact(row,rate):
    return row.get('timing')==2 and row.get('chktiming')==2 and row.get('rate') in rate and not any(row.get(k) for k in ['chktgt','conds','continues'])
index = {}
for parent in source.values():
    if not exact(parent,(200,)) or parent.get('turn',0) not in range(1,7):
        continue
    for i,kind in fields(parent):
        if kind!=509 or parent.get('calc'+i)!=30 or parent.get('val'+i+'1',parent.get('val'+i))!=1 or parent.get('tag'+i):
            continue
        child_id=parent.get('id'+i); child=source.get(child_id,{})
        turns=child.get('turn',0)
        # An equivalent wrapper can attach a deterministic pre-damage stat
        # effect. Keep that lane separate from the on-hit index entries.
        prior = child.get('timing')==1 and child.get('chktiming')==1 and child.get('rate') in (None,100) and not any(child.get(k) for k in ['chktgt','conds','continues'])
        checked_on_hit = child.get('timing')==2 and child.get('chktiming')==1 and child.get('rate') in (None,100) and not any(child.get(k) for k in ('chktgt','conds','continues'))
        if not (exact(child,(None,100)) or prior or checked_on_hit) or turns not in range(1,5):
            continue
        rows=[]
        for j,t in fields(child):
            calc,key,name=(1,'crit-dmg-res','Critical Dmg Res') if t==366 else (opening_lanes if prior else lanes).get(t,(None,None,None))
            value=child.get('val'+j+'1',child.get('val'+j))
            if checked_on_hit and t not in hit_check_one or not key or calc!=child.get('calc'+j) or child.get('id'+j) or child.get('tag'+j) or not isinstance(value,int) or not -100<=value<0:
                rows=[]
                break
            rows.append([key,name,value,turns]+(['before'] if prior else []))
        if rows and len({r[0] for r in rows})==len(rows):
            index[child_id]=rows
pathlib.Path(sys.argv[2]).write_text(json.dumps(index,sort_keys=True,separators=(',',':'))+'\n')
print('Compiled',len(index),'deterministic linked debuff payloads.')
