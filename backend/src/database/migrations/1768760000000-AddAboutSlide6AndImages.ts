import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Home About slider: a 6th slide and an optional picture for each slide (shown beside the text, never as the slide's background).
 * Only inserts the missing rows; nothing that exists is changed. Idempotent.
 */
export class AddAboutSlide6AndImages1768760000000 implements MigrationInterface {
  name = 'AddAboutSlide6AndImages1768760000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at") VALUES
        ('about', 'slide1_image', NULL, 'file', now()),
        ('about', 'slide2_image', NULL, 'file', now()),
        ('about', 'slide3_image', NULL, 'file', now()),
        ('about', 'slide4_image', NULL, 'file', now()),
        ('about', 'slide5_image', NULL, 'file', now()),
        ('about', 'slide6_image', NULL, 'file', now()),
        ('about', 'slide6_title_ar', NULL, 'text', now()),
        ('about', 'slide6_title_en', NULL, 'text', now()),
        ('about', 'slide6_text_ar', NULL, 'text', now()),
        ('about', 'slide6_text_en', NULL, 'text', now())
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'about' AND ("key" = 'slide6_title_ar' OR "key" = 'slide6_title_en' OR "key" = 'slide6_text_ar' OR "key" = 'slide6_text_en' OR "key" ~ '^slide[1-6]_image$')`);
  }
}
