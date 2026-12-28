// A folder a pane shows that nobody opened themselves: Files chose it (opening.ts), and why, when it is not the home folder
// the computer named. Kept with the history entry that shows it, for the signed-in viewer on this browser (cleared at
// sign-out), so a reload and Back still say why, and never take the choice for a folder the person opened (lastFolder.ts).
import { localSetting, type LocalSetting } from '@core';
import { blockedPath, cleanPath, type PaneKey } from './logic';

/** Why a pane does not show the folder it was looking for: the home folder the computer named (`gone`, `refused`) or the
 *  folder the person was last in (`lastGone`, `lastRefused`) is not there or can't be read; `silent`: the computer has not
 *  said which folder its home folder is. */
export type WhyKind = 'gone' | 'refused' | 'lastGone' | 'lastRefused' | 'silent';
/** `folder`: the one looked for; none for `silent`. */
export interface Why { readonly kind: WhyKind; readonly folder?: string }

export interface Chosen {
  /** The computer's whole id. */
  readonly id: string;
  readonly path: string;
  readonly why: Why | null;
  /** The folder the person was last in: theirs, not a choice of Files'. */
  readonly own: boolean;
  /** The folder's read failed. `down`: with an answer that says nothing about the folder (no answer, a sign-in, access
   *  rules, a broken list); `none`: neither it nor any folder tried after it can be read. */
  readonly failed: 'down' | 'none' | null;
}

export const CHOSEN_KEY = 'hub.v3.pane.files.chosen.{uid}';
/** The history entries a choice is kept for, the newest. */
export const CHOSEN_MAX = 60;

const KINDS: readonly string[] = ['gone', 'refused', 'lastGone', 'lastRefused', 'silent'] satisfies readonly WhyKind[];
type Row = readonly [entry: string, pane: PaneKey, id: string, path: string, kind: string, folder: string, down: 0 | 1];

let setting: LocalSetting | null | undefined;
function chosenSetting(): LocalSetting | null {
  if (setting === undefined) {
    try {
      setting = localSetting(CHOSEN_KEY, { account: true });
    } catch {
      setting = null;
    }
  }
  return setting;
}

const folderOf = (v: unknown): string | null => {
  const path = typeof v === 'string' && v ? cleanPath(v) : null;
  return path !== null && !blockedPath(path) ? path : null;
};

/** What a stored value holds, the newest at the end; a row not written here is left out. */
export function chosenRows(raw: string | null): Row[] {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '[]');
  } catch {
    v = [];
  }
  return (Array.isArray(v) ? v : []).flatMap((row): Row[] => {
    const [entry, pane, id, path, kind, folder, down] = Array.isArray(row) ? (row as unknown[]) : [];
    const at = folderOf(path);
    if (typeof entry !== 'string' || !entry || (pane !== 'a' && pane !== 'b') || typeof id !== 'string' || !id || at === null) return [];
    const why = typeof kind === 'string' && KINDS.includes(kind) ? kind : '';
    const sought = why && why !== 'silent' ? folderOf(folder) : null;
    // A reason that can't name the folder it is about says nothing: the choice alone is kept.
    return [[entry, pane, id, at, sought === null && why !== 'silent' ? '' : why, sought ?? '', down === 1 ? 1 : 0]];
  });
}

const same = (a: Row, b: Row): boolean => a[0] === b[0] && a[1] === b[1];

/** The stored value with this choice as the one its entry shows in that pane. */
export function withChosen(raw: string | null, entry: string, pane: PaneKey, x: Chosen): string {
  const row: Row = [entry, pane, x.id, x.path, x.why?.kind ?? '', x.why?.folder ?? '', x.failed === 'down' ? 1 : 0];
  return JSON.stringify([...chosenRows(raw).filter((r) => !same(r, row)), row].slice(-CHOSEN_MAX));
}

/** The choice a history entry was left with in that pane, or null. */
export function chosenAt(entry: string, pane: PaneKey): Chosen | null {
  const row = entry ? chosenRows(chosenSetting()?.get() ?? null).find((r) => r[0] === entry && r[1] === pane) : undefined;
  if (!row) return null;
  const [, , id, path, kind, folder, down] = row;
  return { id, path, why: kind ? { kind: kind as WhyKind, ...(folder ? { folder } : {}) } : null, own: false, failed: down === 1 ? 'down' : null };
}

/** The stored value once this folder was read: no entry that shows it holds it for one whose read failed. */
export function withoutFailure(raw: string | null, id: string, path: string): string {
  return JSON.stringify(chosenRows(raw).map((r): Row => (r[2] === id && r[3] === path ? [r[0], r[1], r[2], r[3], r[4], r[5], 0] : r)));
}

/** `marked`: a stored choice held the folder for one whose read failed. */
type OnRead = (id: string, path: string, marked: boolean) => void;
const listeners = new Set<OnRead>();
/** Hears each folder that was read well, once what is stored of it is right. Returns the way to stop. */
export function onFolderRead(hear: OnRead): () => void {
  listeners.add(hear);
  return () => { listeners.delete(hear); };
}

/** A folder was read well, whoever asked for it (data.ts): ends the mark of its failed read, in every history entry that
 *  shows it. */
export function endFailure(id: string, path: string): void {
  const s = chosenSetting();
  const was = s?.get() ?? null;
  const marked = s !== null && chosenRows(was).some((r) => r[2] === id && r[3] === path && r[6] === 1);
  if (marked) s.set(withoutFailure(was, id, path));
  for (const hear of listeners) hear(id, path, marked);
}

/** Keeps a choice with the history entry that shows it. */
export function keepChosen(entry: string, pane: PaneKey, x: Chosen): void {
  const s = chosenSetting();
  if (!s || !entry) return;
  const was = s.get();
  const row = chosenRows(was).find((r) => r[0] === entry && r[1] === pane);
  const next = withChosen(was, entry, pane, x);
  if (!row || JSON.stringify(row) !== JSON.stringify(chosenRows(next).at(-1))) s.set(next);
}
