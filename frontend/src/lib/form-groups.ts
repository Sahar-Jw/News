/** The site page each form belongs to, so the Forms settings can list them page by page. */
export const FORM_GROUPS = [
  { key: 'contact', ar: 'تواصل معنا', en: 'Contact us', match: /^contact$/ },
  { key: 'onestop', ar: 'مركز خدمة التجار', en: 'Merchant Service Center', match: /one-stop/ },
  { key: 'women', ar: 'لجنة سيدات الأعمال', en: 'Businesswomen Committee', match: /(^|-)women(-|$)/ },
  { key: 'membership', ar: 'الانتساب', en: 'Membership', match: /^membership/ },
  { key: 'training', ar: 'مركز التدريب', en: 'Training center', match: /^(course|trainer)-/ },
  { key: 'incubator', ar: 'حاضنة الأعمال', en: 'Business incubator', match: /^incubator-/ },
  { key: 'get2trade', ar: 'غيت تو تريد', en: 'Get2Trade', match: /^get2trade-/ },
  { key: 'expo', ar: 'المعرض (EXPO)', en: 'EXPO', match: /^expo-/ },
  { key: 'medical', ar: 'المركز الطبي', en: 'Medical center', match: /^doctor$/ },
  { key: 'media', ar: 'البيانات والوسائط والقرارات', en: 'Data, media and decisions', match: /^(document|decision|gallery)$/ },
  { key: 'events', ar: 'المعارض والفعاليات', en: 'Events', match: /^occasion$/ },
  { key: 'board', ar: 'مجلس الإدارة', en: 'Board', match: /^board-/ },
  { key: 'committees', ar: 'اللجان', en: 'Committees', match: /^committee/ },
  { key: 'other', ar: 'نماذج أخرى', en: 'Other forms', match: /.*/ },
] as const;

/** the dashboard's own windows are stored as "admin-<window>" and sit under the same pages */
const WINDOWS: Record<string, string> = { service: 'onestop', course: 'training', trainer: 'training', 'g2t-space': 'get2trade', 'g2t-package': 'get2trade' };
export const formGroupKey = (slug: string): string => {
  const name = slug.replace(/^admin-/, '');
  if (name !== slug && WINDOWS[name]) return WINDOWS[name];
  return FORM_GROUPS.find((g) => g.match.test(name))!.key;
};
