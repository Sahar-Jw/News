'use client';
import { currentLang } from '@/lib/lang';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, download } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { Clip } from '@/components/ui/clip';

import { tr } from '@/lib/lang';
import { useExtraColumns } from './extra-columns';
export interface Col<T> {
  /** also the export key understood by the API */
  key: string;
  label: string;
  render?: (row: T) => React.ReactNode;
  /** plain text used for printing */
  text?: (row: T) => string;
  /** false = never offered in export/print (e.g. computed cells) */
  exportable?: boolean;
  /** kept for older callers: there is no per-column search box any more (each page offers its own filters above the table) */
  searchable?: boolean;
  /** date columns are searched as YYYY-MM-DD text */
  type?: 'date';
}
export interface FilterDef {
  key: string;
  label: string;
  options: { value: string; label: string }[];
}
/** the same "shown on the site / hidden" filter for every table whose rows can be switched on and off */
export const visibleFilter = (t: (k: string) => string): FilterDef => ({ key: 'visible', label: t('faq.active'), options: [{ value: '1', label: t('sub.yes') }, { value: '0', label: t('sub.no') }] });
interface Meta { page: number; total: number; totalPages: number; from: number; to: number }

interface Props<T> {
  endpoint: string;
  columns: Col<T>[];
  baseParams?: Record<string, string>;
  filters?: FilterDef[];
  dateFilter?: boolean;
  rowActions?: (row: T, reload: () => void) => React.ReactNode;
  /** enable row selection + bulk delete (path relative to API, receives {ids}) */
  bulkDelete?: { path: string; can: boolean };
  exportable?: boolean;
  toolbar?: React.ReactNode;
  refreshKey?: number;
  exportName?: string;
  /** called with every page of rows once it is loaded (a table that adds columns for what the rows hold) */
  onRows?: (rows: T[]) => void;
  /** windows (Settings -> Forms) whose added inputs get their own columns */
  extras?: string[];
}

export function DataTable<T extends { id: number }>({ extras, endpoint, columns: own, baseParams, filters = [], dateFilter, rowActions, bulkDelete, exportable = true, toolbar, refreshKey = 0, exportName = 'export', onRows }: Props<T>) {
  const { t, lang, dir } = useI18n();
  const toast = useToast();
  const [rows, setRows] = useState<T[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState('10');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [fv, setFv] = useState<Record<string, string>>({});
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [bump, setBump] = useState(0);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [colMenu, setColMenu] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false); // phones: the filters sit in a drawer opened by one button
  const menuRef = useRef<HTMLDivElement>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const timer = useRef<any>(null);
  const added = useExtraColumns<T>(extras, rows);
  const at = own.findIndex((c) => c.key === '_actions');
  const columns = at < 0 ? [...own, ...added] : [...own.slice(0, at), ...added, ...own.slice(at)];

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { setDq(q); setPage(1); }, 350);
    return () => clearTimeout(timer.current);
  }, [q]);

  useEffect(() => {
    if (!colMenu) return;
    const close = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setColMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [colMenu]);

  const params = useCallback(() => {
    return { ...baseParams, ...fv, q: dq, from, to };
  }, [baseParams, fv, dq, from, to]);

  // every request gets a number: an answer that is no longer the latest one (a slow first page arriving after page 2 was asked for) is dropped
  const reqId = useRef(0);
  const load = useCallback(async () => {
    const mine = ++reqId.current;
    setLoading(true);
    try {
      // filtering, paging and permissions are all enforced by the server
      const r = await api<{ data: T[]; meta: Meta }>(endpoint, { params: { ...params(), page, limit } });
      if (mine !== reqId.current) return;
      setRows(r.data ?? []);
      onRows?.(r.data ?? []);
      setMeta(r.meta);
      setError('');
      setSel(new Set());
    } catch (e: any) {
      if (mine !== reqId.current) return;
      setRows([]);
      setError(e?.message || (currentLang() === 'ar' ? 'تعذّر تحميل البيانات' : 'The data could not be loaded')); // stays on screen (a toast vanishes and left a silent empty table)
      toast(e.message, 'err');
    } finally {
      if (mine === reqId.current) setLoading(false);
    }
  }, [endpoint, params, page, limit, toast]);

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [load, refreshKey, bump]);

  const shown = columns.filter((c) => !hidden.has(c.key));
  const toggleCol = (k: string) => setHidden((h) => { const n = new Set(h); n.has(k) ? n.delete(k) : n.add(k); return n; });
  /** what is visible in the table is what gets exported / printed */
  const expCols = shown.filter((c) => c.exportable !== false && c.key !== '_actions').map((c) => c.key);
  const exportable_ = columns;

  const doExport = async (format: 'csv' | 'xlsx') => {
    if (!expCols.length) return toast(t('tbl.needColumn'), 'err');
    try {
      await download(`${endpoint}/export`, { ...params(), format, columns: expCols.join(','), lang }, `${exportName}.${format}`);
    } catch (e: any) { toast(e.message, 'err'); }
  };

  const doPrint = async () => {
    if (!expCols.length) return toast(t('tbl.needColumn'), 'err');
    try {
      const all = await api<{ data: T[] }>(endpoint, { params: { ...params(), limit: 'all' } });
      const cols = exportable_.filter((c) => expCols.includes(c.key));
      const cell = (c: Col<T>, r: T) => String(c.text ? c.text(r) : (r as any)[c.key] ?? '').replace(/[<>&]/g, (m) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[m] as string));
      const html = `<html dir="${dir}" lang="${lang}"><head><meta charset="utf-8"><title>${exportName}</title><style>body{font-family:Cairo,Tahoma,Arial,sans-serif;padding:16px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #999;padding:5px 7px;text-align:start}th{background:#eee}</style></head><body><h3>${exportName}</h3><table><thead><tr><th>#</th>${cols.map((c) => `<th>${c.label}</th>`).join('')}</tr></thead><tbody>${all.data.map((r, i) => `<tr><td>${i + 1}</td>${cols.map((c) => `<td>${cell(c, r)}</td>`).join('')}</tr>`).join('')}</tbody></table></body></html>`;
      const w = window.open('', '_blank');
      if (!w) return toast(tr('منع المتصفح فتح النافذة، اسمح بالنوافذ المنبثقة لهذا الموقع', 'Popup blocked, allow pop-ups for this site'), 'err');
      w.document.write(html);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 300);
    } catch (e: any) { toast(e.message, 'err'); }
  };

  const del = async () => {
    try {
      await api(bulkDelete!.path, { method: 'POST', body: { ids: [...sel] } });
      toast(t('app.deleted'));
      setConfirmDel(false);
      setBump((b) => b + 1);
    } catch (e: any) { toast(e.message, 'err'); setConfirmDel(false); }
  };

  const allOnPage = rows.length > 0 && rows.every((r) => sel.has(r.id));
  const hasFilters = filters.length > 0 || !!dateFilter;
  const activeCount = Object.values(fv).filter(Boolean).length + (from ? 1 : 0) + (to ? 1 : 0);
  const skip = meta ? meta.from - 1 : 0;

  return (
    <div className="space-y-3">
      <div className="no-print rounded-2xl border border-line bg-white p-3 shadow-card">
        {/* row 1: search (+ the filters button on phones) and, on wider screens, the page size and the actions */}
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('tbl.search')} aria-label={t('tbl.search')} className={`${inputCls} min-w-0 flex-1 basis-full sm:basis-56`} />
          {hasFilters && (
            <Button size="sm" variant={activeCount ? 'primary' : 'outline'} className="md:hidden" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
              {lang === 'ar' ? 'تصفية' : 'Filters'}{activeCount > 0 && ` (${activeCount})`} {filtersOpen ? '▴' : '▾'}
            </Button>
          )}
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <span className="whitespace-nowrap">{t('tbl.pageSize')}</span>
            <select value={limit} onChange={(e) => { setLimit(e.target.value); setPage(1); }} className="rounded-lg border px-2 py-2">
              {['10', '20', '50', '100', 'all'].map((n) => <option key={n} value={n}>{n === 'all' ? t('app.all') : n}</option>)}
            </select>
          </label>
          <div className="flex w-full flex-wrap items-center gap-2 md:ms-auto md:w-auto">
            {bulkDelete?.can && sel.size > 0 && <Button variant="danger" size="sm" onClick={() => setConfirmDel(true)}>{t('tbl.deleteSelected')} ({sel.size})</Button>}
            {exportable && (
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-amber-100 p-1">
                <Button size="sm" variant="ghost" onClick={() => doExport('xlsx')}>{t('tbl.exportXlsx')}</Button>
                <Button size="sm" variant="ghost" onClick={() => doExport('csv')}>{t('tbl.exportCsv')}</Button>
                <Button size="sm" variant="ghost" onClick={doPrint}>{t('tbl.print')}</Button>
              </div>
            )}
            <div className="relative" ref={menuRef}>
              <Button size="sm" variant="outline" onClick={() => setColMenu((o) => !o)} aria-expanded={colMenu}>{t('tbl.customize')} ▾</Button>
              {colMenu && (
                <div className="absolute end-0 top-full z-30 mt-1 max-h-72 w-[min(18rem,calc(100vw-3rem))] overflow-y-auto rounded-lg border bg-white p-2 shadow-lg">
                  {columns.filter((c) => c.key !== '_actions').map((c) => (
                    <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-gray-50">
                      <input type="checkbox" checked={!hidden.has(c.key)} onChange={() => toggleCol(c.key)} />
                      <span>{c.label}</span>
                      {exportable && c.exportable === false && <span className="ms-auto text-[10px] text-gray-400">{t('tbl.noExport')}</span>}
                    </label>
                  ))}
                </div>
              )}
            </div>
            {toolbar}
          </div>
        </div>

        {/* row 2: the filters. Phones: a tidy 2-column grid inside the drawer; desktop: one wrapping row */}
        {hasFilters && (
          <div className={`${filtersOpen ? 'grid' : 'hidden'} mt-3 grid-cols-2 gap-2 border-t border-line pt-3 md:flex md:flex-wrap md:items-end`}>
            {filters.map((f) => (
              <label key={f.key} className="flex min-w-0 flex-col gap-1 text-xs text-gray-500 md:w-44">
                <span className="truncate">{f.label}</span>
                <select value={fv[f.key] ?? ''} onChange={(e) => { setFv({ ...fv, [f.key]: e.target.value }); setPage(1); }} className={`${inputCls} w-full`}>
                  <option value="">{t('app.all')}</option>
                  {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            ))}
            {dateFilter && (
              <>
                <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-500 md:w-40"><span>{t('tbl.from')}</span><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className={`${inputCls} w-full`} /></label>
                <label className="flex min-w-0 flex-col gap-1 text-xs text-gray-500 md:w-40"><span>{t('tbl.to')}</span><input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} className={`${inputCls} w-full`} /></label>
              </>
            )}
            {activeCount > 0 && (
              <Button size="sm" variant="ghost" className="col-span-2 justify-self-start md:col-span-1" onClick={() => { setFv({}); setFrom(''); setTo(''); setPage(1); }}>✕ {lang === 'ar' ? 'مسح التصفية' : 'Clear filters'}</Button>
            )}
          </div>
        )}
      </div>

      {/* phones: every row is a card (label: value), no sideways scrolling */}
      <div className="space-y-3 md:hidden">
        {loading ? <Center><Spinner /></Center>
          : error ? <div role="alert" className="rounded-2xl bg-white p-6 text-center text-red-600 shadow-card">{error}<div><Button className="mt-3" size="sm" variant="outline" onClick={() => setBump((b) => b + 1)}>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</Button></div></div>
          : rows.length === 0 ? <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-card">{t('tbl.noRows')}</p>
          : rows.map((r, i) => (
            <article key={r.id} className="rounded-2xl border border-line bg-white p-3 shadow-card">
              <div className="flex flex-wrap items-center gap-2 border-b border-line pb-2">
                {bulkDelete?.can && <input type="checkbox" aria-label={t('tbl.selectAll')} checked={sel.has(r.id)} onChange={(e) => { const n = new Set(sel); e.target.checked ? n.add(r.id) : n.delete(r.id); setSel(n); }} />}
                <span className="text-xs font-semibold text-gray-400">#{skip + i + 1}</span>
                {rowActions && <div className="ms-auto flex flex-wrap items-center gap-1">{rowActions(r, () => setBump((b) => b + 1))}</div>}
              </div>
              <dl className="mt-2 space-y-1.5 text-sm">
                {shown.map((c) => (
                  <div key={c.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
                    <dt className="text-xs text-gray-500">{c.label}</dt>
                    <dd className="min-w-0"><Clip className="max-w-full">{c.render ? c.render(r) : String((r as any)[c.key] ?? '') || '—'}</Clip></dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
      </div>

      {/* wide tables scroll sideways inside this box (columns are never squeezed); the header stays on top while scrolling down */}
      <div className="hidden max-h-[75vh] overflow-auto rounded-2xl border border-line bg-white shadow-card md:block">
        <table className="w-full text-sm">
          <thead className="text-start text-xs uppercase text-ink/70 [&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-[color-mix(in_srgb,var(--primary)_6%,white)]">
            <tr>
              <th className="w-10 px-3 py-3 text-start">{t('tbl.no')}</th>
              {bulkDelete?.can && <th className="w-16 px-3"><input type="checkbox" aria-label={t('tbl.selectAll')} checked={allOnPage} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>}
              {rowActions && <th className="px-3 text-start">{t('app.actions')}</th>}
              {shown.map((c) => <th key={c.key} className="px-3 py-3 text-start align-bottom font-semibold"><div className="w-max max-w-[14rem]">{c.label}</div></th>)}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={99}><Center><Spinner /></Center></td></tr>
            ) : error ? (
              <tr><td colSpan={99} className="py-10 text-center text-red-600"><div role="alert">{error}</div><Button className="mt-3" size="sm" variant="outline" onClick={() => setBump((b) => b + 1)}>{lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</Button></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={99} className="py-10 text-center text-gray-500">{t('tbl.noRows')}</td></tr>
            ) : rows.map((r, i) => (
              <tr key={r.id} className="border-t border-line transition-colors odd:bg-white even:bg-primary/[0.02] hover:bg-primary/[0.06]">
                <td className="align-top px-3 py-2 text-gray-500">{skip + i + 1}</td>
                {bulkDelete?.can && <td className="align-top px-3 py-2"><input type="checkbox" checked={sel.has(r.id)} onChange={(e) => { const n = new Set(sel); e.target.checked ? n.add(r.id) : n.delete(r.id); setSel(n); }} /></td>}
                {rowActions && <td className="align-top whitespace-nowrap px-3 py-2">{rowActions(r, () => setBump((b) => b + 1))}</td>}
                {shown.map((c) => <td key={c.key} className="px-3 py-2 align-top"><Clip>{c.render ? c.render(r) : String((r as any)[c.key] ?? '')}</Clip></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-3 pt-4 text-sm text-gray-600">
        <div>{meta && `${t('tbl.showing')} ${meta.from}–${meta.to} ${t('tbl.of')} ${meta.total}`}</div>
        {limit !== 'all' && meta && (() => {
          const last = meta.totalPages;
          const start = Math.max(1, Math.min(page - 2, last - 4));
          const nums = Array.from({ length: Math.min(5, last) }, (_, k) => start + k);
          return (
            <div className="flex flex-wrap items-center gap-1">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(1)}>{t('tbl.first')}</Button>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t('app.prev')}</Button>
              {nums.map((n) => <Button key={n} size="sm" variant={n === page ? 'primary' : 'outline'} onClick={() => setPage(n)}>{n}</Button>)}
              <Button size="sm" variant="outline" disabled={page >= last} onClick={() => setPage(page + 1)}>{t('app.next')}</Button>
              <Button size="sm" variant="outline" disabled={page >= last} onClick={() => setPage(last)}>{t('tbl.last')}</Button>
            </div>
          );
        })()}
      </div>

      <Modal open={confirmDel} onClose={() => setConfirmDel(false)} title={t('app.confirm')}>
        <p className="mb-5">{t('tbl.confirmDelete')}</p>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirmDel(false)}>{t('app.cancel')}</Button><Button variant="danger" onClick={del}>{t('app.delete')}</Button></div>
      </Modal>
    </div>
  );
}
