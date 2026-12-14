-- top.gg's newer webhooks give each vote an id; retries of the same vote must not count twice
ALTER TABLE votes ADD COLUMN IF NOT EXISTS ext_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS votes_ext_id ON votes (ext_id) WHERE ext_id IS NOT NULL;
