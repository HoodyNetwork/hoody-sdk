// What of a Feed stays on the device: the cards of its deck, the answers nobody has confirmed yet, and the answers of a new Feed
// that is not made yet (begun.ts; all of them, from the first on).
//
// In this tab's memory lies all of it: it survives leaving the page and coming back. In the Hub's encrypted storage
// (core/prefs.ts accountPref, one entry per account and computer, gone at sign-out) lies a deck only while an answer of it
// is unconfirmed, and of it only the card on the screen and those answers: a reload sends them again with the keys they
// had, so none is lost and none counts twice. Every other card is read from the computer again.
//
// The names of finished sheets that were shown before anybody had looked them over lie there as well (measured.ts).
//
// Several tabs of one Feed share the entry. Each adds and removes only the answers it knows itself, so an answer that
// waits in one tab stays there whatever the others do, also when a tab began before the storage could be read. An answer a
// tab read from the storage goes out only while it still lies there: gone, another tab has sent it or taken it back.
import { accountPref, usePrefStatus, type AccountPref } from '@core';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { saidOf, type Begun, type Said } from './begun';
import { savedOf, type Outgoing, type Saved } from './deck';
import { NEW } from './links';

/** Where a deck lies: its own key (data.ts) and the computer it belongs to. */
export interface Lies { key: string; computer: string }

type Answers = readonly Said[];
/** The finished sheets of a Feed that were shown though nobody had looked them over (measured.ts), by their names. */
interface Shown { sheets: readonly string[] }
/** What the storage holds for one computer, by its key: a deck with open answers, the answers of a new Feed, or shown sheets. */
type Kept = Saved | Answers | Shown;
type Doc = Readonly<Record<string, Kept>>;
const isAnswers = (v: Kept): v is Answers => Array.isArray(v);
const isShown = (v: Kept): v is Shown => 'sheets' in v;

/** Reads the stored entry; a deck that is not whole is left out, and so are answers that are not. */
export function docOf(raw: unknown): Doc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([key, v]): [string, Kept][] => {
    if (Array.isArray(v)) {
      const said = saidOf(v);
      return said ? [[key, said]] : [];
    }
    if (v && typeof v === 'object' && 'sheets' in v) {
      const sheets = Array.isArray(v.sheets) ? v.sheets.filter((x: unknown): x is string => typeof x === 'string') : [];
      return sheets.length > 0 ? [[key, { sheets }]] : [];
    }
    const saved = savedOf(v);
    return saved && saved.outbox.length > 0 ? [[key, saved]] : [];
  }));
}
function deckIn(doc: Doc, key: string): Saved | null {
  const v = doc[key];
  return v === undefined || isAnswers(v) || isShown(v) ? null : v;
}

const kept = new Map<string, Saved>();
let made: AccountPref<Doc> | null = null;
const stored = (): AccountPref<Doc> => (made ??= accountPref('hub_feed_v1', docOf, { scope: 'account+computer', keepAtSignOut: false }));

/** The answers this tab has had in its hands, per deck: only those are its to remove. An Undo has the key of its answer. */
const mine = new Map<string, Set<string>>();
const nameOf = (o: Outgoing): string => `${o.type} ${o.key}`;
function took(key: string, outbox: readonly Outgoing[]): Set<string> {
  const names = mine.get(key) ?? new Set<string>();
  mine.set(key, names);
  for (const o of outbox) names.add(nameOf(o));
  return names;
}

/** The answers this tab read from the storage, per deck: another tab may have them in its hands too. */
const lent = new Map<string, Set<string>>();
const isLent = (key: string, o: Outgoing): boolean => lent.get(key)?.has(nameOf(o)) ?? false;
const isThere = (doc: Doc, key: string, o: Outgoing): boolean => deckIn(doc, key)?.outbox.some((x) => nameOf(x) === nameOf(o)) ?? false;

/** While the storage opens or is locked, nobody knows what lies there. */
const isClosed = (computer: string): boolean => ['loading', 'locked'].includes(stored().status(computer));

/** Changes the stored entry of a computer. While it cannot be read, nothing is written over it. */
function change(computer: string, next: (doc: Doc) => Doc): void {
  if (isClosed(computer)) return;
  const was = stored().get(computer);
  const doc = next(was);
  if (doc !== was) stored().set(doc, computer);
}
const without = (doc: Doc, key: string): Doc => (key in doc ? Object.fromEntries(Object.entries(doc).filter(([k]) => k !== key)) : doc);

export function read({ key, computer }: Lies): Saved | null {
  const own = kept.get(key);
  const saved = own ?? deckIn(stored().get(computer), key);
  if (saved) took(key, saved.outbox);
  if (saved && !own) lent.set(key, new Set(saved.outbox.map(nameOf)));
  return saved;
}

/** Whether an answer may go out: one read from the storage only while it still lies there. */
export const mayGo = ({ key, computer }: Lies, out: Outgoing): boolean => !isLent(key, out) || isClosed(computer) || isThere(stored().get(computer), key, out);

/** Called at every change of the deck: the storage is only touched when what lies there changes. */
export function write({ key, computer }: Lies, saved: Saved): void {
  kept.set(key, saved);
  const names = took(key, saved.outbox);
  change(computer, (doc) => {
    const was = deckIn(doc, key);
    const others = (was?.outbox ?? []).filter((o) => !names.has(nameOf(o)));
    // One that another tab took away since is not put back.
    const own = saved.outbox.filter((o) => !isLent(key, o) || isThere(doc, key, o));
    const outbox = [...others, ...own];
    if (outbox.length === 0) return without(doc, key);
    // Nothing of this tab waits: what lies there is another one's, with that one's card.
    const from = own.length > 0 ? saved : { ...saved, shown: was?.shown ?? null };
    // Without the cards in stock: with revision 0 the next read brings them all.
    const next = docOf(JSON.parse(JSON.stringify({ [key]: { ...from, outbox, revision: 0, stock: [] } })));
    return JSON.stringify(doc[key]) === JSON.stringify(next[key]) ? doc : { ...doc, ...next };
  });
}

/** The decks of a computer whose answers still wait in the storage, by their key. */
export function waiting(computer: string): string[] {
  const doc = stored().get(computer);
  return Object.keys(doc).filter((key) => deckIn(doc, key) !== null);
}

/** The Feed was deleted. */
export function forget({ key, computer }: Lies): void {
  kept.delete(key);
  shownHere.delete(key);
  change(computer, (doc) => without(without(doc, key), sheetsKey(key)));
}

// ── finished sheets nobody has looked over ────────────────────────────────────────

const shownHere = new Map<string, Set<string>>();
const sheetsKey = (key: string): string => JSON.stringify([key, 'sheets']);
/** So many of them are kept for a Feed: the newest. */
const SHEETS_KEPT = 40;

/** These were shown without having been looked over. Also after a reload the agent is told nothing of them any more: it would take a
 *  thing back that somebody has seen as finished. */
export function noteShown({ key, computer }: Lies, names: readonly string[]): void {
  const here = shownHere.get(key) ?? new Set<string>();
  shownHere.set(key, here);
  for (const name of names) here.add(name);
  change(computer, (doc) => {
    const was = doc[sheetsKey(key)];
    return { ...doc, [sheetsKey(key)]: { sheets: [...new Set([...(was && isShown(was) ? was.sheets : []), ...names])].slice(-SHEETS_KEPT) } };
  });
}
export function wasShown({ key, computer }: Lies, name: string): boolean {
  if (shownHere.get(key)?.has(name)) return true;
  const was = stored().get(computer)[sheetsKey(key)];
  return was !== undefined && isShown(was) && was.sheets.includes(name);
}

/** What "Later" and "Ignore" do is said until somebody has used one of them, in any Feed. */
const WAYS = 'ways';
export const noteWays = (computer: string): void => { if (!knowsWays(computer)) noteShown({ key: WAYS, computer }, [WAYS]); };
export const knowsWays = (computer: string): boolean => wasShown({ key: WAYS, computer }, WAYS);

/** The account left: nothing stays in memory. The storage empties itself at sign-out. */
export function forgetAll(): void {
  kept.clear();
  mine.clear();
  lent.clear();
  shownHere.clear();
  inTab.clear();
}

// ── a new Feed that is not made yet ───────────────────────────────────────────────

/** Where the answers of a new Feed lie: the account, computer and realm they were given in (data.ts At), and the Bot it is begun
 *  for ('' for none). Each Bot has one at most. */
export interface BegunAt { key: string; computer: string; bot: string }

/** Where the storage cannot take them (it is still opening, or it does not open here) they lie in this tab, by computer. */
const inTab = new Map<string, Readonly<Record<string, Answers>>>();
const listeners = new Set<() => void>();
const NONE: Readonly<Record<string, Answers>> = {};

/** Keeps the answers given so far; none takes them away. Every tab of the account sees it at once. */
export function keepBegun({ key, computer, bot }: BegunAt, said: Answers): void {
  const name = JSON.stringify([key, NEW, bot]);
  const now = stored().status(computer);
  const isShut = now === 'loading' || now === 'locked';
  const { [name]: was, ...others } = inTab.get(computer) ?? {};
  if (isShut || was) inTab.set(computer, isShut ? { ...others, [name]: said } : others);
  if (!isShut) change(computer, (doc) => (said.length > 0 ? { ...doc, [name]: said } : without(doc, name)));
  for (const tell of listeners) tell();
}

/** The answers there are at this moment, for a press that comes later than the last drawing. */
export function begunNow({ key, computer, bot }: BegunAt): Answers {
  const name = JSON.stringify([key, NEW, bot]);
  const said = inTab.get(computer)?.[name] ?? stored().get(computer)[name];
  return said !== undefined && isAnswers(said) ? said : [];
}

/** The new Feeds that lie in this tab are gone: the sample server begins anew (fixtures.ts). Not the stored ones: every sample
 *  session begins with an empty storage of its own, and the terminal resets the samples before there is one. */
export function forgetInTab(): void {
  inTab.clear();
}

function listen(tell: () => void): () => void {
  const off = stored().subscribe(tell);
  listeners.add(tell);
  return () => {
    off();
    listeners.delete(tell);
  };
}

/** The new Feeds that are begun in one computer and realm and not made yet. */
export function useBegun({ key, computer }: Omit<BegunAt, 'bot'>): readonly Begun[] {
  const doc = useSyncExternalStore(listen, useCallback(() => stored().get(computer), [computer]));
  const tab = useSyncExternalStore(listen, useCallback(() => inTab.get(computer) ?? NONE, [computer]));
  return useMemo(() => Object.entries({ ...doc, ...tab }).flatMap(([name, v]): Begun[] => {
    if (!isAnswers(v) || v.length === 0) return [];
    const [at, what, bot] = JSON.parse(name) as string[];
    return at === key && what === NEW && bot !== undefined ? [{ bot, said: v }] : [];
  }), [doc, tab, key]);
}

/** How long a deck waits for the storage to open. After that it starts without what lay there, which stays there. */
const OPEN_MS = 3000;

/** Whether the storage can say what lies there for this computer: a deck starts from it, so it is made only then. */
export function useKept(computer: string): boolean {
  const opening = usePrefStatus('hub_feed_v1', { scope: 'account+computer', keepAtSignOut: false, part: computer }) === 'loading';
  const [open, setOpen] = useState(!opening);
  useEffect(() => {
    if (open) return undefined;
    if (!opening) {
      setOpen(true);
      return undefined;
    }
    const timer = setTimeout(() => setOpen(true), OPEN_MS);
    return () => clearTimeout(timer);
  }, [open, opening]);
  return open;
}
