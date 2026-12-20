import type { Metadata } from 'next';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import styles from '@/app/draw/draw.module.css';
import MostSetup from './MostSetup';

export const metadata: Metadata = {
  title: 'Most Likely To: a free voting game for groups',
  description: 'Who’s most likely to miss their own flight? Everyone votes for someone in the room on their phone, and the big screen crowns the winner. Free, no sign-up.',
  alternates: { canonical: '/most' },
};

export default function MostPage() {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="most" />
      <main className={styles.page}>
        <header className={styles.head}>
          <span className={styles.tag}>New game</span>
          <h1>Most <em>likely</em> to</h1>
          <p>Who’s most likely to miss their own flight? Everyone votes for someone in the room on their phone, then the big
            screen crowns the winner. Score for voting with the room, and for getting picked.</p>
          <ol className={styles.steps}>
            <li><b>1</b>Pick a pack</li>
            <li><b>2</b>Everyone votes</li>
            <li><b>3</b>See who wins the crown</li>
          </ol>
        </header>
        <MostSetup />
      </main>
      <SiteFooter />
    </div>
  );
}
