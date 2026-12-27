'use client';
import { useI18n } from '@/lib/i18n';

/** Lightweight skeleton placeholders so inside pages render structure immediately instead of a blank spinner. */

export function HomeSkeleton() {
  const loading = useI18n().lang === 'ar' ? 'جارٍ التحميل' : 'Loading';
  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-6" aria-busy="true" aria-label={loading}>
      <div className="h-[340px] w-full animate-pulse rounded-3xl bg-gray-200/80 sm:h-[420px]" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
            <div className="h-44 w-full animate-pulse rounded-xl bg-gray-200/80" />
            <div className="mt-4 h-4 w-3/4 animate-pulse rounded bg-gray-200/80" />
            <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-gray-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  const loading = useI18n().lang === 'ar' ? 'جارٍ التحميل' : 'Loading';
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label={loading}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
          <div className="h-44 w-full animate-pulse rounded-xl bg-gray-200/80" />
          <div className="mt-4 h-4 w-4/5 animate-pulse rounded bg-gray-200/80" />
          <div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ count = 6 }: { count?: number }) {
  const loading = useI18n().lang === 'ar' ? 'جارٍ التحميل' : 'Loading';
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label={loading}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
          <div className="h-4 w-3/4 animate-pulse rounded bg-gray-200/80" />
          <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-gray-100" />
          <div className="mt-3 h-3 w-full animate-pulse rounded bg-gray-100" />
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton() {
  const loading = useI18n().lang === 'ar' ? 'جارٍ التحميل' : 'Loading';
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8" aria-busy="true" aria-label={loading}>
      <div className="h-8 w-3/4 animate-pulse rounded-lg bg-gray-200/80" />
      <div className="h-4 w-40 animate-pulse rounded bg-gray-100" />
      <div className="h-72 w-full animate-pulse rounded-2xl bg-gray-200/80 sm:h-96" />
      <div className="space-y-3">
        <div className="h-4 w-full animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-11/12 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-gray-100" />
      </div>
    </div>
  );
}

export function FaqSkeleton({ count = 6 }: { count?: number }) {
  const loading = useI18n().lang === 'ar' ? 'جارٍ التحميل' : 'Loading';
  return (
    <div className="space-y-3" aria-busy="true" aria-label={loading}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
          <div className="h-4 w-2/3 animate-pulse rounded bg-gray-200/80" />
        </div>
      ))}
    </div>
  );
}
