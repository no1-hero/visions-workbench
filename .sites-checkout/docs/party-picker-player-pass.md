# Party Builder and Formation: SLU + PFU

The same-line pass keeps search labels, selectors, page counts, and equipped markers together. The full picker now has a visible arrow in Builder, where touch users previously needed either a keyboard shortcut or knowledge of the inline search. Formation still opens the same picker from the corresponding tile. No calculation or balance rules changed.

The items below are ten checks per category for **each** surface. Bold indicates a change in this pass. Other entries are existing behaviors reviewed in source or existing regressions unless marked follow-up. A check is not a claim that an independent change was needed.

## Friction

| # | Party Builder | Formation View |
|---|---|---|
| 1 | **Gear filters reachable by a visible arrow** | Gear tile opens the full picker directly |
| 2 | **Main and Sub VC arrows bypass the inline suggestions** | Main and Sub VC have separate tile targets |
| 3 | **One Tab stop in the full VC/Esper results** | **Same keyboard behavior inside the Formation picker** |
| 4 | **Jump to the equipped result without changing it** | **Same jump control when the equipped result is visible** |
| 5 | Search invalidates older in-flight results | Switching tiles preserves independent searches |
| 6 | Enter applies the sole matching result | Escape exits the picker without an equip |
| 7 | Reset clears local search and filters | Reset stays local to the open slot |
| 8 | Selected multi-type gear updates on type change | Gear type changes use the same builder mutation |
| 9 | Clear unit and Undo restore the entire slot | Portrait X uses the shared unit clear path |
| 10 | Invalid edits keep the last usable draft | Direct gear picker closes back to the originating tile |

## Readability and clarity

| # | Party Builder | Formation View |
|---|---|---|
| 1 | **Search labels name the item kind** | **Same contextual labels in nested dialogs** |
| 2 | **Title and Close/Remove occupy separate wrap groups** | **No title squeezed between destructive and Close actions** |
| 3 | **Collapsed equipment filters show the active count** | **Same count when coming from a gear tile** |
| 4 | **Equipped and Current unit badges distinguish the state** | **Same explicit equipped badge, not color alone** |
| 5 | **Page position and navigation sit together** | **No empty pager for one-page results** |
| 6 | **VC art, name, and metadata align in two columns** | **Card detail remains next to art in narrow tiles** |
| 7 | Cost data stays distinct from eligibility | **Cost label/value pairs stay together in the footer** |
| 8 | Subjob, two supports, and reaction share a control treatment | Equivalent condensed rows remain separately editable |
| 9 | Full names remain in the selection dialogs | **Stat delta signs and digits stay together** |
| 10 | Invalid choices link to the affected unit | Unknown totals still use a dash, with estimates labeled |

## Content definitions and accuracy

| # | Party Builder | Formation View |
|---|---|---|
| 1 | **VC cost comes from its own archive record** | **Same card cost, not a value inferred from rarity** |
| 2 | **Holo Mastery marked from mastery ID** | **Same distinction in both card slots** |
| 3 | **Elder eligibility marked only for eligible sub-slot cards** | **Holo cards never receive the Elder badge** |
| 4 | **Equipment reference explains highest recorded upgrade** | **Default picker and reference agree on the meaning of highest** |
| 5 | Exact +6 remains separate from highest available | Same filter logic and record IDs |
| 6 | The full VC list remains untruncated | Neither VC slot drops options on a bogus page number |
| 7 | Gear results exclude cosmetics and mismatching slot types | TMR duplicates still excluded for active slots only |
| 8 | Catalog filter stats remain distinct from the selected roll | Equipped type remains tied to the selected gear ID |
| 9 | Same-unit changes preserve custom reincarnation | New-unit defaults remain source-backed |
| 10 | No stat formula changed or was re-certified by this pass | Known and estimated totals remain distinguished |

## Quality of life

| # | Party Builder | Formation View |
|---|---|---|
| 1 | **Long VC lists scroll without losing search and Close** | **Same independently scrollable VC list** |
| 2 | **Filters and page changes clear obsolete result actions** | **No stale jump or pagination after a slot switch** |
| 3 | Full-list search keeps lazy card art | All 330 cards remain available |
| 4 | Saved gear filters are scoped to slot and unit | Switching views does not write picker filtering into the build |
| 5 | Inline search still works beside full-picker arrows | Save and Load remain separate actions |
| 6 | Gear reference link carries filter parameters | Useful catalog handoff remains in the gear picker |
| 7 | Portable JSON and compact party links unchanged | Copy party link is still left of Close in the popup |
| 8 | Visible Stats Details still opens the dedicated report | Stats Details stays separate from ability editing |
| 9 | Follow-up: undo for a single removed item | Follow-up: duplicate a saved formation without loading |
| 10 | Follow-up: compare old vs incoming slots during import | Follow-up: portable backup of the named save library |

### Space cleanup

Empty and filled cards no longer inherit the height of their tallest neighbor. Hidden field errors do not reserve lines across the roster. Formation tile names only take a second line when they need it; tiles in the same row still line up. Panel padding and title, footer, and section gaps are tighter without reducing the picker button hit areas.

Vision Card choices use the same party, bestowed, and granted-ability report as the catalog. In Formation the responsive result grid collapses empty columns, so a single card uses the full result lane; art has its own full-bleed frame with recipient portraits in a horizontal strip below it. On phones the results and their mechanics stack without introducing another scroll region. Dossier choices share the card treatment without changing selection logic.

Formation’s unit choices use one icon facet each for elements and main job groups. Any/All is independent per facet, with Any the default for elements and All for job groups. Rarity, cost, relation, portrait, and kit effects live in More unit filters.

Formation card results use the card's canonical display name, not the picker value. Cards with recipient portraits do not repeat recipient names beneath every party-effect group; the exact recipient mapping remains in the group’s tooltip and accessible text. Cards without the portrait context and the full reference report keep their recipient labels.

Artwork is packaged into lazily decoded compressed shards, not one huge JS object evaluated at Worker startup. Both the public image URLs and bytes are unchanged; `check-art-buckets.mjs` checks original-byte parity for card, unit, custom and splash art.

Esper stat searches can use a board result. `Aim 22` means at least 22 board Accuracy; the Stat rule field supports exact comparisons. Combined conditions must hold on one affordable connected selection at maximum awakening. The catalog reports SP for a matching route. In a loadout picker, selecting a board-stat result equips that route. Retain nodes already on the same Esper if the combined route validates against the same filter, awakening and SP budget; otherwise change nothing. Unit percentage modifiers stay separate from raw Esper stats.

A unit card uses one keyboard-ordered group for its footer actions. Keep the compact row when the buttons fit; at smaller widths wrap full buttons without converting them into full-row controls.
