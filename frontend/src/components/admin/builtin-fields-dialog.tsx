'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Modal, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { BUILTIN_FIELDS, builtinId, isLocked } from '@/lib/builtin-fields';
import type { Rules } from './window-rules';

/** show, hide or rename the built-in inputs of one window */
export function BuiltinFieldsDialog({ form, title, onClose }: { form: string; title: string; onClose: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const L = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const [rules, setRules] = useState<Rules | null>(null);
  useEffect(() => { api<{ rules?: Rules }>(`/admin/form-extras/${form}`, { cache: 'no-store' }).then((r) => setRules(r.rules ?? {})).catch((e) => toast(e.message, 'err')); }, [form, toast]);
  const patch = (id: string, v: Rules[string]) => setRules((o) => ({ ...o, [id]: { ...o?.[id], ...v } }));
  const save = async () => {
    try { await api(`/admin/form-extras/${form}/rules`, { method: 'PUT', body: { rules } }); toast(L('تم الحفظ', 'Saved')); onClose(); } catch (e: any) { toast(e.message, 'err'); }
  };
  return (
    <Modal open onClose={onClose} title={`${L('الحقول الأساسية', 'Built-in inputs')} — ${title}`} wide>
      {rules && (
        <ul className="space-y-3">
          {(BUILTIN_FIELDS[form] ?? []).map((b) => {
            const id = builtinId(b);
            const label = typeof b === 'string' ? t(b) : b[lang === 'ar' ? 0 : 1];
            return (
              <li key={id} className="grid gap-2 rounded-xl p-3 ring-1 ring-line sm:grid-cols-3 sm:items-center">
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" className="h-4 w-4" disabled={isLocked(b)} checked={isLocked(b) || !rules[id]?.hidden} onChange={(e) => patch(id, { hidden: !e.target.checked })} />
                  {label}{isLocked(b) && <span className="text-xs font-normal text-gray-500">({L('إلزامي', 'required')})</span>}
                </label>
                <input dir="rtl" maxLength={120} className={inputCls} placeholder={L('اسم جديد (عربي)', 'New name (Arabic)')} value={rules[id]?.ar ?? ''} onChange={(e) => patch(id, { ar: e.target.value })} />
                <input dir="ltr" maxLength={120} className={inputCls} placeholder={L('اسم جديد (إنجليزي)', 'New name (English)')} value={rules[id]?.en ?? ''} onChange={(e) => patch(id, { en: e.target.value })} />
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>{t('app.cancel')}</Button><Button type="button" disabled={!rules} onClick={save}>{t('app.save')}</Button></div>
    </Modal>
  );
}
