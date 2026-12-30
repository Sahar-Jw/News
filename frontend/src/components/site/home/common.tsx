'use client';
import Link from 'next/link';
import { useI18n } from '@/lib/i18n';
import { Reveal } from '../motion';
import { useSite } from '../site-context';

/** Background band per section, so the page has rhythm instead of one flat sheet. */
export const BANDS: Record<string, 'tint' | 'dark'> = { team: 'tint', experts: 'tint', testimonials: 'dark' };

/**
 * Section frame: optional eyebrow (small label above), title, accent bar and optional subtitle.
 * Eyebrow and subtitle come from Settings (sections_home → <section>_eyebrow / <section>_subtitle, per language)
 * and are simply not shown while empty.
 */
export function SectionWrap({ code, title, children, action, compact }: { code: string; title: string; children: React.ReactNode; action?: React.ReactNode; compact?: boolean }) {
  const { loc } = useSite();
  const eyebrow = loc('sections_home', `${code}_eyebrow`);
  const subtitle = loc('sections_home', `${code}_subtitle`);
  const band = BANDS[code];
  const dark = band === 'dark';
  return (
    <section
      id={`sec-${code}`}
      className={`relative scroll-mt-20 ${band === 'tint' ? 'bg-gradient-to-b from-transparent via-primary/[0.07] to-transparent' : ''} ${dark ? 'my-4 overflow-hidden bg-gradient-to-br from-secondary via-secondary to-primary/60 text-white' : ''}`}
    >
      {dark && <><div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" /><div className="sheen" aria-hidden="true" /><div className="edge-glow pointer-events-none absolute inset-x-0 top-0" aria-hidden="true" /></>}
      <div className={`relative mx-auto max-w-7xl px-4 ${compact ? 'pb-1 pt-8 md:pb-2 md:pt-10' : 'py-8 md:py-10'}`}>
        <Reveal className="mb-6 text-center">
          {eyebrow && <span className={`inline-block rounded-full px-3.5 py-1 text-xs font-semibold ${dark ? 'bg-accent/20 text-white ring-1 ring-accent/50' : 'bg-accent/15 text-secondary ring-1 ring-accent/40'}`}>{eyebrow}</span>}
          <h2 className={`${eyebrow ? 'mt-3' : ''} text-xl font-extrabold leading-tight md:text-2xl ${dark ? '' : 'text-secondary'}`}>{title}</h2>
          {/* gold ornament: hairlines either side of a small diamond, like the logo's flourishes */}
          <div className="mt-3 flex items-center justify-center gap-2.5" aria-hidden="true">
            <span className="bar-draw h-px w-14 bg-gradient-to-r from-transparent to-accent" />
            <span className="relative h-2.5 w-2.5 rotate-45 border border-accent"><span className="absolute inset-[2px] bg-accent" /></span>
            <span className="bar-draw h-px w-14 bg-gradient-to-l from-transparent to-accent" />
          </div>
          {subtitle && <p className={`mx-auto mt-3 max-w-2xl text-sm leading-7 ${dark ? 'text-white/70' : 'text-[color:var(--muted)]'}`}>{subtitle}</p>}
        </Reveal>
        {children}
        {action && <div className="mt-5 text-center">{action}</div>}
      </div>
    </section>
  );
}

/** A setting link: "/path#hash" stays inside the site, "https://…" opens a new tab. */
export function SmartLink({ link, className, style, children }: { link: string; className: string; style?: React.CSSProperties; children: React.ReactNode }) {
  const { href } = useI18n();
  if (/^https?:\/\//i.test(link)) return <a href={link} target="_blank" rel="noopener noreferrer" className={className} style={style}>{children}</a>;
  const [path, hash] = link.split('#');
  return <Link href={`${href(path || '/')}${hash ? `#${hash}` : ''}`} className={className} style={style}>{children}</Link>;
}
