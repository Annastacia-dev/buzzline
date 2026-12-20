'use client';
import { Children, useState, type ReactNode } from 'react';
import styles from './landing.module.css';

type Group = { id: string; name: string; themes: { id: string; name: string; swatch: readonly string[] }[] };

/**
 * A sample of a game and every theme's name beside it: picking a name re-dresses the same screen, and the switch above
 * it changes the game. The previews are rendered on the server, one per theme in the groups' order, each with a card
 * for every game; only the picked theme and game are shown.
 */
export default function ThemePicker({ groups, first, children }: { groups: Group[]; first: string; children: ReactNode }) {
  const ids = groups.flatMap(g => g.themes.map(t => t.id));
  const previews = Children.toArray(children);
  const [at, setAt] = useState(first);
  const [game, setGame] = useState<'quiz' | 'draw' | 'who' | 'act' | 'most'>('quiz');
  const shuffle = () => {
    const others = ids.filter(id => id !== at);
    setAt(others[Math.floor(Math.random() * others.length)]);
  };

  return (
    <div className={styles.picker}>
      <div className={styles.pickerStage} data-game={game}>
        <div className={styles.pickerGames} role="group" aria-label="Game to preview">
          {([['quiz', 'Buzzquiz'], ['draw', 'Draw & Guess'], ['who', 'Who Said It'], ['act', 'Act It Out'], ['most', 'Most Likely To']] as const).map(([id, name]) => (
            <button key={id} type="button" aria-pressed={game === id} onClick={() => setGame(id)}>{name}</button>
          ))}
        </div>
        {previews.map((p, i) => <div key={ids[i]} hidden={ids[i] !== at}>{p}</div>)}
      </div>
      <div className={styles.pickerList}>
        {groups.map(g => (
          <div key={g.id} className={styles.pickerGroup}>
            <h3>{g.name}</h3>
            <div>
              {g.themes.map(t => (
                <button key={t.id} type="button" aria-pressed={t.id === at} onClick={() => setAt(t.id)}>
                  <i style={{ background: t.swatch[0], borderColor: t.swatch[1] }} aria-hidden />{t.name}
                </button>
              ))}
            </div>
          </div>
        ))}
        <button type="button" className={styles.shuffle} onClick={shuffle}>Surprise me <span aria-hidden>↻</span></button>
      </div>
    </div>
  );
}
