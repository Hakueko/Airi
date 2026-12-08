-- The pets got a redesign: move the old four to their closest new friend
UPDATE pets SET type = CASE type
  WHEN 'orangekitty' THEN 'gingercat'
  WHEN 'bluekitty'   THEN 'blackcat'
  WHEN 'brownwestie' THEN 'corgi'
  WHEN 'whitewestie' THEN 'bunny'
  ELSE type END
WHERE type IN ('orangekitty', 'bluekitty', 'brownwestie', 'whitewestie');
