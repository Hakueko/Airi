-- Interactions (hug, pat, poke, bonk, kiss, cheers, latte art): how many times one person did it to another
CREATE TABLE IF NOT EXISTS interactions (
  guild_id TEXT NOT NULL,
  giver TEXT NOT NULL,
  receiver TEXT NOT NULL,
  kind TEXT NOT NULL,
  n INT NOT NULL DEFAULT 0,
  last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, giver, receiver, kind)
);
CREATE INDEX IF NOT EXISTS interactions_receiver ON interactions (guild_id, receiver);

-- Bonds between two people in a server: partner (married, one each) and bestie (up to 3). a < b.
CREATE TABLE IF NOT EXISTS bonds (
  guild_id TEXT NOT NULL,
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  kind TEXT NOT NULL,
  since TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guild_id, a, b, kind)
);
