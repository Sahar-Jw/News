import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { PERMISSIONS, TECHNICAL_ADMIN_ROLE } from '../../common/constants';

const TTL_MS = 60_000; // SRS 15.3: role changes apply within 60 s, no re-login needed

@Injectable()
export class PermissionsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PermissionsService.name);
  private cache = new Map<number, { at: number; codes: Set<string> }>();

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  /**
   * Keeps the `permissions` table equal to the list in the code, every time the backend starts. The Roles screen lists the rows of that table, so a
   * permission that was added in a release but never inserted (the seed is not run by the Docker image) could not be given to any role there.
   * Missing permissions are inserted, a changed name or module is updated, and technical_admin is granted every one. Roles other than technical_admin
   * are never touched. Never stops the start: on any error it only logs. Set PERMISSIONS_SYNC=false to switch it off.
   */
  async onApplicationBootstrap() {
    if (process.env.PERMISSIONS_SYNC === 'false') return;
    try {
      const rows: { code: string; name_ar: string; name_en: string; module: string }[] = await this.ds.query(`SELECT code, name_ar, name_en, module FROM permissions`);
      const byCode = new Map(rows.map((r) => [r.code, r]));
      let added = 0;
      let renamed = 0;
      for (const p of PERMISSIONS) {
        const row = byCode.get(p.code);
        if (!row) {
          await this.ds.query(`INSERT INTO permissions (code, name_ar, name_en, module) VALUES ($1, $2, $3, $4) ON CONFLICT (code) DO NOTHING`, [p.code, p.nameAr, p.nameEn, p.module]);
          added++;
        } else if (row.name_ar !== p.nameAr || row.name_en !== p.nameEn || row.module !== p.module) {
          await this.ds.query(`UPDATE permissions SET name_ar = $2, name_en = $3, module = $4 WHERE code = $1`, [p.code, p.nameAr, p.nameEn, p.module]);
          renamed++;
        }
      }
      const granted: unknown = await this.ds.query(
        `INSERT INTO role_permissions (role_id, permission_id, created_at)
         SELECT r.id, p.id, now() FROM roles r CROSS JOIN permissions p
         WHERE r.code = $1 AND NOT EXISTS (SELECT 1 FROM role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id)
         RETURNING permission_id`,
        [TECHNICAL_ADMIN_ROLE],
      );
      const grantedCount = Array.isArray(granted) ? granted.length : 0;
      this.invalidate();
      if (added || renamed || grantedCount) this.logger.log(`Permissions synced: ${added} added, ${renamed} renamed, ${grantedCount} granted to ${TECHNICAL_ADMIN_ROLE}`);
    } catch (e) {
      this.logger.error(`Permissions sync skipped: ${(e as Error).message}`);
    }
  }

  async getRoleCodes(roleId: number): Promise<Set<string>> {
    const hit = this.cache.get(roleId);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.codes;
    const [role]: { code: string }[] = await this.ds.query(`SELECT code FROM roles WHERE id = $1`, [roleId]);
    let codes: Set<string>;
    if (role?.code === TECHNICAL_ADMIN_ROLE) {
      // technical_admin always holds every permission: the ones in the DB plus every code defined in the app,
      // so a permission added in a new release works immediately, before the seed has run.
      const rows: { code: string }[] = await this.ds.query(`SELECT code FROM permissions`);
      codes = new Set([...rows.map((r) => r.code), ...PERMISSIONS.map((p) => p.code)]);
    } else {
      const rows: { code: string }[] = await this.ds.query(
        `SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = $1`,
        [roleId],
      );
      codes = new Set(rows.map((r) => r.code));
    }
    this.cache.set(roleId, { at: Date.now(), codes });
    return codes;
  }

  invalidate(roleId?: number) {
    if (roleId == null) this.cache.clear();
    else this.cache.delete(roleId);
  }

  /** true when every code of `target` is also held by `actor` (anti-escalation, SRS 15.3-5). */
  static isSubset(target: Set<string>, actor: Set<string>): boolean {
    for (const c of target) if (!actor.has(c)) return false;
    return true;
  }
}
