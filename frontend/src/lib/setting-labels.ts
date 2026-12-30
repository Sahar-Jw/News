/** Arabic names for the Settings table (category + key). English keeps the raw key; unknown keys fall back to it. */
const CATEGORY_AR: Record<string, string> = {
  branding: 'الهوية',
  mail: 'البريد الإلكتروني (اسم المرسِل والردود)',
  contact: 'التواصل',
  social: 'وسائل التواصل الاجتماعي',
  hero: 'الشريط الرئيسي',
  about: 'شريط «عن الموقع» (الصفحة الرئيسية)',
  chairman: 'بطاقة كلمة رئيس الغرفة (بجانب شريط «عن الموقع»)',
  sections_home: 'أقسام الصفحة الرئيسية',
  appearance: 'المظهر',
  labels: 'النصوص',
  pages: 'الصفحات',
  appointments: 'المواعيد',
  shortcuts: 'الاختصارات السريعة',
  one_stop: 'مركز خدمة التجار',
  training: 'مركز التدريب',
  promo: 'DCC EXPO',
  media: 'المركز الإعلامي',
  uploads: 'حدود رفع الملفات',
  expo: 'DCC EXPO (المعرض)',
  women: 'لجنة سيدات الأعمال',
  incubator: 'حاضنة الأعمال',
  footer: 'التذييل (Footer)',
  medical: 'المركز الطبي',
};

const BASE_AR: Record<string, string> = {
  footer_back_label: 'نص رابط العودة إلى موقع الغرفة',
  footer_website_label: 'نص رابط الموقع في التذييل',
  kit_about: 'الملف الإعلامي (Media Kit) — نبذة عن الغرفة',
  kit_identity: 'الملف الإعلامي (Media Kit) — الهوية البصرية',
  contact_email: 'البريد الإلكتروني للتواصل',
  contact_phone: 'رقم الهاتف للتواصل',
  schedule: 'جدول أوقات الدوام والعطل',
  breaking_visible: 'إظهار شريط الأخبار العاجلة',
  // footer
  contact_title: 'عنوان قسم التواصل',
  social_title: 'عنوان منصات التواصل',
  tagline: 'السطر السفلي (الشعار)',
  rights: 'سطر الحقوق',
  company_summary: 'ملخص عن الشركة (يظهر تحت الشعار في التذييل)',
  // branding
  site_name: 'اسم الموقع',
  site_description: 'وصف الموقع',
  meta_title: 'عنوان الموقع في المتصفح (SEO)',
  logo: 'الشعار',
  favicon: 'أيقونة الموقع',
  company_name: 'اسم الشركة',
  founded_date: 'تاريخ التأسيس',
  // contact
  title: 'عنوان صفحة التواصل',
  subtitle: 'الوصف أسفل عنوان التواصل',
  show_form: 'إظهار نموذج إرسال الرسائل',
  phone: 'الهاتف',
  mobile: 'الجوال',
  fax: 'الفاكس',
  website_url: 'الموقع الإلكتروني',
  email: 'البريد الإلكتروني',
  address: 'العنوان',
  working_hours: 'ساعات العمل',
  officer_email: 'بريد مسؤول التدريب (يصله إشعار عند كل تسجيل)',
  news_topic: 'وسم أخبار المركز (تظهر الأخبار التي تحمل هذا الوسم)',
  hours: 'أوقات الاستقبال (من … إلى …)',
  days: 'أيام الدوام',
  notice: 'تنبيه عطلة أو تعديل مؤقت',
  notice_from: 'بداية التنبيه (YYYY-MM-DD، اتركه فارغاً ليظهر دائماً)',
  notice_to: 'نهاية التنبيه (YYYY-MM-DD)',
  map_url: 'رابط الخريطة',
  // social
  facebook_url: 'فيسبوك',
  x_url: 'إكس (تويتر)',
  instagram_url: 'إنستغرام',
  linkedin_url: 'لينكدإن',
  youtube_url: 'يوتيوب',
  whatsapp_url: 'واتساب',
  telegram_url: 'تيليغرام',
  // appearance
  primary_color: 'اللون الأساسي',
  secondary_color: 'اللون الثانوي',
  accent_color: 'لون التمييز',
  header_background: 'خلفية الهيدر',
  footer_background: 'خلفية الفوتر',
  breaking_bg_color: 'لون خلفية شريط الأخبار العاجلة (الشريط المتحرك)',
  breaking_label_bg_color: 'لون خلفية كلمة «عاجل» (بداية الشريط)',
  default_service_icon: 'أيقونة الخدمة الافتراضية',
  default_person_image: 'صورة الشخص الافتراضية',
  // labels
  read_more: 'نص «اقرأ المزيد»',
  breaking: 'نص «عاجل»',
  // upload limits
  image_max_mb: 'أكبر حجم للصورة الواحدة (ميغابايت)',
  pdf_max_mb: 'أكبر حجم لملف PDF الواحد (ميغابايت)',
  max_images: 'أقصى عدد صور في السجل الواحد',
  max_pdfs: 'أقصى عدد ملفات PDF في السجل الواحد',
  // media center
  kit_enabled: 'اعتماد Media Kit (يظهر للزوار عند التفعيل)',
  kit_logo: 'Media Kit: شعار الغرفة (يُستعمل شعار الموقع إن تُرك فارغاً)',
  kit_logo_alt: 'Media Kit: نسخة بديلة من الشعار (فاتحة / أحادية)',
  kit_identity_file: 'Media Kit: ملف دليل الهوية البصرية (PDF)',
  kit_identity_ar: 'Media Kit: وصف الهوية البصرية (عربي)',
  kit_identity_en: 'Media Kit: وصف الهوية البصرية (إنجليزي)',
  kit_about_ar: 'Media Kit: معلومات تعريفية بالغرفة (عربي)',
  kit_about_en: 'Media Kit: معلومات تعريفية بالغرفة (إنجليزي)',
  kit_hq_album: 'Media Kit: رقم ألبوم صور مقر الغرفة (من قسم الألبومات)',
  // pages
  privacy: 'سياسة الخصوصية',
  terms: 'الشروط والأحكام',
};

const HOME_SECTION_AR: Record<string, string> = {
  breaking: 'شريط الأخبار العاجلة', merchant: 'مركز خدمة التجار', expo: 'بانر DCC EXPO', ads: 'الإعلانات (وسط الصفحة)',
  hero: 'الرئيسية',
  about: 'عن الموقع',
  subscribe: 'الاشتراك في النشرة',
  medical: 'المركز الطبي',
  featured: 'الأخبار المميزة',
  news: 'آخر الأخبار',
  team: 'فريقنا',
  services: 'خدماتنا',
  testimonials: 'آراء العملاء',
  partners: 'شركاؤنا',
  experts: 'خبراؤنا',
  statistics: 'إحصائياتنا',
  company: 'الشركات الشريكة',
  contact: 'تواصل معنا',
  shortcuts: 'اختصارات سريعة',
  agenda: 'أجندة الغرفة',
  women: 'لجنة سيدات الأعمال',
  gallery: 'معرض الصور',
};

/** labels of the "expo" settings category (the generic names such as logo / email would be too vague here) */
const EXPO_AR: Record<string, string> = {
  name: 'اسم المعرض', tagline: 'الشعار النصي (العنوان الرئيسي)', about: 'عن المعرض', why: 'لماذا تشارك؟',
  start_date: 'تاريخ البداية (YYYY-MM-DD)', end_date: 'تاريخ النهاية (YYYY-MM-DD)', venue: 'مكان المعرض', hero_image: 'صورة الواجهة', logo: 'شعار المعرض',
  primary_color: 'اللون الأساسي', accent_color: 'اللون الذهبي (التمييز)', header_color: 'لون شريط التنقل', footer_color: 'لون التذييل', background_color: 'لون خلفية الصفحة', text_color: 'لون النص', floor_plan: 'مخطط المعرض أو معلومات المكان', footer_text: 'ملخص عن اللجنة (يظهر تحت الشعار في التذييل)',
  page_links: 'روابط قائمة المعرض وتذييله',
  news_topic: 'وسم أخبار المعرض', register_open: 'التسجيل مفتوح (عارضون وزوار)',
};

const ONE_STOP_AR: Record<string, string> = {
  contact_phone: 'هاتف مركز خدمة التجار', contact_email: 'بريد مركز خدمة التجار', contact_address: 'عنوان مركز خدمة التجار', contact_map_url: 'رابط موقع مركز خدمة التجار على الخريطة',
  fees_note: 'ملاحظة تحت جدول الرسوم', eservices: 'نص قسم «الخدمات الإلكترونية (قريباً)»',
  contact_quad_phone: 'رقم الغرفة الرباعي',
};

/** the slider of the Merchant Service Center on the home page (one_stop.slider_*) */
const SLIDER_AR: Record<string, string> = {
  visible: 'إظهار السلايدر في الصفحة الرئيسية', autoplay: 'تقليب الشرائح تلقائياً', interval_seconds: 'مدة بقاء الشريحة (ثوانٍ، من 3 إلى 60)', show_services: 'إظهار شريحة لكل خدمة بعد شريحة التعريف',
  intro_visible: 'شريحة التعريف — إظهار الشريحة', intro_badge: 'شريحة التعريف — الشارة الصغيرة', intro_title: 'شريحة التعريف — العنوان', intro_text: 'شريحة التعريف — النص', intro_button: 'شريحة التعريف — نص الزر',
  intro_image: 'شريحة التعريف — صورة (اختيارية، بدل الأيقونة)',
};
const SLIDER_EN: Record<string, string> = {
  visible: 'Slider — show on the home page', autoplay: 'Slider — turn slides automatically', interval_seconds: 'Slider — seconds per slide (3 to 60)', show_services: 'Slider — one slide per service after the introduction',
  intro_visible: 'Introduction slide — show', intro_badge: 'Introduction slide — small badge', intro_title: 'Introduction slide — title', intro_text: 'Introduction slide — text', intro_button: 'Introduction slide — button text',
  intro_image: 'Introduction slide — picture (optional, replaces the icon)',
};
const SLIDE_PART_AR2: Record<string, string> = { title: 'العنوان', text: 'النص', image: 'الصورة (اختيارية)', link: 'رابط الزر (مسار داخل الموقع يبدأ بـ / أو رابط كامل)', button: 'نص الزر' };
const SLIDE_PART_EN2: Record<string, string> = { title: 'title', text: 'text', image: 'picture (optional)', link: 'button link (a path inside the site starting with / or a full link)', button: 'button text' };

const WOMEN_AR: Record<string, string> = {
  name: 'اسم الصفحة', tagline: 'الشعار النصي', logo: 'شعار اللجنة', primary_color: 'اللون الأساسي', accent_color: 'لون التمييز',
  header_color: 'لون شريط التنقل', footer_color: 'لون التذييل', background_color: 'لون خلفية الصفحة', text_color: 'لون النص',
  footer_text: 'نص التذييل', rights: 'سطر الحقوق في أسفل التذييل', page_links: 'روابط قائمة اللجنة وتذييلها',
  vision: 'رؤية اللجنة', mission: 'رسالة اللجنة', goals: 'أهداف اللجنة', structure: 'الهيكلية التنظيمية والصفات',
  news_category: 'التصنيف الرئيسي لأخبار سيدات الأعمال', contact_phone: 'هاتف اللجنة', contact_email: 'بريد اللجنة',
  contact_website: 'موقع اللجنة', social_facebook_url: 'فيسبوك اللجنة', social_x_url: 'إكس اللجنة',
  social_instagram_url: 'إنستغرام اللجنة', social_linkedin_url: 'لينكدإن اللجنة', social_youtube_url: 'يوتيوب اللجنة',
  social_whatsapp_url: 'واتساب اللجنة', social_telegram_url: 'تيليغرام اللجنة',
  chair_visible: 'بطاقة كلمة رئيسة اللجنة — إظهار البطاقة بجانب الصورة الرئيسية', chair_image: 'بطاقة كلمة رئيسة اللجنة — الصورة',
  chair_title: 'بطاقة كلمة رئيسة اللجنة — العنوان', chair_description: 'بطاقة كلمة رئيسة اللجنة — الوصف القصير على البطاقة',
  chair_word: 'كلمة رئيسة اللجنة — النص الكامل (يظهر عند فتح البطاقة)',
};

/** labels of the "incubator" settings category */
const INCUBATOR_AR: Record<string, string> = {
  about: 'عن الحاضنة', vision: 'الرؤية', goals: 'الأهداف', how: 'آلية العمل', purpose: 'غرض المشاريع المحتضنة', entrepreneurs: 'رواد الأعمال (من تخدمهم الحاضنة)', opportunities: 'الفرص المتاحة والحالية',
  news_topic: 'وسم أخبار الحاضنة', officer_email: 'بريد مسؤول الحاضنة (يصله إشعار عند كل مشروع)', apply_open: 'استقبال المشاريع مفتوح (زر «قدّم مشروعك»)',
};

/** labels of the "medical" settings category (the home slider of the medical center) */
const MEDICAL_AR: Record<string, string> = {
  name: 'اسم المركز', about: 'وصف المركز (يظهر في بطاقة الصفحة الرئيسية وصفحة المركز)', services: 'خدمات المركز (خدمة في كل سطر)', logo: 'شعار المركز', slider_image: 'صورة سلايدر المركز الطبي',
  hours_winter: 'دوام الشتاء', hours_summer: 'دوام الصيف',
  phones: 'أرقام التواصل (رقم في كل سطر)', facebook_url: 'رابط صفحة فيسبوك (اتركه فارغاً لإخفاء الزر)',
  autoplay: 'تقليب الشرائح تلقائياً', interval_seconds: 'مدة بقاء الشريحة (ثوانٍ، من 3 إلى 60)',
  doctors_per_slide: 'عدد الأطباء في كل شريحة (من 1 إلى 12)', show_doctors: 'إظهار شرائح الأطباء وأوقات دوامهم',
  doctors: 'الأطباء والأقسام',
};

const MEDICAL_EN: Record<string, string> = {
  name: 'Center name', about: 'Description', services: 'Services', logo: 'Logo', slider_image: 'Slider picture',
  hours_winter: 'Winter hours', hours_summer: 'Summer hours', phones: 'Phone numbers', facebook_url: 'Facebook page link',
  autoplay: 'Turn slides automatically', interval_seconds: 'Seconds per slide (3 to 60)', doctors_per_slide: 'Doctors per slide (1 to 12)', show_doctors: 'Show the doctor slides',
  medical_title: 'Section title', medical_subtitle: 'Text under the title',
};

const HOME_SECTION_EN: Record<string, string> = {
  breaking: 'Breaking news ticker', merchant: 'Merchant Service Center', expo: 'DCC EXPO banner', ads: 'Ads (in the page)',
  hero: 'Hero slider', about: 'About us', subscribe: 'Newsletter subscription', medical: 'Medical center', featured: 'Featured news', news: 'Latest news', team: 'Our team',
  services: 'Our services', testimonials: 'Testimonials', partners: 'Our partners', experts: 'Our experts', statistics: 'Our statistics', company: 'Partner companies',
  contact: 'Contact us', shortcuts: 'Quick links', agenda: 'Chamber agenda', women: 'Women Business Committee', gallery: 'Photo & video gallery',
};
/** the name of a home-page section (for the blocks of the Home settings) */
export const homeSectionLabel = (code: string, lang: string) => (lang === 'ar' ? HOME_SECTION_AR[code] : HOME_SECTION_EN[code]) ?? code;

const SECTION_PART_AR: Record<string, string> = { title: 'العنوان', order: 'الترتيب', visible: 'الظهور', eyebrow: 'النص الصغير أعلى العنوان', subtitle: 'الوصف (تحت العنوان)' };
const MAIL_PAGE_AR: Record<string, string> = { system: 'رسائل النظام (استعادة كلمة المرور)', newsletter: 'النشرة البريدية', membership: 'الانتساب', get2trade: 'غيت تو تريد', training: 'مركز التدريب', incubator: 'حاضنة الأعمال', expo: 'DCC EXPO' };
const SLIDE_PART_AR: Record<string, string> = { image: 'صورة', title: 'عنوان', description: 'وصف', link: 'رابط الزر في', button: 'نص الزر في' };

/** English name of a setting that has no hand-written one: "booth_map_ar" -> "Booth map (Arabic)" instead of the raw database key */
const ACRONYMS: Record<string, string> = { url: 'URL', pdf: 'PDF', expo: 'EXPO', dcc: 'DCC', faq: 'FAQ', mb: 'MB', seo: 'SEO' };
export function readableKey(key: string): string {
  const m = /^(.*)_(ar|en)$/.exec(key);
  const words = (m ? m[1] : key).split(/[_-]+/).filter(Boolean).map((w) => ACRONYMS[w] ?? w).join(' ');
  return words.replace(/^./, (c) => c.toUpperCase()) + (m ? (m[2] === 'ar' ? ' (Arabic)' : ' (English)') : '');
}

export const categoryLabel = (category: string, lang: string) => (lang === 'ar' ? CATEGORY_AR[category] ?? category : readableKey(category));

const STATUS_AR: Record<string, string> = { scheduled: 'مجدول', confirmed: 'مؤكد', completed: 'مكتمل', cancelled: 'ملغي' };
const STATUS_PART_AR: Record<string, string> = { ar: 'الاسم بالعربية', en: 'الاسم بالإنجليزية', color: 'اللون' };

/** English names of the new Merchant Service Center settings (the other keys keep their raw name in English) */
function oneStopEn(key: string): string | null {
  if (key === 'contact_quad_phone') return 'Chamber four-digit number';
  const m = /^slider_(.+?)(?:_(ar|en))?$/.exec(key);
  if (!m) return null;
  const suf = m[2] ? (m[2] === 'ar' ? ' (Arabic)' : ' (English)') : '';
  const sl = /^slide(\d+)_(title|text|image|link|button)$/.exec(m[1]);
  if (sl) return `Slide ${sl[1]} — ${SLIDE_PART_EN2[sl[2]]}${suf}`;
  return SLIDER_EN[m[1]] ? `${SLIDER_EN[m[1]]}${suf}` : null;
}

export function keyLabel(category: string, key: string, lang: string): string {
  if (lang !== 'ar') {
    const part = category === 'sections_home' ? /^(.+)_(title|eyebrow|subtitle)(?:_(ar|en))?$/.exec(key) : null;
    if (part) return `${HOME_SECTION_EN[part[1]] ?? part[1]} — ${{ title: 'Title', eyebrow: 'Small label above the title (span)', subtitle: 'Description' }[part[2] as 'title' | 'eyebrow' | 'subtitle']}${part[3] ? (part[3] === 'ar' ? ' (Arabic)' : ' (English)') : ''}`;
    if (category === 'one_stop') return oneStopEn(key) || readableKey(key);
    if (category === 'medical' || (category === 'sections_home' && key.startsWith('medical_'))) return MEDICAL_EN[key] ?? MEDICAL_EN[key.replace(/_(ar|en)$/, '')] ?? readableKey(key);
    return readableKey(key);
  }
  if (category === 'appointments') {
    const st = /^status_(.+)_(ar|en|color)$/.exec(key); // date statuses: status_<code>_ar / _en / _color
    if (st) return `حالة الموعد «${STATUS_AR[st[1]] ?? st[1]}» — ${STATUS_PART_AR[st[2]]}`;
  }
  const m = /^(.*)_(ar|en)$/.exec(key);
  const base = m ? m[1] : key;
  const suffix = m ? (m[2] === 'ar' ? ' (عربي)' : ' (إنجليزي)') : '';
  if (category === 'hero') {
    const s = /^slide(\d+)_(image|title|description|link|button)$/.exec(base);
    if (s) return `${SLIDE_PART_AR[s[2]]} الشريحة ${s[1]}${suffix}`;
  }
  if (category === 'mail') {
    const m = /^(.*)_(name|reply_to)$/.exec(key);
    if (m && MAIL_PAGE_AR[m[1]]) return `${MAIL_PAGE_AR[m[1]]} — ${m[2] === 'name' ? 'اسم المرسِل الظاهر (اتركه فارغاً لاسم حساب البريد)' : 'بريد استقبال الردود (اتركه فارغاً ليرد على حساب البريد)'}`;
  }
  if (category === 'incubator' && INCUBATOR_AR[base]) return `${INCUBATOR_AR[base]}${suffix}`;
  if (category === 'medical' && MEDICAL_AR[base]) return `${MEDICAL_AR[base]}${suffix}`;
  if (category === 'expo' && EXPO_AR[base]) return `${EXPO_AR[base]}${suffix}`;
  if (category === 'one_stop' && base.startsWith('slider_')) {
    const part = base.slice(7);
    const sl = /^slide(\d+)_(title|text|image|link|button)$/.exec(part);
    if (sl) return `الشريحة ${sl[1]} — ${SLIDE_PART_AR2[sl[2]]}${suffix}`;
    if (SLIDER_AR[part]) return `${SLIDER_AR[part]}${suffix}`;
  }
  if (category === 'one_stop' && ONE_STOP_AR[base]) return `${ONE_STOP_AR[base]}${suffix}`;
  if (category === 'women' && WOMEN_AR[base]) return `${WOMEN_AR[base]}${suffix}`;
  if (category === 'about') {
    const s = /^slide(\d+)_(title|text|image)$/.exec(base);
    if (s) return `الشريحة ${s[1]} — ${s[2] === 'title' ? 'العنوان' : s[2] === 'text' ? 'النص' : 'الصورة (اختيارية، تظهر بجانب النص كاملة بلا قص)'}${suffix}`;
    if (key === 'visible') return 'شريط «عن الموقع» — إظهار الشريط';
    if (key === 'autoplay') return 'شريط «عن الموقع» — تقليب الشرائح تلقائياً';
    if (key === 'interval_seconds') return 'شريط «عن الموقع» — مدة بقاء الشريحة (ثوانٍ، من 3 إلى 60)';
  }
  if (category === 'chairman') {
    const p = /^(title|description|word)_(ar|en)$/.exec(key);
    if (p) return `كلمة رئيس الغرفة — ${p[1] === 'title' ? 'العنوان' : p[1] === 'word' ? 'النص الكامل (يظهر عند فتح البطاقة)' : 'الوصف القصير على البطاقة'}${p[2] === 'ar' ? ' (عربي)' : ' (إنجليزي)'}`;
    if (key === 'image') return 'كلمة رئيس الغرفة — الصورة';
    if (key === 'visible') return 'كلمة رئيس الغرفة — إظهار البطاقة بجانب شريط «عن الموقع»';
  }
  if (category === 'promo') {
    const p = /^(title|text|button)_(ar|en)$/.exec(key);
    if (p) return `بانر DCC EXPO — ${{ title: 'العنوان', text: 'النص', button: 'نص الزر' }[p[1] as 'title' | 'text' | 'button']}${suffix}`;
    if (base === 'link') return 'بانر DCC EXPO — رابط الزر (مسار داخل الموقع يبدأ بـ / أو رابط كامل)';
    if (base === 'image') return 'بانر DCC EXPO — الصورة (اختياري)';
    if (key === 'visible') return 'بانر DCC EXPO — إظهار البانر  في الصفحة الرئيسية';
  }
  if (category === 'shortcuts') {
    const s = /^item(\d+)_(title|link)$/.exec(base);
    if (s) return `الاختصار ${s[1]} — ${s[2] === 'title' ? 'العنوان' : 'الرابط (مسار داخل الموقع يبدأ بـ / أو رابط كامل)'}${suffix}`;
  }
  if (category === 'sections_home') {
    const s = /^(.+)_(title|order|visible|eyebrow|subtitle)$/.exec(base);
    if (s && HOME_SECTION_AR[s[1]]) return `${HOME_SECTION_AR[s[1]]} — ${SECTION_PART_AR[s[2]]}${suffix}`;
  }
  return BASE_AR[base] ? `${BASE_AR[base]}${suffix}` : key;
}
