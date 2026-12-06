import { MigrationInterface, QueryRunner } from 'typeorm';
import { RESERVED_CATEGORY_CODES } from '../../common/content-categories';
import { NEWS_MAIN_CATEGORIES } from '../../common/news-categories';

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
const list = (v: string[]) => v.map(q).join(', ');
const labels = (key: string) => {
  const c = NEWS_MAIN_CATEGORIES.find((x) => x.key === key)!;
  return list([c.ar, c.en]);
};
const video = NEWS_MAIN_CATEGORIES.find((c) => c.key === 'video')!;

/** The schema part: one photo album per news item. Idempotent. */
export const ALBUM_SCHEMA_SQL = [
  `ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "news_id" bigint`,
  `ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "extra_images" jsonb`,
  `ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "published_at" timestamptz`,
  `DO $$ BEGIN
     IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_galleries_news') THEN
       ALTER TABLE "galleries" ADD CONSTRAINT "fk_galleries_news" FOREIGN KEY ("news_id") REFERENCES "news"("id") ON DELETE CASCADE;
     END IF;
   END $$`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "uq_galleries_news_id" ON "galleries" ("news_id") WHERE "news_id" IS NOT NULL`,
];

/** Albums for the news that already exist: every regular news that has pictures gets its album (title, date, pictures; first picture = cover). */
export const ALBUM_BACKFILL_SQL = `
  INSERT INTO "galleries" ("title_ar", "title_en", "kind", "youtube_url", "category", "images", "extra_images", "thumbnail", "news_id", "published_at", "created_by", "created_at", "updated_at")
  SELECT n."title",
         CASE WHEN n."language" = 'en' THEN n."title" ELSE '' END,
         'photos',
         n."youtube_url",
         CASE
           WHEN n."main_category" IN (${labels('events')}) THEN 'event'
           WHEN n."main_category" IN (${labels('visits')}) THEN 'visit'
           WHEN n."main_category" IN (${labels('committees')}) THEN 'committee'
           WHEN n."main_category" IN (${labels('expo')}) THEN 'expo'
           WHEN n."main_category" IN (${labels('video')}) THEN 'coverage'
           ELSE NULL
         END,
         n."images",
         '[]'::jsonb,
         n."images" ->> 0,
         n."id",
         COALESCE(n."publish_at", n."created_at"),
         n."created_by",
         now(),
         now()
  FROM "news" n
  WHERE n."main_category" NOT IN (${list(RESERVED_CATEGORY_CODES)})
    AND jsonb_typeof(n."images") = 'array'
    AND jsonb_array_length(n."images") > 0
    AND NOT EXISTS (SELECT 1 FROM "galleries" g WHERE g."news_id" = n."id")
`;

/** A «أخبار مصورة» link next to the gallery link in the main menu and in the footer (once; skipped when the tables or the gallery link do not exist). */
export const VIDEO_NEWS_LINK_SQL = (table: 'nav_items' | 'footer_links', group: 'nav_groups' | 'footer_groups') => `
  INSERT INTO "${table}" ("group_id", "title_ar", "title_en", "url", "sort_order")
  SELECT i."group_id", ${q(video.ar)}, ${q(video.en)}, '/video-news', i."sort_order" + 1
  FROM "${table}" i
  WHERE i."url" = '/gallery' AND NOT EXISTS (SELECT 1 FROM "${table}" WHERE "url" = '/video-news')
  ORDER BY i."id" LIMIT 1
`;

/**
 * - galleries: `news_id` (one album per news, deleted with it), `extra_images` (pictures added to a news album on its own), `published_at` (the date shown);
 * - an album for every existing regular news that has pictures;
 * - the «أخبار مصورة» section (/video-news) is the news category "video": no table of its own; a link to it is added next to the gallery link.
 * Idempotent.
 */
export class NewsAlbumsAndVideoNews1768300000000 implements MigrationInterface {
  name = 'NewsAlbumsAndVideoNews1768300000000';

  public async up(r: QueryRunner): Promise<void> {
    for (const sql of ALBUM_SCHEMA_SQL) await r.query(sql);
    await r.query(ALBUM_BACKFILL_SQL);
    if ((await r.query(`SELECT to_regclass('public.nav_items') AS t`))[0]?.t) await r.query(VIDEO_NEWS_LINK_SQL('nav_items', 'nav_groups'));
    if ((await r.query(`SELECT to_regclass('public.footer_links') AS t`))[0]?.t) await r.query(VIDEO_NEWS_LINK_SQL('footer_links', 'footer_groups'));
  }

  public async down(r: QueryRunner): Promise<void> {
    if ((await r.query(`SELECT to_regclass('public.nav_items') AS t`))[0]?.t) await r.query(`DELETE FROM "nav_items" WHERE "url" = '/video-news'`);
    if ((await r.query(`SELECT to_regclass('public.footer_links') AS t`))[0]?.t) await r.query(`DELETE FROM "footer_links" WHERE "url" = '/video-news'`);
    await r.query(`DELETE FROM "galleries" WHERE "news_id" IS NOT NULL`);
    await r.query(`DROP INDEX IF EXISTS "uq_galleries_news_id"`);
    await r.query(`ALTER TABLE "galleries" DROP CONSTRAINT IF EXISTS "fk_galleries_news"`);
    await r.query(`ALTER TABLE "galleries" DROP COLUMN IF EXISTS "published_at"`);
    await r.query(`ALTER TABLE "galleries" DROP COLUMN IF EXISTS "extra_images"`);
    await r.query(`ALTER TABLE "galleries" DROP COLUMN IF EXISTS "news_id"`);
  }
}
