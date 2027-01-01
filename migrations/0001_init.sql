-- Not used: the weekly count comes from Strava.
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('run', 'ride', 'gym'))
);
CREATE INDEX sessions_day ON sessions (day);

CREATE TABLE notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  tag TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  cheers INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE bests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  distance TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  set_on TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'slack'
);

CREATE TABLE limits (
  key TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);

CREATE TABLE settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (name, value) VALUES ('visitor_salt', lower(hex(randomblob(32))));

INSERT INTO bests (distance, seconds, set_on, source) VALUES
  ('1K', 206, '2025-09', 'start'), ('1K', 220, '2026', 'start'),
  ('Mile', 336, '2025-09', 'start'), ('Mile', 370, '2026', 'start'),
  ('5K', 1232, '2024-04', 'start'), ('5K', 1337, '2026', 'start'),
  ('10K', 2619, '2024-03', 'start'), ('10K', 2812, '2026', 'start'),
  ('Half marathon', 5994, '2025-04', 'start'), ('Half marathon', 6012, '2026', 'start'),
  ('Marathon', 13814, '2025-11', 'start');
