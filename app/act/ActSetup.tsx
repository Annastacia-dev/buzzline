'use client';
// Setting up Act It Out: where the words come from, teams or everyone for themselves, turns and time, and the look.
// Hosting creates the game and hands over to /host, which runs it.
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { ACT_MIN_WORDS, ACT_PACKS, ACT_TIMES, ACT_TURNS, actMinPlayers } from '@/lib/act';
import { parseWords } from '@/lib/draw-words';
import { TEAM_CHOICES } from '@/lib/teams';
import { DEFAULT_THEME, type ThemeId } from '@/lib/themes';
import type { EffectId, FallId } from '@/lib/effect-ids';
import type { Quiz } from '@/lib/types';
import { StylePicker } from '@/app/host/StylePicker';
import styles from '@/app/draw/draw.module.css';

type Source = 'pack' | 'ai' | 'own';

export default function ActSetup() {
  const router = useRouter();
  const [source, setSource] = useState<Source>('pack');
  const [pack, setPack] = useState(ACT_PACKS[0].id);
  const [topic, setTopic] = useState('');
  const [aiWords, setAiWords] = useState<string[]>([]);
  const [aiTopic, setAiTopic] = useState('');
  const [own, setOwn] = useState('');
  const [teams, setTeams] = useState<number>(2);
  const [turns, setTurns] = useState(8);
  const [time, setTime] = useState(60);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [effect, setEffect] = useState<EffectId>('none');
  const [fall, setFall] = useState<FallId>('none');
  const [busy, setBusy] = useState<'' | 'ai' | 'host'>('');
  const [err, setErr] = useState('');

  const chosen = ACT_PACKS.find(p => p.id === pack)!;
  const words = source === 'pack' ? chosen.words : source === 'ai' ? aiWords : parseWords(own);

  async function getWords(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy('ai');
    try {
      const r = await api<{ words: string[]; topic: string }>('/api/draw-words', { topic, count: 40, game: 'act' });
      setAiWords(r.words); setAiTopic(r.topic);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(''); }
  }

  async function host() {
    setErr('');
    if (words.length < ACT_MIN_WORDS) { setErr(source === 'ai' && !words.length ? 'Get some words first' : `Add at least ${ACT_MIN_WORDS} words to act out`); return; }
    setBusy('host');
    const name = source === 'pack' ? chosen.name : source === 'ai' ? aiTopic : 'My words';
    const quiz: Quiz = {
      mode: 'act', title: `Act It Out: ${name}`, theme,
      ...(effect !== 'none' ? { effect } : {}), ...(fall !== 'none' ? { fall } : {}),
      act: { words, rounds: turns, time }, questions: [],
    };
    try {
      const { pin, token } = await api<{ pin: string; token: string }>('/api/game', { quiz, teams, words: source });
      sessionStorage.setItem('bz.host', JSON.stringify({ pin, token, playId: `${pin}-${Date.now().toString(36)}`, mode: 'act' }));
      router.push('/host');
    } catch (e) { setErr((e as Error).message); setBusy(''); }
  }

  return (
    <section className={styles.setup} aria-label="Set up a game">
      <div className={styles.block}>
        <h2><span>1</span> Things to act out</h2>
        <div className={styles.seg} role="tablist" aria-label="Where the words come from">
          {([['pack', 'Word pack'], ['ai', 'AI from a topic'], ['own', 'My own words']] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={source === id} className={source === id ? styles.on : ''} onClick={() => setSource(id)}>{label}</button>
          ))}
        </div>

        {source === 'pack' && (
          <div className={styles.packs} role="radiogroup" aria-label="Word pack">
            {ACT_PACKS.map(p => (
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
              <label htmlFor="act-topic">Act out things about</label>
              <input id="act-topic" value={topic} onChange={e => setTopic(e.target.value)} maxLength={120} placeholder="e.g. a family road trip, the Olympics, school" />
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
            <textarea value={own} onChange={e => setOwn(e.target.value)} rows={6} placeholder={'Uncle Joe dancing\nmissing the last bus\nour maths teacher'} />
            <small>{words.length} word{words.length === 1 ? '' : 's'}{words.length < ACT_MIN_WORDS ? ` · at least ${ACT_MIN_WORDS} needed` : ''}</small>
          </label>
        )}
      </div>

      <div className={styles.block}>
        <h2><span>2</span> Teams and time</h2>
        <div className={styles.opts}>
          <fieldset>
            <legend>Teams</legend>
            <div className={styles.seg}>
              {TEAM_CHOICES.map(n => <button key={n} type="button" aria-pressed={teams === n} className={teams === n ? styles.on : ''} onClick={() => setTeams(n)}>{n || 'No teams'}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Turns</legend>
            <div className={styles.seg}>
              {ACT_TURNS.map(n => <button key={n} type="button" aria-pressed={turns === n} className={turns === n ? styles.on : ''} onClick={() => setTurns(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Seconds a turn</legend>
            <div className={styles.seg}>
              {ACT_TIMES.map(n => <button key={n} type="button" aria-pressed={time === n} className={time === n ? styles.on : ''} onClick={() => setTime(n)}>{n}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend>Look</legend>
            <StylePicker theme={theme} effect={effect} fall={fall} onTheme={setTheme} onEffect={setEffect} onFall={setFall} />
          </fieldset>
        </div>
        <p className={styles.note}>{teams
          ? `Teams take turns, and players are shared out evenly as they join. Pick a number of turns that divides by ${teams} so it’s fair. Needs at least ${actMinPlayers(teams)} players.`
          : 'Everyone guesses. The actor taps whoever got it first, and both of them score. Good for 2 to 6 players.'}</p>
      </div>

      <div className={styles.go}>
        {err && <p className="error" role="alert">{err}</p>}
        <button type="button" className={styles.host} onClick={host} disabled={busy === 'host'}>
          {busy === 'host' ? 'Setting up…' : <>Host this game <span aria-hidden>→</span></>}
        </button>
        <span>{turns} turns · about {Math.ceil((turns * (time + 20)) / 60)} min · free, no sign-up</span>
      </div>
    </section>
  );
}
