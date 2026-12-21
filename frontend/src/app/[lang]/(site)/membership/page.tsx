'use client';
import { FormBySlug } from '@/components/site/dynamic-form';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Modal, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { ConfirmDelete, ItemActions, ManageBtn, ManageLink, PageManageBar } from '@/components/site/page-manage-bar';
import dynamic from 'next/dynamic';
import { PublicService } from '@/components/site/services-shared';
import { InlineIcon } from '@/components/site/pro-icon';
import { MembershipFaq, MembershipHeader, MembershipService } from '@/components/site/membership-view';
const FaqDialog = dynamic(() => import('@/components/admin/faqs-admin').then((m) => m.FaqDialog), { ssr: false });
const ServiceDialog = dynamic(() => import('@/components/admin/services-admin').then((m) => m.ServiceDialog), { ssr: false });

interface Page { isOpen: boolean }
interface Faq { id: number; question: string; answer: string }

/** the types of service of the Merchant Service Center that this page shows (add 'renewal' here to show the renewal service too) */
const SHOWN_KINDS = ['membership'];

/**
 * Membership page. The information (conditions, required documents, fees by grade, steps, notes, form) is the membership service of the
 * Merchant Service Center - add or change it there or with the buttons on top of this page - so it is never typed twice. What belongs to this
 * page only is the online application and its open / closed switch, and the FAQ below, which is edited right here.
 */
export default function MembershipPage() {
  const { lang, t } = useI18n();
  const toast = useToast();
  const [page, setPage] = useState<Page | null>(null);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [services, setServices] = useState<PublicService[] | null>(null);
  const [form, setForm] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const { can } = useAuth();
  // manager tools (hidden from visitors): the service / question windows (id = edit, none = new) and what waits for the delete confirmation
  const [svcDialog, setSvcDialog] = useState<{ id?: number } | null>(null);
  const [faqDialog, setFaqDialog] = useState<{ id?: number } | null>(null);
  const [askFaq, setAskFaq] = useState<Faq | null>(null);
  const [mgBusy, setMgBusy] = useState(false);

  const load = useCallback(() => {
    api<Page>('/public/membership', { params: { lang }, cache: 'no-store' }).then(setPage).catch(() => setPage({ isOpen: true }));
    api<Faq[]>('/public/faqs', { params: { lang, scope: 'membership' }, cache: 'no-store' }).then(setFaqs).catch(() => setFaqs([]));
    api<PublicService[]>('/public/services', { params: { lang }, cache: 'no-store' }).then((r) => setServices(r.filter((s) => SHOWN_KINDS.includes(s.kind)))).catch(() => setServices([]));
  }, [lang]);
  useEffect(() => { load(); }, [load]);

  const mayRequests = can('membership.read');
  const mayToggle = can('membership.update') && can('membership.read');
  const mayAddSvc = can('services.create'), mayEditSvc = can('services.update') && can('services.read'), maySvc = can('services.read');
  const mayAddFaq = can('faqs.create'), mayEditFaq = can('faqs.update') && can('faqs.read'), mayDeleteFaq = can('faqs.delete');
  const toggleOpen = async () => {
    if (!page) return;
    setMgBusy(true);
    try {
      await api('/admin/membership/settings', { method: 'PATCH', body: { isOpen: !page.isOpen } });
      toast(t(page.isOpen ? 'mg.membershipClosed' : 'mg.membershipOpened'));
      load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setMgBusy(false); }
  };
  const removeFaq = async () => {
    if (!askFaq) return;
    setMgBusy(true);
    try {
      await api(`/admin/faqs/${askFaq.id}`, { method: 'DELETE' });
      toast(t('app.deleted'));
      setAskFaq(null);
      load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setMgBusy(false); }
  };

  const close = () => { setForm(false); setDone(null); };
  const first = services?.[0];
  const hasDocs = !!services?.some((s) => s.documents.length > 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <PageManageBar show={mayRequests || maySvc || mayAddSvc || mayAddFaq || mayEditFaq || mayDeleteFaq} settingsUrl={maySvc ? '/admin/settings?page=membership&tab=services' : undefined}>
        {mayEditSvc && first && <ManageBtn onClick={() => setSvcDialog({ id: first.id })}><InlineIcon name="edit" />{t('mb.editService')}</ManageBtn>}
        {mayAddSvc && services && !first && <ManageBtn onClick={() => setSvcDialog({})}>＋ {t('mb.addService')}</ManageBtn>}
        {maySvc && <ManageLink tone="solid" to="/admin/settings?page=membership&tab=services">▤ {t('sv.manage')}</ManageLink>}
        {mayRequests && <ManageLink to="/admin/settings?page=membership&tab=applications"><InlineIcon name="inbox" />{t('mg.requests')}</ManageLink>}
        {mayRequests && <ManageLink to="/admin/settings?page=membership&tab=content"><InlineIcon name="edit" />{t('mg.pageContent')}</ManageLink>}
        {mayToggle && page && <button type="button" disabled={mgBusy} onClick={toggleOpen} className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-white px-3.5 py-1.5 text-xs font-bold text-primary shadow-sm transition hover:bg-primary/10 disabled:opacity-50"><InlineIcon name={page.isOpen ? 'pause' : 'play'} />{t(page.isOpen ? 'mg.closeMembership' : 'mg.openMembership')}</button>}
        {mayAddFaq && <ManageBtn tone="ghost" onClick={() => setFaqDialog({})}>＋ {t('faq.add')}</ManageBtn>}
      </PageManageBar>

      <MembershipHeader title={first?.name || t('mb.title')} description={first?.description} isOpen={page?.isOpen !== false} onApply={() => setForm(true)} />

      {/* the membership service(s) of the Merchant Service Center, exactly as entered there */}
      {!services ? <Center><Spinner /></Center> : services.length === 0 ? (
        <p className="rounded-2xl bg-white p-5 text-center text-sm text-gray-500 shadow-card ring-1 ring-line">{t('mb.noService')}</p>
      ) : (
        <div className="space-y-8">
          {services.map((s, i) => (
            <MembershipService key={s.id} s={s} inHeader={i === 0}
              actions={mayEditSvc ? <div className="border-t border-line pt-3"><ItemActions onEdit={() => setSvcDialog({ id: s.id })} /></div> : undefined} />
          ))}
        </div>
      )}

      <MembershipFaq
        items={faqs.map((f) => ({ key: f.id, question: f.question, answer: <div className="prose-news" dangerouslySetInnerHTML={{ __html: f.answer }} />, item: f }))}
        actions={mayEditFaq || mayDeleteFaq ? (f) => <ItemActions onEdit={mayEditFaq ? () => setFaqDialog({ id: f.id }) : undefined} onDelete={mayDeleteFaq ? () => setAskFaq(f) : undefined} /> : undefined}
      />

      {svcDialog && <ServiceDialog key={svcDialog.id ?? 'new'} id={svcDialog.id} defaultKind="membership" onClose={() => setSvcDialog(null)} onSaved={() => { setSvcDialog(null); load(); }} />}
      {faqDialog && <FaqDialog key={faqDialog.id ?? 'new'} id={faqDialog.id} scope="membership" onClose={() => setFaqDialog(null)} onSaved={load} />}
      {askFaq && <ConfirmDelete busy={mgBusy} onConfirm={removeFaq} onClose={() => setAskFaq(null)} />}

      <Modal open={form} onClose={close} title={t('mb.online')} wide>
        {/* the fields are the dashboard form "membership" (Forms → Forms): edit, add and delete them there */}
        <FormBySlug slug="membership" onDone={(r) => setDone(r.reference)}
          doneExtra={<><p className="text-sm text-gray-600">{t('mb.receivedHint')}</p>{hasDocs && <a href="#required-docs" onClick={close} className="mt-2 inline-block text-sm font-semibold text-primary underline">{t('mb.documents')}</a>}<div className="mt-3"><Button type="button" onClick={close}>{t('mb.close')}</Button></div></>} />
      </Modal>
    </div>
  );
}
