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
const BoardMemberDialog = dynamic(() => import('@/components/admin/board-admin').then((m) => m.BoardMemberDialog), { ssr: false });
import { useMemberRoles } from '@/lib/member-roles';

interface Member { id: number; position: string; name: string; termLabel: string; photoUrl: string | null }

/** One member card. Every card has exactly the same size (photo, name up to two lines, position badge), whatever the position or the name. */
function Card({ m, tools, posLabel }: { m: Member; tools?: React.ReactNode; posLabel: string }) {
  const { href } = useI18n();
  return (
    <div className="flex w-56 flex-col items-center gap-2">
      <Link href={href(`/board/${m.id}`)} className="group relative flex h-72 w-full flex-col items-center overflow-hidden rounded-3xl bg-white px-4 pb-5 pt-8 text-center shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1.5 hover:shadow-lift hover:ring-accent/70">
        <span className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-primary/10 to-transparent" aria-hidden="true" />
        <span className="relative flex h-32 w-32 shrink-0 items-center justify-center rounded-full bg-white p-1 ring-2 ring-accent/70 transition duration-300 group-hover:ring-4">
          {m.photoUrl
            ? <img src={fileUrl(m.photoUrl)} alt="" loading="lazy" className="h-full w-full rounded-full object-cover" />
            : <span className="flex h-full w-full items-center justify-center rounded-full bg-primary/10 text-4xl text-primary" aria-hidden="true">👤</span>}
        </span>
        <h3 className="mt-4 line-clamp-2 min-h-[3rem] text-base font-extrabold leading-6 text-secondary transition group-hover:text-primary">{m.name}</h3>
        <span className="mt-auto max-w-full truncate rounded-full bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary">{posLabel}</span>
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1 origin-center scale-x-0 bg-gradient-to-r from-primary via-accent to-primary transition-transform duration-500 group-hover:scale-x-100" aria-hidden="true" />
      </Link>
      {tools}
    </div>
  );
}

/** Public board of directors, top to bottom in the order of the positions list (Settings -> Board of directors -> Positions). */
export default function BoardPage() {
  const { lang, t } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const { roles, label: roleOf } = useMemberRoles();
  const POSITIONS = useMemo(() => roles.board.map((o) => o.key), [roles.board]);
  const [items, setItems] = useState<Member[] | null>(null);
  // manager tools: the add / edit window (id = member being edited, 0 = new) and the member waiting for the delete confirmation
  const [dialog, setDialog] = useState<{ id?: number } | null>(null);
  const [ask, setAsk] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((quiet = false) => {
    if (!quiet) setItems(null);
    api<Member[]>('/public/board', { params: { lang }, cache: 'no-store' }).then(setItems).catch(() => { if (!quiet) setItems([]); });
  }, [lang]);
  useEffect(() => { load(); }, [load]);
  // a change made in the windows below (or in another tab) shows up at once
  useEffect(() => onSiteChange(() => load(true)), [load]);

  const mayAdd = can('board.create');
  const mayEdit = can('board.update') && can('board.read');
  const mayDelete = can('board.delete');
  const remove = async () => {
    if (!ask) return;
    setBusy(true);
    try {
      await api(`/admin/board/${ask.id}`, { method: 'DELETE' });
      toast(t('app.deleted'));
      setAsk(null);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  const [q, setQ] = useState('');
  const [pos, setPos] = useState('');
  const [termSel, setTermSel] = useState('');
  const terms = useMemo(() => [...new Set((items ?? []).map((m) => m.termLabel).filter(Boolean))], [items]);
  const needle = q.trim().toLowerCase();
  const shown = useMemo(
    () => (items ?? []).filter((m) => (!pos || m.position === pos) && (!termSel || m.termLabel === termSel) && (!needle || m.name.toLowerCase().includes(needle))),
    [items, pos, termSel, needle],
  );
  const filtered = !!(pos || termSel || needle);
  const countOf = (p: string) => (items ?? []).filter((m) => !p || m.position === p).length;
  const term = termSel || items?.find((m) => m.termLabel)?.termLabel;
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-8 text-center">
        <h1 className="text-2xl font-extrabold text-secondary">{t('board.title')}</h1>
        {term && <p className="mt-1 text-sm text-gray-500">{t('board.term')}: <bdi dir="ltr">{term}</bdi></p>}
        <div className="mt-3 flex items-center justify-center gap-1.5" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-primary" /><span className="h-1 w-2 rounded-full bg-primary/50" /><span className="h-1 w-1 rounded-full bg-primary/25" />
        </div>
      </header>
      <PageManageBar show={mayAdd || mayEdit || mayDelete} settingsUrl={can('board.read') ? '/admin/settings?page=board&tab=board' : undefined}>
        {mayAdd && <ManageBtn onClick={() => setDialog({})}>＋ {t('board.add')}</ManageBtn>}
      </PageManageBar>
      {items && items.length > 0 && (
        <div className="mb-8 space-y-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
          <div className="flex flex-wrap items-center gap-3">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('board.searchPh')} aria-label={t('app.search')} className="min-w-[12rem] flex-1 rounded-xl border border-line bg-white px-4 py-2 text-sm outline-none focus:border-primary" />
            {terms.length > 0 && (
              <select value={termSel} onChange={(e) => setTermSel(e.target.value)} aria-label={t('board.term')} className="rounded-xl border border-line bg-white px-3 py-2 text-sm">
                <option value="">{t('board.term')}: {t('app.all')}</option>
                {terms.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            )}
            {filtered && <button type="button" onClick={() => { setQ(''); setPos(''); setTermSel(''); }} className="rounded-xl px-3 py-2 text-sm font-semibold text-primary hover:bg-primary/10">{t('app.reset')}</button>}
          </div>
          <div role="group" aria-label={t('board.position')} className="flex flex-wrap gap-2">
            {['', ...POSITIONS].map((p) => {
              const n = countOf(p);
              return (
                <button key={p || 'all'} type="button" aria-pressed={pos === p} onClick={() => setPos(p)} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${pos === p ? 'bg-secondary text-white shadow-card' : n ? 'bg-primary/10 text-primary hover:bg-primary/20' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}>
                  {p ? roleOf('board', p) : t('app.all')} <span className="text-xs opacity-70">({n})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {dialog && <BoardMemberDialog key={dialog.id ?? 'new'} id={dialog.id} onClose={() => setDialog(null)} onSaved={() => load(true)} />}
      {ask && <ConfirmDelete busy={busy} onConfirm={remove} onClose={() => setAsk(null)} />}
      {!items ? <CardGridSkeleton /> : items.length === 0 ? <Center>{t('board.empty')}</Center> : filtered && shown.length === 0 ? <Center>{t('board.noMatch')}</Center> : (
        <div className="space-y-10">
          {POSITIONS.map((pos) => {
            const group = shown.filter((m) => m.position === pos);
            if (!group.length) return null;
            return (
              <section key={pos} aria-label={roleOf('board', pos)}>
                {/* each position (status in the board) has its own heading, in the order of the positions list */}
                <div className="mb-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-accent/60 rtl:bg-gradient-to-l" aria-hidden="true" />
                  <h2 className="flex items-center gap-2 text-lg font-extrabold text-secondary">
                    <span className="h-2.5 w-2.5 rotate-45 border border-accent bg-accent/30" aria-hidden="true" />{roleOf('board', pos)}
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{group.length}</span>
                  </h2>
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-accent/60 rtl:bg-gradient-to-r" aria-hidden="true" />
                </div>
                <div className="flex flex-wrap justify-center gap-5">{group.map((m) => <Card key={m.id} m={m} posLabel={roleOf('board', m.position)} tools={<ItemActions onEdit={mayEdit ? () => setDialog({ id: m.id }) : undefined} onDelete={mayDelete ? () => setAsk(m) : undefined} />} />)}</div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
