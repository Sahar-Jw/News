import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, MoreThan, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { FileStorageService, ATTACHMENT_BOX } from '../files/file-storage.service';
import { SubmitFormDto } from './forms.dto';
import { FormDefinition, FormSubmission, FormSubmissionFile } from './forms.entity';
import { FormsWebhookService } from './forms-webhook.service';
import { Get2TradeService } from '../get2trade/get2trade.service';
import { TrainingService } from '../training/training.service';
import { encryptValue } from './forms-crypto';
import { DEFAULT_STATUSES, FieldDef, checkAnswers, fieldsFail } from './field-schema';
import { FORMS_FOLDER, reference } from './forms.shared';
import { FormNotificationsService } from './form-notifications.service';

/** The public side: what a visitor sees of a form, and receiving a request. */
@Injectable()
export class FormIntakeService {
  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(FormSubmission) private readonly subs: Repository<FormSubmission>,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
    private readonly notifications: FormNotificationsService,
    private readonly hooks: FormsWebhookService,
    private readonly training: TrainingService,
    private readonly g2t: Get2TradeService,
  ) {}

  // ================================================================================== public
  async publicList(lang: string) {
    const en = lang === 'en';
    const rows = await this.forms.find({ where: { isListed: true }, order: { createdAt: 'DESC' } });
    return rows.filter((f) => !f.slug.startsWith('admin-')).map((f) => ({ slug: f.slug, title: (en && f.titleEn) || f.titleAr, description: (en && f.descriptionEn) || f.descriptionAr, isOpen: f.isOpen }));
  }

  /** dropdowns filled from the chamber's own records (Get2Trade spaces / packages): the options are read when the form is shown and again when it is sent */
  private async withSourcedOptions(fields: FieldDef[]): Promise<FieldDef[]> {
    return Promise.all(fields.map(async (f) => (f.optionsSource ? { ...f, options: await this.g2t.formOptions(f.optionsSource) } : f)));
  }

  /** the definition a visitor needs to draw the form: nothing about staff, e-mails, integrations or retention */
  async publicOne(slug: string) {
    const f = slug.startsWith('admin-') ? null : await this.forms.findOne({ where: { slug } });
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
    const form = slug.startsWith('admin-') ? null : await this.forms.findOne({ where: { slug } });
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
          formId: form.id, formVersion: form.version, fieldsSnapshot: form.fields, answers: stored, context: { ...context, lang },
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
    this.notifications.notify(form, sub, ref, saved.length, lang);
    this.hooks.dispatch(form, 'submitted', { ...this.notifications.hookPayload(form, sub, ref, answers), context: sub.context });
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
}
