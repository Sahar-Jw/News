import { Injectable } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { FormDefinition, FormSubmission } from './forms.entity';
import { esc, emails } from './forms.shared';

/** What is sent about a request: the staff and receipt e-mails, and the data given to webhooks. */
@Injectable()
export class FormNotificationsService {
  constructor(
    private readonly mail: MailService,
  ) {}

  /** non-sensitive answers only: what the chamber's other systems may receive */
  hookPayload(form: FormDefinition, sub: FormSubmission, ref: string, plain: Record<string, any>) {
    const open: Record<string, any> = {};
    for (const f of form.fields) if (!f.sensitive && plain[f.key] !== undefined) open[f.key] = plain[f.key];
    return { submissionId: sub.id, reference: ref, status: sub.status, category: sub.category, answers: open };
  }

  /** Never throws: a mail problem must not fail the applicant's request. Staff e-mails carry no answers, only who / what / how many files. */
  notify(form: FormDefinition, sub: FormSubmission, ref: string, fileCount: number, lang: 'ar' | 'en' = 'ar') {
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
}
