import { DataSource, DeepPartial } from 'typeorm';
import { cleanFields } from '../modules/forms/field-schema';
import { FormDefinition } from '../modules/forms/forms.entity';
import { CONTACT_FORM, LEGACY_FORMS } from '../modules/forms/legacy-templates';
import { SiteSetting } from '../modules/settings/site-setting.entity';

/** the dashboard's own windows ("Add service", "Add course" ...): forms that only hold the inputs an administrator adds to them */
const ADMIN_WINDOWS: [slug: string, titleAr: string, titleEn: string][] = [
  ['admin-service', 'إضافة خدمة', 'Add service'],
  ['admin-course', 'إضافة دورة', 'Add course'],
  ['admin-trainer', 'إضافة مدرب', 'Add trainer'],
  ['admin-incubator-project', 'إضافة مشروع (حاضنة الأعمال)', 'Add incubator project'],
  ['admin-g2t-space', 'إضافة مساحة (غيت تو تريد)', 'Add Get2Trade space'],
  ['admin-g2t-package', 'إضافة باقة (غيت تو تريد)', 'Add Get2Trade package'],
  ['admin-doctor', 'إضافة طبيب / قسم', 'Add doctor / department'],
  ['admin-expo-sponsor', 'إضافة راعٍ (EXPO)', 'Add EXPO sponsor'],
  ['admin-expo-session', 'إضافة جلسة (EXPO)', 'Add EXPO session'],
  ['admin-document', 'إضافة وثيقة (بيانات ووسائط)', 'Add document'],
  ['admin-decision', 'إضافة قرار / تعميم', 'Add decision / circular'],
  ['admin-gallery', 'إضافة صور وفيديو', 'Add photos and video'],
  ['admin-occasion', 'إضافة مناسبة (معارض وفعاليات)', 'Add event'],
  ['admin-board-member', 'إضافة عضو مجلس إدارة', 'Add board member'],
  ['admin-committee', 'إضافة لجنة', 'Add committee'],
  ['admin-committee-member', 'إضافة عضو لجنة', 'Add committee member'],
  ['admin-committee-activity', 'إضافة نشاط لجنة', 'Add committee activity'],
];
/** every page with its own "contact us" box gets a copy of the main contact form */
const PAGE_CONTACTS = [
  { slug: 'contact-one-stop', titleAr: 'تواصل معنا - مركز خدمة التجار', titleEn: 'Contact us - Merchant Service Center' },
  { slug: 'contact-women', titleAr: 'تواصل معنا - لجنة سيدات الأعمال', titleEn: 'Contact us - Women Business Committee' },
];

/**
 * The site's own forms are data that, until now, only the migrations inserted. A database created from sql/schema.postgres.sql
 * (or by synchronize) records those migrations as applied without running them, so it had no forms at all.
 * The seed creates them here, and only while there is no form: a form the administrator deleted later is never brought back.
 */
export async function seedBuiltInForms(dataSource: DataSource): Promise<number> {
  const forms = dataSource.getRepository(FormDefinition);
  if ((await forms.count()) > 0) return 0;

  const settings = dataSource.getRepository(SiteSetting);
  const setting = async (category: string, key: string) => (await settings.findOne({ where: { category, key } }))?.value?.trim() || null;
  const contactEmail = await setting('contact', 'email');
  const base = { isOpen: true, requireConsent: true, sendReceipt: true, categories: [], integrations: [], contextType: null, dedupe: null, version: 1 };

  const rows: DeepPartial<FormDefinition>[] = [];
  for (const t of LEGACY_FORMS) {
    const notifyEmails = ('setting' in t.notifyFrom ? await setting(...t.notifyFrom.setting) : null) ?? contactEmail;
    rows.push({ ...base, slug: t.slug, titleAr: t.titleAr, titleEn: t.titleEn, successAr: t.successAr, successEn: t.successEn, isListed: t.isListed, fields: cleanFields(t.fields), statuses: t.statuses, categories: t.categories, contextType: t.contextType, dedupe: t.dedupe, notifyEmails });
  }
  const c = CONTACT_FORM;
  const contact = { ...base, successAr: c.successAr, successEn: c.successEn, isListed: false, sendReceipt: false, fields: cleanFields(c.fields), statuses: c.statuses, notifyEmails: contactEmail };
  rows.push({ ...contact, slug: c.slug, titleAr: c.titleAr, titleEn: c.titleEn });
  for (const p of PAGE_CONTACTS) rows.push({ ...contact, ...p });
  for (const [slug, titleAr, titleEn] of ADMIN_WINDOWS) {
    rows.push({ ...base, slug, titleAr, titleEn, isOpen: false, isListed: false, sendReceipt: false, requireConsent: false, fields: [], statuses: [{ key: 'new', ar: 'جديد', en: 'New' }] });
  }

  // one transaction: either all of them exist or none, so a failed run is simply repeated
  await dataSource.transaction((m) => m.getRepository(FormDefinition).save(rows.map((r) => m.getRepository(FormDefinition).create(r))));
  return rows.length;
}
