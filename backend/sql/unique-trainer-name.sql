-- Unique trainer names. Safe to run more than once.
-- If duplicates already exist nothing is changed and a warning is shown. List them with:
--   SELECT lower(regexp_replace(btrim(title), '\s+', ' ', 'g')) AS name, array_agg(id ORDER BY id) AS ids
--   FROM news WHERE main_category = 'TRAINER' GROUP BY 1 HAVING count(*) > 1;
-- Rename or delete the extra ones in the dashboard, then run this file again.
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS "uq_news_trainer_name" ON "news" ((lower(regexp_replace(btrim("title"), '\s+', ' ', 'g')))) WHERE "main_category" = 'TRAINER';
EXCEPTION WHEN unique_violation THEN
  RAISE WARNING 'Duplicate trainer names exist: uq_news_trainer_name was not created';
END $$;
