-- Decorations the café bought with its till, and personal mugs for regulars
ALTER TABLE cafes   ADD COLUMN IF NOT EXISTS decor TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE wallets ADD COLUMN IF NOT EXISTS mug   JSONB;
