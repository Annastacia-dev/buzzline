'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client';
import { Blob, Scallop } from '@/lib/deco';
import { Doodle } from '@/lib/doodles';
import { DEFAULT_THEME, hasDoodles, themeOf, type ThemeId } from '@/lib/themes';
import { SeasonalEffect, effectsOf, type EffectId, type FallId } from '@/lib/effects';
import s from './join.module.css';

type Seat = { id: string; token: string; pin: string; name?: string };
const read = (store: Storage, key: string): Seat | null => { try { return JSON.parse(store.getItem(key) ?? 'null'); } catch { return null; } };
const sameName = (a = '', b = '') => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** Whether a player this device had is still in their game (not removed, and the game still open). */
async function stillIn({ pin, id, token }: Seat) {
  const r = await fetch('/api/view?' + new URLSearchParams({ role: 'player', pin, id, token }), { cache: 'no-store' });
  return r.ok && !['kicked', 'closed'].includes((await r.json()).state);
}

/** The join form. Once the PIN matches a game, the page takes on that quiz's theme. */
export default function JoinForm() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // The quiz behind a complete PIN, so players can see what they're joining.
  const [game, setGame] = useState<{ pin: string; title?: string; theme?: ThemeId; effect?: EffectId; fall?: FallId; started?: boolean; ended?: boolean; locked?: boolean; randomNames?: boolean; missing?: boolean } | null>(null);

  // A PIN from the link (/join?pin=…) is looked up at once, so the page takes on the game's theme quickly.
  const linkPin = useRef<string | null>(null);
  useEffect(() => {
    const qp = new URLSearchParams(location.search).get('pin');
    if (qp) { linkPin.current = qp; setPin(qp); }
    setName(localStorage.getItem('bz.lastName') ?? '');
    // Coming back here with the browser's Back button shows this form as it was left, still "Joining…": free it.
    setBusy(false);
  }, []);

  useEffect(() => {
    if (!/^\d{6}$/.test(pin)) { setGame(null); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch('/api/game?' + new URLSearchParams({ pin }), { signal: ctl.signal, cache: 'no-store' })
        .then(async r => {
          if (r.status === 404) return setGame({ pin, missing: true });
          if (!r.ok) return setGame(null);
          const j = await r.json();
          setGame({ pin, title: j.title, theme: themeOf(j.theme), ...effectsOf(j), started: j.started, ended: j.ended, locked: j.locked, randomNames: j.randomNames });
        })
        .catch(() => {});
    }, pin === linkPin.current ? 0 : 250);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [pin]);
  const shown = game?.pin === pin ? game : null;
  const theme = shown?.theme ?? DEFAULT_THEME;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const game = pin.trim(), mine = (s: Seat | null) => (s?.pin === game ? s : null);
      // Already in this game from this tab (and came back here), or from this device under the same name (the tab was
      // closed, or the link opened again)? Then carry on as that player, with their score.
      const here = mine(read(sessionStorage, 'bz.player')), last = mine(read(localStorage, 'bz.seat'));
      const seat = here && (shown?.randomNames || sameName(here.name, name)) ? here
        : last && !shown?.randomNames && sameName(last.name, name) ? last : null;
      if (seat && await stillIn(seat).catch(() => false)) {
        sessionStorage.setItem('bz.player', JSON.stringify(seat));
        router.push('/play');
        return;
      }
      // A new name from the same tab replaces the player it had.
      const r = await api<Seat>('/api/join', { pin: game, name: name.trim(), before: here ? { id: here.id, token: here.token } : undefined });
      if (!shown?.randomNames) localStorage.setItem('bz.lastName', name.trim());
      sessionStorage.setItem('bz.player', JSON.stringify(r));
      localStorage.setItem('bz.seat', JSON.stringify(r));
      router.push('/play');
    } catch (e) {
      setErr((e as Error).message); setBusy(false);
    }
  }

  // Until the PIN finds a game the page wears the site look (navbar, cream, poster type). Once it does, the area
  // under the navbar takes on that quiz's theme, so players see what they're joining. Only class names change
  // between the two, never the elements, so typing isn't interrupted.
  const themed = !!shown?.title;
  const c = (site: string, game: string) => (themed ? game : site);

  return (
    <main className={c(s.page, `center join-page ${s.themed}`)} data-theme={themed ? theme : undefined}>
      {themed && <SeasonalEffect effect={shown?.effect} fall={shown?.fall} />}
      {themed && (!hasDoodles(theme) ? <>
        <Blob color="var(--olive)" size={220} style={{ position: 'absolute', top: -70, right: -50 }} />
        <Scallop color="var(--pink)" size={200} rotate={20} style={{ position: 'absolute', bottom: -60, left: -50 }} />
      </> : <>
        <Doodle theme={theme} name="sparkles" size={110} rotate={8} className="float wiggle" style={{ top: '6%', right: '6%' }} />
        <Doodle theme={theme} name="mascot" size={150} className="float bob" style={{ bottom: '4%', left: '4%' }} />
      </>)}
      <div className={c(s.copy, s.copyThemed)}>
        <span className={c(s.tag, s.hidden)}>No app, no account</span>
        <h1 className={c(s.title, s.titleThemed)}>Ready to<br /><em>buzz in?</em></h1>
        <p className={c(s.lede, s.hidden)}>Type the 6-digit PIN from the big screen, pick a nickname, and answer on this phone.</p>
      </div>
      <div className="join-quiz" aria-live="polite">
        {shown?.title && (
          <span className="join-quiz-tag pop" key={shown.pin}>
            <span className="join-quiz-label">
              {shown.ended ? 'This game has finished' : shown.locked ? 'This game is locked' : shown.started ? 'Game in progress · you can still join' : "You're joining"}
            </span>
            <b>{shown.title}</b>
          </span>
        )}
        {shown?.missing && <span className={`join-quiz-miss ${s.miss}`}>No game with that PIN yet. Check the big screen.</span>}
      </div>
      <form className={c(s.form, `card ${s.formThemed}`)} onSubmit={submit} autoComplete="off">
        <label className={s.label} htmlFor="join-pin">Game PIN</label>
        <input id="join-pin" className={c(s.pin, `field ${s.pinThemed}`)} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric" maxLength={6} placeholder="123456" required autoFocus />
        <label className={s.label} htmlFor="join-name">{shown?.randomNames ? 'Nickname' : 'Your nickname'}</label>
        {shown?.randomNames
          ? <div className="join-random">🎲 You&rsquo;ll get a random nickname</div>
          : <input id="join-name" className={c(s.name, `field ${s.nameThemed}`)} value={name} onChange={e => setName(e.target.value)} maxLength={16}
              placeholder="Nickname" required />}
        <button className={c(s.go, `btn ${s.goThemed}`)} type="submit" disabled={busy}>{busy ? 'Joining…' : <>Join game <span aria-hidden>→</span></>}</button>
        {err && <div className="error" role="alert" style={{ color: 'var(--coral-ink)' }}>{err}</div>}
      </form>
      <p className={c(s.host, `muted ${s.hostThemed}`)}>Running the game? <Link href="/host">Host a quiz →</Link></p>
      <ol className={c(s.steps, s.hidden)} aria-label="How joining works">
        <li><b>1</b>Find the PIN on the big screen</li>
        <li><b>2</b>Pick a nickname</li>
        <li><b>3</b>Answer on your phone</li>
      </ol>
    </main>
  );
}
