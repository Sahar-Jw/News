import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Newsletter subscribers can leave a WhatsApp number (international format, optional) to get the news on WhatsApp as well.
 * Only adds a nullable column: no data is touched. Idempotent.
 */
export class AddSubscriberPhone1768400000000 implements MigrationInterface {
  name = 'AddSubscriberPhone1768400000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(`ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "phone" varchar(20)`);
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(`ALTER TABLE "subscribers" DROP COLUMN IF EXISTS "phone"`);
  }
}
