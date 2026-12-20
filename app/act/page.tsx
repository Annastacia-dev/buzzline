import type { Metadata } from 'next';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import styles from '@/app/draw/draw.module.css';
import ActSetup from './ActSetup';

export const metadata: Metadata = {
  title: 'Act It Out: a free charades-style party game',
  description: 'One player acts out secret words from their phone while their team shouts guesses against the clock. Free, no sign-up.',
  alternates: { canonical: '/act' },
};

export default function ActPage() {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="act" />
      <main className={styles.page}>
        <header className={styles.head}>
          <span className={styles.tag}>New game</span>
          <h1>Act it <em>out</em></h1>
          <p>One player gets secret words on their phone and acts them out without a sound. Their team shouts guesses, and every
            word they get before time runs out scores. No typing, so grandparents and little ones can play too.</p>
          <ol className={styles.steps}>
            <li><b>1</b>Pick the words</li>
            <li><b>2</b>Split into teams</li>
            <li><b>3</b>Act, shout, score</li>
          </ol>
        </header>
        <ActSetup />
      </main>
      <SiteFooter />
    </div>
  );
}
