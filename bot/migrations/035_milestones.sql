-- Server-count milestones (200, 300, …): asked once, sent once when the owner approves, a gift per person per café
CREATE TABLE IF NOT EXISTS milestones (
  n          INTEGER PRIMARY KEY,
  reached_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at    TIMESTAMPTZ,
  until      TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS milestone_posts (
  guild_id  TEXT NOT NULL,
  n         INTEGER NOT NULL,
  posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, n)
);
CREATE TABLE IF NOT EXISTS milestone_claims (
  guild_id   TEXT NOT NULL,
  user_id    TEXT NOT NULL,
  n          INTEGER NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, user_id, n)
);
