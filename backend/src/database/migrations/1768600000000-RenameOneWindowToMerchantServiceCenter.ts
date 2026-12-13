import { MigrationInterface, QueryRunner } from 'typeorm';

const OLD_AR = 'النافذة الواحدة';
const NEW_AR = 'مركز خدمة التجار';
const NEW_EN = 'Merchant Service Center';

/**
 * "One-stop window" (النافذة الواحدة) is now called "Merchant Service Center" (مركز خدمة التجار) everywhere it is stored as data:
 * the main-menu and footer links, the contact form of that page, the texts in Settings and the department of the seeded services.
 * Only exact old names are replaced (a link / form the admin already renamed is not touched). The page address /one-stop does not change.
 * Idempotent: a second run finds nothing to replace.
 */
export class RenameOneWindowToMerchantServiceCenter1768600000000 implements MigrationInterface {
  name = 'RenameOneWindowToMerchantServiceCenter1768600000000';

  public async up(r: QueryRunner): Promise<void> {
    // menu + footer links
    for (const table of ['nav_items', 'footer_links']) {
      await r.query(
        `UPDATE "${table}" SET "title_ar" = $1, "title_en" = $2, "updated_at" = now()
         WHERE "url" = '/one-stop' AND ("title_ar" = $3 OR "title_en" ILIKE 'one-stop%')`,
        [NEW_AR, NEW_EN, OLD_AR],
      );
    }
    // the contact form of the page (only while it still has the old title)
    await r.query(
      `UPDATE "form_definitions" SET "title_ar" = $1, "title_en" = $2, "updated_at" = now()
       WHERE "slug" = 'contact-one-stop' AND ("title_ar" LIKE '%' || $3 || '%' OR "title_en" ILIKE '%one-stop%')`,
      [`تواصل معنا - ${NEW_AR}`, `Contact us - ${NEW_EN}`, OLD_AR],
    );
    // texts written in Settings (plain text / JSON values)
    await r.query(
      `UPDATE "site_settings" SET "value" = replace(replace(replace("value", $1, $2), 'One-Stop Window', $3), 'One-stop window', $3), "updated_at" = now()
       WHERE "value_type" IN ('text', 'json') AND ("value" LIKE '%' || $1 || '%' OR "value" LIKE '%One-Stop Window%' OR "value" LIKE '%One-stop window%')`,
      [OLD_AR, NEW_AR, NEW_EN],
    );
    // the department shown on the seeded services
    await r.query(
      `UPDATE "news" SET "extra" = replace(replace("extra"::text, '"${OLD_AR}"', '"${NEW_AR}"'), '"One-Stop Window"', '"${NEW_EN}"')::jsonb
       WHERE "main_category" = 'SERVICE' AND ("extra"::text LIKE '%"${OLD_AR}"%' OR "extra"::text LIKE '%"One-Stop Window"%')`,
    );
  }

  public async down(r: QueryRunner): Promise<void> {
    for (const table of ['nav_items', 'footer_links']) {
      await r.query(`UPDATE "${table}" SET "title_ar" = $1, "title_en" = 'One-stop window', "updated_at" = now() WHERE "url" = '/one-stop' AND "title_ar" = $2`, [OLD_AR, NEW_AR]);
    }
  }
}
