-- Year Airi last sent this person a birthday DM (so it's only once a year)
ALTER TABLE users ADD COLUMN IF NOT EXISTS bday_dm_year SMALLINT;
