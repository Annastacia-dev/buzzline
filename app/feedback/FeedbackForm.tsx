'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import styles from './feedback.module.css';

type Kind = 'feedback' | 'idea' | 'bug';
const KINDS: { id: Kind; name: string; hint: string; placeholder: string }[] = [
  { id: 'feedback', name: 'Feedback', hint: 'What you liked, what felt off', placeholder: 'We used it for our office quiz and…' },
  { id: 'idea', name: 'Feature request', hint: 'Something you wish it did', placeholder: 'It would be great if hosts could…' },
  { id: 'bug', name: 'Report a bug', hint: 'Something broke or looked wrong', placeholder: 'What did you do, what did you expect, and what happened instead?' },
];

/** With fromUrl, reads ?type= and ?from= (needs a Suspense boundary); without, it's the plain form shown meanwhile. */
export default function FeedbackForm({ fromUrl }: { fromUrl?: boolean }) {
  return fromUrl ? <WithParams /> : <Form initialKind="feedback" from="" />;
}

function WithParams() {
  const q = useSearchParams();
  const type = KINDS.find(k => k.id === q.get('type'))?.id ?? 'feedback';
  const from = q.get('from') ?? '';
  return <Form initialKind={type} from={from.startsWith('/') && !from.startsWith('//') ? from.slice(0, 200) : ''} />;
}

function Form({ initialKind, from }: { initialKind: Kind; from: string }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [err, setErr] = useState('');
  const k = KINDS.find(x => x.id === kind)!;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(''); setState('sending');
    const website = (new FormData(e.currentTarget).get('website') as string) || '';
    try {
      const r = await fetch('/api/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, message, email, page: from || document.referrer && new URL(document.referrer).pathname, website }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Something went wrong');
      setState('sent');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Something went wrong'); setState('idle');
    }
  };

  if (state === 'sent') {
    return (
      <div className={styles.sent} role="status">
        <h2>Thank you!</h2>
        <p>{kind === 'bug' ? 'Sorry it broke. We’ll look into it.' : 'Got it. Every message gets read.'}
          {email && ' If we have a question, we’ll write to you.'}</p>
        <div className={styles.sentRow}>
          <button type="button" className={styles.linkBtn} onClick={() => { setMessage(''); setState('idle'); }}>Send another</button>
          <Link href={from || '/'} className={styles.linkBtn}>{from ? 'Back to where you were' : 'Back home'}</Link>
        </div>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset className={styles.kinds}>
        <legend>What is it?</legend>
        {KINDS.map(x => (
          <label key={x.id} className={styles.kind}>
            <input type="radio" name="kind" value={x.id} checked={kind === x.id} onChange={() => setKind(x.id)} />
            <b>{x.name}</b>
            <small>{x.hint}</small>
          </label>
        ))}
      </fieldset>
      <label className={styles.field}>
        <span>Your message</span>
        <textarea value={message} onChange={e => setMessage(e.target.value)} placeholder={k.placeholder} rows={7} maxLength={4000} required minLength={3} />
      </label>
      <label className={styles.field}>
        <span>Your email <small>(optional, only if you’d like a reply)</small></span>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={200} autoComplete="email" placeholder="you@example.com" />
      </label>
      {/* Bots fill in every field; people never see this one. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className={styles.trap} />
      {kind === 'bug' && <p className={styles.note}>We’ll also note which browser you’re using, to help us reproduce it.</p>}
      {err && <p className="error" role="alert">{err}</p>}
      <button type="submit" className={styles.send} disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : <>Send it <span aria-hidden>→</span></>}
      </button>
    </form>
  );
}
