'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { UL } from '@/lib/upload-limits';
import { readImageSize } from '@/lib/hero-size';
import { Button, Center, FilePicker, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm';

/** Recommended banner dimensions matching the Women Hero first card (~1162 × 400 px). */
const SIZE = { w: 1162, h: 400, minW: 800, minRatio: 2.0, maxRatio: 3.5 };

interface Slide { id: string; titleAr: string; titleEn: string; url: string }
interface Hero { seconds: number; slides: Slide[] }

function Field({ label, value, onChange, dir, rows }: { label: string; value: string; onChange: (v: string) => void; dir: 'rtl' | 'ltr'; rows?: number }) {
  const props = { dir, value, className: `${inputCls} mt-1 w-full`, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value) };
  return <label className="block text-xs font-semibold text-gray-600">{label}{rows ? <textarea rows={rows} {...props} /> : <input maxLength={200} {...props} />}</label>;
}

/** Slide 1: the hero's own logo and texts (the committee record + the tagline setting). */
function FirstSlide() {
  const ar = useI18n().lang === 'ar';
  const { can } = useAuth();
  const toast = useToast();
  const [v, setV] = useState<Record<string, string> | null>(null);
  const [ids, setIds] = useState<{ committee: number; taglineAr?: number; taglineEn?: number; nameAr?: number; nameEn?: number; logo?: number } | null>(null);
  const [logo, setLogo] = useState<File | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      const list = await api<{ data: { id: number }[] }>('/admin/committees', { params: { kind: 'women', limit: 10 } });
      if (!list.data[0]) return setErr(ar ? 'أضف لجنة سيدات الأعمال من تبويب «الأعضاء والأخبار» أولاً' : 'Add the committee in the “Members & news” tab first');
      const [full, st] = await Promise.all([
        api<Record<string, any>>(`/admin/committees/${list.data[0].id}/full`),
        api<{ data: { id: number; key: string; value: unknown }[] }>('/admin/settings', { params: { category: 'women', limit: 'all' }, cache: 'no-store' }),
      ]);
      const row = (k: string) => st.data.find((x) => x.key === k);
      setIds({ committee: list.data[0].id, taglineAr: row('tagline_ar')?.id, taglineEn: row('tagline_en')?.id, nameAr: row('name_ar')?.id, nameEn: row('name_en')?.id, logo: row('logo')?.id });
      setCurrent(full.logoUrl ?? null);
      setV({ nameAr: full.nameAr ?? '', nameEn: full.nameEn ?? '', summaryAr: full.summaryAr ?? '', summaryEn: full.summaryEn ?? '', taglineAr: String(row('tagline_ar')?.value ?? ''), taglineEn: String(row('tagline_en')?.value ?? '') });
    })().catch((e) => setErr(e.message));
  }, [ar]);

  if (err) return <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>;
  if (!v || !ids) return <Center><Spinner /></Center>;
  const set = (k: string) => (x: string) => setV({ ...v, [k]: x });

  const save = async () => {
    if (!v.nameAr.trim()) return toast(ar ? 'الاسم بالعربية مطلوب' : 'The Arabic name is required', 'err');
    setBusy(true);
    try {
      if (can('committees.update')) {
        const fd = new FormData();
        for (const k of ['nameAr', 'nameEn', 'summaryAr', 'summaryEn']) fd.set(k, v[k]);
        if (logo) fd.set('logo', logo);
        await api(`/admin/committees/${ids.committee}`, { method: 'PATCH', form: fd });
      }
      // the header and footer read the name and logo from the settings, so they follow the same values
      for (const k of ['taglineAr', 'taglineEn', 'nameAr', 'nameEn'] as const) if (ids[k]) await api(`/admin/settings/${ids[k]}`, { method: 'PATCH', body: { value: v[k] } });
      if (logo && ids.logo) {
        const fd = new FormData();
        fd.set('file', logo);
        await api(`/admin/settings/${ids.logo}/file`, { method: 'POST', form: fd });
      }
      toast(ar ? 'تم الحفظ' : 'Saved');
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-line">
      <h3 className="font-bold text-secondary">{ar ? 'الشريحة الأولى (الشعار والنصوص)' : 'First slide (logo and texts)'}</h3>
      <div className="flex flex-wrap items-center gap-3">
        {current && !logo && <img src={fileUrl(current)} alt="" className="h-16 w-16 object-contain" />}
        <FilePicker label={ar ? 'تغيير الشعار' : 'Change the logo'} accept="image/*" onChange={(l) => setLogo(l?.[0] ?? null)} />
        {logo && <span className="text-xs text-emerald-700">{logo.name}</span>}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={ar ? 'العنوان (عربي)' : 'Title (Arabic)'} value={v.nameAr} onChange={set('nameAr')} dir="rtl" />
        <Field label={ar ? 'العنوان (إنجليزي)' : 'Title (English)'} value={v.nameEn} onChange={set('nameEn')} dir="ltr" />
        <Field label={ar ? 'السطر الفرعي (عربي)' : 'Tagline (Arabic)'} value={v.taglineAr} onChange={set('taglineAr')} dir="rtl" />
        <Field label={ar ? 'السطر الفرعي (إنجليزي)' : 'Tagline (English)'} value={v.taglineEn} onChange={set('taglineEn')} dir="ltr" />
        <Field label={ar ? 'الوصف (عربي)' : 'Description (Arabic)'} value={v.summaryAr} onChange={set('summaryAr')} dir="rtl" rows={4} />
        <Field label={ar ? 'الوصف (إنجليزي)' : 'Description (English)'} value={v.summaryEn} onChange={set('summaryEn')} dir="ltr" rows={4} />
      </div>
      <p className="text-xs text-gray-500">{ar ? 'الاسم والشعار يظهران أيضاً في أعلى الصفحة وتذييلها. الوصف يظهر أيضاً في صفحة «عن اللجنة». اسم الرئيسة يؤخذ من العضوة صاحبة صفة الرئيسة.' : 'The name and logo also show in the page header and footer. The description also shows on the About page. The chair’s name comes from the member holding the chair position.'}</p>
      <Button type="button" disabled={busy} onClick={save}>{ar ? 'حفظ الشريحة الأولى' : 'Save the first slide'}</Button>
    </section>
  );
}

/** One picture slide: a new one (no `slide`) or an existing one. */
function SlideForm({ slide, index, onSaved, children }: { slide?: Slide; index?: number; onSaved: (h: Hero) => void; children?: React.ReactNode }) {
  const ar = useI18n().lang === 'ar';
  const toast = useToast();
  const [titleAr, setTitleAr] = useState(slide?.titleAr ?? '');
  const [titleEn, setTitleEn] = useState(slide?.titleEn ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const need = `${SIZE.w}×${SIZE.h}`;

  useEffect(() => {
    if (!file) { setPreviewUrl(''); return; }
    const u = URL.createObjectURL(file);
    setPreviewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const choose = async (f?: File | null) => {
    setFile(null); setProblem('');
    if (!f) return;
    if (f.size > UL.imageBytes) return setProblem(ar ? `الملف أكبر من ${UL.imageMb} ميغابايت` : `The file is larger than ${UL.imageMb} MB`);
    const got = await readImageSize(f);
    if (!got) return setProblem(ar ? 'تعذّرت قراءة الصورة، استخدم JPG أو PNG أو WebP' : 'The picture could not be read, use JPG, PNG or WebP');
    const ratio = got.w / got.h;
    if (got.w < SIZE.minW || ratio < SIZE.minRatio || ratio > SIZE.maxRatio) {
      return setProblem(
        ar
          ? `أبعاد الصورة ${got.w}×${got.h} غير مناسبة للبطاقة الأولى. استخدم صورة عريضة مقاربة لمقاس ${need} px (بعرض لا يقل عن ${SIZE.minW} px).`
          : `Image dimensions ${got.w}×${got.h} do not match the wide hero card. Use a banner around ${need} px (width at least ${SIZE.minW} px).`,
      );
    }
    setFile(f);
  };

  const save = async () => {
    if (!titleAr.trim()) return toast(ar ? 'العنوان بالعربية مطلوب' : 'The Arabic title is required', 'err');
    if (!slide && !file) return toast(ar ? `اختر صورة بحجم ${need}` : `Choose a ${need} picture`, 'err');
    const fd = new FormData();
    fd.set('titleAr', titleAr); fd.set('titleEn', titleEn);
    if (file) fd.set('file', file);
    setBusy(true);
    try {
      onSaved(await api<Hero>(slide ? `/admin/settings/women-hero/${slide.id}` : '/admin/settings/women-hero', { method: slide ? 'PATCH' : 'POST', form: fd }));
      toast(ar ? 'تم الحفظ' : 'Saved');
      setFile(null); setRound((r) => r + 1);
      if (!slide) { setTitleAr(''); setTitleEn(''); }
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3 rounded-xl p-3 ring-1 ring-line">
      <div className="text-xs font-bold text-secondary">
        {slide ? (ar ? `الشريحة ${(index ?? 0) + 2}` : `Slide ${(index ?? 0) + 2}`) : (ar ? 'إضافة شريحة جديدة' : 'New slide')}
      </div>
      {(previewUrl || slide) && (
        <img src={previewUrl || fileUrl(slide!.url, 480)} alt="" className="aspect-[1162/400] w-full max-w-sm rounded-lg bg-secondary/5 object-cover" />
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={ar ? 'العنوان (عربي)' : 'Title (Arabic)'} value={titleAr} onChange={setTitleAr} dir="rtl" />
        <Field label={ar ? 'العنوان (إنجليزي)' : 'Title (English)'} value={titleEn} onChange={setTitleEn} dir="ltr" />
      </div>
      <FilePicker key={round} label={slide ? (ar ? 'تغيير الصورة' : 'Change the picture') : ar ? 'صورة الشريحة' : 'Slide picture'} hint={`${need} px`} accept="image/*" onChange={(l) => choose(l?.[0])} />
      {file && <p className="text-xs text-emerald-700">{file.name}</p>}
      {problem && <p role="alert" className="text-xs text-red-600">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={save}>{ar ? 'حفظ' : 'Save'}</Button>
        {children}
      </div>
    </div>
  );
}

/** Settings -> Women Business Committee -> Hero. */
export function WomenHeroAdmin() {
  const ar = useI18n().lang === 'ar';
  const toast = useToast();
  const confirm = useConfirm();
  const [hero, setHero] = useState<Hero | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => { api<Hero>('/admin/settings/women-hero', { cache: 'no-store' }).then(setHero).catch((e) => setErr(e.message)); }, []);
  useEffect(load, [load]);
  const run = async (req: Promise<Hero>) => { try { setHero(await req); } catch (e: any) { toast(e.message, 'err'); } };

  const move = (i: number, to: number) => {
    const ids = hero!.slides.map((x) => x.id);
    [ids[i], ids[to]] = [ids[to], ids[i]];
    run(api<Hero>('/admin/settings/women-hero/order', { method: 'PUT', body: { ids } }));
  };
  const remove = async (id: string) => {
    if (await confirm({ danger: true, message: ar ? 'حذف هذه الشريحة؟' : 'Delete this slide?' })) run(api<Hero>(`/admin/settings/women-hero/${id}`, { method: 'DELETE' }));
  };

  return (
    <div className="space-y-4">
      <FirstSlide />
      <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-line">
        <h3 className="font-bold text-secondary">{ar ? 'شرائح الصور' : 'Picture slides'}</h3>
        {err ? <p role="alert" className="text-sm text-red-600">{err}</p> : !hero ? <Center><Spinner /></Center> : (
          <>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-600">{ar ? 'مدة كل شريحة' : 'Time per slide'}
              <select className={`${inputCls} w-auto`} value={hero.seconds} onChange={(e) => run(api<Hero>('/admin/settings/women-hero/seconds', { method: 'PUT', body: { seconds: Number(e.target.value) } }))}>
                {[...new Set([1.5, 2, 3, 5, 8, hero.seconds])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} {ar ? 'ثانية' : 's'}</option>)}
              </select>
            </label>
            {hero.slides.map((x, i) => (
              <SlideForm key={x.id} slide={x} index={i} onSaved={setHero}>
                <Button type="button" size="sm" variant="outline" disabled={i === 0} onClick={() => move(i, i - 1)}>↑</Button>
                <Button type="button" size="sm" variant="outline" disabled={i === hero.slides.length - 1} onClick={() => move(i, i + 1)}>↓</Button>
                <Button type="button" size="sm" variant="danger" onClick={() => remove(x.id)}>{ar ? 'حذف' : 'Delete'}</Button>
              </SlideForm>
            ))}
            <SlideForm onSaved={setHero} />
          </>
        )}
      </section>
    </div>
  );
}
