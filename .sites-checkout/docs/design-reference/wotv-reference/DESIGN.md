# WotV Reference — DESIGN

Independent Firecrawl extraction, December 10, 2026. The checked /DESIGN.md returned 404. Desktop (1440 × 960) and phone (390 × 844) Vision Card views inspected. [Vision Cards](https://wotv-reference.tuftedllama2.chatgpt.site/#vision-cards) · [Builder](https://wotv-reference.tuftedllama2.chatgpt.site/#unit-builder)

- Paper #f5f1e8, panels #fffdf7, ink #282227, quiet ink #665f59, line #d8cdbb, plum #201922, gold #a97943. Serif titles and system sans controls. Compact label/value rows; art recedes into caption; restricted bonuses have a subtle tint. The desktop filter rail is sticky; phone has a filter drawer, visible search and two portrait cards across.
- Vision Cards distinguish party/unit effects, stats and granted abilities. Two eligibility predicates may use AND/OR. Preserve same-effect matching across filters rather than merging benefits from arbitrary unrelated rows.
- Two independent Esper predicates support numeric comparisons, missing values, explicit eligibility, and AND/OR. Keep missing separate from zero; combine with existing filters without changing their meaning.
- Unit stats can open a population distribution with shared ranks and an interactive histogram. Use an archive cohort with exact variant rules and a count table for access, not a competitive ranking.
- Builder preview can compare a selected card's Main and Sub flat/percent contributions without changing the loadout. Compute these with Workshop's slot-aware data, not this site's formula. Its competitive-rules and costs are proposals, not Workshop authority.
- Evidence: [style](https://wotv-reference.tuftedllama2.chatgpt.site/reference.css?v=47), [filters](https://wotv-reference.tuftedllama2.chatgpt.site/filters.mjs?v=5), [distribution](https://wotv-reference.tuftedllama2.chatgpt.site/unit-distribution.mjs?v=1), [comparison](https://wotv-reference.tuftedllama2.chatgpt.site/unit-builder.mjs?v=6). Popped-open distribution visuals not independently observed.
