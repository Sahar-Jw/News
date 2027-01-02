'use client';
import { createContext, useEffect, useRef, useState } from 'react';
import { api, saveHooks, type SaveHook } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { FieldRules } from '@/components/ui/ui';
import { BUILTIN_FIELDS, builtinId, canRequire, isLocked } from '@/lib/builtin-fields';
import { ROUTES } from '@/components/admin/extra-routes';

export type Rules = Record<string, { hidden?: boolean; required?: boolean; order?: number; ar?: string; en?: string }>;

/** all the rules of the window, for the added inputs (their order) */
export const WindowRulesContext = createContext<Rules>({});

/** Applies what was set in Settings -> Forms to the inputs of one dashboard window. */
export function WindowRules({ form, children }: { form: string; children: React.ReactNode }) {
  const { t, lang } = useI18n();
  const [rules, setRules] = useState<Rules>({});
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    api<{ rules?: Rules }>(`/admin/form-extras/${form}`, { cache: 'no-store' }).then((r) => { if (live) setRules(r.rules ?? {}); }).catch(() => {});
    return () => { live = false; };
  }, [form]);

  // built-in inputs made required: checked before the record is saved
  useEffect(() => {
    const route = ROUTES[form as keyof typeof ROUTES];
    if (!route) return;
    const hook: SaveHook = {
      matches: (method, path) => (method === 'POST' || method === 'PATCH') && route.test(path),
      check: async () => {
        for (const el of box.current?.querySelectorAll<HTMLElement>('[data-required]') ?? []) {
          const inputs = [...el.querySelectorAll<HTMLInputElement>('input:not([type=file]):not([type=checkbox]):not([type=radio]), select, textarea')];
          if (inputs.length && inputs.every((i) => !i.value.trim())) {
            inputs[0].focus();
            throw new Error(lang === 'ar' ? `الحقل "${el.dataset.required}" مطلوب` : `"${el.dataset.required}" is required`);
          }
        }
      },
      done: async () => {},
    };
    saveHooks.add(hook);
    return () => { saveHooks.delete(hook); };
  }, [form, lang]);

  const byLabel = Object.fromEntries((BUILTIN_FIELDS[form] ?? []).flatMap((b) => {
    const r = rules[builtinId(b)];
    if (!r) return [];
    const label = typeof b === 'string' ? t(b) : b[lang === 'ar' ? 0 : 1];
    return [[label, { hidden: r.hidden && !isLocked(b), required: r.required && canRequire(b) && !isLocked(b), order: r.order, label: (lang === 'ar' ? r.ar : r.en) || undefined }]];
  }));
  const ordered = Object.values(rules).some((r) => r.order);
  return (
    <WindowRulesContext.Provider value={rules}>
      <FieldRules.Provider value={byLabel}>
        <div ref={box} className={ordered ? 'rules-ordered' : undefined}>{children}</div>
      </FieldRules.Provider>
    </WindowRulesContext.Provider>
  );
}
