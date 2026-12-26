-- Makes the women's membership form the same as the main membership form (feminine Arabic wording for the owner).
-- It REPLACES the fields of the women's form with the main form's fields. Run once in PostgreSQL; run again after changing the main form.
-- Requests already received are not changed.

-- creates the women's form first, if it is not there
INSERT INTO "form_definitions" ("slug", "title_ar", "title_en", "description_ar", "description_en", "success_ar", "success_en", "is_open", "is_listed", "fields", "statuses", "categories", "notify_emails", "send_receipt", "require_consent", "retention_days", "integrations", "context_type", "dedupe", "version", "created_at", "updated_at")
SELECT 'women-membership', 'طلب انتساب - لجنة سيدات الأعمال', 'Membership application - Businesswomen Committee', "description_ar", "description_en", "success_ar", "success_en", true, false, "fields", "statuses", "categories", "notify_emails", "send_receipt", "require_consent", "retention_days", '[]'::jsonb, "context_type", "dedupe", 1, now(), now()
FROM "form_definitions" WHERE "slug" = 'membership'
AND NOT EXISTS (SELECT 1 FROM "form_definitions" WHERE "slug" = 'women-membership');

UPDATE "form_definitions" AS w SET
  "fields" = replace(replace(m."fields"::text, 'صاحب المنشأة', 'صاحبة المنشأة'), 'المفوض بالتوقيع', 'المفوضة بالتوقيع')::jsonb,
  "description_ar" = m."description_ar", "description_en" = m."description_en",
  "success_ar" = m."success_ar", "success_en" = m."success_en",
  "send_receipt" = m."send_receipt", "require_consent" = m."require_consent",
  "version" = w."version" + 1, "updated_at" = now()
FROM "form_definitions" AS m
WHERE w."slug" = 'women-membership' AND m."slug" = 'membership';
