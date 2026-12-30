import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthUser } from '../../common/types';
import { sanitizeRichText } from '../../common/utils/text';
import { AuditService } from '../audit/audit.service';
import { FileStorageService } from '../files/file-storage.service';
import { SaveFormDto } from './forms.dto';
import { FormDefinition, FormSubmission, FormSubmissionFile } from './forms.entity';
import { allowedSlugs } from './form-pages';
import { DISPLAY_TYPES, FieldDef, cleanCategories, cleanFields, cleanIntegrations, cleanStatuses, isValidSlug } from './field-schema';

/** Dashboard: the form definitions themselves (list, build, duplicate, delete). */
@Injectable()
export class FormDefinitionsService {
  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(FormSubmission) private readonly subs: Repository<FormSubmission>,
    @InjectRepository(FormSubmissionFile) private readonly files: Repository<FormSubmissionFile>,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
  ) {}

  // ================================================================================== form definitions (admin)
  async list() {
    const rows = await this.forms.find({ order: { createdAt: 'DESC' } });
    const counts = await this.subs.createQueryBuilder('s').select('s.formId', 'formId').addSelect('COUNT(*)', 'total').addSelect('SUM(CASE WHEN s.isRead THEN 0 ELSE 1 END)', 'unread').groupBy('s.formId').getRawMany();
    const by = new Map(counts.map((c) => [Number(c.formId), c]));
    return rows.map((f) => ({ ...f, integrations: f.integrations.map(({ secret, ...h }) => ({ ...h, hasSecret: !!secret })), submissionsTotal: Number(by.get(f.id)?.total ?? 0), submissionsUnread: Number(by.get(f.id)?.unread ?? 0) }));
  }

  /** The definitions a page's Requests table needs (statuses, categories, titles) - only the forms of the pages this person manages, nothing about integrations. */
  async forRequests(user: AuthUser, slugs?: string) {
    const allowed = allowedSlugs(user, 'read');
    const want = slugs ? slugs.split(',').map((x) => x.trim()).filter(Boolean) : null;
    const rows = await this.forms.find({ order: { createdAt: 'DESC' } });
    return rows
      .filter((f) => !f.slug.startsWith('admin-') && (allowed === null || allowed.includes(f.slug)) && (!want || want.includes(f.slug)))
      .map((f) => ({ id: f.id, slug: f.slug, titleAr: f.titleAr, titleEn: f.titleEn, statuses: f.statuses, categories: f.categories, fields: this.tableFields(f.fields), integrations: [], isActive: (f as any).isActive }));
  }

  /** What the requests table needs to draw one column per question (file questions included: their cell is a preview of the attachments): key, type and the two labels. Headings and notes have no value. */
  private tableFields(fields: FieldDef[] | null | undefined) {
    return (fields ?? [])
      .filter((f) => !DISPLAY_TYPES.includes(f.type))
      .map((f) => ({ key: f.key, type: f.type, labelAr: f.labelAr, labelEn: f.labelEn ?? null, role: f.role ?? null, sensitive: !!f.sensitive, fileKinds: f.fileKinds ?? null, options: f.options ?? null }));
  }

  async one(id: number) {
    const f = await this.forms.findOne({ where: { id } });
    if (!f) throw new NotFoundException('النموذج غير موجود');
    return { ...f, integrations: f.integrations.map(({ secret, ...h }) => ({ ...h, hasSecret: !!secret })) };
  }

  /** The secret of a webhook is write-only: the editor sends it back empty to keep the stored one. */
  private mergeIntegrations(input: unknown, old: FormDefinition['integrations'] = []) {
    const cleaned = cleanIntegrations(input);
    return cleaned.map((h, i) => {
      const raw = (input as any[])[i];
      if (!h.secret && raw?.keepSecret) {
        const prev = old.find((o) => o.url === h.url || o.name === h.name);
        if (prev?.secret) h.secret = prev.secret;
      }
      return h;
    });
  }

  async create(dto: SaveFormDto, actor: AuthUser) {
    if (!dto.slug || !isValidSlug(dto.slug)) throw new BadRequestException('الرابط المختصر مطلوب (أحرف إنكليزية صغيرة وأرقام وشرطات)');
    if (!dto.titleAr) throw new BadRequestException('عنوان النموذج مطلوب');
    if (await this.forms.exist({ where: { slug: dto.slug } })) throw new ConflictException('الرابط المختصر مستخدم لنموذج آخر');
    const f = this.forms.create({
      slug: dto.slug, titleAr: dto.titleAr, titleEn: dto.titleEn ?? null,
      descriptionAr: dto.descriptionAr ? sanitizeRichText(dto.descriptionAr) : null, descriptionEn: dto.descriptionEn ? sanitizeRichText(dto.descriptionEn) : null,
      successAr: dto.successAr ?? null, successEn: dto.successEn ?? null,
      isOpen: dto.isOpen ?? true, isListed: dto.isListed ?? true,
      fields: cleanFields(dto.fields ?? []), statuses: cleanStatuses(dto.statuses), categories: cleanCategories(dto.categories),
      integrations: this.mergeIntegrations(dto.integrations),
      notifyEmails: dto.notifyEmails ?? null, sendReceipt: dto.sendReceipt ?? true, requireConsent: dto.requireConsent ?? true, retentionDays: dto.retentionDays ?? null, version: 1,
      contextType: null, dedupe: dto.dedupe ?? null,
    });
    const saved = await this.forms.save(f);
    await this.audit.log({ category: 'forms', action: 'create', description: `إنشاء نموذج ${saved.slug}`, actorId: actor.id, entityType: 'form_definitions', entityId: saved.id });
    return this.one(saved.id);
  }

  async update(id: number, dto: SaveFormDto, actor: AuthUser) {
    const f = await this.forms.findOne({ where: { id } });
    if (!f) throw new NotFoundException('النموذج غير موجود');
    if (dto.slug !== undefined && dto.slug !== f.slug) {
      if (!isValidSlug(dto.slug)) throw new BadRequestException('الرابط المختصر غير صالح');
      if (await this.forms.exist({ where: { slug: dto.slug } })) throw new ConflictException('الرابط المختصر مستخدم لنموذج آخر');
      f.slug = dto.slug;
    }
    if (dto.titleAr !== undefined) f.titleAr = dto.titleAr;
    if (dto.titleEn !== undefined) f.titleEn = dto.titleEn;
    if (dto.descriptionAr !== undefined) f.descriptionAr = dto.descriptionAr ? sanitizeRichText(dto.descriptionAr) : null;
    if (dto.descriptionEn !== undefined) f.descriptionEn = dto.descriptionEn ? sanitizeRichText(dto.descriptionEn) : null;
    if (dto.successAr !== undefined) f.successAr = dto.successAr;
    if (dto.successEn !== undefined) f.successEn = dto.successEn;
    if (dto.isOpen !== undefined) f.isOpen = dto.isOpen;
    if (dto.isListed !== undefined) f.isListed = dto.isListed;
    if (dto.notifyEmails !== undefined) f.notifyEmails = dto.notifyEmails;
    if (dto.sendReceipt !== undefined) f.sendReceipt = dto.sendReceipt;
    if (dto.requireConsent !== undefined) f.requireConsent = dto.requireConsent;
    if (dto.retentionDays !== undefined) f.retentionDays = dto.retentionDays;
    if (dto.dedupe !== undefined) f.dedupe = dto.dedupe; // contextType is never set from the dashboard: it is wired to code (course / g2t)
    if (dto.categories !== undefined) f.categories = cleanCategories(dto.categories);
    if (dto.integrations !== undefined) f.integrations = this.mergeIntegrations(dto.integrations, f.integrations);
    if (dto.statuses !== undefined) {
      const next = cleanStatuses(dto.statuses);
      // a status that requests still use cannot disappear
      const used = await this.subs.createQueryBuilder('s').select('DISTINCT s.status', 'status').where('s.formId = :id', { id }).getRawMany();
      const missing = used.map((u) => u.status).filter((k) => !next.some((s) => s.key === k));
      if (missing.length) throw new BadRequestException(`لا يمكن حذف حالة مستخدمة في طلبات: ${missing.join('، ')}`);
      f.statuses = next;
    }
    if (dto.fields !== undefined) {
      const next = cleanFields(dto.fields);
      if (JSON.stringify(next) !== JSON.stringify(f.fields)) {
        f.fields = next;
        f.version += 1; // old submissions keep their own snapshot, so this never touches them
      }
    }
    await this.forms.save(f);
    await this.audit.log({ category: 'forms', action: 'update', description: `تعديل نموذج ${f.slug}`, actorId: actor.id, entityType: 'form_definitions', entityId: id, details: { version: f.version, fields: f.fields.length } });
    return this.one(id);
  }

  async duplicate(id: number, slug: string, actor: AuthUser) {
    const src = await this.forms.findOne({ where: { id } });
    if (!src) throw new NotFoundException('النموذج غير موجود');
    if (await this.forms.exist({ where: { slug } })) throw new ConflictException('الرابط المختصر مستخدم لنموذج آخر');
    const { id: _i, createdAt: _c, updatedAt: _u, submissions: _s, integrations, ...rest } = src as any;
    const copy = await this.forms.save(this.forms.create({ ...rest, slug, titleAr: `${src.titleAr} (نسخة)`, isOpen: false, integrations: [], contextType: null, version: 1 }));
    await this.audit.log({ category: 'forms', action: 'create', description: `نسخ نموذج ${src.slug} إلى ${slug}`, actorId: actor.id, entityType: 'form_definitions', entityId: (copy as any).id });
    return this.one((copy as any).id);
  }

  async remove(id: number, deleteSubmissions: boolean, actor: AuthUser) {
    const f = await this.forms.findOne({ where: { id } });
    if (!f) throw new NotFoundException('النموذج غير موجود');
    const count = await this.subs.count({ where: { formId: id } });
    if (count > 0 && !deleteSubmissions) throw new ConflictException(`للنموذج ${count} طلباً. أغلق النموذج بدل حذفه، أو أكّد حذف الطلبات معه`);
    const paths = (await this.files.createQueryBuilder('f').innerJoin('f.submission', 's').where('s.formId = :id', { id }).getMany()).map((x) => x.path);
    await this.forms.delete({ id }); // submissions, their files and messages go with it (ON DELETE CASCADE)
    await this.storage.removeMany(paths);
    await this.audit.log({ category: 'forms', action: 'delete', description: `حذف نموذج ${f.slug} و${count} طلباً`, actorId: actor.id, entityType: 'form_definitions', entityId: id });
    return { deleted: true, submissionsDeleted: count };
  }
}
