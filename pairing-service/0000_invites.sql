CREATE TABLE pairing_secret (id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL);
--> statement-breakpoint
INSERT INTO pairing_secret VALUES (1, lower(hex(randomblob(32))));
--> statement-breakpoint
CREATE TABLE pairing_rate (bucket TEXT NOT NULL, minute INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (bucket, minute));
--> statement-breakpoint
CREATE TABLE pairing_invites (
 code TEXT PRIMARY KEY,
 network TEXT NOT NULL,
 expires INTEGER NOT NULL,
 host TEXT NOT NULL,
 offer TEXT NOT NULL,
 guest TEXT,
 proof TEXT,
 approved INTEGER NOT NULL DEFAULT 0,
 answer TEXT
);
--> statement-breakpoint
CREATE INDEX pairing_invites_expiry ON pairing_invites(expires);
