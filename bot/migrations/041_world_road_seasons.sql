-- v1.3: the World Road (one road for the whole Airi world), seasons with a free season pass, world events
CREATE TABLE IF NOT EXISTS world_road (
  season     INTEGER PRIMARY KEY,
  level      INTEGER NOT NULL DEFAULT 1,
  parts      JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS world_help (
  season   INTEGER NOT NULL,
  level    INTEGER NOT NULL,
  user_id  TEXT NOT NULL,
  guild_id TEXT,
  amount   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (season, level, user_id)
);
CREATE TABLE IF NOT EXISTS seasons (
  id     INTEGER PRIMARY KEY,
  name   TEXT NOT NULL,
  starts TIMESTAMPTZ NOT NULL,
  ends   TIMESTAMPTZ NOT NULL,
  closed BOOLEAN NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS season_pass (
  user_id    TEXT NOT NULL,
  season     INTEGER NOT NULL,
  points     INTEGER NOT NULL DEFAULT 0,
  claimed    INTEGER NOT NULL DEFAULT 0,          -- tiers claimed
  day        DATE NOT NULL DEFAULT CURRENT_DATE,
  day_points INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, season)
);
CREATE INDEX IF NOT EXISTS season_pass_top ON season_pass (season, points DESC);
