import type { Metadata } from 'next';
import SoloPlay from './SoloPlay';

export const metadata: Metadata = { title: 'Play solo', robots: { index: false } };

export default function SoloPlayPage() {
  return <SoloPlay />;
}
