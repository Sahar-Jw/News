'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LOAD_FAILED_EVENT } from '@/lib/api';

/** A list that failed to load must not pass for an empty one: says so, with a way to try again. */
export function LoadFailedBar() {
  const pathname = usePathname() ?? '';
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const on = () => setFailed(true);
    window.addEventListener(LOAD_FAILED_EVENT, on);
    return () => window.removeEventListener(LOAD_FAILED_EVENT, on);
  }, []);
  useEffect(() => setFailed(false), [pathname]);
  if (!failed) return null;
  const ar = pathname.split('/')[1] !== 'en';
  return (
    <div role="alert" dir={ar ? 'rtl' : 'ltr'} className="fixed inset-x-3 top-3 z-[310] mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 shadow-lg ring-1 ring-amber-300">
      <span className="min-w-0 flex-1">{ar ? 'تعذّر تحميل جزء من المحتوى، وقد تبدو بعض القوائم فارغة. تحقق من الإنترنت ثم أعد المحاولة.' : 'Some content could not be loaded, so some lists may look empty. Check your connection and try again.'}</span>
      <button type="button" className="rounded-lg bg-amber-900 px-3 py-1 font-semibold text-white" onClick={() => window.location.reload()}>{ar ? 'إعادة المحاولة' : 'Try again'}</button>
      <button type="button" aria-label={ar ? 'إغلاق' : 'Close'} className="text-lg" onClick={() => setFailed(false)}>×</button>
    </div>
  );
}
