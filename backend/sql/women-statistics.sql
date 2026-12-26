-- Women page statistics card. Adds one row only; safe to run more than once. Run once in PostgreSQL.
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'statistics', '[]', 'json', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'statistics');
