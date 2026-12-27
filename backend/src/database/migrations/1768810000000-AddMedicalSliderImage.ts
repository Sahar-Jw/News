import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMedicalSliderImage1768810000000 implements MigrationInterface {
  name = 'AddMedicalSliderImage1768810000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
      VALUES ('medical', 'slider_image', NULL, 'file', now())
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'medical' AND "key" = 'slider_image'`);
  }
}
