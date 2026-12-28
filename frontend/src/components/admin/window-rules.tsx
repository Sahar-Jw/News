'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { FieldRules } from '@/components/ui/ui';
import { BUILTIN_FIELDS, builtinId, isLocked } from '@/lib/builtin-fields';

export type Rules = Record<string, { hidden?: boolean; ar?: string; en?: string }>;

export function WindowRules({ form, children }: { form: string; children: React.ReactNode }) {
  const { t, lang } = useI18n();
  const [rules, setRules] = useState<Rules>({});
  useEffect(() => {
    let live = true;
    api<{ rules?: Rules }>(`/admin/form-extras/${form}`, { cache: 'no-store' }).then((r) => { if (live) setRules(r.rules ?? {}); }).catch(() => {});
    return () => { live = false; };
  }, [form]);
  const byLabel = Object.fromEntries((BUILTIN_FIELDS[form] ?? []).flatMap((b) => {
    const r = rules[builtinId(b)];
    if (!r) return [];
    const label = typeof b === 'string' ? t(b) : b[lang === 'ar' ? 0 : 1];
    return [[label, { hidden: r.hidden && !isLocked(b), label: (lang === 'ar' ? r.ar : r.en) || undefined }]];
  }));
  return <FieldRules.Provider value={byLabel}>{children}</FieldRules.Provider>;
}
