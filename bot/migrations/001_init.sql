-- Servers and their settings (welcome channel, suggestions channel, ...)
CREATE TABLE IF NOT EXISTS guilds (
  guild_id   TEXT PRIMARY KEY,
  settings   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Things that belong to a person everywhere (birthday, rating)
CREATE TABLE IF NOT EXISTS users (
  user_id        TEXT PRIMARY KEY,
  birthday_month SMALLINT,
  birthday_day   SMALLINT,
  rating         SMALLINT,
  rating_note    TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Things that belong to a person in one server (AFK, café money later)
CREATE TABLE IF NOT EXISTS members (
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  afk_reason TEXT,
  afk_since  TIMESTAMPTZ,
  PRIMARY KEY (guild_id, user_id)
);

CREATE TABLE IF NOT EXISTS polls (
  id         SERIAL PRIMARY KEY,
  guild_id   TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT,
  owner_id   TEXT NOT NULL,
  question   TEXT NOT NULL,
  options    JSONB NOT NULL,
  ends_at    TIMESTAMPTZ,
  closed     BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id  INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  user_id  TEXT NOT NULL,
  choice   SMALLINT NOT NULL,
  PRIMARY KEY (poll_id, user_id)
);

-- Timed jobs: the scheduler runs each one when run_at is reached
CREATE TABLE IF NOT EXISTS jobs (
  id       SERIAL PRIMARY KEY,
  kind     TEXT NOT NULL,
  run_at   TIMESTAMPTZ NOT NULL,
  payload  JSONB NOT NULL DEFAULT '{}'::jsonb,
  done     BOOLEAN NOT NULL DEFAULT false,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS jobs_due ON jobs (run_at) WHERE NOT done;
