import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuthUser } from '../../common/types';
import { SubmissionsQueryDto } from './forms.dto';
import { FormDefinition, FormSubmission, FormSubmissionFile } from './forms.entity';
import { decryptValue } from './forms-crypto';
import { DEFAULT_STATUSES, DISPLAY_TYPES, FieldDef, displayValue } from './field-schema';
import { SENSITIVE_PERM, MASK, reference } from './forms.shared';
import { FormSubmissionsService } from './form-submissions.service';

/** The Excel / CSV export of the requests: one column per question. */
@Injectable()
export class FormExportService {
  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(FormSubmissionFile) private readonly files: Repository<FormSubmissionFile>,
    private readonly submissions: FormSubmissionsService,
  ) {}

  // ================================================================================== export
  async exportRows(q: SubmissionsQueryDto, actor: AuthUser, ar: boolean) {
    const may = actor.permissions.has(SENSITIVE_PERM);
    const rows = await this.submissions.build(q, actor, 'export').take(10000).getMany();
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
