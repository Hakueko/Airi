-- v1.3: more for the world (licences' strikes fade, HQ staff roles)
ALTER TABLE licences ADD COLUMN IF NOT EXISTS strike_at TIMESTAMPTZ;
ALTER TABLE hqs ADD COLUMN IF NOT EXISTS staff_role TEXT;  -- the role in a Regional HQ that may manage its baristas
-- Everything that moves value between players or changes someone's standing (trades, gifts, market, staff actions)
CREATE TABLE IF NOT EXISTS audit (
  id     BIGSERIAL PRIMARY KEY,
  at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor  TEXT,
  kind   TEXT NOT NULL,
  target TEXT,
  guild_id TEXT,
  data   JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS audit_target ON audit (target, at DESC);
CREATE INDEX IF NOT EXISTS audit_actor ON audit (actor, at DESC);
-- Collectibles (the catalogue lives in lib/collect.js)
CREATE TABLE IF NOT EXISTS collection (
  user_id  TEXT NOT NULL,
  item     TEXT NOT NULL,
  qty      INTEGER NOT NULL DEFAULT 1 CHECK (qty >= 0),
  first_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source   TEXT,
  PRIMARY KEY (user_id, item)
);
CREATE TABLE IF NOT EXISTS collection_log (user_id TEXT NOT NULL, item TEXT NOT NULL, source TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS collection_log_user ON collection_log (user_id, at DESC);
CREATE TABLE IF NOT EXISTS sets_done (user_id TEXT NOT NULL, set_key TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id, set_key));
CREATE TABLE IF NOT EXISTS crates (user_id TEXT NOT NULL, crate TEXT NOT NULL, qty INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (user_id, crate));
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS showcase TEXT[] NOT NULL DEFAULT '{}';
-- Achievements: counters for everything people do, and what they've earned
CREATE TABLE IF NOT EXISTS player_stats (user_id TEXT NOT NULL, stat TEXT NOT NULL, n BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (user_id, stat));
ALTER TABLE badges ADD COLUMN IF NOT EXISTS seen BOOLEAN NOT NULL DEFAULT true;
