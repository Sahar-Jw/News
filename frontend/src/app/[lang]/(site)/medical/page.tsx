'use client';
import { useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { telHref } from '@/lib/utils';
import { useToast } from '@/components/ui/toast';
import { ConfirmDelete, ManageBtn, PageManageBar } from '@/components/site/page-manage-bar';
import { ContactIcon, SocialIcon } from '@/components/site/icons';
import { useSite } from '@/components/site/site-context';
import { useMedicalInfo } from '@/components/site/medical-home-card';
import { Doctor, DoctorDialog, INFO_KEYS, InfoDialog, InfoKey, normDoctors, useMedicalManage } from '@/components/site/medical-manage';

const lines = (v: unknown) => String(v ?? '').split('\n').map((x) => x.trim()).filter(Boolean);

/**
 * Medical center page (Services menu): header with logo / name / description, a quick strip (hours, phones, Facebook), the services,
 * and the full doctors directory (search + specialty filter). People with the settings permission also get a management bar and
 * edit / hide / delete / move buttons on every doctor card, so nothing needs the Settings screen. Visitors see none of that.
 */
export default function MedicalPage() {
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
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

  const [q, setQ] = useState('');
  const [spec, setSpec] = useState('');
  const [dialog, setDialog] = useState<{ doctor: Doctor | null } | null>(null);
  const [info, setInfo] = useState(false);
  const [ask, setAsk] = useState<Doctor | null>(null);
  const [busy, setBusy] = useState(false);

  const specs = useMemo(() => [...new Set(list.map((d) => pick(d.specialtyAr, d.specialtyEn).trim()).filter(Boolean))], [list, ar]); // eslint-disable-line react-hooks/exhaustive-deps
  const needle = q.trim().toLowerCase();
  const shown = list.filter((d) => {
    if (spec && pick(d.specialtyAr, d.specialtyEn).trim() !== spec) return false;
    if (!needle) return true;
    return [d.nameAr, d.nameEn, d.specialtyAr, d.specialtyEn, d.notesAr, d.notesEn].some((x) => (x || '').toLowerCase().includes(needle));
  });
  const filtering = !!needle || !!spec;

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

  const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${on ? 'border-primary bg-primary text-white' : 'border-line bg-white text-secondary hover:border-primary'}`;
  const small = 'h-8 rounded-full border border-line bg-white px-3 text-xs font-semibold shadow-sm transition hover:border-primary hover:text-primary disabled:opacity-30';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageManageBar show={can('settings.read') || mayUpdate} settingsUrl={can('settings.read') ? '/admin/settings?page=medical&tab=settings' : undefined}>
        {mayUpdate && <>
          <ManageBtn onClick={() => setDialog({ doctor: null })}>＋ {ar ? 'إضافة طبيب / قسم' : 'Add doctor / department'}</ManageBtn>
          <ManageBtn tone="ghost" onClick={() => setInfo(true)}>✎ {ar ? 'معلومات المركز والدوام' : 'Center info & hours'}</ManageBtn>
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

      {(winter || summer || phones.length > 0 || fb) && (
        <section className="mb-8 grid gap-4 md:grid-cols-3" aria-label={t('med.hours')}>
          {(winter || summer) && (
            <div className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-primary"><ContactIcon name="hours" size={18} />{t('med.hours')}</h2>
              <ul className="space-y-2 text-sm leading-7">
                {winter && <li><span className="me-2 rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-secondary">{t('med.winter')}</span>{winter}</li>}
                {summer && <li><span className="me-2 rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-secondary">{t('med.summer')}</span>{summer}</li>}
              </ul>
            </div>
          )}
          {phones.length > 0 && (
            <div className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-primary"><ContactIcon name="phone" size={18} />{t('med.phones')}</h2>
              <ul className="flex flex-wrap gap-2">
                {phones.map((p) => <li key={p}><a href={telHref(p)} dir="ltr" className="inline-block rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-bold text-secondary transition hover:bg-primary hover:text-white">{p}</a></li>)}
              </ul>
            </div>
          )}
          {fb && (
            <div className="flex flex-col items-start justify-center gap-3 rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-primary"><SocialIcon name="facebook_url" size={18} />{t('med.facebook')}</h2>
              <a href={fb} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white shadow-lift transition hover:-translate-y-px hover:brightness-110">{t('med.facebook')}</a>
            </div>
          )}
        </section>
      )}

      {services.length > 0 && (
        <section className="mb-8" aria-label={t('med.services')}>
          <h2 className="mb-4 border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{t('med.services')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((x) => (
              <li key={x}>
                <button type="button" onClick={() => { setSpec(spec === x ? '' : x); document.getElementById('medical-doctors')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                  className={`flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-start text-sm font-bold shadow-card ring-1 transition hover:-translate-y-0.5 ${spec === x ? 'bg-primary text-white ring-primary' : 'bg-white text-secondary ring-line hover:ring-accent'}`}>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${spec === x ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'}`} aria-hidden="true">✚</span>
                  <span className="min-w-0">{x}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="medical-doctors" className="scroll-mt-24" aria-label={t('med.doctors')}>
        <h2 className="mb-4 border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{t('med.doctors')}</h2>
        {list.length > 0 && (
          <div className="mb-5 space-y-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-line">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={ar ? 'ابحث باسم الطبيب أو الاختصاص' : 'Search by doctor or specialty'} aria-label={ar ? 'بحث' : 'Search'}
              className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15" />
            {specs.length > 1 && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setSpec('')} className={chip(!spec)}>{ar ? 'الكل' : 'All'}</button>
                {specs.map((x) => <button key={x} type="button" onClick={() => setSpec(spec === x ? '' : x)} className={chip(spec === x)}>{x}</button>)}
              </div>
            )}
            <p className="text-xs text-gray-500">{shown.length} / {list.length}</p>
          </div>
        )}

        {shown.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((d) => {
              const sp = pick(d.specialtyAr, d.specialtyEn);
              const nm = pick(d.nameAr, d.nameEn);
              const sched = lines(pick(d.scheduleAr, d.scheduleEn));
              const note = pick(d.notesAr, d.notesEn);
              const n = all.findIndex((x) => x.id === d.id);
              return (
                <article key={d.id} className={`flex flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-accent/70 ${d.active ? '' : 'opacity-70'}`}>
                  <div className="flex-1 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {nm && sp && <span className="rounded-full bg-accent/20 px-2.5 py-0.5 text-xs font-bold text-secondary">{sp}</span>}
                      {!d.active && <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-bold text-gray-600">{ar ? 'مخفي عن الزوار' : 'Hidden'}</span>}
                    </div>
                    <h3 className="mt-2 text-lg font-extrabold leading-snug text-secondary">{nm || sp}</h3>
                    <ul className="mt-3 space-y-2">
                      {sched.map((ln, k) => {
                        const [days, time] = ln.includes('|') ? ln.split('|').map((x) => x.trim()) : [ln, ''];
                        return (
                          <li key={k} className="rounded-xl bg-primary/[0.05] px-3 py-2 text-xs leading-6 text-[color:var(--muted)]">
                            <span className="block font-semibold text-ink/80">{days}</span>
                            {time && <span className="mt-0.5 inline-block rounded bg-primary/10 px-1.5 font-bold text-primary" dir="ltr">{time}</span>}
                          </li>
                        );
                      })}
                    </ul>
                    {note && <p className="mt-3 border-t border-line pt-2 text-xs font-semibold text-gray-600">{note}</p>}
                  </div>
                  {mayUpdate && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-line bg-gray-50 p-2" data-manage>
                      <button type="button" className={small} onClick={() => setDialog({ doctor: d })}>✎ {t('mg.editItem')}</button>
                      <button type="button" className={small} onClick={() => toggle(d)}>{d.active ? (ar ? '🙈 إخفاء' : '🙈 Hide') : (ar ? '👁 إظهار' : '👁 Show')}</button>
                      {!filtering && <>
                        <button type="button" className={small} disabled={n <= 0} onClick={() => move(d, -1)} aria-label={ar ? 'تقديم' : 'Move earlier'}>↑</button>
                        <button type="button" className={small} disabled={n < 0 || n >= all.length - 1} onClick={() => move(d, 1)} aria-label={ar ? 'تأخير' : 'Move later'}>↓</button>
                      </>}
                      <button type="button" className={`${small} text-red-600 hover:border-red-400 hover:text-red-600`} onClick={() => setAsk(d)}>🗑 {t('mg.deleteItem')}</button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : list.length > 0 ? (
          <p className="py-10 text-center text-gray-500">{ar ? 'لا توجد نتائج مطابقة' : 'No matching results'}</p>
        ) : null}
      </section>
      {!hasInfo && list.length === 0 && <p className="py-10 text-center text-gray-500">{t('med.empty')}</p>}
    </div>
  );
}
