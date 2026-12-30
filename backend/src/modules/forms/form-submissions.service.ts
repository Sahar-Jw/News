import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { dayEnd, dayStart } from '../../common/dto/list-query.dto';
import { AuthUser } from '../../common/types';
import { applyColumnFilters } from '../../common/utils/column-filters';
import { adminPage, paged } from '../../common/utils/pagination';
import { escapeLike } from '../../common/utils/text';
import { AuditService } from '../audit/audit.service';
import { FileStorageService } from '../files/file-storage.service';
import { MailService } from '../mail/mail.service';
import { ContactApplicantDto, SubmissionsQueryDto, UpdateSubmissionDto } from './forms.dto';
import { FormSubmission, FormSubmissionFile, FormSubmissionMessage } from './forms.entity';
import { FormsWebhookService } from './forms-webhook.service';
import { decryptValue } from './forms-crypto';
import { SubAction, allowedSlugs, pagesOf } from './form-pages';
import { DEFAULT_STATUSES, DISPLAY_TYPES, displayValue } from './field-schema';
import { SENSITIVE_PERM, MASK, esc, reference } from './forms.shared';
import { FormNotificationsService } from './form-notifications.service';

/** Dashboard: the requests people sent (list, open, classify, contact, erase, delete, unread). */
@Injectable()
export class FormSubmissionsService {
  constructor(
    @InjectRepository(FormSubmission) private readonly subs: Repository<FormSubmission>,
    @InjectRepository(FormSubmissionFile) private readonly files: Repository<FormSubmissionFile>,
    @InjectRepository(FormSubmissionMessage) private readonly messages: Repository<FormSubmissionMessage>,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
    private readonly mail: MailService,
    private readonly hooks: FormsWebhookService,
    private readonly notifications: FormNotificationsService,
  ) {}

  /** throws unless the person may do `action` on the requests of the form with this slug (global permission, or the permission of the page that owns the form) */
  private allow(user: AuthUser, action: SubAction, slug: string | null | undefined) {
    const slugs = allowedSlugs(user, action);
    if (slugs !== null && !(slug && slugs.includes(slug))) throw new ForbiddenException('ليست لديك صلاحية على طلبات هذا النموذج');
  }

  // ================================================================================== submissions (admin)
  /** the filtered query of the requests this person may see (also used by the export) */
  build(q: SubmissionsQueryDto, user: AuthUser, action: SubAction = 'read') {
    const qb = this.subs.createQueryBuilder('s').leftJoin('s.form', 'f').addSelect(['f.id', 'f.slug', 'f.titleAr', 'f.titleEn', 'f.statuses', 'f.categories']);
    // a person who manages a page (not the whole system) only ever sees the requests of that page's forms
    const scope = allowedSlugs(user, action);
    if (scope !== null) {
      if (scope.length === 0) throw new ForbiddenException('ليست لديك صلاحية على طلبات النماذج');
      qb.andWhere('f.slug IN (:...scopeSlugs)', { scopeSlugs: scope });
    }
    if (q.formId) qb.andWhere('s.formId = :fid', { fid: q.formId });
    else if (q.formIds) qb.andWhere('s.formId IN (:...fids)', { fids: q.formIds.split(',').map(Number).slice(0, 20) });
    if (q.status) qb.andWhere('s.status = :st', { st: q.status });
    if (q.category) qb.andWhere('s.category = :cat', { cat: q.category });
    if (q.unread === 'true') qb.andWhere('s.isRead = false');
    if (q.from) qb.andWhere('s.createdAt >= :from', { from: dayStart(q.from) });
    if (q.to) qb.andWhere('s.createdAt <= :to', { to: dayEnd(q.to) });
    if (q.q) {
      const like = `%${escapeLike(q.q)}%`;
      qb.andWhere(new Brackets((b) => b.where('s.applicantName ILIKE :like', { like }).orWhere('s.applicantEmail ILIKE :like', { like }).orWhere('s.applicantPhone ILIKE :like', { like }).orWhere('f.titleAr ILIKE :like', { like }).orWhere('CAST(s.context AS TEXT) ILIKE :like', { like })));
    }
    applyColumnFilters(qb, q.cf, { applicantName: 's.applicantName', applicantEmail: 's.applicantEmail', applicantPhone: 's.applicantPhone', form: 'f.titleAr', createdAt: 'CAST(s.createdAt AS TEXT)' });
    qb.orderBy('s.createdAt', q.sortDir?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC').addOrderBy('s.id', 'DESC');
    return qb;
  }

  private row(s: FormSubmission) {
    const { answers: _a, fieldsSnapshot: _f, ...rest } = s as any;
    return { ...rest, reference: reference(s), form: s.form ? { id: s.form.id, slug: s.form.slug, titleAr: s.form.titleAr, titleEn: s.form.titleEn } : null };
  }

  async listSubmissions(q: SubmissionsQueryDto, user: AuthUser) {
    const p = adminPage(q);
    const [rows, total] = await this.build(q, user).skip(p.skip).take(p.limit).getManyAndCount();
    const lang = q.lang === 'en' ? 'en' : 'ar';
    // the attachments of the rows on this page (one query): the table shows a preview of each, next to the other answers.
    // Attachments are personal documents, so they are listed only for people who hold the sensitive permission (like the open request).
    const may = user.permissions.has(SENSITIVE_PERM);
    const found = rows.length ? await this.files.find({ where: { submissionId: In(rows.map((r) => r.id)) }, order: { id: 'ASC' } }) : [];
    const byRow = new Map<number, typeof found>();
    for (const f of found) byRow.set(Number(f.submissionId), [...(byRow.get(Number(f.submissionId)) ?? []), f]);
    return paged(rows.map((r) => {
      const mine = byRow.get(Number(r.id)) ?? [];
      return {
        ...this.row(r), cells: this.cells(r, lang),
        files: may ? mine.map((f) => ({ id: f.id, fieldKey: f.fieldKey, name: f.originalName, size: f.size, path: f.path })) : [],
        filesHidden: !may && mine.length > 0,
      };
    }), total, p);
  }

  /**
   * The answers of one request as short display text, keyed by field key, so the requests table can show a column per question
   * (a question added later simply has no value in older requests). Sensitive answers are always masked in a list: they are only
   * revealed (and the access logged) when a request is opened, or in the export for people who hold the sensitive permission.
   */
  private cells(s: FormSubmission, lang: 'ar' | 'en') {
    const out: Record<string, string> = {};
    for (const f of s.fieldsSnapshot ?? []) {
      if (DISPLAY_TYPES.includes(f.type) || f.type === 'file' || s.answers?.[f.key] === undefined) continue;
      out[f.key] = f.sensitive ? MASK : displayValue(f, decryptValue(s.answers[f.key]), lang);
    }
    // an answer whose question is not in the request's saved copy of the form (a question added by hand-edited data, or renamed): still shown, never lost
    const known = new Set((s.fieldsSnapshot ?? []).map((f) => f.key));
    for (const [k, v] of Object.entries(s.answers ?? {})) {
      if (known.has(k) || out[k] !== undefined || v === undefined || v === null || v === '') continue;
      const plain = decryptValue(v as any);
      out[k] = Array.isArray(plain) ? plain.join('، ') : typeof plain === 'object' ? JSON.stringify(plain) : String(plain);
    }
    return out;
  }

  /** answers as the person may see them: decrypted, and the sensitive ones masked unless the user holds forms.submissions.sensitive */
  private reveal(s: FormSubmission, actor: AuthUser) {
    const may = actor.permissions.has(SENSITIVE_PERM);
    const out: Record<string, any> = {};
    for (const f of s.fieldsSnapshot) {
      if (DISPLAY_TYPES.includes(f.type) || s.answers[f.key] === undefined) continue;
      out[f.key] = f.sensitive && !may ? MASK : decryptValue(s.answers[f.key]);
    }
    return out;
  }

  async oneSubmission(id: number, actor: AuthUser) {
    const s = await this.subs.findOne({ where: { id }, relations: { form: true } });
    if (!s) throw new NotFoundException('الطلب غير موجود');
    this.allow(actor, 'read', s.form?.slug);
    const may = actor.permissions.has(SENSITIVE_PERM);
    if (!s.isRead) {
      s.isRead = true;
      await this.subs.save(s);
    }
    const [files, msgs] = await Promise.all([this.files.find({ where: { submissionId: id }, order: { id: 'ASC' } }), this.messages.find({ where: { submissionId: id }, order: { id: 'DESC' } })]);
    // viewing personal data is itself logged (who looked at which request), never what it contained
    await this.audit.log({ category: 'forms', action: 'read', description: `عرض الطلب ${reference(s)}`, actorId: actor.id, entityType: 'form_submissions', entityId: id, details: { sensitiveShown: may } });
    return {
      ...this.row(s), fields: s.fieldsSnapshot, answers: this.reveal(s, actor),
      statuses: s.form?.statuses ?? DEFAULT_STATUSES, categories: s.form?.categories ?? [],
      files: may ? files.map((f) => ({ id: f.id, fieldKey: f.fieldKey, name: f.originalName, size: f.size, path: f.path })) : [], filesHidden: !may && files.length > 0,
      messages: msgs,
    };
  }

  async updateSubmission(id: number, dto: UpdateSubmissionDto, actor: AuthUser) {
    const s = await this.subs.findOne({ where: { id }, relations: { form: true } });
    if (!s) throw new NotFoundException('الطلب غير موجود');
    this.allow(actor, 'update', s.form?.slug);
    const form = s.form!;
    const before = s.status;
    if (dto.status !== undefined) {
      if (!form.statuses.some((x) => x.key === dto.status)) throw new BadRequestException('حالة غير معرّفة في هذا النموذج');
      s.status = dto.status;
    }
    if (dto.category !== undefined) {
      if (dto.category !== null && !form.categories.some((x) => x.key === dto.category)) throw new BadRequestException('تصنيف غير معرّف في هذا النموذج');
      s.category = dto.category;
    }
    if (dto.staffNotes !== undefined) s.staffNotes = dto.staffNotes;
    await this.subs.save(s);
    await this.audit.log({ category: 'forms', action: 'update', description: `تحديث الطلب ${reference(s)}`, actorId: actor.id, entityType: 'form_submissions', entityId: id, details: { status: s.status, category: s.category } });
    if (s.status !== before) this.hooks.dispatch(form, 'status_changed', { ...this.notifications.hookPayload(form, s, reference(s), {}), previousStatus: before });
    return this.row(s);
  }

  async bulkUpdate(ids: number[], dto: { status?: string; category?: string | null }, actor: AuthUser) {
    const unique = [...new Set(ids)];
    const rows = await this.subs.find({ where: { id: In(unique) }, relations: { form: true } });
    if (rows.length !== unique.length) throw new NotFoundException('بعض الطلبات غير موجودة');
    for (const s of rows) this.allow(actor, 'update', s.form?.slug);
    for (const s of rows) {
      if (dto.status !== undefined && !s.form!.statuses.some((x) => x.key === dto.status)) throw new BadRequestException('حالة غير معرّفة في أحد النماذج المختارة');
      if (dto.category && !s.form!.categories.some((x) => x.key === dto.category)) throw new BadRequestException('تصنيف غير معرّف في أحد النماذج المختارة');
    }
    for (const s of rows) {
      const before = s.status;
      if (dto.status !== undefined) s.status = dto.status;
      if (dto.category !== undefined) s.category = dto.category;
      await this.subs.save(s);
      if (s.status !== before) this.hooks.dispatch(s.form!, 'status_changed', { ...this.notifications.hookPayload(s.form!, s, reference(s), {}), previousStatus: before });
    }
    await this.audit.log({ category: 'forms', action: 'update', description: `تحديث ${rows.length} طلباً دفعة واحدة`, actorId: actor.id, entityType: 'form_submissions', details: { ids: unique, status: dto.status, category: dto.category } });
    return { updated: rows.length };
  }

  async contact(id: number, dto: ContactApplicantDto, actor: AuthUser) {
    const s = await this.subs.findOne({ where: { id }, relations: { form: true } });
    if (!s) throw new NotFoundException('الطلب غير موجود');
    this.allow(actor, 'contact', s.form?.slug);
    if (!s.applicantEmail) throw new BadRequestException('لا يوجد بريد إلكتروني لهذا المتقدم (أضف حقلاً بدور البريد في النموذج)');
    const ref = reference(s);
    const en = s.context?.lang === 'en'; // the language the applicant used on the site
    const html = `<div dir="${en ? 'ltr' : 'rtl'}" style="font-family:Tahoma,Arial,sans-serif"><div style="white-space:pre-wrap">${esc(dto.body)}</div><hr><p style="color:#666;font-size:12px">${en ? 'About your request' : 'بخصوص طلبك رقم'} ${ref}</p></div>`;
    const delivered = await this.mail.as('forms').send(s.applicantEmail, `${dto.subject} [${ref}]`, html);
    const m = await this.messages.save(this.messages.create({ submissionId: id, sentBy: actor.id, sentByName: actor.fullName?.slice(0, 150) ?? null, subject: dto.subject, body: dto.body, delivered }));
    await this.audit.log({ category: 'forms', action: 'contact', description: `مراسلة صاحب الطلب ${ref}`, actorId: actor.id, entityType: 'form_submissions', entityId: id, details: { delivered } });
    if (!delivered) throw new BadRequestException('تعذّر إرسال البريد (تحقق من إعدادات البريد). سُجّلت الرسالة في سجل المراسلات');
    return m;
  }

  /** Erasure on request (right to be forgotten): answers, files, contact details and notes are wiped; the row stays only so statistics by status / date remain true. */
  async anonymize(id: number, actor: AuthUser) {
    const s = await this.subs.findOne({ where: { id }, relations: { form: true } });
    if (!s) throw new NotFoundException('الطلب غير موجود');
    this.allow(actor, 'delete', s.form?.slug);
    const files = await this.files.find({ where: { submissionId: id } });
    await this.files.delete({ submissionId: id });
    await this.messages.delete({ submissionId: id });
    await this.storage.removeMany(files.map((f) => f.path));
    s.answers = {};
    s.applicantName = null; s.applicantEmail = null; s.applicantPhone = null; s.staffNotes = null; s.anonymizedAt = new Date();
    await this.subs.save(s);
    await this.audit.log({ category: 'forms', action: 'anonymize', description: `مسح البيانات الشخصية للطلب ${reference(s)}`, actorId: actor.id, entityType: 'form_submissions', entityId: id });
    return { anonymized: true };
  }

  async bulkRemove(ids: number[], actor: AuthUser) {
    const unique = [...new Set(ids)];
    const rows = await this.subs.find({ where: { id: In(unique) }, relations: { form: true } });
    if (rows.length !== unique.length) throw new NotFoundException('بعض الطلبات غير موجودة');
    for (const s of rows) this.allow(actor, 'delete', s.form?.slug);
    const files = await this.files.find({ where: { submissionId: In(unique) } });
    await this.subs.delete({ id: In(unique) });
    await this.storage.removeMany(files.map((f) => f.path));
    await this.audit.log({ category: 'forms', action: 'delete', description: `حذف ${rows.length} من الطلبات`, actorId: actor.id, entityType: 'form_submissions', details: { ids: unique } });
    return { deleted: rows.length };
  }

  /**
   * The new-request notification: the unread requests, grouped by the page that owns their form (see form-pages.ts), and ONLY for the pages the
   * person manages. Each group has the number of unread requests and the newest one (no answers), so the banner can say what arrived and
   * where. A person who manages no page gets an empty list.
   */
  async unread(user: AuthUser) {
    const pages = pagesOf(user);
    const groups: { key: string; count: number; latest: { id: number; reference: string; form: string; applicantName: string | null; createdAt: Date } | null }[] = [];
    for (const p of pages) {
      const base = () => this.subs.createQueryBuilder('s').innerJoin('s.form', 'f').where('s.isRead = false').andWhere('f.slug IN (:...slugs)', { slugs: p.slugs });
      const [count, newest] = await Promise.all([
        base().getCount(),
        base().addSelect(['f.id', 'f.titleAr', 'f.titleEn']).orderBy('s.createdAt', 'DESC').take(1).getOne(),
      ]);
      if (count === 0 || !newest) continue;
      groups.push({ key: p.key, count, latest: { id: newest.id, reference: reference(newest), form: newest.form?.titleAr ?? '', applicantName: newest.applicantName, createdAt: newest.createdAt } });
    }
    return { count: groups.reduce((n, g) => n + g.count, 0), groups };
  }
}
