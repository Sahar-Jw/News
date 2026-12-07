import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The EXPO and Women footers had two fixed texts ("Website" and the link back to the chamber's site). They become settings of their own page,
 * edited together with the rest of that footer. Empty = the previous wording, so nothing changes on the site until someone types a text.
 * Only inserts the missing rows. Idempotent.
 */
export class AddFooterLabelSettings1768450000000 implements MigrationInterface {
  name = 'AddFooterLabelSettings1768450000000';

  public async up(r: QueryRunner): Promise<void> {
    const rows: string[] = [];
    for (const category of ['expo', 'women']) {
      for (const key of ['footer_website_label_ar', 'footer_website_label_en', 'footer_back_label_ar', 'footer_back_label_en']) rows.push(`('${category}', '${key}', NULL, 'text', now())`);
    }
    await r.query(`INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at") VALUES ${rows.join(', ')} ON CONFLICT ("category", "key") DO NOTHING`);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE "category" IN ('expo', 'women') AND "key" IN ('footer_website_label_ar', 'footer_website_label_en', 'footer_back_label_ar', 'footer_back_label_en')`);
  }
}
