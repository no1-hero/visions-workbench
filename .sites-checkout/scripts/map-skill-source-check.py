"""Find exact archive records plus WOTV-CALC Unit → Skills lookup queries."""
import argparse
import gzip
import json
import re

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('unit')
p.add_argument('skill')
p.add_argument('--version',choices=('GL','JP'),default='GL')
args=p.parse_args()
load=lambda n:json.load(gzip.open('worker/api-data/'+n+'.json.gz'))
units, abilities, effects=load('units'),load('abilities'),load('effects')
normalize=lambda s:' '.join(re.sub(r'[^\w]+',' ',s.casefold()).split())
matches=[r for r in units.values() if r['id']==args.unit or normalize(r['name'])==normalize(args.unit)]
if len(matches)!=1:
    raise SystemExit('Use an exact unit name or variant: '+', '.join(r['name'] for r in matches))
u=matches[0]
resolved=u.get('resolvedAbilityIds',{})
ids=set(resolved)|set(u.get('abilityIds',[]))|set(u.get('archive',{}).get('abilityIds',[]))|set(u.get('formationAbilityIds',{}).get('mainActives',[]))
keys=sorted(ids|{resolved.get(i,i) for i in ids})
rows=[abilities[k] for k in keys if k in abilities and (k==args.skill or normalize(abilities[k]['name'])==normalize(args.skill))]
if not rows:
    raise SystemExit('No matching equipped skill record found. Check the unit and skill names/variant.')
base='https://wotv-calc.com'+('/JP' if args.version=='JP' else '')
terms=[f'site:wotv-calc.com/{("JP/" if args.version=="JP" else "")}units "{u["name"]}" "{args.skill}"']
# This is a search query, not a guessed unit slug. A sibling record is a search lead only.
terms.append(f'site:wotv-calc.com "{args.skill}" "for" "turns"')
terms.append(f'site:wotv-calc.com "Debuff Resistance" "Activation Time" "{args.skill}"')
def traverse(ref,recipient,context=()):
    if ref in context or len(context)>=12:return []
    data=effects.get(ref)
    if data:
        d=data['data']
        fields=[{'label':{42:'Fire Attack',43:'Ice Attack',44:'Wind Attack',45:'Earth Attack',46:'Lightning Attack',
          47:'Water Attack',48:'Light Attack',49:'Dark Attack',183:'Attack Ability Activation Time',
          184:'Non-Attack Ability Activation Time',200:'Debuff Resistance',363:'Debuff Weakening'}.get(t),
          'type':t,'calculation':d.get('calc'+k[4:]),'amount':d.get('val'+k[4:]+'1',d.get('val'+k[4:]))}
          for k,t in d.items() if re.fullmatch(r'type\d+',k)]
        own={'recipient':recipient,'archiveTurns':d.get('turn'),'phase':d.get('timing'),
             'checkPhaseCode':d.get('chktiming'),'baseChance':d.get('rate'),'conditions':d.get('conds',[]),
             'fields':fields}
        return [own]+[n for k,r in d.items() if re.fullmatch(r'id\d+',k) and r
                      for n in traverse(r,recipient,context+(ref,))]
    child=abilities.get(ref)
    if child:
        return [n for side,targets in child.get('effectIds',{}).items() for r in targets
                for n in traverse(r,'Caster' if side=='self' or child['data'].get('target')==0 else 'Affected target',context+(ref,))]
    return [{'recipient':recipient,'note':'Effect record unavailable'}]
out={'unit':u['name'],'lookupRegion':args.version,'archiveSource':'Workshop archive; regional variants must be checked separately','unitBrowser':base+'/units',
 'searchOrder':['Unit → Skills on WOTV-CALC','Google indexed excerpt for exact skill','Wayback snapshot if needed'],
 'searchQueries':terms,
 'skills':[{'name':r['name'],'variant':'Archived base; equipped upgrade exists' if resolved.get(r['id'],r['id'])!=r['id'] else 'Equipped archive record',
            'localizedDescription':r['description'],
            'archiveEffects':[n for side,refs in r['effectIds'].items() for ref in refs
              for n in traverse(ref,'Caster' if side=='self' or r['data'].get('target')==0 else 'Affected target')]}
           for r in rows]}
print(json.dumps(out,indent=2,ensure_ascii=False))
