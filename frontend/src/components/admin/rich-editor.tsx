'use client';
import dynamic from 'next/dynamic';
import { Spinner } from '@/components/ui/ui';

/** The editor is a big browser-only library: it is loaded on demand, only when a form that has a rich text opens. */
const CkEditor = dynamic(() => import('./ck-editor'), {
  ssr: false,
  loading: () => <div className="flex min-h-56 items-center justify-center rounded-lg border bg-white"><Spinner /></div>,
});

/**
 * WYSIWYG editor for news and page content (CKEditor 5, with pictures: upload, drag & drop, placing, size, caption).
 * Same props as before, so every form that uses it is unchanged. The server sanitises the HTML on save.
 */
export function RichEditor({ value, onChange, dir, placeholder }: { value: string; onChange: (html: string) => void; dir: 'rtl' | 'ltr'; placeholder?: string }) {
  return <CkEditor value={value} onChange={onChange} dir={dir} placeholder={placeholder} />;
}
