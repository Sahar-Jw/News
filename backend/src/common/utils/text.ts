import sanitizeHtmlLib from 'sanitize-html';

export function normalizeLabel(v: string): string {
  return (v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** "Company Overview" -> "COMPANY_OVERVIEW" (used to detect reserved codes) */
export function codeKey(v: string): string {
  return normalizeLabel(v).toUpperCase().replace(/ /g, '_');
}

export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => '\\' + m);
}

export function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return sanitizeHtmlLib(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function excerpt(html: string | null | undefined, max = 180): string {
  const t = stripHtml(html);
  return t.length > max ? t.slice(0, max).trimEnd() + '…' : t;
}

/** The phrase that promotes a news item to the home "featured" carousel when it is mentioned in it. */
const CHAMBER_HEAD_RE = /رئيس[\s ]+الغرفة/;

/**
 * True when the news text mentions "رئيس الغرفة" (title, subject or body). Diacritics and tatweel are ignored and any
 * run of spaces counts, so "رئيــس  الغرفة" matches too; attached prefixes ("ورئيس الغرفة", "لرئيس الغرفة") match as well.
 * The database column `news.mentions_chamber_head` stores this result, so the home page never has to scan the bodies.
 */
export function mentionsChamberHead(title: string | null | undefined, subject: string | null | undefined, body: string | null | undefined): boolean {
  const text = `${title ?? ''} ${subject ?? ''} ${stripHtml(body)}`.normalize('NFC').replace(/[ـً-ٰٟ]/g, '');
  return CHAMBER_HEAD_RE.test(text);
}

/** The phrase of the chairman's word card on the home page. */
const CHAIRMAN_WORD_RE = /كلمة[\s\u00A0]+رئيس[\s\u00A0]+(?:ال)?غرفة/;

/**
 * True when the news text contains "كلمة رئيس الغرفة" or "كلمة رئيس غرفة" (title, subject or body). Same tolerance as mentionsChamberHead():
 * diacritics / tatweel ignored, any run of spaces counts, HTML tags of the body are removed first.
 * Stored in `news.mentions_chairman_word`, so the chairman's word page never scans the bodies.
 */
export function mentionsChairmanWord(title: string | null | undefined, subject: string | null | undefined, body: string | null | undefined): boolean {
  const text = `${title ?? ''} ${subject ?? ''} ${stripHtml(body)}`.normalize('NFC').replace(/[\u0640\u064B-\u0670]/g, '');
  return CHAIRMAN_WORD_RE.test(text);
}

/** a CSS colour the rich editor can write: #rgb / #rrggbb(aa), rgb()/rgba()/hsl()/hsla() with plain numbers, or a colour name */
const CSS_COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/deg]+\)|[a-z]{3,20})$/i;
const CSS_LENGTH = /^\d{1,4}(\.\d{1,3})?(px|%|em|rem)$/;
const CSS_BORDER = /^[\w\s#.,%()-]{1,60}$/; // "1px solid #ccc", "hsl(0, 0%, 50%)" - no url(), no quotes, no ;

/**
 * SRS 13.6 – server-side whitelist sanitisation of rich text.
 * Besides the basic text tags it keeps what the rich editor (CKEditor 5) writes: pictures (<figure class="image ..."><img></figure>) with their
 * placing and size, captions, tables, text alignment, colours and the small / big text sizes. Only a fixed list of CSS classes and CSS
 * properties survives (every other class / style is dropped), pictures only point to http(s) addresses, and links keep rel="noopener noreferrer".
 */
export function sanitizeRichText(html: string | null | undefined): string | null {
  if (html == null) return null;
  return sanitizeHtmlLib(html, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup', 'ul', 'ol', 'li', 'a', 'blockquote', 'hr', 'span',
      'figure', 'figcaption', 'img', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'colgroup', 'col', 'caption',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height', 'srcset', 'sizes', 'loading'],
      td: ['colspan', 'rowspan', 'style', 'class'], th: ['colspan', 'rowspan', 'style', 'class', 'scope'],
      col: ['span', 'style'], ol: ['start', 'reversed', 'type'],
      '*': ['dir', 'class', 'style'],
    },
    allowedClasses: {
      '*': ['text-tiny', 'text-small', 'text-big', 'text-huge', 'table', 'image', 'image-inline', 'image_resized', 'image-style-*'],
    },
    allowedStyles: {
      '*': {
        'text-align': [/^(left|right|center|justify)$/],
        color: [CSS_COLOR],
        'background-color': [CSS_COLOR],
        width: [CSS_LENGTH], height: [CSS_LENGTH], 'min-width': [CSS_LENGTH], 'max-width': [CSS_LENGTH],
        'margin-left': [CSS_LENGTH], 'margin-right': [CSS_LENGTH], // the editor's indent
        'vertical-align': [/^(top|middle|bottom|baseline)$/],
        padding: [CSS_LENGTH], 'padding-left': [CSS_LENGTH], 'padding-right': [CSS_LENGTH], 'padding-top': [CSS_LENGTH], 'padding-bottom': [CSS_LENGTH],
        'border-style': [/^(none|solid|dashed|dotted|double|groove|ridge|inset|outset)$/], 'border-width': [CSS_BORDER], 'border-color': [CSS_BORDER],
        border: [CSS_BORDER], 'border-collapse': [/^(collapse|separate)$/],
        'aspect-ratio': [/^\d{1,5}\s*\/\s*\d{1,5}$/], 'list-style-type': [/^[a-z-]{3,30}$/],
      },
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https'] },
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    transformTags: {
      a: sanitizeHtmlLib.simpleTransform('a', { rel: 'noopener noreferrer' }),
    },
    // a picture whose address was refused above (javascript:, data: ...) would be an empty <img>: drop it
    exclusiveFilter: (frame) => frame.tag === 'img' && !frame.attribs.src,
  });
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Remove secrets from audit details (SRS FR-LOG-001). */
export function scrubSecrets(input: any, depth = 0): any {
  if (input == null || depth > 5) return input;
  if (Array.isArray(input)) return input.map((v) => scrubSecrets(v, depth + 1));
  if (typeof input === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(input)) {
      out[k] = /pass(word)?|token|secret|hash|authorization|cookie/i.test(k) ? '[REDACTED]' : scrubSecrets(v, depth + 1);
    }
    return out;
  }
  return input;
}
