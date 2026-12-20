import { MigrationInterface, QueryRunner } from 'typeorm';
import { MERCHANT_SLIDER_SETTINGS } from '../merchant-slider-defaults';

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
const row = (key: string, val: string | null, type: string) => `('one_stop', ${q(key)}, ${val === null ? 'NULL' : q(val)}, ${q(type)}, now())`;

/**
 * Merchant Service Center:
 *  - a new contact setting `one_stop.contact_quad_phone` (رقم الغرفة الرباعي / Chamber four-digit number), edited with the other contact settings of the page;
 *  - the settings of the center's home slider (`one_stop.slider_*`), edited in Settings -> Services & appointments -> Home slider.
 * Only rows of `site_settings` are added (no table changes). Idempotent: ON CONFLICT DO NOTHING, existing values are never overwritten.
 */
export class AddMerchantSliderAndQuadNumber1768800000000 implements MigrationInterface {
  name = 'AddMerchantSliderAndQuadNumber1768800000000';

  public async up(r: QueryRunner): Promise<void> {
    const rows = MERCHANT_SLIDER_SETTINGS.map(([k, type, v]) => row(k, v, type));
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
      VALUES ${rows.join(', ')}
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'one_stop' AND ("key" = 'contact_quad_phone' OR "key" LIKE 'slider\\_%')`);
  }
}
