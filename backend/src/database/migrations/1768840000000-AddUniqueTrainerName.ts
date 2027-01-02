import { MigrationInterface, QueryRunner } from 'typeorm';

/** Same statement as sql/unique-trainer-name.sql. With duplicates already stored it only warns, so the deploy does not stop. */
export class AddUniqueTrainerName1768840000000 implements MigrationInterface {
  name = 'AddUniqueTrainerName1768840000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS "uq_news_trainer_name" ON "news" ((lower(regexp_replace(btrim("title"), '\\s+', ' ', 'g')))) WHERE "main_category" = 'TRAINER';
EXCEPTION WHEN unique_violation THEN
  RAISE WARNING 'Duplicate trainer names exist: uq_news_trainer_name was not created';
END $$;
`);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DROP INDEX IF EXISTS "uq_news_trainer_name"`);
  }
}
