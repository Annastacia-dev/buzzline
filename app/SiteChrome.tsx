// The navbar and footer shared by Buzzline's site pages: the landing page, the ready-made quizzes and the studio.
// (/join takes on a quiz's theme under the navbar once its PIN matches; /play and the host's stage wear it throughout.)
import Link from 'next/link';
import styles from './site.module.css';

type Page = 'home' | 'quiz' | 'host' | 'feedback' | 'join' | 'draw' | 'who';

/* eslint-disable @next/next/no-img-element -- the Buzzline mark is a small static SVG */
const Mark = ({ size }: { size: number }) => <img src="/brand/buzzline-mark.svg" alt="Buzzline" width={size} height={size} />;

export function SiteNav({ page }: { page: Page }) {
  const home = page === 'home' ? '' : '/';
  return (
    <div className={styles.navBar} data-site-nav>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" className={styles.mark}><Mark size={46} /></Link>
        <div className={styles.navLinks}>
          <a href={`${home}#games`}>Games</a>
          {/* As the window narrows, Themes and FAQ go first, then the single games (Games leads to them all). */}
          <Link href="/draw" className={styles.navGame} aria-current={page === 'draw' ? 'page' : undefined}>Draw &amp; Guess</Link>
          <Link href="/who" className={styles.navGame} aria-current={page === 'who' ? 'page' : undefined}>Who Said It</Link>
          <a href={`${home}#themes`} className={styles.navExtra}>Themes</a>
          <Link href="/quiz" aria-current={page === 'quiz' ? 'page' : undefined}>Ready-made quizzes</Link>
          <a href={`${home}#faq`} className={styles.navExtra}>FAQ</a>
        </div>
        <div className={styles.navCta}>
          {page !== 'join' && <Link href="/join" className={styles.navJoin}>Join a game</Link>}
          {page === 'host'
            ? <span className={styles.navHere}>Studio</span>
            : <Link href="/host" className={styles.inkBtn}>Host a quiz</Link>}
        </div>
      </nav>
    </div>
  );
}

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Link href="/" className={styles.mark}><Mark size={40} /></Link>
      <nav aria-label="Footer">
        <Link href="/host">Host a quiz</Link>
        <Link href="/draw">Draw &amp; Guess</Link>
        <Link href="/who">Who Said It</Link>
        <Link href="/join">Join a game</Link>
        <Link href="/quiz">Ready-made quizzes</Link>
        <Link href="/#faq">FAQ</Link>
        <Link href="/feedback">Send feedback</Link>
      </nav>
      <span>Made for classrooms, team socials and quiz nights.</span>
    </footer>
  );
}
