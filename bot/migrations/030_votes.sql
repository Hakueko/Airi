-- top.gg votes: each vote is a reward the person claims with /vote in a server of their choice
CREATE TABLE IF NOT EXISTS votes (
  id            SERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL,
  voted_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  weekend       BOOLEAN NOT NULL DEFAULT false,   -- top.gg counts weekend votes double, so do we
  claimed_guild TEXT,
  claimed_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS votes_user ON votes (user_id, voted_at);
