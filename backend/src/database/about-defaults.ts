/**
 * "About" slider of the home page (next to the chairman's word card): default values, used by the migration and by the seed on an empty
 * database. Up to ABOUT_SLIDES slides (title + text, Arabic and English, and an optional picture); an empty slide is not shown. Everything is edited later from
 * Settings -> Home page -> About.
 */
export const ABOUT_SLIDES = 6;

type Entry = [key: string, type: 'text' | 'number' | 'boolean' | 'file', value: string | null];

const SLIDES: { titleAr: string; titleEn: string; textAr: string; textEn: string }[] = [
  {
    titleAr: 'عن الموقع',
    titleEn: 'About the website',
    textAr: 'الموقع الرسمي لغرفة تجارة دمشق: بوابتك إلى أخبار الغرفة وخدماتها وفعالياتها ومعارضها ومراكزها، في مكان واحد وبالعربية والإنجليزية.',
    textEn: 'The official website of the Damascus Chamber of Commerce: your gateway to the chamber’s news, services, events, exhibitions and centers, all in one place, in Arabic and English.',
  },
  {
    titleAr: 'أهدافنا',
    titleEn: 'Our goals',
    textAr: 'خدمة التجار وتسهيل معاملاتهم، ونشر الأخبار والقرارات والتعاميم أولاً بأول، ودعم الأعمال والتدريب والمعارض، وتعزيز التواصل بين الغرفة وأعضائها.',
    textEn: 'Serving merchants and simplifying their procedures, publishing news, decisions and circulars as they happen, supporting business, training and exhibitions, and strengthening communication between the chamber and its members.',
  },
];

export const ABOUT_SETTINGS: Entry[] = [
  ['visible', 'boolean', 'true'],
  ['autoplay', 'boolean', 'true'],
  ['interval_seconds', 'number', '8'],
  ...Array.from({ length: ABOUT_SLIDES }, (_, i): Entry[] => {
    const n = i + 1;
    const d = SLIDES[i];
    return [
      [`slide${n}_title_ar`, 'text', d?.titleAr ?? null],
      [`slide${n}_title_en`, 'text', d?.titleEn ?? null],
      [`slide${n}_text_ar`, 'text', d?.textAr ?? null],
      [`slide${n}_text_en`, 'text', d?.textEn ?? null],
      [`slide${n}_image`, 'file', null],
    ];
  }).flat(),
];
