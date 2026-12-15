'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/ui';

export default function SiteErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const pathname = usePathname() ?? '';
  const lang = pathname.split('/')[1] === 'en' ? 'en' : 'ar';
  const ar = lang === 'ar';

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl items-center justify-center px-4 py-12">
      <div className="w-full rounded-3xl bg-white p-8 text-center shadow-card ring-1 ring-line">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-2xl text-primary" aria-hidden="true">
          !
        </div>
        <h1 className="text-xl font-extrabold text-secondary md:text-2xl">
          {ar ? 'تعذّر تحميل هذه الصفحة الآن' : 'Could not load this page right now'}
        </h1>
        <div className="mx-auto mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-primary" />
          <span className="h-1 w-2 rounded-full bg-accent" />
          <span className="h-1 w-1 rounded-full bg-primary/30" />
        </div>
        <p className="mt-4 text-sm leading-7 text-gray-600">
          {ar
            ? 'حدث انقطاع مؤقت أو خطأ غير متوقع أثناء تحميل المحتوى. يمكنك إعادة المحاولة أو العودة إلى الصفحة الرئيسية.'
            : 'A temporary connection issue or unexpected error occurred while loading this content. You can try again or return to the home page.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button type="button" onClick={reset}>
            {ar ? 'إعادة المحاولة' : 'Try again'}
          </Button>
          <Link
            href={`/${lang}/`}
            className="inline-flex items-center justify-center rounded-xl border border-line bg-white px-5 py-2.5 text-sm font-semibold text-secondary shadow-sm transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
          >
            {ar ? 'الصفحة الرئيسية' : 'Home page'}
          </Link>
        </div>
      </div>
    </div>
  );
}
