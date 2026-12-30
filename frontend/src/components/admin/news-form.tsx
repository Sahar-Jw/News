'use client';
import { asList } from '@/lib/list';
import { UL } from '@/lib/upload-limits';
import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { SECTIONS, newsPerm, toLocalInput } from '@/lib/utils';
import { Button, Center, Field, FilePicker, Modal, Spinner, Stars, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { parseYoutubeId } from '@/lib/youtube';
import { YoutubeEmbed } from '@/components/site/youtube-embed';
import { RichEditor } from './rich-editor';
import { NewsMainCategoryKey, isNewsCategoryKey, newsCategoryKeyOf, newsCategoryLabel, normalizeCategoryLabel } from '@/lib/news-categories';
import { announceNewsSaved } from '@/lib/news-events';
import { CoverItem, CoverLayout, CoverStyle, coverFormValue, useCoverChoice, useCoverStyleSeed } from '@/lib/cover';
import { CoverStylePanel } from './cover-picker';

/**
 * "Add news" shown in a window on top of the current page instead of the separate /admin/news/edit page.
 * `category` pins a fixed media-center category (as on the board / committees / training pages), `section` a special section.
 */
export interface NewsDialogProps { category?: NewsMainCategoryKey; section?: string; onClose: () => void }

interface Existing {
  id: number; title: string; subject: string | null; mainCategory: string; subcategory: string | null; topics: string[] | null; body: string | null;
  images: string[] | null; imageUrls: string[]; thumbnailLayout?: CoverLayout | null; pdf: string | null; pdfs?: string[]; youtubeUrl: string | null; rating: number | null; isFeatured: boolean; publishAt: string | null; status: string; language: string; visibility: string;
}
interface NewImg { file: File; url: string }
const NEW = '__new__';

function Form({ dialog }: { dialog?: NewsDialogProps }) {
  const { t, href, lang, dir } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const sp = useSearchParams();
  // in a window the address of the page behind it is not the form's business (it may have its own ?id= or ?category=)
  const id = dialog ? null : sp.get('id');
  const sectionParam = dialog ? dialog.section ?? '' : sp.get('section') ?? '';
  const categoryParam = dialog ? dialog.category ?? '' : sp.get('category') ?? '';
  const fromParam = dialog ? '' : sp.get('from') ?? '';
  // where to go after saving: only a path inside this site
  const returnTo = fromParam.startsWith('/') && !fromParam.startsWith('//') ? fromParam : '';
  const isEdit = !!id;

  const [loading, setLoading] = useState(isEdit);
  const [busy, setBusy] = useState(false);
  const [cats, setCats] = useState<{ main: string[]; sub: string[] }>({ main: [], sub: [] });
  const [f, setF] = useState({
    title: '', subject: '', mainCategory: '', newMain: '', subcategory: '', newSub: '', topics: '', body: '', youtubeUrl: '', rating: '', isFeatured: false,
    publishAt: id ? '' : toLocalInput(new Date().toISOString()), status: 'published', language: lang as string, visibility: 'public',
  });
  const [existing, setExisting] = useState<string[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [fresh, setFresh] = useState<NewImg[]>([]);
  const [pdfFiles, setPdfFiles] = useState<File[]>([]); // new PDFs, uploaded on save
  const [pdfOld, setPdfOld] = useState<string[]>([]); // paths of the saved PDFs
  const [pdfGone, setPdfGone] = useState<Set<string>>(new Set());
  const [zoom, setZoom] = useState('');
  // cover picture + card style: only a record with several pictures offers a choice (see CoverStylePanel)
  const [cover, setCover] = useState<string | null>(null);
  const [coverStyle, setCoverStyle] = useState<CoverStyle>('auto');
  const [savedLayout, setSavedLayout] = useState<CoverLayout | null>(null);
  const [preview, setPreview] = useState(false);
  const [editorKey, setEditorKey] = useState(0);

  const set = (k: string, v: any) => setF((s) => ({ ...s, [k]: v }));
  // Special section: category is pinned. When editing a record we learn its section from the record itself.
  const section = sectionParam || (SECTIONS as readonly string[]).includes(f.mainCategory) ? (sectionParam || f.mainCategory) : '';
  const special = !!section;
  const single = section === 'TEAM' || section === 'COMPANY_OVERVIEW'; // these records have exactly one picture
  // opened from a page that owns one fixed main category (board, committees, training ...): the category is that page's and cannot be changed
  const pinned = !special && isNewsCategoryKey(categoryParam) ? newsCategoryLabel(categoryParam, f.language as string) : '';
  const mayChangeCategory = !pinned && (!isEdit || can('news.category.change'));
  const mayCreateCategory = can('news.category.create');
  const mayPublish = can('news.publish');
  const mayFeature = can('news.feature');
  const coverItems: CoverItem[] = [
    ...existing.filter((p) => !removed.has(p)).map((p) => ({ key: p, src: fileUrl(`/api/files/${p}`, 160) })),
    ...fresh.map((i) => ({ key: i.url, src: i.url })),
  ];
  const cc = useCoverChoice(coverItems, cover, coverStyle);
  useCoverStyleSeed(savedLayout, cc.detected, setCoverStyle);

  useEffect(() => { if (pinned) setF((x) => (x.mainCategory === pinned ? x : { ...x, mainCategory: pinned })); }, [pinned]);
  // only the categories of the record's language are offered (Arabic news: Arabic labels, English news: English labels)
  useEffect(() => {
    api<{ main: string[]; sub: string[] }>('/admin/news/categories', { params: { lang: f.language } }).then(setCats).catch(() => {});
  }, [f.language]);
  // switching the record's language turns a fixed category into its twin in the new language
  useEffect(() => {
    setF((x) => {
      const k = newsCategoryKeyOf(x.mainCategory);
      const next = k ? newsCategoryLabel(k, x.language) : x.mainCategory;
      return next === x.mainCategory ? x : { ...x, mainCategory: next };
    });
  }, [f.language]);
  useEffect(() => {
    if (!id) return;
    api<Existing>(`/admin/news/${id}`).then((n) => {
      setF({
        // the category as the list spells it: one spelling per category (no stray spaces, the older women's label shown as the fixed one, in the record's language)
        title: n.title, subject: n.subject ?? '', mainCategory: ((k) => (k ? newsCategoryLabel(k, n.language) : normalizeCategoryLabel(n.mainCategory)))(newsCategoryKeyOf(n.mainCategory)), newMain: '', subcategory: normalizeCategoryLabel(n.subcategory), newSub: '', topics: asList(n.topics).join(', '),
        body: n.body ?? '', youtubeUrl: n.youtubeUrl ?? '', rating: n.rating ? String(n.rating) : '', isFeatured: n.isFeatured, publishAt: toLocalInput(n.publishAt), status: n.status, language: n.language, visibility: n.visibility,
      });
      setExisting(asList(n.images));
      setSavedLayout(n.thumbnailLayout ?? null);
      setPdfOld(n.pdfs?.length ? n.pdfs : n.pdf ? [n.pdf] : []);
      setEditorKey((k) => k + 1);
    }).catch((e) => toast(e.message, 'err')).finally(() => setLoading(false));
    // eslint-disable-next-line
  }, [id]);

  const urlOf = (p: string) => fileUrl(`/api/files/${p}`);
  const isPdf = (x: File) => x.type === 'application/pdf' || /\.pdf$/i.test(x.name);
  // one picker for pictures and the PDF: the PDF goes to its own slot, pictures to the gallery
  const addFiles = (all: FileList | null) => {
    if (!all) return;
    const pdfs = [...all].filter(isPdf);
    const list = [...all].filter((x) => !isPdf(x));
    if (pdfs.length) {
      if (special) toast(t('ul.pdfNotHere'), 'err');
      else addPdfs(pdfs);
    }
    if (!list.length) return;
    const next = list.filter((x) => /^image\//.test(x.type) && x.size <= UL.imageBytes);
    if (next.length !== list.length) toast(t('ul.imageBig'), 'err');
    if (single) {
      // the new picture replaces the old one
      if (!next.length) return;
      fresh.forEach((i) => URL.revokeObjectURL(i.url));
      setRemoved(new Set(existing));
      setFresh([{ file: next[0], url: URL.createObjectURL(next[0]) }]);
      return;
    }
    setFresh((s) => [...s, ...next.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const addPdfs = (files: File[]) => {
    const ok = files.filter((x) => x.size <= UL.pdfBytes);
    if (ok.length !== files.length) toast(t('ul.pdfBig'), 'err');
    // the same file chosen twice is added once
    const fresh = ok.filter((x) => !pdfFiles.some((y) => y.name === x.name && y.size === x.size));
    const room = UL.maxPdfs - (pdfOld.length - pdfGone.size) - pdfFiles.length;
    if (fresh.length > room) toast(t('ul.tooManyPdfs'), 'err');
    if (room > 0 && fresh.length) setPdfFiles((s) => [...s, ...fresh.slice(0, room)]);
  };

  const ytId = parseYoutubeId(f.youtubeUrl);
  const ytBad = !!f.youtubeUrl.trim() && !ytId;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!special && ytBad) return toast(t('f.youtubeInvalid'), 'err');
    if (f.status === 'scheduled' && !f.publishAt) return toast(t('f.publishAtRequired'), 'err');
    const main = f.mainCategory === NEW ? f.newMain.trim() : f.mainCategory;
    const sub = f.subcategory === NEW ? f.newSub.trim() : f.subcategory;
    const fd = new FormData();
    fd.set('title', f.title);
    fd.set('subject', f.subject);
    fd.set('language', f.language);
    fd.set('visibility', f.visibility);
    fd.set('topics', f.topics);
    fd.set('body', f.body);
    if (!special) fd.set('youtubeUrl', f.youtubeUrl.trim());
    if (mayFeature) fd.set('isFeatured', String(f.isFeatured));
    if (mayPublish) {
      fd.set('status', f.status);
      fd.set('publishAt', f.publishAt ? new Date(f.publishAt).toISOString() : '');
    }
    if (section === 'TESTIMONIALS' || f.mainCategory === 'TESTIMONIALS') fd.set('rating', f.rating);
    if (!isEdit) {
      if (sectionParam) fd.set('section', sectionParam);
      else { fd.set('mainCategory', pinned || main); if (pinned) fd.set('categoryKey', categoryParam); }
    } else if (pinned) { fd.set('mainCategory', pinned); fd.set('categoryKey', categoryParam); }
    else if (mayChangeCategory && main) fd.set('mainCategory', main);
    if (!special) fd.set('subcategory', sub);
    if (isEdit) fd.set('keepImages', JSON.stringify(existing.filter((p) => !removed.has(p))));
    fresh.forEach((i) => fd.append('images', i.file));
    // the cover goes first on the server; the card style is what was measured (or chosen) for it
    fd.set('thumbnail', cc.several ? coverFormValue(cc.coverKey, fresh.map((i) => i.url)) : '');
    fd.set('thumbnailLayout', cc.layout ?? '');
    if (!special) {
      pdfFiles.forEach((p) => fd.append('pdf', p));
      if (isEdit) fd.set('keepPdfs', JSON.stringify(pdfOld.filter((p) => !pdfGone.has(p))));
    }

    setBusy(true);
    try {
      await api(isEdit ? `/admin/news/${id}` : '/admin/news', { method: isEdit ? 'PATCH' : 'POST', form: fd });
      toast(t('app.saved'));
      if (dialog) {
        // stay on the page the window was opened from: close it and let the page reload its list
        announceNewsSaved();
        router.refresh();
        dialog.onClose();
        return;
      }
      router.push(href(returnTo || (special ? `/admin/sections/${section}` : '/admin/news')));
    } catch (err: any) { toast(err.message, 'err'); } finally { setBusy(false); }
  };

  const back = href(returnTo || (special ? `/admin/sections/${section}` : '/admin/news'));
  const sectionOptions = useMemo(() => [...cats.main], [cats.main]);

  if (loading) return <Center><Spinner /></Center>;
  // a new record needs the create permission of its own section (regular news: news.create)
  if (!isEdit && !can(newsPerm('create', section))) return <Center>{t('adm.noAccess')}</Center>;
  // editing needs the update permission of the record's own section (regular news: news.update)
  if (isEdit && !can(newsPerm('update', section))) return <Center>{t('adm.noAccess')}</Center>;
  return (
    <form onSubmit={submit} className={dialog ? 'space-y-5' : 'mx-auto max-w-5xl space-y-5'}>
      {!dialog && (
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">{special ? t(`section.${section}`) : t('adm.news')} — {isEdit ? t('app.edit') : t('app.add')}</h1>
          <Link href={back} className="text-sm text-primary">← {t('app.back')}</Link>
        </div>
      )}

      <div className="grid gap-4 rounded-xl border bg-white p-5 md:grid-cols-2">
        <div className="md:col-span-2"><Field label={t('f.title')}><input required maxLength={255} className={inputCls} value={f.title} onChange={(e) => set('title', e.target.value)} /></Field></div>
        <div className="md:col-span-2"><Field label={t('f.subject')}><input maxLength={500} className={inputCls} value={f.subject} onChange={(e) => set('subject', e.target.value)} /></Field></div>

        {/* categories */}
        {special ? (
          <Field label={t('f.mainCategory')} hint={t('f.fixed')}>
            <input disabled className={inputCls} value={t(`section.${section}`)} />
          </Field>
        ) : (
          <>
            <Field label={t('f.mainCategory')} hint={pinned ? t('f.fixed') : undefined}>
              {pinned ? <input disabled className={inputCls} value={pinned} /> : mayChangeCategory ? (
                <>
                  <select required className={inputCls} value={f.mainCategory} onChange={(e) => set('mainCategory', e.target.value)}>
                    <option value="" disabled>—</option>
                    {sectionOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                    {f.mainCategory && f.mainCategory !== NEW && !sectionOptions.includes(f.mainCategory) && <option value={f.mainCategory}>{f.mainCategory}</option>}
                    {mayCreateCategory && <option value={NEW}>＋ {t('f.newCategory')}</option>}
                  </select>
                  {f.mainCategory === NEW && <input required maxLength={100} className={`${inputCls} mt-2`} placeholder={t('f.newCategory')} value={f.newMain} onChange={(e) => set('newMain', e.target.value)} />}
                </>
              ) : <input disabled className={inputCls} value={f.mainCategory} />}
            </Field>
            <Field label={t('f.subcategory')}>
              <select className={inputCls} value={f.subcategory} onChange={(e) => set('subcategory', e.target.value)}>
                <option value="">—</option>
                {cats.sub.map((c) => <option key={c} value={c}>{c}</option>)}
                {f.subcategory && f.subcategory !== NEW && !cats.sub.includes(f.subcategory) && <option value={f.subcategory}>{f.subcategory}</option>}
                {mayCreateCategory && <option value={NEW}>＋ {t('f.newCategory')}</option>}
              </select>
              {f.subcategory === NEW && <input required maxLength={100} className={`${inputCls} mt-2`} placeholder={t('f.newCategory')} value={f.newSub} onChange={(e) => set('newSub', e.target.value)} />}
            </Field>
          </>
        )}

        <Field label={t('f.topics')}><input className={inputCls} value={f.topics} onChange={(e) => set('topics', e.target.value)} /></Field>

        {(section === 'TESTIMONIALS') && (
          <Field label={t('f.rating')}>
            <div className="flex items-center gap-3">
              <select className={`${inputCls} max-w-24`} value={f.rating} onChange={(e) => set('rating', e.target.value)}>
                <option value="">—</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <Stars value={Number(f.rating) || 0} />
            </div>
          </Field>
        )}

        <Field label={t('f.language')}>
          <select className={inputCls} value={f.language} onChange={(e) => set('language', e.target.value)}><option value="ar">{t('l.ar')}</option><option value="en">{t('l.en')}</option></select>
        </Field>
        {section !== 'BREAKING' && <Field label={t('f.visibility')}>
          <select className={inputCls} value={f.visibility} onChange={(e) => set('visibility', e.target.value)}><option value="public">{t('v.public')}</option><option value="members">{t('v.members')}</option></select>
        </Field>}
        <Field label={t('f.status')}>
          <select className={inputCls} value={f.status} disabled={!mayPublish} onChange={(e) => set('status', e.target.value)}>
            <option value="scheduled">{t('s.scheduled')}</option><option value="published">{t('s.published')}</option>
          </select>
        </Field>
        <Field label={t('f.publishAt')}>
          <input type="datetime-local" className={inputCls} value={f.publishAt} disabled={!mayPublish} required={f.status === 'scheduled'} onChange={(e) => set('publishAt', e.target.value)} />
        </Field>
        {mayFeature && <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={f.isFeatured} onChange={(e) => set('isFeatured', e.target.checked)} />{t('f.featured')}</label>}
      </div>

      <div className="rounded-xl border bg-white p-5">
        <div className="mb-2 text-sm font-medium">{t('f.body')}</div>
        <RichEditor key={editorKey} value={f.body} onChange={(h) => set('body', h)} dir={f.language === 'ar' ? 'rtl' : 'ltr'} />
      </div>

      {!special && (
        <div className="rounded-xl border bg-white p-5">
          <Field label={t('f.youtube')} hint={t('f.youtubeHint')} error={ytBad ? t('f.youtubeInvalid') : undefined}>
            <input type="url" dir="ltr" maxLength={255} placeholder="https://www.youtube.com/watch?v=..." className={inputCls} value={f.youtubeUrl} onChange={(e) => set('youtubeUrl', e.target.value)} />
          </Field>
          {ytId && <div className="mx-auto max-w-xl"><YoutubeEmbed id={ytId} title={f.title} /></div>}
        </div>
      )}

      <div className="rounded-xl border bg-white p-5">
        <div className="mb-3 text-sm font-medium">{special ? t('f.images') : t('f.files')}</div>
        <FilePicker label={special ? t('f.addImages') : t('f.addFiles')} hint={special ? t('f.imageHint') : t('f.filesHint')} accept={special ? 'image/jpeg,image/png,image/webp,image/gif' : 'image/jpeg,image/png,image/webp,image/gif,application/pdf,.pdf'} multiple={!single} onChange={addFiles} />
        <div className="mt-4 flex flex-wrap gap-3">
          {existing.map((p) => {
            const gone = removed.has(p);
            return (
              <div key={p} className="relative">
                <img src={urlOf(p)} alt="" onClick={() => setZoom(urlOf(p))} className={`h-24 w-24 cursor-zoom-in rounded-lg border object-contain bg-gray-100 ${gone ? 'opacity-30' : ''}`} />
                <button type="button" onClick={() => { const n = new Set(removed); gone ? n.delete(p) : n.add(p); setRemoved(n); }} className={`absolute -end-2 -top-2 rounded-full px-1.5 text-xs text-white ${gone ? 'bg-gray-600' : 'bg-red-600'}`} title={gone ? t('f.undo') : t('f.removeImage')}>{gone ? '↺' : '✕'}</button>
              </div>
            );
          })}
          {fresh.map((i, k) => (
            <div key={i.url} className="relative">
              <img src={i.url} alt="" onClick={() => setZoom(i.url)} className="h-24 w-24 cursor-zoom-in rounded-lg border-2 border-emerald-500 object-contain bg-gray-100" />
              <span className="absolute bottom-1 start-1 rounded bg-emerald-600 px-1 text-[10px] text-white">{t('f.newImage')}</span>
              <button type="button" onClick={() => { URL.revokeObjectURL(i.url); setFresh(fresh.filter((_, j) => j !== k)); }} className="absolute -end-2 -top-2 rounded-full bg-red-600 px-1.5 text-xs text-white">✕</button>
            </div>
          ))}
          {existing.length + fresh.length === 0 && pdfFiles.length === 0 && !(pdfOld.length && !special) && <span className="text-sm text-gray-400">—</span>}
        </div>
        <div className="mt-4">
          <CoverStylePanel items={coverItems} coverKey={cc.coverKey} onCover={setCover} style={coverStyle} onStyle={setCoverStyle} detected={cc.detected} layout={cc.layout} sizes={cc.sizes} />
        </div>
        {!special && (
          <>
<div className="mt-3 space-y-2 text-sm">
            {pdfOld.map((p, i) => {
              const gone = pdfGone.has(p);
              return (
                <div key={p} className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${gone ? 'opacity-40' : ''}`}>
                  <a href={urlOf(p)} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate text-primary" dir="ltr">📄 {t('f.pdfNote')}{pdfOld.length > 1 ? ` ${i + 1}` : ''}</a>
                  <button type="button" onClick={() => { const n = new Set(pdfGone); gone ? n.delete(p) : n.add(p); setPdfGone(n); }} className={`shrink-0 rounded-full px-1.5 text-xs text-white ${gone ? 'bg-gray-600' : 'bg-red-600'}`} title={gone ? t('f.undo') : t('f.removePdf')}>{gone ? '↺' : '✕'}</button>
                </div>
              );
            })}
            {pdfFiles.map((p, k) => (
              <div key={`${p.name}-${p.size}`} className="flex items-center justify-between gap-2 rounded-lg border-2 border-emerald-500 px-3 py-2">
                <span className="min-w-0 truncate" dir="ltr">📄 {p.name} <span className="text-xs text-gray-500">({(p.size / 1048576).toFixed(1)} {lang === 'ar' ? 'ميغابايت' : 'MB'})</span></span>
                <button type="button" onClick={() => setPdfFiles(pdfFiles.filter((_, j) => j !== k))} className="shrink-0 rounded-full bg-red-600 px-1.5 text-xs text-white">✕</button>
              </div>
            ))}
          </div>
          </>
        )}
      </div>

      <div className="flex gap-3">
        <Button disabled={busy}>{busy ? t('app.loading') : t('app.save')}</Button>
        <Button type="button" variant="outline" onClick={() => setPreview(true)}>{t('f.preview')}</Button>
        {dialog
          ? <Button type="button" variant="ghost" onClick={dialog.onClose}>{t('app.cancel')}</Button>
          : <Link href={back}><Button type="button" variant="ghost">← {t('app.back')}</Button></Link>}
      </div>

      <Modal open={!!zoom} onClose={() => setZoom('')} wide><img src={zoom} alt="" className="mx-auto max-h-[75vh] rounded" /></Modal>
      <Modal open={preview} onClose={() => setPreview(false)} wide title={f.title}>
        <div dir={f.language === 'ar' ? 'rtl' : 'ltr'}>
          {f.subject && <p className="mb-3 text-gray-600">{f.subject}</p>}
          <div className="mb-3 flex flex-wrap gap-2">{[...existing.filter((p) => !removed.has(p)).map(urlOf), ...fresh.map((i) => i.url)].map((u) => <img key={u} src={u} alt="" className="h-24 w-32 rounded object-contain bg-gray-100" />)}</div>
          {!special && ytId && <YoutubeEmbed id={ytId} title={f.title} />}
          <div className="prose-news mt-4" dangerouslySetInnerHTML={{ __html: f.body }} />
        </div>
      </Modal>
    </form>
  );
}

export default function NewsForm() {
  return <Suspense fallback={<Center><Spinner /></Center>}><Form /></Suspense>;
}

/** The "add news" form in a window (see NewsDialogProps). Render it only while the window should be open. */
export function NewsFormDialog(props: NewsDialogProps) {
  const { t } = useI18n();
  const special = !!props.section;
  return (
    <Modal open onClose={props.onClose} title={`${special ? t(`section.${props.section}`) : t('adm.news')} — ${t('app.add')}`} wide closeOnBackdrop={false}>
      <Suspense fallback={<Center><Spinner /></Center>}><Form dialog={props} /></Suspense>
    </Modal>
  );
}
