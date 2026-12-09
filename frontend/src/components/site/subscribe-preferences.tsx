'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Center, Spinner } from '@/components/ui/ui';
import { NewsletterTopics } from './newsletter-topics';
import { saveSubscription } from './subscription-device';
import { PhoneField, buildPhone, phoneOk, phoneMessage, splitPhone } from './whatsapp-field';

interface Prefs { email: string; isActive: boolean; topics: string[]; phone?: string }

/**
 * The subscriber's own panel: the topics (save), unsubscribe, and subscribe again. Used by the e-mail link page and by /subscribe.
 * `onForget` (only on /subscribe) adds "not you? forget this browser"; `onBad` tells /subscribe that the remembered key no longer works.
 */
export function SubscriptionManager({ token, onForget, onBad }: { token: string; onForget?: () => void; onBad?: () => void }) {
  const { t, lang, href } = useI18n();
  const [state, setState] = useState<'busy' | 'ready' | 'bad'>('busy');
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [topics, setTopics] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [pCode, setPCode] = useState('SY');
  const [pLocal, setPLocal] = useState('');
  const [phoneBad, setPhoneBad] = useState(false);
  const fillPhone = (full?: string) => { const p = splitPhone(full ?? ''); setPCode(full ? p.code : 'SY'); setPLocal(full ? p.local : ''); setPhoneBad(false); };

  useEffect(() => {
    if (!/^[a-f0-9]{48}$/.test(token)) { setState('bad'); onBad?.(); return; }
    api<Prefs>('/public/subscribe/preferences', { method: 'POST', body: { token } })
      .then((r) => { setPrefs(r); setTopics(r.topics); fillPhone(r.phone); setState('ready'); saveSubscription(token); })
      .catch(() => { setState('bad'); onBad?.(); });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (topics.length === 0) { setMsg({ ok: false, text: t('sub.noneChosen') }); return; }
    const phone = buildPhone(pCode, pLocal);
    if (!phoneOk(phone)) { setPhoneBad(true); setMsg({ ok: false, text: phoneMessage(phone, lang === 'ar' ? 'ar' : 'en') || t('sub.phoneInvalid') }); return; }
    setSaving(true); setMsg(null);
    try {
      // an empty number removes the stored one
      const r = await api<Prefs>('/public/subscribe/preferences/save', { method: 'POST', body: { token, topics, phone } });
      setPrefs(r); setTopics(r.topics); fillPhone(r.phone); setMsg({ ok: true, text: t('sub.saved') });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setSaving(false); }
  };

  const unsubscribe = async () => {
    setSaving(true); setMsg(null);
    try {
      await api('/public/subscribe/unsubscribe', { method: 'POST', body: { token } });
      setPrefs((p) => (p ? { ...p, isActive: false } : p)); setMsg({ ok: true, text: t('sub.unsubOk') });
    } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setSaving(false); }
  };

  if (state === 'busy') return <div className="mx-auto max-w-lg px-4 py-16 text-center"><Spinner /></div>;
  if (state === 'bad' || !prefs) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-lg font-bold text-red-600">{t('sub.linkInvalid')}</p>
        <Link href={href('/')} className="mt-6 inline-block text-sm text-primary">← {t('sub.home')}</Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-2xl font-extrabold text-secondary">{t('sub.manageTitle')}</h1>
      <p className="mt-1 text-sm text-gray-600" dir="ltr">{prefs.email}</p>
      {!prefs.isActive && <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{t('sub.off')}</p>}
      <h2 className="mb-3 mt-6 text-sm font-semibold">{t('sub.topics')}</h2>
      <NewsletterTopics value={topics} onChange={(v) => { setTopics(v); setMsg(null); }} />
      <h2 className="mb-1 mt-6 text-sm font-semibold">{t('sub.whatsapp')}</h2>
      <PhoneField compact code={pCode} local={pLocal} invalid={phoneBad} disabled={saving} onChange={(c, l) => { setPCode(c); setPLocal(l); setPhoneBad(false); setMsg(null); }} />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button type="button" disabled={saving} onClick={save} className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60">{t('sub.save')}</button>
        {prefs.isActive && <button type="button" disabled={saving} onClick={unsubscribe} className="h-11 rounded-xl border border-red-300 px-6 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60">{t('sub.unsubscribe')}</button>}
      </div>
      {onForget && <button type="button" onClick={onForget} className="mt-4 text-xs text-gray-500 underline">{t('sub.notYou')}</button>}
      <p role="status" aria-live="polite" className={`mt-3 text-sm ${msg?.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg?.text ?? ''}</p>
      <Link href={href('/')} className="mt-8 inline-block text-sm text-primary">← {t('sub.home')}</Link>
    </div>
  );
}

function Prefs() {
  const token = useSearchParams().get('token') ?? '';
  return <SubscriptionManager token={token} />;
}

/** Landing page of "Choose topics" in the newsletter e-mails: pick the topics, save, or unsubscribe. */
export function SubscribePreferences() {
  return <Suspense fallback={<Center><Spinner /></Center>}><Prefs /></Suspense>;
}
