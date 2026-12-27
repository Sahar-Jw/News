import type { Metadata } from 'next';
import { DICT } from './dict';

/** Page title of a section ("Board of Directors | Site name"); the name is added by the template in (site)/layout.tsx. */
export function sectionMetadata(key: string) {
  return async ({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> => {
    const { lang } = await params;
    const table = DICT[lang];
    const title = table?.[key];
    return title ? { title } : {};
  };
}
