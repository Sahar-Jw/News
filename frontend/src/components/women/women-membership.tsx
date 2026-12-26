'use client';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useSite } from '@/components/site/site-context';
import { FormBySlug } from '@/components/site/dynamic-form';
import { Button, Center, Modal, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { ConfirmDelete, ItemActions, ManageBtn, ManageLink, PageManageBar } from '@/components/site/page-manage-bar';
import { InlineIcon } from '@/components/site/pro-icon';
import type { PublicService } from '@/components/site/services-shared';
import { MembershipFaq, MembershipHeader, MembershipService } from '@/components/site/membership-view';
import { Item, WomenMembershipData, bySortOrder, isShown, lines, readMembership } from '@/lib/women-membership';
const Editor = dynamic(() => import('@/components/admin/women-membership-admin').then((m) => m.WomenMembershipAdmin), { ssr: false });
const ItemDialog = dynamic(() => import('@/components/admin/women-membership-admin').then((m) => m.WomenItemDialog), { ssr: false });
const ServiceForm = dynamic(() => import('@/components/admin/women-membership-admin').then((m) => m.WomenServiceDialog), { ssr: false });

type ListKey = 'services' | 'faqs';

/**
 * The committee's membership page: the same layout and manager bar as the Chamber's /membership page, in the committee's theme colours.
 * Its data is its own (setting women.membership, form "women-membership"), so editing it never changes the Chamber's page.
 */
export function WomenMembership() {
  const { lang, t } = useI18n();
  const ar = lang === 'ar';
  const tr = (a: string, e: string) => (ar ? a : e);
  const { s, ready } = useSite();
  const { can } = useAuth();
  const toast = useToast();
  const [saved, setSaved] = useState<WomenMembershipData | null>(null);
  const [editPage, setEditPage] = useState(false);
  const [dialog, setDialog] = useState<{ list: ListKey; item?: Item } | null>(null);
  const [ask, setAsk] = useState<{ list: ListKey; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [apply, setApply] = useState(false);

  if (!ready && !saved) return <Center><Spinner /></Center>;
  const d = saved ?? readMembership(s('women', 'membership'));
  const pick = (o: object, k: string): string => { const x = o as Record<string, string>; return String((ar ? x[`${k}Ar`] || x[`${k}En`] : x[`${k}En`] || x[`${k}Ar`]) ?? '').trim(); };

  // the committee's services in the same shape as the Chamber's, so the very same component draws them
  const services = d.services.filter(isShown).sort(bySortOrder).map((x, i): PublicService & { item: Item } => ({
    item: x, id: i, kind: (x.kind || 'membership') as PublicService['kind'], name: pick(x, 'name'), description: pick(x, 'description'), audience: pick(x, 'audience'), department: pick(x, 'department'), departmentUrl: x.departmentUrl ?? '',
    duration: pick(x, 'duration'), location: pick(x, 'location'), fee: pick(x, 'fee'), imageUrl: x.imagePath ? `/api/files/${x.imagePath}` : null, documents: lines(pick(x, 'documents')), steps: lines(pick(x, 'steps')), notes: lines(pick(x, 'notes')),
    feeTiers: lines(pick(x, 'fees')).map((l) => { const [label, ...rest] = l.split('|'); return { label: label.trim(), amount: rest.join('|').trim() }; }),
    // the service's own form (file first, then link); the page's "downloadable form link" is the fallback of the first one
    formUrl: x.formPath ? `/api/files/${x.formPath}` : x.formUrl || (i === 0 && /^(https?:\/\/|\/)/i.test(d.formLink) ? d.formLink : ''), formIsFile: !!x.formPath,
  }));
  const first = services[0];
  // like the Chamber's page: without a text of its own, the header introduces the first service
  const fromService = !pick(d, 'intro') && !!first;
  const title = fromService ? first.name : pick(d, 'title') || t('mb.title');
  const description = fromService ? first.description : pick(d, 'intro');

  const mayEdit = can('settings.update') && can('settings.read');
  const mayRequests = can('forms.submissions.read');
  const run = async (change: (x: WomenMembershipData) => WomenMembershipData, done: string) => {
    setBusy(true);
    try {
      const { changeMembership } = await import('@/components/admin/women-membership-admin');
      setSaved(await changeMembership(change, tr('نفّذ ملف SQL أولاً', 'Run the SQL file first')));
      toast(done);
      setAsk(null);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const actions = (list: ListKey, item: Item) => <ItemActions onEdit={() => setDialog({ list, item })} onDelete={() => setAsk({ list, id: item.id })} />;
  const close = () => setApply(false);

  return (
    <div className="space-y-6">
      <PageManageBar show={mayEdit || mayRequests}>
        {mayEdit && first && <ManageBtn onClick={() => setDialog({ list: 'services', item: first.item })}><InlineIcon name="edit" />{t('mb.editService')}</ManageBtn>}
        {mayEdit && <ManageBtn onClick={() => setDialog({ list: 'services' })}>＋ {tr('إضافة خدمة', 'Add service')}</ManageBtn>}
        {mayEdit && <ManageLink tone="solid" to="/admin/settings?page=women&tab=membership">▤ {t('sv.manage')}</ManageLink>}
        {mayRequests && <ManageLink to="/admin/settings?page=women&tab=applications"><InlineIcon name="inbox" />{t('mg.requests')}</ManageLink>}
        {mayEdit && <ManageBtn tone="ghost" onClick={() => setEditPage(true)}><InlineIcon name="edit" />{t('mg.pageContent')}</ManageBtn>}
        {mayEdit && <button type="button" disabled={busy} onClick={() => run((x) => ({ ...x, isOpen: !d.isOpen }), t(d.isOpen ? 'mg.membershipClosed' : 'mg.membershipOpened'))} className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-white px-3.5 py-1.5 text-xs font-bold text-primary shadow-sm transition hover:bg-primary/10 disabled:opacity-50"><InlineIcon name={d.isOpen ? 'pause' : 'play'} />{t(d.isOpen ? 'mg.closeMembership' : 'mg.openMembership')}</button>}
        {mayEdit && <ManageBtn tone="ghost" onClick={() => setDialog({ list: 'faqs' })}>＋ {t('faq.add')}</ManageBtn>}
      </PageManageBar>

      <MembershipHeader title={title} description={description} isOpen={d.isOpen} applyLabel={tr('قدّمي طلب الانتساب', 'Apply for membership')} onApply={() => setApply(true)} />

      {services.length === 0 ? (
        <p className="rounded-2xl bg-white p-5 text-center text-sm text-gray-500 shadow-card ring-1 ring-line">{t('mb.soon')}</p>
      ) : (
        <div className="space-y-8">
          {services.map((x, i) => (
            <MembershipService key={x.item.id} s={x} showImage inHeader={fromService && i === 0} docsAnchor={i === 0} detailsLink={false}
              actions={mayEdit ? <div className="border-t border-line pt-3">{actions('services', x.item)}</div> : undefined} />
          ))}
        </div>
      )}

      <MembershipFaq
        items={d.faqs.map((f) => ({ key: f.id, question: pick(f, 'q'), answer: <p className="whitespace-pre-line text-sm leading-7">{pick(f, 'a')}</p>, item: f }))}
        actions={mayEdit ? (f) => actions('faqs', f) : undefined}
      />

      <Modal open={editPage} onClose={() => setEditPage(false)} title={tr('تعديل صفحة الانتساب', 'Edit the membership page')} wide brand>
        {editPage && <Editor onSaved={(v) => { setSaved(v); setEditPage(false); }} />}
      </Modal>
      {dialog?.list === 'services' && <ServiceForm key={dialog.item?.id ?? 'new-service'} item={dialog.item} onClose={() => setDialog(null)} onSaved={setSaved} />}
      {dialog?.list === 'faqs' && <ItemDialog key={dialog.item?.id ?? 'new-faq'} item={dialog.item} onClose={() => setDialog(null)} onSaved={(v) => { setSaved(v); setDialog(null); }} />}
      {ask && <ConfirmDelete busy={busy} onClose={() => setAsk(null)} onConfirm={() => run((x) => ({ ...x, [ask.list]: x[ask.list].filter((y) => y.id !== ask.id) }), t('app.deleted'))} />}

      <Modal open={apply} onClose={close} title={t('mb.online')} wide brand>
        {/* the fields are the dashboard form "women-membership" (Forms -> Forms) */}
        <FormBySlug slug="women-membership" onDone={() => undefined}
          doneExtra={<><p className="text-sm text-gray-600">{t('mb.receivedHint')}</p>{services.some((x) => x.documents.length > 0) && <a href="#required-docs" onClick={close} className="mt-2 inline-block text-sm font-semibold text-primary underline">{t('mb.documents')}</a>}<div className="mt-3"><Button type="button" onClick={close}>{t('mb.close')}</Button></div></>} />
      </Modal>
    </div>
  );
}
