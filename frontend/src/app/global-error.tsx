'use client';
import { useEffect, useState } from 'react';

/** Last safety net: an error in the root layout itself replaces the whole page, so it brings its own <html> and inline styles. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [ar, setAr] = useState(true);
  useEffect(() => { setAr(window.location.pathname.split('/')[1] !== 'en'); console.error(error); }, [error]);
  return (
    <html lang={ar ? 'ar' : 'en'} dir={ar ? 'rtl' : 'ltr'}>
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui, sans-serif', padding: 16 }}>
        <div role="alert" style={{ maxWidth: 440, textAlign: 'center', lineHeight: 1.8 }}>
          <h1 style={{ fontSize: 22 }}>{ar ? 'تعذّر عرض الموقع الآن' : 'The site could not be shown right now'}</h1>
          <p>{ar ? 'حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فأغلق الصفحة وافتحها بعد قليل.' : 'An unexpected error occurred. Try again, and if it repeats, close the page and open it again shortly.'}</p>
          {error.digest && <p style={{ fontSize: 12, opacity: 0.6 }}>{ar ? 'رمز الخطأ' : 'Error code'}: <bdi dir="ltr">{error.digest}</bdi></p>}
          <button type="button" onClick={reset} style={{ padding: '10px 22px', borderRadius: 10, border: '1px solid #ccc', cursor: 'pointer' }}>{ar ? 'إعادة المحاولة' : 'Try again'}</button>
        </div>
      </body>
    </html>
  );
}
