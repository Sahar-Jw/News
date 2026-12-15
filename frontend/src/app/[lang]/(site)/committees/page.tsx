'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, fileUrl, onSiteChange } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useToast } from '@/components/ui/toast';
import { Center } from '@/components/ui/ui';
import { CardGridSkeleton } from '@/components/ui/skeletons';
import dynamic from 'next/dynamic';
import { ConfirmDelete, ItemActions, ManageBtn, PageManageBar } from '@/components/site/page-manage-bar';
const CommitteeDialog = dynamic(() => import('@/components/admin/committees-admin').then((m) => m.CommitteeDialog), { ssr: false });
import { CategoryNews } from '@/components/site/category-news';

type Group = 'specialized' | 'sectoral';
interface Card { id: number; group?: Group; name: string; summary: string; chairName: string; tags: string[]; logoUrl: string | null }

/** Committees and sectors, with a search by name. */
export default function CommitteesPage() {
  const { lang, t, href } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [all, setAll] = useState<Card[] | null>(null);
  const [group, setGroup] = useState<Group>('sectoral');
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [chair, setChair] = useState('');
  const [sort, setSort] = useState<'order' | 'az' | 'za'>('order');
  // manager tools: the committee window (id = committee being edited, none = a new one) and the committee waiting for the delete confirmation
  const [dialog, setDialog] = useState<{ id?: number } | null>(null);
  const [ask, setAsk] = useState<Card | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((quiet = false) => {
    if (!quiet) setAll(null);
    api<Card[]>('/public/committees', { params: { lang }, cache: 'no-store' }).then(setAll).catch(() => { if (!quiet) setAll([]); });
  }, [lang]);
  useEffect(() => { load(); }, [load]);
  // a change made in the window below (or in another tab) shows up at once
  useEffect(() => onSiteChange(() => load(true)), [load]);

  const mayAdd = can('committees.create');
  const mayEdit = can('committees.update') && can('committees.read');
  const mayDelete = can('committees.delete');
  const remove = async () => {
    if (!ask) return;
    setBusy(true);
    try {
      await api(`/admin/committees/${ask.id}`, { method: 'DELETE' });
      toast(t('app.deleted'));
      setAsk(null);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  const needle = q.trim().toLowerCase();
  // the lists of the filters come from the committees themselves
  const inGroup = useMemo(() => (all ?? []).filter((c) => (c.group ?? 'sectoral') === group), [all, group]);
  const counts = useMemo(() => ({ specialized: (all ?? []).filter((c) => c.group === 'specialized').length, sectoral: (all ?? []).filter((c) => c.group !== 'specialized').length }), [all]);
  const tags = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of inGroup) for (const x of c.tags) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], lang)).map(([x]) => x);
  }, [inGroup, lang]);
  const chairs = useMemo(() => [...new Set(inGroup.map((c) => c.chairName).filter(Boolean))].sort((a, b) => a.localeCompare(b, lang)), [inGroup, lang]);
  const items = useMemo(() => {
    // the search looks at the name, the summary, the chair and the activity tags (the filters below narrow the result further)
    const list = inGroup.filter((c) =>
      (!needle || [c.name, c.summary, c.chairName, ...c.tags].some((v) => v.toLowerCase().includes(needle)))
      && (!tag || c.tags.includes(tag))
      && (!chair || c.chairName === chair));
    return sort === 'order' ? list : [...list].sort((a, b) => (sort === 'az' ? 1 : -1) * a.name.localeCompare(b.name, lang));
  }, [inGroup, needle, tag, chair, sort, lang]);
  const filtered = !!(needle || tag || chair || sort !== 'order');
  const switchGroup = (g: Group) => { setGroup(g); setTag(''); setChair(''); setQ(''); setSort('order'); };
  const reset = () => { setQ(''); setTag(''); setChair(''); setSort('order'); };
  const sel = 'h-10 rounded-full border border-line bg-white px-4 text-sm outline-none focus:border-primary';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 text-center">
        <h1 className="text-2xl font-extrabold text-secondary">{t('cm.title')}</h1>
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true"><span className="h-1 w-10 rounded-full bg-primary" /><span className="h-1 w-2 rounded-full bg-primary/50" /><span className="h-1 w-1 rounded-full bg-primary/25" /></div>
      </header>
      <PageManageBar show={mayAdd || mayEdit || mayDelete} settingsUrl={can('committees.read') ? '/admin/settings?page=committees&tab=committees' : undefined}>
        {mayAdd && <ManageBtn onClick={() => setDialog({})}>＋ {t('cm.add')}</ManageBtn>}
      </PageManageBar>
      <div className="mb-6 flex flex-wrap justify-center gap-2" role="tablist" aria-label={t('cm.title')}>
        {(['specialized', 'sectoral'] as Group[]).map((g) => (
          <button key={g} type="button" role="tab" aria-selected={group === g} onClick={() => switchGroup(g)}
            className={`inline-flex items-center gap-2 rounded-full border px-6 py-2.5 text-sm font-extrabold transition ${group === g ? 'border-primary bg-primary text-white shadow-lift' : 'border-line bg-white text-secondary hover:border-primary'}`}>
            {t(`cm.group.${g}`)}
            {all && <span className={`rounded-full px-2 py-0.5 text-xs ${group === g ? 'bg-white/25' : 'bg-primary/10 text-primary'}`}>{counts[g]}</span>}
          </button>
        ))}
      </div>
      <div className="mx-auto mb-8 max-w-3xl space-y-3" role="search">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('cm.search')} aria-label={t('cm.search')} className="h-11 w-full rounded-full border border-line bg-white px-5 text-sm outline-none focus:border-primary" />
        {/* the same three selects for BOTH tabs (specialized and sectoral): they are always shown, and one with nothing to choose from is disabled instead of disappearing */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <select aria-label={lang === 'ar' ? 'النشاط' : 'Activity'} className={`${sel} disabled:cursor-not-allowed disabled:opacity-50`} value={tag} disabled={tags.length === 0} onChange={(e) => setTag(e.target.value)}><option value="">{lang === 'ar' ? 'كل الأنشطة' : 'All activities'}</option>{tags.map((x) => <option key={x} value={x}>{x}</option>)}</select>
          <select aria-label={t('cm.chair')} className={`${sel} disabled:cursor-not-allowed disabled:opacity-50`} value={chair} disabled={chairs.length === 0} onChange={(e) => setChair(e.target.value)}><option value="">{lang === 'ar' ? 'كل رؤساء اللجان' : 'All chairs'}</option>{chairs.map((x) => <option key={x} value={x}>{x}</option>)}</select>
          <select aria-label={lang === 'ar' ? 'الترتيب' : 'Sort'} className={sel} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="order">{lang === 'ar' ? 'الترتيب الافتراضي' : 'Default order'}</option><option value="az">{lang === 'ar' ? 'الاسم (أ → ي)' : 'Name (A → Z)'}</option><option value="za">{lang === 'ar' ? 'الاسم (ي → أ)' : 'Name (Z → A)'}</option></select>
        </div>
        {filtered && all && <p className="text-center text-sm text-gray-500">{items.length} {t('cm.count')} <button type="button" onClick={reset} className="ms-2 font-semibold text-primary hover:underline">{t('app.reset')}</button></p>}
      </div>
      {dialog && <CommitteeDialog key={dialog.id ?? 'new'} id={dialog.id} group={group} onClose={() => setDialog(null)} onChanged={() => load(true)} />}
      {ask && <ConfirmDelete busy={busy} onConfirm={remove} onClose={() => setAsk(null)} />}
      {!all ? <CardGridSkeleton /> : items.length === 0 ? <Center>{inGroup.length === 0 ? t('cm.tabEmpty') : t('cm.empty')}</Center> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <div key={c.id} className="flex flex-col gap-2">
            <Link href={href(`/committees/${c.id}`)} className="group flex flex-1 flex-col rounded-2xl bg-white p-5 shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-accent">
              <div className="flex items-center gap-3">
                {c.logoUrl ? <img src={fileUrl(c.logoUrl)} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-xl bg-canvas object-contain" /> : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-2xl text-primary" aria-hidden="true">🏛</span>}
                <h2 className="font-bold leading-snug text-secondary group-hover:text-primary">{c.name}</h2>
              </div>
              {c.chairName && <p className="mt-3 text-xs text-gray-600">{t('cm.chair')}: <b>{c.chairName}</b></p>}
              {c.summary && <p className="mt-2 line-clamp-3 text-sm leading-6 text-gray-700">{c.summary}</p>}
              {c.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{c.tags.slice(0, 4).map((x) => <span key={x} className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">{x}</span>)}</div>}
            </Link>
            <ItemActions onEdit={mayEdit ? () => setDialog({ id: c.id }) : undefined} onDelete={mayDelete ? () => setAsk(c) : undefined} />
            </div>
          ))}
        </div>
      )}
      <CategoryNews category="committees" className="mt-10 !px-0 !pb-0" />
    </div>
  );
}
