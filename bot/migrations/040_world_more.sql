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
