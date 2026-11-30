// Reads PowerPoint (.pptx) files in the browser, for "Import": slides already laid out as quiz questions become
// questions directly; any other deck gives its text, so Claude can write a quiz from it.
import { unzipSync, strFromU8 } from 'fflate';
import type { Question } from './types';
import { snapTime } from './spreadsheet';

const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const MAX_SLIDES = 300;

export interface Para { text: string; bold: boolean; struck: boolean }
export interface Slide {
  n: number;           // slide number, from 1
  title: string;
  body: Para[];        // every other paragraph on the slide, in reading order
  notes: string;       // speaker notes
  image?: { bytes: Uint8Array; type: string }; // the largest picture on the slide
  hidden: boolean;
}
export interface Deck { title: string; slides: Slide[] }

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

/** "../media/image3.png" relative to "ppt/slides/slide2.xml" → "ppt/media/image3.png". */
function resolve(from: string, target: string) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = from.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

function relsOf(files: Record<string, Uint8Array>, path: string) {
  const at = path.replace(/([^/]+)$/, '_rels/$1.rels');
  const map = new Map<string, { target: string; type: string }>();
  if (!files[at]) return map;
  const doc = new DOMParser().parseFromString(strFromU8(files[at]), 'application/xml');
  for (const r of Array.from(doc.getElementsByTagName('Relationship'))) {
    if (r.getAttribute('TargetMode') === 'External') continue;
    map.set(r.getAttribute('Id') ?? '', { target: resolve(path, r.getAttribute('Target') ?? ''), type: r.getAttribute('Type') ?? '' });
  }
  return map;
}

const clean = (s: string) => s.replace(/[\u000b \s]+/g, ' ').trim();

/** The paragraphs of one shape's text body. A paragraph counts as bold or struck through when all its text is. */
function paragraphs(txBody: Element): Para[] {
  return Array.from(txBody.getElementsByTagNameNS(A, 'p')).map(p => {
    const runs = Array.from(p.childNodes).filter((n): n is Element => n.nodeType === 1 && ['r', 'fld', 'br'].includes((n as Element).localName));
    let text = '', boldChars = 0, struckChars = 0;
    for (const r of runs) {
      if (r.localName === 'br') { text += ' '; continue; }
      const t = Array.from(r.getElementsByTagNameNS(A, 't')).map(x => x.textContent ?? '').join('');
      const rPr = r.getElementsByTagNameNS(A, 'rPr')[0];
      if (t.trim() && (rPr?.getAttribute('b') === '1' || rPr?.getAttribute('b') === 'true')) boldChars += t.trim().length;
      if (t.trim() && rPr?.getAttribute('strike') && rPr.getAttribute('strike') !== 'noStrike') struckChars += t.trim().length;
      text += t;
    }
    const len = clean(text).replace(/\s/g, '').length;
    return { text: clean(text), bold: len > 0 && boldChars >= len, struck: len > 0 && struckChars >= len };
  }).filter(p => p.text);
}

/** Reads a .pptx: each slide's title, other text, notes and main picture, in presentation order. */
export function readPptx(data: Uint8Array): Deck {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(data); } catch { throw new Error('That file couldn’t be opened. Is it a real .pptx?'); }
  if (!files['ppt/presentation.xml']) throw new Error('That file isn’t a PowerPoint presentation (.pptx).');
  const xml = (path: string) => new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml');

  // Slide order comes from presentation.xml; fall back to file names.
  const pres = xml('ppt/presentation.xml');
  const presRels = relsOf(files, 'ppt/presentation.xml');
  let order = Array.from(pres.getElementsByTagNameNS(P, 'sldId'))
    .map(s => presRels.get(s.getAttributeNS(R, 'id') ?? s.getAttribute('r:id') ?? '')?.target)
    .filter((t): t is string => !!t && !!files[t]);
  if (!order.length) {
    order = Object.keys(files).filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  }

  const slides: Slide[] = order.slice(0, MAX_SLIDES).map((path, i) => {
    const doc = xml(path);
    const rels = relsOf(files, path);
    let title = '';
    const body: Para[] = [];
    // Shapes in document order: z-order is roughly reading order for text boxes.
    for (const sp of Array.from(doc.getElementsByTagNameNS(P, 'sp'))) {
      const tx = sp.getElementsByTagNameNS(P, 'txBody')[0];
      if (!tx) continue;
      const ph = sp.getElementsByTagNameNS(P, 'ph')[0]?.getAttribute('type') ?? '';
      const paras = paragraphs(tx);
      if (!paras.length) continue;
      if (['sldNum', 'dt', 'ftr', 'hdr'].includes(ph)) continue; // slide numbers, dates, footers
      if (!title && (ph === 'title' || ph === 'ctrTitle')) title = paras.map(p => p.text).join(' ');
      else body.push(...paras);
    }
    // Tables: each cell's text as its own line.
    for (const tc of Array.from(doc.getElementsByTagNameNS(A, 'tc'))) {
      const tx = tc.getElementsByTagNameNS(A, 'txBody')[0];
      if (tx) body.push(...paragraphs(tx));
    }
    // No title placeholder: a first short line stands in.
    if (!title && body.length && body[0].text.length <= 200) title = body.shift()!.text;

    // Speaker notes: the notes placeholder ("body"), not the slide image or number on the notes page.
    let notes = '';
    const notesPath = [...rels.values()].find(r => r.type.endsWith('/notesSlide'))?.target;
    if (notesPath && files[notesPath]) {
      const nd = xml(notesPath);
      for (const sp of Array.from(nd.getElementsByTagNameNS(P, 'sp'))) {
        if (sp.getElementsByTagNameNS(P, 'ph')[0]?.getAttribute('type') !== 'body') continue;
        const tx = sp.getElementsByTagNameNS(P, 'txBody')[0];
        if (tx) notes += paragraphs(tx).map(p => p.text).join('\n');
      }
    }

    // The biggest picture on the slide (by its size on the slide), if it's a format browsers show.
    let image: Slide['image'], best = 0;
    for (const pic of Array.from(doc.getElementsByTagNameNS(P, 'pic'))) {
      const blip = pic.getElementsByTagNameNS(A, 'blip')[0];
      const target = rels.get(blip?.getAttributeNS(R, 'embed') ?? '')?.target;
      const ext = target?.split('.').pop()?.toLowerCase() ?? '';
      if (!target || !files[target] || !MIME[ext]) continue;
      const e = pic.getElementsByTagNameNS(A, 'ext')[0];
      const area = Number(e?.getAttribute('cx') ?? 1) * Number(e?.getAttribute('cy') ?? 1);
      if (area > best) { best = area; image = { bytes: files[target], type: MIME[ext] }; }
    }

    return { n: i + 1, title, body, notes: notes.trim(), image, hidden: doc.documentElement.getAttribute('show') === '0' };
  });

  // The deck's title: from the file's properties, or the first slide's title.
  let title = '';
  if (files['docProps/core.xml']) {
    title = clean(xml('docProps/core.xml').getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'title')[0]?.textContent ?? '');
  }
  if (!title || /^(powerpoint presentation|presentation\d*)$/i.test(title)) title = slides.find(s => s.title)?.title ?? '';
  return { title: title.slice(0, 80), slides };
}

// ---------- slides that are already questions ----------

// Marks people use for the right answer: a tick or star in front, or "(correct)" / "✓" after.
const MARK_BEFORE = /^\s*(?:[✓✔☑✅*]|\[x\]|\(x\))\s*/i;
const MARK_AFTER = /\s*(?:[✓✔☑✅]|\*|\((?:correct|right|answer)\)|-\s*correct)\s*$/i;
// "A) Paris", "1. Paris", "• Paris", "- Paris".
const LABEL = /^\s*(?:[A-Da-d]|[1-4])\s*[).:\-]\s+|^\s*[•▪◦●○■□➢►\-–]\s*/;
// "Answer: B", "Correct answer – Paris", "Ans: 2".
const ANSWER_LINE = /^\s*(?:correct\s+answer|answer|ans|solution|key)\s*[:\-–=]\s*(.+)$/i;
const TIME = /\b(\d{1,3})\s*(?:s|sec|secs|seconds)\b/i;

export interface SlideImport { questions: (Question & { slide: number })[]; images: Map<number, Slide['image']>; skipped: string[] }

/** Whether a slide looks like a question: a title ending in "?" (or starting "Q1", "Question 3") with 2–4 short answers. */
function looksLikeQuestion(s: Slide) {
  const q = s.title.replace(/^\s*(?:q(?:uestion)?\s*\d+\s*[:.)\-–]?\s*)/i, '');
  const options = s.body.filter(p => !ANSWER_LINE.test(p.text));
  return (/\?\s*$/.test(q) || /^\s*q(?:uestion)?\s*\d+\b/i.test(s.title)) && options.length >= 2 && options.length <= 6 && options.every(p => p.text.length <= 120);
}

/** Turns slides that are written as quiz questions into questions. Other slides are left for the AI. */
export function slidesToQuestions(deck: Deck): SlideImport & { quizSlides: number } {
  const questions: SlideImport['questions'] = [], skipped: string[] = [], images = new Map<number, Slide['image']>();
  const candidates = deck.slides.filter(s => !s.hidden && looksLikeQuestion(s));

  for (const s of candidates) {
    const q = s.title.replace(/^\s*(?:q(?:uestion)?\s*\d+\s*[:.)\-–]?\s*)/i, '').trim();
    const answerLine = [...s.body.map(p => p.text), ...s.notes.split('\n')].map(t => t.match(ANSWER_LINE)?.[1]?.trim()).find(Boolean);
    const opts = s.body.filter(p => !ANSWER_LINE.test(p.text)).map(p => {
      const marked = MARK_BEFORE.test(p.text) || MARK_AFTER.test(p.text);
      const label = p.text.match(/^\s*([A-Da-d1-4])\s*[).:\-]\s+/)?.[1]?.toUpperCase();
      const text = p.text.replace(MARK_BEFORE, '').replace(MARK_AFTER, '').replace(LABEL, '').trim();
      return { text, marked, label, bold: p.bold, struck: p.struck };
    }).filter(o => o.text);

    if (opts.length < 2) { skipped.push(`Slide ${s.n}: needs at least 2 answers`); continue; }
    if (opts.length > 4) { skipped.push(`Slide ${s.n}: has more than 4 answers`); continue; }
    if (new Set(opts.map(o => o.text.toLowerCase())).size !== opts.length) { skipped.push(`Slide ${s.n}: two answers are the same`); continue; }

    // The right answer: a mark, else an "Answer:" line (a letter, number or the answer's text), else the one bold answer.
    let correct = opts.findIndex(o => o.marked);
    if (correct < 0 && answerLine) {
      const a = answerLine.replace(/[.)\s]+$/, '');
      const letter = /^[A-Da-d]$/.test(a) ? a.toUpperCase().charCodeAt(0) - 65 : /^[1-4]$/.test(a) ? Number(a) - 1 : -1;
      correct = letter >= 0 && letter < opts.length ? letter
        : opts.findIndex(o => o.text.toLowerCase() === a.toLowerCase() || (o.label && o.label === a.toUpperCase()));
      if (correct < 0) correct = opts.findIndex(o => a.toLowerCase().includes(o.text.toLowerCase()));
    }
    if (correct < 0 && opts.filter(o => o.bold).length === 1) correct = opts.findIndex(o => o.bold);
    if (correct < 0 && opts.filter(o => !o.struck).length === 1) correct = opts.findIndex(o => !o.struck);
    if (correct < 0) { skipped.push(`Slide ${s.n}: no correct answer marked`); continue; }

    const t = (s.notes.match(TIME) ?? s.body.map(p => p.text.match(TIME)).find(Boolean))?.[1];
    questions.push({ slide: s.n, q: q.slice(0, 200), answers: opts.map(o => o.text.slice(0, 80)), correct, time: t ? snapTime(t) : 20 });
    if (s.image) images.set(s.n, s.image);
  }
  return { questions, images, skipped, quizSlides: candidates.length };
}

// ---------- any other deck: its text, for the AI ----------

export const MAX_SOURCE = 30000;

/** The deck's words as plain text, slide by slide, with speaker notes. Clipped to what the AI is sent. */
export function deckText(deck: Deck) {
  const out = deck.slides.filter(s => !s.hidden).map(s => {
    const lines = [s.title && `# ${s.title}`, ...s.body.map(p => `- ${p.text}`), s.notes && `Notes: ${s.notes.replace(/\n+/g, ' ')}`].filter(Boolean);
    return lines.length ? `Slide ${s.n}\n${lines.join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
  return out.length > MAX_SOURCE ? out.slice(0, MAX_SOURCE) : out;
}
