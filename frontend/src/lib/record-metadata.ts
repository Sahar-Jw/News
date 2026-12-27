import type { Metadata } from 'next';
import { fileUrl } from './api';
import { clip, stripHtml } from './seo';
import { serverData, serverGet } from './server-api';

type Row = Record<string, unknown>;
type Props = { params: Promise<{ lang: string; id: string }> };

const text = (row: Row, keys: string[]) => keys.map((k) => row[k]).find((v): v is string => typeof v === 'string' && v.trim() !== '') ?? '';

/** Title, description and share picture of one record (a member, a service, a decision ...), read on the server. */
export function recordMetadata(endpoint: string) {
  return async ({ params }: Props): Promise<Metadata> => {
    const { lang, id } = await params;
    if (!/^[0-9]{1,12}$/.test(id)) return {};
    const r = await serverGet<Row>(`/public/${endpoint}/${id}?lang=${lang}`, lang);
    // only "there is no such record" is kept out of search engines; an API that did not answer changes nothing
    if (!r.ok) return r.status === 404 ? { robots: { index: false } } : {};
    const name = text(r.data, ['title', 'name', 'fullName']);
    if (!name) return {};
    const settings = await serverData<{ branding?: Row }>('/public/settings', lang);
    const site = text(settings?.branding ?? {}, [`site_name_${lang}`]);
    const title = site ? `${name} | ${site}` : name;
    const description = clip(stripHtml(text(r.data, ['excerpt', 'summary', 'subject', 'description', 'bio', 'body'])), 200) || undefined;
    const cover = text(r.data, ['photo', 'image', 'cover']) || (Array.isArray(r.data.images) ? String(r.data.images[0] ?? '') : '');
    return {
      title: { absolute: title },
      ...(description ? { description } : {}),
      openGraph: { title, ...(description ? { description } : {}), ...(cover ? { images: [fileUrl(cover, 1200)] } : {}) },
    };
  };
}
