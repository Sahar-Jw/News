'use client';
import { useI18n } from '@/lib/i18n';

/** Country codes offered next to the WhatsApp number; "other" = the person types the whole number with its + code. */
const CODES: { code: string; ar: string; en: string }[] = [
  { code: '+963', ar: 'سوريا', en: 'Syria' },
  { code: '+961', ar: 'لبنان', en: 'Lebanon' },
  { code: '+962', ar: 'الأردن', en: 'Jordan' },
  { code: '+964', ar: 'العراق', en: 'Iraq' },
  { code: '+966', ar: 'السعودية', en: 'Saudi Arabia' },
  { code: '+971', ar: 'الإمارات', en: 'UAE' },
  { code: '+965', ar: 'الكويت', en: 'Kuwait' },
  { code: '+974', ar: 'قطر', en: 'Qatar' },
  { code: '+20', ar: 'مصر', en: 'Egypt' },
  { code: '+90', ar: 'تركيا', en: 'Türkiye' },
  { code: 'other', ar: 'دولة أخرى', en: 'Other' },
];

const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

/** "+9639…" from the chosen code and what was typed (leading 0 dropped); "" when nothing was typed. */
export function buildPhone(code: string, local: string): string {
  const v = latin(local).replace(/[\s\-().]/g, '');
  if (!v) return '';
  if (v.startsWith('00')) return `+${v.slice(2)}`;
  if (v.startsWith('+')) return v;
  if (code === 'other') return `+${v}`;
  return `${code}${v.replace(/^0+/, '')}`;
}

export const phoneOk = (full: string) => full === '' || /^\+[1-9]\d{7,14}$/.test(full);

/** Splits a stored "+9639…" into the code of the list and the rest (unknown codes become "other" with the whole number). */
export function splitPhone(full: string): { code: string; local: string } {
  const hit = CODES.filter((c) => c.code !== 'other' && full.startsWith(c.code)).sort((a, b) => b.code.length - a.code.length)[0];
  return hit ? { code: hit.code, local: full.slice(hit.code.length) } : { code: 'other', local: full };
}

/**
 * Optional WhatsApp number: a country-code select and the number. The parent keeps `code` and `local` and builds the final value with buildPhone().
 * The number is shown left-to-right in both languages.
 */
export function PhoneField({ code, local, onChange, invalid = false, disabled = false, compact = false }: {
  code: string; local: string; onChange: (code: string, local: string) => void; invalid?: boolean; disabled?: boolean; compact?: boolean;
}) {
  const { t, lang } = useI18n();
  const box = `h-11 rounded-xl border bg-white text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 ${invalid ? 'border-red-500' : 'border-line'}`;
  return (
    <div className={compact ? '' : 'mt-3'}>
      <label className="mb-1 block text-start text-xs font-semibold text-secondary" htmlFor="wa-number">{t('sub.phone')}</label>
      <div className="flex gap-2" dir="ltr">
        <select aria-label={t('sub.country')} value={code} disabled={disabled} onChange={(e) => onChange(e.target.value, local)} className={`${box} w-[8.5rem] shrink-0 px-2`}>
          {CODES.map((c) => <option key={c.code} value={c.code}>{c.code === 'other' ? (lang === 'ar' ? c.ar : c.en) : `${c.code} ${lang === 'ar' ? c.ar : c.en}`}</option>)}
        </select>
        <input
          id="wa-number" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} disabled={disabled}
          value={local} onChange={(e) => onChange(code, e.target.value)}
          placeholder={code === 'other' ? '+971 50 123 4567' : '9XX XXX XXX'} aria-invalid={invalid}
          className={`${box} min-w-0 flex-1 px-3`}
        />
      </div>
      <p className="mt-1 text-start text-[11px] text-gray-500">{t('sub.phoneHint')}</p>
    </div>
  );
}
