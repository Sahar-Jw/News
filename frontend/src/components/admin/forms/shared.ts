'use client';
import { useI18n } from '@/lib/i18n';
import { FieldDef } from '@/components/site/dynamic-form';

export interface Status { key: string; ar: string; en?: string; color?: string }
export interface Cat { key: string; ar: string; en?: string }
export interface Hook { name: string; url: string; secret?: string; events: string[]; enabled: boolean; hasSecret?: boolean; keepSecret?: boolean }
export interface FormDef {
  id: number; slug: string; titleAr: string; titleEn: string | null; descriptionAr: string | null; descriptionEn: string | null; successAr: string | null; successEn: string | null;
  isOpen: boolean; isListed: boolean; fields: FieldDef[]; statuses: Status[]; categories: Cat[]; notifyEmails: string | null; sendReceipt: boolean; requireConsent: boolean;
  retentionDays: number | null; integrations: Hook[]; version: number; contextType?: string | null; dedupe?: string | null; submissionsTotal?: number; submissionsUnread?: number;
}
/** the course / space / package a request is about */
export const ctxText = (c: Record<string, any> | null | undefined) => [c?.courseName, c?.spaceName, c?.packageName].filter(Boolean).join(' · ');
export const chip = (color?: string) => ({ backgroundColor: `${color ?? '#64748b'}22`, color: color ?? '#475569' });
export function useL() {
  const { lang } = useI18n();
  return (ar: string, en: string) => (lang === 'ar' ? ar : en);
}
export const LAYOUT_TYPES = ['heading', 'note'];
