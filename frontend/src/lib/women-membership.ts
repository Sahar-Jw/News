/** The membership page of the Women Business Committee: one JSON setting (women.membership), separate from the Chamber's own membership page. */
export type Item = Record<string, string> & { id: string };
export interface WomenMembershipData { isOpen: boolean; titleAr: string; titleEn: string; introAr: string; introEn: string; formLink: string; services: Item[]; faqs: Item[] }

export const newId = () => Math.random().toString(36).slice(2, 10);
export function readMembership(v: unknown): WomenMembershipData {
  const x = (v && typeof v === 'object' ? v : {}) as Partial<WomenMembershipData>;
  const list = (a: unknown) => (Array.isArray(a) ? (a as Item[]).filter(Boolean).map((i) => ({ ...i, id: i.id || newId() })) : []);
  return { isOpen: x.isOpen !== false, titleAr: x.titleAr ?? '', titleEn: x.titleEn ?? '', introAr: x.introAr ?? '', introEn: x.introEn ?? '', formLink: x.formLink ?? '', services: list(x.services), faqs: list(x.faqs) };
}
export const lines = (v: string) => v.split('\n').map((l) => l.trim()).filter(Boolean);
/** a service switched off in its form stays in Settings but is not shown on the site */
export const isShown = (s: Item) => s.isActive !== 'false';
/** the order number of the form (services without one keep the order they were added in) */
export const bySortOrder = (a: Item, b: Item) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
