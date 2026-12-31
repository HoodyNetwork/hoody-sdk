// The search over all notes: asked after a short pause, of every running computer at once. An answer counts only for the words, the
// account and realm, and the very request it was asked with; anything later drops it.
import { capture, useCore } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Api } from './api';
import { askWords, bestFor, canFind, inOrder, oneEach, stillFits, wordsOf, type FoundOn, type Hit } from './find';
import type { Computer } from './types';

const PAUSE_MS = 220;
const OLD: FoundOn = { state: 'titles' };

const findOn = (api: Api, c: Computer, words: string): Promise<FoundOn> => api.find?.(c, words) ?? Promise.resolve(OLD);

type On = Readonly<Record<string, FoundOn>>;

export interface Find {
  /** By computer id, the running ones; one still being asked is missing. */
  on: On;
  /** Some computer has not said anything yet. */
  busy: boolean;
  hits: readonly Hit[];
  again: (c: Computer) => void;
}

export function useFind(api: Api, computers: readonly Computer[], typed: string): Find {
  const q = typed.trim();
  // The generation moves with every change of account or realm.
  useCore();
  const { gen } = capture();
  const [got, setGot] = useState<{ gen: number; q: string; on: On }>({ gen, q: '', on: {} });
  const now = useRef({ q, api, computers });
  now.current = { q, api, computers };
  /** The last request to each computer: an earlier one that answers later says nothing any more. */
  const turns = useRef(new Map<string, number>());
  const ask = useCallback((c: Computer, words: string, at: number) => {
    const turn = (turns.current.get(c.id) ?? 0) + 1;
    turns.current.set(c.id, turn);
    void findOn(now.current.api, c, words).then((said) => {
      if (now.current.q !== words || capture().gen !== at || turns.current.get(c.id) !== turn) return;
      setGot((g) => ({ gen: at, q: words, on: { ...(g.q === words && g.gen === at ? g.on : {}), [c.id]: said } }));
    });
  }, []);
  const able = canFind(q);
  const running = computers.filter((c) => c.state === 'running');
  const key = running.map((c) => c.id).join();
  useEffect(() => {
    if (!able) return undefined;
    const id = setTimeout(() => { for (const c of now.current.computers) if (c.state === 'running') ask(c, q, gen); }, PAUSE_MS);
    return () => clearTimeout(id);
  }, [able, q, gen, key, ask]);
  const ids = new Set(running.map((c) => c.id));
  const known = got.gen === gen && able ? Object.entries(got.on).filter(([id]) => ids.has(id)) : [];
  const listed = oneEach(known.flatMap(([, x]) => (x.state === 'ok' ? x.hits : [])));
  const on: On = got.q === q ? Object.fromEntries(known) : {};
  return {
    on,
    busy: able && running.some((c) => !on[c.id]),
    hits: inOrder(got.q === q ? listed : stillFits(listed, q), q),
    again: (c) => {
      setGot((g) => ({ ...g, on: Object.fromEntries(Object.entries(g.on).filter(([id]) => id !== c.id)) }));
      ask(c, q, gen);
    },
  };
}

/** `missed`: the ids of computers that were not searched to the end for one of the words. */
interface Near { hits: readonly Hit[]; missed: ReadonlySet<string> }
const NONE: Near = { hits: [], missed: new Set() };

/** Where no note holds all the words (`on`), those that hold some of them, as a question to AI takes them along. null: not known yet. */
export function useNear(api: Api, computers: readonly Computer[], q: string, on: boolean): Near | null {
  const [got, setGot] = useState<(Near & { q: string }) | null>(null);
  const now = useRef({ api, computers });
  now.current = { api, computers };
  const asks = on && wordsOf(q).length > 1;
  useEffect(() => {
    if (!asks) return undefined;
    let here = true;
    void findForQuestion(now.current.api, now.current.computers, q).then(({ hits, bad }) => { if (here) setGot({ q, hits, missed: new Set(bad) }); });
    return () => { here = false; setGot(null); };
  }, [asks, q]);
  if (!asks) return NONE;
  if (got?.q !== q) return null;
  // One that stopped meanwhile is named as not running: its notes go.
  const ids = new Set(computers.filter((c) => c.state === 'running').map((c) => c.id));
  return { hits: got.hits.filter((h) => ids.has(h.computerId)), missed: got.missed };
}

/** The notes for a question: its telling words, each asked of every running computer; and the computers that were not searched, or not
 *  to the end. */
export async function findForQuestion(api: Api, computers: readonly Computer[], question: string): Promise<{ hits: Hit[]; missed: string[]; bad: string[] }> {
  const running = computers.filter((c) => c.state === 'running');
  const said = await Promise.all(askWords(question).map((w) => Promise.all(running.map((c) => findOn(api, c, w)))));
  const bad = new Set(running.filter((_, i) => said.some((all) => { const x = all[i]; return x?.state !== 'ok' || x.partial; })));
  return {
    hits: bestFor(said.map((all) => all.flatMap((x) => (x.state === 'ok' ? x.hits : [])))),
    missed: computers.filter((c) => c.state !== 'running' || bad.has(c)).map((c) => c.name),
    bad: [...bad].map((c) => c.id),
  };
}
