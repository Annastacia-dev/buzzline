// The shape of a saved drawing, and turning one into a picture for the safety check. Server only (lib/sketch.tsx paints
// the same strokes on a canvas in the browser).
import type { Stroke } from './sketch';

const W = 1000, H = 750, COLORS = ['#1b1b1b', '#e5432d', '#f39a1e', '#f5d33f', '#3aa35b', '#2d6fe0', '#8b4fd6', '#8a5a36', '#ff8fb8', '#ffffff'], WIDTHS = [5, 12, 28, 60];
const MAX_STROKES = 400, MAX_POINTS = 6000;

/** Strokes sent by a phone, checked and thinned out, or null if they aren't a drawing. */
export function cleanStrokes(v: unknown): Stroke[] | null {
  if (!Array.isArray(v) || !v.length || v.length > MAX_STROKES) return null;
  const out: Stroke[] = [];
  let points = 0, ink = 0;
  for (const s of v as Partial<Stroke>[]) {
    if (!s || !Array.isArray(s.p) || s.p.length < 2 || s.p.length % 2 || s.p.length > 40_000) return null;
    if (!Number.isInteger(s.c) || s.c! < 0 || s.c! >= COLORS.length || !Number.isInteger(s.w) || s.w! < 0 || s.w! >= WIDTHS.length) return null;
    const p: number[] = [];
    for (let i = 0; i < s.p.length; i += 2) {
      const x = Math.round(Number(s.p[i])), y = Math.round(Number(s.p[i + 1]));
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      const cx = Math.min(W, Math.max(0, x)), cy = Math.min(H, Math.max(0, y)), n = p.length;
      const far = n ? Math.hypot(p[n - 2] - cx, p[n - 1] - cy) : Infinity;
      if (far < 5 && i < s.p.length - 2) continue;
      if (n && s.c !== COLORS.length - 1) ink += far;
      p.push(cx, cy);
    }
    points += p.length / 2;
    out.push({ id: out.length + 1, c: s.c!, w: s.w!, p });
  }
  return points <= MAX_POINTS && ink >= 250 ? out : null;
}

/** The finished drawing as a PNG. */
export async function drawingPng(strokes: Stroke[]): Promise<Uint8Array> {
  const paths = strokes.map(({ c, w, p }) => {
    const n = p.length / 2, color = COLORS[c], width = WIDTHS[w];
    if (n === 1) return `<circle cx="${p[0]}" cy="${p[1]}" r="${width / 2}" fill="${color}"/>`;
    let d = `M${p[0]} ${p[1]}`;
    for (let i = 1; i < n - 1; i++) d += `Q${p[i * 2]} ${p[i * 2 + 1]} ${(p[i * 2] + p[i * 2 + 2]) / 2} ${(p[i * 2 + 1] + p[i * 2 + 3]) / 2}`;
    d += `L${p[n * 2 - 2]} ${p[n * 2 - 1]}`;
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${paths}</svg>`;
  const { default: sharp } = await import('sharp');
  return sharp(Buffer.from(svg)).resize(800).png().toBuffer();
}
