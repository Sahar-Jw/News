import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The home page gets a "كلمة رئيس الغرفة" card next to the hero; it opens the list of every news that contains that phrase
 * (title, subject or body). The flag is maintained by the News entity on every save; this migration adds the column and
 * fills it for the existing rows (same rule as mentionsChairmanWord() in common/utils/text.ts).
 * Safe to run twice (IF NOT EXISTS) and it only reads the news table once.
 */
export class AddNewsChairmanWordFlag1768310000000 implements MigrationInterface {
  name = 'AddNewsChairmanWordFlag1768310000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "news" ADD COLUMN IF NOT EXISTS "mentions_chairman_word" boolean NOT NULL DEFAULT false`);

    await q.query(`
      UPDATE "news"
      SET "mentions_chairman_word" = true
      WHERE regexp_replace(
              regexp_replace(
                coalesce("title", '') || ' ' || coalesce("subject", '') || ' ' ||
                replace(regexp_replace(coalesce("body", ''), '<[^>]+>', '', 'g'), '&nbsp;', ' '),
                '[\\u0640\\u064B-\\u065F\\u0670]', '', 'g'
              ),
              '\\s+', ' ', 'g'
            ) ~ 'كلمة[\\s\\u00A0]+رئيس[\\s\\u00A0]+الغرفة'
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "news" DROP COLUMN IF EXISTS "mentions_chairman_word"`);
  }
}
