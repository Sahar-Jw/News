import { newsCategoryKeyOf, newsCategoryLabel } from './news-categories';

/** The news list asked for by the address of the media center. The server page and the list in the browser must ask for exactly the same thing. */
export function newsQuery(lang: 'ar' | 'en', get: (name: string) => string | null | undefined) {
  // a fixed category in the link may be in the other language (the language was switched): show it in the page language
  const raw = get('category') ?? '';
  const key = newsCategoryKeyOf(raw);
  return {
    lang,
    category: key ? newsCategoryLabel(key, lang) : raw,
    subcategory: get('subcategory') ?? '',
    topics: get('topics') ?? '',
    q: get('q') ?? '',
    dateFrom: get('dateFrom') ?? '',
    dateTo: get('dateTo') ?? '',
    sort: get('sort') ?? '',
    page: Number(get('page') ?? 1) || 1,
    limit: 12,
  };
}
