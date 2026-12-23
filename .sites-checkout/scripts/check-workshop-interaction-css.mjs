import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const css = (await readFile(new URL('../worker/style.css', import.meta.url), 'utf8'))
  .replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)]
  .map(([, selector, declarations]) => ({selector:selector.trim(), declarations}));
const lockViewport = /(?:^|;)\s*(?:height|max-height|block-size|max-block-size)\s*:\s*(?:calc\()?100(?:d|s|l)?vh/i;
const nestedScroll = /(?:^|;)\s*overflow(?:-y|-block)?\s*:\s*(?:auto|scroll|hidden|clip)\b/i;
const pane = /\.client-columns\s*>\s*\[role=|\.client-(?:summary|inspector)(?![-\w])\s*(?:,|$)|\.client-frame\.wotv-report(?![-\w])\s*(?::not\([^)]*\))?$|(?:html|body):has\([^)]*\.unit-canvas/;

for (const rule of rules.filter(({selector})=>pane.test(selector))) {
  assert.doesNotMatch(rule.declarations, lockViewport, rule.selector+' should grow with the document');
  assert.doesNotMatch(rule.declarations, nestedScroll, rule.selector+' should not own a content scrollbar');
}
const formationList = rules.find(({selector})=>selector==='.formation-card .formation-right .formation-ability-report');
assert.ok(formationList);
assert.doesNotMatch(formationList.declarations, /max-(?:height|block-size)|overflow-y|scrollbar-gutter/);
const sticky = rules.find(({selector,declarations})=>selector==='.dossier-style .client-inspector .client-commandbar'&&/position:sticky/.test(declarations));
assert.ok(sticky,'desktop dossier keeps its section controls reachable');
assert.match(css,/\.client-modal-body\s*\{overflow:auto/,'Stats Details keeps its one modal scroller');
assert.match(css,/outline:2px solid var\(--workshop-focus\)/,'shared keyboard focus indicator');
assert.match(css,/--workshop-control-min:2\.75rem/,'coarse pointer controls receive 44px targets');
console.log('Workshop dossier, Formation, modal, and shared interaction CSS contracts passed.');
