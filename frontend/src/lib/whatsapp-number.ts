import { parsePhoneNumberFromString, validatePhoneNumberLength } from 'libphonenumber-js/mobile';

export type PhoneProblem = 'format' | 'country' | 'short' | 'long' | 'landline' | 'invalid';
export type PhoneCheck = { ok: true; e164: string; country?: string } | { ok: false; problem: PhoneProblem };

const MSG: Record<PhoneProblem, { ar: string; en: string }> = {
  format: { ar: 'اكتب أرقاماً فقط، مثل 933 123 456', en: 'Write digits only, like 933 123 456' },
  country: { ar: 'رمز الدولة غير معروف: اختر الدولة الصحيحة', en: 'Unknown country code: choose the right country' },
  short: { ar: 'الرقم قصير: تأكد أنك كتبته كاملاً', en: 'The number is too short: check you wrote all of it' },
  long: { ar: 'الرقم أطول من المسموح: تأكد من عدم تكرار رمز الدولة', en: 'The number is too long: check the country code is not repeated' },
  landline: { ar: 'هذا رقم هاتف أرضي: واتساب يحتاج رقم جوال', en: 'This is a landline: WhatsApp needs a mobile number' },
  invalid: { ar: 'الرقم غير حقيقي: لا يطابق أرقام الجوال المعتمدة في هذه الدولة', en: 'Not a real number: it does not match the mobile numbers of this country' },
};
export const phoneProblemText = (p: PhoneProblem, lang: 'ar' | 'en') => MSG[p][lang];

/**
 * Is this (international, "+...") a real mobile number? Checks what can be known without sending anything: a real country code, the length and
 * prefix the country's numbering plan allows, and that it is a mobile number. It cannot know whether the number has a WhatsApp account.
 * Same rules as the server (which has the final word).
 */
export function checkWhatsappNumber(value: string): PhoneCheck {
  if (!/^\+\d{4,20}$/.test(value)) return { ok: false, problem: 'format' };
  const len = validatePhoneNumberLength(value);
  if (len === 'INVALID_COUNTRY') return { ok: false, problem: 'country' };
  if (len === 'TOO_SHORT') return { ok: false, problem: 'short' };
  if (len === 'TOO_LONG') return { ok: false, problem: 'long' };
  if (len === 'NOT_A_NUMBER') return { ok: false, problem: 'format' };
  const p = parsePhoneNumberFromString(value);
  if (!p || !p.isValid()) return { ok: false, problem: 'invalid' };
  const type = p.getType();
  if (type === 'FIXED_LINE' || type === 'TOLL_FREE' || type === 'PREMIUM_RATE' || type === 'SHARED_COST' || type === 'UAN' || type === 'PAGER' || type === 'VOICEMAIL') return { ok: false, problem: 'landline' };
  return { ok: true, e164: p.number, country: p.country };
}
