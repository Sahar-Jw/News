import { MigrationInterface, QueryRunner } from 'typeorm';
import { cleanFields } from '../../modules/forms/field-schema';
import { NEWSLETTER_FORM } from '../../modules/forms/legacy-templates';

/**
 * Adds the newsletter subscription form (home page section and /subscribe page) to the dashboard form builder so its inputs can be
 * edited, deleted, reordered or extended like every other form on the site. Submissions stay synced with the `subscribers` table.
 * Idempotent and non-destructive: never overwrites an existing definition or deletes submissions.
 */
export class AddNewsletterSubscribeForm1768800000000 implements MigrationInterface {
  name = 'AddNewsletterSubscribeForm1768800000000';

  public async up(r: QueryRunner): Promise<void> {
    const t = NEWSLETTER_FORM;
    await r.query(
      `INSERT INTO "form_definitions" ("slug", "title_ar", "title_en", "success_ar", "success_en", "is_open", "is_listed", "fields", "statuses", "categories", "notify_emails", "send_receipt", "require_consent", "context_type", "dedupe", "integrations", "version", "created_at", "updated_at")
       VALUES ($1, $2, $3, $4, $5, true, false, $6::jsonb, $7::jsonb, '[]'::jsonb, NULL, false, false, $8, NULL, '[]'::jsonb, 1, now(), now())
       ON CONFLICT ("slug") DO NOTHING`,
      [t.slug, t.titleAr, t.titleEn, t.successAr, t.successEn, JSON.stringify(cleanFields(t.fields)), JSON.stringify(t.statuses), t.contextType],
    );
  }

  /** Non-destructive: only removes the form definition if no submissions were collected under it. */
  public async down(r: QueryRunner): Promise<void> {
    await r.query(
      `DELETE FROM "form_definitions" WHERE "slug" = 'newsletter-subscribe' AND NOT EXISTS (SELECT 1 FROM "form_submissions" s WHERE s."form_id" = "form_definitions"."id")`,
    );
  }
}
