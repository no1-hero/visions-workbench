"""Project Esper elements and linked, localized Evocation Magic."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('archive', type=Path)
archive = parser.parse_args().archive
espers = json.loads(gzip.decompress(Path('worker/api-data/team-rules.json.gz').read_bytes()))['espers']
with ZipFile(archive) as source:
    units = {unit['iname']: unit for unit in json.loads(source.read('tables/Unit.json'))}
    skills = {skill['iname']: skill for skill in json.loads(source.read('tables/Skill.json'))}
    names = json.loads(source.read('text/SkillName.json'))
    descriptions = json.loads(source.read('text/SkillExpr.json'))
by_id = {}
evocation = {}
for esper_id in sorted(espers):
    unit = units.get(esper_id, {})
    if unit.get('type') == 1:
        elements = unit.get('elem') or []
        by_id[esper_id] = sorted(set(code for code in elements if type(code) is int and 0 <= code <= 8))
        skill_id = unit.get('atkskl')
        if skill_id not in skills or not names.get(skill_id) or not descriptions.get(skill_id):
            raise ValueError(f'{esper_id}: missing localized Evocation Magic for {skill_id}')
        evocation[esper_id] = {'id': skill_id, 'name': names[skill_id], 'description': descriptions[skill_id]}
data = {'sourceSha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'elementById': by_id, 'evocationById': evocation}
Path('worker/esper-catalog.json').write_text(json.dumps(data, separators=(',', ':'))+'\n')
print(f'Projected elements and evocations for {len(by_id)} Espers.')
