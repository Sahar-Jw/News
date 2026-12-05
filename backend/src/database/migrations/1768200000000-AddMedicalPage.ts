import { MigrationInterface, QueryRunner } from 'typeorm';
import { MEDICAL_ABOUT_AR, MEDICAL_ABOUT_EN, MEDICAL_SERVICES_AR, MEDICAL_SERVICES_EN } from '../medical-defaults';

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;

/**
 * The medical center now has its own page (/medical):
 *  - new settings `medical.services_ar / services_en` (one service per line, shown on the home card and the page) and a default
 *    description (`about_*`, only where it is still empty);
 *  - a "Medical center" link in the Services group of the main menu and in the Services column of the footer (once; skipped when
 *    the tables or the group do not exist). Both stay editable from Settings -> Main menu / Footer;
 *  - the home section `medical` keeps its title / order / visibility rows (it is shown next to DCC EXPO).
 * Idempotent: existing values are never overwritten.
 */
export class AddMedicalPage1768200000000 implements MigrationInterface {
  name = 'AddMedicalPage1768200000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
      VALUES ('medical', 'services_ar', ${q(MEDICAL_SERVICES_AR)}, 'text', now()), ('medical', 'services_en', ${q(MEDICAL_SERVICES_EN)}, 'text', now())
      ON CONFLICT ("category", "key") DO NOTHING
    `);
    await r.query(`UPDATE "site_settings" SET "value" = ${q(MEDICAL_ABOUT_AR)}, "updated_at" = now() WHERE "category" = 'medical' AND "key" = 'about_ar' AND COALESCE("value", '') = ''`);
    await r.query(`UPDATE "site_settings" SET "value" = ${q(MEDICAL_ABOUT_EN)}, "updated_at" = now() WHERE "category" = 'medical' AND "key" = 'about_en' AND COALESCE("value", '') = ''`);

    if ((await r.query(`SELECT to_regclass('public.nav_items') AS t`))[0]?.t) {
      await r.query(`
        INSERT INTO "nav_items" ("group_id", "title_ar", "title_en", "url", "sort_order")
        SELECT g."id", 'المركز الطبي', 'Medical center', '/medical', COALESCE((SELECT MAX("sort_order") + 1 FROM "nav_items" WHERE "group_id" = g."id"), 0)
        FROM "nav_groups" g
        WHERE g."title_ar" = 'الخدمات' AND NOT EXISTS (SELECT 1 FROM "nav_items" WHERE "url" = '/medical')
        ORDER BY g."id" LIMIT 1
      `);
    }
    if ((await r.query(`SELECT to_regclass('public.footer_links') AS t`))[0]?.t) {
      await r.query(`
        INSERT INTO "footer_links" ("group_id", "title_ar", "title_en", "url", "sort_order")
        SELECT g."id", 'المركز الطبي', 'Medical center', '/medical', COALESCE((SELECT MAX("sort_order") + 1 FROM "footer_links" WHERE "group_id" = g."id"), 0)
        FROM "footer_groups" g
        WHERE g."title_ar" = 'خدمات' AND g."kind" = 'links' AND NOT EXISTS (SELECT 1 FROM "footer_links" WHERE "url" = '/medical')
        ORDER BY g."id" LIMIT 1
      `);
    }
  }

  public async down(r: QueryRunner): Promise<void> {
    if ((await r.query(`SELECT to_regclass('public.nav_items') AS t`))[0]?.t) await r.query(`DELETE FROM "nav_items" WHERE "url" = '/medical'`);
    if ((await r.query(`SELECT to_regclass('public.footer_links') AS t`))[0]?.t) await r.query(`DELETE FROM "footer_links" WHERE "url" = '/medical'`);
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'medical' AND "key" IN ('services_ar', 'services_en')`);
  }
}
