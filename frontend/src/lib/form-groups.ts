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
  { key: 'other', ar: 'نماذج أخرى', en: 'Other forms', match: /.*/ },
] as const;

export const formGroupKey = (slug: string): string => FORM_GROUPS.find((g) => g.match.test(slug))!.key;
