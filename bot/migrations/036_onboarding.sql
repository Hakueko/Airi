-- First steps in a new server: the welcome post (with "Set up for me"), one reminder a day later
CREATE TABLE IF NOT EXISTS onboarding (
  guild_id   TEXT PRIMARY KEY,
  channel_id TEXT,
  message_id TEXT,
  inviter_id TEXT,
  joined_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  reminded   BOOLEAN NOT NULL DEFAULT false,
  done_at    TIMESTAMPTZ,
  done_by    TEXT,
  done_how   TEXT
);
