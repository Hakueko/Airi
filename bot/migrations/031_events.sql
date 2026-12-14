-- Server events: counting channel and the weekly game tournament
CREATE TABLE IF NOT EXISTS counting (
  guild_id   TEXT PRIMARY KEY,
  channel_id TEXT NOT NULL,
  current    INT NOT NULL DEFAULT 0,
  last_user  TEXT,
  best       INT NOT NULL DEFAULT 0,
  best_at    TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS tourney (
  guild_id TEXT NOT NULL,
  week     TEXT NOT NULL,          -- the end of the tournament week (ISO time, Sunday 19:00 UTC)
  user_id  TEXT NOT NULL,
  points   INT NOT NULL DEFAULT 0,
  PRIMARY KEY (guild_id, week, user_id)
);
