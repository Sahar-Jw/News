'use client';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useSite } from '@/components/site/site-context';
import { FormBySlug } from '@/components/site/dynamic-form';
import { Button, Modal } from '@/components/ui/ui';
import { Checklist, FeeTiers, NoteBox, Section } from '@/components/site/service-ui';
import { NumberedList } from '@/components/site/pro-icon';
import { WomenMembershipData, lines, readMembership } from '@/lib/women-membership';
const Editor = dynamic(() => import('@/components/admin/women-membership-admin').then((m) => m.WomenMembershipAdmin), { ssr: false });

/** The committee's own membership page, in the committee's theme (its data: Settings -> Women -> Membership page). */
export function WomenMembership() {
  const { lang, href } = useI18n();
  const ar = lang === 'ar';
  const tr = (a: string, e: string) => (ar ? a : e);
  const { s } = useSite();
  const { can } = useAuth();
  const [saved, setSaved] = useState<WomenMembershipData | null>(null);
  const [edit, setEdit] = useState(false);
  const [apply, setApply] = useState(false);
  const d = saved ?? readMembership(s('women', 'membership'));
  const pick = (o: Record<string, any>, k: string): string => String((ar ? o[`${k}Ar`] || o[`${k}En`] : o[`${k}En`] || o[`${k}Ar`]) ?? '');
  const chip = 'rounded-full border border-primary/40 bg-white px-4 py-2 text-sm font-bold text-primary shadow-sm hover:bg-primary/10';
  return (
    <div className="space-y-6">
      {can('settings.update', 'forms.submissions.read') && (
        <div className="flex flex-wrap justify-end gap-2 rounded-2xl bg-white px-4 py-3 shadow-card ring-1 ring-accent/40">
          {can('settings.update') && <button type="button" className={chip} onClick={() => setEdit(true)}>✎ {tr('تعديل الصفحة', 'Edit page')}</button>}
          {can('settings.read') && <Link className={chip} href={href('/admin/settings?page=women&tab=membership')}>⚙ {tr('إعدادات الانتساب', 'Membership settings')}</Link>}
          {can('forms.submissions.read') && <Link className={chip} href={href('/admin/settings?page=women&tab=applications')}>{tr('طلبات الانتساب', 'Requests')}</Link>}
        </div>
      )}
      <header className="flex flex-col items-start gap-4 rounded-3xl bg-secondary p-6 text-white shadow-card md:flex-row md:items-center md:justify-between md:p-9">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-extrabold md:text-3xl">{pick(d, 'title') || tr('الانتساب', 'Membership')}</h1>
          <p className="mt-2 whitespace-pre-line text-sm leading-7 text-white/85">{pick(d, 'intro')}</p>
        </div>
        {d.isOpen ? <button type="button" onClick={() => setApply(true)} className="shrink-0 rounded-full bg-accent px-8 py-3 font-extrabold text-secondary shadow-lift hover:brightness-110">{tr('قدّمي طلب الانتساب', 'Apply for membership')}</button>
          : <p className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold">{tr('استقبال الطلبات مغلق حالياً', 'Applications are closed for now')}</p>}
      </header>
      {d.services.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-sm text-gray-500 ring-1 ring-line">{tr('ستتوفر معلومات الانتساب قريباً', 'Membership information is coming soon')}</p>}
      {d.services.map((x) => {
        const facts = ([[tr('الفئة المستفيدة', 'Who it is for'), pick(x, 'audience')], [tr('الجهة المسؤولة', 'Department'), pick(x, 'department')], [tr('المدة', 'Duration'), pick(x, 'duration')], [tr('المكان', 'Location'), pick(x, 'location')]] as const).filter(([, v]) => v);
        const fees = lines(pick(x, 'fees')).map((l) => { const [label, ...rest] = l.split('|'); return { label: label.trim(), amount: rest.join('|').trim() }; });
        const docs = lines(pick(x, 'documents')), steps = lines(pick(x, 'steps')), notes = lines(pick(x, 'notes'));
        return (
          <section key={x.id} className="space-y-4">
            <div>
              <h2 className="border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{pick(x, 'name')}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-7 text-gray-700">{pick(x, 'description')}</p>
            </div>
            {facts.length > 0 && <dl className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">{facts.map(([k, v]) => <div key={k} className="rounded-xl bg-white px-3.5 py-3 shadow-card ring-1 ring-line"><dt className="text-[11px] font-semibold text-gray-500">{k}</dt><dd className="text-sm font-bold text-secondary">{v}</dd></div>)}</dl>}
            {fees.length > 0 && <Section title={tr('الرسوم', 'Fees')} icon="card"><FeeTiers tiers={fees} /></Section>}
            <div className={`grid items-start gap-5 ${docs.length && steps.length ? 'lg:grid-cols-2' : ''}`}>
              {docs.length > 0 && <Section title={tr('الوثائق المطلوبة', 'Required documents')} icon="file"><Checklist items={docs} /></Section>}
              {steps.length > 0 && <Section title={tr('الخطوات', 'Steps')} icon="clipboard"><NumberedList items={steps} /></Section>}
            </div>
            <NoteBox notes={notes} />
          </section>
        );
      })}
      {/^(https?:\/\/|\/)/i.test(d.formLink) && <a href={d.formLink} target="_blank" rel="noopener noreferrer" className={`inline-block ${chip}`}>⬇ {tr('نموذج الانتساب', 'Membership form')}</a>}
      {d.faqs.length > 0 && (
        <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
          <h2 className="mb-3 border-s-4 border-accent ps-3 text-lg font-bold text-secondary">{tr('الأسئلة الشائعة', 'Frequently asked questions')}</h2>
          <div className="space-y-2">{d.faqs.map((f) => <details key={f.id} className="rounded-xl border border-line p-3"><summary className="cursor-pointer font-semibold text-secondary">{pick(f, 'q')}</summary><p className="mt-2 whitespace-pre-line text-sm leading-7">{pick(f, 'a')}</p></details>)}</div>
        </section>
      )}
      <Modal open={edit} onClose={() => setEdit(false)} title={tr('تعديل صفحة الانتساب', 'Edit the membership page')} wide>
        {edit && <Editor onSaved={(v) => { setSaved(v); setEdit(false); }} />}
      </Modal>
      <Modal open={apply} onClose={() => setApply(false)} title={tr('طلب الانتساب', 'Membership application')} wide>
        <FormBySlug slug="women-membership" onDone={() => undefined} doneExtra={<div className="mt-3"><Button type="button" onClick={() => setApply(false)}>{tr('إغلاق', 'Close')}</Button></div>} />
      </Modal>
    </div>
  );
}
