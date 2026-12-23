"""Render a player-readable report from the local Map Browser audits."""
import collections
import gzip
import json
import pathlib
import re
import sys

baseline, final = [json.loads(pathlib.Path(p).read_text()) for p in sys.argv[1:3]]
out = pathlib.Path(sys.argv[3])
units = json.load(gzip.open('worker/api-data/units.json.gz'))
def label(unit):
    row=units.get(unit,{})
    for name in (row.get('displayName'),row.get('name'),row.get('nameEn'),(row.get('workshop') or {}).get('title')):
        if isinstance(name,str) and name and not name.startswith('UN_'):
            return name
    return None

def state(row):
    return 'blocked' if not row['eligible'] else 'partial' if row['partial'] else 'modeled'
def clean(text):
    return re.sub(r'\s+',' ',str(text)).strip().replace('|','/')
summary = final['summary']; count = summary['alwaysBlocked']+summary['partlyModeled']
previous = {r['id']:state(r) for r in baseline['actions']}
delta = collections.Counter((previous.get(r['id'],'new'),state(r)) for r in final['actions'])
lines = ['# Map Browser v5.09: remaining action coverage','',
    f"**{count:,} incomplete** ({summary['alwaysBlocked']:,} blocked, {summary['partlyModeled']:,} partial), out of {summary['actions']:,} distinct roster actions.",
    f"**{delta['blocked','modeled']+delta['partial','modeled']:,} newly complete** against the local v5.08 baseline; {delta['blocked','partial']:,} additional actions run with unresolved riders.",
    f"Execution smoke: {summary['smokePassed']:,}/{summary['smokeCases']:,}. A passing execution fixture does not prove all effects or all legal battle states.",'',
    '## What still needs a behavior decision','',
    '- **Ignis, Mark:** archive uses the Slash resistance lane, while earlier guidance suggested a non-elemental, untyped follow-up. No Slash Attack bonus or chain effects are counted. Does Slash Resistance mitigate it?',
    '- **Vivi, Banishing Barrier / Noctis, Warp-Bash:** archive identifies a fixed damage amount. The publisher description does not establish whether capacity is consumed across hits or resets for each hit, or how overflow interacts with other protection.',
    '- **Biggs, Grudging Blow / Glaciela (Sea God’s Maiden), Poseidon Piercer:** the damage-received counter needs an event definition (individual damaging hits, resolved commands, or other damage events).',
    '- **Y’shtola, Aetherial Manipulation:** this archived landing mode differs from the known Hayate mode. The remaining unknown is which occupied/empty tiles are selectable and precisely where the caster lands.',
    '- **2P, Evade Counter / Lightning, Countersiphon:** the simulator still needs equipped-reaction triggering and ordering. The archive alone does not prove the interactions for overlapping triggers. This is distinct from the already confirmed rule that non-guaranteed damage follows accuracy.',
    '- **Gladiolus, Tempest / Tifa, Overpower+:** archived footprints and displayed text disagree. Retain the confirmed movement rules; the remaining question is which footprint the current server build actually uses.',
    '',
    'The list below is grouped by audit outcome. An action can have several gaps. Missing code and unconfirmed rules are both tracked; an unclassified component means its archived operation still needs mapping, not that the underlying game behavior is inherently unknowable. Unit names are examples from roster fixtures, not an exhaustive list of loadouts.',
    '']
for group in ('blocked','partial'):
    lines.extend(['## '+group.capitalize(),''])
    seen=collections.Counter()
    for row in sorted((a for a in final['actions'] if state(a)==group),key=lambda a:(a['name'].strip().casefold(), a['id'])):
        name=clean(row['name'])
        samples=[x for k in row.get('examples',[]) if (x:=label(k))]
        owners=' / '.join(dict.fromkeys(samples))
        title=name+(f' ({owners})' if owners else '')
        seen[title]+=1
        if seen[title]>1: title+=f' [variant {seen[title]}]'
        raw=final.get('unverifiedComponents',{}).get(row['id'],[])
        reasons=[]
        reasons.extend(row['blockerReasons'] if group=='blocked' else row['partialReasons'])
        for entry in raw:
            if entry['effect']=='Primary blocker' or entry.get('coverage')=='modeled': continue
            phase=entry['phase'].replace('-',' ')
            reasons.append(f"{entry['effect']} ({phase}; {entry['recipient'].lower()})"+(f": {entry['reason']}" if entry.get('reason') else ''))
        message='; '.join(dict.fromkeys(clean(r) for r in reasons))
        lines.append(f"- **{title}**: {message or 'Not fully certified; this fixture produced no more specific reason.'}")
    lines.append('')
out.write_text('\n'.join(lines)+'\n')
