"""Project Unit.birth values into player-facing Relation tags for the Workshop."""
import argparse
import json
import zipfile
from pathlib import Path

# Current server codes, checked against named unit records and client labels.
# Birth.json order is not the numeric code. Code 50 is unconfirmed and stays unlabeled.
# Code 49 verified from the in-game Relation label on Jayden, Rainbow Wanderer.
LABELS = {
    1: 'Yezagh', 2: 'Leonis', 3: 'Hourne', 4: 'Fennes', 5: 'Wezette', 6: 'Crystal Sanctum',
    7: 'Ariale', 8: 'Rundall', 9: 'Saiga', 10: 'Rubeus', 11: 'Ovis', 12: 'Heindler',
    13: 'FFBE', 14: 'Final Fantasy I', 17: 'Final Fantasy IV', 18: 'Final Fantasy V',
    19: 'Final Fantasy VI', 20: 'Final Fantasy VII Remake', 21: 'Final Fantasy VIII',
    22: 'Final Fantasy IX', 23: 'Final Fantasy X', 26: 'Final Fantasy XIII',
    27: 'FFXIV: Shadowbringers', 28: 'Final Fantasy XV', 29: 'Final Fantasy Tactics',
    30: 'Gouga', 31: 'NieR:Automata', 32: 'Lykeros', 33: 'Tomb Raider',
    34: 'Farplane', 35: 'Persona 5 Royal', 36: 'Dragon Quest Tact',
    37: 'FFVII Remake Intergrade', 38: 'Servant of the Void', 39: 'Fullmetal Alchemist',
    40: "Ashen King's Army", 41: 'FFVII Advent Children', 42: 'Empire',
    43: 'Trials of Mana', 44: 'Sanctum Curia', 45: 'Final Fantasy X-2',
    46: 'Final Fantasy VII Rebirth', 47: 'Valkyrie Profile', 48: 'Lightning Returns: FFXIII', 49: 'Ardra Fleet',
    54: 'Unaffiliated',
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('archive')
args = parser.parse_args()
with zipfile.ZipFile(args.archive) as archive:
    records = json.loads(archive.read('tables/Unit.json'))
units = {r['iname'].lower().replace('_', '-'): r['birth'] for r in records
         if r.get('type') == 0 and isinstance(r.get('birth'), int)}
roster = json.loads(Path('worker/roster.json').read_text())
assert all(r['slug'] in units for r in roster), 'Roster unit is missing a raw birth record'
Path('worker/roster-relations.json').write_text(json.dumps({
    'labels': LABELS, 'units': {r['slug']: units[r['slug']] for r in roster},
    # Workshop display overrides only; archive birth codes stay unchanged.
    'overrides': {
        'un-lw-p-strn-10': 'Leonis',
        'un-ff7-p-sprt': LABELS[20],  # Hero groups original Sephiroth with the Remake roster.
    },
}, ensure_ascii=False, indent=2) + '\n')
