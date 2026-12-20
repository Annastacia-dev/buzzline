'use client';
// Setting up a solo game: a topic (a surprise, a ready-made quiz or anything typed) and who to play against.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { startGame, type SoloChoice } from '@/lib/solo-client';
import styles from '@/app/draw/draw.module.css';

const RIVALS: { id: SoloChoice['rival']; name: string }[] = [
  { id: 'recording', name: 'Another player' }, { id: 'easy', name: 'Computer: easy' }, { id: 'medium', name: 'Medium' }, { id: 'hard', name: 'Hard' },
];

export default function SoloSetup({ packs }: { packs: { slug: string; title: string; emoji: string }[] }) {
  const router = useRouter();
  const [pack, setPack] = useState(''); // '' is a surprise
  const [topic, setTopic] = useState('');
  const [rival, setRival] = useState<SoloChoice['rival']>('recording');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const typed = topic.trim();
  useEffect(() => { router.prefetch('/solo/play'); }, [router]);

  async function play() {
    if (busy) return;
    setErr(''); setBusy(true);
    try {
      await startGame({ ...(typed ? { topic: typed } : pack ? { pack } : {}), rival });
      router.push('/solo/play');
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <div className={styles.setup}>
      <section className={styles.block}>
        <h2><span>1</span>Pick a topic</h2>
        <div className={styles.packs}>
          {[{ slug: '', title: 'Surprise me', emoji: '🎲' }, ...packs].map(p => (
            <button key={p.slug} type="button" className={`${styles.pack} ${!typed && pack === p.slug ? styles.on : ''}`} aria-pressed={!typed && pack === p.slug}
              onClick={() => { setPack(p.slug); setTopic(''); }}>
              <span className={styles.packEmoji} aria-hidden>{p.emoji}</span><b>{p.title}</b>
            </button>
          ))}
        </div>
        <form className={styles.topicRow} onSubmit={e => { e.preventDefault(); if (typed) play(); }}>
          <label htmlFor="solo-topic">Or your own:</label>
          <input id="solo-topic" value={topic} onChange={e => setTopic(e.target.value)} maxLength={200} placeholder="Kenyan music, volcanoes, the World Cup…" autoComplete="off" />
        </form>
        {typed && <p className={styles.note}>AI writes five questions about this, which can take up to a minute.</p>}
      </section>

      <section className={styles.block}>
        <h2><span>2</span>Who are you up against?</h2>
        <div className={styles.seg} role="group" aria-label="Opponent">
          {RIVALS.map(r => <button key={r.id} type="button" className={rival === r.id ? styles.on : ''} aria-pressed={rival === r.id} onClick={() => setRival(r.id)}>{r.name}</button>)}
        </div>
        <p className={styles.note}>
          {rival === 'recording'
            ? 'You play a recording of someone who answered the same five questions earlier: their real answers and speed. If nobody has yet, you get the computer. Your own game is saved for the next player under a made-up name.'
            : 'The computer answers at its own speed and gets some wrong. Your game is saved for other players to take on, under a made-up name.'}
        </p>
      </section>

      <div className={styles.go}>
        <button type="button" className={styles.host} onClick={play} disabled={busy} aria-busy={busy}>
          {busy ? (typed ? 'Writing your questions…' : 'Getting ready…') : <>Play <span aria-hidden>→</span></>}
        </button>
        <span>5 questions, about two minutes</span>
        {err && <div className="error" role="alert">{err}</div>}
      </div>
    </div>
  );
}
