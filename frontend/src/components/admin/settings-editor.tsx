'use client';
import { listSpec } from '@/lib/list-fields';
import { ListField } from '@/components/ui/list-field';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { UL } from '@/lib/upload-limits';
import { api, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { categoryLabel, homeSectionLabel, keyLabel } from '@/lib/setting-labels';
import { SETTING_GROUPS, groupOf, homeTabOf, sectionCodeOf, type GroupId, type HomeTabId } from '@/lib/setting-groups';
import { SECTION_ORDER_KEYS } from '@/components/site/sections-meta';
import { Button, Center, Field, FilePicker, Modal, Spinner, inputCls } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { ShortcutsEditor } from '@/components/admin/shortcuts-editor';
import { HeroButtonsEditor } from '@/components/admin/hero-buttons-editor';
import { MedicalDoctorsEditor } from '@/components/admin/medical-doctors-editor';
import { HomeOrderEditor } from '@/components/admin/home-order-editor';
import { PageSelect } from '@/components/admin/page-select';
import { HERO_SIZE, heroSizeProblem, readImageSize } from '@/lib/hero-size';

interface Row { id: number; category: string; key: string; valueType: 'text' | 'number' | 'boolean' | 'url' | 'color' | 'file' | 'json'; value: any; fileUrl?: string }
const SETTINGS_PAGE_SIZE = 20;

/** a setting that holds a link to a page of the site (promo.link ...): picked from the list of pages, never typed. External accounts (social_*_url, map_url ...) are 'url' settings and stay as they are. */
const isPageLink = (r: Row) => r.valueType === 'text' && /(^|_)link$/.test(r.key);
/** the link / text of each hero slide's button: edited in the "Hero slider buttons" panel (a page picker), so the plain rows are not listed */
/** the picture of a home hero slide: it must have the exact size of the slider (see lib/hero-size.ts) */
const isHeroImage = (r: { category: string; key: string }) => r.category === 'hero' && /^slide\d+_image$/.test(r.key);
/** women settings that are edited on their own screens (Hero, Statistics, Membership page, Navigation & footer) or no longer used: never listed twice */
const WOMEN_ELSEWHERE = /^(name|tagline|footer_text|rights|footer_\w+_label|news_category)(_(ar|en))?$|^(logo|footer_color|membership|statistics|hero_slides)$/;
const womenPartOf = (key: string) => (key.startsWith('chair_') ? 'chair' : /^(vision|mission|goals|structure)_(ar|en)$/.test(key) ? 'texts' : 'general');
const isHeroButtonRow = (r: { category: string; key: string }) => r.category === 'hero' && /^slide\d+_(link|button_(ar|en))$/.test(r.key);

const show = (r: Row) => {
  if (r.value === null || r.value === '') return '—';
  if (r.valueType === 'json') return JSON.stringify(r.value).slice(0, 60);
  return String(r.value).slice(0, 80);
};

/** Ids of the editor panels of the home page; they sit in the same filter list as the settings categories. */
const HOME_PARTS = [
  // `group` = the settings page the panel belongs to

  { group: 'home', tab: 'sections', id: 'part:order', ar: 'ترتيب وظهور أقسام الصفحة الرئيسية', en: 'Order & visibility of home sections', hintAr: 'ما يظهر في الصفحة الرئيسية وبأي ترتيب', hintEn: 'What shows on the home page and in which order' },
  { group: 'home', tab: 'hero', id: 'part:hero_buttons', ar: 'أزرار الشريط الرئيسي', en: 'Hero slider buttons', hintAr: 'زر كل شريحة', hintEn: 'The button of each slide' },
  { group: 'home', tab: 'shortcuts', id: 'part:shortcuts', ar: 'الاختصارات السريعة', en: 'Quick links', hintAr: 'روابط تحت الشريط الرئيسي', hintEn: 'Links under the hero slider' },
  { group: 'medical', tab: undefined, id: 'part:medical', ar: 'الأطباء والأقسام ودوامهم', en: 'Doctors, departments & hours', hintAr: 'يظهرون في صفحة المركز الطبي', hintEn: 'Shown on the medical center page' },
] as const satisfies readonly { group: GroupId; tab: HomeTabId | undefined; id: string; ar: string; en: string; hintAr: string; hintEn: string }[];

/** One collapsible block: click the header to hide or open it. The state is remembered per browser (the page works without it). */
function Part({ id, title, hint, count, children, forceOpen, defaultOpen = true }: { id: string; title: string; hint?: string; count?: number; children: React.ReactNode; forceOpen?: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem('settings-parts') || '{}'); if (typeof v[id] === 'boolean') setOpen(v[id]); } catch { /* ignore */ } }, [id]);
  const flip = () => { const n = !open; setOpen(n); try { const v = JSON.parse(localStorage.getItem('settings-parts') || '{}'); localStorage.setItem('settings-parts', JSON.stringify({ ...v, [id]: n })); } catch { /* ignore */ } };
  const shown = forceOpen || open;
  return (
    <section className="overflow-hidden rounded-2xl bg-white ring-1 ring-line">
      <button type="button" onClick={flip} aria-expanded={shown} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-gray-50">
        <span className="h-5 w-1 shrink-0 rounded-full bg-accent" />
        <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-secondary">{title}</span>{hint && <span className="block text-xs text-gray-500">{hint}</span>}</span>
        {count !== undefined && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600">{count}</span>}
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-gray-500 transition-transform ${shown ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {shown && <div className="border-t border-line p-4">{children}</div>}
    </section>
  );
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ICON_TYPES = ['image/x-icon', 'image/vnd.microsoft.icon'];

/**
 * The site-settings editor. Without `groups` it is the full dashboard (tiles, search, one accordion per group); with `groups` it shows
 * only the settings of those groups as plain lists (the "Settings" tab of one page in the Settings hub). Needs settings.read; editing needs settings.update.
 */
export function SettingsEditor({ groups: only, homeTab, mediaPart, womenPart, servicesPart }: { groups?: GroupId[]; /** Merchant Service Center: only the home slider's settings (slider_*) or only the other settings */ servicesPart?: 'slider' | 'general'; /** Women Business Committee: only the chairwoman's word card (chair_*) or only the other settings */ womenPart?: 'chair' | 'texts' | 'general'; /** Media center: only the Media Kit settings (kit_*) or only the other media settings */ mediaPart?: 'kit' | 'general'; /** one part of the Home page: shows only that part's settings and editors, grouped (slides, sections ...) instead of by category */ homeTab?: HomeTabId }) {
  const { t, lang } = useI18n();
  const { can } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [openIds, setOpenIds] = useState<GroupId[]>(['home']);
  const [edit, setEdit] = useState<Row | null>(null);
  const [val, setVal] = useState<any>('');
  const [key, setKey] = useState(0);
  // file settings are staged: choosing / deleting changes only this dialog, nothing is sent until Save
  const [newFile, setNewFile] = useState<{ file: File; url: string } | null>(null);
  const [removeSaved, setRemoveSaved] = useState(false);
  const [fileErr, setFileErr] = useState('');
  const [pickerKey, setPickerKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const newFileRef = useRef(newFile);
  newFileRef.current = newFile;
  useEffect(() => () => { if (newFileRef.current) URL.revokeObjectURL(newFileRef.current.url); }, []);

  const load = useCallback(() => {
    api<{ data: Row[] }>('/admin/settings', { params: { limit: 'all' }, cache: 'no-store' }).then((r) => { setRows(r.data); setLoadErr(''); }).catch((e) => setLoadErr(e.message));
  }, []);
  useEffect(() => { load(); }, [load, key]);
  // remember which groups the admin left open (per browser; the page works without it)
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem('settings-open') || 'null'); if (Array.isArray(v)) setOpenIds(v); } catch { /* ignore */ } }, []);
  const setOpen = (ids: GroupId[]) => { setOpenIds(ids); try { localStorage.setItem('settings-open', JSON.stringify(ids)); } catch { /* ignore */ } };
  const resetFile = () => {
    if (newFileRef.current) URL.revokeObjectURL(newFileRef.current.url);
    setNewFile(null); setRemoveSaved(false); setFileErr(''); setPickerKey((k) => k + 1);
  };
  const closeEdit = () => { resetFile(); setEdit(null); };
  const open = (r: Row) => { resetFile(); setEdit(r); setVal(r.valueType === 'json' ? (r.value ? JSON.stringify(r.value, null, 2) : '') : r.value ?? (r.valueType === 'boolean' ? false : '')); };

  const toggle = async (r: Row, checked: boolean) => {
    try { await api(`/admin/settings/${r.id}`, { method: 'PATCH', body: { value: checked } }); toast(t('app.saved')); setKey((k) => k + 1); } catch (err: any) { toast(err.message, 'err'); }
  };

  /** Checks the chosen file on the spot (type, size) so the reason is shown right here instead of a failed upload. */
  /** The size a hero slide picture should have, in words (the hero is as wide as the page, whatever else is on it). */
  const heroRule = (arLang: boolean) => {
    const { w, h, minW } = HERO_SIZE;
    const size = arLang ? `${w}×${h} بكسل (العرض × الارتفاع)` : `${w}×${h} px (width × height)`;
    const why = arLang
      ? `الشريط الرئيسي يملأ عرض الصفحة كاملاً، لذلك يُفضَّل ${size} (نسبة 3.2 : 1) وبعرض لا يقل عن ${minW} بكسل`
      : `the slider fills the whole page width, so ${size} (ratio 3.2 : 1) is best and the width must be at least ${minW} px`;
    return { need: HERO_SIZE, size, why };
  };

  /** Checks the chosen file on the spot (type, size, and for a hero slide the exact picture size) so the reason is shown right here instead of a failed upload. */
  const chooseFile = async (file?: File | null) => {
    if (!file || !edit) return;
    const isIcon = edit.key === 'favicon';
    const okType = IMAGE_TYPES.includes(file.type) || (isIcon && (ICON_TYPES.includes(file.type) || /\.ico$/i.test(file.name)));
    let problem = !okType ? t(isIcon ? 's.fileTypeIco' : 's.fileType') : file.size === 0 ? t('s.fileEmpty') : file.size > UL.imageBytes ? t('s.fileTooBig') : '';
    if (!problem && isHeroImage(edit)) {
      const arLang = lang === 'ar';
      const { size } = heroRule(arLang);
      const got = await readImageSize(file);
      if (!got) problem = arLang ? 'تعذّرت قراءة أبعاد الصورة، جرّب صورة أخرى بصيغة JPG أو PNG أو WebP' : 'The picture size could not be read, try another JPG, PNG or WebP picture';
      else {
        const bad = heroSizeProblem(got);
        if (bad === 'tooSmall') problem = arLang ? `الصورة صغيرة (${got.w}×${got.h}): عرضها أقل من ${HERO_SIZE.minW} بكسل وستبدو غير واضحة على الشاشات الكبيرة. استخدم صورة بحجم ${size}.` : `The picture is too small (${got.w}×${got.h}): it is narrower than ${HERO_SIZE.minW} px and would look blurry on big screens. Use a ${size} picture.`;
        else if (bad === 'badRatio') problem = arLang ? `شكل الصورة غير مناسب (${got.w}×${got.h}): نسبتها بعيدة عن نسبة الشريط الرئيسي (3.2 : 1) وسيُقصّ منها الكثير. استخدم صورة بحجم ${size}.` : `The picture shape does not fit (${got.w}×${got.h}): its ratio is far from the slider's (3.2 : 1), so a lot of it would be cut. Use a ${size} picture.`;
      }
    }
    if (problem) { setFileErr(`${file.name}: ${problem}`); setPickerKey((k) => k + 1); return; }
    if (newFileRef.current) URL.revokeObjectURL(newFileRef.current.url);
    setNewFile({ file, url: URL.createObjectURL(file) });
    setRemoveSaved(false); setFileErr('');
  };

  /** Delete next to the file: drops the new (unsaved) file first, otherwise marks the saved file for deletion. */
  const deleteFile = () => {
    setFileErr('');
    if (newFile) { URL.revokeObjectURL(newFile.url); setNewFile(null); setPickerKey((k) => k + 1); }
    else setRemoveSaved(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit || busy) return;
    setBusy(true);
    try {
      if (edit.valueType === 'file') {
        if (newFile) {
          const fd = new FormData(); fd.set('file', newFile.file);
          await api<Row>(`/admin/settings/${edit.id}/file`, { method: 'POST', form: fd });
        } else if (removeSaved) {
          await api(`/admin/settings/${edit.id}`, { method: 'PATCH', body: { value: null } });
        }
      } else {
        let value: any = val;
        if (edit.valueType === 'json') value = val.trim() ? JSON.parse(val) : null; // the server re-validates by type
        await api(`/admin/settings/${edit.id}`, { method: 'PATCH', body: { value } });
      }
      toast(t('app.saved')); closeEdit(); setKey((k) => k + 1);
    } catch (err: any) {
      const msg = err instanceof SyntaxError ? 'JSON' : err.message;
      if (edit.valueType === 'file') setFileErr(msg); // stays visible inside the dialog, next to the file
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const ar = lang === 'ar';
  const T = ar
    ? { search: 'ابحث في الإعدادات…', all: 'فتح الكل', none: 'طي الكل', settings: 'إعداد', filled: 'معبأ', empty: 'فارغ', noMatch: 'لا توجد إعدادات مطابقة', open: 'فتح', hint: 'اضغط على أي قسم لعرض إعداداته وتعديلها.', matches: 'نتيجة', category: 'كل الفئات', type: 'كل الأنواع', previous: 'السابق', next: 'التالي', page: 'صفحة', of: 'من', clear: 'مسح المرشحات' }
    : { search: 'Search settings…', all: 'Expand all', none: 'Collapse all', settings: 'settings', filled: 'filled', empty: 'empty', noMatch: 'No matching settings', open: 'Open', hint: 'Click any section to see and edit its settings.', matches: 'matches', category: 'All categories', type: 'All types', previous: 'Previous', next: 'Next', page: 'Page', of: 'of', clear: 'Clear filters' };

  const needle = query.trim().toLowerCase();
  const labelOf = (r: Row) => keyLabel(r.category, r.key, lang);
  const isFilled = (r: Row) => !(r.value === null || r.value === '' || r.value === undefined);
  const matchRow = (r: Row) => {
    const textMatch = !needle || [labelOf(r), r.key, categoryLabel(r.category, lang), typeof r.value === 'string' ? r.value : ''].some((x) => String(x).toLowerCase().includes(needle));
    const categoryMatch = !categoryFilter || r.category === categoryFilter; // a part filter ("part:...") matches no plain row
    return textMatch && categoryMatch;
  };
  const isOrderRow = (r: Row) => (r.category === 'sections_home' && /_(order|visible)$/.test(r.key)) || (r.category === 'promo' && r.key === 'visible') || (r.category === 'one_stop' && r.key === 'slider_visible'); // the banner's switch is in Sections & order, not in the Banner tab
  const mediaPartOk = (r: { category: string; key: string }) => !mediaPart || r.category !== 'media' || (mediaPart === 'kit') === r.key.startsWith('kit_');
  const womenPartOk = (r: { category: string; key: string }) => r.category !== 'women' || (!WOMEN_ELSEWHERE.test(r.key) && (!womenPart || womenPartOf(r.key) === womenPart));
  const servicesPartOk = (r: { category: string; key: string }) => !servicesPart || r.category !== 'one_stop' || (servicesPart === 'slider') === r.key.startsWith('slider_');
  const eligibleRows = (rows ?? []).filter((r) =>
    !isOrderRow(r) && !isHeroButtonRow(r) && r.key !== 'page_links' && !(r.category === 'women' && WOMEN_ELSEWHERE.test(r.key)) && r.category !== 'shortcuts' && r.category !== 'member_roles' && !(r.category === 'medical' && r.key === 'doctors') && !(r.category === 'one_stop' && r.key === 'schedule') && (only ? only.includes(groupOf(r.category)) : r.category !== 'pages') && (!homeTab || homeTabOf(r.category, r.key) === homeTab) && mediaPartOk(r) && womenPartOk(r) && servicesPartOk(r),
  );
  const categories = [...new Set(eligibleRows.map((r) => r.category))].sort();
  const homeParts = can('settings.read') ? HOME_PARTS.filter((p) => (homeTab ? p.tab === homeTab : !only || only.includes(p.group))) : [];
  const partLabel = (p: (typeof HOME_PARTS)[number]) => (ar ? p.ar : p.en);
  // a part (editor panel) is shown when nothing is filtered, or the chosen filter is this part, or the search words match its name
  const partShown = (p: (typeof HOME_PARTS)[number]) => (categoryFilter ? categoryFilter === p.id : !needle || partLabel(p).toLowerCase().includes(needle));
  const shownParts = homeParts.filter(partShown);
  const filterCount = homeTab ? 0 : categories.length + homeParts.length; // a home tab is already one part of the page: no category filter
  const filteredRows = eligibleRows.filter(matchRow);
  // inside a page's tab every part is its own collapsible block, so the list is not split into pages; only the full dashboard pages
  const pageSize = only ? Math.max(1, filteredRows.length) : SETTINGS_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const visibleRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);
  const visibleIds = new Set(visibleRows.map((r) => r.id));
  const hasFilters = !!needle || !!categoryFilter;
  const totalMatches = filteredRows.length + shownParts.length;
  useEffect(() => { setPage((current) => Math.min(current, totalPages)); }, [totalPages]);

  const groups = useMemo(() => {
    const m = new Map<GroupId, Map<string, Row[]>>();
    for (const r of rows ?? []) {
      if (r.category === 'sections_home' && /_(order|visible)$/.test(r.key)) continue;
      if (isHeroButtonRow(r) || isOrderRow(r)) continue;
      if (r.key === 'page_links' || (r.category === 'women' && WOMEN_ELSEWHERE.test(r.key)) || r.category === 'shortcuts' || r.category === 'member_roles' || (r.category === 'medical' && r.key === 'doctors') || (r.category === 'one_stop' && r.key === 'schedule') || (!only && r.category === 'pages')) continue;
      const g = groupOf(r.category);
      if (only && only.length && !only.includes(g)) continue;
      if (homeTab && homeTabOf(r.category, r.key) !== homeTab) continue;
      if (!mediaPartOk(r) || !womenPartOk(r) || !servicesPartOk(r)) continue;
      if (!m.has(g)) m.set(g, new Map());
      const cm = m.get(g)!;
      if (!cm.has(r.category)) cm.set(r.category, []);
      cm.get(r.category)!.push(r);
    }
    return SETTING_GROUPS.filter((g) => m.has(g.id)).map((g) => ({ ...g, cats: [...m.get(g.id)!.entries()].map(([category, list]) => ({ category, list })) }));
  }, [rows, only, homeTab, mediaPart, womenPart, servicesPart]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleGroup = (id: GroupId) => setOpen(openIds.includes(id) ? openIds.filter((x) => x !== id) : [...openIds, id]);
  // the page counter and the previous / next buttons: shown at the end of the filter row, and again under the list
  const pageControls = (
    <>
      <span>{totalMatches} {T.matches}{totalMatches > 0 && totalPages > 1 ? ` · ${T.page} ${page} ${T.of} ${totalPages}` : ''}</span>
      {totalPages > 1 && <div className="flex gap-2">
        <Button type="button" size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>{T.previous}</Button>
        <Button type="button" size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((current) => current + 1)}>{T.next}</Button>
      </div>}
    </>
  );
  // under the list: a gap above it, so the buttons never touch the last row
  const pagination = <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">{pageControls}</div>;
  // search + the category filter (only on pages that have several categories) + the page buttons: one tidy column on phones, one row on wider screens
  const filterBar = (
    <div className="mb-4 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
      <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} placeholder={T.search} className={`${inputCls} w-full sm:min-w-48 sm:max-w-xs sm:flex-1`} aria-label={T.search} />
      {filterCount > 1 && (
        <select value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }} className={`${inputCls} w-full sm:w-auto sm:min-w-40`} aria-label={T.category}>
          <option value="">{T.category}</option>
          {homeParts.length > 0 && <optgroup label={ar ? 'أجزاء الصفحة' : 'Page parts'}>{homeParts.map((p) => <option key={p.id} value={p.id}>{partLabel(p)}</option>)}</optgroup>}
          {categories.map((category) => <option key={category} value={category}>{categoryLabel(category, lang)}</option>)}
        </select>
      )}
      {hasFilters && <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={() => { setQuery(''); setCategoryFilter(''); setPage(1); }}>{T.clear}</Button>}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600 sm:ms-auto">{pageControls}</div>
    </div>
  );

  const valueCell = (r: Row) => {
    if (r.valueType === 'boolean') return <input type="checkbox" className="h-4 w-4" checked={r.value === true || r.value === 'true'} disabled={!can('settings.update')} onChange={(e) => toggle(r, e.target.checked)} aria-label={labelOf(r)} />;
    if (r.valueType === 'color') return r.value ? <span className="inline-flex items-center gap-2" dir="ltr"><span className="h-5 w-5 rounded border border-line" style={{ backgroundColor: String(r.value) }} /><span className="font-mono text-xs">{String(r.value)}</span></span> : <span className="text-gray-400">—</span>;
    if (r.valueType === 'file') return r.fileUrl && r.value ? <img src={fileUrl(r.fileUrl)} alt="" className="h-9 max-w-[90px] rounded border border-line bg-white object-contain p-0.5" /> : <span className="text-gray-400">—</span>;
    return <span className={`line-clamp-2 break-words ${isFilled(r) ? 'text-gray-800' : 'text-gray-400'}`} dir="auto">{show(r)}</span>;
  };

  const rowList = (list: Row[]) => (
    <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
      {list.map((r) => (
        <li key={r.id} className="grid grid-cols-1 items-center gap-2 bg-white px-3 py-2 text-sm hover:bg-gray-50 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto]">
          <span className="min-w-0 font-medium text-gray-700">{labelOf(r)}{ar && <span dir="ltr" className="ms-2 font-mono text-[10px] text-gray-400">{r.key}</span>}</span>
          <span className="min-w-0">{valueCell(r)}</span>
          <span className="justify-self-end">{can('settings.update') && <Button size="sm" variant="outline" onClick={() => open(r)}>{t('app.edit')}</Button>}</span>
        </li>
      ))}
    </ul>
  );
  const catBlock = (c: { category: string; list: Row[] }) => (
    <Part key={c.category} id={`cat:${c.category}`} title={categoryLabel(c.category, lang)} count={c.list.length} forceOpen={!!needle}>
      {rowList(c.list)}
    </Part>
  );

  /** The editor panels of the home page (order, hero buttons, quick links, doctors), each collapsible and each a filter choice. */
  const partBody = (id: string) => id === 'part:order' ? <HomeOrderEditor rows={rows ?? []} onChanged={() => setKey((k) => k + 1)} />
    : id === 'part:hero_buttons' ? <HeroButtonsEditor /> : id === 'part:shortcuts' ? <ShortcutsEditor /> : <MedicalDoctorsEditor />;
  /**
   * The blocks of a Home tab, in the order they sit on the page: the hero tab = the slides, then the slide buttons, then the title of the slider;
   * the sections tab = the order editor, then one block per section (title, small text, sub-title). Each block is collapsible; the search opens them.
   */
  const homeTabBlocks = (() => {
    if (!homeTab) return [];
    type Block = { id: string; title: string; hint?: string; count?: number; defaultOpen?: boolean; body: React.ReactNode };
    const out: Block[] = [];
    const slides = new Map<number, Row[]>();
    const bySection = new Map<string, Row[]>();
    const rest: Row[] = [];
    for (const r of visibleRows) {
      const sl = r.category === 'hero' || r.category === 'about' ? /^slide(\d+)_/.exec(r.key) : null;
      if (sl) slides.set(Number(sl[1]), [...(slides.get(Number(sl[1])) ?? []), r]);
      else if (r.category === 'sections_home') { const c = sectionCodeOf(r.key); bySection.set(c, [...(bySection.get(c) ?? []), r]); }
      else rest.push(r);
    }
    const panel = (id: string) => shownParts.find((p) => p.id === id);
    const panelBlock = (id: string): Block[] => { const p = panel(id); return p ? [{ id: p.id, title: partLabel(p), hint: ar ? p.hintAr : p.hintEn, body: partBody(p.id) }] : []; };
    const rowsBlock = (id: string, title: string, list: Row[], defaultOpen = true, hint?: string): Block[] => (list.length ? [{ id, title, hint, count: list.length, defaultOpen, body: rowList(list) }] : []);
    const first = Math.min(...slides.keys());
    if (homeTab === 'hero') {
      [...slides.entries()].sort((a, b) => a[0] - b[0]).forEach(([n, list]) => out.push(...rowsBlock(`home:hero:slide${n}`, ar ? `الشريحة ${n}` : `Slide ${n}`, list, n === first, ar ? 'الصورة والعنوان والوصف بالعربية والإنجليزية' : 'Picture, title and description in Arabic and English')));
      out.push(...panelBlock('part:hero_buttons'));
      out.push(...rowsBlock('home:hero:title', ar ? 'عنوان قسم الشريط الرئيسي' : 'Hero section title', bySection.get('hero') ?? []));
    } else if (homeTab === 'about') {
      out.push(...rowsBlock('home:about:options', ar ? 'شريط «عن الموقع»' : 'About slider', rest, true, ar ? 'يظهر تحت الشريط الرئيسي بعرض 3/4 الصف، وبطاقة كلمة رئيس الغرفة في الربع الباقي. حتى 6 شرائح: اكتب في كل شريحة عنواناً ونصاً وصورة اختيارية (تظهر بجانب النص كاملة)، والشريحة الفارغة لا تظهر.' : 'Shown under the hero slider on 3/4 of the row, with the chairman’s word card in the remaining quarter. Up to 6 slides: write a title, a text and an optional picture on each slide (the picture is shown whole beside the text); an empty slide is not shown.'));
      [...slides.entries()].sort((a, b) => a[0] - b[0]).forEach(([n, list]) => out.push(...rowsBlock(`home:about:slide${n}`, ar ? `الشريحة ${n}` : `Slide ${n}`, list, n === first, ar ? 'العنوان والنص بالعربية والإنجليزية، والصورة اختيارية' : 'Title and text in Arabic and English, and an optional picture')));
    } else if (homeTab === 'chairman') {
      out.push(...rowsBlock('home:chairman', ar ? 'بطاقة كلمة رئيس الغرفة' : 'Chairman’s word card', rest, true, ar ? 'الصورة والعنوان والوصف القصير والنص الكامل، وإظهار البطاقة بجانب شريط «عن الموقع» (ربع المساحة). تفتح البطاقة صفحة تعرض «النص الكامل» للكلمة فقط (بالعربية في الموقع العربي وبالإنجليزية في الموقع الإنجليزي)' : 'Picture, title, short description and the switch of the card next to the About slider (a quarter of the row). The card opens a page that shows only the full text of the word (Arabic on the Arabic site, English on the English site)'));
    } else if (homeTab === 'shortcuts') {
      out.push(...panelBlock('part:shortcuts'));
      out.push(...rowsBlock('home:shortcuts:texts', ar ? 'عنوان القسم ونصوصه' : 'Section title & texts', bySection.get('shortcuts') ?? []));
    } else if (homeTab === 'banner') {
      out.push(...rowsBlock('home:banner', ar ? 'بانر DCC EXPO' : 'DCC EXPO banner ', rest, true, ar ? 'يظهر بجانب أجندة الغرفة؛ العنوان الفارغ = بلا بانر' : 'Shown next to the agenda; an empty title = no banner'));
    } else {
      out.push(...panelBlock('part:order'));
      const order = [...SECTION_ORDER_KEYS] as string[];
      [...bySection.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)).forEach((code) => out.push(...rowsBlock(`home:section:${code}`, homeSectionLabel(code, lang), bySection.get(code)!, false, ar ? 'العنوان والنص الصغير والعنوان الفرعي' : 'Title, small text and sub-title')));
    }
    return out.map((b) => <Part key={b.id} id={b.id} title={b.title} hint={b.hint} count={b.count} defaultOpen={b.defaultOpen ?? true} forceOpen={!!needle && b.count !== undefined}>{b.body}</Part>);
  })();
  /**
   * The Merchant Service Center's home slider tab: the switches, the introduction slide, then one block per extra slide of the admin's own
   * (the slider also shows one slide per active service, unless switched off here).
   */
  const sliderBlocks = (() => {
    if (homeTab !== 'merchant') return [];
    const options: Row[] = [], intro: Row[] = [], slides = new Map<number, Row[]>();
    for (const r of visibleRows) {
      if (r.category !== 'one_stop') continue;
      const sl = /^slider_slide(\d+)_/.exec(r.key);
      if (sl) slides.set(Number(sl[1]), [...(slides.get(Number(sl[1])) ?? []), r]);
      else if (r.key.startsWith('slider_intro_')) intro.push(r);
      else options.push(r);
    }
    const blocks: { id: string; title: string; hint: string; list: Row[]; open: boolean }[] = [
      { id: 'slider:options', title: ar ? 'إعدادات السلايدر' : 'Slider options', hint: ar ? 'يظهر بجانب بطاقة المركز الطبي في الصفحة الرئيسية. يمكنك إخفاؤه، وتغيير مدة الشريحة، وإيقاف شرائح الخدمات التلقائية.' : 'Shown next to the medical center card on the home page. You can hide it, change the time per slide and turn off the automatic service slides.', list: options, open: true },
      { id: 'slider:intro', title: ar ? 'شريحة التعريف' : 'Introduction slide', hint: ar ? 'أول شريحة: تعرّف بالمركز وتفتح صفحته. اترك الحقل فارغاً ليُستخدم النص الافتراضي.' : 'The first slide: it introduces the center and opens its page. Leave a field empty to use the default text.', list: intro, open: true },
      ...[...slides.entries()].sort((a, b) => a[0] - b[0]).map(([n, list]) => ({ id: `slider:slide${n}`, title: ar ? `شريحة إضافية ${n}` : `Extra slide ${n}`, hint: ar ? 'العنوان والنص بالعربية والإنجليزية وصورة وزر اختياريان؛ الشريحة الفارغة لا تظهر.' : 'Title and text in Arabic and English, with an optional picture and button; an empty slide is not shown.', list, open: false })),
    ];
    return blocks.filter((b) => b.list.length > 0).map((b) => <Part key={b.id} id={b.id} title={b.title} hint={b.hint} count={b.list.length} defaultOpen={b.open} forceOpen={!!needle}>{rowList(b.list)}</Part>);
  })();
  const partBlocks = shownParts.map((p) => <Part key={p.id} id={p.id} title={partLabel(p)} hint={ar ? p.hintAr : p.hintEn} forceOpen={false}>{partBody(p.id)}</Part>);

  return (
    <>
      {loadErr && <p role="alert" className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{loadErr}</p>}
      {!rows && !loadErr && <Center><Spinner /></Center>}

      {rows && only && (
        <>
        {filterBar}
        <div className="space-y-3">
          {homeTab === 'merchant' ? sliderBlocks : homeTab ? homeTabBlocks : <>
            {partBlocks}
            {groups.flatMap((g) => g.cats).map((cat) => ({ ...cat, list: cat.list.filter((r) => visibleIds.has(r.id)) })).filter((cat) => cat.list.length > 0).map(catBlock)}
          </>}
          {totalMatches === 0 && <p className="py-8 text-center text-gray-500">{T.noMatch}</p>}
        </div>
        {pagination}
        </>
      )}

      {rows && !only && (
        <>
          {/* dashboard tiles: one per site section; click opens it */}
          <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
            {groups.map((g) => {
              const all = g.cats.flatMap((c) => c.list.filter((r) => eligibleRows.some((eligible) => eligible.id === r.id)));
              const filled = all.filter(isFilled).length;
              const on = openIds.includes(g.id);
              return (
                <button key={g.id} type="button" onClick={() => { if (!on) setOpen([...openIds, g.id]); document.getElementById(`set-${g.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                  className={`rounded-2xl bg-white p-3 text-start shadow-card ring-1 transition hover:-translate-y-0.5 ${on ? 'ring-primary' : 'ring-line'}`}>
                  <span className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl text-lg" style={{ backgroundColor: `${g.color}22`, color: g.color }} aria-hidden="true">{g.icon}</span>
                    <span className="min-w-0 truncate text-sm font-bold text-secondary">{ar ? g.ar : g.en}</span>
                  </span>
                  <span className="mt-2 block text-xs text-gray-500">{all.length} {T.settings} · {filled} {T.filled}</span>
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-gray-100"><span className="block h-full rounded-full" style={{ width: `${all.length ? Math.round((filled / all.length) * 100) : 0}%`, backgroundColor: g.color }} /></span>
                </button>
              );
            })}
          </div>

          {filterBar}
                    <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="flex-1" />
            <Button type="button" size="sm" variant="outline" onClick={() => setOpen(groups.map((g) => g.id))}>{T.all}</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setOpen([])}>{T.none}</Button>
          </div>

          <div className="space-y-3">
            {groups.map((g) => {
              const cats = g.cats.map((c) => ({ ...c, list: c.list.filter((r) => visibleIds.has(r.id)) })).filter((c) => c.list.length);
              const extra = partBlocks.filter((_, n) => shownParts[n].group === g.id);
              if (hasFilters && !cats.length && !extra.length) return null;
              const isOpen = hasFilters ? true : openIds.includes(g.id);
              const count = cats.reduce((n, c) => n + c.list.length, 0) + extra.length;
              return (
                <section key={g.id} id={`set-${g.id}`} className="scroll-mt-4 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line">
                  <button type="button" onClick={() => toggleGroup(g.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 p-4 text-start hover:bg-gray-50">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl" style={{ backgroundColor: `${g.color}22`, color: g.color }} aria-hidden="true">{g.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-secondary">{ar ? g.ar : g.en}</span>
                      <span className="block text-xs text-gray-500">{ar ? g.hintAr : g.hintEn}</span>
                    </span>
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-semibold text-gray-600">{count}</span>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </button>
                  {isOpen && (
                    <div className="space-y-3 border-t border-line p-4">
                      {extra}
                      {cats.map(catBlock)}
                    </div>
                  )}
                </section>
              );
            })}
            {totalMatches === 0 && <p className="py-8 text-center text-gray-500">{T.noMatch}</p>}
          </div>
          {pagination}
        </>
      )}
      <Modal open={!!edit} onClose={closeEdit} title={edit ? (lang === 'ar' ? `${categoryLabel(edit.category, lang)} — ${keyLabel(edit.category, edit.key, lang)}` : `${edit.category}.${edit.key}`) : ''}>
        {edit && (
          <form onSubmit={save} className="space-y-3">
            {edit.valueType === 'boolean' ? (
              <label className="flex items-center gap-2"><input type="checkbox" checked={val === true || val === 'true'} onChange={(e) => setVal(e.target.checked)} />{keyLabel(edit.category, edit.key, lang)}</label>
            ) : edit.valueType === 'color' ? (
              <div className="flex gap-2"><input type="color" value={/^#[0-9a-f]{6}$/i.test(val) ? val : '#000000'} onChange={(e) => setVal(e.target.value)} className="h-10 w-14" /><input dir="ltr" className={inputCls} value={val ?? ''} onChange={(e) => setVal(e.target.value)} placeholder="#0b5ed7" /></div>
            ) : edit.valueType === 'file' ? (
              <div className="space-y-3">
                {/* the file, with Delete right next to it */}
                <div className="flex items-center gap-3 rounded-xl border border-line bg-gray-50 p-3">
                  <div className="flex h-24 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white p-1">
                    {newFile ? <img src={newFile.url} alt="" className="max-h-full max-w-full object-contain" />
                      : edit.fileUrl && !removeSaved ? <img src={fileUrl(edit.fileUrl)} alt={t('s.currentFile')} className="max-h-full max-w-full object-contain" />
                      : <span className="text-xs text-gray-400">{t('s.noFile')}</span>}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="truncate text-sm font-medium text-gray-800" dir="auto">{newFile ? newFile.file.name : t('s.currentFile')}</div>
                    {newFile && <div className="text-xs text-primary">{t('s.newFile')}</div>}
                    {removeSaved && <div className="text-xs text-red-600">{t('s.removedNote')}</div>}
                  </div>
                  {(newFile || (edit.value && !removeSaved)) && <Button type="button" size="sm" variant="danger" disabled={busy} onClick={deleteFile}>{t('app.delete')}</Button>}
                </div>
                {isHeroImage(edit) && (() => { const r = heroRule(lang === 'ar'); return <p className="rounded-lg bg-primary/5 px-3 py-2 text-sm leading-7 text-secondary">{lang === 'ar' ? `الحجم المطلوب لصورة الشريحة: ${r.size} — ${r.why}.` : `Required slide picture size: ${r.size} — ${r.why}.`}</p>; })()}
                <FilePicker key={pickerKey} label={t('s.upload')} hint={isHeroImage(edit) ? `${t('s.imageHint')} · ${HERO_SIZE.w}×${HERO_SIZE.h}` : t('s.imageHint')} accept={edit.key === 'favicon' ? 'image/png,image/jpeg,image/webp,image/gif,.ico' : 'image/png,image/jpeg,image/webp,image/gif'} onChange={(files) => chooseFile(files?.[0])} />
                {fileErr && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{fileErr}</p>}
              </div>
            ) : isPageLink(edit) ? (
              <PageSelect label={keyLabel(edit.category, edit.key, lang)} value={String(val ?? '')} onChange={setVal} />
            ) : edit.valueType !== 'json' && listSpec(edit.category, edit.key) ? (
              <ListField key={edit.id} label={keyLabel(edit.category, edit.key, lang)} dir={listSpec(edit.category, edit.key)!.ltr || /_en$/.test(edit.key) ? 'ltr' : 'rtl'} parts={listSpec(edit.category, edit.key)!.parts} value={String(val ?? '')} onChange={setVal} />
            ) : edit.valueType === 'json' || edit.valueType === 'text' ? (
              <textarea rows={edit.valueType === 'json' || /(^|_)word(_|$)/.test(edit.key) ? 10 : 4} dir={edit.valueType === 'json' ? 'ltr' : undefined} className={`${inputCls} ${edit.valueType === 'json' ? 'font-mono text-xs' : ''}`} value={val ?? ''} onChange={(e) => setVal(e.target.value)} />
            ) : (
              <input type={edit.valueType === 'number' ? 'number' : 'url'} step="any" dir="ltr" className={inputCls} value={val ?? ''} onChange={(e) => setVal(e.target.value)} />
            )}
            {edit.valueType === 'json' && edit.category === 'pages' && <p className="text-xs text-gray-500">{`{"title": "...", "body": "..."}`}</p>}
            <p className="text-xs text-gray-500">{t('s.hidden')}</p>
            {/* Save + Cancel at the bottom, for every kind of setting */}
            <div className="flex justify-end gap-2 border-t border-line pt-3">
              <Button type="button" variant="outline" disabled={busy} onClick={closeEdit}>{t('app.cancel')}</Button>
              <Button disabled={busy}>{busy ? t('app.loading') : t('app.save')}</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
