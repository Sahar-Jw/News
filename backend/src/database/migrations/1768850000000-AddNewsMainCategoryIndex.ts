import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Every content type (FAQ, documents, board, occasions, committees ...) is read with `WHERE main_category IN (...) ORDER BY id`.
 * The existing news indexes all start with `language`, so those reads scanned the whole `news` table; this one serves them directly.
 * Idempotent (IF NOT EXISTS) and only adds an index: no data or column changes.
 */
export class AddNewsMainCategoryIndex1768850000000 implements MigrationInterface {
  name = 'AddNewsMainCategoryIndex1768850000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`CREATE INDEX IF NOT EXISTS "idx_news_main_category_id" ON "news" ("main_category", "id")`);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`DROP INDEX IF EXISTS "idx_news_main_category_id"`);
  }
}
