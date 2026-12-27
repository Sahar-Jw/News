'use client';
import { Button } from '@/components/ui/ui';
import { useI18n } from '@/lib/i18n';

/** A screen of the dashboard that fails to load or crashes: said in the page language, with a way to try again (the menu stays). */
export default function AdminErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const ar = useI18n().lang === 'ar';
  return (
    <div role="alert" className="mx-auto my-12 max-w-xl rounded-2xl bg-white p-8 text-center shadow-card ring-1 ring-line">
      <h1 className="text-xl font-extrabold text-secondary">{ar ? 'تعذّر عرض هذه الشاشة' : 'This screen could not be shown'}</h1>
      <p className="mt-3 text-sm leading-7 text-gray-600">
        {ar ? 'أعد المحاولة، أو أعد تحميل الصفحة. ما حفظته سابقاً لم يتأثر، وإن تكرر الخطأ فأبلغ مدير النظام.' : 'Try again, or reload the page. What you saved before is not affected. If it keeps happening, tell the administrator.'}
      </p>
      {error.digest && <p className="mt-2 text-xs text-gray-400">{ar ? 'رمز الخطأ' : 'Error code'}: <bdi dir="ltr">{error.digest}</bdi></p>}
      <Button type="button" className="mt-5" onClick={reset}>{ar ? 'إعادة المحاولة' : 'Try again'}</Button>
    </div>
  );
}
