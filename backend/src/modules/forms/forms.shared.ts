export const FORMS_FOLDER = 'private/forms';
export const SENSITIVE_PERM = 'forms.submissions.sensitive';
export const MASK = '••••••';
export const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const reference = (s: { id: number; createdAt: Date }) => `FRM-${new Date(s.createdAt).getFullYear()}-${String(s.id).padStart(5, '0')}`;
export const emails = (s: string | null) => (s ?? '').split(/[,;\s]+/).map((x) => x.trim()).filter((x) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(x));
