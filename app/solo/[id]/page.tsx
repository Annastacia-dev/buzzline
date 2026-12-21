import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import styles from '@/app/draw/draw.module.css';
import { poster } from '@/lib/fonts';
import { SITE } from '@/lib/site';
import { soloInfo } from '@/lib/solo';
import AcceptSolo from './AcceptSolo';

/** A link to beat a friend's solo game: the same five questions, against a recording of theirs. */
export async function generateMetadata({ params }: PageProps<'/solo/[id]'>): Promise<Metadata> {
  const { id } = await params;
  try {
    const s = await soloInfo(id);
    const title = `Can you beat ${s.score.toLocaleString()}?`;
    const description = `${s.game === 'draw' ? `The same ${s.total} drawings to guess.` : `The same ${s.total} questions from “${s.title}”.`} Play on your phone in two minutes. Free, no app.`;
    return { title, description, robots: { index: false }, openGraph: { title: `${title} · ${SITE.name}`, description } };
  } catch {
    return { title: 'Game not found', robots: { index: false } };
  }
}

async function Load({ params }: { params: PageProps<'/solo/[id]'>['params'] }) {
  const { id } = await params;
  const s = await soloInfo(id).catch(() => null);
  if (!s) {
    return (
      <header className={styles.head}>
        <h1>That game is <em>gone</em></h1>
        <p>The link may be old or mistyped. You can still play five questions of your own.</p>
        <Link href="/solo" className={styles.host}>Play solo <span aria-hidden>→</span></Link>
      </header>
    );
  }
  return (
    <header className={styles.head}>
      <span className={styles.tag}>You’ve been challenged</span>
      <h1>Beat <em>{s.score.toLocaleString()}</em></h1>
      <p>That’s what your friend scored {s.game === 'draw' ? 'guessing five drawings' : <>on five questions from “{s.title}”</>}. You get the same five, against a recording of their
        answers. The faster you get them, the more you score.</p>
      <AcceptSolo id={s.id} draw={s.game === 'draw'} />
    </header>
  );
}

export default function SoloChallengePage({ params }: PageProps<'/solo/[id]'>) {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="solo" />
      <main className={styles.page}>
        <Suspense fallback={<div className="center"><div className="spinner" /></div>}><Load params={params} /></Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
