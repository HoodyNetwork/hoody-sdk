// What of a Feed stays on the device: the cards of its deck and the answers nobody has confirmed yet.
//
// In this tab's memory lies all of it: it survives leaving the page and coming back. In the Hub's encrypted storage
// (core/prefs.ts accountPref, one entry per account and computer, gone at sign-out) lies a deck only while an answer of it
// is unconfirmed, and of it only the card on the screen and those answers: a reload sends them again with the keys they
// had, so none is lost and none counts twice. Every other card is read from the computer again.
//
// Several tabs of one Feed share the entry. Each adds and removes only the answers it knows itself, so an answer that
// waits in one tab stays there whatever the others do, also when a tab began before the storage could be read.
import { accountPref, usePrefStatus, type AccountPref } from '@core';
import { useEffect, useState } from 'react';
import { savedOf, type Outgoing, type Saved } from './deck';

/** Where a deck lies: its own key (data.ts) and the computer it belongs to. */
export interface Lies { key: string; computer: string }

/** What the storage holds for one computer: its decks with open answers, by their key. */
type Doc = Readonly<Record<string, Saved>>;

/** Reads the stored entry; a deck that is not whole is left out. */
export function docOf(raw: unknown): Doc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([key, v]) => {
    const saved = savedOf(v);
    return saved && saved.outbox.length > 0 ? [[key, saved]] : [];
  }));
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

/** Changes the stored entry of a computer. While it cannot be read, nothing is written over it. */
function change(computer: string, next: (doc: Doc) => Doc): void {
  const now = stored().status(computer);
  if (now === 'loading' || now === 'locked') return;
  const was = stored().get(computer);
  const doc = next(was);
  if (doc !== was) stored().set(doc, computer);
}
const without = (doc: Doc, key: string): Doc => (key in doc ? Object.fromEntries(Object.entries(doc).filter(([k]) => k !== key)) : doc);

export function read({ key, computer }: Lies): Saved | null {
  const saved = kept.get(key) ?? stored().get(computer)[key] ?? null;
  if (saved) took(key, saved.outbox);
  return saved;
}

/** Called at every change of the deck: the storage is only touched when what lies there changes. */
export function write({ key, computer }: Lies, saved: Saved): void {
  kept.set(key, saved);
  const names = took(key, saved.outbox);
  change(computer, (doc) => {
    const others = (doc[key]?.outbox ?? []).filter((o) => !names.has(nameOf(o)));
    const outbox = [...others, ...saved.outbox];
    if (outbox.length === 0) return without(doc, key);
    // Nothing of this tab waits: what lies there is another one's, with that one's card.
    const from = saved.outbox.length > 0 ? saved : { ...saved, shown: doc[key]?.shown ?? null };
    // Without the cards in stock: with revision 0 the next read brings them all.
    const next = docOf(JSON.parse(JSON.stringify({ [key]: { ...from, outbox, revision: 0, stock: [] } })));
    return JSON.stringify(doc[key]) === JSON.stringify(next[key]) ? doc : { ...doc, ...next };
  });
}

/** The decks of a computer whose answers still wait in the storage, by their key. */
export const waiting = (computer: string): string[] => Object.keys(stored().get(computer));

/** The Feed was deleted. */
export function forget({ key, computer }: Lies): void {
  kept.delete(key);
  change(computer, (doc) => without(doc, key));
}

/** The account left: nothing stays in memory. The storage empties itself at sign-out. */
export function forgetAll(): void {
  kept.clear();
  mine.clear();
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
