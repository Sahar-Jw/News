/** Texts stored as "one entry per line" (some with "|" separated columns) that are edited as a list of inputs. */
export interface ListPart { ar: string; en: string; ltr?: boolean }
export interface ListSpec { parts?: ListPart[]; ltr?: boolean }

export const DAY_TIME: ListPart[] = [{ ar: 'الأيام', en: 'Days' }, { ar: 'الوقت', en: 'Time' }];
export const TIER_AMOUNT: ListPart[] = [{ ar: 'اسم الدرجة', en: 'Grade' }, { ar: 'المبلغ', en: 'Amount' }];
const SECTOR: ListPart[] = [{ ar: 'اسم القطاع', en: 'Sector' }, { ar: 'وصف قصير', en: 'Short description' }];
const MEMBER: ListPart[] = [{ ar: 'الاسم', en: 'Name' }, { ar: 'الصفة', en: 'Role' }, { ar: 'الهاتف', en: 'Phone', ltr: true }, { ar: 'البريد', en: 'E-mail', ltr: true }];

/** which settings are lists, by category and key (without the _ar / _en ending) */
const LISTS: Record<string, Record<string, ListSpec>> = {
  women: { goals: {}, structure: {} },
  incubator: { goals: {}, how: {}, opportunities: {} },
  medical: { services: {}, phones: { ltr: true } },
  expo: {
    goals: {}, target_sectors: {}, participants: {}, why: {}, value_exhibitors: {}, value_visitors: {}, value_trade: {},
    info_exhibitors: {}, info_visitors: {}, sectors_list: { parts: SECTOR }, team: { parts: MEMBER },
  },
};

export function listSpec(category: string, key: string): ListSpec | null {
  const keys = LISTS[category];
  const base = key.replace(/_(ar|en)$/, '');
  return keys && Object.prototype.hasOwnProperty.call(keys, base) ? keys[base] : null;
}

/** text -> one row of `columns` cells per written line (at least one empty row, to type into); extra "|" stay in the last cell */
export function splitRows(value: string, columns: number): string[][] {
  const lines = String(value ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const rows = lines.map((line) => {
    if (columns < 2) return [line];
    const cells = line.split('|');
    return Array.from({ length: columns }, (_, i) => (i === columns - 1 ? cells.slice(i).join('|') : (cells[i] ?? '')).trim());
  });
  return rows.length ? rows : [Array<string>(columns).fill('')];
}

/** rows -> text: empty rows are left out, as are empty columns at the end of a row */
export function joinRows(rows: string[][]): string {
  return rows
    .map((row) => {
      const cells = row.map((c, i) => (row.length > 1 && i < row.length - 1 ? c.replace(/\|/g, '/') : c).trim());
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      return cells.join(' | ').trim();
    })
    .filter(Boolean)
    .join('\n');
}
