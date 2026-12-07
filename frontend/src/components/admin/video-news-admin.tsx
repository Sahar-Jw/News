'use client';
import { hubUrl } from '@/lib/hubs-meta';
import { NewsTable } from './news-table';

/**
 * Media center settings -> Video news: the news table narrowed to the fixed category "video". Whatever is added here (or edited, or deleted)
 * is what the «أخبار مصورة» tab of the Media center shows; "add" is pinned to that category. Buttons follow the user's own news permissions.
 */
export function VideoNewsAdmin() {
  return <NewsTable section="regular" category="video" returnTo={hubUrl('media', 'video')} />;
}
