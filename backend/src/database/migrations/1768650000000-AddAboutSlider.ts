import { MigrationInterface, QueryRunner } from 'typeorm';
import { ABOUT_SETTINGS } from '../about-defaults';

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
const row = (cat: string, key: string, val: string | null | { sql: string }, type: string) =>
  `(${q(cat)}, ${q(key)}, ${val === null ? 'NULL' : typeof val === 'object' ? val.sql : q(val)}, ${q(type)}, now())`;
const ORDER = (k: string) => `(SELECT NULLIF("value", '')::numeric FROM "site_settings" WHERE "category" = 'sections_home' AND "key" = '${k}')`;

/**
 * Home page: new "About" row right under the hero slider = an About slider (3/4 of the row, text slides written in Settings -> Home page -> About)
 * next to the chairman's word card (1/4). The chairman's card no longer sits on top of the hero slider.
 *  - settings category `about`: on/off switch, autoplay, seconds per slide and up to 5 slides (title + text, Arabic and English)
 *  - home section `about` in sections_home (title / order / visible / eyebrow / subtitle), placed right after the hero slider
 * No table is created; everything lives in `site_settings`. Idempotent: ON CONFLICT DO NOTHING, existing values are never overwritten.
 */
export class AddAboutSlider1768650000000 implements MigrationInterface {
  name = 'AddAboutSlider1768650000000';

  public async up(r: QueryRunner): Promise<void> {
    const anchor = `COALESCE(${ORDER('hero_order')}, 1)`;
    // later sections move down one place, the new section takes the free place (only the first time: once about_order exists nothing moves)
    await r.query(`
      UPDATE "site_settings" SET "value" = (("value")::numeric + 1)::text, "updated_at" = now()
      WHERE "category" = 'sections_home' AND right("key", 6) = '_order' AND "value" ~ '^[0-9]+(\\.[0-9]+)?$'
        AND ("value")::numeric > ${anchor}
        AND NOT EXISTS (SELECT 1 FROM "site_settings" WHERE "category" = 'sections_home' AND "key" = 'about_order')
    `);
    const section = [
      row('sections_home', 'about_title_ar', 'عن الموقع', 'text'),
      row('sections_home', 'about_title_en', 'About us', 'text'),
      row('sections_home', 'about_order', { sql: `(${anchor} + 1)::text` }, 'number'),
      row('sections_home', 'about_visible', 'true', 'boolean'),
      ...['eyebrow_ar', 'eyebrow_en', 'subtitle_ar', 'subtitle_en'].map((k) => row('sections_home', `about_${k}`, null, 'text')),
    ];
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
      VALUES ${section.join(', ')}
      ON CONFLICT ("category", "key") DO NOTHING
    `);
    const about = ABOUT_SETTINGS.map(([k, type, v]) => row('about', k, v, type));
    await r.query(`
      INSERT INTO "site_settings" ("category", "key", "value", "value_type", "updated_at")
      VALUES ${about.join(', ')}
      ON CONFLICT ("category", "key") DO NOTHING
    `);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`
      UPDATE "site_settings" SET "value" = (("value")::numeric - 1)::text, "updated_at" = now()
      WHERE "category" = 'sections_home' AND right("key", 6) = '_order' AND "key" <> 'about_order' AND "value" ~ '^[0-9]+(\\.[0-9]+)?$'
        AND ("value")::numeric > COALESCE(${ORDER('about_order')}, 1e9)
    `);
    await r.query(`DELETE FROM "site_settings" WHERE "category" = 'about' OR ("category" = 'sections_home' AND "key" LIKE 'about\\_%')`);
  }
}
