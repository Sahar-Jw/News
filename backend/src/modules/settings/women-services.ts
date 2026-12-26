/**
 * Services of the Women Business Committee's membership page. They live inside one JSON setting (women / membership),
 * entered with the same form as the Chamber's services; every value is kept as text.
 */
export const WOMEN_MEMBERSHIP_KEY = 'membership';
/** their pictures and forms have their own folder, so cleaning up can never touch another page's files */
export const WOMEN_SERVICE_FOLDER = 'women-services';

const EMPTY = { isOpen: true, titleAr: 'الانتساب', titleEn: 'Membership', introAr: '', introEn: '', formLink: '', services: [], faqs: [] };

export function readWomenMembership(raw: string | null | undefined): Record<string, any> & { services: Record<string, string>[] } {
  let v: any = null;
  try { v = raw ? JSON.parse(raw) : null; } catch { v = null; }
  const data = v && typeof v === 'object' ? v : { ...EMPTY };
  return { ...data, services: Array.isArray(data.services) ? data.services.filter(Boolean) : [] };
}

/** the uploaded files the services point to */
export const womenServiceFiles = (raw: string | null | undefined): string[] =>
  readWomenMembership(raw).services.flatMap((s) => [s.imagePath, s.formPath]).filter((p): p is string => typeof p === 'string' && p.startsWith(`${WOMEN_SERVICE_FOLDER}/`));
