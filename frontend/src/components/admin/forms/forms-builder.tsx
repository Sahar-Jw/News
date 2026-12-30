'use client';
import { BuiltinFieldsDialog } from '@/components/admin/builtin-fields-dialog';
import { FORM_GROUPS, formGroupKey } from '@/lib/form-groups';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { type FormDef, useL, LAYOUT_TYPES } from '@/components/admin/forms/shared';
import { FormDialog } from '@/components/admin/forms/form-dialog';

export function FormsBuilderAdmin() {
  const L = useL();
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<FormDef[] | null>(null);
  const [edit, setEdit] = useState<FormDef | null>(null);
  const load = useCallback(() => { api<FormDef[]>('/admin/forms').then(setRows).catch((e) => toast(e.message, 'err')); }, [toast]);
  useEffect(load, [load]);
  const [page, setPage] = useState('');
  const [builtin, setBuiltin] = useState<FormDef | null>(null);
  const [q, setQ] = useState('');

  const open = async (r: FormDef) => { try { setEdit(await api<FormDef>(`/admin/forms/${r.id}`)); } catch (e: any) { toast(e.message, 'err'); } };
  if (!rows) return <Center><Spinner /></Center>;
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{L('اختر نموذجاً لإضافة حقول جديدة أو حذف حقول أو تعديلها، مع اختيار نوع كل حقل.', 'Pick a form to add, delete or edit its inputs and choose the type of each.')}</p>
      {(() => {
        const title = (r: FormDef) => (lang === 'en' && r.titleEn) || r.titleAr;
        const needle = q.trim().toLowerCase();
        const groups = FORM_GROUPS.map((g) => ({ ...g, forms: rows.filter((r) => formGroupKey(r.slug) === g.key) })).filter((g) => g.forms.length);
        const shown = groups
          .filter((g) => !page || g.key === page)
          .map((g) => ({ ...g, forms: g.forms.filter((r) => !needle || `${r.titleAr} ${r.titleEn ?? ''}`.toLowerCase().includes(needle)) }))
          .filter((g) => g.forms.length);
        const chip = (key: string, label: string, n: number) => (
          <button key={key} type="button" aria-pressed={page === key} onClick={() => setPage(key)}
            className={`rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition ${page === key ? 'bg-primary text-white ring-primary' : 'bg-white text-secondary ring-line hover:bg-primary/10'}`}>
            {label} <span className="opacity-70">({n})</span>
          </button>
        );
        return (
          <>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('ابحث باسم النموذج', 'Search by form name')} aria-label={L('بحث', 'Search')} className={`${inputCls} max-w-sm`} />
            <div className="flex flex-wrap gap-2" role="group" aria-label={L('الصفحة', 'Page')}>
              {chip('', L('كل الصفحات', 'All pages'), rows.length)}
              {groups.map((g) => chip(g.key, L(g.ar, g.en), g.forms.length))}
            </div>
            {shown.length === 0 && <p className="rounded-2xl p-6 text-center text-sm text-gray-500 ring-1 ring-line">{L('لا توجد نماذج', 'No forms')}</p>}
            {shown.map((g) => (
              <section key={g.key} className="overflow-hidden rounded-2xl ring-1 ring-line">
                <h3 className="bg-canvas px-4 py-2.5 text-sm font-extrabold text-secondary">{L(g.ar, g.en)}</h3>
                <ul className="divide-y divide-line bg-white">
                  {g.forms.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1 text-sm font-bold">{title(r)}</span>
                      <span className="text-xs text-gray-500">{r.fields.filter((f) => !LAYOUT_TYPES.includes(f.type)).length} {r.slug.startsWith('admin-') ? L('حقول مضافة', 'added inputs') : L('حقول', 'inputs')}</span>
                      {r.slug.startsWith('admin-') && can('forms.update') && <Button size="sm" variant="outline" onClick={() => setBuiltin(r)}>{L('الحقول الأساسية', 'Built-in inputs')}</Button>}
                      <Button size="sm" variant="outline" onClick={() => open(r)}>{can('forms.update') ? L('تعديل', 'Edit') : L('عرض', 'View')}</Button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        );
      })()}
      {builtin && <BuiltinFieldsDialog form={builtin.slug.slice(6)} title={(lang === 'en' && builtin.titleEn) || builtin.titleAr} onClose={() => setBuiltin(null)} />}
      {edit && <FormDialog initial={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}
