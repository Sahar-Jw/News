'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { Center, Spinner } from '@/components/ui/ui';

/** «أخبار مصورة» is a tab of the Media center now: the old address (links, bookmarks, the old menu entry) opens that tab. */
export default function VideoNewsRedirect() {
  const { href } = useI18n();
  const router = useRouter();
  useEffect(() => { router.replace(href('/media?tab=video')); }, [router, href]);
  return <Center><Spinner /></Center>;
}
