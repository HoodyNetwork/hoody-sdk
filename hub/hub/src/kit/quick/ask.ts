// The "..." of a row, asked from anywhere: a row only says which thing it is and where it stands; one host beside the page
// (shell/rowActions) draws the menu, its questions and what came of it. So a list of sixty rows holds no menu at all, and what was
// started goes on when the list it was started in closes.
import type { ReactElement } from 'react';
import { capture, type Ctx } from '@core';
import type { MenuAction, MenuEntry } from '../overlays/Menu.model';

export interface RowMenuAsk {
  /** The element the menu opens at. */
  readonly at: Element;
  readonly name: string;
  readonly mark?: ReactElement | undefined;
  /** A computer, by id: its page brings the entries. Otherwise `items` are the whole menu, made when it opens. */
  readonly computer?: string | undefined;
  readonly items?: (() => MenuEntry[]) | undefined;
  /** Another kind of thing whose page brings the entries: a server, by the key its page is opened with. A list that knows only its
   *  host name also names a computer on it, by id: that tells which server of the account it is. */
  readonly of?: { readonly kind: 'server'; readonly id: string; readonly holds?: string | undefined } | undefined;
  /** The list's own entries (Pin), among the others of a computer's menu. */
  readonly own?: readonly MenuAction[] | undefined;
}
/** Something for one computer or several, from any page: a snapshot named by its date, a start; a stop and a restart ask first. */
export interface ComputersAsk {
  readonly act: 'snapshot' | 'start' | 'stop' | 'restart';
  /** The computers it is for, by id; never "the current one". */
  readonly ids: readonly string[];
  /** Runs once it was sent for them. */
  readonly sent?: (() => void) | undefined;
  /** A stop or restart of this one, pressed at the computer itself (`one`): asked and told as from its "..." menu. */
  readonly alone?: true | undefined;
}
/** An ask that waits for its turn. `from`: the account and realm it was pressed in, which the person can have left by then. */
type Waiting = ComputersAsk & { readonly n: number; readonly from: Ctx };

let count = 0;
let menu: (RowMenuAsk & { readonly n: number }) | null = null;
let todo: readonly Waiting[] = [];
/** How many places on the screen say of a computer what came of a press, and what they say. */
const watched = new Map<string, number>();
const failed = new Map<string, string>();
const heard = new Set<() => void>();
const say = () => { for (const fn of heard) fn(); };

let drawn = false;

export const quick = {
  /** Whether this Hub draws the menu of a computer (shell/rowActions says so at load): without it a "..." would open nothing. */
  has: () => drawn,
  hosted(): void { drawn = true; },
  subscribe(this: void, fn: () => void): () => void {
    heard.add(fn);
    return () => { heard.delete(fn); };
  },
  menu: () => menu,
  todo: () => todo,
  openMenu(ask: RowMenuAsk): void {
    menu = { ...ask, n: ++count };
    say();
  },
  closeMenu(): void {
    if (!menu) return;
    menu = null;
    say();
  },
  ask(act: ComputersAsk['act'], ids: readonly string[], sent?: () => void): void {
    if (!ids.length) return;
    todo = [...todo, { act, ids, sent, n: ++count, from: capture() }];
    say();
  },
  /** Start, stop or restart of one computer from a place that shows it (kit/pick/ComputerPower). A start resumes one that is paused. */
  one(act: 'start' | 'resume' | 'stop' | 'restart', id: string): void {
    failed.delete(id);
    const does = act === 'resume' ? 'start' : act;
    // Pressed again while the same still waits for the host to load: once is enough.
    if (todo.some((x) => x.act === does && x.ids.length === 1 && x.ids[0] === id)) { say(); return; }
    if (does === 'start') { quick.ask('start', [id]); return; }
    todo =[...todo, { act: does, ids: [id], alone: true, n: ++count, from: capture() }];
    say();
  },
  /** A place stands on the screen that says it itself when a press for this computer did not work. Call the answer when it goes. */
  watch(id: string): () => void {
    watched.set(id, (watched.get(id) ?? 0) + 1);
    return () => {
      const left = (watched.get(id) ?? 1) - 1;
      if (left > 0) { watched.set(id, left); return; }
      // Read where it stood: the next time the computer is looked at it is not news any more.
      watched.delete(id);
      failed.delete(id);
    };
  },
  /** Why the last press for this computer did not work, in one sentence. */
  failed: (id: string): string | undefined => failed.get(id),
  /** It was not known, and is now: the words at the computer go. */
  known(id: string): void {
    if (failed.delete(id)) say();
  },
  /** Says it at the computer. False: no such place is on the screen, so it needs a message. */
  fail(id: string, why: string): boolean {
    if (!watched.has(id)) return false;
    failed.set(id, why);
    say();
    return true;
  },
  /** One computer of an ask is through; the ask goes with its last one. */
  ended(n: number, id: string): void {
    todo = todo.flatMap((x) => {
      if (x.n !== n) return [x];
      const ids = x.ids.filter((i) => i !== id);
      if (!ids.length) x.sent?.();
      return ids.length ? [{ ...x, ids }] : [];
    });
    say();
  },
  done(n: number): void {
    todo = todo.filter((x) => x.n !== n);
    say();
  },
  /** Signed out, or a test ends: nothing of it stays. */
  clear(): void {
    menu = null;
    todo = [];
    failed.clear();
    say();
  },
};
