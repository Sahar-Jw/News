'use client';
import { WindowRules } from '@/components/admin/window-rules';
import { ExtraFields } from '@/components/admin/extra-fields';
import { useEffect, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { fmtDate } from '@/lib/utils';
import { parseYoutubeId } from '@/lib/youtube';
import { Button, Field, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { Col, DataTable, FilterDef } from '@/components/admin/data-table';
import { RequirePerm } from '@/components/admin/guard';
import { ImageSet, ImageSetField, appendImages, coverField, coverItems, emptyImageSet, imageSetOf, imageTotal, releaseImages } from '@/components/admin/image-set-field';
import { CoverLayout, CoverStyle, useCoverChoice, useCoverStyleSeed } from '@/lib/cover';
import { CoverStylePanel } from '@/components/admin/cover-picker';

/** an item can hold pictures and a video, so there is one list of categories */
const CATEGORIES = ['meeting', 'event', 'exhibition', 'conference', 'visit', 'committee', 'course', 'expo', 'activity', 'coverage', 'encounter'];
interface Row { id: number; titleAr: string; titleEn: string; youtubeUrl: string; category: string; images: string[]; imageUrls: string[]; imageCount: number; thumbnail: string | null; thumbnailLayout?: CoverLayout | null; committeeId: number | null; createdAt: string; newsId: number | null; extraImages: string[]; extraImageUrls: string[] }
/** `cover`: the picture chosen as the cover (saved path, or the object URL of a new file); null = the first picture */
interface Draft { id?: number; newsId?: number | null; ownImages?: string[]; titleAr: string; titleEn: string; youtubeUrl: string; category: string; committeeId: string; imgs: ImageSet; cover: string | null; style: CoverStyle }
interface CommitteeOpt { id: number; name: string }

/**
 * The add / edit window of one album or video. Used by the Settings table and by the public Gallery page (so a manager does not
 * have to leave the page). Give `id` to edit (loaded here); without it a new album is added.
 */
export function GalleryDialog({ id, onClose, onSaved }: { id?: number; onClose: () => void; onSaved: () => void }) {
  const { t, lang } = useI18n();
  const toast = useToast();
  const [draft, setDraft] = useState<Draft | null>(id ? null : { titleAr: '', titleEn: '', youtubeUrl: '', category: '', committeeId: '', imgs: emptyImageSet(), cover: null, style: 'auto' });
  const [savedLayout, setSavedLayout] = useState<CoverLayout | null>(null);
  const [busy, setBusy] = useState(false);
  const [committees, setCommittees] = useState<CommitteeOpt[]>([]);

  // committees an album can be attached to, the Women Business Committee included (public list: no extra permission needed)
  useEffect(() => { api<CommitteeOpt[]>('/public/committees', { params: { lang, includeWomen: '1' } }).then(setCommittees).catch(() => setCommittees([])); }, [lang]);
  useEffect(() => {
    if (!id) return;
    api<Row>(`/admin/gallery/${id}`)
      .then((r) => { setSavedLayout(r.thumbnailLayout ?? null); return r; })
      .then((r) => setDraft({ id: r.id, newsId: r.newsId, ownImages: r.newsId ? r.imageUrls.filter((_, i) => !r.extraImages.includes(r.images[i])) : [], titleAr: r.titleAr, titleEn: r.titleEn, youtubeUrl: r.youtubeUrl, category: r.category, committeeId: r.committeeId ? String(r.committeeId) : '', imgs: r.newsId ? imageSetOf(r.extraImages, r.extraImageUrls) : imageSetOf(r.images, r.imageUrls), cover: r.thumbnail, style: 'auto' }))
      .catch((e) => { toast(e.message, 'err'); onClose(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // an album with several pictures lets the manager choose the cover and its card style; with one picture the style follows its shape
  const cc = useCoverChoice(draft ? coverItems(draft.imgs) : [], draft?.cover ?? null, draft?.style ?? 'auto');
  useCoverStyleSeed(savedLayout, cc.detected, (style) => setDraft((d) => (d ? { ...d, style } : d)));

  const close = () => { if (draft) releaseImages(draft.imgs); onClose(); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    const video = draft.youtubeUrl.trim();
    // pictures and the video are both optional, but one of them is needed (a news album always has the news pictures)
    if (video && !parseYoutubeId(video)) return toast(t('gl.youtubeInvalid'), 'err');
    if (!draft.newsId && imageTotal(draft.imgs) < 1 && !video) return toast(t('gl.needOne'), 'err');
    const fd = new FormData();
    if (!draft.newsId) {
      fd.append('titleAr', draft.titleAr.trim());
      fd.append('titleEn', draft.titleEn.trim());
      fd.append('youtubeUrl', video);
      fd.append('thumbnail', coverField(draft.imgs, draft.cover));
      fd.append('thumbnailLayout', cc.layout ?? '');
    }
    fd.append('category', draft.category);
    fd.append('committeeId', draft.committeeId);
    appendImages(fd, draft.imgs, !!draft.id);
    setBusy(true);
    try {
      await api(draft.id ? `/admin/gallery/${draft.id}` : '/admin/gallery', { method: draft.id ? 'PATCH' : 'POST', form: fd });
      toast(t('app.saved'));
      onSaved();
      close();
    } catch (err: any) { toast(err.message, 'err'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={close} title={draft?.id || id ? t('gl.edit') : t('gl.add')} wide>
      {!draft ? <div className="flex justify-center py-10"><Spinner /></div> : (
          <WindowRules form="gallery"><form onSubmit={save} className="space-y-3">
            {draft.newsId && <p className="rounded-xl bg-primary/5 px-3 py-2 text-xs leading-6 text-primary ring-1 ring-primary/20">{t('gl.newsAlbumHint')}</p>}
            <div className="grid gap-3 md:grid-cols-2">
              <Field label={t('oc.titleAr')}><input required readOnly={!!draft.newsId} maxLength={255} dir="rtl" className={`${inputCls} ${draft.newsId ? 'bg-gray-50 text-gray-500' : ''}`} value={draft.titleAr} onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })} /></Field>
              <Field label={t('gl.titleEnOpt')}><input readOnly={!!draft.newsId} maxLength={255} dir="ltr" className={`${inputCls} ${draft.newsId ? 'bg-gray-50 text-gray-500' : ''}`} value={draft.titleEn} onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })} /></Field>
              <Field label={t('gl.category')}>
                <select className={inputCls} value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                  <option value="">{t('gl.noCategory')}</option>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{t(`gl.cat.${c}`)}</option>)}
                </select>
              </Field>
              {committees.length > 0 && (
                <Field label={t('gl.committee')} hint={t('gl.committeeHint')}>
                  <select className={inputCls} value={draft.committeeId} onChange={(e) => setDraft({ ...draft, committeeId: e.target.value })}>
                    <option value="">{t('gl.noCommittee')}</option>
                    {committees.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
              )}
              {!draft.newsId && <div className="md:col-span-2">
                <Field label={t('gl.youtubeUrlOpt')} hint={t('gl.youtubeHint')}>
                  <input dir="ltr" maxLength={255} placeholder="https://www.youtube.com/watch?v=..." className={inputCls} value={draft.youtubeUrl} onChange={(e) => setDraft({ ...draft, youtubeUrl: e.target.value })} />
                </Field>
                {draft.youtubeUrl.trim() && (parseYoutubeId(draft.youtubeUrl)
                  ? <img src={`https://i.ytimg.com/vi/${parseYoutubeId(draft.youtubeUrl)}/mqdefault.jpg`} alt="" className="mt-2 h-24 rounded-lg object-contain bg-gray-100 ring-1 ring-line" />
                  : <p className="mt-1 text-xs text-red-600">{t('gl.youtubeInvalid')}</p>)}
              </div>}
            </div>
            {draft.newsId && (draft.ownImages?.length ?? 0) > 0 && (
              <Field label={t('gl.newsPictures')}>
                <div className="flex flex-wrap gap-2">{draft.ownImages!.map((u) => <img key={u} src={fileUrl(u, 160)} loading="lazy" decoding="async" alt="" className="h-16 w-12 rounded object-contain bg-gray-100 ring-1 ring-line" />)}</div>
              </Field>
            )}
            <Field label={draft.newsId ? t('gl.extraPictures') : t('gl.imagesOpt')} hint={draft.newsId ? undefined : t('gl.coverHint')}><ImageSetField value={draft.imgs} onChange={(imgs) => setDraft({ ...draft, imgs })} cover={draft.newsId ? undefined : draft.cover} onCover={draft.newsId ? undefined : (cover) => setDraft({ ...draft, cover })} /></Field>
            {!draft.newsId && <CoverStylePanel gallery items={coverItems(draft.imgs)} coverKey={cc.coverKey} onCover={(cover) => setDraft({ ...draft, cover })} style={draft.style} onStyle={(style) => setDraft({ ...draft, style })} detected={cc.detected} layout={cc.layout} sizes={cc.sizes} />}
            {!draft.newsId && <p className="text-xs text-gray-500">{t('gl.needOneHint')}</p>}
            <ExtraFields form="gallery" id={draft.id} />
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={close}>{t('app.cancel')}</Button><Button disabled={busy}>{t('app.save')}</Button></div>
          </form></WindowRules>
      )}
    </Modal>
  );
}

/** Image and video gallery: a titled photo album or a YouTube video, optionally classified (meetings, events, exhibitions ...) and attached to a committee. */
export function GalleryAdmin() {
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [dialog, setDialog] = useState<{ id?: number } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ row: Row; reload: () => void } | null>(null);
  const [key, setKey] = useState(0);
  // filters of the table: what the item holds, its classification and its committee (the Women Business Committee included)
  const [committeeOpts, setCommitteeOpts] = useState<CommitteeOpt[]>([]);
  useEffect(() => { api<CommitteeOpt[]>('/public/committees', { params: { lang, includeWomen: '1' } }).then(setCommitteeOpts).catch(() => setCommitteeOpts([])); }, [lang]);
  const filters: FilterDef[] = [
    { key: 'category', label: t('gl.category'), options: CATEGORIES.map((c) => ({ value: c, label: t(`gl.cat.${c}`) })) },
    ...(committeeOpts.length ? [{ key: 'committeeId', label: t('gl.committee'), options: committeeOpts.map((c) => ({ value: String(c.id), label: c.name })) }] : []),
  ];

  const cols: Col<Row>[] = [
    { key: 'titleAr', label: t('oc.titleAr') },
    { key: 'titleEn', label: t('oc.titleEn') },
    { key: 'youtubeUrl', searchable: false, label: t('gl.type'), render: (r) => [r.imageCount > 0 && t('gl.kind.photos'), r.youtubeUrl && t('gl.kind.video')].filter(Boolean).join(' + ') || '—', text: (r) => [r.imageCount > 0 && t('gl.kind.photos'), r.youtubeUrl && t('gl.kind.video')].filter(Boolean).join(' + ') },
    { key: 'category', searchable: false, label: t('gl.category'), render: (r) => (r.category ? t(`gl.cat.${r.category}`) : '—'), text: (r) => (r.category ? t(`gl.cat.${r.category}`) : '') },
    {
      key: 'imageCount', searchable: false, label: t('oc.imageCount'),
      render: (r) => (
        <div className="flex items-center gap-1">
          {(() => { const cover = r.imageUrls[Math.max(0, r.images.indexOf(r.thumbnail ?? ''))]; return cover ? <img src={fileUrl(cover, 160)} loading="lazy" decoding="async" alt="" className="h-8 w-10 rounded object-contain bg-gray-100" /> : null; })()}
          <span className="text-xs text-gray-500">{r.imageCount}</span>
        </div>
      ),
    },
    { key: 'createdAt', searchable: false, exportable: false, label: t('oc.created'), render: (r) => fmtDate(lang, r.createdAt) },
  ];

  const remove = async () => {
    if (!deleteTarget) return;
    try {
      await api(`/admin/gallery/${deleteTarget.row.id}`, { method: 'DELETE' });
      toast(t('app.deleted'));
      deleteTarget.reload();
      setDeleteTarget(null);
    } catch (err: any) { toast(err.message, 'err'); }
  };

  return (
    <RequirePerm any={['gallery.read']}>
      <h1 className="mb-4 text-2xl font-bold">{t('adm.gallery')}</h1>
      <DataTable<Row>
        endpoint="/admin/gallery" extras={['gallery']}
        columns={cols}
        filters={filters}
        dateFilter
        exportable={false}
        refreshKey={key}
        bulkDelete={{ path: '/admin/gallery/bulk-delete', can: can('gallery.delete') }}
        toolbar={can('gallery.create') && <Button onClick={() => setDialog({})}>＋ {t('gl.add')}</Button>}
        rowActions={(r, reload) => (
          <div className="flex gap-1">
            <a href={`/${lang}/gallery/${r.id}`} target="_blank" rel="noreferrer"><Button size="sm" variant="ghost">{t('app.view')}</Button></a>
            {can('gallery.update') && <Button size="sm" variant="outline" onClick={() => setDialog({ id: r.id })}>{t('app.edit')}</Button>}
            {can('gallery.delete') && <Button size="sm" variant="ghost" className="text-red-600" aria-label={t('app.delete')} onClick={() => setDeleteTarget({ row: r, reload })}>✕</Button>}
          </div>
        )}
      />
      {dialog && <GalleryDialog key={dialog.id ?? 'new'} id={dialog.id} onClose={() => setDialog(null)} onSaved={() => setKey((k) => k + 1)} />}
      <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title={t('app.confirm')}>
        <p className="mb-5">{t('tbl.confirmDelete')}</p>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>{t('app.cancel')}</Button><Button type="button" variant="danger" onClick={remove}>{t('app.delete')}</Button></div>
      </Modal>
    </RequirePerm>
  );
}
