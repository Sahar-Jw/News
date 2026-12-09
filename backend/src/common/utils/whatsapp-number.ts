import { parsePhoneNumberFromString, validatePhoneNumberLength } from 'libphonenumber-js/mobile';

export type PhoneProblem = 'format' | 'country' | 'short' | 'long' | 'landline' | 'invalid';
export type PhoneCheck = { ok: true; e164: string; country?: string } | { ok: false; problem: PhoneProblem };

/** what is wrong with the number, in words the subscriber can act on */
export const PHONE_PROBLEMS_AR: Record<PhoneProblem, string> = {
  format: 'رقم الواتساب غير صالح: اكتب أرقاماً فقط مع رمز الدولة، مثل +963933123456',
  country: 'رمز الدولة في رقم الواتساب غير معروف، تأكد من اختيار الدولة الصحيحة',
  short: 'رقم الواتساب قصير، تأكد أنك كتبت الرقم كاملاً',
  long: 'رقم الواتساب أطول من المسموح، تأكد من عدم تكرار رمز الدولة',
  landline: 'هذا رقم هاتف أرضي، واتساب يحتاج رقم جوال',
  invalid: 'رقم الواتساب غير حقيقي: لا يطابق أرقام الجوال المعتمدة في هذه الدولة، تأكد من الرقم',
};

/**
 * Is this a real mobile number (international format)? It checks what can be known without sending anything: a real country code, the
 * length and the prefix the country's numbering plan allows, and that it is a mobile number (not a landline). It cannot know whether the
 * number has a WhatsApp account or belongs to the person: only a message to it can tell. Returns the number in E.164 form.
 */
export function checkWhatsappNumber(value: unknown): PhoneCheck {
  if (typeof value !== 'string' || !/^\+\d{4,20}$/.test(value)) return { ok: false, problem: 'format' };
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
