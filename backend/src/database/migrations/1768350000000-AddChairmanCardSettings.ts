import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Settings of the "كلمة رئيس الغرفة" card shown next to the home hero slider (picture, title and description in both languages, and an on/off switch).
 * Only inserts the missing rows; nothing that exists is changed. Idempotent.
 */
export class AddChairmanCardSettings1768350000000 implements MigrationInterface {
  name = 'AddChairmanCardSettings1768350000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at") VALUES
        ('chairman', 'visible', 'true', 'boolean', now()),
        ('chairman', 'image', NULL, 'file', now()),
        ('chairman', 'title_ar', 'كلمة رئيس الغرفة', 'text', now()),
        ('chairman', 'title_en', 'Chairman''s word', 'text', now()),
        ('chairman', 'description_ar', NULL, 'text', now()),
        ('chairman', 'description_en', NULL, 'text', now())
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'chairman'`);
  }
}
