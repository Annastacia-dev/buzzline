import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import DrawSetup from './DrawSetup';
import styles from './draw.module.css';

export const metadata: Metadata = {
  title: 'Draw & Guess: a free drawing game for groups',
  description: 'Players take turns drawing a secret word on their phone while everyone else races to guess it. Free, no sign-up, on any big screen.',
  alternates: { canonical: '/draw' },
};

export default function DrawPage() {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="draw" />
      <main className={styles.page}>
        <header className={styles.head}>
          <span className={styles.tag}>New game</span>
          <h1>Draw <em>&amp;</em> Guess</h1>
          <p>Everyone takes a turn: one player gets a secret word and draws it with their finger, the drawing appears live on the
            big screen, and everyone else races to type the answer on their phone. Faster guesses score more, and so does a
            drawing everyone gets.</p>
          <ol className={styles.steps}>
            <li><b>1</b>Pick the words</li>
            <li><b>2</b>Players join with the PIN</li>
            <li><b>3</b>Draw, guess, laugh</li>
          </ol>
          <p>On your own? <Link href="/solo?game=draw" className={styles.soloLink}>Guess drawings solo →</Link></p>
        </header>
        <DrawSetup />
      </main>
      <SiteFooter />
    </div>
  );
}
