-- Brewing progress lives in the database, so it survives restarts and deploys
ALTER TABLE orders ADD COLUMN IF NOT EXISTS brew_step     SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS brew_mistakes SMALLINT NOT NULL DEFAULT 0;
