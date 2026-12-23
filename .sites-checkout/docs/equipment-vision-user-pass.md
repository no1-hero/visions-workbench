# Equipment catalog and Vision Cards: player-facing passes

Two independent 40-point passes. **Fixed** means changed here; **Pass** means the behavior is present in the current source; **Open** means not changed, unidentified, or needs browser/playtest evidence. P1 = blocked or misleading result; P2 = recurring friction; P3 = smaller improvement. The scope is browsing and selection, not rebalancing game records.

## Equipment catalog (40 checks)

| # | Category | Result | Check |
|---|---|---|---|
| 1 | Friction | P1 Fixed | Recover from missing variants with one link that searches all upgrades and preserves the current filters. |
| 2 | Friction | P2 Fixed | Separate exact +6 from the default preferred-variant view. |
| 3 | Friction | P2 Pass | Search updates without an extra Apply step when scripts are available. |
| 4 | Friction | P2 Pass | Native GET form remains available when scripts are unavailable. |
| 5 | Friction | P2 Pass | Reset is accessible beside catalog controls. |
| 6 | Friction | P2 Pass | Category, rarity, subtype and effect can narrow a long catalog. |
| 7 | Friction | P2 Open | Dependent facets do not show current hit counts or disable impossible combinations. |
| 8 | Friction | P2 Open | Long result sets have no direct page/run navigator outside category grouping. |
| 9 | Friction | P3 Pass | Minimum value is inactive until a stat is selected. |
| 10 | Friction | P3 Open | Keyboard/zoom verification of dense facet controls needs a browser pass. |
| 11 | Clarity | P2 Fixed | Search placeholder shows that upgrade text can be included. |
| 12 | Clarity | P2 Fixed | Explain actual +6 versus fallback +1 and unnumbered equipment. |
| 13 | Clarity | P2 Fixed | Show filtered count against the selected upgrade pool. |
| 14 | Clarity | P2 Fixed | Indicate when more than two effects matched a result. |
| 15 | Clarity | P3 Fixed | Show all indexed subtypes on tiles instead of only the first. |
| 16 | Clarity | P3 Pass | Grouped sort label identifies category and rarity. |
| 17 | Clarity | P3 Pass | Positive and negative amounts retain their displayed signs. |
| 18 | Clarity | P3 Pass | Art missing fallback is labeled. |
| 19 | Clarity | P3 Open | Filter summary does not enumerate active filters at a glance. |
| 20 | Clarity | P3 Open | Compact armor/design terminology could use a player glossary. |
| 21 | Accuracy | P1 Fixed | Distinguish archive types 200 Debuff Reduction Rate and 363 Debuff Weakening, in line with the stat dossier. |
| 22 | Accuracy | P2 Pass | Default tier preference selects actual +6, then +1 when +6 is unavailable. |
| 23 | Accuracy | P2 Pass | Unnumbered records remain in the default pool when they are not lower-tier family versions. |
| 24 | Accuracy | P2 Pass | Exact grade uses the record grade, not the default alias. |
| 25 | Accuracy | P2 Pass | Meaningful stat filters derive from records, not invented columns. |
| 26 | Accuracy | P2 Pass | Missing stat does not sort as a real zero ahead of negative values. |
| 27 | Accuracy | P2 Pass | Effect amount is compared to the indexed numeric value, not a substring. |
| 28 | Accuracy | P2 Pass | Signed and percent search distinguishes an exact effect amount from wording alone. |
| 29 | Accuracy | P2 Pass | Passive scope is distinguished from activated and conditional effects. |
| 30 | Accuracy | P2 Open | Unmapped passives remain outside the searchable effect index; no values invented. |
| 31 | QoL | P2 Pass | Group jumps show item counts. |
| 32 | QoL | P2 Pass | Named effect search has a suggestion list. |
| 33 | QoL | P2 Pass | Name search is accent and apostrophe tolerant. |
| 34 | QoL | P2 Pass | Use slot-agnostic source links to browse item detail from results. |
| 35 | QoL | P3 Pass | Result sorting has stable display-name/record tie breakers. |
| 36 | QoL | P3 Pass | Relevant selected/sorted stat is visible on result cards. |
| 37 | QoL | P3 Pass | Effect result cards show the matched source scope. |
| 38 | QoL | P3 Open | No compare tray or side-by-side equipment comparison. |
| 39 | QoL | P3 Open | No per-item upgrade-family drilldown directly from the grid. |
| 40 | QoL | P3 Open | No saved equipment filter preset beyond the URL. |

## Vision Card catalog (40 checks)

| # | Category | Result | Check |
|---|---|---|---|
| 1 | Friction | P1 Fixed | Granted-ability filter now matches actual VisionAction records rather than unit command types. |
| 2 | Friction | P2 Fixed | Zero matches provides card-specific recovery for name and job-group filters. |
| 3 | Friction | P2 Pass | Catalog rarity filters and searches without restarting on each selection. |
| 4 | Friction | P2 Pass | Rarity group jumps skip long scrolling. |
| 5 | Friction | P2 Pass | Search and rarity controls are outside the advanced section. |
| 6 | Friction | P2 Pass | Job-group checklist supports selecting multiple groups. |
| 7 | Friction | P2 Pass | Broad OR vs strict AND is available. |
| 8 | Friction | P2 Open | Facets show valid archive choices but not hit counts for the currently constrained set. |
| 9 | Friction | P3 Pass | Reset action is visible on the catalog. |
| 10 | Friction | P3 Open | Full keyboard/mobile stress test of long multi-group lists not run. |
| 11 | Clarity | P2 Fixed | Explain that restriction filters do not include universal effects. |
| 12 | Clarity | P2 Fixed | Explain that effect, scope and eligibility must match the same archived row. |
| 13 | Clarity | P2 Fixed | Indicate more matched effects beyond the two shown on a tile. |
| 14 | Clarity | P3 Fixed | Use a real player-facing search example. |
| 15 | Clarity | P2 Pass | Rarity and cost appear beside art. |
| 16 | Clarity | P2 Pass | Separate sources distinguish party, wearer and granted effects. |
| 17 | Clarity | P2 Pass | Specific job and weapon job group are named distinctly. |
| 18 | Clarity | P2 Pass | Explain max main-slot effect values separately from sub-slot scaling. |
| 19 | Clarity | P3 Pass | Attribute release order and indicate unmatched cards go last. |
| 20 | Clarity | P3 Open | No quick visible summary of name/element/job/AND combination after scrolling. |
| 21 | Accuracy | P1 Fixed | Use game card ability types 7/8, not unrelated normal attacks or command skills. |
| 22 | Accuracy | P2 Fixed | Unrated cards cannot outrank rated cards in ascending rarity. |
| 23 | Accuracy | P2 Fixed | Keep Debuff Reduction Rate and Debuff Weakening separate. |
| 24 | Accuracy | P2 Pass | No guessed release ranks for unmatched records. |
| 25 | Accuracy | P2 Pass | Scope, jobs, element and amounts match the same effect entry. |
| 26 | Accuracy | P2 Pass | Main-job-only checks game main-job restrictions. |
| 27 | Accuracy | P2 Pass | Wildcard units do not turn a limited card into all job groups. |
| 28 | Accuracy | P2 Pass | Card cost is exact instead of a fuzzy text result. |
| 29 | Accuracy | P2 Open | Granted action filter searches ability names; full condition and effects belong to detail routes. |
| 30 | Accuracy | P2 Open | No guessed card effects for missing/unmapped records. |
| 31 | QoL | P2 Pass | Sort by game rarity, stats, card cost, release order or name. |
| 32 | QoL | P2 Pass | Named-target count provides a discovery route for unit-specific bonuses. |
| 33 | QoL | P2 Pass | Bookmarked selections use repeatable group IDs rather than localized punctuation order. |
| 34 | QoL | P2 Pass | Card artwork is the dominant tile affordance. |
| 35 | QoL | P2 Pass | Existing card detail links are exact-record routes. |
| 36 | QoL | P3 Pass | Support signed or percent-valued effect queries. |
| 37 | QoL | P3 Pass | Effect search tolerates common aliases. |
| 38 | QoL | P3 Open | No side-by-side card comparison or card shortlist feature. |
| 39 | QoL | P3 Open | No direct Main/Sub preview switch on this catalog; the builder is separate. |
| 40 | QoL | P3 Open | No local persistence for named collections or card favorites. |

## Archive coverage and defaults

The December 6 Artifact table contains 3,034 IDs and all are in the exact
archive index. The equippable catalog excludes 243 cosmetic/display records
and 16 zero-stat Apprentice fallback models. Equipment and Party Builder
use the same 2,775 equippable records. The default shows the highest available upgrade
of each numbered family and unnumbered equipment. All upgrade variants remain
searchable, with TMR and job rules narrowing the builder where appropriate.

Equipment starts at max recorded stats. The Truststones dialog accepts
optional exact TMR stats (including each stone's raw roll, excluding set and
perk bonuses). Blank fields keep the max assumption; clipboard transfers
still copy stones and perks only. Previously saved exact equipment
observations remain supported.

### Crafted equipment types

The December 6 `Artifact` table contains 3,034 rows. All projected status
tiers, roll fields, and passive references match the archive; so do the
2,456 first/max equipment passive projections joined through Skill and Buff. A record's
untyped status numbers are not necessarily the client caps of a crafted type.
The provided Lv. 50 Maximillian +1 Shield details verify 1,495 HP, 26 DEF,
9 SPR, and 17 CEVA, compared with the untyped archive row's 2,136/26/18/17.
The reference shows both. Equipping the Shield profile applies those four
stats through the existing exact-stat path, including sharing and export.
The archive's 12% Physical and Magic Damage Reduction are displayed with
their HP threshold and remain outside permanent stats. No type multipliers
are extrapolated to other items without their source table or a verified capture.

The builders apply the sole known type automatically for Blood Sword
(Assault), Maximillian (Shield), and Genji Glove (Shield), including both
archived upgrade records. Untyped numbers are archive inspection data only,
not another equippable option for those items. Explicit saved stat entries
still override a build's values. The Maximillian +1 caps are verified in the
private-server client; the other caps are cross-checked against the [JP weapon
table](https://altema.jp/ffbewotv/buki/268), [JP armor
table](https://altema.jp/ffbewotv/bogu/153), [JP accessory
table](https://altema.jp/ffbewotv/accessory/132), and [JP upgrade
table](https://altema.jp/ffbewotv/6bugu). They apply only while the source row
matches its December 6 fingerprint. Other records are not assigned types by
heuristic.

### Equipment type selector

The picker now joins the archive’s Artifact `rtype` and Grow caps to the
[JP roll table](https://github.com/bismark1221/wotv-jp-assets/blob/master/data/ArtifactRandLot.json)
by exact roll-group ID. Eight named growth types are recognized. The
dropdown appears only when that complete matched group has multiple named
types; sole types apply automatically, while generic and unmatched groups
do not get invented options. A type chosen in the picker changes that
exact item's max stats and is stored with its item ID in the link and
version 1 JSON export. Old multi-type builds stay untyped until the player
chooses a type. Archive data is unchanged. Rebuild with
`python scripts/build-equipment-types.py <server-export.zip> <ArtifactRandLot.json>`.

## Vision Card job eligibility

All 206 job-restricted VC party condition records resolve their archived group sets, including GL and R/SR rank bundles. Actual eligibility is based on the recipient’s main-job group (or an explicitly listed exception), never their selected subjob. Other restrictions still apply, and map/equipment-only conditions keep their original exact rules.
