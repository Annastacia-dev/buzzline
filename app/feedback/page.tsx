import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SiteFooter, SiteNav } from '@/app/SiteChrome';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import FeedbackForm from './FeedbackForm';
import styles from './feedback.module.css';

export const metadata: Metadata = {
  title: 'Send feedback',
  description: 'Tell us what you think of Buzzline, ask for a feature or report a bug.',
  alternates: { canonical: '/feedback' },
};

// ?type=bug|idea|feedback picks the kind, ?from=/host says where the person came from. Both are read in the browser
// (FeedbackForm), so the page itself stays static.
export default function FeedbackPage() {
  return (
    <div className={`${site.site} ${poster.variable}`}>
      <SiteNav page="feedback" />
      <main className={styles.page}>
        <header className={styles.head}>
          <span className={styles.tag}>We read every one</span>
          <h1>Tell us what you think</h1>
          <p>Something you love, a feature you wish it had, or something that broke: send it here and it goes straight to the
            person who builds Buzzline.</p>
        </header>
        <Suspense fallback={<FeedbackForm />}><FeedbackForm fromUrl /></Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
