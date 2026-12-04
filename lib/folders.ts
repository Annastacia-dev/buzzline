// Studio folders. A folder is just a name on each quiz filed in it (`Quiz.folder`), so folders sync and back up with
// the quizzes. Folders with nothing in them yet are remembered in this browser only, until a quiz goes in.

export const FOLDERS_KEY = 'bz.folders';        // empty folders made in this browser
export const OPEN_KEY = 'bz.folders.open';      // folders opened in the sidebar (they start folded shut)
export const FOLDER_MAX = 40;

/** A folder name tidied up (spaces squeezed, trimmed, at most 40 characters), or undefined if there's nothing left. */
export function cleanFolder(name: unknown): string | undefined {
  if (typeof name !== 'string') return undefined;
  const s = name.replace(/\s+/g, ' ').trim().slice(0, FOLDER_MAX).trim();
  return s || undefined;
}

/** Every folder, A to Z (numbers in order: "Week 2" before "Week 10"): those with quizzes, plus the empty ones. */
export function folderNames(quizzes: { folder?: string }[], empty: string[] = []): string[] {
  const names = new Set<string>();
  for (const q of quizzes) if (q.folder) names.add(q.folder);
  for (const f of empty) names.add(f);
  return [...names].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
}

/** The existing folder with this name, ignoring case ("history" finds "History"), or undefined. */
export const sameFolder = (names: string[], name: string) => names.find(n => n.localeCompare(name, undefined, { sensitivity: 'base' }) === 0);
