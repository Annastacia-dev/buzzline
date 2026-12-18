import type { Metadata } from 'next';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import styles from '@/app/draw/draw.module.css';
import WhoSetup from './WhoSetup';

export const metadata: Metadata = {
  title: 'Who Said It: a free party game for groups',
  description: 'Everyone answers a few fun questions on their phone, then guesses who wrote each answer on the big screen. Free, no sign-up.',
  alternates: { canonical: '/who' },
};

export default function WhoPage() {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="who" />
      <main className={styles.page}>
        <header className={styles.head}>
          <span className={styles.tag}>New game</span>
          <h1>Who <em>said</em> it?</h1>
          <p>While everyone joins, they answer a few questions on their phone: worst holiday, hidden talent, first job. Then the
            big screen shows the answers one by one, and everyone guesses who wrote each. Score for guessing right, and for
            every friend you fool.</p>
          <ol className={styles.steps}>
            <li><b>1</b>Pick the questions</li>
            <li><b>2</b>Players join and answer</li>
            <li><b>3</b>Guess who said what</li>
          </ol>
        </header>
        <WhoSetup />
      </main>
      <SiteFooter />
    </div>
  );
}
