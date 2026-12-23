# Workshop filters: Formation first

**Decision: Revise.** Formation is one of the highest-use pages according to Hero, so the equip flow is the acceptance test, not an incidental catalog view. Goal: assemble a legal loadout without opening multiple sections to discover which restrictions excluded a result.

| Source | Transfer to Workshop | Not transferred |
| --- | --- | --- |
| [Pencil & Paper: Filter UX Design Patterns](https://www.pencilandpaper.io/articles/ux-pattern-analysis-enterprise-filtering) | Prioritize common options and show the result count. Keep advanced logic for the people who need it. | No extra filtering dashboard for a stat that already opens to matching cards. |
| [Baymard: Applied Filters](https://baymard.com/research-articles/how-to-design-applied-filters) | Show applied restrictions near results; remove one or reset all. | Shopping data and findings about specific retail layouts are not Workshop analytics. |
| [IBM Carbon: Filtering](https://www.carbondesignsystem.com/building-blocks/core/patterns/filtering) | Use immediate updates for inexpensive lookups, not a forced Apply step. Keep complex criteria in a separate controls group. | Do not force a batch-only dialog or replace the existing instant controls. |
| [NN/g: User Intent Affects Filter Design](https://www.nngroup.com/articles/applying-filters/) | Report in-progress state and result changes without changing equip actions; test narrow catalogs and pickers. | Do not require mobile batch filtering unless actual response time makes live feedback costly. |

## Layer contract

1. Start with name search, known quick effects, element/job, and current compatibility. Retain existing valid filters and deliberate scope differences: party versus wearer, Main/Sub values, unit job group, and Esper base stats versus board effects.
2. Near results, show plain-language removable chips for active filters. Reset is local to that picker; a unit or gear selection is never cleared by a filter reset. Chips keep keyboard focus near the changed control. When no filters are active, the strip takes no room.
3. Advanced `Stat rule` supports comparisons, signed values, AND/OR/NOT, parentheses and `missing` for archive fields on Equipment, Vision Cards and Espers. Example: `AGI >= 10 OR (Luck >= 30 AND NOT ATK > 20)`. This is an additional predicate combined with the existing filters, not an override of equip eligibility or card/Esper availability.
4. Treat missing as unknown: no direct numerical comparison, including !=, matches it. `missing` matches unrecorded values; boolean NOT negates the whole predicate. Invalid or inconsistent syntax returns no matches and gives a correction message. Rules compare the archived raw values shown for that family, not buffs, toggles, in-battle conditions or stats computed for another slot.
5. The current pass does not invent a unit stat model, arbitrary effect thresholds, or cross-family game mechanics. Next test for expanding power: show how verified effect/scope predicates can expose cards granting a team-specific amount without treating every raw-stat source as eligible.

Routes: Formation Unit/Equipment/TMR/Esper/Main/Sub card pickers; corresponding dossier loadout pickers and catalogs. Existing Map Browser and WBEL rules are out of scope. Narrow-width tests are browser viewport checks, not physical-device tests.
