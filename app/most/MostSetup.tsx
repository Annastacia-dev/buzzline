'use client';
// Setting up Most Likely To: where the prompts come from, how many rounds and how long, and the look.
// Hosting creates the game and hands over to /host; each round's names are whoever is in the game when it starts.
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { MOST_PACKS, MOST_ROUNDS, MOST_TIMES, parseMost } from '@/lib/most';
import { pickPrompts } from '@/lib/who';
import { DEFAULT_THEME, type ThemeId } from '@/lib/themes';
import type { EffectId, FallId } from '@/lib/effect-ids';
import type { Quiz } from '@/lib/types';
import { StylePicker } from '@/app/host/StylePicker';
import styles from '@/app/draw/draw.module.css';

type Source = 'pack' | 'ai' | 'own';

export default function MostSetup() {
  const router = useRouter();
  const [source, setSource] = useState<Source>('pack');
  const [pack, setPack] = useState(MOST_PACKS[0].id);
  const [own, setOwn] = useState('');
  const [topic, setTopic] = useState('');
  const [aiPrompts, setAiPrompts] = useState<string[]>([]);
  const [aiTopic, setAiTopic] = useState('');
  const [rounds, setRounds] = useState(10);
  const [time, setTime] = useState(20);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [effect, setEffect] = useState<EffectId>('none');
  const [fall, setFall] = useState<FallId>('none');
  const [busy, setBusy] = useState<'' | 'ai' | 'host'>('');
  const [err, setErr] = useState('');

  const chosen = MOST_PACKS.find(p => p.id === pack)!;
  const pool = source === 'pack' ? chosen.prompts : source === 'ai' ? aiPrompts : parseMost(own);
  const playable = Math.min(rounds, pool.length);

  async function getPrompts(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy('ai');
    try {
      const r = await api<{ questions: string[]; topic: string }>('/api/who-prompts', { topic, game: 'most' });
      setAiPrompts(r.questions); setAiTopic(r.topic);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(''); }
  }

  async function host() {
    setErr('');
    if (!pool.length) { setErr(source === 'ai' ? 'Get some ideas first' : 'Add at least one “most likely to…”'); return; }
    setBusy('host');
    const name = source === 'pack' ? chosen.name : source === 'ai' ? aiTopic : 'Our own';
    const quiz: Quiz = {
      mode: 'most', title: `Most Likely To: ${name}`, theme,
      ...(effect !== 'none' ? { effect } : {}), ...(fall !== 'none' ? { fall } : {}),
      // A pack's or the AI's are picked at random each game; your own are asked in your order.
      most: { prompts: source === 'own' ? pool.slice(0, rounds) : pickPrompts(pool, rounds), time }, questions: [],
    };
    try {
      const { pin, token } = await api<{ pin: string; token: string }>('/api/game', { quiz, teams: 0, words: source });
      sessionStorage.setItem('bz.host', JSON.stringify({ pin, token, playId: `${pin}-${Date.now().toString(36)}`, mode: 'most' }));
      router.push('/host');
    } catch (e) { setErr((e as Error).message); setBusy(''); }
  }

  return (
    <section className={styles.setup} aria-label="Set up a game">
      <div className={styles.block}>
        <h2><span>1</span> Who’s most likely to…</h2>
        <div className={styles.seg} role="tablist" aria-label="Where the questions come from">
          {([['pack', 'Ready-made pack'], ['ai', 'AI from a topic'], ['own', 'Write our own']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} className={source === id ? styles.on : ''} onClick={() => setSource(id)}>{label}</button>
          ))}
        </div>

        {source === 'pack' && (
          <div className={styles.packs} role="radiogroup" aria-label="Pack">
            {MOST_PACKS.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={pack === p.id} className={`${styles.pack} ${pack === p.id ? styles.on : ''}`} onClick={() => setPack(p.id)}>
                <span className={styles.packEmoji} aria-hidden>{p.emoji}</span>
                <b>{p.name}</b>
                <small>{p.blurb}</small>
                <small className={styles.count}>e.g. …{p.prompts[0]}</small>
              </button>
            ))}
          </div>
        )}

        {source === 'ai' && (
          <div className={styles.ai}>
            <form className={styles.topicRow} onSubmit={getPrompts}>
              <label htmlFor="most-topic">Ideas for</label>
              <input id="most-topic" value={topic} onChange={e => setTopic(e.target.value)} maxLength={120} placeholder="e.g. our family Christmas, a football team, new colleagues" />
              <button type="submit" disabled={busy === 'ai' || topic.trim().length < 2}>{busy === 'ai' ? 'Thinking…' : 'Get ideas'}</button>
            </form>
            {aiPrompts.length > 0 && (
              <ul className={`${styles.chips} ${styles.wide}`} aria-label="Most likely to">
                {aiPrompts.map(q => (
                  <li key={q}>…{q}<button type="button" aria-label={`Remove ${q}`} onClick={() => setAiPrompts(qs => qs.filter(x => x !== q))}>×</button></li>
                ))}
              </ul>
            )}
            {aiPrompts.length > 0 && <small className={styles.aiNote}>Each is one round. Remove any you don’t like.</small>}
          </div>
        )}

        {source === 'own' && (
          <label className={styles.own}>
            <span>Who’s most likely to… (one per line)</span>
            <textarea value={own} onChange={e => setOwn(e.target.value)} rows={6} placeholder={'burn the jollof\nmiss their own flight\nstart a dance floor'} />
            <small>{pool.length} round{pool.length === 1 ? '' : 's'}{pool.length > rounds ? ` · the first ${rounds} are played` : ''}</small>
          </label>
        )}
      </div>

      <div className={styles.block}>
        <h2><span>2</span> Rounds and time</h2>
        <div className={styles.opts}>
          <fieldset>
            <legend>Rounds</legend>
            <div className={styles.seg}>
              {MOST_ROUNDS.map(n => <button key={n} type="button" aria-pressed={rounds === n} className={rounds === n ? styles.on : ''} onClick={() => setRounds(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Seconds to vote</legend>
            <div className={styles.seg}>
              {MOST_TIMES.map(n => <button key={n} type="button" aria-pressed={time === n} className={time === n ? styles.on : ''} onClick={() => setTime(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Look</legend>
            <StylePicker theme={theme} effect={effect} fall={fall} onTheme={setTheme} onEffect={setEffect} onFall={setFall} />
          </fieldset>
        </div>
        <p className={styles.note}>Everyone in the game can be voted for. Voting with the room scores 500, and being picked scores 250. Needs at least 3 players; best with 5 or more.</p>
      </div>

      <div className={styles.go}>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className={styles.host} onClick={host} disabled={busy === 'host'}>
          {busy === 'host' ? 'Setting up…' : <>Host this game <span aria-hidden>→</span></>}
        </button>
        <span>{playable ? `${playable} round${playable === 1 ? '' : 's'} · about ${Math.ceil((playable * (time + 15)) / 60)} min` : 'Needs at least one round'} · free, no sign-up</span>
      </div>
    </section>
  );
}
