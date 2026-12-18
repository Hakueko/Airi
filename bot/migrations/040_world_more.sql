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
-- Players' standing in the world (set by the owner): muted from trading/social, or banned from Airi
CREATE TABLE IF NOT EXISTS player_flags (
  user_id     TEXT PRIMARY KEY,
  muted_until TIMESTAMPTZ,
  banned      BOOLEAN NOT NULL DEFAULT false,
  reason      TEXT,
  at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- The world market: things for sale (the item waits with Airi until it's sold, taken back or expires)
CREATE TABLE IF NOT EXISTS market (
  id         SERIAL PRIMARY KEY,
  seller     TEXT NOT NULL,
  item       TEXT NOT NULL,
  qty        INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  price      INTEGER NOT NULL CHECK (price > 0),          -- per piece
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '14 days',
  state      TEXT NOT NULL DEFAULT 'open',                -- open, sold, back
  buyer      TEXT,
  sold_at    TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS market_open ON market (item, price) WHERE state = 'open';
CREATE INDEX IF NOT EXISTS market_seller ON market (seller) WHERE state = 'open';
-- Trades: Airi holds both sides until both people say yes
CREATE TABLE IF NOT EXISTS trades (
  id          SERIAL PRIMARY KEY,
  a           TEXT NOT NULL,
  b           TEXT NOT NULL,
  a_items     JSONB NOT NULL DEFAULT '{}'::jsonb,   -- item -> qty
  b_items     JSONB NOT NULL DEFAULT '{}'::jsonb,
  a_credits   INTEGER NOT NULL DEFAULT 0,
  b_credits   INTEGER NOT NULL DEFAULT 0,
  a_ok        BOOLEAN NOT NULL DEFAULT false,
  b_ok        BOOLEAN NOT NULL DEFAULT false,
  state       TEXT NOT NULL DEFAULT 'open',          -- open, done, cancelled, expired
  guild_id    TEXT,
  channel_id  TEXT,
  message_id  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  done_at     TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS trades_people ON trades (a, b, created_at DESC);
-- Gifts between players (credits or a collectible), with a little note
CREATE TABLE IF NOT EXISTS gifts (
  id        SERIAL PRIMARY KEY,
  sender    TEXT NOT NULL,
  receiver  TEXT NOT NULL,
  item      TEXT,
  credits   INTEGER NOT NULL DEFAULT 0,
  note      TEXT,
  guild_id  TEXT,
  at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  opened    BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS gifts_sender ON gifts (sender, at DESC);
CREATE INDEX IF NOT EXISTS gifts_receiver ON gifts (receiver) WHERE NOT opened;
-- Friends (both ways once accepted)
CREATE TABLE IF NOT EXISTS friends (
  a      TEXT NOT NULL,
  b      TEXT NOT NULL,
  state  TEXT NOT NULL DEFAULT 'asked',   -- asked (a asked b), friends
  since  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (a, b)
);
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ NOT NULL DEFAULT now();  -- when they first played in the Airi world
-- Little notes for a player, shown privately the next time they use Airi (a sale, a gift, a friend request…)
CREATE TABLE IF NOT EXISTS player_notes (id BIGSERIAL PRIMARY KEY, user_id TEXT NOT NULL, text TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), seen BOOLEAN NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS player_notes_new ON player_notes (user_id) WHERE NOT seen;
-- The Plaza: the Airi world's shared feed (big moments, and short posts from players)
CREATE TABLE IF NOT EXISTS plaza (
  id       BIGSERIAL PRIMARY KEY,
  kind     TEXT NOT NULL,               -- post, graduate, rare, set, cafe_level, cotw, boss, season…
  user_id  TEXT,
  guild_id TEXT,
  text     TEXT NOT NULL,
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  hidden   BOOLEAN NOT NULL DEFAULT false,
  likes    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS plaza_recent ON plaza (at DESC) WHERE NOT hidden;
CREATE TABLE IF NOT EXISTS plaza_likes (post_id BIGINT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY (post_id, user_id));
-- Home cafés: everyone's own little café room
CREATE TABLE IF NOT EXISTS homes (
  user_id  TEXT PRIMARY KEY,
  name     TEXT,
  layout   JSONB NOT NULL DEFAULT '{}'::jsonb,   -- slot -> item
  owned    TEXT[] NOT NULL DEFAULT '{}',
  visits   INTEGER NOT NULL DEFAULT 0,
  hearts   INTEGER NOT NULL DEFAULT 0,
  open     BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS home_visits (host TEXT NOT NULL, guest TEXT NOT NULL, day DATE NOT NULL DEFAULT CURRENT_DATE, note TEXT, hearted BOOLEAN NOT NULL DEFAULT false, PRIMARY KEY (host, guest, day));
-- Sister cafés (two servers linked) and visits to other cafés
CREATE TABLE IF NOT EXISTS sisters (a TEXT NOT NULL, b TEXT NOT NULL, since TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (a, b));
CREATE TABLE IF NOT EXISTS sister_codes (code TEXT PRIMARY KEY, guild_id TEXT NOT NULL, by_user TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS cafe_visits (user_id TEXT NOT NULL, guild_id TEXT NOT NULL, day DATE NOT NULL DEFAULT CURRENT_DATE, PRIMARY KEY (user_id, guild_id, day));
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS plaza_on BOOLEAN NOT NULL DEFAULT true;     -- show the Plaza and accept visitors
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS visitors_on BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS cotw INTEGER NOT NULL DEFAULT 0;              -- times it was café of the week
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS welcome_drink TEXT;                            -- what visitors are offered
-- Postcards between friends
CREATE TABLE IF NOT EXISTS postcards (id SERIAL PRIMARY KEY, sender TEXT NOT NULL, receiver TEXT NOT NULL, card TEXT, text TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now(), read BOOLEAN NOT NULL DEFAULT false);
CREATE INDEX IF NOT EXISTS postcards_to ON postcards (receiver, at DESC);
