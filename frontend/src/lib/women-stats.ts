/** The women page statistics, saved as a JSON list in the setting women / statistics. */
export interface WomenStat { id: string; labelAr: string; labelEn: string; value: string }

export function readWomenStats(raw: unknown): WomenStat[] {
  let v = raw;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return []; } }
  if (!Array.isArray(v)) return [];
  return v.flatMap((x, i) => (x && typeof x === 'object' && x.value && (x.labelAr || x.labelEn)
    ? [{ id: String(x.id || i), labelAr: String(x.labelAr ?? ''), labelEn: String(x.labelEn ?? ''), value: String(x.value) }]
    : []));
}
