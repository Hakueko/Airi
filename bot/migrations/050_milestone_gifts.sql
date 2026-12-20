-- Milestone credits once per person, not once per café: credits are global since v1.3, so opening the gift in
-- every café made them stack. The badge stays per café (badges are per server); the credits come with the first one.
CREATE TABLE IF NOT EXISTS milestone_gifts (
  user_id    TEXT NOT NULL,
  n          INTEGER NOT NULL,
  guild_id   TEXT NOT NULL,              -- the café where it was opened
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, n)
);
-- people who already opened a gift keep what they got, but can't collect its credits again
INSERT INTO milestone_gifts (user_id, n, guild_id, claimed_at)
  SELECT DISTINCT ON (user_id, n) user_id, n, guild_id, claimed_at FROM milestone_claims ORDER BY user_id, n, claimed_at
  ON CONFLICT DO NOTHING;
