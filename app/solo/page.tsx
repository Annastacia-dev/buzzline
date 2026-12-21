import type { Metadata } from 'next';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import { PACKS } from '@/lib/packs';
import styles from '@/app/draw/draw.module.css';
import SoloSetup from './SoloSetup';

export const metadata: Metadata = {
  title: 'Play solo: a free quiz or drawing duel for one',
  description: 'Nobody around? Answer five quick questions or guess five drawings against another player’s recorded game, or the computer. Free, no sign-up.',
  alternates: { canonical: '/solo' },
};

export default function SoloPage() {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="solo" />
      <main className={styles.page}>
        <header className={styles.head}>
          <span className={styles.tag}>One player</span>
          <h1>Play <em>solo</em></h1>
          <p>No crowd needed. Answer five quick questions or guess five drawings, and try to beat someone who has already played
            them, or take on the computer. It takes a couple of minutes.</p>
        </header>
        <SoloSetup packs={PACKS.map(p => ({ slug: p.slug, title: p.title.replace(/( pub)? quiz$/i, ''), emoji: p.emoji }))} />
      </main>
      <SiteFooter />
    </div>
  );
}
