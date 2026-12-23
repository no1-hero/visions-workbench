CREATE TABLE workshop_suggestions (
  id TEXT PRIMARY KEY NOT NULL,
  submitter_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('balance','bug','feature')),
  title TEXT NOT NULL,
  details TEXT NOT NULL,
  reference_url TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX workshop_suggestions_submitter_time ON workshop_suggestions(submitter_id, created_at);
--> statement-breakpoint
CREATE INDEX workshop_suggestions_newest ON workshop_suggestions(created_at DESC, id DESC);
