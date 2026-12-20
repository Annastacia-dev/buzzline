// The navbar and footer shared by Buzzline's site pages: the landing page, the ready-made quizzes and the studio.
// (/join takes on a quiz's theme under the navbar once its PIN matches; /play and the host's stage wear it throughout.)
import Link from 'next/link';
import styles from './site.module.css';

type Page = 'home' | 'quiz' | 'host' | 'feedback' | 'join' | 'draw' | 'who' | 'act' | 'most' | 'solo';

const GAMES: { href: string; page: Page; name: string }[] = [
  { href: '/host', page: 'host', name: 'Buzzquiz' }, { href: '/draw', page: 'draw', name: 'Draw & Guess' }, { href: '/who', page: 'who', name: 'Who Said It' },
  { href: '/act', page: 'act', name: 'Act It Out' }, { href: '/most', page: 'most', name: 'Most Likely To' },
];

/* eslint-disable @next/next/no-img-element -- the Buzzline mark is a small static SVG */
const Mark = ({ size }: { size: number }) => <img src="/brand/buzzline-mark.svg" alt="Buzzline" width={size} height={size} />;

export function SiteNav({ page }: { page: Page }) {
  const home = page === 'home' ? '' : '/';
  return (
    <div className={styles.navBar} data-site-nav>
      <nav className={styles.nav} aria-label="Main">
        <Link href="/" className={styles.mark}><Mark size={46} /></Link>
        <div className={styles.navLinks}>
          {/* Hovering or tabbing to Games opens the list of them; clicking goes to the landing page's cards. */}
          <div className={styles.navMenu}>
            <a href={`${home}#games`}>Games <span aria-hidden>▾</span></a>
            <div><ul>{GAMES.map(g => <li key={g.href}><Link href={g.href} aria-current={page === g.page ? 'page' : undefined}>{g.name}</Link></li>)}</ul></div>
          </div>
          <Link href="/solo" aria-current={page === 'solo' ? 'page' : undefined}>Play solo</Link>
          <a href={`${home}#themes`} className={styles.navExtra}>Themes</a>
          <Link href="/quiz" aria-current={page === 'quiz' ? 'page' : undefined}>Ready-made quizzes</Link>
          <a href={`${home}#faq`} className={styles.navExtra}>FAQ</a>
        </div>
        <div className={styles.navCta}>
          {/* Small screens hide the links above, so Play solo sits beside the buttons there. */}
          <Link href="/solo" className={`${styles.navJoin} ${styles.navSolo}`} aria-current={page === 'solo' ? 'page' : undefined}>Play solo</Link>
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
        <Link href="/act">Act It Out</Link>
        <Link href="/most">Most Likely To</Link>
        <Link href="/solo">Play solo</Link>
        <Link href="/join">Join a game</Link>
        <Link href="/quiz">Ready-made quizzes</Link>
        <Link href="/#faq">FAQ</Link>
        <Link href="/feedback">Send feedback</Link>
      </nav>
      <span>Party games for every get-together.</span>
    </footer>
  );
}
