/** The membership page of the Women Business Committee: one JSON setting (women.membership), separate from the Chamber's own membership page. */
export const SERVICE_FIELDS = [
  ['name', 'اسم الخدمة', 'Service name', 0], ['description', 'الوصف', 'Description', 3], ['audience', 'الفئة المستفيدة', 'Who it is for', 0],
  ['department', 'الجهة المسؤولة', 'Department', 0], ['duration', 'المدة', 'Duration', 0], ['location', 'المكان', 'Location', 0],
  ['fees', 'الرسوم (كل سطر: الدرجة | المبلغ)', 'Fees (one per line: grade | amount)', 4], ['documents', 'الوثائق المطلوبة (كل سطر وثيقة)', 'Required documents (one per line)', 5],
  ['steps', 'الخطوات (كل سطر خطوة)', 'Steps (one per line)', 5], ['notes', 'ملاحظات (كل سطر ملاحظة)', 'Notes (one per line)', 3],
] as const;
export type Item = Record<string, string> & { id: string };
export interface WomenMembershipData { isOpen: boolean; titleAr: string; titleEn: string; introAr: string; introEn: string; formLink: string; services: Item[]; faqs: Item[] }

export const newId = () => Math.random().toString(36).slice(2, 10);
export function readMembership(v: unknown): WomenMembershipData {
  const x = (v && typeof v === 'object' ? v : {}) as Partial<WomenMembershipData>;
  const list = (a: unknown) => (Array.isArray(a) ? (a as Item[]).filter(Boolean).map((i) => ({ ...i, id: i.id || newId() })) : []);
  return { isOpen: x.isOpen !== false, titleAr: x.titleAr ?? '', titleEn: x.titleEn ?? '', introAr: x.introAr ?? '', introEn: x.introEn ?? '', formLink: x.formLink ?? '', services: list(x.services), faqs: list(x.faqs) };
}
export const lines = (v: string) => v.split('\n').map((l) => l.trim()).filter(Boolean);
