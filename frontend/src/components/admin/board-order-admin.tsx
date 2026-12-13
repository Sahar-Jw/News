'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import type { RoleOption } from '@/lib/member-roles';

interface Member { id: number; position: string; nameAr: string; nameEn: string; jobTitleAr: string; isActive: boolean; sortOrder: number }
interface RolesData { options: RoleOption[]; usage: Record<string, number> }
interface Group { key: string; label: string; members: Member[] }

const swap = <T,>(list: T[], a: number, b: number): T[] => { const c = [...list]; [c[a], c[b]] = [c[b], c[a]]; return c; };

/**
 * Board of directors -> Display order. Two things decide what the public page shows first: the order of the positions (president, vice president ...)
 * and the order of the people who hold the same position. Both are changed here with arrows and saved together.
 */
export function BoardOrderAdmin() {
  const { lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const ar = lang === 'ar';
  const may = can('board.update');
  const [roles, setRoles] = useState<RoleOption[] | null>(null);
  const [members, setMembers] = useState<Member[] | null>(null);
  const [posOrder, setPosOrder] = useState<string[]>([]);
  const [memOrder, setMemOrder] = useState<number[]>([]);
  const [saved, setSaved] = useState({ pos: '', mem: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([
        api<RolesData>('/admin/member-roles/board', { cache: 'no-store' }),
        api<{ data: Member[] }>('/admin/board', { params: { limit: 'all' }, cache: 'no-store' }),
      ]);
      const keys = r.options.map((o) => o.key);
      // members in the order the page shows them now: position first, then the manual order
      const rank = (k: string) => { const i = keys.indexOf(k); return i < 0 ? keys.length : i; };
      const sorted = [...m.data].sort((a, b) => rank(a.position) - rank(b.position) || a.sortOrder - b.sortOrder || a.id - b.id);
      setRoles(r.options); setMembers(m.data); setPosOrder(keys); setMemOrder(sorted.map((x) => x.id));
      setSaved({ pos: JSON.stringify(keys), mem: JSON.stringify(sorted.map((x) => x.id)) });
      setErr('');
    } catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const byId = useMemo(() => new Map((members ?? []).map((m) => [m.id, m])), [members]);
  const roleOf = useMemo(() => new Map((roles ?? []).map((o) => [o.key, o])), [roles]);
  const label = (k: string) => { const o = roleOf.get(k); return o ? ((!ar && o.en) || o.ar) : k; };

  // groups follow posOrder; a person whose position no longer exists goes in a last group so nobody disappears
  const groups: Group[] = useMemo(() => {
    const out: Group[] = posOrder.map((k) => ({ key: k, label: label(k), members: memOrder.map((id) => byId.get(id)!).filter((m) => m && m.position === k) }));
    const orphan = memOrder.map((id) => byId.get(id)!).filter((m) => m && !posOrder.includes(m.position));
    if (orphan.length) out.push({ key: '__other', label: ar ? 'صفات أخرى' : 'Other positions', members: orphan });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posOrder, memOrder, byId, roleOf, ar]);

  const movePos = (i: number, d: -1 | 1) => setPosOrder((l) => swap(l, i, i + d));
  // moving a person swaps it with its neighbour of the SAME position, wherever they are in the full list
  const moveMember = (g: Group, i: number, d: -1 | 1) => {
    const a = g.members[i].id, b = g.members[i + d].id;
    setMemOrder((l) => { const ia = l.indexOf(a), ib = l.indexOf(b); return swap(l, ia, ib); });
  };

  const dirtyPos = JSON.stringify(posOrder) !== saved.pos;
  // the order saved is position by position, so compare in that shape
  const flat = groups.flatMap((g) => g.members.map((m) => m.id));
  const dirtyMem = JSON.stringify(flat) !== saved.mem;
  const dirty = dirtyPos || dirtyMem;

  const save = async () => {
    if (!roles) return;
    setBusy(true);
    try {
      if (dirtyPos) {
        const next = posOrder.map((k) => roleOf.get(k)!).map(({ key, ar: a, en }) => ({ key, ar: a, en }));
        await api('/admin/member-roles/board', { method: 'PUT', body: { options: next } });
      }
      if (dirtyMem || dirtyPos) await api('/admin/board/order', { method: 'PUT', body: { ids: flat } });
      toast(ar ? 'تم حفظ الترتيب' : 'Order saved');
      await load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  if (err) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;
  if (!roles || !members) return null;
  const arrow = 'h-8 w-8 rounded-lg text-gray-500 hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent';
  return (
    <section className="space-y-4">
      <div>
        <h3 className="flex items-center gap-2 text-sm font-bold text-primary"><span className="h-4 w-1 rounded-full bg-accent" />{ar ? 'ترتيب العرض في صفحة المجلس' : 'Display order on the board page'}</h3>
        <p className="mt-1 text-xs text-gray-500">{ar ? 'الأول في الأعلى يظهر أولاً في الصفحة. حرّك الصفة بالأسهم لتغيير ترتيب الصفات (الرئيس، النائب …)، وحرّك العضو لتغيير ترتيبه بين من يحملون الصفة نفسها. ثم اضغط «حفظ الترتيب».' : 'The first one shows first on the page. Move a position with the arrows to change the order of the positions (president, vice president …), and move a person to change the order among those who hold the same position. Then press “Save order”.'}</p>
      </div>
      <ol className="space-y-3">
        {groups.map((g, gi) => (
          <li key={g.key} className="rounded-2xl border border-line bg-white p-3">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">{gi + 1}</span>
              <b className="min-w-0 flex-1 truncate">{g.label}</b>
              <span className="text-xs text-gray-500">{g.members.length} {ar ? 'عضو' : g.members.length === 1 ? 'member' : 'members'}</span>
              {may && g.key !== '__other' && (
                <span className="flex gap-1">
                  <button type="button" className={arrow} aria-label={ar ? 'تحريك الصفة للأعلى' : 'Move position up'} disabled={gi === 0 || busy} onClick={() => movePos(gi, -1)}>↑</button>
                  <button type="button" className={arrow} aria-label={ar ? 'تحريك الصفة للأسفل' : 'Move position down'} disabled={gi >= posOrder.length - 1 || busy} onClick={() => movePos(gi, 1)}>↓</button>
                </span>
              )}
            </div>
            {g.members.length === 0
              ? <p className="mt-2 ps-9 text-xs text-gray-400">{ar ? 'لا يوجد أعضاء بهذه الصفة' : 'Nobody holds this position'}</p>
              : (
                <ul className="mt-2 space-y-1 ps-9">
                  {g.members.map((m, i) => (
                    <li key={m.id} className={`flex items-center gap-2 rounded-xl bg-canvas px-3 py-1.5 ${m.isActive ? '' : 'opacity-60'}`}>
                      <span className="w-5 text-center text-xs text-gray-400">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{(!ar && m.nameEn) || m.nameAr}{m.jobTitleAr && <span className="ms-2 text-xs font-normal text-gray-500">{m.jobTitleAr}</span>}</span>
                      {!m.isActive && <span className="rounded bg-gray-200 px-1.5 text-[10px] text-gray-600">{ar ? 'مخفي' : 'hidden'}</span>}
                      {may && (
                        <span className="flex gap-1">
                          <button type="button" className={arrow} aria-label={ar ? 'تحريك للأعلى' : 'Move up'} disabled={i === 0 || busy} onClick={() => moveMember(g, i, -1)}>↑</button>
                          <button type="button" className={arrow} aria-label={ar ? 'تحريك للأسفل' : 'Move down'} disabled={i === g.members.length - 1 || busy} onClick={() => moveMember(g, i, 1)}>↓</button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
          </li>
        ))}
      </ol>
      {may && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={!dirty || busy} onClick={() => void load()}>{ar ? 'تراجع' : 'Reset'}</Button>
          <Button type="button" disabled={!dirty || busy} onClick={save}>{busy ? '…' : ar ? 'حفظ الترتيب' : 'Save order'}</Button>
        </div>
      )}
    </section>
  );
}
