'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, downloadStream } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { Button, Center, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm';
import { useL } from '@/components/admin/forms/shared';

const kb = (n: number) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${Math.max(0, Math.round(n))} B`);
interface Backup { filesCount?: number; filesTotalBytes?: number; id: string; createdAt: string; trigger: string; by: string | null; ok: boolean; tables?: number; rows?: number; dbBytes?: number; filesFile?: string | null; filesBytes?: number; filesNote?: string; encrypted: boolean; durationMs: number }
interface BackupStatus { store?: 's3' | 'disk'; persistent?: boolean; dir: string; running: boolean; encrypted: boolean; automatic: boolean; intervalHours: number; keep: number; filesDriver: string }

type Kind = 'db' | 'files' | 'all';

export function BackupsAdmin() {
  const L = useL();
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [data, setData] = useState<{ status: BackupStatus; data: Backup[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api<{ status: BackupStatus; data: Backup[] }>('/admin/backups').then(setData).catch((e) => toast(e.message, 'err')); }, [toast]);
  useEffect(load, [load]);
  const create = async () => { setBusy(true); try { await api('/admin/backups', { method: 'POST' }); toast(L('تم إنشاء النسخة الاحتياطية', 'Backup created')); load(); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  // the download in progress (one per button): its button is disabled and says what is happening, with the bytes received so far
  const [dl, setDl] = useState<Record<string, number | null>>({});
  const [saved, setSaved] = useState<string[]>([]);
  const [asking, setAsking] = useState('');
  const [split, setSplit] = useState<{ id: string; kind: Kind; parts: number } | null>(null);
  const get = async (b: Backup, kind: Kind, part = 1, parts = 1) => {
    const k = `${b.id}:${kind}:${part}`;
    if (k in dl) return;
    setDl((d) => ({ ...d, [k]: 0 }));
    const done = () => setDl((d) => { const n = { ...d }; delete n[k]; return n; });
    const fileName = `${b.id}-${kind === 'all' ? 'full' : kind}${parts > 1 ? `-part${part}of${parts}` : ''}.zip`;
    try {
      const r = await downloadStream(`/admin/backups/${b.id}/${kind}`, { part }, fileName, (bytes) => setDl((d) => (k in d ? { ...d, [k]: bytes } : d)));
      if (r === 'saved') { setSaved((x) => [...x, k]); toast(L('تم حفظ الملف', 'File saved')); }
      else if (r === 'started') { toast(L('بدأ التنزيل: تابعه من قائمة تنزيلات المتصفح', 'Download started: follow it in your browser\'s downloads')); await new Promise((ok) => setTimeout(ok, 3000)); }
    } catch (e: any) { toast(e.message, 'err'); } finally { done(); }
  };
  /** files / both: ask how many parts first; one part downloads at once, several are listed to download one by one */
  const pick = async (b: Backup, kind: Kind) => {
    if (kind === 'db') return get(b, kind);
    setAsking(`${b.id}:${kind}`);
    try {
      const { parts } = await api<{ parts: number }>(`/admin/backups/${b.id}/plan`, { params: { kind }, cache: 'no-store' });
      if (parts > 1) setSplit({ id: b.id, kind, parts });
      else { setSplit(null); await get(b, kind); }
    } catch (e: any) { toast(e.message, 'err'); } finally { setAsking(''); }
  };
  /** a download button: while busy it is disabled and shows the megabytes received */
  const dlBtn = (b: Backup, kind: Kind, label: string, part = 1, parts = 1) => {
    const k = `${b.id}:${kind}:${part}`;
    const on = k in dl || (parts === 1 && asking === `${b.id}:${kind}`);
    return (
      <Button key={k} size="sm" variant="outline" disabled={on} aria-busy={on} onClick={() => (parts > 1 ? get(b, kind, part, parts) : pick(b, kind))}>
        {on ? <span className="inline-flex items-center gap-1.5"><Spinner />{L('جارٍ التنزيل…', 'Downloading…')}{dl[k] ? <span dir="ltr" className="text-[11px] text-gray-500">{kb(dl[k] as number)}</span> : null}</span> : `${saved.includes(k) ? '✓ ' : ''}${label}`}
      </Button>
    );
  };
  const del = async (b: Backup) => { if (!(await confirm({ danger: true, message: L('حذف هذه النسخة؟', 'Delete this backup?') }))) return; try { await api(`/admin/backups/${b.id}`, { method: 'DELETE' }); load(); } catch (e: any) { toast(e.message, 'err'); } };
  if (!data) return <Center><Spinner /></Center>;
  const st = data.status;
  return (
    <div className="space-y-4">
      {st.persistent === false && (
        <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm leading-7 text-red-800 ring-1 ring-red-200">
          <p className="font-bold">{L('⚠ النسخ الاحتياطية تُحفظ على قرص الحاوية المؤقت وتُمحى عند كل إعادة نشر أو إعادة تشغيل.', '⚠ Backups are stored on the container\'s temporary disk and are erased at every redeploy or restart.')}</p>
          <p>{L(`اربط Volume دائماً بالمسار ${st.dir} (أو غيّر BACKUP_DIR إلى مسار مربوط بـ Volume) ثم أعد التشغيل. نزّل نسخك الحالية الآن قبل ذلك.`, `Mount a persistent volume at ${st.dir} (or point BACKUP_DIR at a mounted volume) and restart. Download your current backups first.`)}</p>
        </div>
      )}
      {can('backups.create') && <Button disabled={busy || st.running} onClick={create}>{busy ? L('جارٍ النسخ…', 'Backing up…') : L('إنشاء نسخة احتياطية الآن', 'Back up now')}</Button>}
      {split && (() => {
        const b = data.data.find((x) => x.id === split.id);
        return b ? (
          <div className="rounded-2xl bg-primary/5 p-4 ring-1 ring-primary/20">
            <p className="mb-1 text-sm font-bold text-secondary">{split.kind === 'all' ? L('الاثنان معاً', 'Both') : L('الملفات فقط', 'Files only')} — <span dir="ltr">{b.id}</span></p>
            <p className="mb-3 text-xs leading-6 text-gray-600">{L('نزّل كل الأجزاء ثم فك ضغطها في المجلد نفسه. إذا انقطع جزء، أعد تنزيله وحده.', 'Download every part, then extract them all into the same folder. If a part is cut off, download only that part again.')}</p>
            <div className="flex flex-wrap gap-1.5">{Array.from({ length: split.parts }, (_, n) => dlBtn(b, split.kind, `${L('الجزء', 'Part')} ${n + 1}/${split.parts}`, n + 1, split.parts))}</div>
          </div>
        ) : null;
      })()}
      <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="bg-canvas text-xs text-gray-600"><tr><th className="p-3 text-start">{L('النسخة', 'Backup')}</th><th className="p-3 text-start">{L('التاريخ', 'Date')}</th><th className="p-3 text-start">{L('المحتوى', 'Content')}</th><th className="p-3 text-start">{L('الحجم', 'Size')}</th><th className="p-3" /></tr></thead>
          <tbody className="divide-y divide-line bg-white">
            {data.data.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-gray-500">{L('لا توجد نسخ', 'No backups yet')}</td></tr>}
            {data.data.map((b) => (
              <tr key={b.id}>
                <td className="p-3"><span dir="ltr" className="text-xs">{b.id}</span><br /><span className="text-xs text-gray-500">{b.trigger === 'manual' ? `${L('يدوي', 'Manual')}${b.by ? ` — ${b.by}` : ''}` : L('تلقائي', 'Automatic')}</span></td>
                <td className="p-3">{fmtDate(lang, b.createdAt, true)}</td>
                <td className="p-3 text-xs">{b.ok ? <>{b.tables} {L('جدول', 'tables')} · {b.rows} {L('سجل', 'rows')}{b.filesCount !== undefined ? ` · ${b.filesCount} ${L('ملف', 'files')}` : ''}</> : <span className="text-red-600">{L('فشلت', 'Failed')}</span>}</td>
                <td className="p-3 text-xs">{b.ok ? (() => {
                  // the real size: the database dump + every uploaded file the backup covers (measured when it was made)
                  const files = b.filesTotalBytes ?? b.filesBytes ?? 0;
                  return <><span className="block text-sm font-bold text-secondary" dir="ltr">{kb((b.dbBytes ?? 0) + files)}</span><span className="block text-gray-500">{L('قاعدة البيانات', 'Database')} {kb(b.dbBytes ?? 0)}{files > 0 ? ` + ${L('الملفات', 'files')} ${kb(files)}` : ''}</span></>;
                })() : '—'}</td>
                <td className="p-3"><span className="flex flex-wrap justify-end gap-1">
                  {b.ok && can('backups.download') && <>
                    {dlBtn(b, 'db', L('قاعدة البيانات فقط', 'Database only'))}
                    {dlBtn(b, 'files', L('الملفات فقط', 'Files only'))}
                    {dlBtn(b, 'all', L('الاثنان معاً', 'Both'))}
                  </>}
                  {can('backups.delete') && <Button size="sm" variant="danger" onClick={() => del(b)}>{L('حذف', 'Delete')}</Button>}
                </span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
