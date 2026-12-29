/** Home page sections that can be ordered / hidden from site settings (category sections_home). */
export const SECTION_ORDER_KEYS = ['breaking', 'hero', 'about', 'shortcuts', 'medical', 'merchant', 'expo', 'featured', 'news', 'agenda', 'women', 'gallery', 'team', 'services', 'testimonials', 'partners', 'experts', 'statistics', 'company', 'subscribe', 'ads'] as const;
export type HomeSection = (typeof SECTION_ORDER_KEYS)[number];
