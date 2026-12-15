import type { Metadata } from 'next';
import { fileUrl } from '@/lib/api';
import { siteUrl } from '@/lib/seo';
import { serverData } from '@/lib/server-api';
import { SiteLayout } from '@/components/site/site-layout';
import type { Categories } from '@/components/site/site-context';

type Settings = Record<string, Record<string, any>>;
type Props = { children: React.ReactNode; params: Promise<{ lang: string }> };

/** Site-wide title, description and icon from Settings -> branding; pages add their own title in front ("Article title | Site name"). */
export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { lang } = await params;
  const st = await serverData<Settings>('/public/settings', lang);
  const b = st?.branding ?? {};
  const name = String(b[`site_name_${lang}`] ?? '').trim();
  const title = String(b[`meta_title_${lang}`] || name).trim();
  const description = String(b[`site_description_${lang}`] ?? '').trim();
  const icon = b.favicon_url ? fileUrl(b.favicon_url) : '';
  const base = siteUrl();
  return {
    ...(base ? { metadataBase: new URL(base) } : {}),
    ...(title ? { title: { default: title, template: name ? `%s | ${name}` : '%s' } } : {}),
    ...(description ? { description } : {}),
    ...(icon ? { icons: { icon, shortcut: icon } } : {}),
    openGraph: { type: 'website', siteName: name || undefined, locale: lang === 'ar' ? 'ar_AR' : 'en_US' },
  };
}

export default async function SiteRouteLayout({ children, params }: Props) {
  const { lang } = await params;
  // read together; when the API does not answer the shell loads them in the browser exactly as before
  const [settings, categories] = await Promise.all([
    serverData<Settings>('/public/settings', lang),
    serverData<Categories>(`/public/categories?lang=${lang}`, lang),
  ]);
  return <SiteLayout initial={settings ? { settings, categories } : undefined}>{children}</SiteLayout>;
}
