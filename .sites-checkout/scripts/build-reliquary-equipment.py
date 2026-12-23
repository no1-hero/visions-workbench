'''Generate Legendary Reliquary acquisition records from exported game tables.'''
import argparse, hashlib, json, re, zipfile
from pathlib import Path

def generate(source):
    with zipfile.ZipFile(source) as archive:
        quests = json.loads(archive.read('tables/Quests.json'))
        artifacts = {row['iname']: row for row in json.loads(archive.read('tables/Artifact.json'))}
        names = json.loads(archive.read('text/ArtifactName.json'))
        titles = json.loads(archive.read('text/QuestTitle.json'))
    sections = {}
    for quest in quests:
        section = quest.get('sect', '')
        if quest.get('type') != 32 or not re.fullmatch(r'SE_WQ_\d+_\d+', section):
            continue
        rewards = quest.get('c_rewards', [])
        # The wave that awards the actual equipment also grants the SSR
        # Reliquary tempering material. Later waves give upgrade ITEM IDs.
        if not any(re.fullmatch(r'IT_NBLWPN_\d+_SSR', r.get('item', '')) for r in rewards):
            continue
        for reward in rewards:
            item = reward.get('item', '')
            if reward.get('type') != 1 or not item.startswith('AF_'):
                continue
            if item not in artifacts or item not in names:
                raise ValueError(f'Unresolved Reliquary artifact {item}')
            rows = sections.setdefault(section, {})
            rows[item] = dict(name=names[item], quest=quest['iname'],
                              wave=titles.get(quest['iname'], 'Wave reward'))
    if not sections:
        raise ValueError('No verified Reliquary award waves found')
    items = {}
    for section, rows in sorted(sections.items()):
        for artifact, row in sorted(rows.items()):
            if artifact in items:
                raise ValueError(f'Duplicate Reliquary artifact: {artifact}')
            items[artifact] = dict(section=section, **row)
    return dict(sourceSha256=hashlib.sha256(Path(source).read_bytes()).hexdigest(), items=items)

if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('archive', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    args.output.write_text(json.dumps(generate(args.archive), ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
