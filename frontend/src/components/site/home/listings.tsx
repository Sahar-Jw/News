'use client';
import Link from 'next/link';
import { useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { prettyUrl, telHref } from '@/lib/utils';
import { Modal, Stars } from '@/components/ui/ui';
import { Card, DefaultAvatar, FitImage, NewsCard, Thumb } from '../cards';
import { ContactIcon, SocialIcon } from '../icons';
import { CountUp, Reveal, Stagger } from '../motion';
import { ContactForm } from '../contact-form';
import { useSite } from '../site-context';

/** Quick links under the hero: up to 6 shortcuts from Settings (shortcuts → itemN_title_ar/en + itemN_link). Empty title or link = not shown. */
export function ShortcutsGrid() {
  const { s, loc } = useSite();
  const { href } = useI18n();
  const items = [1, 2, 3, 4, 5, 6]
    .map((n) => ({ n, title: loc('shortcuts', `item${n}_title`), link: String(s('shortcuts', `item${n}_link`) ?? '').trim() }))
    .filter((x) => x.title && x.link);
  if (!items.length) return null;
  const cls = 'group flex h-full flex-col items-center justify-center gap-2 rounded-2xl bg-white px-3 py-5 text-center text-sm font-bold text-secondary shadow-card ring-1 ring-line transition hover:-translate-y-0.5 hover:text-primary hover:ring-accent';
  const body = (title: string) => (
    <>
      <span className="relative h-2.5 w-2.5 rotate-45 border border-accent transition group-hover:bg-accent" aria-hidden="true" />
      <span className="leading-6">{title}</span>
    </>
  );
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {items.map((x) => {
        if (/^https?:\/\//i.test(x.link)) return <a key={x.n} href={x.link} target="_blank" rel="noopener noreferrer" className={cls}>{body(x.title)}</a>;
        const [path, hash] = x.link.split('#');
        return <Link key={x.n} prefetch={false} href={`${href(path || '/')}${hash ? `#${hash}` : ''}`} className={cls}>{body(x.title)}</Link>;
      })}
    </div>
  );
}

export function RegularNews({ items }: { items: Card[] }) {
  const { t } = useI18n();
  if (!items.length) return <p className="text-gray-500">{t('site.noNews')}</p>;
  return <Stagger className="grid gap-6 lg:grid-cols-2">{items.map((n) => <NewsCard key={n.id} n={n} />)}</Stagger>;
}

/** Service cards: icon, title, subject and a short content excerpt; each opens the full news item. */
export function ServicesGrid({ items }: { items: Card[] }) {
  const { href } = useI18n();
  if (!items.length) return null;
  return (
    <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((x) => (
        <Link prefetch={false} key={x.id} href={href(`/news/${x.id}`)} className="group block rounded-2xl bg-white p-7 text-center shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
          {x.images[0] ? (
            <img src={fileUrl(x.images[0], 160)} loading="lazy" decoding="async" alt="" className="mx-auto mb-5 h-16 w-16 object-contain" />
          ) : (
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-accent/25 text-primary transition duration-300 group-hover:rotate-6 group-hover:from-primary group-hover:to-primary group-hover:text-white" aria-hidden>
              <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="14" x="2" y="7" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>
            </div>
          )}
          <h3 className="mb-1 text-base font-bold transition group-hover:text-primary">{x.title}</h3>
          {x.subject && <p className="mb-2 text-sm font-medium text-[color:var(--muted)]">{x.subject}</p>}
          {x.excerpt && x.excerpt !== x.subject && <p className="line-clamp-3 text-sm leading-7 text-gray-600">{x.excerpt}</p>}
        </Link>
      ))}
    </Stagger>
  );
}

export function Testimonials({ items }: { items: Card[] }) {
  if (!items.length) return null;
  return (
    <div className="grid content-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((x) => (
        <div key={x.id} className="relative rounded-2xl bg-white p-6 text-ink shadow-card ring-1 ring-line">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" className="absolute end-5 top-5 text-primary/15" aria-hidden="true"><path d="M7.2 4C4.9 4 3 5.9 3 8.2V20h8.4V11.6H7.2V8.2h4.2V4H7.2Zm9.6 0c-2.3 0-4.2 1.9-4.2 4.2V20H21V11.6h-4.2V8.2H21V4h-4.2Z" /></svg>
          <Stars value={x.rating} />
          <h4 className="mt-2 font-bold">{x.title}</h4>
          <p className="mt-2 text-sm leading-7 text-gray-600">{x.excerpt}</p>
          <div className="mt-4 flex items-center gap-3">
            {x.images[0] ? <Thumb src={x.images[0]} className="h-10 w-10 rounded-full" /> : <DefaultAvatar className="h-10 w-10 rounded-full" />}
            <span className="text-sm text-gray-500">{x.subject}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Partners({ items }: { items: { id: number; title: string; logo: string }[] }) {
  if (!items.length) return null;
  return (
    <Stagger className="grid grid-cols-2 items-center gap-6 rounded-2xl bg-white p-7 shadow-card ring-1 ring-line sm:grid-cols-3 md:grid-cols-5">
      {items.map((p) => <img key={p.id} src={fileUrl(p.logo)} alt={p.title} title={p.title} loading="lazy" className="mx-auto max-h-16 w-auto object-contain opacity-70 grayscale transition duration-300 hover:opacity-100 hover:grayscale-0" />)}
    </Stagger>
  );
}

/** Latest four experts; each card opens the full news item. */
export function Experts({ items }: { items: Card[] }) {
  const { href } = useI18n();
  if (!items.length) return null;
  return (
    <Stagger className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((x) => (
        <Link prefetch={false} key={x.id} href={href(`/news/${x.id}`)} className="group block overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift">
          <div className="h-52 w-full overflow-hidden">
            {x.images[0] ? <Thumb src={x.images[0]} className="h-full w-full transition-transform duration-700 ease-out group-hover:scale-105" alt={x.title} /> : <DefaultAvatar className="h-full w-full" />}
          </div>
          <div className="p-5">
            <h3 className="text-sm font-bold transition group-hover:text-primary">{x.title}</h3>
            {x.subject && <div className="mt-0.5 text-xs font-medium text-primary">{x.subject}</div>}
            {x.excerpt && x.excerpt !== x.subject && <p className="mt-2 line-clamp-3 text-sm leading-7 text-gray-600">{x.excerpt}</p>}
          </div>
        </Link>
      ))}
    </Stagger>
  );
}

/** Up to five figures on one band: the value large on top (counts up when first seen), its title small underneath. */
export function StatsRow({ items }: { items: { id: number; title: string; excerpt?: string | null; subject?: string | null }[] }) {
  if (!items.length) return null;
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-secondary via-secondary to-primary p-4 shadow-card md:p-4">
      <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="sheen" aria-hidden="true" />
      {/* flex + grow (not a fixed 5-column grid): 5 cards share the band equally, 4 (or 3, 2, 1) stretch to fill it, and a short last row stretches too, so there is never an empty slot */}
      <Stagger className="relative flex flex-wrap justify-center gap-3">
        {items.map((x) => (
          <div key={x.id} className="flex min-w-0 grow basis-[calc(50%-0.375rem)] flex-col items-center justify-center rounded-2xl sm:basis-[calc(33.333%-0.5rem)] lg:basis-[calc(20%-0.6rem)] bg-white/[0.07] px-4 py-4 text-center text-white ring-1 ring-accent/40 backdrop-blur-sm">
            <CountUp value={x.excerpt || x.subject || ''} className="break-words font-display text-lg font-extrabold leading-tight text-[#ecdcb8] md:text-xl" />
            <div className="mt-3 text-xs text-white/80 md:text-sm">{x.title}</div>
          </div>
        ))}
      </Stagger>
    </div>
  );
}

/** Company overview: up to five pictures (random on every load); each opens its news item. */
export function Company({ items }: { items: Card[] }) {
  const { href } = useI18n();
  if (!items.length) return null;
  return (
    <Stagger className="flex flex-wrap justify-center gap-5">
      {items.map((x) => (
        <Link
          key={x.id}
          href={href(`/news/${x.id}`)}
          title={x.title}
          className="group relative block aspect-[4/3] w-[calc(50%-0.625rem)] overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift sm:w-[calc(33.333%-0.85rem)] lg:w-[calc(20%-1rem)]"
        >
          {x.images[0] ? (
            <FitImage src={x.images[0]} alt={x.title} />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary/10 to-secondary/20 text-primary/60" aria-hidden>
              <svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /><path d="M10 18h4" /></svg>
            </div>
          )}
        </Link>
      ))}
    </Stagger>
  );
}

export function ContactSection() {
  const { t, lang } = useI18n();
  const { s, loc } = useSite();
  const [mapOpen, setMapOpen] = useState(false);
  const socialKeys = ['facebook_url', 'x_url', 'instagram_url', 'linkedin_url', 'youtube_url', 'whatsapp_url', 'telegram_url'];
  const socialLabels: Record<string, [string, string]> = {
    facebook_url: ['فيسبوك', 'Facebook'], x_url: ['إكس', 'X'], instagram_url: ['إنستغرام', 'Instagram'],
    linkedin_url: ['لينكدإن', 'LinkedIn'], youtube_url: ['يوتيوب', 'YouTube'],
    whatsapp_url: ['واتساب', 'WhatsApp'], telegram_url: ['تيليغرام', 'Telegram'],
  };
  // label, text, icon, always left-to-right (numbers / email / url), optional link
  type Row = { label: string; value: string | null; icon: 'phone' | 'mobile' | 'fax' | 'email' | 'website' | 'address' | 'hours'; ltr: boolean; link?: string; external?: boolean };
  const phone = s('contact', 'phone');
  const mobile = s('contact', 'mobile');
  const email = s('contact', 'email');
  const website = s('contact', 'website_url');
  const rows: Row[] = [
    { label: t('site.phone'), value: phone, icon: 'phone', ltr: true, link: phone ? telHref(phone) : undefined },
    { label: t('site.mobile'), value: s('contact', 'mobile'), icon: 'mobile', ltr: true, link: mobile ? telHref(mobile) : undefined },
    { label: t('site.fax'), value: s('contact', 'fax'), icon: 'fax', ltr: true },
    { label: t('site.email'), value: email, icon: 'email', ltr: true, link: email ? `mailto:${email}` : undefined },
    { label: t('site.website'), value: website ? prettyUrl(website) : null, icon: 'website', ltr: true, link: website || undefined, external: true },
    { label: t('site.address'), value: loc('contact', 'address'), icon: 'address', ltr: false },
    { label: t('site.hours'), value: loc('contact', 'working_hours'), icon: 'hours', ltr: false },
  ];
  const map = s('contact', 'map_url');
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <Reveal className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
        <ul className="divide-y divide-line">
          {rows.filter((r) => r.value).map((r) => {
            const text = r.ltr ? <bdi dir="ltr">{r.value}</bdi> : r.value;
            return (
              <li key={r.label} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ContactIcon name={r.icon} size={16} /></span>
                <div className="min-w-0">
                  <div className="text-xs text-gray-500">{r.label}</div>
                  <div className="break-words text-sm font-medium">
                    {r.link ? <a href={r.link} {...(r.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="hover:text-primary hover:underline">{text}</a> : text}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        {socialKeys.some((key) => s('social', key)) && (
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="mb-3 text-sm font-bold text-secondary">{loc('footer', 'social_title') || (lang === 'ar' ? 'منصات التواصل' : 'Social media')}</h3>
            <div className="flex flex-wrap gap-2">
              {socialKeys.filter((key) => s('social', key)).map((key) => (
                <a key={key} href={s('social', key)} target="_blank" rel="noopener noreferrer" aria-label={socialLabels[key][lang === 'ar' ? 0 : 1]} title={socialLabels[key][lang === 'ar' ? 0 : 1]} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary transition hover:-translate-y-0.5 hover:bg-primary hover:text-white">
                  <SocialIcon name={key} size={18} />
                </a>
              ))}
            </div>
          </div>
        )}
        {map && (
          <button type="button" onClick={() => setMapOpen(true)} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm font-medium text-primary transition hover:bg-primary/10 active:scale-[0.97]">
            <ContactIcon name="address" size={16} />{t('site.showMap')}
          </button>
        )}
      </Reveal>
      {s('contact', 'show_form') !== false && <Reveal className="self-start rounded-2xl bg-white p-5 shadow-card ring-1 ring-line"><ContactForm /></Reveal>}
      {map && (
        <Modal open={mapOpen} onClose={() => setMapOpen(false)} title={t('site.map')} wide>
          <iframe src={map} title={t('site.map')} loading="lazy" className="h-[60vh] w-full rounded-lg border-0" />
        </Modal>
      )}
    </div>
  );
}
