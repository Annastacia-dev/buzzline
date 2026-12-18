import type { Metadata } from 'next';
import site from '@/app/site.module.css';
import { poster } from '@/lib/fonts';
import Admin from './Admin';

export const metadata: Metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

// The site's cream-and-ink look (app/site.module.css) and poster headings, like every other Buzzline page.
export default function AdminPage() {
  return (
    <div className={`${site.site} ${poster.variable} adm-site`}>
      <Admin clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID} />
    </div>
  );
}
