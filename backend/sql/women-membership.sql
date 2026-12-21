-- Women Business Committee membership page. Adds rows only; safe to run more than once. Run once in PostgreSQL.

-- 1) the page's content (edited from Settings -> Women Business Committee -> Membership page)
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'women', 'membership', '{"isOpen":true,"titleAr":"الانتساب","titleEn":"Membership","introAr":"","introEn":"","formLink":"","services":[],"faqs":[]}', 'json', now()
WHERE NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'women' AND "key" = 'membership');

-- 2) its own application form, starting as a copy of the Chamber's membership form (edit it in Settings -> Forms)
INSERT INTO "form_definitions" ("slug", "title_ar", "title_en", "description_ar", "description_en", "success_ar", "success_en", "is_open", "is_listed", "fields", "statuses", "categories", "notify_emails", "send_receipt", "require_consent", "retention_days", "integrations", "context_type", "dedupe", "version", "created_at", "updated_at")
SELECT 'women-membership', 'طلب انتساب - لجنة سيدات الأعمال', 'Membership application - Businesswomen Committee', "description_ar", "description_en", "success_ar", "success_en", true, false, "fields", "statuses", "categories", "notify_emails", "send_receipt", "require_consent", "retention_days", '[]'::jsonb, "context_type", "dedupe", 1, now(), now()
FROM "form_definitions" WHERE "slug" = 'membership'
AND NOT EXISTS (SELECT 1 FROM "form_definitions" WHERE "slug" = 'women-membership');
