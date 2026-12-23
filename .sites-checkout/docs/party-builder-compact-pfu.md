# Party Builder compact-row user and friction pass

The former standalone Party Builder editor is available as WotV Calc mode under Party Settings → View style. Formation is the default. The Formation card layout, picker inventory and stat calculations do not change.

| Priority | Friction | Readability / clarity | Content / accuracy | Quality of life |
|---:|---|---|---|---|
| 1 | Remove the separate boxed browse controls | Use the existing slot name as the action | Gear 1 and Gear 2 still use the equipment catalog | Preserve current party state |
| 2 | Browse by clicking the slot name | Inputs stay one line | TMR still uses its own catalog | Preserve per-picker filters |
| 3 | Keep inline name search | Compact row heights | Equipment type remains the selected type | Keep predictable search by name |
| 4 | Keep Alt+Down as an alternate path | Remove the phantom arrow column | Actual variant selector stays in the picker | Preserve type, tier and observed-stat selections |
| 5 | Anchor each clear × to its own input | Clarify label and selection relationship | Exact IDs and field names preserved | Clear only the selected slot |
| 6 | Suppress the duplicate native input clear | Single slot label and value row where width allows | Invalid selections are still reported on their field | Larger clear target on touch |
| 7 | Keep the unit field clickable | Long unit/item values can be inspected in the field or full picker | Active slots and reserves remain mode-scoped | Keyboard access and focus styles preserved |
| 8 | Keep picker closing focus behavior | Keep errors below their slot group | Duplicate rules unaffected | Keep a static label when scripts are unavailable |
| 9 | Keep equipment filters and equipped jumps | Keep type status directly below its own item | Formation editor HTML preserved | Preserve Truststones and Esper Board shortcuts |
| 10 | Keep Stats Details, Truststones and Esper Board next to their controls | Align sibling action with the input | No stat formula or game-data changes | Preserve the full picker's Remove Selection action |

The pass deliberately avoids changing picker filters, drop-down type behavior, save/load or selection rules just for the sake of appearance.


## Formation-first style and friction checks

- Navigation opens Formation without an extra click. The bare legacy route does the same.
- Existing explicit party links still load the same picks, and the Calc mode URL remains bookmarkable.
- The style choice lives with party settings on both surfaces; the current style is a non-clickable indicator.
- Normal clicks use the current form state rather than a stale snapshot. A secondary/new-tab click retains a real link.
- Mode, commander, active unit slots, equipment, variants, supports, Esper and cards survive switching.
- The layout choice does not change party modifiers, slot rules, or the meaning of the game-mode setting.
- Calc stats reuse the same calculated units and projection as Formation and refresh when the build changes.
- All eight elements, five attack types, unit/area resistance and both DR rows are listed. Only kit-relevant nonzero piercing is shown.
- Unknown values remain distinct from zero; exact sources and ailment details stay in Stats Details.
- The style change adds no Close, Escape, or navigation trap; existing dismiss behavior is retained.
