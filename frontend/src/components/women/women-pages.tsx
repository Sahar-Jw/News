'use client';
import { WomenMembership } from './women-membership';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { womenPageHref } from '@/lib/women-menu';
import { useSite } from '@/components/site/site-context';
import { MoreLink } from '@/components/site/more-link';
import { useMemberRoles } from '@/lib/member-roles';
import { ContactForm } from '@/components/site/contact-form';
import { ContactIcon, SocialIcon } from '@/components/site/icons';
import { NewsCard, type Card as NewsCardData } from '@/components/site/cards';
import { readWomenStats } from '@/lib/women-stats';
import type { CommitteeData, Member, NewsItem } from '@/components/site/committee-view';
import { ProIcon, IconTile, NumberedList, iconFor } from '@/components/site/pro-icon';
import { WordView } from '@/components/site/word-view';
import { Paged } from './women-pager';
import { DialogState, Dialogs, ItemTools, ManageButton, WomenAdminProvider, WomenManageBar, useCanManage, useTr } from './women-manage';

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
      {(page === 'membership' || page === 'success') && <WomenMembership />}
      {page === 'news' && <NewsPage c={c} open={setDialog} />}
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

const PAGE_SIZE = 9;

// ---------------------------------------------------------------- home: the committee as a small site of its own
function Home({ c, open }: { c: CommitteeData; open: Open }) {
  const tr = useTr();
  const { href } = useI18n();
  const cards = [
    { slug: 'about', icon: '💡', title: tr('عن اللجنة', 'About the committee'), text: tr('من نحن، رؤيتنا ورسالتنا وأهدافنا', 'Who we are, our vision, mission and goals') },
    { slug: 'organization', icon: '🏛', title: tr('الهيكلية التنظيمية', 'Organisational structure'), text: tr('الرئيسة وأمينة السر والعضوات ومهامهن', 'The chair, the secretary, the members and their tasks') },
    { slug: 'membership', icon: '🤝', title: tr('الانتساب', 'Membership'), text: tr('الشروط والوثائق والرسوم وطلب الانتساب', 'Conditions, documents, fees and the application') },
  ];
  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((x) => (
          <Link key={x.slug} href={href(womenPageHref(x.slug))} className="group flex flex-col items-center gap-3 rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-line transition hover:ring-accent/60">
            <IconTile name={iconFor(x.icon)} className="h-14 w-14" />
            <span className="block text-lg font-extrabold text-secondary group-hover:text-primary">{x.title}</span>
            <span className="block text-sm leading-6 text-ink/70">{x.text}</span>
          </Link>
        ))}
        <StatisticsCard />
      </div>

      {c.news.length > 0 && <section><Heading action={<MoreLink href={href(womenPageHref('news'))}>{tr('كل الأخبار', 'All news')}</MoreLink>}>{tr('آخر الأخبار', 'Latest news')}</Heading><NewsGrid items={c.news} limit={3} /></section>}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5 text-white shadow-card">
        <div><h2 className="text-lg font-extrabold">{tr('هل لديكِ مشروع أو سؤال؟', 'Have a project or a question?')}</h2><p className="text-sm text-white/80">{tr('تواصلي مع لجنة سيدات الأعمال', 'Get in touch with the committee')}</p></div>
        <Link href={href(womenPageHref('contact'))} className="rounded-full bg-accent px-6 py-2.5 text-sm font-extrabold text-secondary transition hover:brightness-110">{tr('تواصل معنا', 'Contact us')}</Link>
      </section>
      <ManageHome open={open} />
    </div>
  );
}

/** The fourth home card: the numbers typed in Settings -> Women Business Committee -> Statistics. */
function StatisticsCard() {
  const tr = useTr();
  const { lang, href } = useI18n();
  const { s } = useSite();
  const { can } = useAuth();
  const items = readWomenStats(s('women', 'statistics'));
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white p-6 text-center shadow-card ring-1 ring-accent/50">
      <h2 className="text-lg font-extrabold text-secondary">{tr('إحصائيات سيدات الأعمال', 'Women in numbers')}</h2>
      {items.length ? (
        <dl className="grid flex-1 grid-cols-2 content-center gap-4">
          {items.map((x) => (
            <div key={x.id} className="flex flex-col-reverse">
              <dt className="text-xs font-semibold leading-5 text-ink/70">{(lang === 'ar' ? x.labelAr : x.labelEn) || x.labelAr}</dt>
              <dd dir="ltr" className="break-words text-2xl font-extrabold text-primary">{x.value}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="flex flex-1 items-center justify-center text-sm text-gray-500">{tr('ستُنشر الإحصائيات قريباً', 'Statistics coming soon')}</p>}
      {can('settings.update') && <Link href={href('/admin/settings?page=women&tab=statistics')} className="text-sm font-bold text-primary hover:underline">✎ {tr('تعديل الأرقام', 'Edit numbers')}</Link>}
    </section>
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
  const tools = (m: Member) => <ItemTools id={m.id} onEdit={() => open({ type: 'member', editId: m.id })} />;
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
