import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Card style of the cover picture ("thumbnail") of news and gallery albums: 'wide' (a landscape picture, shown whole across the
 * card) or 'normal' (the usual card). Empty = not measured yet: the browser measures such a picture when its card is drawn.
 * (Occasions keep theirs inside news.extra, no column needed.) Idempotent.
 */
export class AddThumbnailLayout1768700000000 implements MigrationInterface {
  name = 'AddThumbnailLayout1768700000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`ALTER TABLE "news" ADD COLUMN IF NOT EXISTS "thumbnail_layout" character varying(10)`);
    await r.query(`ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "thumbnail_layout" character varying(10)`);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`ALTER TABLE "galleries" DROP COLUMN IF EXISTS "thumbnail_layout"`);
    await r.query(`ALTER TABLE "news" DROP COLUMN IF EXISTS "thumbnail_layout"`);
  }
}
