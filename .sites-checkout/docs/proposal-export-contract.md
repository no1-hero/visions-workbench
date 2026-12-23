# Workshop export contract

Choose the format by what the recipient needs:

- **Report (site or Markdown):** use this for English summaries, mechanics, eligibility, assumptions and the reason for a decision. The balance handoff is the short player/developer-readable version. The complete proposal pages retain design context and source links.
- **Table (CSV):** one header row, one kind of record, one value per cell. No rules, essay rows, totals mixed into the item table, or JSON embedded in cells. Use stable column names and name the units in the header where practical. A blank cell is not zero; it means absent, inapplicable, or not specified. Proposal CSVs are not game merge files.
- **Raw handoff (existing CSV or JSON):** use this when a developer needs stable game-record identifiers or the original structured packet. Importable formation and replay files are separate contracts; never reformat them as reports.

## Current CSV tables

| Table | One row per | Notes |
|---|---|---|
| Base Stat Update (raw or rollback) | Unit ID and raw stat | Original import headers and values preserved. |
| Kit and weapon proposal | Changed proposal field | Names identify the unit and mechanic; archive IDs are for actionable references. Missing before values are left blank, not inferred. Archive effect type codes are distinct from effect magnitudes. The Markdown explains omissions and design constraints. |
| Penetration budget | Unit and kit line | Kit and equipment grant are separate before/after values in penetration points. Build rules and gear eligibility stay on the page. |
| Hollow Knight abilities | Proposed active ability | Zero cast speed means instant; blank use limit means unlimited. Read the gameplay proposal for targeting and effect order. |
| Hollow Knight power budget | Unit and budget item | Prior and revised are raw points. Full kit totals and per-effect charges stay on the report and in its JSON. |

The CSV links, filenames and raw/JSON routes are unchanged. For an existing consumer of an earlier CSV schema on any of the four proposal tables, append `&schema=legacy` to that URL. The legacy path retains its original data and columns.
