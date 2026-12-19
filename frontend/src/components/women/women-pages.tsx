'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { fmtDay } from '@/lib/utils';
import { womenPageHref } from '@/lib/women-menu';
import { useSite } from '@/components/site/site-context';
import { MoreLink } from '@/components/site/more-link';
import { useMemberRoles } from '@/lib/member-roles';
import { ContactForm } from '@/components/site/contact-form';
import { ContactIcon, SocialIcon } from '@/components/site/icons';
import { NewsCard, type Card as NewsCardData } from '@/components/site/cards';
import type { CommitteeData, Activity, Member, NewsItem } from '@/components/site/committee-view';
import { ProIcon, IconTile, NumberedList, iconFor } from '@/components/site/pro-icon';
import { WordView } from '@/components/site/word-view';
import { Paged } from './women-pager';
import { WomenCalendar, type CalItem } from './women-calendar';
import { ActGroup, DialogState, Dialogs, ItemTools, ManageButton, WomenAdminProvider, WomenManageBar, useCanManage, useTr } from './women-manage';

const todayStr = () => new Date().toISOString().slice(0, 10);
/** last day of an item: its end date, or its (only) date when it has no end date */
const lastDay = (a: Activity) => a.endDate || a.eventDate;
/** already over: its last day has passed (an item with no date never ends by itself) */
const autoArchived = (a: Activity) => !!lastDay(a) && lastDay(a)! < todayStr();
type Status = 'upcoming' | 'ongoing' | 'finished' | null;
/** upcoming: starts later · ongoing: started and not over · finished: over or archived by hand · null: no date (or a success story) */
const statusOf = (a: Activity): Status => {
  if (a.kind === 'success') return null;
  if (a.archived || autoArchived(a)) return 'finished';
  if (!a.eventDate) return null;
  return a.eventDate > todayStr() ? 'upcoming' : 'ongoing';
};
const dayDiff = (from: string, to: string) => Math.round((new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime()) / 86400000);
/** "3 days" / "3 أيام" */
function useDaysText() {
  const { lang } = useI18n();
  return (n: number) => {
    if (lang !== 'ar') return `${n} ${n === 1 ? 'day' : 'days'}`;
    return n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يوماً`;
  };
}
const isArchived = (a: Activity) => !!a.archived || autoArchived(a);
const byDateDesc = (a: Activity, b: Activity) => (b.eventDate ?? '').localeCompare(a.eventDate ?? '') || b.id - a.id;

const Box = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <section className={`rounded-2xl bg-white p-5 shadow-card ring-1 ring-line ${className}`}>{children}</section>;
const Heading = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
    <h2 className="border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{children}</h2>
    {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
  </div>
);
const HIcon = ({ n }: { n: string }) => <ProIcon name={n} size={18} className="me-2 inline-block align-[-3px] text-primary" />;
const Rich = ({ html }: { html: string }) => <div className="prose-news" dangerouslySetInnerHTML={{ __html: html }} />;
function Empty() {
  const tr = useTr();
  return <p className="rounded-xl border border-dashed border-line bg-white/60 px-4 py-8 text-center text-sm text-gray-500">{tr('لا يوجد محتوى بعد', 'Nothing here yet')}</p>;
}

function PageTitle({ icon, title, hint }: { icon: string; title: string; hint?: string }) {
  return (
    <header className="relative mb-6 overflow-hidden rounded-3xl bg-secondary text-white shadow-card">
      <div className="pointer-events-none absolute -top-24 end-[-4rem] h-64 w-64 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
      <div className="relative flex items-center gap-4 px-6 py-7 md:px-9">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25" aria-hidden="true"><ProIcon name={iconFor(icon)} size={28} /></span>
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold leading-snug md:text-3xl">{title}</h1>
          {hint && <p className="mt-1 text-sm leading-6 text-white/80">{hint}</p>}
        </div>
      </div>
      <div className="h-1 bg-gradient-to-r from-transparent via-accent to-transparent" aria-hidden="true" />
    </header>
  );
}

function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: string; count?: number }[]; value: string; onChange: (k: string) => void }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-2">
      {tabs.map((x) => (
        <button key={x.key} role="tab" aria-selected={value === x.key} type="button" onClick={() => onChange(x.key)} className={`rounded-full px-4 py-2 text-sm font-semibold transition ${value === x.key ? 'bg-secondary text-white shadow-card' : 'bg-primary/10 text-ink/80 hover:bg-primary/20'}`}>
          {x.label}{x.count !== undefined && <span className="ms-1.5 text-xs opacity-70">({x.count})</span>}
        </button>
      ))}
    </div>
  );
}

function useTypeName() {
  const tr = useTr();
  const names: Record<string, string> = {
    meeting: tr('اجتماع', 'Meeting'), visit: tr('زيارة', 'Visit'), gathering: tr('لقاء', 'Gathering'), workshop: tr('ورشة عمل', 'Workshop'),
    expo: tr('مشاركة في معرض', 'Exhibition'), event: tr('فعالية', 'Event'), initiative: tr('مبادرة', 'Initiative'), success: tr('قصة نجاح', 'Success story'),
    recommendation: tr('توصية', 'Recommendation'), output: tr('مخرج', 'Output'),
  };
  return (k: string) => names[k] ?? k;
}
const typeOf = (a: Activity) => (a.kind === 'event' ? a.eventType || 'event' : a.kind);

/** `?add=<name>` in the address opens that "add" window (the avatar menu's "add new content" uses it) */
function useAutoAdd(name: string, open: () => void) {
  const can = useCanManage();
  useEffect(() => {
    if (!can) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('add') !== name) return;
    open();
    sp.delete('add');
    const q = sp.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`);
  }, [can]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** One initiative / activity / success story; the full text, goals and results open under it. */
function ActCard({ a, tools, showType = true }: { a: Activity; tools?: React.ReactNode; showType?: boolean }) {
  const tr = useTr();
  const { lang } = useI18n();
  const typeName = useTypeName();
  const daysText = useDaysText();
  const [open, setOpen] = useState(false);
  const status = statusOf(a);
  const multi = !!a.endDate && !!a.eventDate && a.endDate !== a.eventDate && a.kind !== 'success';
  // "3 days" for a range; for one that is running: how long is left
  const extra = multi ? [
    daysText(dayDiff(a.eventDate!, a.endDate!) + 1),
    status === 'ongoing' ? (a.endDate === todayStr() ? tr('ينتهي اليوم', 'ends today') : tr(`متبقّي ${daysText(dayDiff(todayStr(), a.endDate!))}`, `${daysText(dayDiff(todayStr(), a.endDate!))} left`)) : '',
  ].filter(Boolean).join(' · ') : '';
  const more = !!(a.body || a.goals || a.results);
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition hover:ring-accent/60">
      {a.image && <img src={fileUrl(a.image)} alt="" loading="lazy" className="h-48 w-full object-contain bg-gray-100" />}
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {showType && <span className="rounded-full bg-primary/10 px-2.5 py-0.5 font-semibold text-primary">{typeName(typeOf(a))}</span>}
          {a.eventDate && (a.kind !== 'success' || a.eventDate <= todayStr()) && <span className="text-gray-500">{fmtDay(lang, a.eventDate)}{multi ? ` – ${fmtDay(lang, a.endDate)}` : ''}</span>}
          {status === 'upcoming' && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700">{tr('قريباً', 'Upcoming')}</span>}
          {status === 'ongoing' && <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 font-semibold text-white"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />{tr('جارٍ الآن', 'Ongoing')}</span>}
          {isArchived(a) && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-stone-600">{tr('أرشيف', 'Archive')}</span>}
        </div>
        {extra && <p className="text-xs font-semibold text-primary">{extra}</p>}
        <h3 className="text-lg font-extrabold leading-snug text-secondary">{a.title}</h3>
        {a.subtitle && <p className="text-sm font-semibold text-primary">{a.subtitle}</p>}
        {more && (
          <>
            {open && (
              <div className="space-y-4 border-t border-line pt-3">
                {a.body && <Rich html={a.body} />}
                {a.goals && <div className="rounded-lg bg-primary/5 p-3"><h4 className="mb-1 text-sm font-extrabold text-secondary"><HIcon n="target" />{tr('الأهداف', 'Goals')}</h4><Rich html={a.goals} /></div>}
                {a.results && <div className="rounded-lg bg-accent/10 p-3"><h4 className="mb-1 text-sm font-extrabold text-secondary"><HIcon n="check" />{tr('النتائج', 'Results')}</h4><Rich html={a.results} /></div>}
              </div>
            )}
            <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-auto self-start text-sm font-bold text-primary hover:underline">{open ? tr('إخفاء التفاصيل', 'Hide details') : tr('عرض التفاصيل', 'Show details')}</button>
          </>
        )}
        {tools && <div className="mt-2 border-t border-dashed border-line pt-3">{tools}</div>}
      </div>
    </article>
  );
}

function NewsGrid({ items, limit }: { items: NewsItem[]; limit?: number }) {
  const shown = limit ? items.slice(0, limit) : items;
  // the very same card as the main site (only the colour theme differs, it comes from the page's own theme variables)
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {shown.map((n) => <NewsCard key={n.id} n={toCard(n)} />)}
    </div>
  );
}

function toCard(n: NewsItem): NewsCardData {
  return {
    id: n.id, title: n.title, subject: n.subject ?? null, mainCategory: n.mainCategory ?? '', subcategory: n.subcategory ?? null, topics: n.topics ?? [],
    excerpt: n.excerpt, images: n.images?.length ? n.images : n.image ? [n.image] : [], rating: n.rating ?? null, publishAt: n.publishAt, viewCount: n.viewCount ?? 0,
    hasVideo: n.hasVideo, language: n.language ?? '',
  };
}

function PersonCard({ m, big, tools }: { m: Member; big?: boolean; tools?: React.ReactNode }) {
  const { label: roleOf } = useMemberRoles();
  const role = m.role !== 'member' ? roleOf('women', m.role) : '';
  return (
    <div className={`text-center ${big ? 'rounded-2xl bg-white p-5 shadow-card ring-1 ring-accent/50' : ''}`}>
      {m.photoUrl
        ? <img src={fileUrl(m.photoUrl)} alt="" loading="lazy" className={`mx-auto rounded-2xl object-cover ring-2 ring-accent/50 ${big ? 'h-32 w-32' : 'h-24 w-24'}`} />
        : <span className={`mx-auto flex items-center justify-center rounded-2xl bg-primary/10 text-primary ${big ? 'h-32 w-32' : 'h-24 w-24'}`} aria-hidden="true"><ProIcon name="user" size={big ? 56 : 40} /></span>}
      <div className={`mt-2 font-bold text-secondary ${big ? 'text-lg' : 'text-sm'}`}>{m.name}</div>
      {role && <div className="text-xs font-semibold text-primary">{role}</div>}
      {m.title && <div className="mt-0.5 text-xs leading-5 text-gray-600">{m.title}</div>}
      {tools && <div className="mt-2 flex justify-center">{tools}</div>}
    </div>
  );
}

const lines = (v: string) => v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

// =============================================================================================== the pages
export function WomenPages({ c, page, reload }: { c: CommitteeData; page: string; reload: () => void }) {
  const [dialog, setDialog] = useState<DialogState>(null);
  return (
    <WomenAdminProvider value={{ id: c.id, reload }}>
      {page === 'home' && <Home c={c} open={setDialog} />}
      {page === 'about' && <About c={c} open={setDialog} />}
      {page === 'organization' && <Structure c={c} open={setDialog} />}
      {page === 'initiatives' && <Initiatives c={c} open={setDialog} />}
      {page === 'activities' && <Activities c={c} open={setDialog} />}
      {page === 'success' && <Stories c={c} open={setDialog} />}
      {page === 'news' && <NewsPage c={c} open={setDialog} />}
      {page === 'archive' && <ArchivePage c={c} open={setDialog} />}
      {page === 'contact' && <ContactPage />}
      {page === 'chair-word' && <ChairWordPage />}
      <Dialogs state={dialog} close={() => setDialog(null)} />
    </WomenAdminProvider>
  );
}
type Open = (d: DialogState) => void;

/** The chairwoman's word: only the word written in Settings -> Women Business Committee (page language), no news list. */
function ChairWordPage() {
  const { loc } = useSite();
  const data = { image: '', title: loc('women', 'chair_title'), description: '', word: loc('women', 'chair_word') };
  return <div className="-mx-4 -my-6"><WordView data={data} /></div>;
}

function EditActTools({ a, group, open }: { a: Activity; group: ActGroup; open: Open }) {
  return <ItemTools kind="activity" id={a.id} archived={a.archived} canArchive={!autoArchived(a)} onEdit={() => open({ type: 'activity', group, editId: a.id })} />;
}

const PAGE_SIZE = 9;
function ActGrid({ items, group, open, showType, resetKey, cols = 'md:grid-cols-2 lg:grid-cols-3' }: { items: Activity[]; group: ActGroup; open: Open; showType?: boolean; resetKey?: string; cols?: string }) {
  if (!items.length) return <Empty />;
  return <Paged items={items} size={PAGE_SIZE} resetKey={resetKey} render={(slice) => <div className={`grid gap-5 ${cols}`}>{slice.map((a) => <ActCard key={a.id} a={a} showType={showType} tools={<EditActTools a={a} group={group} open={open} />} />)}</div>} />;
}

// ---------------------------------------------------------------- home: the committee as a small site of its own
function Home({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const { href, t } = useI18n();
  const { loc } = useSite();
  const vision = loc('women', 'vision');
  const mission = loc('women', 'mission');
  const goals = lines(loc('women', 'goals'));
  const activities = [...c.meetings, ...(c.visits ?? []), ...(c.events ?? [])];
  const initiatives = c.initiatives.filter((a) => !isArchived(a)).sort(byDateDesc);
  const comingUp = activities.filter((a) => a.upcoming).sort((a, b) => (a.eventDate ?? '').localeCompare(b.eventDate ?? ''));
  const stories = [...(c.successStories ?? [])].sort(byDateDesc);
  const { roles } = useMemberRoles();
  const leader = c.members.find((m) => m.role === roles.women[0]?.key); // the first position of the list (Settings -> Women Business Committee -> Positions)
  const stats = [
    { n: c.members.length, label: tr('عضوة', 'Members'), icon: '👥', slug: 'organization' },
    { n: c.initiatives.length, label: tr('مبادرة ومشروع', 'Initiatives'), icon: '🌱', slug: 'initiatives' },
    { n: activities.length, label: tr('نشاط وفعالية', 'Activities'), icon: '📅', slug: 'activities' },
    { n: stories.length, label: tr('قصة نجاح', 'Success stories'), icon: '🏆', slug: 'success' },
  ];
  const cards = [
    { slug: 'about', icon: '💡', title: tr('عن اللجنة', 'About the committee'), text: tr('من نحن، رؤيتنا ورسالتنا وأهدافنا', 'Who we are, our vision, mission and goals') },
    { slug: 'organization', icon: '🏛', title: tr('الهيكلية التنظيمية', 'Organisational structure'), text: tr('الرئيسة وأمينة السر والعضوات ومهامهن', 'The chair, the secretary, the members and their tasks') },
    { slug: 'initiatives', icon: '🌱', title: tr('المبادرات والمشاريع', 'Initiatives & projects'), text: tr('ما تطلقه اللجنة: تفاصيله وأهدافه ونتائجه', 'What the committee launches: details, goals and results') },
    { slug: 'activities', icon: '📅', title: tr('الأنشطة والفعاليات', 'Activities & events'), text: tr('الاجتماعات والزيارات واللقاءات وورش العمل والمعارض', 'Meetings, visits, gatherings, workshops and exhibitions') },
    { slug: 'success', icon: '🏆', title: tr('قصص النجاح', 'Success stories'), text: tr('تجارب سيدات الأعمال والمشاريع النسائية المميزة', 'Outstanding businesswomen and women-led projects') },
    { slug: 'news', icon: '📰', title: tr('الأخبار', 'News'), text: tr('آخر أخبار اللجنة وسيدات الأعمال', 'The latest from the committee and businesswomen') },
  ];
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((x) => (
          <Link key={x.slug} href={href(womenPageHref(x.slug))} className="rounded-2xl bg-white p-4 text-center shadow-card ring-1 ring-line transition hover:ring-accent/60">
            <div className="mx-auto mb-1 grid h-10 w-10 place-items-center rounded-full bg-primary/10 text-primary" aria-hidden="true"><ProIcon name={iconFor(x.icon)} size={20} /></div>
            <div className="text-3xl font-extrabold text-secondary">{x.n}</div>
            <div className="text-xs font-semibold text-gray-600">{x.label}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((x) => (
          <Link key={x.slug} href={href(womenPageHref(x.slug))} className="group flex items-start gap-3 rounded-2xl bg-white p-5 shadow-card ring-1 ring-line transition hover:ring-accent/60">
            <IconTile name={iconFor(x.icon)} className="h-12 w-12" />
            <span><span className="block font-extrabold text-secondary group-hover:text-primary">{x.title}</span><span className="mt-1 block text-sm leading-6 text-ink/70">{x.text}</span></span>
          </Link>
        ))}
      </div>

      {(vision || mission || goals.length > 0) && (
        <div className="grid gap-4 md:grid-cols-3">
          {vision && <Box><Heading>{t('women.vision')}</Heading><p className="whitespace-pre-line text-sm leading-7 text-ink/80">{vision}</p></Box>}
          {mission && <Box><Heading>{t('women.mission')}</Heading><p className="whitespace-pre-line text-sm leading-7 text-ink/80">{mission}</p></Box>}
          {goals.length > 0 && <Box><Heading>{t('women.goals')}</Heading><NumberedList items={goals} /></Box>}
        </div>
      )}

      {initiatives.length > 0 && <section><Heading action={<MoreLink href={href(womenPageHref('initiatives'))}>{tr('كل المبادرات', 'All initiatives')}</MoreLink>}>{tr('أحدث المبادرات والمشاريع', 'Latest initiatives & projects')}</Heading>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{initiatives.slice(0, 3).map((a) => <ActCard key={a.id} a={a} showType={false} />)}</div></section>}

      {comingUp.length > 0 && <section><Heading action={<MoreLink href={href(womenPageHref('activities'))}>{tr('كل الأنشطة', 'All activities')}</MoreLink>}>{tr('الأنشطة القادمة', 'Coming up')}</Heading>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{comingUp.slice(0, 3).map((a) => <ActCard key={a.id} a={a} />)}</div></section>}

      {stories.length > 0 && <section><Heading action={<MoreLink href={href(womenPageHref('success'))}>{tr('كل القصص', 'All stories')}</MoreLink>}>{tr('قصص نجاح', 'Success stories')}</Heading>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{stories.slice(0, 3).map((a) => <ActCard key={a.id} a={a} showType={false} />)}</div></section>}

      {c.news.length > 0 && <section><Heading action={<MoreLink href={href(womenPageHref('news'))}>{tr('كل الأخبار', 'All news')}</MoreLink>}>{tr('آخر الأخبار', 'Latest news')}</Heading><NewsGrid items={c.news} limit={3} /></section>}

      {leader && <Box className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-start"><div className="w-40 shrink-0"><PersonCard m={leader} /></div>
        <div><h2 className="text-lg font-extrabold text-secondary">{tr('رئيسة اللجنة', 'Committee chair')}</h2>{leader.title && <p className="mt-1 text-sm leading-7 text-ink/80">{leader.title}</p>}
          <MoreLink href={href(womenPageHref('organization'))} className="mt-3">{tr('الهيكلية التنظيمية', 'The structure')}</MoreLink></div></Box>}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5 text-white shadow-card">
        <div><h2 className="text-lg font-extrabold">{tr('هل لديكِ مشروع أو سؤال؟', 'Have a project or a question?')}</h2><p className="text-sm text-white/80">{tr('تواصلي مع لجنة سيدات الأعمال', 'Get in touch with the committee')}</p></div>
        <Link href={href(womenPageHref('contact'))} className="rounded-full bg-accent px-6 py-2.5 text-sm font-extrabold text-secondary transition hover:brightness-110">{tr('تواصل معنا', 'Contact us')}</Link>
      </section>
      <ManageHome open={open} />
    </div>
  );
}
function ManageHome({ open }: { open: Open }) {
  const tr = useTr();
  const can = useCanManage();
  if (!can) return null;
  return (
    <Box className="border-2 border-dashed border-primary/40 bg-primary/5">
      <Heading>{tr('إدارة سريعة', 'Quick management')}</Heading>
      <div className="flex flex-wrap gap-2">
        <ManageButton onClick={() => open({ type: 'activity', group: 'initiative' })}>＋ {tr('مبادرة / مشروع', 'Initiative / project')}</ManageButton>
        <ManageButton onClick={() => open({ type: 'activity', group: 'activity' })}>＋ {tr('نشاط / فعالية', 'Activity / event')}</ManageButton>
        <ManageButton onClick={() => open({ type: 'activity', group: 'success' })}>＋ {tr('قصة نجاح', 'Success story')}</ManageButton>
        <ManageButton onClick={() => open({ type: 'member' })}>＋ {tr('عضوة', 'Member')}</ManageButton>
        <ManageButton tone="ghost" onClick={() => open({ type: 'texts', part: 'about' })}>✎ {tr('عن اللجنة', 'About')}</ManageButton>
        <ManageButton tone="ghost" onClick={() => open({ type: 'texts', part: 'structure' })}>✎ {tr('الهيكلية', 'Structure')}</ManageButton>
      </div>
    </Box>
  );
}

// ---------------------------------------------------------------- about
function About({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const { t } = useI18n();
  const { loc } = useSite();
  const vision = loc('women', 'vision');
  const mission = loc('women', 'mission');
  const goals = lines(loc('women', 'goals'));
  return (
    <div className="space-y-6">
      <WomenManageBar><ManageButton tone="ghost" onClick={() => open({ type: 'texts', part: 'about' })}>✎ {tr('تعديل «عن اللجنة»', 'Edit "About"')}</ManageButton></WomenManageBar>
      <PageTitle icon="💡" title={tr('عن اللجنة', 'About the committee')} />
      <Box>
        <Heading action={<ManageButton tone="ghost" onClick={() => open({ type: 'texts', part: 'about' })}>✎ {tr('تعديل', 'Edit')}</ManageButton>}>{tr('تعريف باللجنة', 'About the committee')}</Heading>
        <div className="flex flex-col items-center gap-5 md:flex-row md:items-start">
          {c.logoUrl && <img src={fileUrl(c.logoUrl)} alt="" className="h-32 w-auto max-w-[10rem] shrink-0 object-contain" />}
          <p className="whitespace-pre-line text-base leading-8 text-ink/85">{c.summary || tr('لم يُضف التعريف بعد', 'No description yet')}</p>
        </div>
      </Box>
      <div className="grid gap-4 md:grid-cols-2">
        <Box><Heading><HIcon n="eye" />{t('women.vision')}</Heading><p className="whitespace-pre-line text-sm leading-8 text-ink/85">{vision || '—'}</p></Box>
        <Box><Heading><HIcon n="compass" />{t('women.mission')}</Heading><p className="whitespace-pre-line text-sm leading-8 text-ink/85">{mission || '—'}</p></Box>
      </div>
      <Box>
        <Heading><HIcon n="target" />{t('women.goals')}</Heading>
        {goals.length ? <NumberedList items={goals} cols /> : <Empty />}
      </Box>
    </div>
  );
}

// ---------------------------------------------------------------- organisational structure
function Structure({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const { t } = useI18n();
  const { loc } = useSite();
  const structure = loc('women', 'structure');
  const traits = lines(structure);
  const { roles } = useMemberRoles();
  // every position except the plain member leads the structure, in the order of the positions list; the plain members come below
  const rank = (k: string) => { const i = roles.women.findIndex((o) => o.key === k); return i < 0 ? 999 : i; };
  const members = c.members.filter((m) => m.role === 'member');
  const leaders = c.members.filter((m) => m.role !== 'member').sort((a, b) => rank(a.role) - rank(b.role));
  const tools = (m: Member) => <ItemTools kind="member" id={m.id} onEdit={() => open({ type: 'member', editId: m.id })} />;
  return (
    <div className="space-y-6">
      <PageTitle icon="🏛" title={tr('الهيكلية التنظيمية', 'Organisational structure')} />
      <Box>
        <Heading action={<><ManageButton onClick={() => open({ type: 'member' })}>＋ {tr('إضافة عضوة', 'Add a member')}</ManageButton><ManageButton tone="ghost" onClick={() => open({ type: 'texts', part: 'structure' })}>✎ {tr('تعديل النصوص', 'Edit texts')}</ManageButton></>}>{tr('رئاسة اللجنة وأمانة السر', 'Chair and secretary')}</Heading>
        {leaders.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{leaders.map((m) => <PersonCard key={m.id} m={m} big tools={tools(m)} />)}</div> : <Empty />}
      </Box>
      <Box>
        <Heading>{tr('العضوات', 'Members')} <span className="text-sm font-normal text-gray-500">({members.length})</span></Heading>
        {members.length ? <Paged items={members} size={18} render={(slice) => <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{slice.map((m) => <PersonCard key={m.id} m={m} tools={tools(m)} />)}</div>} /> : <Empty />}
      </Box>
      {(c.duties || traits.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {c.duties && <Box><Heading><HIcon n="clipboard" />{tr('المهام', 'Tasks')}</Heading><Rich html={c.duties} /></Box>}
          {traits.length > 0 && <Box><Heading><HIcon n="star" />{tr('الصفات التنظيمية', 'Organisational characteristics')}</Heading><ul className="list-disc space-y-2 pe-5 text-sm leading-7 text-ink/80">{traits.map((x, i) => <li key={i}>{x}</li>)}</ul></Box>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- list + small calendar on the side
const inDay = (a: Activity, day: string) => !!a.eventDate && a.eventDate <= day && lastDay(a)! >= day;
/** the calendar sits beside the list on wide screens and above it on phones; a clicked day lists only the items running on that day */
function WithCalendar({ all, day, setDay, children }: { all: Activity[]; day: string | null; setDay: (d: string | null) => void; children: React.ReactNode }) {
  const tr = useTr();
  const { lang } = useI18n();
  const items: CalItem[] = all.filter((a) => a.eventDate).map((a) => ({ id: a.id, start: a.eventDate!, end: lastDay(a)!, live: !isArchived(a) }));
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
      <div className="min-w-0 space-y-6">
        {day && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-primary/10 px-4 py-2.5 text-sm ring-1 ring-primary/20">
            <span className="font-semibold text-secondary">{tr('عناصر يوم', 'Items on')} {fmtDay(lang, day)} ({all.filter((a) => inDay(a, day)).length})</span>
            <button type="button" onClick={() => setDay(null)} className="rounded-full bg-white px-3 py-1 text-xs font-bold text-primary ring-1 ring-line transition hover:ring-accent">✕ {tr('إلغاء التصفية', 'Clear')}</button>
          </div>
        )}
        {children}
      </div>
      <aside className="order-first lg:sticky lg:top-24 lg:order-none"><WomenCalendar items={items} today={todayStr()} selected={day} onSelect={setDay} /></aside>
    </div>
  );
}

// ---------------------------------------------------------------- initiatives & projects (current / archive)
function Initiatives({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const [tab, setTab] = useState<'current' | 'archive'>('current');
  const [day, setDay] = useState<string | null>(null);
  useAutoAdd('initiative', () => open({ type: 'activity', group: 'initiative' }));
  const all = [...c.initiatives].sort(byDateDesc);
  const current = all.filter((a) => !isArchived(a));
  const past = all.filter(isArchived);
  return (
    <div className="space-y-6">
      <PageTitle icon="🌱" title={tr('المبادرات والمشاريع', 'Initiatives & projects')} hint={tr('ما تطلقه اللجنة من مبادرات ومشاريع: تفاصيل كل واحدة وأهدافها ونتائجها', 'What the committee launches: the details, goals and results of each')} />
      <WithCalendar all={all} day={day} setDay={setDay}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onChange={(k) => { setDay(null); setTab(k as 'current' | 'archive'); }} tabs={[{ key: 'current', label: tr('الحالية', 'Current'), count: current.length }, { key: 'archive', label: tr('الأرشيف', 'Archive'), count: past.length }]} />
        <ManageButton onClick={() => open({ type: 'activity', group: 'initiative' })}>＋ {tr('إضافة مبادرة / مشروع', 'Add an initiative / project')}</ManageButton>
      </div>
      <ActGrid items={day ? all.filter((a) => inDay(a, day)) : tab === 'current' ? current : past} group="initiative" open={open} showType={false} resetKey={`${tab}|${day}`} cols="md:grid-cols-2 xl:grid-cols-3" />
      </WithCalendar>
    </div>
  );
}

// ---------------------------------------------------------------- activities & events (filter by type, current / archive)
function Activities({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const typeName = useTypeName();
  const [tab, setTab] = useState<'current' | 'archive'>('current');
  const [type, setType] = useState('all');
  const [day, setDay] = useState<string | null>(null);
  useAutoAdd('activity', () => open({ type: 'activity', group: 'activity' }));
  const all = [...c.meetings, ...(c.visits ?? []), ...(c.events ?? [])].sort(byDateDesc);
  const pool = all.filter((a) => (tab === 'current' ? !isArchived(a) : isArchived(a)));
  const types = ['meeting', 'visit', 'gathering', 'workshop', 'expo'];
  const shown = pool.filter((a) => type === 'all' || typeOf(a) === type);
  return (
    <div className="space-y-6">
      <PageTitle icon="📅" title={tr('الأنشطة والفعاليات', 'Activities & events')} hint={tr('الاجتماعات والزيارات واللقاءات وورش العمل والمشاركات في المعارض', 'Meetings, visits, gatherings, workshops and exhibition participation')} />
      <WithCalendar all={all} day={day} setDay={setDay}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onChange={(k) => { setDay(null); setTab(k as 'current' | 'archive'); }} tabs={[{ key: 'current', label: tr('الحالية والقادمة', 'Current & upcoming'), count: all.filter((a) => !isArchived(a)).length }, { key: 'archive', label: tr('الأرشيف', 'Archive'), count: all.filter(isArchived).length }]} />
        <ManageButton onClick={() => open({ type: 'activity', group: 'activity' })}>＋ {tr('إضافة نشاط / فعالية', 'Add an activity / event')}</ManageButton>
      </div>
      <Tabs value={type} onChange={(k) => { setDay(null); setType(k); }} tabs={[{ key: 'all', label: tr('الكل', 'All'), count: pool.length }, ...types.map((k) => ({ key: k, label: typeName(k), count: pool.filter((a) => typeOf(a) === k).length }))]} />
      <ActGrid items={day ? all.filter((a) => inDay(a, day)) : shown} group="activity" open={open} resetKey={`${tab}|${type}|${day}`} cols="md:grid-cols-2 xl:grid-cols-3" />
      </WithCalendar>
    </div>
  );
}

// ---------------------------------------------------------------- success stories
function Stories({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  useAutoAdd('success', () => open({ type: 'activity', group: 'success' }));
  const items = [...(c.successStories ?? [])].sort(byDateDesc);
  return (
    <div className="space-y-6">
      <PageTitle icon="🏆" title={tr('قصص النجاح', 'Success stories')} hint={tr('تجارب سيدات الأعمال والمشاريع النسائية المميزة', 'Outstanding businesswomen and women-led projects')} />
      <div className="flex justify-end"><ManageButton onClick={() => open({ type: 'activity', group: 'success' })}>＋ {tr('إضافة قصة نجاح', 'Add a success story')}</ManageButton></div>
      <ActGrid items={items} group="success" open={open} showType={false} />
    </div>
  );
}

// ---------------------------------------------------------------- news (everything whose main category is the businesswomen one + the news linked to the committee)
function NewsPage({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const { can } = useAuth();
  const mayAdd = can('news.create');
  // `?add=news` in the address (the avatar menu's "add news") opens the window here instead of sending the person to the main site
  useEffect(() => {
    if (!mayAdd) return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('add') !== 'news') return;
    open({ type: 'news' });
    sp.delete('add');
    const q = sp.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}${window.location.hash}`);
  }, [mayAdd]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-6">
      <PageTitle icon="📰" title={tr('الأخبار', 'News')} hint={tr('كل خبر تصنيفه الرئيسي «سيدات أعمال» يظهر هنا تلقائياً', 'Every news item whose main category is "businesswomen" appears here automatically')} />
      {mayAdd && <div className="flex justify-end"><button type="button" onClick={() => open({ type: 'news' })} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:brightness-110">＋ {tr('إضافة خبر', 'Add a news item')}</button></div>}
      {c.news.length ? <Paged items={c.news} size={PAGE_SIZE} render={(slice) => <NewsGrid items={slice} />} /> : <Empty />}
    </div>
  );
}

// ---------------------------------------------------------------- archive: past (or archived) initiatives and activities
function ArchivePage({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const typeName = useTypeName();
  const [type, setType] = useState('all');
  const all = [...c.initiatives, ...c.meetings, ...(c.visits ?? []), ...(c.events ?? []), ...c.recommendations, ...(c.outputs ?? [])].filter(isArchived).sort(byDateDesc);
  const kinds = [...new Set(all.map(typeOf))];
  const shown = all.filter((a) => type === 'all' || typeOf(a) === type);
  const group = (a: Activity): ActGroup => (a.kind === 'initiative' ? 'initiative' : 'activity');
  return (
    <div className="space-y-6">
      <PageTitle icon="🗄" title={tr('الأرشيف', 'Archive')} hint={tr('المبادرات والأنشطة السابقة', 'Past initiatives and activities')} />
      <Tabs value={type} onChange={setType} tabs={[{ key: 'all', label: tr('الكل', 'All'), count: all.length }, ...kinds.map((k) => ({ key: k, label: typeName(k), count: all.filter((a) => typeOf(a) === k).length }))]} />
      {shown.length ? <Paged items={shown} size={PAGE_SIZE} resetKey={type} render={(slice) => <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{slice.map((a) => <ActCard key={a.id} a={a} tools={<EditActTools a={a} group={group(a)} open={open} />} />)}</div>} /> : <Empty />}
    </div>
  );
}

// ---------------------------------------------------------------- contact: details, social links and a message form
function ContactPage() {
  const tr = useTr();
  const { s, loc } = useSite();
  const phone = String(s('women', 'contact_phone') ?? '');
  const email = String(s('women', 'contact_email') ?? '');
  const website = String(s('women', 'contact_website') ?? '');
  const address = loc('women', 'contact_address');
  const hours = loc('women', 'contact_hours');
  const socials = ['facebook_url', 'x_url', 'instagram_url', 'linkedin_url', 'youtube_url', 'whatsapp_url', 'telegram_url'].filter((k) => s('women', `social_${k}`));
  const card = 'flex items-center gap-3 rounded-xl border border-line p-4 transition hover:border-primary';
  return (
    <div className="space-y-6">
      <PageTitle icon="✉️" title={tr('تواصل معنا', 'Contact us')} hint={tr('يسعدنا سماعكِ: راسلي لجنة سيدات الأعمال مباشرة', 'We would love to hear from you: write to the committee directly')} />
      <div className="grid gap-6 lg:grid-cols-[1fr,1.2fr]">
        <Box>
          <Heading>{tr('بيانات التواصل', 'Contact details')}</Heading>
          <div className="grid gap-3">
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={card}><ContactIcon name="phone" size={18} /><bdi dir="ltr">{phone}</bdi></a>}
            {email && <a href={`mailto:${email}`} className={card}><ContactIcon name="email" size={18} /><bdi dir="ltr">{email}</bdi></a>}
            {website && <a href={website} target="_blank" rel="noopener noreferrer" className={card}><ContactIcon name="website" size={18} /><bdi dir="ltr">{website}</bdi></a>}
            {address && <div className={card}><ContactIcon name="address" size={18} />{address}</div>}
            {hours && <div className={card}><ContactIcon name="hours" size={18} />{hours}</div>}
            {!phone && !email && !website && !address && !hours && <Empty />}
          </div>
          {socials.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{socials.map((k) => <a key={k} href={String(s('women', `social_${k}`))} target="_blank" rel="noopener noreferrer" aria-label={k.replace('_url', '')} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary transition hover:bg-primary hover:text-white"><SocialIcon name={k} size={18} /></a>)}</div>}
        </Box>
        <Box>
          <Heading>{tr('أرسلي رسالة', 'Send a message')}</Heading>
          <ContactForm slug="contact-women" subjectPrefix={tr('[لجنة سيدات الأعمال] ', '[Women Business Committee] ')} />
        </Box>
      </div>
    </div>
  );
}
