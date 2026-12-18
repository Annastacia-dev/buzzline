'use client';
// Setting up a Who Said It game: the questions players answer, how many rounds and how long, and the look.
// Hosting creates the game and hands over to /host; the rounds are made when the host starts, from what players wrote.
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { PROMPT_PACKS, WHO_PER_PLAYER, WHO_ROUNDS, WHO_TIMES, parsePrompts, pickPrompts } from '@/lib/who';
import { DEFAULT_THEME, type ThemeId } from '@/lib/themes';
import type { EffectId, FallId } from '@/lib/effect-ids';
import type { Quiz } from '@/lib/types';
import { StylePicker } from '@/app/host/StylePicker';
import styles from '@/app/draw/draw.module.css';

type Source = 'pack' | 'ai' | 'own';

export default function WhoSetup() {
  const router = useRouter();
  const [source, setSource] = useState<Source>('pack');
  const [pack, setPack] = useState(PROMPT_PACKS[0].id);
  const [own, setOwn] = useState('');
  const [topic, setTopic] = useState('');
  const [aiPrompts, setAiPrompts] = useState<string[]>([]);
  const [aiTopic, setAiTopic] = useState('');
  const [per, setPer] = useState(2);
  const [rounds, setRounds] = useState(10);
  const [time, setTime] = useState(20);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [effect, setEffect] = useState<EffectId>('none');
  const [fall, setFall] = useState<FallId>('none');
  const [busy, setBusy] = useState<'' | 'ai' | 'host'>('');
  const [err, setErr] = useState('');

  const chosen = PROMPT_PACKS.find(p => p.id === pack)!;
  const pool = source === 'pack' ? chosen.prompts : source === 'ai' ? aiPrompts : parsePrompts(own);

  async function getPrompts(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy('ai');
    try {
      const r = await api<{ questions: string[]; topic: string }>('/api/who-prompts', { topic });
      setAiPrompts(r.questions); setAiTopic(r.topic);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(''); }
  }

  async function host() {
    setErr('');
    if (!pool.length) { setErr(source === 'ai' ? 'Get some questions first' : 'Add at least one question for players to answer'); return; }
    setBusy('host');
    const name = source === 'pack' ? chosen.name : source === 'ai' ? aiTopic : 'My questions';
    const quiz: Quiz = {
      mode: 'who', title: `Who Said It: ${name}`, theme,
      ...(effect !== 'none' ? { effect } : {}), ...(fall !== 'none' ? { fall } : {}),
      // A pack's or the AI's questions are picked at random each game; your own are asked in your order.
      who: { prompts: source === 'own' ? pool.slice(0, per) : pickPrompts(pool, per), rounds, time },
      questions: [],
    };
    try {
      const { pin, token } = await api<{ pin: string; token: string }>('/api/game', { quiz, teams: 0, words: source });
      sessionStorage.setItem('bz.host', JSON.stringify({ pin, token, playId: `${pin}-${Date.now().toString(36)}`, mode: 'who' }));
      router.push('/host');
    } catch (e) { setErr((e as Error).message); setBusy(''); }
  }

  return (
    <section className={styles.setup} aria-label="Set up a game">
      <div className={styles.block}>
        <h2><span>1</span> Questions to answer</h2>
        <div className={styles.seg} role="tablist" aria-label="Where the questions come from">
          {([['pack', 'Question pack'], ['ai', 'AI from a topic'], ['own', 'My own questions']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} className={source === id ? styles.on : ''} onClick={() => setSource(id)}>{label}</button>
          ))}
        </div>

        {source === 'ai' && (
          <div className={styles.ai}>
            <form className={styles.topicRow} onSubmit={getPrompts}>
              <label htmlFor="who-topic">Questions for</label>
              <input id="who-topic" value={topic} onChange={e => setTopic(e.target.value)} maxLength={120} placeholder="e.g. our office Christmas party, a Year 6 class, travel lovers" />
              <button type="submit" disabled={busy === 'ai' || topic.trim().length < 2}>{busy === 'ai' ? 'Thinking…' : 'Get questions'}</button>
            </form>
            {aiPrompts.length > 0 && (
              <ul className={`${styles.chips} ${styles.wide}`} aria-label="Questions">
                {aiPrompts.map(q => (
                  <li key={q}>{q}<button type="button" aria-label={`Remove ${q}`} onClick={() => setAiPrompts(qs => qs.filter(x => x !== q))}>×</button></li>
                ))}
              </ul>
            )}
            {aiPrompts.length > 0 && <small className={styles.aiNote}>Each game asks {per} of these, picked at random. Remove any you don’t like.</small>}
          </div>
        )}

        {source === 'pack' ? (
          <div className={styles.packs} role="radiogroup" aria-label="Question pack">
            {PROMPT_PACKS.map(p => (
              <button key={p.id} type="button" role="radio" aria-checked={pack === p.id} className={`${styles.pack} ${pack === p.id ? styles.on : ''}`} onClick={() => setPack(p.id)}>
                <span className={styles.packEmoji} aria-hidden>{p.emoji}</span>
                <b>{p.name}</b>
                <small>{p.blurb}</small>
                <small className={styles.count}>e.g. {p.prompts[0]}</small>
              </button>
            ))}
          </div>
        ) : source === 'own' && (
          <label className={styles.own}>
            <span>One question per line</span>
            <textarea value={own} onChange={e => setOwn(e.target.value)} rows={5} placeholder={'What was your first concert?\nYour most-used phrase at work?\nThe best meal you ever had?'} />
            <small>{pool.length} question{pool.length === 1 ? '' : 's'}{pool.length > per ? ` · the first ${per} are asked` : ''}</small>
          </label>
        )}
      </div>

      <div className={styles.block}>
        <h2><span>2</span> Rounds and time</h2>
        <div className={styles.opts}>
          <fieldset>
            <legend>Questions per player</legend>
            <div className={styles.seg}>
              {WHO_PER_PLAYER.map(n => <button key={n} type="button" aria-pressed={per === n} className={per === n ? styles.on : ''} onClick={() => setPer(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Rounds</legend>
            <div className={styles.seg}>
              {WHO_ROUNDS.map(n => <button key={n} type="button" aria-pressed={rounds === n} className={rounds === n ? styles.on : ''} onClick={() => setRounds(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Seconds to guess</legend>
            <div className={styles.seg}>
              {WHO_TIMES.map(n => <button key={n} type="button" aria-pressed={time === n} className={time === n ? styles.on : ''} onClick={() => setTime(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Look</legend>
            <StylePicker theme={theme} effect={effect} fall={fall} onTheme={setTheme} onEffect={setEffect} onFall={setFall} />
          </fieldset>
        </div>
        <p className={styles.note}>Players answer while they wait in the lobby. Each round shows one answer; with fewer answers than rounds, the game is shorter. Needs at least 3 players.</p>
      </div>

      <div className={styles.go}>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className={styles.host} onClick={host} disabled={busy === 'host'}>
          {busy === 'host' ? 'Setting up…' : <>Host this game <span aria-hidden>→</span></>}
        </button>
        <span>Up to {rounds} rounds · about {Math.ceil((rounds * (time + 15)) / 60)} min · free, no sign-up</span>
      </div>
    </section>
  );
}
