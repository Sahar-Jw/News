'use client';
import { useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Reveal } from './motion';
import { NEWSLETTER_TOPIC_KEYS, NewsletterTopics } from './newsletter-topics';
import { PhoneField, buildPhone, phoneOk, phoneMessage } from './whatsapp-field';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * An e-mail box and a button. Title, small label and subtitle come from Settings (sections_home → subscribe_*).
 * On the home page visitors do not choose topics: a new subscriber receives everything. The topic picker (`showTopics`) is only for the /subscribe page.
 */
export function SubscribeSection({ showTopics = false }: { showTopics?: boolean } = {}) {
  const { t, lang, href } = useI18n();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  const [topics, setTopics] = useState<string[]>([...NEWSLETTER_TOPIC_KEYS]);
  const [pCode, setPCode] = useState('SY');
  const [pLocal, setPLocal] = useState('');
  const [phoneBad, setPhoneBad] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!EMAIL_RE.test(v) || v.length > 190) { setState('error'); setMsg(t('sub.invalid')); return; }
    if (showTopics && topics.length === 0) { setState('error'); setMsg(t('sub.noneChosen')); return; }
    const phone = buildPhone(pCode, pLocal);
    if (!phoneOk(phone)) { setPhoneBad(true); setState('error'); setMsg(phoneMessage(phone, lang === 'ar' ? 'ar' : 'en') || t('sub.phoneInvalid')); return; }
    setState('busy');
    try {
      const r = await api<{ message: string }>('/public/subscribe', { method: 'POST', body: { email: v, lang, topics: showTopics ? topics : [...NEWSLETTER_TOPIC_KEYS], ...(phone ? { phone } : {}) } });
      setState('done'); setMsg(r.message); setEmail(''); setPLocal(''); setPhoneBad(false);
    } catch (err: any) {
      setState('error'); setMsg(err.message);
    }
  };

  return (
    <Reveal className="mx-auto max-w-xl">
      <form onSubmit={submit} noValidate>
        <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="email" dir="ltr" autoComplete="email" maxLength={190} required
          value={email} onChange={(e) => { setEmail(e.target.value); if (state !== 'busy') setState('idle'); }}
          placeholder={t('sub.placeholder')} aria-label={t('sub.placeholder')} aria-invalid={state === 'error'}
          className={`h-12 min-w-0 flex-1 rounded-xl border bg-white px-4 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 ${state === 'error' ? 'border-red-500' : 'border-line'}`}
        />
        <button disabled={state === 'busy'} className="h-12 shrink-0 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-sm shadow-primary/30 transition hover:brightness-110 active:scale-[0.97] disabled:opacity-60">
          {state === 'busy' ? t('sub.sending') : t('sub.button')}
        </button>
        </div>
        <PhoneField code={pCode} local={pLocal} invalid={phoneBad} disabled={state === 'busy'} onChange={(c, l) => { setPCode(c); setPLocal(l); setPhoneBad(false); if (state !== 'busy') setState('idle'); }} />
      </form>
      {showTopics && <details open className="mt-3 rounded-xl border border-line bg-white/70 px-4 py-3 text-start">
        <summary className="cursor-pointer text-sm font-semibold text-secondary">{t('sub.topics')}</summary>
        <p className="mb-2 mt-2 text-xs text-gray-500">{t('sub.topicsHint')}</p>
        <NewsletterTopics value={topics} onChange={(v) => { setTopics(v); if (state !== 'busy') setState('idle'); }} />
      </details>}
      <p role="status" aria-live="polite" className={`text-center text-sm ${msg && (state === 'done' || state === 'error') ? 'mt-3' : ''} ${state === 'error' ? 'text-red-600' : 'text-emerald-700'}`}>{state === 'done' || state === 'error' ? msg : ''}</p>
      {!showTopics && <p className="mt-2 text-center text-xs"><Link href={href('/subscribe')} className="font-semibold text-primary underline-offset-2 hover:underline">{t('sub.already')}</Link></p>}
    </Reveal>
  );
}
