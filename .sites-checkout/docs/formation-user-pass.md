# Party Formation user pass

Scope: standalone Formation and its popup, including card-to-shared-editor paths. Reviewed the supplied game reference and the current Formation renderer, toolbar, stats, picker and saved-build code. **Implemented** means presentation changes in this slice. **Handoff** means not implemented here. Missing archive fields or unverified mechanics are not zero or confirmed values.

## Friction (10)

| # | Observed | Disposition |
|---|---|---|
| F01 | Across three cards, a six-tile artwork row can be too small to identify reliably. | **Implemented:** narrow cards use two rows of three based on actual card width. |
| F02 | Slots with little visual content have a smaller tap area. | **Implemented:** minimum 44px slot action height, independent of artwork. |
| F03 | Long embedded ability descriptions lack a dedicated viewport-sized scroll area. | **Implemented:** bound the content and contained its scrolling. |
| F04 | A long stacked party can scroll its Close control away. | **Implemented:** keep the Formation popup title/Close at the top. |
| F05 | Reopening the same slot picker clears its search, job scope and page. | **Handoff:** remember per-slot query and only reset eligibility when the unit changes. |
| F06 | Formation forwards some activations to a native button without testing whether it is disabled; a disabled click then emits no event. | **Handoff:** guard the bridge and explain when the chosen action needs a compatible item first. |
| F07 | The shared picker focuses an input on close, while Formation also tries to focus its initiating tile. | **Handoff:** consolidate close-focus ownership and test both entry paths. |
| F08 | Opening Stats Details schedules the new member’s preview but opens the dialog synchronously; a slow response leaves the older member’s report visible. | **Implemented:** hide the previous member’s report during the selected member’s fetch; the dialog has an inline retry. |
| F09 | Support, reincarnation and rank drawers apply as inputs change; Esper Board and Truststones are staged. The drawers do not explain the difference. | **Handoff:** label immediate/staged behavior consistently. |
| F10 | A single dossier-render failure rejects the card Promise.all and can break Formation entirely. | **Implemented:** a missing or failed unit dossier degrades that card’s ability entries, not the party. |

## Readability and clarity (10)

| # | Observed | Disposition |
|---|---|---|
| R01 | Slot types and names were single-line ellipses even if artwork was ambiguous. | **Implemented:** wrap type captions, allow two lines for names and retain the full accessible name/title. |
| R02 | Long stat numbers and small deltas compete for the same tight cell. | **Implemented:** contained the numeric track, allowed wrapping and applied tabular delta digits. |
| R03 | The toolbar blends mode, costs, named saves and actions in one unpredictable flex wrap. | **Implemented:** phone layout separates mode/costs, named saves and actions in that order. |
| R04 | Empty ability rows had the same solid styling as clickable abilities. | **Implemented:** quieter dashed placeholders distinguish them from buttons. |
| R05 | Inherited focus styles can disappear against the parchment and bronze borders. | **Implemented:** consistent gold focus ring for Formation card and toolbar controls. |
| R06 | Near the three-up breakpoint, captions on the left and right compete for width even after individual artwork controls become larger. | **Handoff:** consider stacking the whole stats/loadout pane per card at the halfway breakpoint after a real device check; preserve three units when room permits. |
| R07 | Long saved formation names can force the toolbar wider than the available space. | **Implemented:** shrinkable template labels and controls with reflow on narrow surfaces. |
| R08 | Long ability names wrap at an overly dense line height and span inconsistent targets. | **Implemented:** consistent line height and larger touch targets for actual abilities. |
| R09 | The reference uses “Equip” and “Abilities”; Formation says “Equipment” and “Ability report.” | **Handoff:** only rename Abilities as such if the scope change in C07 is accepted. |
| R10 | The accessible label says “Recorded costs,” but the visible toolbar doesn’t say these can be incomplete. | **Implemented:** when an equipped record has no cost, the toolbar calls that total incomplete. |

## Content definition and accuracy (10)

| # | Observed | Disposition |
|---|---|---|
| C01 | Every displayed card number looks equally authoritative even though Permanent Stats distinguishes statuses. | **Implemented:** stat rows carry source status and cards label the figures Known subtotals. |
| C02 | The core list excludes Unit/Area Attack Res, Bravery and Faith shown in the game reference. | **Implemented:** modeled Unit/Area Attack Res are shown with their subtotal status. Bravery and Faith remain unavailable without account values. |
| C03 | Green and red deltas compare against only Unit record and Max job rank projection, but the baseline is not identified. | **Implemented:** delta tooltips and card copy identify Basic; absent bases do not generate a delta. |
| C04 | The combined Guild War / Arena selector label becomes “Arena subtotals” in the card. | **Implemented:** a consistent Known subtotals label applies to every mode. |
| C05 | The cost reducer drops non-finite fields and accumulates from zero, conflating missing costs with actual zero. | **Implemented:** missing equipped records are counted independently of known sums; affected totals are marked incomplete. |
| C06 | The ability card doesn’t list current support picks even though they can be edited in that member’s footer. | **Handoff:** show the selected support records, not all possible supports. |
| C07 | The “Ability report” contains Party Buff, Self Buff, J25 and Limit Break, not the client’s full ability inventory. | **Handoff:** call it highlights unless normal actions and mastery can be expanded from verified lineage. |
| C08 | “Not verified” is used both for empty ability groups and ones whose record could not be resolved. | **Implemented:** None recorded and Report unavailable are separate; known names still display when no dossier entry exists. |
| C09 | The card identity shows a name and portrait only, omitting element and job even when the archive identifies both. | **Handoff:** introduce only record-backed element/job labels so similar unit versions remain distinguishable. |
| C10 | A saved or typed incompatible item can look equipped on a card even when Stats Details excludes its contribution. | **Handoff:** show the actual selection with an eligibility notice rather than quietly displaying it as active. |

## Quality of life (10)

| # | Observed | Disposition |
|---|---|---|
| Q01 | Saved formations live in localStorage; the device/browser limitation is only reported after saving. | **Handoff:** explain storage scope upfront with a pointer to existing export. |
| Q02 | Saved builds can be replaced by name but not renamed or removed, including after hitting the 24-save cap. | **Implemented:** a compact Manage disclosure renames without changing the stored build and confirms before deleting the saved copy. |
| Q03 | Single-party JSON exists, but the collection of named saves cannot move between browsers together. | **Handoff:** only add versioned template-library portability if desired; keep it distinct from single-party JSON. |
| Q04 | Saved-template menu shows just the name; similar builds cannot be distinguished before replacing the current party. | **Implemented:** selecting a save shows its mode and occupied unit slots before loading; earlier saves resolve archived unit IDs as needed. |
| Q05 | Clear party removes the last-session saved state and navigates; unlike clearing one slot, it offers no inline Undo. | **Handoff:** keep a single recoverable snapshot without changing named saves. |
| Q06 | Arrow keys work inside picker results, but Enter in the search field does not choose the sole match. | **Handoff:** support Enter only for an unambiguous result. |
| Q07 | Footer actions are close together on touch screens. | **Implemented:** increase footer/action height at narrow widths without adding desktop bulk. |
| Q08 | Standalone Formation has Copy party link in both its site header and its Formation toolbar. | **Handoff:** one visible command per surface; keep share available in the popup. |
| Q09 | Scrolling a drawer for a selected setting can chain to the underlying page at its boundaries. | **Implemented:** contain scrolling in the targeted drawer body. |
| Q10 | Only a base-unit delta is shown, so users cannot compare named builds or gear changes before and after. | **Handoff:** compare sourced contributions with explicit completeness status, not invented combat totals. |

Verification: reviewed source and reference, and ran built Worker route checks for three Formation cards, left/right presentation and action hooks. Browser layout and keyboard testing were not independently certified in this environment. Existing calculation and permission behavior was not changed by these styles.

### Compact top header
Formation places the Commander picker and Party Formation title in one group, then Mode, saved formation controls, and party actions in the same header. Narrow layouts wrap intact control groups. The existing Commander effect picker, remove action, saved formations, and party settings retain their handlers.

Equipped Esper tiles use square, tightly cropped derivatives of the record-linked archive portraits. The original portraits remain in the catalog and picker.

Stats Details in both Builder views opens with a game-style source table rather than starting with stat tiles. Its totals are modeled, not captured; unknown entries remain blank-marked and zero is not substituted. All mapped ailment rows are visible. Detailed stat sources, conditional effects, equipment, Truststones, Esper Board, Commander, Vision Mastery, and calculation notes remain accessible.

### Party Buffs
Use Party Buffs beside Party Abilities to see every deployed member's main-job and Limit Break buffs, grouped by party and self. Turn all on/off affects the entire formation while preserving recipient choices. You can toggle one buff or adjust a party buff's recipients right there. This writes the exact same browser-local scenario as per-unit Active Buffs; it does not edit named builds or change buff stacking rules.
