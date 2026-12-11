-- Tables now follow the Cozy Corner café: 12 tables, the counter stools and the fireside armchairs (60 seats)
ALTER TABLE table_seats ADD COLUMN IF NOT EXISTS seat TEXT;
DELETE FROM table_seats; -- old seats used the 6 old tables
CREATE UNIQUE INDEX IF NOT EXISTS table_seats_seat ON table_seats (guild_id, seat);
