-- Café levels: the café grows with every order it serves
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS xp     INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS level  INTEGER NOT NULL DEFAULT 1;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS served INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cafes ADD COLUMN IF NOT EXISTS last_party TIMESTAMPTZ;

-- Cafés that already sold things start with that as XP (levels are worked out on the next order)
UPDATE cafes SET xp = total_sales WHERE xp = 0 AND total_sales > 0;
UPDATE cafes c SET served = s.n FROM (SELECT guild_id, count(*)::int AS n FROM orders WHERE status = 'served' GROUP BY guild_id) s
WHERE c.guild_id = s.guild_id AND c.served = 0;
