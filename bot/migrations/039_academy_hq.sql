-- v1.3 stage 2: the Barista Academy, licences, HQs and the global order board

-- Licensed baristas (one licence per player, numbered in order)
CREATE TABLE IF NOT EXISTS licences (
  user_id    TEXT PRIMARY KEY,
  number     SERIAL UNIQUE,
  tier       TEXT NOT NULL DEFAULT 'barista',        -- barista, senior, mentor, head
  hq_guild   TEXT NOT NULL,                          -- where the Academy was passed
  issued_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  brews      INTEGER NOT NULL DEFAULT 0,             -- orders brewed from the global board
  shift_min  INTEGER NOT NULL DEFAULT 0,             -- minutes on shift
  strikes    SMALLINT NOT NULL DEFAULT 0,
  suspended_until TIMESTAMPTZ,
  revoked    BOOLEAN NOT NULL DEFAULT false,
  promoted_at TIMESTAMPTZ
);
-- Someone working through the Academy
CREATE TABLE IF NOT EXISTS academy_runs (
  user_id    TEXT PRIMARY KEY,
  hq_guild   TEXT NOT NULL,
  step       TEXT NOT NULL DEFAULT 'lessons',        -- lessons, practice, quiz, exam, code, done
  data       JSONB NOT NULL DEFAULT '{}'::jsonb,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  retry_at   TIMESTAMPTZ,
  passed_at  TIMESTAMPTZ
);
-- HQs: the main HQ (the community server) and approved Regional HQs
CREATE TABLE IF NOT EXISTS hqs (
  guild_id   TEXT PRIMARY KEY,
  status     TEXT NOT NULL,                          -- main, applied, trial, active, paused, revoked, declined
  name       TEXT,
  lang       TEXT,
  timezone   TEXT,
  about      TEXT,
  rules_url  TEXT,
  lead_id    TEXT,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ,
  decided_by TEXT,
  trial_until TIMESTAMPTZ,
  warned_at  TIMESTAMPTZ,
  channels   JSONB NOT NULL DEFAULT '{}'::jsonb,     -- academy, board, events
  roles      JSONB NOT NULL DEFAULT '{}'::jsonb,     -- barista, senior, mentor, head
  review_msg TEXT                                    -- the application in the main HQ
);
-- Orders on the global board, and where they're shown (one message per HQ order board)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS global_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS barista_guild TEXT;
CREATE INDEX IF NOT EXISTS orders_global ON orders (global_at) WHERE status = 'waiting' AND global_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS order_boards (
  order_id   INTEGER NOT NULL,
  channel_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  PRIMARY KEY (order_id, channel_id)
);
-- Licensed baristas on shift for the global board
CREATE TABLE IF NOT EXISTS board_shifts (
  user_id    TEXT PRIMARY KEY,
  since      TIMESTAMPTZ NOT NULL DEFAULT now(),
  until      TIMESTAMPTZ NOT NULL
);
-- Guests' hearts for the baristas who served them (favourite baristas get a ping when that guest orders)
CREATE TABLE IF NOT EXISTS barista_hearts (
  guest_id   TEXT NOT NULL,
  barista_id TEXT NOT NULL,
  hearts     INTEGER NOT NULL DEFAULT 0,
  last_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (guest_id, barista_id)
);
-- How a café handles its orders: local (own baristas only), overflow (global board when nobody takes it), global
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS order_mode TEXT NOT NULL DEFAULT 'overflow';
