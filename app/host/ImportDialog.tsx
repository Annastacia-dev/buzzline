'use client';
import { useEffect, useRef, useState } from 'react';
import { readXlsxRows, rowsToQuestions } from '@/lib/spreadsheet';
import { deckText, readPptx, slidesToQuestions, type Deck } from '@/lib/slides';
import { shrinkImage } from '@/lib/images';
import { downloadTemplate } from '@/lib/template';
import type { Question, Quiz } from '@/lib/types';

type Step = { label: string; state: 'wait' | 'run' | 'ok' | 'fail' };
/** A deck with no question slides, waiting for the host to choose how Claude should write the quiz. */
type SlideDeck = { title: string; text: string; slides: number };
type Phase =
  | { kind: 'pick' }
  | { kind: 'work'; file: string; steps: Step[] }
  | { kind: 'slides'; file: string; deck: SlideDeck; note?: string }
  | { kind: 'done'; file: string; steps: Step[]; quiz: Quiz; skipped: string[]; ai?: boolean }
  | { kind: 'fail'; file: string; steps: Step[]; error: string; skipped: string[]; deck?: SlideDeck };

const MAX_BYTES = 5 * 1024 * 1024;
// PowerPoint files are mostly pictures, so they may be bigger.
const MAX_PPTX_BYTES = 60 * 1024 * 1024;
const ACCEPT = [
  '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.json', 'application/json',
].join(',');
// Parsing takes milliseconds; a short pause per step lets people see what was checked.
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

/** "fashion_brands_15_kahoot_import.xlsx" → "Fashion brands": drop the extension, Kahoot/import words and a trailing question count. */
function titleFrom(name: string) {
  const t = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\b(kahoot|import|v\d+|final|draft)\b/gi, ' ').replace(/\s+/g, ' ').trim().replace(/\s+\d+$/, '');
  return t ? t[0].toUpperCase() + t.slice(1) : 'Imported quiz';
}

/** Uploads a slide's picture as a question image. Returns undefined if it can't be used (the question keeps no picture). */
async function uploadPicture(img: { bytes: Uint8Array; type: string }): Promise<string | undefined> {
  try {
    const body = new FormData();
    body.append('file', await shrinkImage(new File([img.bytes as BlobPart], 'slide', { type: img.type })), 'image');
    const res = await fetch('/api/image', { method: 'POST', body });
    return res.ok ? (await res.json()).url : undefined;
  } catch { return undefined; }
}

/**
 * "Import": pick or drop a Kahoot-format .xlsx, a PowerPoint .pptx (or an older Buzzline .json), watch each step run,
 * then see what was added and what was skipped, or why the file didn't work. A deck that isn't written as questions
 * can be turned into a quiz by Claude, from the slides' text and speaker notes.
 */
export default function ImportDialog({ onImport, onRestore, onClose }: {
  onImport: (q: Quiz) => void; onRestore: (list: unknown[]) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' });
  const [drag, setDrag] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    alive.current = true;
    return () => { alive.current = false; d.close(); };
  }, []);

  const busy = phase.kind === 'work';
  const close = () => { if (!busy) onClose(); };

  /** Runs a list of steps, ticking each off as `next` is called. Returns the helpers. */
  function stepper(file: string, labels: string[]) {
    let steps: Step[] = labels.map((label, i) => ({ label, state: i ? 'wait' : 'run' }));
    let at = 0;
    const show = (s: Step[]) => { steps = s; if (alive.current) setPhase({ kind: 'work', file, steps: s }); };
    show(steps);
    return {
      steps: () => steps,
      at: () => at,
      relabel: (label: string) => show(steps.map((s, i) => (i === at ? { ...s, label } : s))),
      /** Ticks off the current step and starts the next, relabelling it, or adding one with `insert`. */
      next: async (label?: string, insert = false) => {
        await pause(380);
        const list: Step[] = insert && label ? [...steps.slice(0, at + 1), { label, state: 'wait' }, ...steps.slice(at + 1)] : steps;
        show(list.map((s, i) => (i === at ? { ...s, state: 'ok' } : i === at + 1 ? { ...s, label: label ?? s.label, state: 'run' } : s)));
        at++;
      },
    };
  }

  async function finish(file: string, st: ReturnType<typeof stepper>, quiz: Quiz, skipped: string[], ai?: boolean) {
    onImport(quiz);
    await pause(300);
    const final = st.steps().map(s => ({ ...s, state: 'ok' as const }));
    if (alive.current) setPhase({ kind: 'done', file, steps: final, quiz, skipped, ai });
  }

  function failed(file: string, st: ReturnType<typeof stepper>, e: unknown, deck?: SlideDeck) {
    const steps = st.steps().map((s, i) => (i === st.at() ? { ...s, state: 'fail' as const } : s));
    const error = (e as Error).message || 'Something went wrong reading that file.';
    if (alive.current) setPhase({ kind: 'fail', file, steps, error, skipped: (e as { skipped?: string[] }).skipped ?? [], deck });
  }

  async function run(f: File) {
    if (/\.pptx$/i.test(f.name)) return runSlides(f);
    const json = /\.json$/i.test(f.name);
    const st = stepper(f.name, [`Reading ${f.name}`, json ? 'Checking the quiz file' : 'Finding the header row', 'Checking each question', 'Adding the quiz']);

    try {
      if (/\.(ppt|key|odp)$/i.test(f.name)) throw new Error('Save the presentation as a PowerPoint .pptx first (File → Save as, or Download → .pptx in Google Slides or Keynote).');
      if (f.size > MAX_BYTES) throw new Error('That file is too big (5 MB max).');
      if (!/\.(xlsx|json)$/i.test(f.name)) throw new Error('Pick a Kahoot-style .xlsx spreadsheet or a PowerPoint .pptx. Older .xls and .csv files need saving as .xlsx first.');
      let quiz: Quiz, skipped: string[] = [];

      if (json) {
        const text = await f.text();
        await st.next();
        let q: { title?: string; questions?: unknown; quizzes?: unknown[] } | unknown[];
        try { q = JSON.parse(text); } catch { throw new Error('That .json file isn’t a Buzzline quiz or backup.'); }
        if (Array.isArray(q) || Array.isArray((q as { quizzes?: unknown[] }).quizzes)) {
          // A backup holds many quizzes: hand it to the studio's restore, which reports for itself.
          onRestore(Array.isArray(q) ? q : (q as { quizzes: unknown[] }).quizzes);
          onClose();
          return;
        }
        if (!Array.isArray((q as Quiz).questions) || !(q as Quiz).questions.length) throw new Error('That .json file has no questions.');
        await st.next(`Checking ${(q as Quiz).questions.length} questions`);
        quiz = { title: (q as Quiz).title || titleFrom(f.name), questions: (q as Quiz).questions };
      } else {
        const bytes = new Uint8Array(await f.arrayBuffer());
        let rows: string[][];
        try { rows = readXlsxRows(bytes); } catch { throw new Error('That file couldn’t be opened as a spreadsheet. Is it a real .xlsx?'); }
        await st.next();
        const filled = rows.filter(r => r.some(c => c)).length;
        const res = rowsToQuestions(rows); // throws when there is no header row
        await st.next(`Checking ${Math.max(filled - 1, 0)} row${filled === 2 ? '' : 's'}`);
        skipped = res.skipped;
        if (!res.questions.length) {
          throw Object.assign(new Error(skipped.length ? 'None of the rows could be used as a question.' : 'The spreadsheet has no questions under the header row.'), { skipped });
        }
        quiz = { title: titleFrom(f.name), questions: res.questions };
      }

      await st.next();
      await finish(f.name, st, quiz, skipped);
    } catch (e) {
      failed(f.name, st, e);
    }
  }

  /** A PowerPoint deck: question slides become questions; otherwise Claude can write a quiz from what the slides say. */
  async function runSlides(f: File) {
    const st = stepper(f.name, [`Reading ${f.name}`, 'Looking for question slides', 'Checking each question', 'Adding the quiz']);
    let sd: SlideDeck | undefined;
    try {
      if (f.size > MAX_PPTX_BYTES) throw new Error('That presentation is too big (60 MB max). Try removing videos, or saving a copy with compressed pictures.');
      let deck: Deck;
      try { deck = readPptx(new Uint8Array(await f.arrayBuffer())); } catch (e) { throw new Error((e as Error).message); }
      const visible = deck.slides.filter(s => !s.hidden);
      if (!visible.length) throw new Error('That presentation has no slides.');
      const text = deckText(deck);
      sd = text.length >= 40 ? { title: deck.title || titleFrom(f.name), text, slides: visible.length } : undefined;
      await st.next(`Looking through ${visible.length} slide${visible.length === 1 ? '' : 's'}`);

      const res = slidesToQuestions(deck);
      // An ordinary deck (a lesson, a talk), where at most a heading or two ends in "?" but no answer is marked:
      // offer to have Claude write the quiz from it.
      if (!res.questions.length && sd) {
        await pause(380);
        const one = res.quizSlides === 1;
        const note = res.quizSlides
          ? `${res.quizSlides} slide${one ? ' looks' : 's look'} like ${one ? 'a question' : 'questions'} but ${one ? 'has' : 'have'} no right answer marked. To use ${one ? 'it' : 'them'} as written, mark the answer with a ✓, in bold, or with an “Answer: B” line.`
          : undefined;
        if (alive.current) setPhase({ kind: 'slides', file: f.name, deck: sd, note });
        return;
      }
      if (!res.quizSlides) throw new Error('There’s no text on those slides to make questions from. Slides that are only pictures can’t be read.');
      await st.next(`Checking ${res.quizSlides} question slide${res.quizSlides === 1 ? '' : 's'}`);
      if (!res.questions.length) throw Object.assign(new Error('None of the question slides could be used.'), { skipped: res.skipped });

      // Pictures on question slides go with their questions.
      const withPics = res.questions.filter(q => res.images.has(q.slide));
      const questions: Question[] = res.questions.map(({ slide: _slide, ...q }) => q);
      if (withPics.length) {
        await st.next(`Adding ${withPics.length} picture${withPics.length === 1 ? '' : 's'} from the slides`, true);
        const urls = await Promise.all(res.questions.map(q => (res.images.has(q.slide) ? uploadPicture(res.images.get(q.slide)!) : undefined)));
        urls.forEach((url, i) => { if (url) questions[i].image = url; });
        const missed = withPics.length - urls.filter(Boolean).length;
        if (missed) res.skipped.push(`${missed} picture${missed === 1 ? '' : 's'} couldn’t be added (unsupported or not suitable for all ages)`);
      }
      await st.next();
      await finish(f.name, st, { title: deck.title || titleFrom(f.name), questions }, res.skipped);
    } catch (e) {
      failed(f.name, st, e, sd);
    }
  }

  /** Has Claude write the quiz from a deck's text. */
  async function writeWithAi(file: string, deck: SlideDeck, opts: { count: number; time: number; difficulty: string; kinds: string[] }) {
    const st = stepper(file, [`Reading ${deck.slides} slides`, `Claude is writing ${opts.count} questions`, 'Adding the quiz']);
    try {
      await st.next();
      const r = await fetch('/api/generate', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ topic: deck.title.slice(0, 200), source: deck.text, ...opts }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Claude couldn’t write that quiz. Try again.');
      await st.next();
      await finish(file, st, { title: deck.title || (d as Quiz).title, questions: (d as Quiz).questions }, [], true);
    } catch (e) {
      failed(file, st, e, deck);
    }
  }

  function pick(f: File | undefined) { if (f && !busy) run(f); }

  const n = phase.kind === 'done' ? phase.quiz.questions.length : 0;
  const title =
    phase.kind === 'done' ? (phase.skipped.length ? 'Imported, with a few skipped' : 'Quiz imported')
      : phase.kind === 'fail' ? 'Couldn’t import that file'
        : phase.kind === 'slides' ? 'Make a quiz from these slides'
          : phase.kind === 'work' ? 'Importing…' : '⇪ Import a quiz';

  return (
    <dialog ref={ref} className="alert-dialog import-dialog" aria-labelledby="import-title"
      onCancel={e => { e.preventDefault(); close(); }}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="alert-body" aria-busy={busy}>
        {(phase.kind === 'done' || phase.kind === 'fail') && (
          <div className={`import-badge ${phase.kind === 'done' ? 'ok' : 'bad'}`} aria-hidden>{phase.kind === 'done' ? '✓' : '✕'}</div>
        )}
        <h2 id="import-title">{title}</h2>

        {phase.kind === 'pick' && (
          <>
            <p>Turn a spreadsheet or a presentation into a quiz.</p>
            <ul className="import-kinds">
              <li><b>Spreadsheet (.xlsx)</b>: Kahoot-style, one question per row with Question, Answer 1–4, Time limit and Correct answer columns.</li>
              <li><b>PowerPoint (.pptx)</b>: question slides become questions; any other deck, like a lesson or a talk, Claude turns into a quiz.</li>
            </ul>
            <button type="button" className={`import-drop ${drag ? 'over' : ''}`}
              onClick={() => input.current?.click()}
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}>
              <span className="import-icon" aria-hidden>📄</span>
              <b>Choose a file</b>
              <span className="muted">or drop it here · .xlsx or .pptx</span>
            </button>
            <input ref={input} type="file" hidden accept={ACCEPT}
              onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            <p className="import-hint">No spreadsheet yet? <button type="button" className="linkbtn" onClick={downloadTemplate}>Download the template</button>.
              {' '}In slides, write the question as the title, 2–4 answers below it, and mark the right one with a ✓, in <b>bold</b>, or with an “Answer: B” line.</p>
          </>
        )}

        {phase.kind === 'slides' && (
          <AiOptions deck={phase.deck} note={phase.note} onCancel={() => setPhase({ kind: 'pick' })}
            onGo={opts => writeWithAi(phase.file, phase.deck, opts)} />
        )}

        {phase.kind !== 'pick' && phase.kind !== 'slides' && (
          <ol className="import-steps" aria-live="polite">
            {phase.steps.map((s, i) => (
              <li key={i} className={s.state}>
                <span className="import-mark" aria-hidden>{s.state === 'ok' ? '✓' : s.state === 'fail' ? '✕' : s.state === 'run' ? '' : '•'}</span>
                <span>{s.label}</span>
                <span className="sr-only">{s.state === 'ok' ? ' done' : s.state === 'fail' ? ' failed' : s.state === 'run' ? ' in progress' : ''}</span>
              </li>
            ))}
          </ol>
        )}

        {phase.kind === 'done' && (
          <div className="import-result" role="status">
            <p><b>{phase.quiz.title}</b> is ready with {n} question{n === 1 ? '' : 's'}{phase.ai ? ', written by Claude from your slides. Check them over before you play' : ''}. It’s saved in this browser and open in the studio.</p>
            <ul className="import-preview">
              {phase.quiz.questions.slice(0, 4).map((q, i) => <li key={i}><span>{i + 1}</span>{q.q || 'Untitled question'}</li>)}
              {n > 4 && <li className="more">…and {n - 4} more</li>}
            </ul>
            {phase.skipped.length > 0 && <Skipped rows={phase.skipped} />}
          </div>
        )}

        {phase.kind === 'fail' && (
          <div className="import-result" role="alert">
            <p className="import-error">{phase.error}</p>
            {phase.skipped.length > 0 && <Skipped rows={phase.skipped} open />}
            {phase.deck
              ? <p className="import-hint">You can also have Claude write a quiz from what the slides say.</p>
              : /\.pptx$/i.test(phase.file)
                ? <p className="import-hint">For question slides, put the question in the title, 2–4 answers below it, and mark the right one with a ✓, in bold, or with an “Answer: B” line.</p>
                : <p className="import-hint">Check the file has a header row with Question, Answer 1 and Answer 2, or start from the <button type="button" className="linkbtn" onClick={downloadTemplate}>template</button>.</p>}
          </div>
        )}

        <div className="alert-actions">
          {phase.kind === 'pick' && <button type="button" className="btn light" onClick={close}>Cancel</button>}
          {phase.kind === 'work' && <button type="button" className="btn" disabled>Importing…</button>}
          {phase.kind === 'done' && <>
            <button type="button" className="btn light" onClick={() => setPhase({ kind: 'pick' })}>Import another</button>
            <button type="button" className="btn" onClick={close} autoFocus>Open the quiz</button>
          </>}
          {phase.kind === 'fail' && <>
            <button type="button" className="btn light" onClick={close}>Close</button>
            {phase.deck
              ? <button type="button" className="btn" autoFocus onClick={() => setPhase({ kind: 'slides', file: phase.file, deck: phase.deck! })}>✨ Write questions with AI</button>
              : <button type="button" className="btn" onClick={() => setPhase({ kind: 'pick' })} autoFocus>Try another file</button>}
          </>}
        </div>
      </div>
    </dialog>
  );
}

const COUNTS = [5, 10, 15, 20];
const SECS = [10, 20, 30, 45, 60];
const LEVELS = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['mixed', 'Mixed']] as const;
const KINDS = [['choice', 'Multiple choice'], ['truefalse', 'True or false'], ['type', 'Type answer'], ['order', 'Put in order']] as const;

/** How many questions Claude should write from the slides, how long each, how hard, and which types. */
function AiOptions({ deck, note, onGo, onCancel }: {
  deck: SlideDeck; note?: string; onCancel: () => void;
  onGo: (o: { count: number; time: number; difficulty: string; kinds: string[] }) => void;
}) {
  const [count, setCount] = useState(Math.min(20, Math.max(5, Math.round(deck.slides / 5) * 5)) || 10);
  const [time, setTime] = useState(20);
  const [difficulty, setDifficulty] = useState('mixed');
  const [kinds, setKinds] = useState<string[]>(['choice', 'truefalse']);
  const toggle = (k: string) => setKinds(ks => (ks.includes(k) ? ks.filter(x => x !== k) : [...ks, k]));
  return (
    <form className="import-ai" onSubmit={e => { e.preventDefault(); if (kinds.length) onGo({ count, time, difficulty, kinds }); }}>
      <p>
        <b>{deck.title}</b> has {deck.slides} slide{deck.slides === 1 ? '' : 's'} of text{note ? '' : ' and none set up as questions'}.
        Claude can read them, speaker notes included, and write a quiz about what they cover. You can edit everything afterwards.
      </p>
      {note && <p className="import-hint">{note}</p>}
      <div className="import-ai-grid">
        <label>Questions
          <select className="field" value={count} onChange={e => setCount(Number(e.target.value))}>{COUNTS.map(c => <option key={c} value={c}>{c}</option>)}</select>
        </label>
        <label>Time each
          <select className="field" value={time} onChange={e => setTime(Number(e.target.value))}>{SECS.map(s => <option key={s} value={s}>{s} seconds</option>)}</select>
        </label>
        <label>Difficulty
          <select className="field" value={difficulty} onChange={e => setDifficulty(e.target.value)}>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
      </div>
      <fieldset className="import-ai-kinds">
        <legend>Question types</legend>
        {KINDS.map(([v, l]) => (
          <label key={v}><input type="checkbox" checked={kinds.includes(v)} onChange={() => toggle(v)} /> {l}</label>
        ))}
      </fieldset>
      <div className="alert-actions">
        <button type="button" className="btn light" onClick={onCancel}>Back</button>
        <button type="submit" className="btn" disabled={!kinds.length}>✨ Write the quiz</button>
      </div>
    </form>
  );
}

/** The rows or slides that couldn't become questions, with the reason for each. */
function Skipped({ rows, open }: { rows: string[]; open?: boolean }) {
  return (
    <details className="import-skipped" open={open}>
      <summary>{rows.length} {rows.length === 1 ? 'item was' : 'items were'} skipped</summary>
      <ul>{rows.slice(0, 20).map(s => <li key={s}>{s}</li>)}{rows.length > 20 && <li>…and {rows.length - 20} more</li>}</ul>
    </details>
  );
}
