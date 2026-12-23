# Effects Guide usability recovery

The initial published render generated every full card and every collapsed example on the server. The pre-fix built Worker returned **589,297 bytes** for the initial page and **600,915 bytes** for an unfiltered JSON refresh, with 1,131 card records in the then-current catalog. The archive/provenance pass changes catalog coverage separately; the browse changes below do not drop remaining matching records.

## Fixed

- Put search, Category, and source on the primary control row. Sort options remain available without competing for first-screen space. Native GET and live filters use the same form.
- Render six full entries per category by default. Include additional glossary-linked cards in full so meaningful legacy jumps remain readable. Scoped searches and category filters raise the preview to 24 full results per group.
- Keep all remaining matches in a compact expandable directory, with their own retained element IDs. Each directory entry opens a focused full record. A native full-category option preserves the search, source, ordering and category. It does not open every large category at once.
- Render exact named matches in full even if their sort position is late. Haste, Boost and exact category/name links continue to reach descriptions and available evidence. An older bare fragment to a retained directory item still has a matching target; a modern browser reveals its parent disclosure.
- Explain punctuation-only searches. Keep the query when clearing category/source conflicts. Otherwise offer known example terms as real links, not dead hints.
- Keep section jumps and add a return-to-search link after long results. On narrow displays, search uses the first full row and the directory lays out to the actual available width.
- Repeated history navigation, full-category “Return to compact category,” and direct local URL links need no network beyond the same Workshop routes. No game rules or archive definitions were changed in this presentation slice.

## Verification and remaining checks

Run npm run build, node scripts/check-effects-guide-ux.mjs, and npm test. The focused Worker test checks representative exact terms, unique retained IDs, directory links resolving to the corresponding full card, scoped expanded views, filter recovery, and query escaping. Direct rendered-browser interaction and performance under the deployed sign-in shell were not independently certified in this execution environment. Provenance changes can intentionally remove unsupported entries; a missing unsupported category is not reconstructed with guesswork.

## Full ability reports

Each effect card links to the full reports for the unit ability records whose archived data uses that effect. The generator traverses the same December 6 records that substantiate the guide: playable abilities, mastered and upgraded variants, board links, and nested skill/buff records. Distinct ability IDs stay separate even if their localized names match. A direct board effect without a related ability is labeled as a board record rather than promoted to an ability.

The source-abilities view loads the same narration formatting and structured games tables as unit reports. It preserves the full ability wording (including effects other than the one you started from) and uses reported numerical details where available. Search by ability or source unit, and browse up to 24 full reports at a time. Exact ability IDs are included for provenance; missing archive wording is marked rather than invented. The compact guide and category browsing never embed these full ability pages.
