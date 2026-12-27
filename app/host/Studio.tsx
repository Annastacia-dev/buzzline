'use client';
import { useEffect, useRef, useState } from 'react';
import { blankQuestion, sampleQuiz } from '@/lib/sample';
import type { Quiz, Question } from '@/lib/types';
import { useAlertDialog } from '@/lib/dialog';
import GenerateDialog from './GenerateDialog';
import { TIMES } from '@/lib/spreadsheet';
import ImportDialog from './ImportDialog';
import MoreMenu from './MoreMenu';
import { Tour, TOUR_KEY } from './Tour';
import { QuizSelect } from '@/lib/select';
import { api, beacon, Shape } from '@/lib/client';
import { shrinkImage } from '@/lib/images';
import { GridReveal, clearedAt } from '@/lib/reveal';
import { Doodle } from '@/lib/doodles';
import { themeOf, DEFAULT_THEME, type ThemeId } from '@/lib/themes';
import { KINDS, kindOf, orderShown } from '@/lib/kinds';
import { validTeams } from '@/lib/teams';
import type { QuestionKind } from '@/lib/types';
import { mergeLibraries, newSyncSecret, validSyncSecret, type Library, type Tombstone } from '@/lib/sync';
import { QUIZZES_KEY, hostedLabel, timesHosted, unionPlays } from '@/lib/plays';
import SyncDialog from './SyncDialog';
import { StylePicker, TeamSwitch } from './StylePicker';
import { SeasonalEffect, effectsOf, type EffectId, type FallId } from '@/lib/effects';
import { OPEN_KEY, FOLDERS_KEY, FOLDER_MAX, cleanFolder, folderNames, sameFolder } from '@/lib/folders';

const KEY = QUIZZES_KEY;
const THEME_KEY = 'bz.theme';
const TEAMS_KEY = 'bz.teams';
const EFFECT_KEY = 'bz.effect';
const FALL_KEY = 'bz.fall';
const SYNC_KEY = 'bz.sync';
const DELETED_KEY = 'bz.deleted';
/** A short fingerprint of a library: which quizzes, at which versions, hosted how often. Same fingerprint, nothing to sync. */
const fingerprint = (l: Library) => l.quizzes.map(q => `${q.id}:${q.updated ?? 0}:${timesHosted(q)}`).join(',') + '|' + l.deleted.length;
const ORD = ['1st', '2nd', '3rd', '4th'];

/** Changes a question to another kind, keeping what still makes sense. */
function setKind(x: Question, kind: QuestionKind) {
  const filled = x.answers.filter(a => a.trim());
  if (kind === 'type') x.answers = [x.answers[x.correct]?.trim() || filled[0] || ''];
  else if (kind === 'order') x.answers = filled.length >= 2 ? filled.slice(0, 4) : ['', '', ''];
  else if (x.answers.length < 2) x.answers = [...x.answers, '', '', ''].slice(0, 4);
  x.correct = 0;
  if (kind === 'choice') delete x.kind; else x.kind = kind;
}
const uid = () => Math.random().toString(36).slice(2, 10);
/** Tells the admin dashboard a quiz was added: how, its title and size, with no questions and nothing about who made it. */
const countQuiz = (q: Quiz, source: string) => beacon({ kind: 'quiz_created', source, quiz: q.id, title: q.title, questions: q.questions.length });
const NEW_FOLDER = '\u0000new';
/** A copy of a quiz filed in `folder` (none: taken out of its folder). */
const inFolder = (q: Quiz, folder?: string): Quiz => { const { folder: _, ...rest } = q; return folder ? { ...rest, folder } : rest; };
const readList = (key: string): string[] => {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; }
};

/** Quiz library + editor. Quizzes live in this browser's localStorage. */
export default function Studio({ onHost, error }: { onHost: (q: Quiz, teams?: number) => void; error: string }) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [dialog, ask, askText] = useAlertDialog();
  const [selId, setSelId] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [aiTopic, setAiTopic] = useState(''); // a topic the landing page sent along with ?ai=, or one typed in the sidebar
  const [startTopic, setStartTopic] = useState('');
  const writeAbout = (t: string) => { setAiTopic(t.trim().slice(0, 200)); setGenerating(true); };
  // Preview shows a quiz without giving away the answers; "Edit quiz" shows answers and every control.
  const [tab, setTab] = useState<'preview' | 'edit'>('preview');
  // The question shown in the main card; the rail on the left lists them all.
  const [cur, setCur] = useState(0);
  // Drag and drop in the rail: which question is being dragged and where it would land.
  const [drag, setDrag] = useState<{ from: number; at: number } | null>(null);
  const railRef = useRef<HTMLOListElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  // The theme is a studio-wide choice, remembered in this browser: switching quizzes keeps it, and hosting uses it.
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);
  useEffect(() => { setThemeState(themeOf(localStorage.getItem(THEME_KEY))); }, []);
  const setTheme = (t: ThemeId) => { setThemeState(t); localStorage.setItem(THEME_KEY, t); };
  // Seasonal effects over every screen, remembered in this browser like the theme: a decoration (lights,
  // fireworks) and something falling (snow, leaves…), which can be combined.
  const [effect, setEffectState] = useState<EffectId>('none');
  const [fall, setFallState] = useState<FallId>('none');
  useEffect(() => {
    const saved = effectsOf({ effect: localStorage.getItem(EFFECT_KEY), fall: localStorage.getItem(FALL_KEY) });
    setEffectState(saved.effect); setFallState(saved.fall);
  }, []);
  const setEffect = (e: EffectId) => { setEffectState(e); localStorage.setItem(EFFECT_KEY, e); };
  const setFall = (f: FallId) => { setFallState(f); localStorage.setItem(FALL_KEY, f); };
  // Solo or team mode (2–4 teams), remembered in this browser like the theme.
  const [teams, setTeamsState] = useState(0);
  useEffect(() => { setTeamsState(validTeams(Number(localStorage.getItem(TEAMS_KEY)))); }, []);
  const setTeams = (n: number) => { setTeamsState(n); localStorage.setItem(TEAMS_KEY, String(n)); };

  // ---------- sync links ----------
  const [syncSecret, setSyncSecret] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState('');
  const [syncOpen, setSyncOpen] = useState(false);
  // The tour: once, for someone opening the studio for the first time (nothing saved yet), and not over a link that
  // opens something straight away (?ai, ?quiz, ?pack…). "Take the tour" shows it again.
  const [touring, setTouring] = useState(false);
  useEffect(() => {
    try {
      if (!localStorage.getItem(TOUR_KEY) && !localStorage.getItem('bz.quizzes') && !location.search) setTouring(true);
    } catch {}
  }, []);
  const deleted = useRef<Tombstone[]>([]);
  const synced = useRef(''); // fingerprint of the last library the server confirmed

  useEffect(() => {
    let list: Quiz[] = [];
    try { list = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch {}
    try { deleted.current = JSON.parse(localStorage.getItem(DELETED_KEY) || '[]'); } catch {}
    // /host?sync=<secret> (a sync link): this browser joins that library.
    const fromLink = new URLSearchParams(location.search).get('sync');
    const secret = validSyncSecret(fromLink) ? fromLink : localStorage.getItem(SYNC_KEY);
    if (validSyncSecret(secret)) {
      localStorage.setItem(SYNC_KEY, secret);
      setSyncSecret(secret);
      if (fromLink) {
        history.replaceState(null, '', location.pathname);
        ask({ title: 'Sync is on', message: 'This browser now shares its quizzes with your other devices. Changes on any of them show up everywhere.', confirm: 'OK', cancel: null });
      }
    }
    if (!list.length) list = [sampleQuiz()];
    setQuizzes(list);
    setSelId(list[0].id!);
    openSharedLink(list);
    openPack(list);
    // /host?ai (the landing page's topic box) opens Generate with AI straight away, with ?ai=<topic> filled in.
    const ai = new URLSearchParams(location.search).get('ai');
    if (ai !== null) {
      setAiTopic(ai.slice(0, 200));
      setGenerating(true);
      history.replaceState(null, '', location.pathname);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Changes the library from its latest state (safe after an await) and saves it. Quizzes that changed get a new
   * `updated` time and removed ones a tombstone, so sync can tell which copy is newest.
   */
  const commit = (fn: (list: Quiz[]) => Quiz[]) => setQuizzes(prev => {
    const now = Date.now();
    const before = new Map(prev.map(q => [q.id, q]));
    const next = fn(prev).map(q => (before.get(q.id) === q ? q : { ...q, updated: now }));
    const kept = new Set(next.map(q => q.id));
    const removed = prev.filter(q => !kept.has(q.id)).map(q => ({ id: q.id!, at: now }));
    if (removed.length) {
      deleted.current = mergeLibraries({ quizzes: [], deleted: deleted.current }, { quizzes: [], deleted: removed }).deleted;
      localStorage.setItem(DELETED_KEY, JSON.stringify(deleted.current));
    }
    localStorage.setItem(KEY, JSON.stringify(next));
    return next;
  });

  /** Takes in a library from the server, keeping anything newer made here meanwhile. */
  const absorb = (lib: Library) => setQuizzes(prev => {
    const merged = mergeLibraries({ quizzes: prev, deleted: deleted.current }, lib);
    deleted.current = merged.deleted;
    localStorage.setItem(DELETED_KEY, JSON.stringify(merged.deleted));
    localStorage.setItem(KEY, JSON.stringify(merged.quizzes));
    synced.current = fingerprint(lib);
    if (!merged.quizzes.length) return prev;
    setSelId(id => (merged.quizzes.some(q => q.id === id) ? id : merged.quizzes[0].id!));
    return merged.quizzes;
  });

  // Send changes a moment after they're made, and take in the merged library the server sends back.
  useEffect(() => {
    if (!syncSecret || !quizzes.length) return;
    const local: Library = { quizzes, deleted: deleted.current };
    if (fingerprint(local) === synced.current) return;
    const t = setTimeout(async () => {
      setSyncStatus('Saving…');
      try {
        const merged = await api<Library>('/api/sync', { secret: syncSecret, library: local });
        absorb(merged);
        setSyncStatus('All changes synced');
      } catch (e) { setSyncStatus(`Not synced: ${(e as Error).message}`); }
    }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizzes, syncSecret]);

  // Pick up changes from other devices when the studio opens and whenever this tab comes back into view.
  useEffect(() => {
    if (!syncSecret) return;
    const pull = () => api<Library>('/api/sync', { secret: syncSecret }).then(absorb).catch(() => {});
    pull();
    const onVisible = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncSecret]);

  async function enableSync() {
    const secret = newSyncSecret();
    setSyncStatus('Saving…');
    try {
      const merged = await api<Library>('/api/sync', { secret, library: { quizzes, deleted: deleted.current } });
      localStorage.setItem(SYNC_KEY, secret);
      absorb(merged);
      setSyncSecret(secret);
      setSyncStatus('All changes synced');
    } catch (e) { setSyncStatus(''); ask({ title: "Couldn't turn on sync", message: (e as Error).message, confirm: 'OK', cancel: null }); }
  }

  async function disableSync() {
    const ok = await ask({ title: 'Stop syncing this browser?', message: 'Your quizzes stay here, and on your other devices, but changes will no longer be shared. You can open your sync link again any time to rejoin.', confirm: 'Stop syncing', cancel: 'Keep syncing' });
    if (!ok) return;
    localStorage.removeItem(SYNC_KEY);
    setSyncSecret(null); setSyncStatus(''); setSyncOpen(false);
  }
  const save = (list: Quiz[]) => commit(() => list);
  const quiz = quizzes.find(q => q.id === selId);
  const update = (fn: (q: Quiz) => Quiz) => save(quizzes.map(q => (q.id === selId ? fn(structuredClone(q)) : q)));
  const setQ = (i: number, fn: (q: Question) => void) => update(z => { fn(z.questions[i]); return z; });

  /** Adds a quiz and opens it. `source` is counted (anonymously) on the admin dashboard. */
  function addQuiz(q: Quiz | undefined, source: 'blank' | 'ai' | 'import' | 'sample') {
    const nq = { ...(q ?? { title: 'New quiz', questions: [blankQuestion()] }), id: uid() };
    countQuiz(nq, source);
    save([nq, ...quizzes]);
    setSelId(nq.id);
    setCur(0);
    setTab(q ? 'preview' : 'edit'); // a blank quiz opens ready to write
  }

  // ---------- folders ----------
  const [emptyFolders, setEmptyFolders] = useState<string[]>([]);
  // Folders start folded shut; this lists the ones opened in this browser.
  const [opened, setOpenedState] = useState<string[]>([]);
  const [dragQuiz, setDragQuiz] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null); // folder being dragged over ('' = out of folders)
  useEffect(() => { setEmptyFolders(readList(FOLDERS_KEY)); setOpenedState(readList(OPEN_KEY)); }, []);
  const folders = folderNames(quizzes, emptyFolders);
  const setEmpty = (list: string[]) => { const u = [...new Set(list)]; setEmptyFolders(u); localStorage.setItem(FOLDERS_KEY, JSON.stringify(u)); };
  const setOpened = (list: string[]) => { const u = [...new Set(list)]; setOpenedState(u); localStorage.setItem(OPEN_KEY, JSON.stringify(u)); };
  const openFolder = (f: string) => { if (!opened.includes(f)) setOpened([...opened, f]); };

  /** Files a quiz in a folder (none: takes it out). A folder left empty stays, so it doesn't vanish under you. */
  function moveQuiz(id: string, folder?: string) {
    const q = quizzes.find(x => x.id === id);
    if (!q || q.folder === folder) return;
    if (q.folder && !quizzes.some(x => x.id !== id && x.folder === q.folder)) setEmpty([...emptyFolders, q.folder]);
    commit(l => l.map(x => (x.id === id ? inFolder(x, folder) : x)));
    if (folder) openFolder(folder);
  }

  /** Asks for a name and makes the folder (or finds the one already called that), optionally filing a quiz in it. */
  async function newFolder(moveId?: string) {
    const name = cleanFolder(await askText({
      title: 'New folder', message: moveId ? undefined : 'Drag quizzes onto it, or pick it from the 📁 menu above a quiz.',
      input: { label: 'Folder name', placeholder: 'e.g. Year 7 science', maxLength: FOLDER_MAX }, confirm: 'Create folder',
    }));
    if (!name) return;
    const f = sameFolder(folders, name) ?? name;
    if (!folders.includes(f)) setEmpty([...emptyFolders, f]);
    openFolder(f);
    if (moveId) moveQuiz(moveId, f);
  }

  /** Renames a folder on every quiz in it. Renaming to another folder's name puts the two together. */
  async function renameFolder(f: string) {
    const name = cleanFolder(await askText({ title: `Rename “${f}”`, input: { label: 'Folder name', value: f, maxLength: FOLDER_MAX }, confirm: 'Rename' }));
    if (!name || name === f) return;
    const to = sameFolder(folders.filter(x => x !== f), name) ?? name;
    commit(l => l.map(q => (q.folder === f ? { ...q, folder: to } : q)));
    setEmpty(emptyFolders.map(x => (x === f ? to : x)));
    setOpened([...opened.filter(x => x !== f), to]);
  }

  /** Removes a folder. Its quizzes are kept: they move out of the folder. */
  async function deleteFolder(f: string) {
    const n = quizzes.filter(q => q.folder === f).length;
    if (n && !await ask({
      title: `Delete the folder “${f}”?`,
      message: `The ${n === 1 ? 'quiz' : `${n} quizzes`} in it won’t be deleted: ${n === 1 ? 'it moves' : 'they move'} out of the folder.`,
      confirm: 'Delete folder',
    })) return;
    if (n) commit(l => l.map(q => (q.folder === f ? inFolder(q) : q)));
    setEmpty(emptyFolders.filter(x => x !== f));
    setOpened(opened.filter(x => x !== f));
  }

  /** Drop target props for a folder (or '' for "not in a folder"), taking a quiz dragged from the list. */
  const dropTarget = (f: string) => ({
    onDragOver: (e: React.DragEvent) => { if (!dragQuiz) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dropOn !== f) setDropOn(f); },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropOn(d => (d === f ? null : d)); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); if (dragQuiz) moveQuiz(dragQuiz, f || undefined); setDragQuiz(null); setDropOn(null); },
  });

  const quizRow = (q: Quiz) => (
    <button key={q.id} className={q.id === selId ? 'on' : ''} onClick={() => { setSelId(q.id!); setCur(0); setTab('preview'); }}
      draggable={folders.length > 0}
      onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', q.title); setDragQuiz(q.id!); }}
      onDragEnd={() => { setDragQuiz(null); setDropOn(null); }}>
      {q.title || 'Untitled'}<small>{q.questions.length} question{q.questions.length === 1 ? '' : 's'}{timesHosted(q) > 0 && ` · ${hostedLabel(q)}`}</small>
    </button>
  );

  // ---------- share links ----------
  const [sharing, setSharing] = useState(false);

  /** Saves a copy of this quiz on the server and copies a link that opens it in any browser's studio. */
  async function share() {
    if (!quiz || sharing) return;
    setSharing(true);
    try {
      const { id } = await api<{ id: string }>('/api/share', { quiz: { ...inFolder(quiz), theme, effect, fall } });
      const url = `${location.origin}/host?quiz=${id}`;
      const copied = await navigator.clipboard?.writeText(url).then(() => true, () => false);
      ask({
        title: copied ? 'Link copied' : 'Share link ready',
        message: `${url}\n\nAnyone with this link can open a copy of “${quiz.title}” in their own studio. Changes you make later aren't in the copy: share again to send them.`,
        confirm: 'Done', cancel: null,
      });
    } catch (e) {
      ask({ title: "Couldn't share this quiz", message: (e as Error).message, confirm: 'OK', cancel: null });
    } finally { setSharing(false); }
  }

  /** /host?quiz=<id>: add the shared quiz to this browser's library (once) and open it. */
  async function openSharedLink(list: Quiz[]) {
    const id = new URLSearchParams(location.search).get('quiz');
    if (!id) return;
    history.replaceState(null, '', location.pathname);
    const had = list.find(q => q.from === id);
    if (had) { setSelId(had.id!); setCur(0); setTab('preview'); return; }
    try {
      const shared = await fetch(`/api/share?id=${encodeURIComponent(id)}`).then(async r => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Something went wrong');
        return d as Quiz;
      });
      const nq: Quiz = { title: shared.title, questions: shared.questions, id: uid(), from: id };
      commit(l => [nq, ...l]);
      countQuiz(nq, 'shared');
      setSelId(nq.id!); setCur(0); setTab('preview');
      ask({ title: `Added “${nq.title}”`, message: 'This shared quiz is now in your quizzes, saved in this browser. Edit it, or host it as it is.', confirm: 'OK', cancel: null });
    } catch (e) {
      ask({ title: "Couldn't open that quiz link", message: (e as Error).message, confirm: 'OK', cancel: null });
    }
  }

  /** /host?pack=<slug> (a ready-made quiz page's "Host this quiz"): add that quiz (once) and open it. */
  async function openPack(list: Quiz[]) {
    const slug = new URLSearchParams(location.search).get('pack');
    if (!slug) return;
    history.replaceState(null, '', location.pathname);
    const from = `pack:${slug}`;
    const had = list.find(q => q.from === from);
    if (had) { setSelId(had.id!); setCur(0); setTab('preview'); return; }
    const { packBySlug } = await import('@/lib/packs');
    const pack = packBySlug(slug);
    if (!pack) { ask({ title: "Couldn't find that quiz", message: 'It may have been renamed. Pick another from the ready-made quizzes.', confirm: 'OK', cancel: null }); return; }
    const nq: Quiz = { title: pack.title, questions: structuredClone(pack.questions), id: uid(), from };
    commit(l => [nq, ...l]);
    countQuiz(nq, 'pack');
    setSelId(nq.id!); setCur(0); setTab('preview');
    if (pack.theme) setTheme(pack.theme);
    setEffect(pack.effect ?? 'none');
    setFall(pack.fall ?? 'none');
  }

  // ---------- challenge links ----------
  const [challenging, setChallenging] = useState(false);
  /** Makes a challenge link: anyone can play this quiz alone on their phone, any time, against a shared leaderboard. */
  async function challenge() {
    if (!quiz || challenging) return;
    setChallenging(true);
    try {
      const { id } = await api<{ id: string }>('/api/challenge', { action: 'create', quiz: { ...quiz, theme, effect, fall } });
      const url = `${location.origin}/c/${id}`;
      const copied = await navigator.clipboard?.writeText(url).then(() => true, () => false);
      ask({
        title: copied ? 'Challenge link copied' : 'Challenge link ready',
        message: `${url}\n\nAnyone with this link can play “${quiz.title}” on their own phone, whenever they like, and see how they rank against everyone else who played. Good for homework, remote friends or a group chat. The link works for 30 days.`,
        confirm: 'Done', cancel: null,
      });
    } catch (e) {
      ask({ title: "Couldn't make a challenge link", message: (e as Error).message, confirm: 'OK', cancel: null });
    } finally { setChallenging(false); }
  }

  // ---------- backup ----------
  /** Downloads every quiz in this browser as one file, which Import can restore anywhere. */
  function backup() {
    const data = JSON.stringify({ app: 'buzzline', version: 1, saved: new Date().toISOString(), quizzes }, null, 2);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = `buzzline-quizzes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Adds the quizzes from a backup file, skipping ones this browser already has. */
  function restore(list: unknown[]) {
    const have = new Set(quizzes.map(q => q.id));
    const add = list.filter((q): q is Quiz => !!q && typeof q === 'object' && Array.isArray((q as Quiz).questions) && (q as Quiz).questions.length > 0)
      .filter(q => !q.id || !have.has(q.id))
      .map(q => ({ ...q, id: q.id || uid(), title: String(q.title || 'Untitled quiz'), plays: unionPlays(q.plays) }));
    if (add.length) { commit(l => [...add, ...l]); setSelId(add[0].id!); setCur(0); setTab('preview'); }
    const skipped = list.length - add.length;
    ask({
      title: add.length ? `Restored ${add.length} quiz${add.length === 1 ? '' : 'zes'}` : 'Nothing new to restore',
      message: skipped ? `${skipped} ${skipped === 1 ? 'was' : 'were'} already here or empty, so ${skipped === 1 ? 'it was' : 'they were'} skipped.` : 'They are saved in this browser.',
      confirm: 'OK', cancel: null,
    });
  }

  // ---------- question images ----------
  const imgRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<{ quiz: string; q: number } | null>(null);

  /** Shrinks the picked image, uploads it and puts it on question `qi` of the quiz it was picked for. */
  async function addImage(f: File | undefined, qi: number) {
    if (!f || !quiz) return;
    const quizId = quiz.id!;
    setUploading({ quiz: quizId, q: qi });
    try {
      const body = new FormData();
      body.append('file', await shrinkImage(f), 'image');
      const res = await fetch('/api/image', { method: 'POST', body });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Upload failed');
      commit(l => l.map(z => {
        if (z.id !== quizId || !z.questions[qi]) return z;
        const c = structuredClone(z);
        c.questions[qi].image = d.url;
        return c;
      }));
    } catch (e) {
      ask({ title: "Couldn't add that image", message: (e as Error).message, confirm: 'OK', cancel: null });
    } finally { setUploading(null); }
  }

  /** Moves question `from` so it lands before position `at` (0…length). */
  function moveQuestion(from: number, at: number) {
    const to = at > from ? at - 1 : at;
    if (to === from) return;
    update(z => { const [item] = z.questions.splice(from, 1); z.questions.splice(to, 0, item); return z; });
    // Keep showing the same question wherever it ends up.
    setCur(c => c === from ? to : from < c && to >= c ? c - 1 : from > c && to <= c ? c + 1 : c);
  }
  const endDrag = () => setDrag(null);

  // "+ Add question": add a blank question at the end, open it for editing and put the cursor in its text.
  const focusNew = useRef(false);
  function addQuestion() {
    if (!quiz) return;
    focusNew.current = true;
    setTab('edit');
    setCur(quiz.questions.length);
    update(z => { z.questions.push(blankQuestion()); return z; });
  }
  const ci = quiz ? Math.min(cur, quiz.questions.length - 1) : 0;
  const cq = quiz?.questions[ci];
  useEffect(() => {
    // Keep the current question visible in the rail, and the card scrolled to its top.
    railRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    stageRef.current?.scrollTo({ top: 0 });
    if (focusNew.current && tab === 'edit') {
      focusNew.current = false;
      stageRef.current?.querySelector<HTMLInputElement>('input.field')?.focus();
    }
  }, [ci, selId, tab]);

  /** ↑ ↓ (← → on phones) move between questions in the rail. */
  function onRailKey(e: React.KeyboardEvent) {
    if (!quiz) return;
    const d = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = Math.min(quiz.questions.length - 1, Math.max(0, ci + d));
    setCur(n);
    railRef.current?.querySelectorAll<HTMLButtonElement>('.qthumb')[n]?.focus();
  }

  async function remove() {
    if (!quiz) return;
    const ok = await ask({ title: `Delete "${quiz.title}"?`, message: 'This removes the quiz from this browser and can’t be undone.', confirm: 'Delete quiz', danger: true });
    if (!ok) return;
    const rest = quizzes.filter(q => q.id !== selId);
    save(rest);
    setSelId(rest[0]?.id ?? '');
  }

  /** "Restore a backup": a Buzzline .json backup adds its quizzes; spreadsheets go through the import dialog. */
  async function restoreFile(f: File | undefined) {
    if (!f) return;
    try {
      const q = JSON.parse(await f.text());
      if (Array.isArray(q) || Array.isArray(q.quizzes)) { restore(Array.isArray(q) ? q : q.quizzes); return; }
      if (!Array.isArray(q.questions)) throw new Error('That file isn’t a Buzzline backup.');
      addQuiz({ title: q.title || 'Imported quiz', questions: q.questions }, 'import');
    } catch (e) {
      ask({ title: "Couldn't restore that file", message: e instanceof SyntaxError ? 'Pick a Buzzline backup (.json). To import a spreadsheet or slides, use Import.' : (e as Error).message, confirm: 'OK', cancel: null });
    }
  }

  return (
    <div className="studio">
      {dialog}
      {syncOpen && <SyncDialog secret={syncSecret} status={syncStatus} onEnable={enableSync} onDisable={disableSync} onClose={() => setSyncOpen(false)} />}
      {importing && <ImportDialog onClose={() => setImporting(false)} onImport={q => addQuiz(q, 'import')} onRestore={list => { setImporting(false); restore(list); }} />}
      {touring && !generating && !importing && !syncOpen && <Tour onClose={() => setTouring(false)} />}
      {generating && <GenerateDialog initialTopic={aiTopic} onClose={() => { setGenerating(false); setAiTopic(''); }} onDone={q => { setGenerating(false); setAiTopic(''); addQuiz(q, 'ai'); }} />}
      <aside className="side">
        <section className="start" data-tour="create" aria-labelledby="start-h">
          <h3 id="start-h">Start a quiz</h3>
          <form className="start-topic" onSubmit={e => { e.preventDefault(); writeAbout(startTopic); setStartTopic(''); }}>
            <label htmlFor="start-topic">AI writes it about</label>
            <div>
              <input id="start-topic" value={startTopic} onChange={e => setStartTopic(e.target.value)} placeholder="any topic" maxLength={200} autoComplete="off" />
              <button type="submit" aria-label="Write a quiz with AI">Go <span aria-hidden>→</span></button>
            </div>
          </form>
          <div className="start-ideas" aria-label="Topic ideas">
            {['Pub quiz classics', 'Movie quotes', 'World capitals'].map(t => <button key={t} type="button" onClick={() => writeAbout(t)}>{t}</button>)}
          </div>
          <div className="start-row">
            <button type="button" onClick={() => addQuiz(undefined, 'blank')}>Blank quiz</button>
            <button type="button" onClick={() => setImporting(true)} title="A Kahoot-format .xlsx spreadsheet, or a PowerPoint .pptx (question slides, or any deck for Claude to turn into a quiz)">Import</button>
          </div>
        </section>
        <div className="qlist-head">
          <h3>Your quizzes</h3>
          <button type="button" className="linkbtn" onClick={() => newFolder()}>+ New folder</button>
        </div>
        <div className={`qlist ${dragQuiz ? 'dragging' : ''}`}>
          {folders.map(f => {
            const inside = quizzes.filter(q => q.folder === f);
            const open = opened.includes(f);
            return (
              <div key={f} className={`qfolder ${dropOn === f ? 'drop' : ''}`} {...dropTarget(f)}>
                <div className={`qfolder-head ${!open && inside.some(q => q.id === selId) ? 'has-sel' : ''}`}
                  title={!open && inside.some(q => q.id === selId) ? 'The quiz you have open is in this folder' : undefined}>
                  <button type="button" className="qfolder-toggle" title={f} aria-expanded={open} onClick={() => setOpened(open ? opened.filter(x => x !== f) : [...opened, f])}>
                    <span className="qfolder-caret" aria-hidden>{open ? '▾' : '▸'}</span>
                    <span aria-hidden>{open ? '📂' : '📁'}</span>
                    <span className="qfolder-name">{f}</span>
                    <small aria-label={`${inside.length} quiz${inside.length === 1 ? '' : 'zes'}`}>{inside.length}</small>
                  </button>
                  <button type="button" className="iconbtn" title="Rename folder" aria-label={`Rename folder ${f}`} onClick={() => renameFolder(f)}>✎</button>
                  <button type="button" className="iconbtn" title="Delete folder (keeps its quizzes)" aria-label={`Delete folder ${f}`} onClick={() => deleteFolder(f)}>✕</button>
                </div>
                {open && (
                  <div className="qfolder-list">
                    {inside.map(quizRow)}
                    {!inside.length && <p className="qfolder-empty">Empty. Drag a quiz here.</p>}
                  </div>
                )}
              </div>
            );
          })}
          {folders.length > 0 && quizzes.some(q => !q.folder) && (
            <div className={`qfolder loose ${dropOn === '' ? 'drop' : ''}`} {...dropTarget('')}>
              <h4 className="qfolder-loose">Not in a folder</h4>
              {quizzes.filter(q => !q.folder).map(quizRow)}
            </div>
          )}
          {!folders.length && quizzes.map(quizRow)}
          {folders.length > 0 && dragQuiz && !quizzes.some(q => !q.folder) && (
            <div className={`qfolder loose drop-out ${dropOn === '' ? 'drop' : ''}`} {...dropTarget('')}>Drop here to take it out of its folder</div>
          )}
        </div>
        <div className="side-utils" data-tour="save">
          <button type="button" className={`sync-btn ${syncSecret ? 'on' : ''}`} onClick={() => setSyncOpen(true)}
            title={syncSecret ? 'Synced with your other devices' : 'Use these quizzes on other devices'}>
            {syncSecret ? 'Synced' : 'Sync devices'}
          </button>
          <button type="button" onClick={backup} title="Download all your quizzes as one file. Import restores it in any browser.">Back up</button>
          <button type="button" className="side-restore" onClick={() => fileRef.current?.click()}>Restore a backup</button>
          <button type="button" onClick={() => addQuiz(sampleQuiz(), 'sample')}>Add sample</button>
          <button type="button" onClick={() => setTouring(true)}>Take the tour</button>
          <a href="/feedback?from=/host">Send feedback</a>
          <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => { restoreFile(e.target.files?.[0]); e.target.value = ''; }} />
        </div>
      </aside>

      {quiz && cq ? (
        <section className="editor">
          <div className="editor-top">
            <div className="title-block">
              <input className="field quiz-title" value={quiz.title} onChange={e => update(z => ({ ...z, title: e.target.value }))} placeholder="Quiz title" aria-label="Quiz title" title="Click to rename" maxLength={120} />
              <div className="title-meta">
                <span className="quiz-meta">
                  {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'} · about {Math.max(1, Math.round(quiz.questions.reduce((t, q) => t + q.time + 15, 0) / 60))} min
                  {timesHosted(quiz) > 0 && <span title="Games that reached the podium. Games ended early don’t count."> · {hostedLabel(quiz)}</span>}
                </span>
                <QuizSelect size="sm" className="folder-pick" icon="📁" label="Folder for this quiz" value={quiz.folder ?? ''}
                  onChange={v => (v === NEW_FOLDER ? newFolder(quiz.id) : moveQuiz(quiz.id!, v || undefined))}
                  options={[{ value: '', label: 'No folder' }, ...folders.map(f => ({ value: f, label: f })), { value: NEW_FOLDER, label: 'New folder…', icon: '＋' }]} />
                <div className="bar-actions">
                  <button type="button" onClick={share} aria-busy={sharing} title="Copy a link that opens a copy of this quiz in anyone's studio">Share</button>
                  <button type="button" onClick={challenge} aria-busy={challenging} title="A link anyone can play alone on their phone, any time, with a shared leaderboard">Challenge link</button>
                  <button type="button" className="danger" onClick={remove}>Delete</button>
                </div>
                {/* Phones: the same three actions, folded into a menu. */}
                <MoreMenu items={[
                  { label: 'Share', onClick: share, busy: sharing },
                  { label: 'Challenge link', onClick: challenge, busy: challenging },
                  { label: 'Delete quiz', onClick: remove, danger: true },
                ]} />
              </div>
            </div>
            <button className="btn host-btn" data-tour="host" onClick={() => {
              // Saved first (an untouched sample isn't yet), so the finished game has a quiz to be counted on.
              commit(l => l);
              onHost({ ...quiz, theme, effect, fall }, teams);
            }}>Host this quiz <span aria-hidden>→</span></button>
          </div>
          {/* The quiz in the order you make it: its questions, how it looks, who plays. Hosting is the button above. */}
          <div className="editor-bar">
            <div className="step">
              <span className="step-l"><b>1</b> Questions</span>
              <div className="tabs" role="tablist" aria-label="Quiz view">
                <button type="button" role="tab" id="tab-preview" aria-selected={tab === 'preview'} aria-controls="quiz-panel"
                  className={tab === 'preview' ? 'on' : ''} onClick={() => setTab('preview')}>Preview</button>
                <button type="button" role="tab" id="tab-edit" aria-selected={tab === 'edit'} aria-controls="quiz-panel"
                  className={tab === 'edit' ? 'on' : ''} onClick={() => setTab('edit')}>Edit</button>
              </div>
            </div>
            <div className="step">
              <span className="step-l"><b>2</b> Look</span>
              <StylePicker theme={theme} effect={effect} fall={fall} onTheme={setTheme} onEffect={setEffect} onFall={setFall} />
            </div>
            <div className="step">
              <span className="step-l"><b>3</b> Players</span>
              <TeamSwitch teams={teams} onChange={setTeams} />
            </div>
          </div>
          {error && <div className="card error" style={{ padding: 14 }}>{error}</div>}

          <div className="qwork">
            <nav className="qrail" aria-label="Questions">
              <ol ref={railRef} onKeyDown={onRailKey}>
                {quiz.questions.map((q, i) => {
                  const dropBefore = !!drag && drag.at === i && drag.at !== drag.from && drag.at !== drag.from + 1;
                  const dropAfter = !!drag && i === quiz.questions.length - 1 && drag.at === quiz.questions.length && drag.from !== i;
                  return (
                    <li key={i} className={`${drag?.from === i ? 'dragging' : ''} ${dropBefore ? 'drop-before' : ''} ${dropAfter ? 'drop-after' : ''}`}
                      onDragOver={e => {
                        if (!drag) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        const r = e.currentTarget.getBoundingClientRect();
                        const row = getComputedStyle(e.currentTarget.parentElement!).flexDirection === 'row';
                        const at = (row ? e.clientX < r.left + r.width / 2 : e.clientY < r.top + r.height / 2) ? i : i + 1;
                        if (at !== drag.at) setDrag({ ...drag, at });
                      }}
                      onDrop={e => { e.preventDefault(); if (drag) moveQuestion(drag.from, drag.at); endDrag(); }}>
                      <button type="button" className={`qthumb ${i === ci ? 'on' : ''}`} aria-current={i === ci ? 'true' : undefined}
                        draggable={tab === 'edit'}
                        onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); setDrag({ from: i, at: i }); }}
                        onDragEnd={endDrag}
                        onClick={() => setCur(i)}>
                        <span className="qthumb-top">
                          <span className="qthumb-n">{i + 1}</span>
                          <span className="qthumb-time">⏱ {q.time}s{q.double ? ' · 2×' : ''}{q.kind ? ` · ${KINDS.find(k => k.id === q.kind)?.icon}` : ''}{q.image ? (q.reveal ? ' · 🧩' : ' · 🖼') : ''}</span>
                        </span>
                        <span className="qthumb-q">{q.q || <i>No question text yet</i>}</span>
                        <span className={`qthumb-ans ${q.answers.length === 2 ? 'two' : ''}`} aria-hidden>
                          {q.answers.map((_, j) => <span key={j} className={`c${j} ${tab === 'edit' && q.correct === j ? 'right' : ''}`} />)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <button type="button" className="btn ghost small qrail-add" onClick={addQuestion} aria-label="Add question"><span aria-hidden>+</span><span className="qrail-add-label" aria-hidden> Add question</span></button>
            </nav>

            <div id="quiz-panel" role="tabpanel" aria-labelledby={tab === 'edit' ? 'tab-edit' : 'tab-preview'} className="qstage" ref={stageRef} data-theme={theme}>
              {tab === 'preview'
                ? <p className="muted preview-note">Answers are hidden here so the quiz stays a surprise. Switch to <b>Edit</b> to see and change them.</p>
                : <p className="muted preview-note">Drag questions in the list to reorder them. The filled circle marks the correct answer.</p>}
              <div className={`flash-deck ${tab}`}>
                <SeasonalEffect effect={effect} fall={fall} contained />
                {theme !== 'classic' && <Doodle theme={theme} name="mascot" size={120} className="deck-doodle bob" />}
              {tab === 'preview' ? (
                <article className="card pcard flash" key={`p${ci}`}>
                  <header>
                    <span className="pill dark">Question {ci + 1}</span>
                    <span className="pill">⏱ {cq.time}s</span>
                    {cq.double && <span className="pill">2× points</span>}
                    {cq.kind && <span className="pill">{KINDS.find(k => k.id === cq.kind)?.icon} {KINDS.find(k => k.id === cq.kind)?.name}</span>}
                    {cq.image && cq.reveal && <span className="pill">🧩 Grid reveal</span>}
                  </header>
                  <h2>{cq.q || <span className="muted">No question text yet</span>}</h2>
                  {cq.image && (cq.reveal
                    ? <GridReveal src={cq.image} size="preview" seed={ci + 1} cleared={clearedAt(0.45)} alt={`Picture for question ${ci + 1}, partly hidden: tiles clear as the timer runs`} />
                    : <img className="q-img" src={cq.image} alt={`Picture for question ${ci + 1}`} />)}
                  {kindOf(cq) === 'type'
                    ? <div className="pans-type">⌨️ Players type the answer on their phones</div>
                    : (
                      <div className={`pans ${cq.answers.length === 2 ? 'two' : ''} ${kindOf(cq) === 'order' ? 'order' : ''}`}>
                        {(kindOf(cq) === 'order' ? orderShown(cq.answers.length, `preview:${ci}`).map(i => cq.answers[i]) : cq.answers).map((a, j) => (
                          <div key={j} className={`pans-tile c${j}`}>{kindOf(cq) !== 'order' && <Shape i={j} />}<span>{a || '—'}</span></div>
                        ))}
                      </div>
                    )}
                  {kindOf(cq) === 'order' && <p className="muted pans-note">Shuffled like this on screen. Players put them in order.</p>}
                </article>
              ) : (
                <div className="card qcard flash" key={`e${ci}`}>
                  <div className="qcard-head">
                    <span className="qnum">Question {ci + 1}</span>
                    <span className="spacer" />
                    <QuizSelect size="sm" icon="⏱" label={`Question ${ci + 1} time limit`} value={cq.time}
                      onChange={t => setQ(ci, x => { x.time = t; })}
                      options={(TIMES.includes(cq.time) ? TIMES : [...TIMES, cq.time].sort((a, b) => a - b)).map(t => ({ value: t, label: `${t}s` }))} />
                    {/* Shown only while some other question has a different time limit. */}
                    {quiz.questions.some(x => x.time !== cq.time) && (
                      <button type="button" className="btn ghost small time-all" title={`Use ${cq.time}s for every question in this quiz`}
                        aria-label={`Use ${cq.time} seconds for all ${quiz.questions.length} questions`}
                        onClick={() => update(z => { z.questions.forEach(x => { x.time = cq.time; }); return z; })}>Apply to all</button>
                    )}
                    <QuizSelect size="sm" className="kind-pick" label={`Question ${ci + 1} type`} value={kindOf(cq)}
                      onChange={k => setQ(ci, x => setKind(x, k))}
                      options={KINDS.map(k => ({ value: k.id, label: k.name, icon: k.icon, hint: k.hint }))} />
                    {kindOf(cq) !== 'poll' && <label><input type="checkbox" checked={!!cq.double} onChange={e => setQ(ci, x => { x.double = e.target.checked; })} /> 2× points</label>}
                    {(kindOf(cq) === 'choice' || kindOf(cq) === 'poll') && <button className="iconbtn" title="Toggle 2 / 4 answers" aria-label={`Question ${ci + 1}: switch to ${cq.answers.length === 4 ? 2 : 4} answers`} onClick={() => setQ(ci, x => {
                      if (x.answers.length === 4) { x.answers = ['True', 'False']; x.correct = Math.min(x.correct, 1); }
                      else x.answers = [...x.answers, '', ''];
                    })}>{cq.answers.length === 4 ? '2' : '4'}</button>}
                    <button className="iconbtn" title="Move up" aria-label={`Move question ${ci + 1} up`} disabled={ci === 0} onClick={() => moveQuestion(ci, ci - 1)}>↑</button>
                    <button className="iconbtn" title="Move down" aria-label={`Move question ${ci + 1} down`} disabled={ci === quiz.questions.length - 1} onClick={() => moveQuestion(ci, ci + 2)}>↓</button>
                    <button className="iconbtn" title="Duplicate" aria-label={`Duplicate question ${ci + 1}`} onClick={() => { update(z => { z.questions.splice(ci + 1, 0, structuredClone(z.questions[ci])); return z; }); setCur(ci + 1); }}>⧉</button>
                    <button className="iconbtn" title="Delete" aria-label={`Delete question ${ci + 1}`} disabled={quiz.questions.length === 1} onClick={() => { update(z => { z.questions.splice(ci, 1); return z; }); setCur(Math.max(0, Math.min(ci, quiz.questions.length - 2))); }}>✕</button>
                  </div>
                  <input className="field" value={cq.q} placeholder="Type your question" aria-label={`Question ${ci + 1} text`} style={{ fontSize: 20, fontWeight: 700 }}
                    onChange={e => setQ(ci, x => { x.q = e.target.value; })} />
                  {(() => {
                    const busy = !!uploading && uploading.quiz === quiz.id && uploading.q === ci;
                    return (
                      <div className={`qimg-edit ${cq.image ? 'has' : ''}`}
                        onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
                        onDrop={e => { const f = e.dataTransfer.files?.[0]; if (f) { e.preventDefault(); addImage(f, ci); } }}>
                        {cq.image && <img src={cq.image} alt={`Picture for question ${ci + 1}`} />}
                        <div className="qimg-actions">
                          <button type="button" className="btn light small" onClick={() => imgRef.current?.click()} aria-busy={busy} disabled={busy}>
                            {busy ? 'Uploading…' : cq.image ? 'Replace image' : '🖼 Add an image'}
                          </button>
                          {cq.image && !busy && <button type="button" className="btn ghost small" onClick={() => setQ(ci, x => { delete x.image; delete x.reveal; })}>Remove</button>}
                          {cq.image && !busy && (
                            <label className="qimg-reveal" title="The picture starts hidden behind tiles that clear one by one while the timer runs">
                              <input type="checkbox" checked={!!cq.reveal} onChange={e => setQ(ci, x => { if (e.target.checked) x.reveal = true; else delete x.reveal; })} /> 🧩 Grid reveal
                            </label>
                          )}
                          {!cq.image && !busy && <span className="muted">or drop one here. Shown big on the host screen.</span>}
                        </div>
                        <input ref={imgRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden
                          onChange={e => { addImage(e.target.files?.[0], ci); e.target.value = ''; }} />
                      </div>
                    );
                  })()}
                  {kindOf(cq) === 'choice' ? (
                    <div className="ans-edit">
                      {cq.answers.map((a, j) => (
                        <label key={j} className={`c${j}`} title="Select the correct answer">
                          <input type="radio" name={`correct-${ci}`} checked={cq.correct === j} onChange={() => setQ(ci, x => { x.correct = j; })} aria-label={`Answer ${j + 1} is correct`} />
                          <input type="text" value={a} placeholder={`Answer ${j + 1}`} aria-label={`Question ${ci + 1} answer ${j + 1}`} onChange={e => setQ(ci, x => { x.answers[j] = e.target.value; })} />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <>
                      <p className="muted kind-note">{KINDS.find(k => k.id === kindOf(cq))?.hint}</p>
                      <div className={`ans-edit ${kindOf(cq)}`}>
                        {cq.answers.map((a, j) => {
                          const kind = kindOf(cq);
                          const label = kind === 'type' ? (j === 0 ? 'Answer' : 'Also accept') : kind === 'order' ? ORD[j] : `Option ${j + 1}`;
                          const min = kind === 'type' ? 1 : 2;
                          return (
                            <label key={j} className={`c${j}`}>
                              <span className="ans-tag">{label}</span>
                              <input type="text" value={a} placeholder={kind === 'type' ? (j === 0 ? 'The answer' : 'Another spelling') : kind === 'order' ? `${ORD[j]} item` : `Option ${j + 1}`}
                                aria-label={`Question ${ci + 1} ${label}`} onChange={e => setQ(ci, x => { x.answers[j] = e.target.value; })} />
                              {kind !== 'poll' && cq.answers.length > min && (
                                <button type="button" className="iconbtn" aria-label={`Remove ${label}`} onClick={() => setQ(ci, x => { x.answers.splice(j, 1); })}>✕</button>
                              )}
                            </label>
                          );
                        })}
                      </div>
                      {kindOf(cq) !== 'poll' && cq.answers.length < 4 && (
                        <button type="button" className="linkbtn" onClick={() => setQ(ci, x => { x.answers.push(''); })}>
                          {kindOf(cq) === 'type' ? '+ Accept another spelling' : '+ Add an item'}
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
              </div>
              <div className="qstage-nav">
                <button className="btn light small" disabled={ci === 0} onClick={() => setCur(ci - 1)}><span aria-hidden>←</span> Previous</button>
                <span className="muted" aria-live="polite">Question {ci + 1} of {quiz.questions.length}</span>
                {ci < quiz.questions.length - 1
                  ? <button className="btn light small" onClick={() => setCur(ci + 1)}>Next <span aria-hidden>→</span></button>
                  : <button className="btn small" onClick={addQuestion}>+ Add question</button>}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="center"><p className="muted">No quiz selected. Create one to get started.</p></div>
      )}
    </div>
  );
}
