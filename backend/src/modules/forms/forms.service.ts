import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, EntityManager, In, LessThan, MoreThan, Repository } from 'typeorm';
import { dayEnd, dayStart } from '../../common/dto/list-query.dto';
import { AuthUser } from '../../common/types';
import { applyColumnFilters } from '../../common/utils/column-filters';
import { adminPage, paged } from '../../common/utils/pagination';
import { escapeLike, sanitizeRichText } from '../../common/utils/text';
import { AuditService } from '../audit/audit.service';
import { FileStorageService, ATTACHMENT_BOX } from '../files/file-storage.service';
import { MailService } from '../mail/mail.service';
import { ContactApplicantDto, SaveFormDto, SubmissionsQueryDto, SubmitFormDto, UpdateSubmissionDto } from './forms.dto';
import { FormDefinition, FormSubmission, FormSubmissionFile, FormSubmissionMessage } from './forms.entity';
import { FormsWebhookService } from './forms-webhook.service';
import { Get2TradeService } from '../get2trade/get2trade.service';
import { normalizePhone } from '../subscribers/subscribers.dto';
import { SubscribersService } from '../subscribers/subscribers.service';
import { TrainingService } from '../training/training.service';
import { PHONE_PROBLEMS_AR, PhoneProblem, checkWhatsappNumber } from '../../common/utils/whatsapp-number';
import { decryptValue, encryptValue, encryptionEnabled } from './forms-crypto';
import { SubAction, allowedSlugs, pagesOf } from './form-pages';
import { DEFAULT_STATUSES, DISPLAY_TYPES, FieldDef, checkAnswers, fieldsFail, cleanCategories, cleanFields, cleanIntegrations, cleanStatuses, displayValue, isValidSlug } from './field-schema';

export const FORMS_FOLDER = 'private/forms';
export const SENSITIVE_PERM = 'forms.submissions.sensitive';
const PHONE_PROBLEMS_EN: Record<PhoneProblem, string> = {
  format: 'Invalid WhatsApp number: enter digits with the country code, e.g. +963933123456',
  country: 'Unknown country code in the WhatsApp number; check the selected country',
  short: 'The WhatsApp number is too short; enter the full number',
  long: 'The WhatsApp number is too long; make sure the country code is not repeated',
  landline: 'This is a landline number; WhatsApp needs a mobile number',
  invalid: 'Invalid WhatsApp number: it does not match mobile numbers in this country',
};
const MASK = '••••••';
const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const reference = (s: { id: number; createdAt: Date }) => `FRM-${new Date(s.createdAt).getFullYear()}-${String(s.id).padStart(5, '0')}`;
const emails = (s: string | null) => (s ?? '').split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(x));

@Injectable()
export class FormsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(FormsService.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(FormSubmission) private readonly subs: Repository<FormSubmission>,
    @InjectRepository(FormSubmissionFile) private readonly files: Repository<FormSubmissionFile>,
    @InjectRepository(FormSubmissionMessage) private readonly messages: Repository<FormSubmissionMessage>,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
    private readonly mail: MailService,
    private readonly hooks: FormsWebhookService,
    private readonly training: TrainingService,
    private readonly g2t: Get2TradeService,
    private readonly subscribers: SubscribersService,
  ) {}

  onModuleInit() {
    if (encryptionEnabled()) this.logger.log('Forms: sensitive answers are encrypted at rest (FORMS_ENCRYPTION_KEY is set).');
    else this.logger.warn('Forms: FORMS_ENCRYPTION_KEY is not set, so sensitive answers are stored unencrypted. Set it in the backend environment.');
    // retention: expired submissions are removed on start and then every 6 hours
    setTimeout(() => void this.purgeExpired(), 60_000).unref();
    this.timer = setInterval(() => void this.purgeExpired(), 6 * 3600_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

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
      .filter((f) => (allowed === null || allowed.includes(f.slug)) && (!want || want.includes(f.slug)))
      .map((f) => ({ id: f.id, slug: f.slug, titleAr: f.titleAr, titleEn: f.titleEn, statuses: f.statuses, categories: f.categories, fields: this.tableFields(f.fields), integrations: [], isActive: (f as any).isActive }));
  }

  /** What the requests table needs to draw one column per question (file questions included: their cell is a preview of the attachments): key, type and the two labels. Headings and notes have no value. */
  private tableFields(fields: FieldDef[] | null | undefined) {
    return (fields ?? [])
      .filter((f) => !DISPLAY_TYPES.includes(f.type))
      .map((f) => ({ key: f.key, type: f.type, labelAr: f.labelAr, labelEn: f.labelEn ?? null, role: f.role ?? null, sensitive: !!f.sensitive, fileKinds: f.fileKinds ?? null, options: f.options ?? null }));
  }

  /** throws unless the person may do `action` on the requests of the form with this slug (global permission, or the permission of the page that owns the form) */
  private allow(user: AuthUser, action: SubAction, slug: string | null | undefined) {
    const slugs = allowedSlugs(user, action);
    if (slugs !== null && !(slug && slugs.includes(slug))) throw new ForbiddenException('ليست لديك صلاحية على طلبات هذا النموذج');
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

  // ================================================================================== public
  async publicList(lang: string) {
    const en = lang === 'en';
    const rows = await this.forms.find({ where: { isListed: true }, order: { createdAt: 'DESC' } });
    return rows.map((f) => ({ slug: f.slug, title: (en && f.titleEn) || f.titleAr, description: (en && f.descriptionEn) || f.descriptionAr, isOpen: f.isOpen }));
  }

  /** dropdowns filled from the chamber's own records (Get2Trade spaces / packages): the options are read when the form is shown and again when it is sent */
  private async withSourcedOptions(fields: FieldDef[]): Promise<FieldDef[]> {
    return Promise.all(fields.map(async (f) => (f.optionsSource ? { ...f, options: await this.g2t.formOptions(f.optionsSource) } : f)));
  }

  /** the definition a visitor needs to draw the form: nothing about staff, e-mails, integrations or retention */
  async publicOne(slug: string) {
    const f = await this.forms.findOne({ where: { slug } });
    if (!f) throw new NotFoundException('النموذج غير موجود');
    let isOpen = f.isOpen;
    // the Get2Trade "booking open" switch keeps working: a closed booking form still leaves the inquiry form open
    if (isOpen && f.contextType === 'g2t' && f.slug.endsWith('-booking')) isOpen = await this.g2t.isBookingOpen();
    return {
      slug: f.slug, titleAr: f.titleAr, titleEn: f.titleEn, descriptionAr: f.descriptionAr, descriptionEn: f.descriptionEn, isOpen, requireConsent: f.requireConsent,
      contextType: f.contextType, fields: await this.withSourcedOptions(f.fields),
    };
  }

  private async saveUpload(field: FieldDef, file: Express.Multer.File, lang: 'ar' | 'en' = 'ar'): Promise<string> {
    const kinds = field.fileKinds ?? ['image', 'pdf', 'doc'];
    const name = (lang === 'en' && field.labelEn) || field.labelAr;
    const fail = (ar: string, en: string) => fieldsFail({ [field.key]: lang === 'en' ? en : ar });
    const notAllowed = () => fail(`نوع الملف "${file.originalname}" غير مسموح في "${name}"`, `The file type of "${file.originalname}" is not allowed in "${name}"`);
    if (!file.size) throw fail(`الملف "${file.originalname}" فارغ`, `The file "${file.originalname}" is empty`);
    if (file.size > (field.maxSizeMb ?? 5) * 1024 * 1024) throw fail(`الملف "${file.originalname}" يتجاوز ${field.maxSizeMb ?? 5} ميغابايت`, `The file "${file.originalname}" is larger than ${field.maxSizeMb ?? 5} MB`);
    const isPdf = file.buffer.subarray(0, 5).toString('latin1') === '%PDF-';
    if (isPdf) {
      if (!kinds.includes('pdf') && !kinds.includes('doc')) throw notAllowed();
      return this.storage.savePdf(file, FORMS_FOLDER);
    }
    if (this.storage.detectImage(file.buffer)) {
      if (!kinds.includes('image')) throw notAllowed();
      return this.storage.saveImage(file, FORMS_FOLDER, ATTACHMENT_BOX);
    }
    if (kinds.includes('doc') && this.storage.detectDocument(file.buffer, file.originalname)) return this.storage.saveDocument(file, FORMS_FOLDER);
    throw notAllowed();
  }

  private parseJson(raw: string | undefined): Record<string, any> {
    if (!raw) return {};
    try {
      const v = JSON.parse(raw);
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch {
      throw new BadRequestException('بيانات النموذج غير صالحة');
    }
  }

  async submit(slug: string, dto: SubmitFormDto, uploads: Express.Multer.File[]) {
    const form = await this.forms.findOne({ where: { slug } });
    if (!form) throw new NotFoundException('النموذج غير موجود');
    if (!form.isOpen) throw new BadRequestException('باب التقديم على هذا النموذج مغلق حالياً');
    const lang = dto.lang === 'en' ? 'en' : 'ar';
    if (dto.website) return { id: 0, reference: '', message: this.successText(form, lang) }; // honeypot: pretend, store nothing
    if (form.requireConsent && dto.consent !== 'true') throw new BadRequestException('يجب الموافقة على سياسة الخصوصية قبل الإرسال');

    const input = this.parseJson(dto.data);
    if (!dto.data) throw new BadRequestException('بيانات النموذج غير صالحة');
    const ctxInput = this.parseJson(dto.context);
    const fields = await this.withSourcedOptions(form.fields);
    const { answers, fileFields, errors: fieldErrors } = checkAnswers(fields, input, lang);

    // Newsletter subscription validates the optional WhatsApp mobile number with the same numbering-plan rules as /public/subscribe
    const newsletterPhoneField = form.contextType === 'newsletter' ? fields.find((x) => x.key === 'phone' && x.type === 'phone') : undefined;
    if (newsletterPhoneField && answers.phone !== undefined) {
      const normalized = normalizePhone(answers.phone);
      const check = checkWhatsappNumber(normalized);
      if (!check.ok) fieldErrors.phone = lang === 'en' ? PHONE_PROBLEMS_EN[check.problem] : PHONE_PROBLEMS_AR[check.problem];
      else answers.phone = check.e164;
    }

    const roleValue = (role: string) => {
      const f = form.fields.find((x) => x.role === role);
      const v = f ? answers[f.key] : undefined;
      return typeof v === 'string' && v ? v : null;
    };
    const email = roleValue('email')?.toLowerCase() ?? null;
    // the same person sending the same form twice in a row (double click, slow network): the second one is ignored, not stored
    if (form.dedupe === 'recent-email' && email && (await this.subs.exist({ where: { formId: form.id, applicantEmail: email, createdAt: MoreThan(new Date(Date.now() - 10 * 60_000)) } }))) {
      return { id: 0, reference: '', message: lang === 'en' ? 'Your request was already received. We will contact you soon.' : 'تم استلام طلبك مسبقاً، سنتواصل معك قريباً' };
    }

    // files: only the files of the form's own file fields are read; everything else that was sent is ignored
    const byField = new Map<string, Express.Multer.File[]>();
    for (const u of uploads) {
      if (!u.fieldname.startsWith('f_')) continue;
      const k = u.fieldname.slice(2);
      byField.set(k, [...(byField.get(k) ?? []), u]);
    }
    for (const ff of fileFields) {
      const n = byField.get(ff.key)?.length ?? 0;
      const name = (lang === 'en' && ff.labelEn) || ff.labelAr;
      if (ff.required && n === 0) fieldErrors[ff.key] = lang === 'en' ? `"${name}" is required` : `الحقل "${name}" مطلوب`;
      else if (n > (ff.maxFiles ?? 1)) fieldErrors[ff.key] = lang === 'en' ? `At most ${ff.maxFiles ?? 1} file(s) are allowed in "${name}"` : `الحد الأقصى ${ff.maxFiles ?? 1} من الملفات في "${name}"`;
    }
    // every problem (answers and files) is reported together, each under its own input
    if (Object.keys(fieldErrors).length) throw fieldsFail(fieldErrors);

    const saved: { fieldKey: string; originalName: string; path: string; size: number }[] = [];
    try {
      for (const ff of fileFields) {
        for (const f of byField.get(ff.key) ?? []) saved.push({ fieldKey: ff.key, originalName: (f.originalname || 'file').slice(0, 255), path: await this.saveUpload(ff, f, lang), size: f.size });
      }
    } catch (e) {
      await this.storage.removeMany(saved.map((s) => s.path));
      throw e;
    }

    const stored: Record<string, any> = {};
    for (const f of form.fields) if (answers[f.key] !== undefined) stored[f.key] = f.sensitive ? encryptValue(answers[f.key]) : answers[f.key];

    let sub: FormSubmission;
    try {
      // one transaction: the checks that depend on other records (a course seat, an available space) and the insert cannot be separated by another request
      sub = await this.subs.manager.transaction(async (m) => {
        const context = await this.resolveContext(m, form, ctxInput, answers, email);
        await this.assertNotDuplicate(m, form, email, context);
        const row = await m.save(m.create(FormSubmission, {
          formId: form.id, formVersion: form.version, fieldsSnapshot: form.fields, answers: stored, context,
          applicantName: roleValue('name')?.slice(0, 200) ?? null, applicantEmail: email?.slice(0, 190) ?? null, applicantPhone: roleValue('phone')?.slice(0, 60) ?? null,
          status: (form.statuses[0] ?? DEFAULT_STATUSES[0]).key, category: null, staffNotes: null, isRead: false, consentAt: form.requireConsent ? new Date() : null, anonymizedAt: null,
        }));
        if (saved.length) await m.save(saved.map((s) => m.create(FormSubmissionFile, { submissionId: row.id, ...s })));
        return row;
      });
    } catch (e) {
      await this.storage.removeMany(saved.map((s) => s.path));
      if ((e as any)?.code === '23505') throw new ConflictException('هذا الطلب مسجّل بالفعل');
      throw e;
    }

    const ref = reference(sub);
    // the log names the request, never the answers (personal data stays in form_submissions only)
    await this.audit.log({ category: 'forms', action: 'submit', description: `طلب جديد ${ref} (${form.slug})`, entityType: 'form_submissions', entityId: sub.id });
    if (form.contextType === 'newsletter') {
      if (email) {
        const topics = Array.isArray(answers.topics) ? answers.topics : undefined;
        const waPhone = newsletterPhoneField && typeof answers.phone === 'string' ? answers.phone : undefined;
        await this.subscribers.subscribe(email, lang, topics, waPhone);
      }
      this.hooks.dispatch(form, 'submitted', { ...this.hookPayload(form, sub, ref, answers), context: sub.context });
      // Never leak whether the address was already subscribed (same response shape as /public/subscribe)
      return { id: 0, reference: '', message: this.successText(form, lang) };
    }
    this.notify(form, sub, ref, saved.length, lang);
    this.hooks.dispatch(form, 'submitted', { ...this.hookPayload(form, sub, ref, answers), context: sub.context });
    return { id: sub.id, reference: ref, message: this.successText(form, lang) };
  }

  /** the record a form is tied to (course / Get2Trade space), checked against the record itself; null for a plain form */
  private async resolveContext(m: EntityManager, form: FormDefinition, ctx: Record<string, any>, answers: Record<string, any>, email: string | null): Promise<Record<string, any> | null> {
    if (form.contextType === 'course') {
      const courseId = Number(ctx.courseId);
      if (!Number.isInteger(courseId) || courseId < 1) throw new BadRequestException('الدورة مطلوبة');
      const c = await this.training.checkCourseForRegistration(m, courseId);
      return { courseId: c.id, courseName: c.nameAr };
    }
    if (form.contextType === 'g2t') {
      const kind = form.slug.endsWith('-booking') ? 'booking' : 'inquiry';
      const num = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number(v));
      // the pickers of the form are fields with role-less keys "space" / "package"; the numbers must be real ids
      const spaceId = num(answers.space ?? ctx.spaceId);
      const packageId = num(answers.package ?? ctx.packageId);
      if ((spaceId !== null && !Number.isInteger(spaceId)) || (packageId !== null && !Number.isInteger(packageId))) throw new BadRequestException('اختيار غير صالح');
      const dv = num(answers.duration_value);
      if (!!dv !== !!answers.duration_unit) throw new BadRequestException('حدد مدة الحجز (الرقم والوحدة)');
      const sel = await this.g2t.checkSelection(m, { kind, spaceId, packageId, people: num(answers.people), email });
      return { kind, ...sel };
    }
    return null;
  }

  private async assertNotDuplicate(m: EntityManager, form: FormDefinition, email: string | null, context: Record<string, any> | null) {
    if (!email || !form.dedupe) return;
    const repo = m.getRepository(FormSubmission);
    if (form.dedupe === 'open-email' && (await repo.exist({ where: { formId: form.id, applicantEmail: email, status: In(['new', 'in_review']) } }))) {
      throw new ConflictException('لديك طلب قيد المعالجة بهذا البريد الإلكتروني');
    }
    if (form.dedupe === 'context-email' && context?.courseId) {
      const dup = await repo.createQueryBuilder('s').where('s.formId = :f AND s.applicantEmail = :e', { f: form.id, e: email }).andWhere(`s.context->>'courseId' = :c`, { c: String(context.courseId) }).getCount();
      if (dup) throw new ConflictException('هذا البريد الإلكتروني مسجّل في الدورة بالفعل');
    }
  }

  private successText(f: FormDefinition, lang: string) {
    return (lang === 'en' ? f.successEn : f.successAr) || (lang === 'en' ? 'Your request has been received.' : 'تم استلام طلبك بنجاح');
  }

  /** non-sensitive answers only: what the chamber's other systems may receive */
  private hookPayload(form: FormDefinition, sub: FormSubmission, ref: string, plain: Record<string, any>) {
    const open: Record<string, any> = {};
    for (const f of form.fields) if (!f.sensitive && plain[f.key] !== undefined) open[f.key] = plain[f.key];
    return { submissionId: sub.id, reference: ref, status: sub.status, category: sub.category, answers: open };
  }

  /** Never throws: a mail problem must not fail the applicant's request. Staff e-mails carry no answers, only who / what / how many files. */
  private notify(form: FormDefinition, sub: FormSubmission, ref: string, fileCount: number, lang: 'ar' | 'en' = 'ar') {
    const front = (process.env.FRONTEND_URL || (process.env.CORS_ORIGINS ?? '').split(',')[0] || '').trim().replace(/\/+$/, '');
    const link = front ? `${front}/ar/admin/settings/?page=forms&tab=submissions` : '';
    const staff = emails(form.notifyEmails);
    const name = (sub.applicantName ? ` — ${esc(sub.applicantName)}` : '') + (sub.context?.courseName || sub.context?.spaceName ? ` (${esc(sub.context.courseName || sub.context.spaceName)})` : '');
    for (const to of staff) {
      void this.mail.as('forms').send(to, `طلب جديد ${ref}: ${form.titleAr}`,
        `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif"><h3>طلب جديد ${ref}</h3><p><b>النموذج:</b> ${esc(form.titleAr)}${name}<br><b>عدد المرفقات:</b> ${fileCount}</p>${link ? `<p><a href="${esc(link)}">فتح لوحة الطلبات</a></p>` : ''}<p style="color:#666;font-size:12px">لحماية البيانات الشخصية لا تتضمن هذه الرسالة محتوى الطلب. افتحه من لوحة التحكم.</p></div>`);
    }
    if (form.sendReceipt && sub.applicantEmail) {
      // the receipt is written in the language the applicant used on the site
      if (lang === 'en') {
        void this.mail.as('forms').send(sub.applicantEmail, `We received your request ${ref}`,
          `<div dir="ltr" style="font-family:Tahoma,Arial,sans-serif"><p>Thank you, we received your request on the form <b>${esc(form.titleEn || form.titleAr)}</b>.</p><p>Reference: <b>${ref}</b></p><p>We will review it and contact you at this address.</p></div>`);
      } else {
        void this.mail.as('forms').send(sub.applicantEmail, `استلمنا طلبك ${ref}`,
          `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif"><p>شكراً لك، استلمنا طلبك على نموذج <b>${esc(form.titleAr)}</b>.</p><p>رقم الطلب: <b>${ref}</b></p><p>سنراجع الطلب ونتواصل معك على هذا البريد.</p></div>`);
      }
    }
  }

  // ================================================================================== submissions (admin)
  private build(q: SubmissionsQueryDto, user: AuthUser, action: SubAction = 'read') {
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
    if (s.status !== before) this.hooks.dispatch(form, 'status_changed', { ...this.hookPayload(form, s, reference(s), {}), previousStatus: before });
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
      if (s.status !== before) this.hooks.dispatch(s.form!, 'status_changed', { ...this.hookPayload(s.form!, s, reference(s), {}), previousStatus: before });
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
    const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif"><div style="white-space:pre-wrap">${esc(dto.body)}</div><hr><p style="color:#666;font-size:12px">بخصوص طلبك رقم ${ref}</p></div>`;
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

  async purgeExpired() {
    try {
      const withRetention = await this.forms.createQueryBuilder('f').where('f.retentionDays IS NOT NULL').getMany();
      for (const f of withRetention) {
        const cutoff = new Date(Date.now() - f.retentionDays! * 86400_000);
        const old = await this.subs.find({ where: { formId: f.id, createdAt: LessThan(cutoff) }, select: { id: true }, take: 1000 });
        if (!old.length) continue;
        const ids = old.map((o) => o.id);
        const files = await this.files.find({ where: { submissionId: In(ids) } });
        await this.subs.delete({ id: In(ids) });
        await this.storage.removeMany(files.map((x) => x.path));
        await this.audit.log({ category: 'forms', action: 'retention.purge', description: `حذف ${ids.length} طلباً تجاوز مدة الاحتفاظ (${f.retentionDays} يوماً) في ${f.slug}`, entityType: 'form_definitions', entityId: f.id });
      }
    } catch (e) {
      this.logger.error(`Retention purge failed: ${(e as Error).message}`);
    }
  }

  // ================================================================================== export
  async exportRows(q: SubmissionsQueryDto, actor: AuthUser, ar: boolean) {
    const may = actor.permissions.has(SENSITIVE_PERM);
    const rows = await this.build(q, actor, 'export').take(10000).getMany();
    // one column per question of the forms in view: their current questions plus any question only older requests have (several forms: the union, by key)
    const map = new Map<string, FieldDef>();
    const formIds = [...new Set(rows.map((r) => Number(r.formId)))];
    const defs = formIds.length ? await this.forms.find({ where: { id: In(formIds) } }) : [];
    for (const d of defs) for (const x of d.fields ?? []) if (!map.has(x.key)) map.set(x.key, x);
    for (const r of rows) for (const x of r.fieldsSnapshot ?? []) if (!map.has(x.key)) map.set(x.key, x);
    // name and e-mail already have their own columns (taken from the applicant's role fields): do not repeat them
    const fields = [...map.values()].filter((x) => !DISPLAY_TYPES.includes(x.type) && x.role !== 'name' && x.role !== 'email').slice(0, 150);
    // attachments: the file names of each request per file question (people without the sensitive permission see that there are files, not their names)
    const hasFileCol = fields.some((x) => x.type === 'file');
    const fileRows = hasFileCol && rows.length ? await this.files.find({ where: { submissionId: In(rows.map((r) => r.id)) }, order: { id: 'ASC' } }) : [];
    const filesOf = (r: FormSubmission, key: string) => fileRows.filter((x) => Number(x.submissionId) === Number(r.id) && x.fieldKey === key);
    const statusLabel = (s: FormSubmission) => { const st = (s.form?.statuses ?? DEFAULT_STATUSES).find((x) => x.key === s.status); return st ? (!ar && st.en ? st.en : st.ar) : s.status; };
    const catLabel = (s: FormSubmission) => { const c = (s.form?.categories ?? []).find((x) => x.key === s.category); return c ? (!ar && c.en ? c.en : c.ar) : s.category ?? ''; };
    const columns = [
      { key: 'reference', label: ar ? 'رقم الطلب' : 'Reference', value: (r: FormSubmission) => reference(r) },
      { key: 'form', label: ar ? 'النموذج' : 'Form', value: (r: FormSubmission) => (ar ? r.form?.titleAr : r.form?.titleEn || r.form?.titleAr) ?? '' },
      { key: 'name', label: ar ? 'الاسم' : 'Name', value: (r: FormSubmission) => r.applicantName ?? '' },
      { key: 'email', label: ar ? 'البريد' : 'Email', value: (r: FormSubmission) => r.applicantEmail ?? '' },
      { key: 'phone', label: ar ? 'الهاتف' : 'Phone', value: (r: FormSubmission) => r.applicantPhone ?? '' },
      { key: 'status', label: ar ? 'الحالة' : 'Status', value: statusLabel },
      { key: 'category', label: ar ? 'التصنيف' : 'Category', value: catLabel },
      { key: 'notes', label: ar ? 'ملاحظات الموظف' : 'Staff notes', value: (r: FormSubmission) => r.staffNotes ?? '' },
      { key: 'createdAt', label: ar ? 'تاريخ التقديم' : 'Submitted at', value: (r: FormSubmission) => r.createdAt },
      ...fields.map((f) => ({
        key: `a_${f.key}`, label: (!ar && f.labelEn) || f.labelAr,
        value: (r: FormSubmission) => {
          const snap = (r.fieldsSnapshot ?? []).find((x) => x.key === f.key) ?? f;
          if (snap.type === 'file' || f.type === 'file') {
            const mine = filesOf(r, f.key);
            if (!mine.length) return '';
            return may ? mine.map((x) => x.originalName).join('، ') : (ar ? `${mine.length} مرفق (مخفي)` : `${mine.length} file(s) (hidden)`);
          }
          if (r.answers[f.key] === undefined) return '';
          if (snap.sensitive && !may) return MASK;
          return displayValue(snap, decryptValue(r.answers[f.key]), ar ? 'ar' : 'en');
        },
      })),
    ];
    return { rows, columns };
  }
}
