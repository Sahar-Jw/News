/**
 * Merchant Service Center (/one-stop): the settings added for
 *  - the "Chamber four-digit number" (رقم الغرفة الرباعي) shown with the center's contact details, and
 *  - the center's home slider (Settings -> Services & appointments -> Home slider): switches, the introduction slide,
 *    whether one slide per service follows, and up to MERCHANT_SLIDES extra slides of the admin's own.
 * They live in `site_settings` (category `one_stop`), so no table changes. Used by the migration and by the seed on an empty database;
 * existing values are never overwritten.
 */
export const MERCHANT_SLIDES = 4;

type Entry = [key: string, type: 'text' | 'number' | 'boolean' | 'file', value: string | null];

export const MERCHANT_SLIDER_SETTINGS: Entry[] = [
  // contact details of the center
  ['contact_quad_phone', 'text', null],
  // slider: on / off, autoplay, seconds per slide
  ['slider_visible', 'boolean', 'true'],
  ['slider_autoplay', 'boolean', 'true'],
  ['slider_interval_seconds', 'number', '7'],
  // the introduction slide (the same texts the slider showed before, now editable)
  ['slider_intro_visible', 'boolean', 'true'],
  ['slider_intro_badge_ar', 'text', 'تعريف بالمركز'],
  ['slider_intro_badge_en', 'text', 'About the center'],
  ['slider_intro_title_ar', 'text', 'مركز خدمة التجار'],
  ['slider_intro_title_en', 'text', 'Merchant Service Center'],
  ['slider_intro_text_ar', 'text', 'نافذتك الواحدة لخدمات غرفة تجارة دمشق: تعرّف على الخدمة التي تحتاجها، وما تتطلبه من وثائق وخطوات ورسوم حسب درجتك، قبل أن تتوجه إلى الغرفة.'],
  ['slider_intro_text_en', 'text', 'Your single window to the services of the Damascus Chamber of Commerce: find the service you need and see its required documents, steps and fees for your grade before you visit the Chamber.'],
  ['slider_intro_button_ar', 'text', 'تصفّح كل الخدمات'],
  ['slider_intro_button_en', 'text', 'Browse all services'],
  ['slider_intro_image', 'file', null],
  // one slide per active service after the introduction
  ['slider_show_services', 'boolean', 'true'],
  // extra slides written by hand (an empty slide is not shown)
  ...Array.from({ length: MERCHANT_SLIDES }, (_, i): Entry[] => {
    const n = i + 1;
    return [
      [`slider_slide${n}_title_ar`, 'text', null],
      [`slider_slide${n}_title_en`, 'text', null],
      [`slider_slide${n}_text_ar`, 'text', null],
      [`slider_slide${n}_text_en`, 'text', null],
      [`slider_slide${n}_image`, 'file', null],
      [`slider_slide${n}_link`, 'text', null],
      [`slider_slide${n}_button_ar`, 'text', null],
      [`slider_slide${n}_button_en`, 'text', null],
    ];
  }).flat(),
];
