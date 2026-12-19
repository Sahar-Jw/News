-- Adds the newsletter-subscribe form to form_definitions (matching migration 1768800000000-AddNewsletterSubscribeForm.ts).
-- Idempotent and non-destructive: safe to run more than once; never overwrites an existing form.

INSERT INTO "form_definitions" (
  "slug",
  "title_ar",
  "title_en",
  "success_ar",
  "success_en",
  "is_open",
  "is_listed",
  "fields",
  "statuses",
  "categories",
  "notify_emails",
  "send_receipt",
  "require_consent",
  "context_type",
  "dedupe",
  "integrations",
  "version",
  "created_at",
  "updated_at"
)
VALUES (
  'newsletter-subscribe',
  'الاشتراك في النشرة البريدية',
  'Newsletter subscription',
  'شكراً لك! أرسلنا إليك رسالة لتأكيد بريدك الإلكتروني.',
  'Thank you! We sent you an e-mail to confirm your address.',
  true,
  false,
  '[{"key":"email","type":"email","labelAr":"البريد الإلكتروني","labelEn":"E-mail","required":true,"role":"email"},{"key":"phone","type":"phone","labelAr":"رقم الواتساب (اختياري)","labelEn":"WhatsApp number (optional)","helpAr":"للحصول على الأخبار عبر واتساب أيضاً (بالصيغة الدولية)","helpEn":"To also receive news on WhatsApp (international format)","role":"phone"},{"key":"topics","type":"multiselect","labelAr":"المواضيع التي ترغب باستلامها","labelEn":"Topics you want to receive","options":[{"value":"news","ar":"الأخبار","en":"News"},{"value":"courses","ar":"الدورات","en":"Courses"},{"value":"events","ar":"الفعاليات","en":"Events"},{"value":"decisions","ar":"القرارات","en":"Decisions"},{"value":"circulars","ar":"التعاميم","en":"Circulars"},{"value":"economic","ar":"الفرص الاقتصادية","en":"Economic opportunities"},{"value":"committees","ar":"أخبار اللجان","en":"Committee news"}]}]'::jsonb,
  '[{"key":"new","ar":"جديد","en":"New","color":"#2563eb"},{"key":"reviewed","ar":"تمت المراجعة","en":"Reviewed","color":"#059669"}]'::jsonb,
  '[]'::jsonb,
  NULL,
  false,
  false,
  'newsletter',
  NULL,
  '[]'::jsonb,
  1,
  now(),
  now()
)
ON CONFLICT ("slug") DO NOTHING;

-- Optional: record the migration in TypeORM's migrations table (only if that table exists).
INSERT INTO "migrations" ("timestamp", "name")
SELECT 1768800000000, 'AddNewsletterSubscribeForm1768800000000'
WHERE NOT EXISTS (
  SELECT 1 FROM "migrations" WHERE "name" = 'AddNewsletterSubscribeForm1768800000000'
);
