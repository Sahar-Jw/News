'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { telHref, fmtNum } from '@/lib/utils';
import { paginate } from '@/lib/list';
import { useToast } from '@/components/ui/toast';
import { Center, Spinner } from '@/components/ui/ui';
import { ConfirmDelete, ManageBtn, PageManageBar } from '@/components/site/page-manage-bar';
import { SocialIcon } from '@/components/site/icons';
import { IconTile, ProIcon } from '@/components/site/pro-icon';
import { Pager } from '@/components/site/pager';
import { useSite } from '@/components/site/site-context';
import { useMedicalInfo } from '@/components/site/medical-home-card';
import { Doctor, DoctorDialog, INFO_KEYS, InfoDialog, InfoKey, normDoctors, useMedicalManage } from '@/components/site/medical-manage';

const lines = (v: unknown) => String(v ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
const PAGE_SIZE = 9;
type Tab = 'doctors' | 'services' | 'contact';
type Sort = 'default' | 'name';
type Status = 'all' | 'visible' | 'hidden';

/**
 * Medical center page (Services menu): header with logo / name / description, then three tabs:
 *  - Doctors: search + collapsible filters (specialty, sort, visibility for managers), paginated cards
 *  - Services: the center's services; picking one opens the doctors tab filtered by it
 *  - Hours & contact: working hours, phone numbers, Facebook
 * People with the settings permission also get a management bar and edit / hide / delete / move buttons on every doctor card.
 * The active tab is kept in the address (?tab=doctors|services|contact) so a tab can be linked to.
 */
function MedicalView() {
  const { t, lang, href } = useI18n();
  const ar = lang === 'ar';
  const router = useRouter();
  const sp = useSearchParams();
  const { can } = useAuth();
  const toast = useToast();
  const { s, loc } = useSite();
  const { name, about, logo, services, hasInfo } = useMedicalInfo();
  const { mayUpdate, patch, changeDoctors } = useMedicalManage();

  const pick = (a?: string | null, e?: string | null) => (ar ? a || e : e || a) || '';
  const winter = loc('medical', 'hours_winter');
  const summer = loc('medical', 'hours_summer');
  const phones = lines(s('medical', 'phones'));
  const fb = String(s('medical', 'facebook_url') ?? '').trim();
  const all = useMemo(() => normDoctors(s('medical', 'doctors')), [s]);
  const list = mayUpdate ? all : all.filter((d) => d.active !== false);
  const hasContact = !!(winter || summer || phones.length || fb);

  const tabs = ([
    { key: 'doctors', icon: 'stethoscope', label: t('med.tabDoctors'), show: list.length > 0 || mayUpdate },
    { key: 'services', icon: 'heartpulse', label: t('med.tabServices'), show: services.length > 0 },
    { key: 'contact', icon: 'clock', label: t('med.tabContact'), show: hasContact },
  ] as { key: Tab; icon: string; label: string; show: boolean }[]).filter((x) => x.show);
  const wanted = sp.get('tab');
  const tab: Tab | null = (tabs.find((x) => x.key === wanted) ?? tabs[0])?.key ?? null;
  const openTab = (k: Tab) => router.replace(href(`/medical?tab=${k}`), { scroll: false });

  const [q, setQ] = useState('');
  const [spec, setSpec] = useState('');
  const [sort, setSort] = useState<Sort>('default');
  const [status, setStatus] = useState<Status>('all');
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  const [dialog, setDialog] = useState<{ doctor: Doctor | null } | null>(null);
  const [info, setInfo] = useState(false);
  const [ask, setAsk] = useState<Doctor | null>(null);
  const [busy, setBusy] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const specOf = (d: Doctor) => pick(d.specialtyAr, d.specialtyEn).trim();
  const specs = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of list) { const x = specOf(d); if (x) m.set(x, (m.get(x) ?? 0) + 1); }
    return [...m.entries()];
  }, [list, ar]); // eslint-disable-line react-hooks/exhaustive-deps
  const needle = q.trim().toLowerCase();
  const filtered = list.filter((d) => {
    if (spec && specOf(d) !== spec) return false;
    if (status === 'visible' && d.active === false) return false;
    if (status === 'hidden' && d.active !== false) return false;
    if (!needle) return true;
    return [d.nameAr, d.nameEn, d.specialtyAr, d.specialtyEn, d.notesAr, d.notesEn].some((x) => (x || '').toLowerCase().includes(needle));
  });
  const shown = sort === 'name' ? [...filtered].sort((a, b) => (pick(a.nameAr, a.nameEn) || specOf(a)).localeCompare(pick(b.nameAr, b.nameEn) || specOf(b), lang)) : filtered;
  const pg = paginate(shown, page, PAGE_SIZE);
  const activeCount = [spec, sort !== 'default', status !== 'all'].filter(Boolean).length;
  const narrowed = !!needle || activeCount > 0;
  const canReorder = !narrowed;

  // a filter changed: back to the first page
  useEffect(() => { setPage(1); }, [q, spec, sort, status]);
  const clearAll = () => { setQ(''); setSpec(''); setSort('default'); setStatus('all'); };
  const goPage = (n: number) => { setPage(n); top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const pickService = (x: string) => { setQ(''); setStatus('all'); setSort('default'); setSpec(specs.some(([k]) => k === x) ? x : ''); if (!specs.some(([k]) => k === x)) setQ(x); openTab('doctors'); };

  const run = async (fn: () => Promise<void>, ok: string) => {
    try { await fn(); toast(ok); } catch (e: any) { toast(e.message, 'err'); throw e; }
  };
  const saveDoctor = (d: Doctor) => run(() => changeDoctors((l) => (l.some((x) => x.id === d.id) ? l.map((x) => (x.id === d.id ? d : x)) : [...l, d])), ar ? 'تم الحفظ' : 'Saved');
  const toggle = (d: Doctor) => run(() => changeDoctors((l) => l.map((x) => (x.id === d.id ? { ...x, active: !d.active } : x))), d.active ? (ar ? 'تم إخفاؤه عن الزوار' : 'Hidden from visitors') : (ar ? 'أصبح ظاهراً للزوار' : 'Now visible')).catch(() => {});
  const move = (d: Doctor, by: number) => run(() => changeDoctors((l) => {
    const n = l.findIndex((x) => x.id === d.id), to = n + by;
    if (n < 0 || to < 0 || to >= l.length) return l;
    const c = [...l]; [c[n], c[to]] = [c[to], c[n]]; return c;
  }), ar ? 'تم تغيير الترتيب' : 'Order changed').catch(() => {});
  const remove = async () => {
    if (!ask) return;
    setBusy(true);
    try { await run(() => changeDoctors((l) => l.filter((x) => x.id !== ask.id)), t('app.deleted')); setAsk(null); } catch { /* the toast already shows the error */ } finally { setBusy(false); }
  };
  const infoValues = Object.fromEntries(INFO_KEYS.map((k) => [k, String(s('medical', k) ?? '')])) as Record<InfoKey, string>;
  const saveInfo = (v: Record<InfoKey, string>) => run(async () => {
    for (const k of INFO_KEYS) if (v[k] !== infoValues[k]) await patch(k, v[k].trim());
  }, ar ? 'تم حفظ معلومات المركز' : 'Center information saved');

  const chip = (on: boolean) => `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold transition ${on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-secondary hover:border-primary'}`;
  const small = 'inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-xs font-semibold shadow-sm transition hover:border-primary hover:text-primary disabled:opacity-30';
  const sel = 'rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-primary';
  const card = 'rounded-2xl bg-white p-5 shadow-card ring-1 ring-line';
  const from = pg.total ? (pg.page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(pg.page * PAGE_SIZE, pg.total);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageManageBar show={can('settings.read') || mayUpdate} settingsUrl={can('settings.read') ? '/admin/settings?page=medical&tab=settings' : undefined}>
        {mayUpdate && <>
          <ManageBtn onClick={() => setDialog({ doctor: null })}><span className="inline-flex items-center gap-1.5"><ProIcon name="plus" size={14} />{t('med.addDoctor')}</span></ManageBtn>
          <ManageBtn tone="ghost" onClick={() => setInfo(true)}><span className="inline-flex items-center gap-1.5"><ProIcon name="edit" size={14} />{t('med.editInfo')}</span></ManageBtn>
        </>}
      </PageManageBar>
      {dialog && <DoctorDialog key={dialog.doctor?.id ?? 'new'} doctor={dialog.doctor} onClose={() => setDialog(null)} onSave={saveDoctor} />}
      {info && <InfoDialog values={infoValues} onClose={() => setInfo(false)} onSave={saveInfo} />}
      {ask && <ConfirmDelete busy={busy} onConfirm={remove} onClose={() => setAsk(null)} />}

      <header className="relative mb-6 overflow-hidden rounded-3xl bg-gradient-to-br from-secondary via-secondary to-primary p-6 text-center text-white shadow-card md:p-10">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative flex flex-col items-center gap-3">
          {logo && <img src={logo} alt="" className="h-24 w-auto max-w-full rounded-2xl bg-white p-2 object-contain shadow-lift md:h-28" />}
          <h1 className="text-2xl font-extrabold leading-tight md:text-4xl">{name || t('nav.medical')}</h1>
          <div className="flex items-center justify-center gap-2.5" aria-hidden="true">
            <span className="h-px w-14 bg-gradient-to-r from-transparent to-accent" />
            <span className="relative h-2.5 w-2.5 rotate-45 border border-accent"><span className="absolute inset-[2px] bg-accent" /></span>
            <span className="h-px w-14 bg-gradient-to-l from-transparent to-accent" />
          </div>
          {about && <p className="mx-auto max-w-3xl text-sm leading-8 text-white/85 md:text-base">{about}</p>}
        </div>
      </header>

      {tabs.length > 0 && (
        <div ref={top} className="scroll-mt-24">
          <div className="mb-6 flex flex-wrap justify-center gap-2" role="tablist" aria-label={name || t('nav.medical')}>
            {tabs.map((x) => {
              const on = tab === x.key;
              return (
                <button key={x.key} type="button" role="tab" id={`med-tab-${x.key}`} aria-selected={on} aria-controls={`med-panel-${x.key}`} onClick={() => openTab(x.key)}
                  className={`inline-flex items-center gap-2 rounded-full border px-6 py-2.5 text-sm font-extrabold transition ${on ? 'border-primary bg-primary text-white shadow-lift' : 'border-line bg-white text-secondary hover:border-primary'}`}>
                  <ProIcon name={x.icon} size={18} />{x.label}
                </button>
              );
            })}
          </div>

          {tab === 'doctors' && (
            <section id="med-panel-doctors" role="tabpanel" aria-labelledby="med-tab-doctors">
              {list.length > 0 && (
                <form className="mb-5 rounded-xl border border-line bg-white p-2.5 shadow-sm" onSubmit={(e) => e.preventDefault()} aria-label={t('doc.filters')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[12rem] flex-1">
                      <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-gray-400"><ProIcon name="search" size={16} /></span>
                      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} placeholder={t('med.searchPh')} aria-label={t('med.searchPh')}
                        className="w-full rounded-xl border border-line bg-white py-2 pe-4 ps-9 text-sm outline-none focus:border-primary" />
                    </div>
                    <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} aria-controls="med-filters"
                      className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${showFilters || activeCount ? 'border-primary bg-primary/10 text-primary' : 'border-line bg-white text-secondary hover:border-primary'}`}>
                      <ProIcon name="filter" size={16} />{t('doc.filters')}
                      {activeCount > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-white">{fmtNum(lang, activeCount)}</span>}
                      <ProIcon name="chevron" size={14} className={`transition-transform ${showFilters ? 'rotate-180' : ''}`} />
                    </button>
                    {narrowed && <button type="button" onClick={clearAll} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-gray-600 hover:text-primary"><ProIcon name="x" size={14} />{t('os.clear')}</button>}
                  </div>
                  {showFilters && (
                    <div id="med-filters" className="mt-3 space-y-4 border-t border-line pt-3">
                      {specs.length > 1 && (
                        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('med.specialty')}>
                          <span className="text-xs text-gray-500">{t('med.specialty')}:</span>
                          <button type="button" aria-pressed={!spec} className={chip(!spec)} onClick={() => setSpec('')}>{t('med.allSpecs')}</button>
                          {specs.map(([x, n]) => (
                            <button key={x} type="button" aria-pressed={spec === x} className={chip(spec === x)} onClick={() => setSpec(spec === x ? '' : x)}>
                              {x}<span className={`rounded-full px-1.5 text-[10px] ${spec === x ? 'bg-white/25' : 'bg-primary/10 text-primary'}`}>{fmtNum(lang, n)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex items-center gap-2 text-xs text-gray-500">{t('med.sort')}
                          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`${sel} min-w-0 flex-1`}>
                            <option value="default">{t('med.sortDefault')}</option>
                            <option value="name">{t('med.sortName')}</option>
                          </select>
                        </label>
                        {mayUpdate && (
                          <label className="flex items-center gap-2 text-xs text-gray-500">{t('med.status')}
                            <select value={status} onChange={(e) => setStatus(e.target.value as Status)} className={`${sel} min-w-0 flex-1`}>
                              <option value="all">{t('med.statusAll')}</option>
                              <option value="visible">{t('med.statusVisible')}</option>
                              <option value="hidden">{t('med.statusHidden')}</option>
                            </select>
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </form>
              )}
              {pg.total > 0 && <p className="mb-3 text-xs text-gray-500" aria-live="polite">{t('med.showing')} {fmtNum(lang, from)}–{fmtNum(lang, to)} / {fmtNum(lang, pg.total)}</p>}

              {pg.rows.length > 0 ? (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {pg.rows.map((d) => {
                    const sp = specOf(d);
                    const nm = pick(d.nameAr, d.nameEn);
                    const sched = lines(pick(d.scheduleAr, d.scheduleEn));
                    const note = pick(d.notesAr, d.notesEn);
                    const n = all.findIndex((x) => x.id === d.id);
                    return (
                      <article key={d.id} className={`flex flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-accent/70 ${d.active ? '' : 'opacity-70'}`}>
                        <div className="flex-1 p-4">
                          <div className="flex items-start gap-3">
                            <IconTile name={nm ? 'user' : 'stethoscope'} size={22} className="h-11 w-11" />
                            <div className="min-w-0 flex-1">
                              <h3 className="text-lg font-extrabold leading-snug text-secondary">{nm || sp}</h3>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {nm && sp && <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-secondary"><ProIcon name="stethoscope" size={12} />{sp}</span>}
                                {!d.active && <span className="inline-flex items-center gap-1 rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-bold text-gray-600"><ProIcon name="eyeoff" size={12} />{t('med.statusHidden')}</span>}
                              </div>
                            </div>
                          </div>
                          {sched.length > 0 && (
                            <ul className="mt-3 space-y-2">
                              {sched.map((ln, k) => {
                                const [days, time] = ln.includes('|') ? ln.split('|').map((x) => x.trim()) : [ln, ''];
                                return (
                                  <li key={k} className="flex items-start gap-2 rounded-xl bg-primary/[0.05] px-3 py-2 text-xs leading-6 text-[color:var(--muted)]">
                                    <span className="mt-1 text-primary"><ProIcon name="clock" size={14} /></span>
                                    <span className="min-w-0">
                                      <span className="block font-semibold text-ink/80">{days}</span>
                                      {time && <span className="mt-0.5 inline-block rounded bg-primary/10 px-1.5 font-bold text-primary" dir="ltr">{time}</span>}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          {note && <p className="mt-3 border-t border-line pt-2 text-xs font-semibold text-gray-600">{note}</p>}
                        </div>
                        {mayUpdate && (
                          <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-line bg-gray-50 p-2" data-manage>
                            <button type="button" className={small} onClick={() => setDialog({ doctor: d })}><ProIcon name="edit" size={13} />{t('mg.editItem')}</button>
                            <button type="button" className={small} onClick={() => toggle(d)}><ProIcon name={d.active ? 'eyeoff' : 'eye'} size={13} />{d.active ? t('med.hide') : t('med.show')}</button>
                            {canReorder && sort === 'default' && <>
                              <button type="button" className={small} disabled={n <= 0} onClick={() => move(d, -1)} aria-label={t('med.earlier')}><ProIcon name="arrowup" size={13} /></button>
                              <button type="button" className={small} disabled={n < 0 || n >= all.length - 1} onClick={() => move(d, 1)} aria-label={t('med.later')}><ProIcon name="arrowdown" size={13} /></button>
                            </>}
                            <button type="button" className={`${small} text-red-600 hover:border-red-400 hover:text-red-600`} onClick={() => setAsk(d)}><ProIcon name="trash" size={13} />{t('mg.deleteItem')}</button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : list.length > 0 ? (
                <p className="py-10 text-center text-gray-500">{t('med.noResults')}</p>
              ) : null}
              <Pager page={pg.page} totalPages={pg.totalPages} onPage={goPage} />
            </section>
          )}

          {tab === 'services' && (
            <section id="med-panel-services" role="tabpanel" aria-labelledby="med-tab-services">
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {services.map((x) => (
                  <li key={x}>
                    <button type="button" onClick={() => pickService(x)}
                      className="flex w-full items-center gap-3 rounded-2xl bg-white px-4 py-3 text-start text-sm font-bold text-secondary shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-accent">
                      <IconTile name="heartpulse" size={18} className="h-9 w-9" />
                      <span className="min-w-0 flex-1">{x}</span>
                      <ProIcon name="chevron" size={14} className="-rotate-90 text-gray-400 rtl:rotate-90" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tab === 'contact' && (
            <section id="med-panel-contact" role="tabpanel" aria-labelledby="med-tab-contact" className="grid gap-4 md:grid-cols-3">
              {(winter || summer) && (
                <div className={card}>
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-primary"><ProIcon name="clock" size={18} />{t('med.hours')}</h2>
                  <ul className="space-y-2 text-sm leading-7">
                    {winter && <li><span className="me-2 rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-secondary">{t('med.winter')}</span>{winter}</li>}
                    {summer && <li><span className="me-2 rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-secondary">{t('med.summer')}</span>{summer}</li>}
                  </ul>
                </div>
              )}
              {phones.length > 0 && (
                <div className={card}>
                  <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-primary"><ProIcon name="phone" size={18} />{t('med.phones')}</h2>
                  <ul className="flex flex-wrap gap-2">
                    {phones.map((p) => <li key={p}><a href={telHref(p)} dir="ltr" className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-bold text-secondary transition hover:bg-primary hover:text-white"><ProIcon name="phone" size={14} />{p}</a></li>)}
                  </ul>
                </div>
              )}
              {fb && (
                <div className={`${card} flex flex-col items-start justify-center gap-3`}>
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-primary"><SocialIcon name="facebook_url" size={18} />{t('med.facebook')}</h2>
                  <a href={fb} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white shadow-lift transition hover:-translate-y-px hover:brightness-110">{t('med.facebook')}</a>
                </div>
              )}
            </section>
          )}
        </div>
      )}
      {!hasInfo && list.length === 0 && <p className="py-10 text-center text-gray-500">{t('med.empty')}</p>}
    </div>
  );
}

export default function MedicalPage() {
  return <Suspense fallback={<Center><Spinner /></Center>}><MedicalView /></Suspense>;
}
