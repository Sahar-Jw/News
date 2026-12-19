import Link from 'next/link';
import { ProIcon } from '@/components/site/pro-icon';
import { Spinner } from '@/components/ui/ui';

/** Loading / 404 / error screens of the women site. Plain components (no providers) so loading.tsx, error.tsx, not-found.tsx and the 404.html can all use them. */
const T = {
  ar: {
    loading: 'جارٍ تحميل الصفحة', nf: 'عذراً، الصفحة غير موجودة', nfBody: 'قد يكون الرابط قديماً أو أن الصفحة نُقلت أو لم تعد متاحة. يمكنكِ العودة إلى الصفحة الرئيسية للّجنة.',
    err: 'حدث خطأ غير متوقع', errBody: 'تعذّر تحميل هذه الصفحة. تحقّقي من الاتصال ثم حاولي مرة أخرى.', retry: 'إعادة المحاولة', home: 'الرئيسية', chamber: 'موقع الغرفة', news: 'الأخبار',
    soon: 'صفحة لجنة سيدات الأعمال قيد الإعداد', soonBody: 'لم يتم نشر محتوى اللجنة بعد. تابعونا قريباً.',
  },
  en: {
    loading: 'Loading page', nf: 'Sorry, this page could not be found', nfBody: 'The link may be outdated, or the page may have moved or is no longer available. You can head back to the committee home page.',
    err: 'Something went wrong', errBody: 'This page could not be loaded. Check the connection and try again.', retry: 'Try again', home: 'Home', chamber: 'Chamber website', news: 'News',
    soon: 'The Businesswomen Committee page is coming soon', soonBody: 'The committee content has not been published yet. Please check back shortly.',
  },
};
const text = (lang: 'ar' | 'en') => T[lang];

/**
 * Loading of a women page's content: the same plain spinner the other pages use, only inside the page's content area (the header, menu and
 * footer of the committee stay as they are). No skeleton and no full-page loader.
 */
export function WomenLoader({ lang }: { lang: 'ar' | 'en' }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={text(lang).loading} className="flex min-h-[40vh] items-center justify-center px-4 py-10">
      <Spinner />
    </div>
  );
}

function Shell({ icon, big, title, body, children }: { icon: React.ReactNode; big: string; title: string; body: string; children: React.ReactNode }) {
  return (
    <section className="relative isolate mx-auto flex min-h-[55vh] max-w-6xl items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--primary)_16%,transparent),transparent_60%)]" />
      <div className="pointer-events-none absolute -start-16 top-1/3 -z-10 h-48 w-48 rounded-full bg-accent/10 blur-3xl" />
      <div className="w-full max-w-2xl overflow-hidden rounded-[2rem] bg-white text-center shadow-card ring-1 ring-line">
        <div className="bg-secondary px-6 py-8 text-white">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/15 text-3xl ring-1 ring-white/25" aria-hidden="true">{icon}</span>
          {big && <p className="mt-3 text-6xl font-extrabold tracking-tight text-white/90 sm:text-7xl">{big}</p>}
        </div>
        <div className="h-1 bg-gradient-to-r from-transparent via-accent to-transparent" aria-hidden="true" />
        <div className="p-8 sm:p-12">
          <h1 className="mb-3 text-2xl font-extrabold text-secondary sm:text-3xl">{title}</h1>
          <p className="mx-auto mb-8 max-w-md leading-7 text-ink/70">{body}</p>
          <div className="flex flex-wrap justify-center gap-3">{children}</div>
        </div>
      </div>
    </section>
  );
}
const primaryBtn = 'rounded-full bg-secondary px-6 py-3 text-sm font-semibold text-white shadow-card ring-1 ring-accent/50 transition hover:brightness-110';
const ghostBtn = 'rounded-full border border-primary/30 bg-primary/5 px-6 py-3 text-sm font-semibold text-secondary transition hover:border-primary hover:bg-primary/10';

export function WomenNotFound({ lang }: { lang: 'ar' | 'en' }) {
  const x = text(lang);
  return (
    <Shell icon={<ProIcon name="search" size={30} />} big="404" title={x.nf} body={x.nfBody}>
      <Link href={`/${lang}/committees/women/`} className={primaryBtn}>{x.home}</Link>
      <Link href={`/${lang}/committees/women/section/?slug=news`} className={ghostBtn}>{x.news}</Link>
      <Link href={`/${lang}/`} className={ghostBtn}>{x.chamber}</Link>
    </Shell>
  );
}

export function WomenError({ lang, onRetry }: { lang: 'ar' | 'en'; onRetry?: () => void }) {
  const x = text(lang);
  return (
    <Shell icon={<ProIcon name="alert" size={30} />} big="500" title={x.err} body={x.errBody}>
      {onRetry && <button type="button" onClick={onRetry} className={primaryBtn}>{x.retry}</button>}
      <Link href={`/${lang}/committees/women/`} className={ghostBtn}>{x.home}</Link>
      <Link href={`/${lang}/`} className={ghostBtn}>{x.chamber}</Link>
    </Shell>
  );
}

/** The committee page when no active businesswomen committee exists yet: a friendly "coming soon" screen, not a 404. */
export function WomenSoon({ lang }: { lang: 'ar' | 'en' }) {
  const x = text(lang);
  return (
    <Shell icon={<ProIcon name="flower" size={30} />} big="" title={x.soon} body={x.soonBody}>
      <Link href={`/${lang}/`} className={primaryBtn}>{x.chamber}</Link>
    </Shell>
  );
}
