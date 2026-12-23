# Workshop release history

The desktop rail and phone footer link to the public `/changelog`. The page
reads `worker/release-history.js`; notes are curated, not pulled from private
commit messages. It works without JavaScript.

On each publication, set `workshopReleaseVersion` to the release version shown
by the Site (e.g. version 293 is v2.93), use the actual release date in the
owner's local time, and add concise player-facing rows under the relevant
categories. Add separate rows for changes that can be understood independently.
Do not include private records, inferred numbers, or unapplied proposals.
No new deployment is needed when the notes already cover what shipped. The
fictional v1.0 story is intentionally separate from the dated source history.

The public JSON endpoints `/api/v1/changelog` and `/api/v1/revision` also read
this curated release history. The latter reports the release date and public
version, not the times or identities of private Workshop edits. The revision
returned by the owner-only overlay export instead tracks the private backup
snapshot and is not interchangeable with the public version.
