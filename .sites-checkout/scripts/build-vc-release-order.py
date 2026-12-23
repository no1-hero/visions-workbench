"""Match a saved WOTV-Calc JP catalog, ordered newest first, to archive card icons."""
import argparse
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from zipfile import ZipFile

cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument('archive', type=Path)
cli.add_argument('saved_cards', type=Path)
args = cli.parse_args()
raw = args.saved_cards.read_bytes()
html = raw.decode('utf-8')
if not re.search(r'class="ng-value">[^<]*(?:<!---->\s*)?Release Date', html):
    raise ValueError('Expected a catalog saved with Release Date selected')
if not re.search(r'class="ng-value">[^<]*(?:<!---->\s*)?Descending', html):
    raise ValueError('Expected descending release order')
class Catalog(HTMLParser):
    active = False
    def __init__(self):
        super().__init__()
        self.icons = []
    def handle_starttag(self, tag, attrs):
        at = dict(attrs)
        if tag == 'a':
            self.active = bool(re.fullmatch(r'https://wotv-calc\.com/JP/cards/[^/?#]+', at.get('href','')))
        if self.active and tag == 'img' and 'itemImg' in at.get('class','').split():
            leaf = at.get('src','').rsplit('/', 1)[-1].lower()
            if leaf.endswith('_card.webp'):
                self.icons.append(leaf)
    def handle_endtag(self, tag):
        if tag == 'a':
            self.active = False
catalog = Catalog()
catalog.feed(html)
with ZipFile(args.archive) as archive:
    cards = json.loads(archive.read('tables/VisionCard.json'))
icon_key = lambda card: card['icon'].lower()+'_card.webp'
occurrences = Counter(map(icon_key, cards))
snapshot_occurrences = Counter(catalog.icons)
ids = {icon_key(card):card['iname'] for card in cards if occurrences[icon_key(card)]==1}
ranks = {ids[icon]:rank for rank, icon in enumerate(catalog.icons)
         if icon in ids and snapshot_occurrences[icon]==1}
if len(ranks)<250:
    raise ValueError(f'Too few exact unique card images matched: {len(ranks)}')
Path('worker/vc-release-order.json').write_text(json.dumps({
    'source':'https://wotv-calc.com/JP/cards',
    'snapshotSha256':sha256(raw).hexdigest(), 'ranks':ranks
}, separators=(',', ':'))+'\n')
print(f'{len(ranks)} of {len(cards)} game cards matched by exact unique art key.')
