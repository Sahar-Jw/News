/** Small helpers for page metadata (title, description, canonical address, structured data). */

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

/** Plain text of an HTML fragment (tags removed, common entities decoded, white space collapsed). */
export function stripHtml(html?: string | null): string {
  return (html ?? '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** Shortens a text to about `max` characters at a word boundary, adding an ellipsis when it was cut. */
export function clip(text: string, max = 160): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const atWord = cut.replace(/\s+\S*$/, '');
  return `${atWord.length > max * 0.6 ? atWord : cut}…`;
}

/** The public address of the site without a trailing slash (SITE_URL, else FRONTEND_URL), or '' when it is not configured. */
export function siteUrl(): string {
  const raw = (process.env.SITE_URL || process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(raw) ? raw : '';
}

/** JSON for a <script type="application/ld+json"> block: "<" is escaped so the data can never close the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
