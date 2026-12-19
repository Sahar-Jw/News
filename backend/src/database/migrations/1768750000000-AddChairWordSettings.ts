import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The chairman's card now opens the written word (not a list of news): adds the full text of the word (Arabic / English).
 * Also adds the chairwoman's word card of the Women Business Committee page (switch, picture, title, short description, full word).
 * Only inserts the missing rows; nothing that exists is changed. Idempotent.
 */
export class AddChairWordSettings1768750000000 implements MigrationInterface {
  name = 'AddChairWordSettings1768750000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at") VALUES
        ('chairman', 'word_ar', NULL, 'text', now()),
        ('chairman', 'word_en', NULL, 'text', now()),
        ('women', 'chair_visible', 'true', 'boolean', now()),
        ('women', 'chair_image', NULL, 'file', now()),
        ('women', 'chair_title_ar', 'كلمة رئيسة اللجنة', 'text', now()),
        ('women', 'chair_title_en', 'Chairwoman''s word', 'text', now()),
        ('women', 'chair_description_ar', NULL, 'text', now()),
        ('women', 'chair_description_en', NULL, 'text', now()),
        ('women', 'chair_word_ar', NULL, 'text', now()),
        ('women', 'chair_word_en', NULL, 'text', now())
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DELETE FROM "site_settings" WHERE ("category", "key") IN (('chairman', 'word_ar'), ('chairman', 'word_en'), ('women', 'chair_visible'), ('women', 'chair_image'), ('women', 'chair_title_ar'), ('women', 'chair_title_en'), ('women', 'chair_description_ar'), ('women', 'chair_description_en'), ('women', 'chair_word_ar'), ('women', 'chair_word_en'))`);
  }
}
