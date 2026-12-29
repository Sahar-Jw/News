import { groupOf, homeTabOf, sectionCodeOf } from '@/lib/setting-groups';
import { categoryLabel, homeSectionLabel, keyLabel } from '@/lib/setting-labels';

export interface SettingRow {
  id: number;
  category: string;
  key: string;
  valueType: string;
  value: unknown;
  fileUrl?: string | null;
}

export type StructuredTabKey =
  | 'identity.branding'
  | 'identity.contact'
  | 'identity.mail'
  | 'identity.uploads'
  | 'home.hero'
  | 'home.about'
  | 'home.chairman'
  | 'home.shortcuts'
  | 'home.merchant'
  | 'home.medical'
  | 'home.banner'
  | 'home.sections'
  | 'women.chair'
  | 'women.texts'
  | 'women.settings'
  | 'medical.info'
  | 'services.settings'
  | 'services.statuses'
  | 'training.settings'
  | 'incubator.settings'
  | 'media.kit';

export type FieldItem =
  | { kind: 'pair'; baseKey: string; labelAr: string; labelEn: string; ar: SettingRow; en: SettingRow }
  | { kind: 'single'; baseKey: string; labelAr: string; labelEn: string; row: SettingRow };

export interface SectionCardSpec {
  id: string;
  titleAr: string;
  titleEn: string;
  hintAr?: string;
  hintEn?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  previewImageRow?: SettingRow;
  previewTitleRows?: { ar?: SettingRow; en?: SettingRow };
  items: FieldItem[];
}

/** Allowed numeric bounds (min, max) for upload limit settings matching backend validation. */
export const UPLOAD_BOUNDS: Record<string, { min: number; max: number; unitAr: string; unitEn: string }> = {
  image_max_mb: { min: 1, max: 25, unitAr: 'MB (1–25)', unitEn: 'MB (1–25)' },
  pdf_max_mb: { min: 1, max: 100, unitAr: 'MB (1–100)', unitEn: 'MB (1–100)' },
  max_images: { min: 1, max: 200, unitAr: 'صورة (1–200)', unitEn: 'images (1–200)' },
  max_pdfs: { min: 1, max: 50, unitAr: 'ملف (1–50)', unitEn: 'files (1–50)' },
};

const HIDDEN_CATEGORIES = new Set(['labels', 'footer', 'pages', 'shortcuts', 'member_roles', 'hero_buttons', 'breaking_visible']);

const HIDDEN_KEYS_BY_CATEGORY: Record<string, Set<string>> = {
  branding: new Set(['company_name_ar', 'company_name_en', 'founded_date']),
  appearance: new Set(['footer_background', 'default_service_icon', 'default_person_image']),
  // the hero's title and description belong to each slide; the ticker and the ads have a title only
  sections_home: new Set([
    'hero_title_ar', 'hero_title_en', 'hero_subtitle_ar', 'hero_subtitle_en',
    ...['breaking', 'ads'].flatMap((c) => ['eyebrow_ar', 'eyebrow_en', 'subtitle_ar', 'subtitle_en'].map((k) => `${c}_${k}`)),
  ]),
  one_stop: new Set(['hours_ar', 'hours_en', 'days_ar', 'days_en', 'schedule']),
  medical: new Set(['doctors']),
  women: new Set([
    'page_links', 'hero_image', 'hero_slides', 'women_membership', 'statistics', 'membership',
    'footer_text', 'footer_text_ar', 'footer_text_en', 'rights', 'rights_ar', 'rights_en', 'footer_color',
  ]),
};

/** Rows edited by the section-ordering & visibility editor (`HomeOrderEditor`). */
export function isOrderSetting(category: string, key: string): boolean {
  if (category === 'breaking_visible' || (category === 'general' && key === 'breaking_visible')) return true;
  if (category === 'sections_home' && /_(order|visible)$/.test(key)) return true;
  if ((category === 'about' || category === 'chairman' || category === 'promo') && key === 'visible') return true;
  return category === 'one_stop' && key === 'slider_visible';
}

/** Obsolete, unused, or canonically-edited-elsewhere settings excluded from all inline forms. */
export function isHiddenSetting(category: string, key: string): boolean {
  if (HIDDEN_CATEGORIES.has(category)) return true;
  if (HIDDEN_KEYS_BY_CATEGORY[category]?.has(key)) return true;
  if (category === 'media' && !key.startsWith('kit_')) return true;
  if (category === 'women' && /^hero_slide\d+_/.test(key)) return true;
  return false;
}

const cleanPairLabel = (s: string) => s.replace(/\s*[\(\[（](?:العربية|عربي|Arabic|الإنجليزية|إنجليزي|English|AR|EN)[\)\]）]\s*$/i, '').trim();

function fieldRank(key: string): number {
  const k = key.replace(/_(ar|en)$/, '');
  if (/(enabled|apply_open|visible|autoplay|show_services)$/.test(k)) return 1;
  if (/interval$/.test(k)) return 2;
  if (/(^|_)(image|photo|logo|favicon|file)$/.test(k) || k === 'kit_identity_file') return 5;
  if (/(^|_)(eyebrow|badge)$/.test(k)) return 10;
  if (/(^|_)(title|name)$/.test(k)) return 15;
  if (/(^|_)(subtitle|position|role)$/.test(k)) return 20;
  if (/(desc|description|word|intro|summary|about|vision|mission|goals|structure|how|purpose|entrepreneurs|opportunities|text|services|notes)/.test(k)) return 25;
  if (/(btn|button)$/.test(k)) return 30;
  if (/(^|_)link$/.test(k)) return 35;
  if (/(^|_)(from|to|date)$/.test(k)) return 40;
  return 50;
}

/** Pairs adjacent `_ar` and `_en` rows sharing the same prefix so Arabic and English inputs appear side by side. */
export function pairRows(rows: SettingRow[]): FieldItem[] {
  const ordered = [...rows].sort((a, b) => fieldRank(a.key) - fieldRank(b.key) || a.id - b.id);
  const byKey = new Map(ordered.map((r) => [`${r.category}:${r.key}`, r]));
  const used = new Set<number>();
  const out: FieldItem[] = [];

  for (const r of ordered) {
    if (used.has(r.id)) continue;
    const baseKey = r.key.replace(/_(ar|en)$/, '');
    if (r.key.endsWith('_ar') || r.key.endsWith('_en')) {
      const arRow = byKey.get(`${r.category}:${baseKey}_ar`);
      const enRow = byKey.get(`${r.category}:${baseKey}_en`);
      if (arRow && enRow) {
        used.add(arRow.id);
        used.add(enRow.id);
        out.push({
          kind: 'pair',
          baseKey,
          labelAr: cleanPairLabel(keyLabel(r.category, arRow.key, 'ar')),
          labelEn: cleanPairLabel(keyLabel(r.category, enRow.key, 'en')),
          ar: arRow,
          en: enRow,
        });
        continue;
      }
    }
    used.add(r.id);
    out.push({
      kind: 'single',
      baseKey,
      labelAr: keyLabel(r.category, r.key, 'ar'),
      labelEn: keyLabel(r.category, r.key, 'en'),
      row: r,
    });
  }
  return out;
}

function slideNumberOf(key: string): number | null {
  const m = /^(?:slider_)?slide(\d+)_/.exec(key);
  return m ? Number(m[1]) : null;
}

function buildSlideCards(rows: SettingRow[], titlePrefixAr: string, titlePrefixEn: string): SectionCardSpec[] {
  const map = new Map<number, SettingRow[]>();
  for (const r of rows) {
    const n = slideNumberOf(r.key);
    if (n === null) continue;
    const list = map.get(n) ?? [];
    list.push(r);
    map.set(n, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([n, list]) => {
      const imageRow = list.find((r) => r.valueType === 'file' || /_image$/.test(r.key));
      const titleArRow = list.find((r) => /_title_ar$/.test(r.key));
      const titleEnRow = list.find((r) => /_title_en$/.test(r.key));
      return {
        id: `slide-${n}`,
        titleAr: `${titlePrefixAr} ${n}`,
        titleEn: `${titlePrefixEn} ${n}`,
        collapsible: true,
        defaultOpen: n === 1,
        previewImageRow: imageRow,
        previewTitleRows: { ar: titleArRow, en: titleEnRow },
        items: pairRows(list),
      };
    });
}

const MAIL_CHANNELS: Record<string, { ar: string; en: string }> = {
  system: { ar: 'رسائل النظام العامة', en: 'System notifications' },
  newsletter: { ar: 'النشرة البريدية', en: 'Newsletter' },
  membership: { ar: 'الانتساب', en: 'Membership' },
  get2trade: { ar: 'Get2Trade', en: 'Get2Trade' },
  training: { ar: 'مركز التدريب', en: 'Training centre' },
  incubator: { ar: 'حاضنة الأعمال', en: 'Business incubator' },
  expo: { ar: 'DCC EXPO', en: 'DCC EXPO' },
  forms: { ar: 'النماذج والتواصل', en: 'Forms & contact' },
};

const STATUS_NAMES: Record<string, { ar: string; en: string }> = {
  pending: { ar: 'قيد الانتظار (Pending)', en: 'Pending' },
  confirmed: { ar: 'مؤكد (Confirmed)', en: 'Confirmed' },
  approved: { ar: 'مقبول (Approved)', en: 'Approved' },
  completed: { ar: 'مكتمل (Completed)', en: 'Completed' },
  done: { ar: 'منجز (Done)', en: 'Done' },
  cancelled: { ar: 'ملغى (Cancelled)', en: 'Cancelled' },
  canceled: { ar: 'ملغى (Canceled)', en: 'Canceled' },
  rejected: { ar: 'مرفوض (Rejected)', en: 'Rejected' },
  no_show: { ar: 'لم يحضر (No show)', en: 'No show' },
};

const WOMEN_TEXT_GROUPS: { id: string; prefix: RegExp; ar: string; en: string }[] = [
  { id: 'vision', prefix: /^vision/, ar: 'الرؤية', en: 'Vision' },
  { id: 'mission', prefix: /^mission/, ar: 'الرسالة', en: 'Mission' },
  { id: 'goals', prefix: /^goals/, ar: 'الأهداف', en: 'Goals' },
  { id: 'structure', prefix: /^structure/, ar: 'الهيكلية التنظيمية', en: 'Organisational structure' },
  { id: 'about', prefix: /^about/, ar: 'نبذة عن اللجنة', en: 'About the committee' },
];

const INCUBATOR_GROUPS: { id: string; prefix: RegExp; ar: string; en: string }[] = [
  { id: 'config', prefix: /^(apply_open|officer_email|.*email.*)$/, ar: 'التسجيل والإشعارات', en: 'Registration & notifications' },
  { id: 'news_topic', prefix: /^news_topic/, ar: 'موضوع أخبار الحاضنة', en: 'Incubator news topic' },
  { id: 'about', prefix: /^about/, ar: 'التعريف بالحاضنة', en: 'About the incubator' },
  { id: 'vision', prefix: /^vision/, ar: 'الرؤية', en: 'Vision' },
  { id: 'goals', prefix: /^goals/, ar: 'الأهداف', en: 'Goals' },
  { id: 'how', prefix: /^how/, ar: 'آلية العمل', en: 'How it works' },
  { id: 'purpose', prefix: /^purpose/, ar: 'الغاية والرسالة', en: 'Purpose' },
  { id: 'entrepreneurs', prefix: /^entrepreneurs/, ar: 'رواد الأعمال المستفيدون', en: 'Beneficiary entrepreneurs' },
  { id: 'opportunities', prefix: /^opportunities/, ar: 'الفرص والخدمات', en: 'Opportunities' },
];

function groupByPrefix(rows: SettingRow[], groups: { id: string; prefix: RegExp; ar: string; en: string }[], extraId = 'other', extraAr = 'إعدادات أخرى', extraEn = 'Other settings'): SectionCardSpec[] {
  const buckets = new Map<string, SettingRow[]>();
  const extra: SettingRow[] = [];
  for (const r of rows) {
    const match = groups.find((g) => g.prefix.test(r.key));
    if (match) {
      const list = buckets.get(match.id) ?? [];
      list.push(r);
      buckets.set(match.id, list);
    } else extra.push(r);
  }
  const cards: SectionCardSpec[] = groups
    .filter((g) => (buckets.get(g.id)?.length ?? 0) > 0)
    .map((g) => ({ id: g.id, titleAr: g.ar, titleEn: g.en, items: pairRows(buckets.get(g.id)!) }));
  if (extra.length) cards.push({ id: extraId, titleAr: extraAr, titleEn: extraEn, items: pairRows(extra) });
  return cards;
}

/** Builds structured, deduplicated card specifications for a given settings tab. */
export function buildSectionLayout(tabKey: StructuredTabKey, allRows: SettingRow[]): { cards: SectionCardSpec[]; orderRows: SettingRow[] } {
  const active = allRows.filter((r) => !isHiddenSetting(r.category, r.key));
  const orderRows = allRows.filter((r) => isOrderSetting(r.category, r.key));
  const nonOrder = active.filter((r) => !isOrderSetting(r.category, r.key));

  switch (tabKey) {
    case 'identity.branding': {
      const branding = nonOrder.filter((r) => r.category === 'branding');
      const appearance = nonOrder.filter((r) => r.category === 'appearance');
      const other = nonOrder.filter((r) => groupOf(r.category) === 'other' && r.category !== 'general');
      const brandFiles = branding.filter((r) => r.valueType === 'file');
      const brandTexts = branding.filter((r) => r.valueType !== 'file');
      const cards: SectionCardSpec[] = [];
      if (brandTexts.length) cards.push({ id: 'site-info', titleAr: 'اسم الموقع والوصف', titleEn: 'Site name & description', hintAr: 'يظهر في الترويسة ومحركات البحث.', hintEn: 'Shown in the header and search engines.', items: pairRows(brandTexts) });
      if (brandFiles.length) cards.push({ id: 'site-logos', titleAr: 'الشعار وأيقونة المتصفح', titleEn: 'Logo & favicon', items: pairRows(brandFiles) });
      if (appearance.length) cards.push({ id: 'brand-colors', titleAr: 'الألوان وشريط الأخبار العاجلة', titleEn: 'Theme colours & breaking-news bar', hintAr: 'لون التذييل يُعدّل من تبويب «التذييل».', hintEn: 'Footer colour is edited under the “Footer” tab.', items: pairRows(appearance) });
      if (other.length) cards.push({ id: 'other', titleAr: 'إعدادات غير مصنّفة', titleEn: 'Uncategorised settings', items: pairRows(other) });
      return { cards, orderRows: [] };
    }

    case 'identity.contact': {
      const contact = nonOrder.filter((r) => r.category === 'contact');
      const social = nonOrder.filter((r) => r.category === 'social');
      const pageRows = contact.filter((r) => /^(page_|form_)/.test(r.key));
      const directRows = contact.filter((r) => !/^(page_|form_)/.test(r.key));
      const cards: SectionCardSpec[] = [];
      if (directRows.length) cards.push({ id: 'direct-contact', titleAr: 'بيانات التواصل والدوام والموقع', titleEn: 'Direct contact, working hours & map', items: pairRows(directRows) });
      if (pageRows.length) cards.push({ id: 'contact-page', titleAr: 'إعدادات صفحة اتصل بنا', titleEn: 'Contact page & form options', items: pairRows(pageRows) });
      if (social.length) cards.push({ id: 'social', titleAr: 'منصات التواصل الاجتماعي', titleEn: 'Social media links', items: pairRows(social) });
      return { cards, orderRows: [] };
    }

    case 'identity.mail': {
      const mail = nonOrder.filter((r) => r.category === 'mail');
      const globalMail: SettingRow[] = [];
      const byChannel = new Map<string, SettingRow[]>();
      for (const r of mail) {
        const ch = Object.keys(MAIL_CHANNELS).find((c) => r.key.startsWith(`${c}_`));
        if (ch) {
          const list = byChannel.get(ch) ?? [];
          list.push(r);
          byChannel.set(ch, list);
        } else globalMail.push(r);
      }
      const cards: SectionCardSpec[] = [];
      if (globalMail.length) cards.push({ id: 'mail-global', titleAr: 'الإعدادات العامة للبريد', titleEn: 'General mail settings', items: pairRows(globalMail) });
      for (const [ch, list] of byChannel.entries()) {
        cards.push({ id: `mail-${ch}`, titleAr: MAIL_CHANNELS[ch].ar, titleEn: MAIL_CHANNELS[ch].en, items: pairRows(list) });
      }
      return { cards, orderRows: [] };
    }

    case 'identity.uploads': {
      const uploads = nonOrder.filter((r) => r.category === 'uploads');
      return {
        cards: uploads.length ? [{ id: 'uploads', titleAr: 'حدود رفع الصور وملفات PDF', titleEn: 'Image & PDF upload limits', hintAr: 'تُطبّق هذه الحدود على لوحة التحكم وجميع النماذج العامة.', hintEn: 'Applied across the dashboard and all public forms.', items: pairRows(uploads) }] : [],
        orderRows: [],
      };
    }

    case 'home.hero': {
      const hero = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'hero');
      const nonSlide = hero.filter((r) => slideNumberOf(r.key) === null);
      const cards = buildSlideCards(hero, 'الشريحة', 'Slide');
      if (nonSlide.length) cards.push({ id: 'hero-extra', titleAr: 'خيارات إضافية للشريط الرئيسي', titleEn: 'Additional hero options', items: pairRows(nonSlide) });
      return { cards, orderRows: [] };
    }

    case 'home.about': {
      const about = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'about');
      const options = about.filter((r) => slideNumberOf(r.key) === null);
      const cards: SectionCardSpec[] = [];
      if (options.length) cards.push({ id: 'about-opts', titleAr: 'خيارات التشغيل التلقائي', titleEn: 'Autoplay options', items: pairRows(options) });
      cards.push(...buildSlideCards(about, 'شريحة عن الغرفة', 'About slide'));
      return { cards, orderRows: [] };
    }

    case 'home.chairman': {
      const chairman = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'chairman');
      return {
        cards: chairman.length ? [{ id: 'chairman', titleAr: 'بطاقة كلمة رئيس الغرفة', titleEn: 'Chairman’s word card', hintAr: 'تظهر بجانب شريط «عن الغرفة» في الصفحة الرئيسية.', hintEn: 'Displayed beside the About slider on the Home page.', items: pairRows(chairman) }] : [],
        orderRows: [],
      };
    }

    case 'home.shortcuts': {
      const shortcuts = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'shortcuts');
      return {
        cards: shortcuts.length ? [{ id: 'shortcuts-header', titleAr: 'عناوين قسم الاختصارات السريعة', titleEn: 'Quick links section header', items: pairRows(shortcuts) }] : [],
        orderRows: [],
      };
    }

    case 'home.merchant': {
      const merchant = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'merchant');
      const options = merchant.filter((r) => /^slider_(autoplay|interval|show_services)$/.test(r.key));
      const slides = buildSlideCards(merchant, 'الشريحة الإضافية', 'Extra slide');
      const intro = merchant.filter((r) => slideNumberOf(r.key) === null && !/^slider_(autoplay|interval|show_services)$/.test(r.key));
      const cards: SectionCardSpec[] = [];
      if (options.length) cards.push({ id: 'merchant-opts', titleAr: 'خيارات العرض والتشغيل', titleEn: 'Slider display options', items: pairRows(options) });
      if (intro.length) cards.push({ id: 'merchant-intro', titleAr: 'الشريحة الافتتاحية (التعريف بالمركز)', titleEn: 'Intro slide (center overview)', items: pairRows(intro) });
      cards.push(...slides);
      return { cards, orderRows: [] };
    }

    case 'home.medical': {
      // the home card has no hours, phones, Facebook button, doctors or slides: those are edited under the medical center's own settings
      const tab = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'medical' && !/^(hours_|facebook_url$|phones$|doctors|show_doctors$|autoplay$|interval_seconds$)/.test(r.key));
      const groups = [
        { id: 'medical-pictures', titleAr: 'صورة البطاقة والشعار', titleEn: 'Card picture & logo', hintAr: 'تظهر الصورة كاملة دون قص. يُفضّل صورة أفقية بنسبة 4 : 3.', hintEn: 'The picture is shown whole. A 4 : 3 landscape picture fits best.', test: /^(slider_image|logo)$/ },
        { id: 'medical-text', titleAr: 'اسم المركز ووصفه وخدماته', titleEn: 'Name, description & services', test: /^(name|about|services)_/ },
      ];
      const used = new Set<number>();
      const cards: SectionCardSpec[] = [];
      for (const { test, ...card } of groups) {
        const list = tab.filter((r) => !used.has(r.id) && test.test(r.key));
        list.forEach((r) => used.add(r.id));
        if (list.length) cards.push({ ...card, items: pairRows(list) });
      }
      return { cards, orderRows: [] };
    }

    case 'home.banner': {
      const promo = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'banner');
      return {
        cards: promo.length ? [{ id: 'promo', titleAr: 'بانر الترويج / DCC EXPO', titleEn: 'Promotional Expo banner', hintAr: 'الظهور والترتيب يُعدّلان من تبويب «الأقسام وترتيبها».', hintEn: 'Visibility and order are controlled under “Sections & order”.', items: pairRows(promo) }] : [],
        orderRows: [],
      };
    }

    case 'home.sections': {
      const sec = nonOrder.filter((r) => homeTabOf(r.category, r.key) === 'sections');
      const byCode = new Map<string, SettingRow[]>();
      for (const r of sec) {
        const code = sectionCodeOf(r.key);
        const list = byCode.get(code) ?? [];
        list.push(r);
        byCode.set(code, list);
      }
      // the text cards follow the order of the page
      const position = (code: string) => Number(allRows.find((r) => r.category === 'sections_home' && r.key === `${code}_order`)?.value ?? 99);
      const cards: SectionCardSpec[] = [...byCode.entries()].sort((a, b) => position(a[0]) - position(b[0])).map(([code, list]) => ({
        id: `sec-${code}`,
        titleAr: homeSectionLabel(code, 'ar'),
        titleEn: homeSectionLabel(code, 'en'),
        hintAr: code === 'hero' ? 'عنوان ووصف كل شريحة في تبويب «الشريط الرئيسي».' : undefined,
        hintEn: code === 'hero' ? 'Each slide’s title and description are under the “Hero slider” tab.' : undefined,
        collapsible: true,
        defaultOpen: false,
        items: pairRows(list),
      }));
      return { cards, orderRows };
    }

    case 'women.chair': {
      const chair = nonOrder.filter((r) => r.category === 'women' && r.key.startsWith('chair_'));
      return {
        cards: chair.length ? [{ id: 'women-chair', titleAr: 'كلمة رئيسة لجنة سيدات الأعمال', titleEn: 'Chairwoman’s word', items: pairRows(chair) }] : [],
        orderRows: [],
      };
    }

    case 'women.texts': {
      const texts = nonOrder.filter((r) => r.category === 'women' && /^(vision|mission|goals|structure|about)(_|$)/.test(r.key));
      return { cards: groupByPrefix(texts, WOMEN_TEXT_GROUPS), orderRows: [] };
    }

    case 'women.settings': {
      const women = nonOrder.filter(
        (r) => r.category === 'women' && !r.key.startsWith('chair_') && !/^(vision|mission|goals|structure|about)(_|$)/.test(r.key),
      );
      const colors = women.filter((r) => r.valueType === 'color' || r.key.endsWith('_color'));
      const social = women.filter((r) => /(facebook|twitter|instagram|youtube|linkedin|telegram|whatsapp|^x$)/.test(r.key));
      const usedIds = new Set([...colors, ...social].map((r) => r.id));
      const contact = women.filter((r) => !usedIds.has(r.id));
      const cards: SectionCardSpec[] = [];
      if (colors.length) cards.push({ id: 'women-colors', titleAr: 'ألوان صفحة اللجنة', titleEn: 'Page colours', hintAr: 'لون التذييل ونصوصه في تبويب «القائمة والتذييل».', hintEn: 'Footer colour and texts live under “Navigation & footer”.', items: pairRows(colors) });
      if (contact.length) cards.push({ id: 'women-contact', titleAr: 'بيانات التواصل وساعات العمل', titleEn: 'Contact details & hours', items: pairRows(contact) });
      if (social.length) cards.push({ id: 'women-social', titleAr: 'روابط التواصل الاجتماعي', titleEn: 'Social media links', items: pairRows(social) });
      return { cards, orderRows: [] };
    }

    case 'medical.info': {
      // the slide options have no use since the home page shows a single card
      const med = nonOrder.filter((r) => r.category === 'medical' && !/^(autoplay|interval_seconds|doctors_per_slide|show_doctors)$/.test(r.key));
      const hours = med.filter((r) => /(hour|winter|summer|holiday|days)/.test(r.key));
      const contact = med.filter((r) => /(phone|fax|email|address|facebook|whatsapp|map)/.test(r.key));
      const usedIds = new Set([...hours, ...contact].map((r) => r.id));
      const info = med.filter((r) => !usedIds.has(r.id));
      const cards: SectionCardSpec[] = [];
      if (info.length) cards.push({ id: 'medical-identity', titleAr: 'معلومات المركز والشعار', titleEn: 'Center info & logo', items: pairRows(info) });
      if (hours.length) cards.push({ id: 'medical-hours', titleAr: 'ساعات الدوام (شتوي / صيفي)', titleEn: 'Working hours (winter / summer)', items: pairRows(hours) });
      if (contact.length) cards.push({ id: 'medical-contact', titleAr: 'أرقام التواصل ومنصات الاتصال', titleEn: 'Phones & contact links', items: pairRows(contact) });
      return { cards, orderRows: [] };
    }

    case 'services.settings': {
      const os = nonOrder.filter((r) => r.category === 'one_stop' && !r.key.startsWith('slider_'));
      const notice = os.filter((r) => r.key.startsWith('notice'));
      const general = os.filter((r) => !r.key.startsWith('notice'));
      const cards: SectionCardSpec[] = [];
      if (general.length) cards.push({ id: 'os-general', titleAr: 'بيانات التواصل والرسوم والخدمات الإلكترونية', titleEn: 'Contact details, fees & e-services', items: pairRows(general) });
      if (notice.length) cards.push({ id: 'os-notice', titleAr: 'إشعار العطل والتعديلات المؤقتة', titleEn: 'Temporary holiday / schedule notice', items: pairRows(notice) });
      return { cards, orderRows: [] };
    }

    case 'services.statuses': {
      const appts = nonOrder.filter((r) => r.category === 'appointments');
      const byStatus = new Map<string, SettingRow[]>();
      const extra: SettingRow[] = [];
      for (const r of appts) {
        const m = /^(?:status_)?(pending|confirmed|approved|completed|done|cancelled|canceled|rejected|no_show)(?:_|$)/.exec(r.key);
        if (m) {
          const list = byStatus.get(m[1]) ?? [];
          list.push(r);
          byStatus.set(m[1], list);
        } else extra.push(r);
      }
      const cards: SectionCardSpec[] = [...byStatus.entries()].map(([code, list]) => ({
        id: `status-${code}`,
        titleAr: STATUS_NAMES[code]?.ar ?? code,
        titleEn: STATUS_NAMES[code]?.en ?? code,
        items: pairRows(list),
      }));
      if (extra.length) cards.push({ id: 'status-extra', titleAr: categoryLabel('appointments', 'ar'), titleEn: 'Other appointment settings', items: pairRows(extra) });
      return { cards, orderRows: [] };
    }

    case 'training.settings': {
      const tr = nonOrder.filter((r) => r.category === 'training');
      const notify = tr.filter((r) => /email|officer/.test(r.key));
      const texts = tr.filter((r) => !/email|officer/.test(r.key));
      const cards: SectionCardSpec[] = [];
      if (notify.length) cards.push({ id: 'tr-notify', titleAr: 'إشعارات البريد الإلكتروني', titleEn: 'E-mail notifications', items: pairRows(notify) });
      if (texts.length) cards.push({ id: 'tr-texts', titleAr: 'نصوص الصفحة وموضوع الأخبار', titleEn: 'Page texts & news topic', items: pairRows(texts) });
      return { cards, orderRows: [] };
    }

    case 'incubator.settings': {
      const inc = nonOrder.filter((r) => r.category === 'incubator');
      return { cards: groupByPrefix(inc, INCUBATOR_GROUPS), orderRows: [] };
    }

    case 'media.kit': {
      const kit = nonOrder.filter((r) => r.category === 'media' && r.key.startsWith('kit_'));
      const visibilityAndGuide = kit.filter((r) => r.key === 'kit_enabled' || r.key === 'kit_identity_file' || r.key === 'kit_hq_album');
      const logos = kit.filter((r) => r.valueType === 'file' && r.key !== 'kit_identity_file');
      const usedIds = new Set([...visibilityAndGuide, ...logos].map((r) => r.id));
      const texts = kit.filter((r) => !usedIds.has(r.id));
      const cards: SectionCardSpec[] = [];
      if (visibilityAndGuide.length) cards.push({ id: 'kit-main', titleAr: 'تفعيل الحزمة، دليل الهوية وألبوم الصور', titleEn: 'Visibility, identity guide PDF & official album', items: pairRows(visibilityAndGuide) });
      if (logos.length) cards.push({ id: 'kit-logos', titleAr: 'الشعارات الرسمية القابلة للتنزيل', titleEn: 'Official downloadable logos', items: pairRows(logos) });
      if (texts.length) cards.push({ id: 'kit-texts', titleAr: 'النصوص والتعريفات', titleEn: 'Descriptions & identity texts', items: pairRows(texts) });
      return { cards, orderRows: [] };
    }
  }
}
