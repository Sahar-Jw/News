/** Dashboard grouping of the Settings page: each group is one part (page) of the site; a category not listed falls into "other". */
export type GroupId = 'home' | 'identity' | 'expo' | 'women' | 'training' | 'incubator' | 'services' | 'medical' | 'media' | 'pages' | 'uploads' | 'other';

export interface SettingGroup { id: GroupId; ar: string; en: string; hintAr: string; hintEn: string; icon: string; color: string; categories: string[] }

export interface HubGroup { id: string; ar: string; en: string; keys: string[] }

/** Balanced navigation groups for the Settings overview grid and sidebar. */
export const HUB_GROUPS: HubGroup[] = [
  { id: 'site', ar: 'الموقع والواجهة الرئيسية', en: 'Site & Home', keys: ['home', 'identity'] },
  { id: 'centers', ar: 'الخدمات والمراكز واللجان', en: 'Services, Centers & Committees', keys: ['services', 'membership', 'training', 'incubator', 'get2trade', 'medical', 'expo', 'women'] },
  { id: 'media', ar: 'الإعلام والفعاليات والوثائق', en: 'Media, Events & Archive', keys: ['media', 'gallery', 'occasions', 'agenda', 'documents', 'library'] },
  { id: 'governance', ar: 'المجلس واللجان والصفحات', en: 'Board, Committees & Pages', keys: ['board', 'committees', 'about', 'faq', 'privacy', 'terms'] },
  { id: 'system', ar: 'التواصل والنظام', en: 'Outreach & System', keys: ['subscribers', 'ads', 'forms', 'backups'] },
];

export const SETTING_GROUPS: SettingGroup[] = [
  { id: 'home', ar: 'الصفحة الرئيسية', en: 'Home page', hintAr: 'الشريط الرئيسي، شريط «عن الموقع»، بطاقة كلمة رئيس الغرفة، ترتيب الأقسام، الاختصارات وبانر DCC EXPO', hintEn: 'Hero slider, About slider, chairman’s word card, section order, shortcuts and DCC EXPO banner ', icon: '⌂', color: '#0f6b4a', categories: ['hero', 'about', 'chairman', 'sections_home', 'shortcuts', 'promo'] },
  { id: 'identity', ar: 'الهوية والتواصل', en: 'Identity & contact', hintAr: 'الشعار، الألوان، بيانات التواصل، التذييل ووسائل التواصل', hintEn: 'Logo, colours, contact details, footer and social links', icon: '✦', color: '#b8892b', categories: ['branding', 'appearance', 'contact', 'mail', 'social', 'footer', 'labels'] },
  { id: 'expo', ar: 'DCC EXPO (المعرض)', en: 'DCC EXPO', hintAr: 'معلومات المعرض وألوانه وبيانات التواصل', hintEn: 'Expo info, colours and contact', icon: '◈', color: '#4b1d7a', categories: ['expo'] },
  { id: 'women', ar: 'لجنة سيدات الأعمال', en: 'Women Business Committee', hintAr: 'شعار الصفحة وألوانها ونصوصها', hintEn: 'Page logo, colours and identity', icon: '✿', color: '#8b3d63', categories: ['women'] },
  { id: 'training', ar: 'مركز التدريب', en: 'Training centre', hintAr: 'نصوص وإعدادات صفحة التدريب', hintEn: 'Training page texts and options', icon: '✎', color: '#2563eb', categories: ['training'] },
  { id: 'incubator', ar: 'حاضنة الأعمال', en: 'Business incubator', hintAr: 'نصوص صفحة الحاضنة وإعداداتها', hintEn: 'Incubator page texts and options', icon: '❖', color: '#c7878d', categories: ['incubator'] },
  { id: 'services', ar: 'الخدمات والمواعيد', en: 'Services & appointments', hintAr: 'مركز خدمة التجار وحالات المواعيد', hintEn: 'Merchant Service Center and appointment statuses', icon: '☰', color: '#0e7490', categories: ['one_stop', 'appointments'] },
  { id: 'medical', ar: 'المركز الطبي', en: 'Medical center', hintAr: 'صفحة المركز الطبي وبطاقته في الصفحة الرئيسية: الاسم والشعار والخدمات والأطباء', hintEn: 'The medical center page and its home card: name, logo, services and doctors', icon: '✚', color: '#dc2626', categories: ['medical'] },
  { id: 'media', ar: 'المركز الإعلامي', en: 'Media centre', hintAr: 'تبويبات المركز الإعلامي وفئات الأخبار', hintEn: 'Media centre tabs and news categories', icon: '✉', color: '#be123c', categories: ['media'] },
  { id: 'pages', ar: 'الصفحات الثابتة', en: 'Static pages', hintAr: 'نصوص الصفحات الثابتة', hintEn: 'Static page texts', icon: '▤', color: '#475569', categories: ['pages'] },
  { id: 'uploads', ar: 'حدود رفع الملفات', en: 'Upload limits', hintAr: 'حجم الصور وملفات PDF وعددها', hintEn: 'Size and number of pictures and PDF files', icon: '⇪', color: '#0f766e', categories: ['uploads'] },
  { id: 'other', ar: 'إعدادات أخرى', en: 'Other settings', hintAr: 'إعدادات غير مصنّفة', hintEn: 'Uncategorised settings', icon: '⋯', color: '#64748b', categories: [] },
];

export const groupOf = (category: string): GroupId => SETTING_GROUPS.find((g) => g.categories.includes(category))?.id ?? 'other';

/**
 * The Home page has many settings, so its Settings entry is split into tabs - one per part of the page - and everything that belongs to a
 * part sits in ONE tab (the hero slider's slides, its title and its buttons are all in "hero"; the sections' titles and their order are in "sections").
 */
export type HomeTabId = 'hero' | 'about' | 'chairman' | 'shortcuts' | 'merchant' | 'medical' | 'banner' | 'sections';

/** the tab of the Home settings a setting belongs to (null = not a home-page setting) */
export const homeTabOf = (category: string, key: string): HomeTabId | null => {
  if (category === 'hero') return 'hero';
  if (category === 'about') return 'about'; // the About slider under the hero (3/4 of the row)
  if (category === 'chairman') return 'chairman'; // the card next to the About slider (1/4 of the row)
  if (category === 'promo') return 'banner';
  if (category === 'one_stop' && key.startsWith('slider_')) return 'merchant';
  if (category === 'medical') return 'medical';
  if (category === 'shortcuts') return 'shortcuts';
  if (category === 'sections_home') {
    if (key.startsWith('hero_')) return 'hero'; // the title of the hero section belongs with the slider
    if (key.startsWith('shortcuts_')) return 'shortcuts'; // and the texts of the quick-links section with the quick links
    if (/^medical_(title|subtitle)_/.test(key)) return 'medical';
    return 'sections';
  }
  return null;
};

/** "news_title_ar" -> "news" (the home section a sections_home key belongs to) */
export const sectionCodeOf = (key: string) => /^(.+?)_(title|order|visible|eyebrow|subtitle)(?:_(?:ar|en))?$/.exec(key)?.[1] ?? key;
