/** Shape of a public service (GET /public/services) and its type keys, shared by the One-Stop page and the service page. */
export interface PublicService {
  id: number; kind: string; name: string; description: string; audience: string; department: string; departmentUrl: string; duration: string; fee: string;
  location: string; formUrl: string; formIsFile: boolean; imageUrl: string | null; imageUrls?: string[]; documents: string[]; steps: string[];
  /** price levels (e.g. excellent / first / second grade) and the notes written under the service */
  feeTiers: { label: string; amount: string }[]; notes: string[];
}
export const SERVICE_KINDS = ['membership', 'renewal', 'consulting', 'commercial', 'certificate', 'attestation', 'eservices', 'origin', 'other'] as const;
/** the icon of each kind, on the Services page and in the One-Stop window */
/** icon names of components/site/pro-icon.tsx */
export const KIND_ICON: Record<string, string> = { membership: 'card', renewal: 'refresh', consulting: 'bulb', commercial: 'store', certificate: 'file', attestation: 'check', eservices: 'monitor', origin: 'globe', other: 'pin2' };

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/** the number inside an amount text ("11,075 ل.س" -> 11075, Arabic-Indic digits accepted); null when there is none */
export function amountValue(text: string): number | null {
  const m = text.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[,٬\s]/g, '').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}
/** what comes after the number ("ل.س", "SYP") so a range can be written with the same unit */
export const amountUnit = (text: string) => text.replace(/[\d٠-٩,٬\s]/g, '').replace(/^\.+/, '').trim();
export const fmtAmount = (n: number) => n.toLocaleString('en-US');

/** lowest and highest level of a service, for the short price shown on the cards; null when the levels carry no numbers */
export function tierRange(tiers: { label: string; amount: string }[]) {
  const nums = tiers.map((x) => amountValue(x.amount)).filter((n): n is number => n !== null);
  if (nums.length === 0) return null;
  const unit = amountUnit(tiers[0].amount);
  return { min: Math.min(...nums), max: Math.max(...nums), unit };
}
