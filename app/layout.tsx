import type { Metadata, Viewport } from 'next';
import { IM_Fell_English, Alegreya_Sans, Covered_By_Your_Grace, EB_Garamond, Gilda_Display, Nothing_You_Could_Do, Bodoni_Moda, Josefin_Sans, Anton, Orbitron, Exo_2, Amatic_SC, Bagel_Fat_One, Cabin, Comfortaa, Instrument_Serif, Reenie_Beanie, Caveat, Old_Standard_TT, UnifrakturMaguntia, Creepster, Graduate, Outfit, Righteous, Baloo_2, Dancing_Script, Fraunces, Mountains_of_Christmas, Nunito, Quicksand, Work_Sans, Bangers, Barlow_Condensed, Bebas_Neue, Courier_Prime, Lora, Playfair_Display, Special_Elite, Bricolage_Grotesque, Cabin_Sketch, Caveat_Brush, Cinzel, Comic_Neue, Alfa_Slab_One, Kalam, Cormorant, DM_Sans, Fredoka, Inter, Patrick_Hand, Schoolbell, Silkscreen, Space_Grotesk, Space_Mono, VT323 } from 'next/font/google';
import { SITE, SITE_URL } from '@/lib/site';
import { shareImage } from '@/lib/og-cards';
import './globals.css';
import './themes/glitterati.css';
import './themes/reblog.css';
import './themes/dream.css';
import './themes/revival.css';
import './themes/anthology.css';
import './themes/confessions.css';
import './themes/velvet.css';
import './themes/backstage.css';
import './themes/popstar.css';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { Suspense } from 'react';
import Today from './Today';
import VisitTracker from './VisitTracker';

// Chunky grotesk for headlines, DM Sans (with italics for accent words) for everything else.
const display = Bricolage_Grotesque({ variable: '--font-display', subsets: ['latin'], weight: ['500', '700', '800'] });
const body = DM_Sans({ variable: '--font-main', subsets: ['latin'], weight: ['300', '400', '500', '700'], style: ['normal', 'italic'] });
// Handwriting for the Doodlebug quiz theme. Not preloaded: only quizzes with that theme download them.
const handDisplay = Caveat_Brush({ variable: '--font-hand-display', subsets: ['latin'], weight: '400', preload: false });
const hand = Patrick_Hand({ variable: '--font-hand', subsets: ['latin'], weight: '400', preload: false });
// Inkblot: a chunky grotesk with mono labels.
const inkSans = Space_Grotesk({ variable: '--font-ink', subsets: ['latin'], weight: ['400', '500', '700'], preload: false });
const inkMono = Space_Mono({ variable: '--font-ink-mono', subsets: ['latin'], weight: ['400', '700'], preload: false });
// Toybox: a round, bouncy sans for the 3D blocks.
const toy = Fredoka({ variable: '--font-toy', subsets: ['latin'], weight: ['500', '600', '700'], preload: false });
// Retro: a terminal font for reading, and blocky pixel capitals for logos, numbers and big headings.
const pixel = VT323({ variable: '--font-pixel', subsets: ['latin'], weight: '400', preload: false });
const pixelCaps = Silkscreen({ variable: '--font-pixel-caps', subsets: ['latin'], weight: ['400', '700'], preload: false });
// Messages: the clean sans of a phone chat.
const chat = Inter({ variable: '--font-chat', subsets: ['latin'], preload: false });
// Comic: lettering for headlines and balloons.
const comicDisplay = Bangers({ variable: '--font-comic-display', subsets: ['latin'], weight: '400', preload: false });
const comic = Comic_Neue({ variable: '--font-comic', subsets: ['latin'], weight: ['400', '700'], preload: false });
// Tarot: engraved capitals over an old-style serif.
const tarotDisplay = Cinzel({ variable: '--font-tarot-display', subsets: ['latin'], weight: ['700'], preload: false });
const tarot = Cormorant({ variable: '--font-tarot', subsets: ['latin'], weight: ['600', '700'], preload: false });
// Postcard: a chunky slab for headings, handwriting for messages.
const postDisplay = Alfa_Slab_One({ variable: '--font-post-display', subsets: ['latin'], weight: '400', preload: false });
const post = Kalam({ variable: '--font-post', subsets: ['latin'], weight: ['400', '700'], preload: false });
// Chalkboard: sketchy chalk capitals over a teacher's handwriting.
const chalkDisplay = Cabin_Sketch({ variable: '--font-chalk-display', subsets: ['latin'], weight: '700', preload: false });
const chalk = Schoolbell({ variable: '--font-chalk', subsets: ['latin'], weight: '400', preload: false });
// Typewriter: a worn typewriter face, and a cleaner one for long text.
const typeDisplay = Special_Elite({ variable: '--font-type-display', subsets: ['latin'], weight: '400', preload: false });
const type = Courier_Prime({ variable: '--font-type', subsets: ['latin'], weight: ['400', '700'], preload: false });
// Concert ticket: tall poster capitals over a condensed sans.
const ticketDisplay = Bebas_Neue({ variable: '--font-ticket-display', subsets: ['latin'], weight: '400', preload: false });
const ticket = Barlow_Condensed({ variable: '--font-ticket', subsets: ['latin'], weight: ['500', '700'], preload: false });
// Recipe card: a cookbook serif pair.
const recipeDisplay = Playfair_Display({ variable: '--font-recipe-display', subsets: ['latin'], weight: ['700'], style: ['normal', 'italic'], preload: false });
const recipe = Lora({ variable: '--font-recipe', subsets: ['latin'], weight: ['400', '600', '700'], preload: false });
// Seasonal themes.
const xmasDisplay = Mountains_of_Christmas({ variable: '--font-xmas-display', subsets: ['latin'], weight: '700', preload: false });
const xmas = Nunito({ variable: '--font-xmas', subsets: ['latin'], weight: ['600', '700', '800'], preload: false });
const fallDisplay = Fraunces({ variable: '--font-fall-display', subsets: ['latin'], weight: ['600', '700'], style: ['normal', 'italic'], preload: false });
const fall = Work_Sans({ variable: '--font-fall', subsets: ['latin'], weight: ['500', '600', '700'], preload: false });
const easterDisplay = Baloo_2({ variable: '--font-easter-display', subsets: ['latin'], weight: ['700', '800'], preload: false });
const love = Quicksand({ variable: '--font-love', subsets: ['latin'], weight: ['500', '600', '700'], preload: false });
const loveDisplay = Dancing_Script({ variable: '--font-love-display', subsets: ['latin'], weight: '700', preload: false });
// Music: a retro record-sleeve display face over a clean sans. Sports: varsity lettering (body text uses Concert ticket's Barlow Condensed).
const musicDisplay = Righteous({ variable: '--font-music-display', subsets: ['latin'], weight: '400', preload: false });
const music = Outfit({ variable: '--font-music', subsets: ['latin'], weight: ['500', '600', '700'], preload: false });
const sportsDisplay = Graduate({ variable: '--font-sports-display', subsets: ['latin'], weight: '400', preload: false });
// Halloween: dripping horror lettering for headings (body text uses Christmas's Nunito).
const spooky = Creepster({ variable: '--font-spooky', subsets: ['latin'], weight: '400', preload: false });
// Newspaper: a blackletter masthead, heavy serif headlines and a classic newsprint text face.
const newsMast = UnifrakturMaguntia({ variable: '--font-news-mast', subsets: ['latin'], weight: '400', preload: false });
const newsHead = Playfair_Display({ variable: '--font-news-head', subsets: ['latin'], weight: ['700', '900'], style: ['normal', 'italic'], preload: false });
const news = Old_Standard_TT({ variable: '--font-news', subsets: ['latin'], weight: ['400', '700'], preload: false });
// Bare Branches: Fraunces (loaded for Fall) and DM Sans, with Caveat only for large decorative accents.
const stickHand = Caveat({ variable: '--font-stick-hand', subsets: ['latin'], weight: '700', preload: false });
// Folk: hand-lettered capitals, like a gig poster or a set list, over a friendly humanist sans.
const folkDisplay = Amatic_SC({ variable: '--font-folk-display', subsets: ['latin'], weight: '700', preload: false });
const folk = Cabin({ variable: '--font-folk', subsets: ['latin'], weight: ['500', '600', '700'], preload: false });
// Glitterati: a fat rounded display over Nunito (loaded for Christmas).
const glitter = Bagel_Fat_One({ variable: '--font-glitter', subsets: ['latin'], weight: '400', preload: false });
// Reblog Era: an editorial serif over Barlow Condensed (loaded for Concert ticket), with scribbled notes.
const blogSerif = Instrument_Serif({ variable: '--font-blog', subsets: ['latin'], weight: '400', style: ['normal', 'italic'], preload: false });
const blogHand = Reenie_Beanie({ variable: '--font-blog-hand', subsets: ['latin'], weight: '400', preload: false });
// Digital Dream: round, futuristic letters over Quicksand (loaded for Valentine's).
const dream = Comfortaa({ variable: '--font-dream', subsets: ['latin'], weight: ['600', '700'], preload: false });
// Folk Revival: a letterpress serif with handwritten labels, over Alegreya Sans.
const revivalDisplay = IM_Fell_English({ variable: '--font-revival-display', subsets: ['latin'], weight: '400', style: ['normal', 'italic'], preload: false });
const revival = Alegreya_Sans({ variable: '--font-revival', subsets: ['latin'], weight: ['500', '700', '800'], preload: false });
const revivalHand = Covered_By_Your_Grace({ variable: '--font-revival-hand', subsets: ['latin'], weight: '400', preload: false });
// The Anthology: a book face for everything, with Cormorant (loaded for Tarot) for chapter headings.
const anthology = EB_Garamond({ variable: '--font-anthology', subsets: ['latin'], weight: ['400', '500', '600', '700'], style: ['normal', 'italic'], preload: false });
// Bedroom Confessions: a delicate display serif and a light handwriting, over Work Sans (loaded for Fall).
const confessDisplay = Gilda_Display({ variable: '--font-confess-display', subsets: ['latin'], weight: '400', preload: false });
const confessHand = Nothing_You_Could_Do({ variable: '--font-confess-hand', subsets: ['latin'], weight: '400', preload: false });
// Blue Velvet: a high-contrast Hollywood serif over spaced art-deco capitals.
const velvetDisplay = Bodoni_Moda({ variable: '--font-velvet-display', subsets: ['latin'], weight: ['500', '600', '700'], style: ['normal', 'italic'], preload: false });
const velvet = Josefin_Sans({ variable: '--font-velvet', subsets: ['latin'], weight: ['400', '600', '700'], preload: false });
// Backstage: heavy condensed poster type over Barlow Condensed, with Special Elite stamps (both loaded for other themes).
const backstage = Anton({ variable: '--font-backstage', subsets: ['latin'], weight: '400', preload: false });
// Popstar: wide futuristic capitals for headings and numbers, Exo 2 for reading.
const popDisplay = Orbitron({ variable: '--font-pop-display', subsets: ['latin'], weight: ['700', '900'], preload: false });
const pop = Exo_2({ variable: '--font-pop', subsets: ['latin'], weight: ['500', '700', '800'], style: ['normal', 'italic'], preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE.title, template: '%s · Buzzline' },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: SITE.keywords,
  category: 'games',
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: SITE.name, locale: 'en_US', url: '/', title: SITE.title, description: SITE.description, images: [shareImage('home')] },
  twitter: { card: 'summary_large_image', title: SITE.title, description: SITE.description, images: [shareImage('home')] },
  // Game PINs are six digits: stop iOS turning them into phone-number links.
  formatDetection: { telephone: false },
  appleWebApp: { title: SITE.name, statusBarStyle: 'default' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, themeColor: '#fbf6ec' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${handDisplay.variable} ${hand.variable} ${inkSans.variable} ${inkMono.variable} ${toy.variable} ${pixel.variable} ${pixelCaps.variable} ${chat.variable} ${comicDisplay.variable} ${comic.variable} ${tarotDisplay.variable} ${tarot.variable} ${postDisplay.variable} ${post.variable} ${chalkDisplay.variable} ${chalk.variable} ${typeDisplay.variable} ${type.variable} ${ticketDisplay.variable} ${ticket.variable} ${recipeDisplay.variable} ${recipe.variable} ${xmasDisplay.variable} ${xmas.variable} ${fallDisplay.variable} ${fall.variable} ${easterDisplay.variable} ${loveDisplay.variable} ${love.variable} ${musicDisplay.variable} ${music.variable} ${sportsDisplay.variable} ${spooky.variable} ${newsMast.variable} ${newsHead.variable} ${news.variable} ${folkDisplay.variable} ${folk.variable} ${stickHand.variable} ${glitter.variable} ${blogSerif.variable} ${blogHand.variable} ${dream.variable} ${revivalDisplay.variable} ${revival.variable} ${revivalHand.variable} ${anthology.variable} ${confessDisplay.variable} ${confessHand.variable} ${velvetDisplay.variable} ${velvet.variable} ${backstage.variable} ${popDisplay.variable} ${pop.variable}`}>
      <body>
        {children}
        <Today />
        <Analytics />
        {/* The path is only known at request time on dynamic routes, so it streams in after the page. */}
        <Suspense fallback={null}><VisitTracker /></Suspense>
        <SpeedInsights />
      </body>
    </html>
  );
}
