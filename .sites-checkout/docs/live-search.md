# Live search and filters
Catalog forms and pickers keep their existing filtering rules. Maps, the Rework Tracker
roadmap and B.S.U. list, Effect Guide source abilities, and the full Search Workshop results
page now update their server-rendered results in place. Text requests wait 170 ms and
cancel older requests; select and checkbox changes apply immediately. Results counts are
announced, and the query URL remains shareable. The map catalog preserves the selected
terrain and mirrors current filters into its separate starting-variant selector.

The normal interface has no apply button. A native GET is still available if JavaScript is
disabled or a request fails. Existing pickers' selection, reset, sort, and filter expansion
controls are not submit buttons and remain available. Run
`node scripts/check-live-filter-panels.mjs` after building.

## Unit keyword groups
The global search groups archive job names, unit ability names, and indexed effect labels
by normalized keyword. Counts are distinct visible unit records, so multiple matches on
the same unit do not inflate the number. Variants are distinct records. Equipment and
other catalog results can still appear as direct links. Follow a keyword to show every
matching unit and the reason it matched, with ability links where a report exists. A
job listed both as main and subjob can be narrowed by role. The explicit `subjob:`
prefix continues to restrict the results to exact subjobs.
