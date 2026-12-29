import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Every block of the home page is its own section: the breaking-news ticker, the Merchant Service Center slider, the DCC EXPO banner
 * and the middle ads get a position, and every section gets its title / small label / description rows. Only inserts what is
 * missing (and renumbers the positions). Idempotent. Same statements as sql/2026-12-28-home-sections.sql.
 */
export class AddHomeSectionRows1768830000000 implements MigrationInterface {
  name = 'AddHomeSectionRows1768830000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
-- 1. Every text and switch row of every home section (existing values are never changed)
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at") VALUES
  ('sections_home', 'hero_visible', 'true', 'boolean', now()),
  ('sections_home', 'breaking_visible', 'true', 'boolean', now()),
  ('sections_home', 'about_title_ar', 'عن الموقع', 'text', now()),
  ('sections_home', 'about_title_en', 'About us', 'text', now()),
  ('sections_home', 'about_visible', 'true', 'boolean', now()),
  ('sections_home', 'about_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'about_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'about_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'about_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'shortcuts_title_ar', 'اختصارات سريعة', 'text', now()),
  ('sections_home', 'shortcuts_title_en', 'Quick links', 'text', now()),
  ('sections_home', 'shortcuts_visible', 'true', 'boolean', now()),
  ('sections_home', 'shortcuts_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'shortcuts_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'shortcuts_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'shortcuts_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'medical_title_ar', 'المركز الطبي', 'text', now()),
  ('sections_home', 'medical_title_en', 'Medical Center', 'text', now()),
  ('sections_home', 'medical_visible', 'true', 'boolean', now()),
  ('sections_home', 'medical_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'medical_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'medical_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'medical_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'merchant_title_ar', 'مركز خدمة التجار', 'text', now()),
  ('sections_home', 'merchant_title_en', 'Merchant Service Center', 'text', now()),
  ('sections_home', 'merchant_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'merchant_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'merchant_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'merchant_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'expo_title_ar', 'إعلان مميز', 'text', now()),
  ('sections_home', 'expo_title_en', 'Featured', 'text', now()),
  ('sections_home', 'expo_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'expo_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'expo_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'expo_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'featured_title_ar', 'الأخبار المميزة', 'text', now()),
  ('sections_home', 'featured_title_en', 'Featured News', 'text', now()),
  ('sections_home', 'featured_visible', 'true', 'boolean', now()),
  ('sections_home', 'featured_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'featured_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'featured_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'featured_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'news_title_ar', 'آخر الأخبار', 'text', now()),
  ('sections_home', 'news_title_en', 'Latest News', 'text', now()),
  ('sections_home', 'news_visible', 'true', 'boolean', now()),
  ('sections_home', 'news_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'news_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'news_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'news_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'agenda_title_ar', 'أجندة الغرفة', 'text', now()),
  ('sections_home', 'agenda_title_en', 'Chamber agenda', 'text', now()),
  ('sections_home', 'agenda_visible', 'true', 'boolean', now()),
  ('sections_home', 'agenda_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'agenda_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'agenda_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'agenda_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'women_title_ar', 'لجنة سيدات الأعمال', 'text', now()),
  ('sections_home', 'women_title_en', 'Women Business Committee', 'text', now()),
  ('sections_home', 'women_visible', 'true', 'boolean', now()),
  ('sections_home', 'women_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'women_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'women_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'women_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'gallery_title_ar', 'معرض الصور', 'text', now()),
  ('sections_home', 'gallery_title_en', 'Photo gallery', 'text', now()),
  ('sections_home', 'gallery_visible', 'true', 'boolean', now()),
  ('sections_home', 'gallery_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'gallery_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'gallery_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'gallery_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'team_title_ar', 'فريقنا', 'text', now()),
  ('sections_home', 'team_title_en', 'Our Team', 'text', now()),
  ('sections_home', 'team_visible', 'true', 'boolean', now()),
  ('sections_home', 'team_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'team_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'team_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'team_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'services_title_ar', 'خدماتنا', 'text', now()),
  ('sections_home', 'services_title_en', 'Our Services', 'text', now()),
  ('sections_home', 'services_visible', 'true', 'boolean', now()),
  ('sections_home', 'services_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'services_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'services_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'services_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'testimonials_title_ar', 'آراء العملاء', 'text', now()),
  ('sections_home', 'testimonials_title_en', 'Testimonials', 'text', now()),
  ('sections_home', 'testimonials_visible', 'true', 'boolean', now()),
  ('sections_home', 'testimonials_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'testimonials_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'testimonials_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'testimonials_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'partners_title_ar', 'شركاؤنا', 'text', now()),
  ('sections_home', 'partners_title_en', 'Our Partners', 'text', now()),
  ('sections_home', 'partners_visible', 'true', 'boolean', now()),
  ('sections_home', 'partners_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'partners_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'partners_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'partners_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'experts_title_ar', 'خبراؤنا', 'text', now()),
  ('sections_home', 'experts_title_en', 'Our Experts', 'text', now()),
  ('sections_home', 'experts_visible', 'true', 'boolean', now()),
  ('sections_home', 'experts_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'experts_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'experts_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'experts_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'statistics_title_ar', 'إحصائياتنا', 'text', now()),
  ('sections_home', 'statistics_title_en', 'Our Statistics', 'text', now()),
  ('sections_home', 'statistics_visible', 'true', 'boolean', now()),
  ('sections_home', 'statistics_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'statistics_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'statistics_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'statistics_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'company_title_ar', 'الشركات الشريكة', 'text', now()),
  ('sections_home', 'company_title_en', 'Partner Companies', 'text', now()),
  ('sections_home', 'company_visible', 'true', 'boolean', now()),
  ('sections_home', 'company_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'company_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'company_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'company_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'subscribe_title_ar', 'اشترك في نشرتنا', 'text', now()),
  ('sections_home', 'subscribe_title_en', 'Subscribe to our newsletter', 'text', now()),
  ('sections_home', 'subscribe_visible', 'true', 'boolean', now()),
  ('sections_home', 'subscribe_eyebrow_ar', NULL, 'text', now()),
  ('sections_home', 'subscribe_eyebrow_en', NULL, 'text', now()),
  ('sections_home', 'subscribe_subtitle_ar', NULL, 'text', now()),
  ('sections_home', 'subscribe_subtitle_en', NULL, 'text', now()),
  ('sections_home', 'ads_visible', 'true', 'boolean', now())
ON CONFLICT ("category", "key") DO NOTHING
    `);

    await r.query(`
-- 2. A position for any older section that never had one
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'sections_home', d.code || '_order', d.pos::text, 'number', now()
  FROM (VALUES
    ('hero', 1),
    ('about', 2),
    ('shortcuts', 3),
    ('medical', 4),
    ('featured', 5),
    ('news', 6),
    ('agenda', 7),
    ('women', 8),
    ('gallery', 9),
    ('team', 10),
    ('services', 11),
    ('testimonials', 12),
    ('partners', 13),
    ('experts', 14),
    ('statistics', 15),
    ('company', 16),
    ('subscribe', 17)
  ) AS d(code, pos)
ON CONFLICT ("category", "key") DO NOTHING
    `);

    await r.query(`
-- 3. The merchant slider and the EXPO banner used to sit inside the medical section: if that was hidden, keep them hidden
UPDATE "site_settings" SET "value" = 'false', "updated_at" = now()
 WHERE (("category" = 'one_stop' AND "key" = 'slider_visible') OR ("category" = 'promo' AND "key" = 'visible'))
   AND EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'sections_home' AND "key" = 'medical_visible' AND "value" = 'false')
   AND NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'sections_home' AND "key" = 'merchant_order')
    `);

    await r.query(`
-- 4. Positions of the new sections, keeping the page as it looks now: ticker on top, merchant + EXPO right after
--    the medical center, ads halfway down. Runs only once; afterwards all positions are renumbered 1, 2, 3 ...
WITH pos AS (
  SELECT "key", "value"::numeric AS n FROM "site_settings"
   WHERE "category" = 'sections_home' AND "key" LIKE '%\\_order' AND "value" ~ '^[0-9]+(\\.[0-9]+)?$'
), shown AS (
  SELECT p.n, row_number() OVER (ORDER BY p.n) AS rn, count(*) OVER () AS total
    FROM pos p
    LEFT JOIN "site_settings" v ON v."category" = 'sections_home' AND v."key" = replace(p."key", '_order', '_visible')
   WHERE COALESCE(v."value", 'true') <> 'false'
), medical AS (
  SELECT COALESCE((SELECT n FROM pos WHERE "key" = 'medical_order'), 4) AS n
)
INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
SELECT 'sections_home', x.key, x.val::text, 'number', now()
  FROM (
    SELECT 'breaking_order' AS key, 0::numeric AS val
    UNION ALL SELECT 'merchant_order', n + 0.1 FROM medical
    UNION ALL SELECT 'expo_order', n + 0.2 FROM medical
    UNION ALL SELECT 'ads_order', COALESCE((SELECT n + 0.5 FROM shown WHERE rn = ceil(total / 2.0)), 99)
  ) x
ON CONFLICT ("category", "key") DO NOTHING
    `);

    await r.query(`
-- 5. Renumber 1, 2, 3 ... (same relative order)
UPDATE "site_settings" s SET "value" = r.rn::text, "updated_at" = now()
  FROM (
    SELECT "id", row_number() OVER (ORDER BY "value"::numeric, "id") AS rn FROM "site_settings"
     WHERE "category" = 'sections_home' AND "key" LIKE '%\\_order' AND "value" ~ '^[0-9]+(\\.[0-9]+)?$'
  ) r
 WHERE s."id" = r."id" AND s."value" IS DISTINCT FROM r.rn::text
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    // only the positions of the four new sections: the older code ignores any other added row, and texts typed since must not be lost
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'sections_home' AND "key" IN ('breaking_order', 'merchant_order', 'expo_order', 'ads_order')`);
  }
}
