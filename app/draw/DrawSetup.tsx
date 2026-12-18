'use client';
// Setting up a Draw & Guess game: where the words come from, how many rounds and how long, and the look.
// Hosting creates the game like the studio does and hands over to /host, which runs it.
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { WORD_PACKS, parseWords, pickWords } from '@/lib/draw-words';
import { DEFAULT_THEME, type ThemeId } from '@/lib/themes';
import type { EffectId, FallId } from '@/lib/effect-ids';
import type { Quiz } from '@/lib/types';
import { StylePicker } from '@/app/host/StylePicker';
import styles from './draw.module.css';

type Source = 'pack' | 'ai' | 'own';
const ROUNDS = [5, 8, 10, 12, 15];
const TIMES = [60, 80, 100, 120];

export default function DrawSetup() {
  const router = useRouter();
  const [source, setSource] = useState<Source>('pack');
  const [pack, setPack] = useState(WORD_PACKS[0].id);
  const [topic, setTopic] = useState('');
  const [aiWords, setAiWords] = useState<string[]>([]);
  const [aiTopic, setAiTopic] = useState('');
  const [own, setOwn] = useState('');
  const [rounds, setRounds] = useState(8);
  const [time, setTime] = useState(80);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [effect, setEffect] = useState<EffectId>('none');
  const [fall, setFall] = useState<FallId>('none');
  const [busy, setBusy] = useState<'' | 'ai' | 'host'>('');
  const [err, setErr] = useState('');

  const chosen = WORD_PACKS.find(p => p.id === pack)!;
  const words = source === 'pack' ? chosen.words : source === 'ai' ? aiWords : parseWords(own);
  const playable = Math.min(rounds, words.length);

  async function getWords(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy('ai');
    try {
      const r = await api<{ words: string[]; topic: string }>('/api/draw-words', { topic, count: 20 });
      setAiWords(r.words); setAiTopic(r.topic);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(''); }
  }

  async function host() {
    setErr('');
    if (words.length < 2) { setErr(source === 'own' ? 'Add at least two words to draw' : source === 'ai' ? 'Get some words first' : 'Pick a word pack'); return; }
    setBusy('host');
    const name = source === 'pack' ? chosen.name : source === 'ai' ? aiTopic : 'My words';
    const quiz: Quiz = {
      mode: 'draw', title: `Draw & Guess: ${name}`, theme,
      ...(effect !== 'none' ? { effect } : {}), ...(fall !== 'none' ? { fall } : {}),
      questions: pickWords(words, playable).map(w => ({ q: '', answers: [w], correct: 0, time, kind: 'draw' as const })),
    };
    try {
      const { pin, token } = await api<{ pin: string; token: string }>('/api/game', { quiz, teams: 0, words: source });
      sessionStorage.setItem('bz.host', JSON.stringify({ pin, token, playId: `${pin}-${Date.now().toString(36)}`, mode: 'draw' }));
      router.push('/host');
    } catch (e) { setErr((e as Error).message); setBusy(''); }
  }

  return (
    <section className={styles.setup} aria-label="Set up a game">
      <div className={styles.block}>
        <h2><span>1</span> Words to draw</h2>
        <div className={styles.seg} role="tablist" aria-label="Where the words come from">
          {([['pack', 'Word pack'], ['ai', 'AI from a topic'], ['own', 'My own words']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} className={source === id ? styles.on : ''} onClick={() => setSource(id)}>{label}</button>
          ))}
        </div>

        {source === 'pack' && (
          <div className={styles.packs} role="radiogroup" aria-label="Word pack">
            {WORD_PACKS.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={pack === p.id} className={`${styles.pack} ${pack === p.id ? styles.on : ''}`} onClick={() => setPack(p.id)}>
                <span className={styles.packEmoji} aria-hidden>{p.emoji}</span>
                <b>{p.name}</b>
                <small>{p.blurb}</small>
                <small className={styles.count}>{p.words.length} words</small>
              </button>
            ))}
          </div>
        )}

        {source === 'ai' && (
          <div className={styles.ai}>
            <form className={styles.topicRow} onSubmit={getWords}>
              <label htmlFor="draw-topic">Draw things about</label>
              <input id="draw-topic" value={topic} onChange={e => setTopic(e.target.value)} maxLength={120} placeholder="e.g. the seaside, Harry Potter, sports" />
              <button type="submit" disabled={busy === 'ai' || topic.trim().length < 2}>{busy === 'ai' ? 'Thinking…' : 'Get words'}</button>
            </form>
            {aiWords.length > 0 && (
              <ul className={styles.chips} aria-label="Words">
                {aiWords.map(w => (
                  <li key={w}>{w}<button type="button" aria-label={`Remove ${w}`} onClick={() => setAiWords(ws => ws.filter(x => x !== w))}>×</button></li>
                ))}
              </ul>
            )}
          </div>
        )}

        {source === 'own' && (
          <label className={styles.own}>
            <span>One per line, or separated by commas</span>
            <textarea value={own} onChange={e => setOwn(e.target.value)} rows={6} placeholder={'teacher\nschool bus\nour office plant'} />
            <small>{parseWords(own).length} word{parseWords(own).length === 1 ? '' : 's'}</small>
          </label>
        )}
      </div>

      <div className={styles.block}>
        <h2><span>2</span> Rounds and time</h2>
        <div className={styles.opts}>
          <fieldset>
            <legend>Drawings</legend>
            <div className={styles.seg}>
              {ROUNDS.map(n => <button key={n} type="button" aria-pressed={rounds === n} className={rounds === n ? styles.on : ''} onClick={() => setRounds(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Seconds to draw</legend>
            <div className={styles.seg}>
              {TIMES.map(n => <button key={n} type="button" aria-pressed={time === n} className={time === n ? styles.on : ''} onClick={() => setTime(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Look</legend>
            <StylePicker theme={theme} effect={effect} fall={fall} onTheme={setTheme} onEffect={setEffect} onFall={setFall} />
          </fieldset>
        </div>
        <p className={styles.note}>Players draw in turn, in the order they join. With fewer words than drawings, the game is shorter.</p>
      </div>

      <div className={styles.go}>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className={styles.host} onClick={host} disabled={busy === 'host'}>
          {busy === 'host' ? 'Setting up…' : <>Host this game <span aria-hidden>→</span></>}
        </button>
        <span>{words.length >= 2 ? `${playable} drawing${playable === 1 ? '' : 's'} · about ${Math.ceil((playable * (time + 15)) / 60)} min` : 'Needs at least two words'} · free, no sign-up</span>
      </div>
    </section>
  );
}
