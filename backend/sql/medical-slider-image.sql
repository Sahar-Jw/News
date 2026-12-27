-- Home page -> Medical center slider: the picture setting. Adds one row of site_settings (no table changes).
-- Safe to run more than once: an existing value is never overwritten.
-- The migration AddMedicalSliderImage1768810000000 inserts the same row, so you only need this if you do not run migrations.
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
VALUES ('medical', 'slider_image', NULL, 'file', now())
ON CONFLICT ("category", "key") DO NOTHING;
