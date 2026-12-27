'use client';
import { useI18n } from '@/lib/i18n';
import { SiteProvider, type SiteInitial } from '@/components/site/site-context';
import { AdBanner } from '@/components/site/ad-slot';
import { Breadcrumbs } from '@/components/site/breadcrumbs';
import { BackToTop, Footer, Navbar, TopBar } from '@/components/site/shell';

export function SiteLayout({ children, initial }: { children: React.ReactNode; initial?: SiteInitial }) {
  const { t } = useI18n();
  return (
    <SiteProvider initial={initial}>
      {/* keyboard users jump over the menu: invisible until it gets the focus (first Tab on a page) */}
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-bold focus:text-secondary focus:shadow-lg">{t('a11y.skip')}</a>
      <TopBar />
      <Navbar />
      <AdBanner placement="golden" />
      {/* bronze ads are shown in the middle of the home page (see <AdMiddle /> in the home page) */}
      <main id="content" tabIndex={-1} className="min-h-[60vh] min-w-0"><Breadcrumbs />{children}</main>
      <AdBanner placement="silver" />
      <Footer />
      <BackToTop />
    </SiteProvider>
  );
}
