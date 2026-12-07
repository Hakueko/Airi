CREATE TABLE IF NOT EXISTS reminders (
  id         SERIAL PRIMARY KEY,
  user_id    TEXT NOT NULL,
  guild_id   TEXT,
  channel_id TEXT,
  text       TEXT NOT NULL,
  link       TEXT,
  dm         BOOLEAN NOT NULL DEFAULT false,
  remind_at  TIMESTAMPTZ NOT NULL,
  done       BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reminders_user ON reminders (user_id) WHERE NOT done;

CREATE TABLE IF NOT EXISTS study_sessions (
  id            SERIAL PRIMARY KEY,
  guild_id      TEXT NOT NULL,
  channel_id    TEXT NOT NULL,
  message_id    TEXT,
  host_id       TEXT NOT NULL,
  focus_min     SMALLINT NOT NULL,
  break_min     SMALLINT NOT NULL,
  rounds        SMALLINT NOT NULL,
  round         SMALLINT NOT NULL DEFAULT 1,
  phase         TEXT NOT NULL DEFAULT 'focus',
  phase_ends_at TIMESTAMPTZ NOT NULL,
  ended         BOOLEAN NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS study_members (
  session_id INTEGER NOT NULL REFERENCES study_sessions(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL,
  PRIMARY KEY (session_id, user_id)
);

-- Messages reposted to Café favorites
CREATE TABLE IF NOT EXISTS favorites (
  message_id      TEXT PRIMARY KEY,
  guild_id        TEXT NOT NULL,
  favorite_msg_id TEXT,
  stars           INTEGER NOT NULL DEFAULT 0
);
