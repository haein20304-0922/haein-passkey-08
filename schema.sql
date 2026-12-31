CREATE TABLE users (alias TEXT PRIMARY KEY, uid TEXT NOT NULL UNIQUE, note TEXT NOT NULL, keys_json TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE sessions (digest TEXT PRIMARY KEY, alias TEXT, expires INTEGER NOT NULL, pending TEXT);
--> statement-breakpoint
CREATE INDEX sessions_expiry ON sessions(expires);
