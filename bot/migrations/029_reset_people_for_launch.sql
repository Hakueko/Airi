-- Launch day (Dec 2026): a fresh start for everything a person sets once for all servers.
-- Clears birthdays, /rate ratings and notes, profile bios, the yearly birthday-DM marker, and who wished whom.
-- Runs once (like every migration). Server data (cafés, wallets, pets, settings) is not touched.
DELETE FROM birthday_wishes;
DELETE FROM users;
