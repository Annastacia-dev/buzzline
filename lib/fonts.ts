import { Archivo, Caveat } from 'next/font/google';

// Buzzline's own voice on the landing page and in the studio: a condensed poster face for headlines, and a marker
// hand for the odd note in the margin. Loaded only by the pages that use them.
export const poster = Archivo({ variable: '--font-poster', subsets: ['latin'], axes: ['wdth'] });
export const scribble = Caveat({ variable: '--font-scribble', subsets: ['latin'], weight: '700' });
