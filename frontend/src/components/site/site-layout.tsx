'use client';
import { SiteProvider, type SiteInitial } from '@/components/site/site-context';
import { AdBanner } from '@/components/site/ad-slot';
import { Breadcrumbs } from '@/components/site/breadcrumbs';
import { BackToTop, Footer, Navbar, TopBar } from '@/components/site/shell';

export function SiteLayout({ children, initial }: { children: React.ReactNode; initial?: SiteInitial }) {
  return (
    <SiteProvider initial={initial}>
      <TopBar />
      <Navbar />
      <AdBanner placement="golden" />
      {/* bronze ads are shown in the middle of the home page (see <AdMiddle /> in the home page) */}
      <main className="min-h-[60vh] min-w-0"><Breadcrumbs />{children}</main>
      <AdBanner placement="silver" />
      <Footer />
      <BackToTop />
    </SiteProvider>
  );
}
