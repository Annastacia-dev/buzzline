'use client';
import { Children, useState, type ReactNode } from 'react';
import styles from './landing.module.css';

type Group = { id: string; name: string; themes: { id: string; name: string; swatch: readonly string[] }[] };

/**
 * One sample question and every theme's name beside it: picking a name re-dresses the same screen. The previews are
 * rendered on the server, one per theme in the groups' order, and only the picked one is shown.
 */
export default function ThemePicker({ groups, first, children }: { groups: Group[]; first: string; children: ReactNode }) {
  const ids = groups.flatMap(g => g.themes.map(t => t.id));
  const previews = Children.toArray(children);
  const [at, setAt] = useState(first);
  const shuffle = () => {
    const others = ids.filter(id => id !== at);
    setAt(others[Math.floor(Math.random() * others.length)]);
  };

  return (
    <div className={styles.picker}>
      <div className={styles.pickerStage}>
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
