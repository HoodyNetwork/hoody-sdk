// The files chosen in the message boxes to Bots, kept per account, Bot and box. Only useFiles.tsx reads it.
//   - in memory only: no file's contents are ever in a store of the browser. The browser asks before the Hub closes over them.
//   - it holds no words. A file belongs to the box it was chosen in, or, once it went, to the send it went with (`sent`, by the send's id).
//   - closing the box, another tab of the Bot or another page keeps what is here. Another account never sees it.
import { useMemo, useSyncExternalStore } from 'react';
import { hostEnv, onBump } from '@core';
import type { DraftFile, FileRefusal } from '../files.read';
import type { Pick } from './pick';
import type { AddOff } from './whyOff';

export type BoxFiles = readonly DraftFile[];
/** Files that were chosen and are not in the box. The message waits until the person goes on without them or chooses them again. */
export type OpenChoice = {
  id: number;
  /** Each by its own number, never by its name (pick.ts). */
  picks: readonly Pick[];
  /** The Bot's rules it was last tried under (whyOff.ts `rulesOf`). Kept beside the line, not in the box that is drawn: they may change
   *  while no box is there to see it. null: never tried under any. */
  rules: string | null;
} & (
  | { k: 'refused'; reason: FileRefusal }
  /** The box took none, or no more, then. */
  | { k: 'off'; off: AddOff }
  /** Given by its path in the terminal, and not there, too large or not readable; `text` says which. */
  | { k: 'path'; text: string }
  /** Too large for a message; `computer`: its name. */
  | { k: 'large'; computer: string }
  /** Never arrived, or not here any more: the conversation changed, its box was closed, other words stand there, the page was loaded
   *  again, or they went with a message before, whose words stand here again (`again`). */
  | { k: 'left'; why: 'moved' | 'gone' | 'words' | 'reload' | 'again' });
let choices = 0;
export const nextChoice = (): number => ++choices;
export const namesOf = (x: { picks: readonly Pick[] }): string => x.picks.map((p) => p.name).join(', ');

/** `sent`: the files of a send nobody knows the outcome of, until it is known. */
interface Box { files: BoxFiles; open: readonly OpenChoice[]; sent: { id: string; files: BoxFiles } | null }
const EMPTY: Box = { files: [], open: [], sent: null };
const boxes = new Map<string, Box>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Whether files stand in any box, or belong to a message nobody knows of. */
export const filesHeld = (): boolean => [...boxes.values()].some((b) => b.files.length > 0 || b.sent !== null);

let asks: (() => void) | null = null;
function changed(): void {
  const held = filesHeld();
  if (held && asks === null) asks = hostEnv().onLifecycle('beforeunload', (e) => { if (filesHeld()) { e.preventDefault(); e.setReturnValue(''); } });
  else if (!held && asks !== null) { asks(); asks = null; }
  for (const l of [...listeners]) l();
}

// As the words (sayDrafts): a realm switch keeps them, another account never sees them.
onBump((reason) => {
  if (reason === 'switch' || reason === 'fallback') return;
  boxes.clear();
  changed();
});

const boxOf = (key: string): Box => boxes.get(key) ?? EMPTY;
/** `next` gets the box as it is at this moment, so what was added since a caller last looked is never written over. */
function change(key: string, next: (now: Box) => Partial<Box>): void {
  const now = boxOf(key);
  const box = { ...now, ...next(now) };
  if (box.files.length === 0 && box.open.length === 0 && box.sent === null) boxes.delete(key); else boxes.set(key, box);
  changed();
}

/** A box beside a Bot's chat (a task's form) has the chat's key and its own place. */
export const placeKey = (key: string, place: string): string => (place === '' ? key : `${key}|${place}`);
/** Lets go of a box, and of the ones beside it. */
export function dropBox(key: string): void {
  const all = [...boxes.keys()].filter((k) => k === key || k.startsWith(`${key}|`));
  for (const k of all) boxes.delete(k);
  if (all.length > 0) changed();
}

/** One box's files. `filesNow`: as they are at this moment. `open`: files that were chosen and are not among them. */
export function useKeptFiles(key: string) {
  const { files, open } = useSyncExternalStore(subscribe, () => boxOf(key));
  const ways = useMemo(() => ({
    filesNow: (): BoxFiles => boxOf(key).files,
    setFiles: (next: (now: BoxFiles) => BoxFiles): void => change(key, (now) => ({ files: next(now.files) })),
    setOpen: (next: (now: readonly OpenChoice[]) => readonly OpenChoice[]): void => change(key, (now) => ({ open: next(now.open) })),
    /** `gone` went and leave the box. With `send` (its id) nobody knows yet whether they arrived: they are kept under it. */
    went: (gone: BoxFiles, send?: string): void => change(key, (now) => ({
      files: now.files.filter((f) => !gone.some((x) => x.id === f.id)), sent: send !== undefined && gone.length > 0 ? { id: send, files: gone } : null,
    })),
    /** Takes a send's files out of its keeping; null: none are here (it took none, or the page was loaded since). */
    takeBack: (send: string): BoxFiles | null => {
      const { sent } = boxOf(key);
      if (sent?.id !== send) return null;
      change(key, () => ({ sent: null }));
      return sent.files;
    },
    /** The Bot's first message gave its new conversation a session: the files that wait in it, and the ones that went with that message,
     *  are that conversation's from now on, also when the Bot is restarted before anybody asks for them. */
    opened: (session: string): void => {
      const { files, sent } = boxOf(key);
      const none = (f: DraftFile): boolean => f.session === '';
      if (session === '' || !(files.some(none) || sent?.files.some(none))) return;
      const named = (all: BoxFiles): BoxFiles => all.map((f) => (none(f) ? { ...f, session } : f));
      change(key, () => ({ files: named(files), sent: sent && { ...sent, files: named(sent.files) } }));
    },
    /** The send before is known, or not asked for any more. */
    settled: (): void => { if (boxOf(key).sent !== null) change(key, () => ({ sent: null })); },
    drop: (): void => dropBox(key),
  }), [key]);
  return { files, open, ...ways };
}
export type KeptFiles = ReturnType<typeof useKeptFiles>;
