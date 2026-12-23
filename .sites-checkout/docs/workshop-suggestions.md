# Workshop Suggestions

The mailbox beside the sidebar toggle opens the native form at `/suggestions`. The first-visit hint is dismissed or marked read by opening Suggestions, with the choice stored locally on that browser. A visitor can view the page anonymously and must sign in with ChatGPT to submit. The form collects a category, short title, details, and an optional HTTPS link, not names or email addresses. References are displayed as links in the inbox, not fetched by Workshop.

D1 migration `0003_workshop_suggestions` adds the private queue and indexes. Submission stores the site's opaque ChatGPT account ID only to enforce a five-per-hour limit and protect the submitter's confirmation receipt. The existing `WORKSHOP_OWNER_EMAIL` server-side authorization gate and a signed-in identity are both required to view `/suggestions/inbox`. Notes are not part of public search, feeds, archive, or the Workshop API. Rolling back the app does not remove submissions.

After `npm run build`, run `node scripts/check-workshop-suggestions.mjs` with Node 24 or later. It applies the migration to in-memory SQLite and exercises the same published HTTP routes; it does not submit to production.
