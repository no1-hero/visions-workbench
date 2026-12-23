# Workshop cleanup passes

Run **PFV** as the single Workshop UI cleanup pass. The short names below identify checks inside that pass, not separate redesigns or duplicate runs. Current desktop checkpoint: 1920 by 1080 CSS pixels. Do not change game data, eligibility, calculations, or public/private access during cleanup.

| Pass | Testable goal | Cross-page gate |
|---|---|---|
| EDP: Eliminate Dropdown Pass | Promote short, stable choices to direct buttons or chips. Make long lists searchable with the active value visible. Disclosures open sections; they are not selection dropdowns. Preserve native, no-script fallback behavior where it exists. | The same exact selection, keyboard operation, Reset and no-result behavior work in the reference and matching pickers. Retain intentional differences such as WBEL tier, restrictions and slot eligibility. |
| SLU / SLLU: Same Line Logic Unification | Keep labels, icons, controls, and values together. Center related groups, then use all available content width before wrapping a group. Keep label/value tables compact for easy scanning. | Verify alignment and no overlap on sibling routes, with long and short values. Allow deliberate local scroll for dense maps and tables. |
| Visual clarity (PFV core) | The page makes the next action, current state, and meaningful differences visible at a glance. Include contrast, hierarchy, focus, scale and stable layout. | Compare first load, populated and empty results, slow loading, error, reset and reopening. Use 0, 1 and many results and long labels. Make exact identity, mode, eligibility or provenance visible wherever the workflow carries them to another page. These are PFV subchecks, not additional named passes. |
| PfET: Pass for Eye Travel | Put controls beside their consequence, and context beside the result it explains. | Trace the same action on all matching surfaces, including after scrolling or opening a dialog; the controls and explanatory result still stay connected. |
| PFU: Pass for User | Follow the real player task from entry to completion. Remove unnecessary clicks and redundant handling; keep a clear recovery path. | Check keyboard as well as pointer, real entry and return routes, and the existing saved state where relevant. Fix the shared bottleneck when the same task fails in more than one place. |

### PFV routing and prevention (Dec. 17, 2026)

- **PFV means all applicable player-facing passes**: EDP, SLU/SLLU, visual hierarchy, eye travel (PfET), real player flow (PFU), centering and density, relevant parity, keyboard/accessibility, mobile/desktop, in-game names and portraits, and the 30 laws / 31 charts where relevant. Reuse one real scenario across these checks. Do not create duplicate subtasks or audits for the aliases.
- **Keep Pass for Release distinct.** PFV never authorizes or substitutes for publishing. Test the exact staged artifact, validate the release boundary, and verify the deployed workflow on its own when separately authorized. In PFV, verify data and rules independently from layout: no visual result proves eligibility, equipped effects, or a calculation.
- **Postmortem:** I ran overlapping checks without first merging their test cases, then treated a shared-header relocation like a redesign of existing controls. The owner had to re-specify the tool-button slots and point out duplicate portraits. **Prevention:** Route PFV to one scoped run; record what must remain fixed first; use one owner for each control and datum; reproduce the exact reported defect and a nonmatch; test 320/390/1920 and keyboard where relevant; fix and rerun affected scenarios before reporting. Keep release separate.

**Verification example:** Local 4200 build 52 passed one PFV scenario at 320, 390, and 1920 CSS px: original tool-link slots, one shared portrait strip, compact effect chips, keyboard selection, filter reset and no-match, preserved state, and WBEL search. Separate data fixtures confirmed an equippable but off-role weapon stays searchable without being recommended, and the cost-cut math matches. Nothing published.

### PFV density rule

Pack related information into the smallest **readable** area. Align labels, values, and controls; use width before adding rows. Remove decorative boxes, repeated labels, empty columns, and idle option walls before tightening type or click targets. Keep selected values, essential context, exact numbers, and the next action visible. Reveal secondary choices on search or on demand, without requiring a dropdown for short lists. No clipping, overlap, hidden focus, or awkward label wraps.

Negative reference: Unit Browser at 1920 px, local build 44. Five equal-width boxes put short filters beside tall lists of arbitrary starter options, leaving holes and pushing unit results down. Compare panel height and first-result position with the same filters open before and after. Then check long labels, active selections, keyboard access, and 390 px reflow. More information visible counts only if it's at least as easy to find and use.

Cross-page UI regression is the verification method for every pass, not a sixth design lens. Inventory the matching surfaces, pin the served build, use a known positive and plausible nonmatch, exercise the relevant empty/reset/focus state, and report intentional exceptions and unverified cases. Keep PFV visual/accessibility basics, in-game naming and icon fidelity, responsive layout, and missing-functionality checks enabled without multiplying pass names. PVFP remains retired.

First EDP/SLU application: regular, custom, horizontal, and WBEL Unit Browsers. Preserve their existing query model and permitted roster; the shared control pattern must not expose banned or omitted units.

### Chart selection and release checks

Use [Deepnote's 31 chart types](https://deepnote.com/blog/types-of-graphs) as a reference menu, not a shipment checklist. Start with the user's question and verify the source data supports the chart.

- Compare categories with horizontal bars for long labels; compare two like-for-like series on a shared scale with paired bars or dots. Use a table when exact lookup is the job.
- Show a whole only when categories are exclusive and exhaustive. Keep overlapping groups as independent bars and label the overlap; never force them into 100%.
- Use distributions for measured values, relationship charts for paired observations, trends only for dated series, and flow charts only for observed transitions.
- Give every chart a denominator, units, baseline, and source where applicable. Separate verified zero, unknown, and no match. Do not turn a roster count into a usage rate.
- Align related charts side by side at comfortable widths; stack them on phones. Keep exact values and controls readable without hover, color, or a pointer.
- Recheck chart and result totals together against the same filter, with an empty state, a real match, a nonmatch, and Reset. Only show charts that change a decision.
