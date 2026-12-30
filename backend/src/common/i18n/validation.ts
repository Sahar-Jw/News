import { BadRequestException } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import type { ApiLang } from './request-lang';

/**
 * class-validator answers in English with the property name ("nameAr must be shorter than or equal to 150 characters").
 * This turns every failed rule into a sentence a visitor understands, in Arabic and in English: the field's real label,
 * what is wrong, what is allowed and (for lengths) how much was entered.
 */

// ---- field labels (stem without the Ar / En suffix) ----
const L: Record<string, [string, string]> = {
  name: ['الاسم', 'Name'], fullName: ['الاسم الكامل', 'Full name'], title: ['العنوان', 'Title'], subtitle: ['العنوان الفرعي', 'Subtitle'], description: ['الوصف', 'Description'],
  summary: ['الملخص', 'Summary'], body: ['النص', 'Text'], text: ['النص', 'Text'], bio: ['النبذة', 'Bio'], about: ['النبذة', 'About'], story: ['القصة', 'Story'],
  email: ['البريد الإلكتروني', 'E-mail'], phone: ['رقم الهاتف', 'Phone number'], password: ['كلمة المرور', 'Password'], newPassword: ['كلمة المرور الجديدة', 'New password'], currentPassword: ['كلمة المرور الحالية', 'Current password'],
  token: ['رمز التحقق', 'Token'], subject: ['الموضوع', 'Subject'], message: ['الرسالة', 'Message'], website: ['الموقع الإلكتروني', 'Website'], url: ['الرابط', 'Link'], linkUrl: ['الرابط', 'Link'],
  youtubeUrl: ['رابط يوتيوب', 'YouTube link'], registrationUrl: ['رابط التسجيل', 'Registration link'], formUrl: ['رابط النموذج', 'Form link'], departmentUrl: ['رابط القسم', 'Department link'], socialLink: ['رابط التواصل', 'Social link'],
  category: ['التصنيف', 'Category'], subcategory: ['التصنيف الفرعي', 'Subcategory'], mainCategory: ['التصنيف الرئيسي', 'Main category'], categoryKey: ['التصنيف', 'Category'], categories: ['التصنيفات', 'Categories'],
  type: ['النوع', 'Type'], kind: ['النوع', 'Type'], kinds: ['الأنواع', 'Types'], status: ['الحالة', 'Status'], statuses: ['الحالات', 'Statuses'], scope: ['النطاق', 'Scope'], group: ['المجموعة', 'Group'], groups: ['المجموعات', 'Groups'],
  section: ['القسم', 'Section'], page: ['رقم الصفحة', 'Page number'], limit: ['عدد النتائج', 'Results per page'], q: ['كلمة البحث', 'Search text'], sort: ['الترتيب', 'Sort'], sortDir: ['اتجاه الترتيب', 'Sort direction'], sortOrder: ['ترتيب العرض', 'Display order'],
  lang: ['اللغة', 'Language'], language: ['اللغة', 'Language'], slug: ['الرابط المختصر', 'Short link'], code: ['الرمز', 'Code'], prefix: ['البادئة', 'Prefix'],
  isActive: ['حالة التفعيل', 'Active status'], active: ['حالة التفعيل', 'Active status'], isFeatured: ['التمييز', 'Featured'], isOpen: ['حالة الفتح', 'Open status'], isAvailable: ['التوفر', 'Availability'], visible: ['الظهور', 'Visibility'], visibility: ['الظهور', 'Visibility'],
  isRead: ['حالة القراءة', 'Read status'], isVerified: ['حالة التحقق', 'Verified status'], isListed: ['الإدراج', 'Listed'], isExpert: ['صفة الخبير', 'Expert'], isResearcher: ['صفة الباحث', 'Researcher'], archived: ['الأرشفة', 'Archived'],
  showInFooter: ['الظهور في التذييل', 'Show in footer'], newTab: ['الفتح في تبويب جديد', 'Open in new tab'], registrationClosed: ['إغلاق التسجيل', 'Registration closed'],
  removeImage: ['حذف الصورة', 'Remove picture'], removePhoto: ['حذف الصورة الشخصية', 'Remove photo'], removeLogo: ['حذف الشعار', 'Remove logo'], removePdf: ['حذف ملف PDF', 'Remove PDF'], removeForm: ['حذف ملف النموذج', 'Remove form file'],
  keepImages: ['الصور المحتفظ بها', 'Pictures to keep'], keepPdfs: ['ملفات PDF المحتفظ بها', 'PDFs to keep'], thumbnail: ['الصورة المصغّرة', 'Thumbnail'], thumbnailLayout: ['شكل بطاقة الصورة المصغّرة', 'Thumbnail card style'],
  startDate: ['تاريخ البداية', 'Start date'], endDate: ['تاريخ النهاية', 'End date'], eventDate: ['تاريخ الفعالية', 'Event date'], finishDate: ['تاريخ الانتهاء', 'Finish date'], registrationDate: ['تاريخ التسجيل', 'Registration date'],
  docDate: ['تاريخ الوثيقة', 'Document date'], appointmentDate: ['تاريخ الموعد', 'Appointment date'], dateFrom: ['من تاريخ', 'From date'], dateTo: ['إلى تاريخ', 'To date'], from: ['من', 'From'], to: ['إلى', 'To'], day: ['اليوم', 'Day'], month: ['الشهر', 'Month'], year: ['السنة', 'Year'], today: ['تاريخ اليوم', 'Today'],
  startTime: ['وقت البداية', 'Start time'], endTime: ['وقت النهاية', 'End time'], appointmentTime: ['وقت الموعد', 'Appointment time'], startsAt: ['وقت البداية', 'Start time'], endsAt: ['وقت النهاية', 'End time'], finishAt: ['وقت الانتهاء', 'Finish time'], publishAt: ['وقت النشر', 'Publish time'], joinedYear: ['سنة الانضمام', 'Year joined'],
  location: ['المكان', 'Location'], place: ['المكان', 'Place'], address: ['العنوان', 'Address'], city: ['المدينة', 'City'], cityId: ['المدينة', 'City'], country: ['الدولة', 'Country'], area: ['المنطقة', 'Area'], areaSqm: ['المساحة (م²)', 'Area (m²)'], capacity: ['السعة', 'Capacity'],
  sector: ['القطاع', 'Sector'], field: ['المجال', 'Field'], audience: ['الفئة المستهدفة', 'Target audience'], targetAudience: ['الفئة المستهدفة', 'Target audience'], topics: ['المحاور', 'Topics'], topicsAll: ['المواضيع', 'Topics'], topic: ['الموضوع', 'Topic'],
  fee: ['الرسوم', 'Fee'], fees: ['الرسوم', 'Fees'], price: ['السعر', 'Price'], duration: ['المدة', 'Duration'], durationValue: ['مدة الحجز', 'Booking duration'], durationUnit: ['وحدة المدة', 'Duration unit'], hours: ['عدد الساعات', 'Hours'], minutes: ['الدقائق', 'Minutes'],
  duties: ['المهام', 'Duties'], steps: ['الخطوات', 'Steps'], documents: ['الوثائق المطلوبة', 'Required documents'], features: ['المزايا', 'Features'], services: ['الخدمات', 'Services'], goals: ['الأهداف', 'Goals'], results: ['النتائج', 'Results'],
  conditions: ['الشروط', 'Conditions'], organizer: ['الجهة المنظمة', 'Organizer'], issuer: ['الجهة المصدرة', 'Issuer'], person: ['الشخص', 'Person'], department: ['القسم', 'Department'], founder: ['صاحب المشروع', 'Founder'], chairName: ['اسم الرئيس', 'Chair name'],
  jobTitle: ['المسمى الوظيفي', 'Job title'], position: ['المنصب', 'Position'], role: ['الدور', 'Role'], roleId: ['الدور', 'Role'], company: ['اسم الشركة', 'Company'], companyName: ['اسم الشركة', 'Company name'], ownerCompany: ['الشركة المالكة', 'Owner company'], workplace: ['مكان العمل', 'Workplace'],
  organization: ['الجهة', 'Organization'], qualification: ['المؤهل العلمي', 'Qualification'], experience: ['الخبرات', 'Experience'], nationality: ['الجنسية', 'Nationality'], gender: ['الجنس', 'Gender'], age: ['العمر', 'Age'], procedures: ['الإجراءات', 'Procedures'],
  notes: ['الملاحظات', 'Notes'], adminNote: ['الملاحظة الداخلية', 'Internal note'], staffNotes: ['الملاحظات الداخلية', 'Internal notes'], question: ['السؤال', 'Question'], answer: ['الجواب', 'Answer'], rating: ['التقييم', 'Rating'],
  stringValue: ['القيمة', 'Value'], numericValue: ['القيمة الرقمية', 'Numeric value'], value: ['القيمة', 'Value'], items: ['العناصر', 'Items'], ids: ['العناصر المحددة', 'Selected items'], newsIds: ['الأخبار', 'News items'], formIds: ['النماذج', 'Forms'], formId: ['النموذج', 'Form'], courseId: ['الدورة', 'Course'], customerId: ['العميل', 'Customer'], trainerId: ['المدرب', 'Trainer'], committeeId: ['اللجنة', 'Committee'], parentId: ['العنصر الأب', 'Parent item'], packageId: ['الباقة', 'Package'], spaceId: ['المساحة', 'Space'], actorId: ['المنفّذ', 'Actor'],
  fields: ['الحقول', 'Fields'], columns: ['الأعمدة', 'Columns'], data: ['البيانات', 'Data'], custom: ['الحقول المخصصة', 'Custom fields'], format: ['الصيغة', 'Format'], context: ['السياق', 'Context'], permissionCodes: ['الصلاحيات', 'Permissions'],
  placement: ['موضع العرض', 'Placement'], participation: ['نوع المشاركة', 'Participation'], participationType: ['نوع المشاركة', 'Participation type'], eventType: ['نوع الفعالية', 'Event type'], inquiryType: ['نوع الاستفسار', 'Inquiry type'], entityType: ['نوع العنصر', 'Item type'], spaceKind: ['نوع المساحة', 'Space type'], businessType: ['نوع المنشأة', 'Business type'], businessTypeOther: ['نوع المنشأة (آخر)', 'Business type (other)'],
  consent: ['الموافقة', 'Consent'], acceptPrivacy: ['الموافقة على سياسة الخصوصية', 'Privacy policy consent'], confirmData: ['تأكيد صحة البيانات', 'Data confirmation'], requireConsent: ['اشتراط الموافقة', 'Require consent'], sendReceipt: ['إرسال الإيصال', 'Send receipt'],
  notifyEmail: ['بريد الإشعارات', 'Notification e-mail'], notifyEmails: ['بريد الإشعارات', 'Notification e-mails'], retentionDays: ['مدة الاحتفاظ بالبيانات', 'Data retention days'], mapX: ['إحداثي الخريطة (س)', 'Map X'], mapY: ['إحداثي الخريطة (ص)', 'Map Y'], docNumber: ['رقم الوثيقة', 'Document number'], commercialRegNo: ['رقم السجل التجاري', 'Commercial register number'],
  videos: ['الفيديوهات', 'Videos'], urls: ['الروابط', 'Links'], single: ['الاختيار الفردي', 'Single'], chairmanWord: ['كلمة رئيس الغرفة', 'Chairman’s word'], unread: ['غير المقروءة', 'Unread'], dedupe: ['منع التكرار', 'De-duplication'], hasVideo: ['وجود فيديو', 'Has video'], includeWomen: ['تضمين صفحة المرأة', 'Include women page'],
  metric: ['المؤشر', 'Metric'], outcome: ['النتيجة', 'Outcome'], action: ['الإجراء', 'Action'], activity: ['النشاط', 'Activity'], entity: ['العنصر', 'Item'], suffix: ['اللاحقة', 'Suffix'], termLabel: ['عنوان المدة', 'Term label'], sideText: ['النص الجانبي', 'Side text'], registrationNote: ['ملاحظة التسجيل', 'Registration note'], activityTags: ['وسوم النشاط', 'Activity tags'],
  newsTopic: ['وسم الأخبار', 'News topic'], needs: ['الاحتياجات', 'Needs'], feasibility: ['الجدوى', 'Feasibility'], products: ['المنتجات', 'Products'], programs: ['البرامج', 'Programs'], trainingFields: ['مجالات التدريب', 'Training fields'], specializations: ['الاختصاصات', 'Specializations'], team: ['فريق العمل', 'Team'], stage: ['المرحلة', 'Stage'], projectName: ['اسم المشروع', 'Project name'],
  contactPerson: ['الشخص المسؤول', 'Contact person'], managerName: ['اسم المدير', 'Manager name'], founderName: ['اسم صاحب المشروع', 'Founder name'], interest: ['الاهتمام', 'Interest'], coverage: ['التغطية', 'Coverage'], extraServices: ['الخدمات الإضافية', 'Extra services'], integrations: ['التكاملات', 'Integrations'], people: ['عدد الأشخاص', 'Number of people'], cf: ['الحقول المخصصة', 'Custom fields'],
  subtype: ['النوع الفرعي', 'Subtype'], rules: ['القواعد', 'Rules'], values: ['القيم', 'Values'], options: ['الخيارات', 'Options'], recordId: ['السجل', 'Record'], seconds: ['عدد الثواني', 'Seconds'],
  successAr: ['رسالة النجاح (بالعربية)', 'Success message (Arabic)'], successEn: ['رسالة النجاح (بالإنجليزية)', 'Success message (English)'], feeTiers: ['درجات الرسوم', 'Fee levels'], keepImageIndexes: ['الصور المحتفظ بها', 'Pictures to keep'],
  isRequired: ['الإلزام', 'Required'], participants: ['المشاركون', 'Participants'],
};

/** "titleAr" -> ["العنوان (بالعربية)", "Title (Arabic)"]; unknown names fall back to a readable form, never the raw property name in Arabic text */
export function fieldLabel(prop: string, lang: ApiLang): string {
  const m = /^(.*?)(Ar|En)$/.exec(prop);
  const stem = m && L[m[1]] ? m[1] : prop;
  const suffix = m && L[m[1]] ? m[2] : '';
  const base = L[stem];
  if (!base) {
    if (lang === 'en') return prop.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());
    return 'هذا الحقل';
  }
  const label = lang === 'ar' ? base[0] : base[1];
  if (!suffix) return label;
  return lang === 'ar' ? `${label} (${suffix === 'Ar' ? 'بالعربية' : 'بالإنجليزية'})` : `${label} (${suffix === 'Ar' ? 'Arabic' : 'English'})`;
}

/** Arabic count noun: 1 حرف، حرفان، 3-10 أحرف، 11+ حرفاً */
function chars(n: number, lang: ApiLang): string {
  if (lang === 'en') return `${n} character${n === 1 ? '' : 's'}`;
  if (n === 1) return 'حرف واحد';
  if (n === 2) return 'حرفين';
  return n >= 3 && n <= 10 ? `${n} أحرف` : `${n} حرفاً`;
}
function items(n: number, lang: ApiLang): string {
  if (lang === 'en') return `${n} item${n === 1 ? '' : 's'}`;
  if (n === 1) return 'عنصر واحد';
  if (n === 2) return 'عنصرين';
  return n >= 3 && n <= 10 ? `${n} عناصر` : `${n} عنصراً`;
}

const EMPTY = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const num = (s: string, re: RegExp): number | null => { const m = re.exec(s); return m ? Number(m[1]) : null; };

interface Failure { prop: string; rule: string; value: unknown; raw: string }

/** The sentence for one failed rule, in `lang`. A message the DTO already wrote in Arabic is kept (and translated by the catalog for English). */
export function describe(f: Failure, lang: ApiLang): string {
  const q = `«${fieldLabel(f.prop, lang)}»`;
  const ar = lang === 'ar';
  const len = typeof f.value === 'string' ? f.value.length : null;
  const n = (re: RegExp) => num(f.raw, re);
  // a missing / empty value is a "required" problem whatever type rule it tripped
  if (EMPTY(f.value) && f.rule !== 'matches' && f.rule !== 'isEmail') return ar ? `الحقل ${q} مطلوب، يرجى تعبئته` : `The ${q.replace(/[«»]/g, '"')} field is required, please fill it in`;
  const Q = ar ? q : q.replace(/[«»]/g, '"');
  switch (f.rule) {
    case 'isNotEmpty':
      return ar ? `الحقل ${Q} مطلوب، يرجى تعبئته` : `The ${Q} field is required, please fill it in`;
    case 'maxLength': {
      const max = n(/(\d+) characters/) ?? 0;
      return ar ? `${Q} طويل جداً: الحد الأقصى ${chars(max, lang)}${len !== null ? ` وقد أدخلت ${chars(len, lang)}` : ''}. اختصر النص وأعد المحاولة` : `${Q} is too long: the maximum is ${chars(max, lang)}${len !== null ? ` and you entered ${chars(len, lang)}` : ''}. Shorten the text and try again`;
    }
    case 'minLength': {
      const min = n(/(\d+) characters/) ?? 0;
      return ar ? `${Q} قصير جداً: الحد الأدنى ${chars(min, lang)}${len !== null ? ` وقد أدخلت ${chars(len, lang)}` : ''}` : `${Q} is too short: the minimum is ${chars(min, lang)}${len !== null ? ` and you entered ${chars(len, lang)}` : ''}`;
    }
    case 'isEmail':
      return ar ? `${Q} ليس بريداً إلكترونياً صالحاً، اكتبه بالشكل name@example.com` : `${Q} is not a valid e-mail address, use the form name@example.com`;
    case 'isUrl':
      return ar ? `الرابط في ${Q} غير صالح، يجب أن يبدأ بـ http:// أو https://` : `The link in ${Q} is not valid, it must start with http:// or https://`;
    case 'isInt':
      return ar ? `${Q} يجب أن يكون رقماً صحيحاً دون كسور أو أحرف` : `${Q} must be a whole number (no decimals or letters)`;
    case 'isNumber':
      return ar ? `${Q} يجب أن يكون رقماً` : `${Q} must be a number`;
    case 'min': {
      const v = n(/not be less than (-?\d+(?:\.\d+)?)/);
      return ar ? `قيمة ${Q} صغيرة جداً، الحد الأدنى المسموح ${v}` : `The value of ${Q} is too small, the minimum allowed is ${v}`;
    }
    case 'max': {
      const v = n(/not be greater than (-?\d+(?:\.\d+)?)/);
      return ar ? `قيمة ${Q} كبيرة جداً، الحد الأقصى المسموح ${v}` : `The value of ${Q} is too large, the maximum allowed is ${v}`;
    }
    case 'isBoolean':
      return ar ? `${Q} يجب أن يكون «نعم» أو «لا»` : `${Q} must be yes or no`;
    case 'isIn':
    case 'isEnum':
      return ar ? `القيمة المختارة في ${Q} غير مسموحة، اختر قيمة من القائمة المتاحة` : `The value chosen in ${Q} is not allowed, pick one from the available list`;
    case 'isArray':
      return ar ? `${Q} يجب أن يكون قائمة من العناصر` : `${Q} must be a list`;
    case 'arrayMaxSize': {
      const max = n(/no more than (\d+) elements/) ?? 0;
      return ar ? `عدد العناصر في ${Q} كبير جداً: الحد الأقصى ${items(max, lang)}` : `Too many items in ${Q}: the maximum is ${items(max, lang)}`;
    }
    case 'arrayMinSize': {
      const min = n(/at least (\d+) elements/) ?? 1;
      return ar ? `${Q} يحتاج ${items(min, lang)} على الأقل` : `${Q} needs at least ${items(min, lang)}`;
    }
    case 'isDateString':
    case 'isISO8601':
      return ar ? `التاريخ في ${Q} غير صالح، استخدم الصيغة YYYY-MM-DD مثل 2026-12-31` : `The date in ${Q} is not valid, use the format YYYY-MM-DD, e.g. 2026-12-31`;
    case 'isString':
      return ar ? `${Q} يجب أن يكون نصاً` : `${Q} must be text`;
    case 'matches':
      return ar ? `صيغة ${Q} غير صحيحة، راجع القيمة المكتوبة` : `The format of ${Q} is not correct, check the value you typed`;
    case 'nestedValidation':
      return ar ? `بيانات ${Q} غير صالحة` : `The data in ${Q} is not valid`;
    default:
      return ar ? `قيمة ${Q} غير صالحة` : `The value of ${Q} is not valid`;
  }
}

function collect(errors: ValidationError[], parent = ''): Failure[] {
  const out: Failure[] = [];
  for (const e of errors) {
    const prop = e.property;
    if (e.constraints) {
      for (const [rule, raw] of Object.entries(e.constraints)) out.push({ prop, rule, value: e.value, raw });
    }
    if (e.children?.length) out.push(...collect(e.children, parent ? `${parent}.${prop}` : prop));
  }
  return out;
}

/** What the filter reads from the exception: one entry per failed rule, the sentence in Arabic and (when generated here) in English. */
export interface ValidationFail { ar: string; en: string | null; /** the DTO property, so a form can show the sentence under that input */ prop?: string }

/** exceptionFactory of the global ValidationPipe */
export function validationException(errors: ValidationError[]): BadRequestException {
  const fails = collect(errors);
  const list: ValidationFail[] = fails.map((f) => {
    const custom = /[\u0600-\u06FF]/.test(f.raw); // the DTO wrote its own Arabic message: keep it (the catalog translates it for English clients)
    return { prop: f.prop, ar: custom ? f.raw : describe(f, 'ar'), en: custom ? null : describe(f, 'en') };
  });
  const res = new BadRequestException(list.length ? list.map((x) => x.ar) : ['البيانات المرسلة غير صالحة']);
  (res as any).validationFails = list;
  return res;
}
