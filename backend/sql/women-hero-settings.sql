-- Rows the Women page hero editor writes to. Adds only the missing ones (nothing is changed); safe to run more than once.
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'name_ar', 'لجنة سيدات الأعمال', 'text', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'name_ar');
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'name_en', 'Women Business Committee', 'text', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'name_en');
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'tagline_ar', 'تمكين سيدات الأعمال', 'text', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'tagline_ar');
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'tagline_en', 'Empowering Women in Business', 'text', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'tagline_en');
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'logo', NULL, 'file', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'logo');
