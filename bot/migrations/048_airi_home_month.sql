-- v1.3.2: café of the month (the gallery picture with the most love) and the season Airi decorated for
ALTER TABLE airi_home ADD COLUMN IF NOT EXISTS last_gallery TEXT; -- 'YYYY-MM' of the month last picked
ALTER TABLE airi_home ADD COLUMN IF NOT EXISTS season TEXT;       -- the season key the café is decorated for
