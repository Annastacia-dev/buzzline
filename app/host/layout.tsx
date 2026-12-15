import type { Metadata } from 'next';
import { SITE } from '@/lib/site';
import { shareImage } from '@/lib/og-cards';
import { poster } from '@/lib/fonts';
import './studio.css';

const description = 'Free quiz maker: write questions, generate a quiz with AI or import a Kahoot spreadsheet, then host it live while players answer on their phones.';

export const metadata: Metadata = {
  title: 'Host a quiz: free quiz maker with AI',
  description,
  alternates: { canonical: '/host' },
  openGraph: { type: 'website', siteName: SITE.name, locale: 'en_US', url: '/host', title: 'Host a quiz on Buzzline', description, images: [shareImage('host')] },
  twitter: { card: 'summary_large_image', title: 'Host a quiz on Buzzline', description, images: [shareImage('host')] },
};

export default function HostLayout({ children }: LayoutProps<'/host'>) {
  // display: contents, so the wrapper only carries the studio's headline font and adds no box of its own.
  return <div className={poster.variable} style={{ display: 'contents' }}>{children}</div>;
}
