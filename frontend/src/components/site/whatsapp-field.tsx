'use client';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { checkWhatsappNumber, phoneProblemText } from '@/lib/whatsapp-number';

/** Country (ISO 3166 code) -> international dialling code. Countries that share a code (+1, +7, +44 ...) are separate entries. */
const DIAL: Record<string, string> = { AF: '93', AX: '358', AL: '355', DZ: '213', AS: '1', AD: '376', AO: '244', AI: '1', AG: '1', AR: '54', AM: '374', AW: '297', AU: '61', AT: '43', AZ: '994', BS: '1', BH: '973', BD: '880', BB: '1', BY: '375', BE: '32', BZ: '501', BJ: '229', BM: '1', BT: '975', BO: '591', BQ: '599', BA: '387', BW: '267', BR: '55', IO: '246', VG: '1', BN: '673', BG: '359', BF: '226', BI: '257', KH: '855', CM: '237', CA: '1', CV: '238', KY: '1', CF: '236', TD: '235', CL: '56', CN: '86', CO: '57', KM: '269', CG: '242', CD: '243', CK: '682', CR: '506', CI: '225', HR: '385', CU: '53', CW: '599', CY: '357', CZ: '420', DK: '45', DJ: '253', DM: '1', DO: '1', EC: '593', EG: '20', SV: '503', GQ: '240', ER: '291', EE: '372', SZ: '268', ET: '251', FK: '500', FO: '298', FJ: '679', FI: '358', FR: '33', GF: '594', PF: '689', GA: '241', GM: '220', GE: '995', DE: '49', GH: '233', GI: '350', GR: '30', GL: '299', GD: '1', GP: '590', GU: '1', GT: '502', GG: '44', GN: '224', GW: '245', GY: '592', HT: '509', HN: '504', HK: '852', HU: '36', IS: '354', IN: '91', ID: '62', IR: '98', IQ: '964', IE: '353', IM: '44', IL: '972', IT: '39', JM: '1', JP: '81', JE: '44', JO: '962', KZ: '7', KE: '254', KI: '686', XK: '383', KW: '965', KG: '996', LA: '856', LV: '371', LB: '961', LS: '266', LR: '231', LY: '218', LI: '423', LT: '370', LU: '352', MO: '853', MG: '261', MW: '265', MY: '60', MV: '960', ML: '223', MT: '356', MH: '692', MQ: '596', MR: '222', MU: '230', YT: '262', MX: '52', FM: '691', MD: '373', MC: '377', MN: '976', ME: '382', MS: '1', MA: '212', MZ: '258', MM: '95', NA: '264', NR: '674', NP: '977', NL: '31', NC: '687', NZ: '64', NI: '505', NE: '227', NG: '234', NU: '683', KP: '850', MK: '389', MP: '1', NO: '47', OM: '968', PK: '92', PW: '680', PS: '970', PA: '507', PG: '675', PY: '595', PE: '51', PH: '63', PL: '48', PT: '351', PR: '1', QA: '974', RE: '262', RO: '40', RU: '7', RW: '250', WS: '685', SM: '378', ST: '239', SA: '966', SN: '221', RS: '381', SC: '248', SL: '232', SG: '65', SX: '1', SK: '421', SI: '386', SB: '677', SO: '252', ZA: '27', KR: '82', SS: '211', ES: '34', LK: '94', BL: '590', SH: '290', KN: '1', LC: '1', MF: '590', PM: '508', VC: '1', SD: '249', SR: '597', SE: '46', CH: '41', SY: '963', TW: '886', TJ: '992', TZ: '255', TH: '66', TL: '670', TG: '228', TK: '690', TO: '676', TT: '1', TN: '216', TR: '90', TM: '993', TC: '1', TV: '688', VI: '1', UG: '256', UA: '380', AE: '971', GB: '44', US: '1', UY: '598', UZ: '998', VU: '678', VA: '379', VE: '58', VN: '84', WF: '681', EH: '212', YE: '967', ZM: '260', ZW: '263' };

/** shown first, in this order (the chamber's usual audience); every other country follows, A-Z in the page language */
const FIRST = ['SY', 'LB', 'JO', 'IQ', 'SA', 'AE', 'KW', 'QA', 'BH', 'OM', 'YE', 'EG', 'LY', 'TN', 'DZ', 'MA', 'SD', 'PS', 'TR'];
/** when several countries share a dialling code, a stored number is shown as the first of these */
const PREFER = ['US', 'RU', 'GB', 'FR', 'AU', 'IT', 'NO', 'FI', 'NZ', 'ES', 'PT', 'CN'];
export const DEFAULT_COUNTRY = 'SY';

const latin = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

/** "+9639…" from the chosen country and what was typed (leading 0 dropped); "" when nothing was typed. A number typed with + or 00 is taken as it is. */
export function buildPhone(country: string, local: string): string {
  const v = latin(local).replace(/[\s\-().]/g, '');
  if (!v) return '';
  if (v.startsWith('00')) return `+${v.slice(2)}`;
  if (v.startsWith('+')) return v;
  return `+${DIAL[country] ?? DIAL[DEFAULT_COUNTRY]}${v.replace(/^0+/, '')}`;
}

/** empty (the number is optional) or a real mobile number: see lib/whatsapp-number.ts */
export const phoneOk = (full: string) => full === '' || checkWhatsappNumber(full).ok;
/** the reason a number is refused, in the page language ("" when it is fine or empty) */
export const phoneMessage = (full: string, lang: 'ar' | 'en') => { if (!full) return ''; const c = checkWhatsappNumber(full); return c.ok ? '' : phoneProblemText(c.problem, lang); };

/** Splits a stored "+9639…" into the country of the list (the longest matching code; the first of FIRST, else the first listed) and the rest. */
export function splitPhone(full: string): { code: string; local: string } {
  const digits = full.replace(/^\+/, '');
  const rank = (c: string) => { const i = FIRST.indexOf(c); const j = PREFER.indexOf(c); return i >= 0 ? i : j >= 0 ? 100 + j : 999; };
  const hit = Object.keys(DIAL).filter((c) => digits.startsWith(DIAL[c])).sort((a, b) => DIAL[b].length - DIAL[a].length || rank(a) - rank(b))[0];
  return hit ? { code: hit, local: digits.slice(DIAL[hit].length) } : { code: DEFAULT_COUNTRY, local: full };
}

/**
 * Optional WhatsApp number: a country select (every country, names in the page language) and the number. The parent keeps `code` (the country)
 * and `local` and builds the final value with buildPhone(). The number is shown left-to-right in both languages.
 */
export function PhoneField({ code, local, onChange, invalid = false, disabled = false, compact = false }: {
  code: string; local: string; onChange: (code: string, local: string) => void; invalid?: boolean; disabled?: boolean; compact?: boolean;
}) {
  const { t, lang } = useI18n();
  const [touched, setTouched] = useState(false);
  // country names come from the runtime, and the server and the browser word some differently ("Palestine" / "Palestinian Territories"):
  // the first render therefore shows codes on both sides, the localized names follow once the page is in the browser
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const options = useMemo(() => {
    let name = (c: string) => c;
    if (mounted) try { const dn = new Intl.DisplayNames([lang === 'ar' ? 'ar' : 'en'], { type: 'region' }); name = (c) => dn.of(c) ?? c; } catch { /* old browser: the code is shown */ }
    const all = Object.keys(DIAL).map((c) => ({ c, label: `${name(c)} (+${DIAL[c]})` }));
    const head = FIRST.map((c) => all.find((o) => o.c === c)).filter((o): o is { c: string; label: string } => !!o);
    const rest = all.filter((o) => !FIRST.includes(o.c)).sort((a, b) => a.label.localeCompare(b.label, lang === 'ar' ? 'ar' : 'en'));
    return { head, rest };
  }, [lang, mounted]);
  // live check of what is typed: green when it is a real mobile number of that country, red with the reason when it is not (shown once the person left the box, or at once when the number is already long enough to be complete)
  const full = buildPhone(code, local);
  const check = full ? checkWhatsappNumber(full) : null;
  const showBad = !!check && !check.ok && (touched || invalid || (local.replace(/\D/g, '').length >= 9 && check.problem !== 'short'));
  const showGood = !!check && check.ok;
  const bad = invalid || showBad;
  const box = `h-11 rounded-xl border bg-white text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60 ${bad ? 'border-red-500' : showGood ? 'border-emerald-500' : 'border-line'}`;
  return (
    <div className={compact ? '' : 'mt-3'}>
      <label className="mb-1 block text-start text-xs font-semibold text-secondary" htmlFor="wa-number">{t('sub.phone')}</label>
      <div className="flex gap-2" dir="ltr">
        <select aria-label={t('sub.country')} value={code} disabled={disabled} onChange={(e) => onChange(e.target.value, local)} className={`${box} w-40 shrink-0 px-2 sm:w-52`}>
          {options.head.map((o) => <option key={o.c} value={o.c}>{o.label}</option>)}
          <option disabled>──────────</option>
          {options.rest.map((o) => <option key={o.c} value={o.c}>{o.label}</option>)}
        </select>
        <input
          id="wa-number" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} disabled={disabled}
          value={local} onChange={(e) => onChange(code, e.target.value)} onBlur={() => setTouched(true)}
          placeholder="9XX XXX XXX" aria-invalid={bad} aria-describedby="wa-number-note"
          className={`${box} min-w-0 flex-1 px-3`}
        />
      </div>
      <p id="wa-number-note" className={`mt-1 text-start text-[11px] ${showBad || invalid ? 'font-semibold text-red-600' : showGood ? 'font-semibold text-emerald-700' : 'text-gray-500'}`} role={showBad ? 'alert' : undefined}>
        {showBad && check && !check.ok ? phoneProblemText(check.problem, lang === 'ar' ? 'ar' : 'en')
          : showGood && check && check.ok ? `✓ ${lang === 'ar' ? 'رقم جوال صالح' : 'Valid mobile number'}: ${check.e164}`
          : invalid ? t('sub.phoneInvalid') : t('sub.phoneHint')}
      </p>
    </div>
  );
}
