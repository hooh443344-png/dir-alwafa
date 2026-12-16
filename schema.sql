PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS participations (
 id TEXT PRIMARY KEY,
 category TEXT NOT NULL CHECK(category IN ('grade4','grade5','grade6','teacher','admin','parent','patriot')),
 classroom TEXT,
 kind TEXT NOT NULL CHECK(kind IN ('prayer','thanks','loyalty')),
 message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 180),
 status TEXT NOT NULL CHECK(status IN ('approved','pending','rejected')),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_participations_public ON participations(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_participations_category ON participations(status, category, classroom);
CREATE TABLE IF NOT EXISTS counters (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 total INTEGER NOT NULL DEFAULT 0,
 prayer INTEGER NOT NULL DEFAULT 0,
 thanks INTEGER NOT NULL DEFAULT 0,
 loyalty INTEGER NOT NULL DEFAULT 0
);
INSERT OR IGNORE INTO counters(singleton) VALUES(1);
CREATE TABLE IF NOT EXISTS shields (
 shield_no INTEGER PRIMARY KEY,
 completed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rate_limits (
 key TEXT PRIMARY KEY,
 window_start INTEGER NOT NULL,
 hits INTEGER NOT NULL
);
