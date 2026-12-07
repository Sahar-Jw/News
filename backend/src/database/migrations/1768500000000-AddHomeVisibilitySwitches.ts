import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Show / hide switches for the parts of the home page that had none: the breaking-news ticker and the DCC EXPO / promo banner
 * (the chairman's word card already has chairman.visible). They are shown in Settings -> Home page -> Sections & order.
 * Only inserts the missing rows (everything stays visible); nothing that exists is changed. Idempotent.
 */
export class AddHomeVisibilitySwitches1768500000000 implements MigrationInterface {
  name = 'AddHomeVisibilitySwitches1768500000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at") VALUES
        ('sections_home', 'breaking_visible', 'true', 'boolean', now()),
        ('promo', 'visible', 'true', 'boolean', now())
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE ("category", "key") IN (('sections_home', 'breaking_visible'), ('promo', 'visible'))`);
  }
}
