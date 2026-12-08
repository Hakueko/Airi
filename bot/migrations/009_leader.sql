-- Only one copy of the bot may be online at a time (Render briefly runs two during a deploy)
CREATE TABLE IF NOT EXISTS bot_leader (
  id         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  holder     TEXT,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO bot_leader (id) VALUES (1) ON CONFLICT DO NOTHING;
