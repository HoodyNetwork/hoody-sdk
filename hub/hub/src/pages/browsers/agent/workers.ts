// Which agent works in which browser. The computer does not say it: a browser only knows that someone is connected (logic.ts Session.use).
// So the Hub keeps the chats that were started from this page, per account and in this web browser: the browser, the chat and its name.
// It is a way to a chat, never a claim that the agent works now: what a browser does is read from the browser (farm.ts).
import { useMemo, useSyncExternalStore } from 'react';
import { computerHandle, fixtureComputer, fixtureModeActive, hostEnv, isRecord, useCore } from '@core';
import type { Address, Item } from '../logic';
import { selection } from '../logic';

export interface Worker { sid: string; computer: string; realm: string; id: string; name: string; at: number }
type Book = Readonly<Record<string, Worker>>;

const KEY = 'hub.v3.browserAgents';
/** The newest are kept; an older chat is still in AI & Bots. */
const KEEP = 200;
const NONE: Book = {};
const listeners = new Set<() => void>();
let held: { account: string; book: Book } | null = null;

const str = (v: unknown): v is string => typeof v === 'string' && v !== '';

function read(account: string): Book {
  try {
    const all: unknown = JSON.parse(hostEnv().local?.getItem(KEY) ?? '{}');
    const mine = isRecord(all) ? all[account] : undefined;
    if (!isRecord(mine)) return NONE;
    return Object.fromEntries(Object.entries(mine).flatMap(([at, v]): [string, Worker][] =>
      (isRecord(v) && str(v.sid) && str(v.computer) && str(v.realm) && str(v.id) && typeof v.name === 'string' && typeof v.at === 'number'
        ? [[at, { sid: v.sid, computer: v.computer, realm: v.realm, id: v.id, name: v.name, at: v.at }]] : [])));
  } catch { return NONE; }
}

function bookOf(account: string): Book {
  if (held?.account !== account) held = { account, book: read(account) };
  return held.book;
}

function put(account: string, book: Book): void {
  held = { account, book };
  try {
    const all: unknown = JSON.parse(hostEnv().local?.getItem(KEY) ?? '{}');
    hostEnv().local?.setItem(KEY, JSON.stringify({ ...(isRecord(all) ? all : {}), [account]: book }));
  } catch { /* no storage: kept until the page is closed */ }
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The sample's agents (fixtures.ts WORLD): the computers whose browser an agent uses, and its chat there. */
const SAMPLE: Readonly<Record<string, readonly [sid: string, name: string]>> = {
  atlas: ['w-release', 'Release notes for 2.4.0'],
  dune: ['w-docs', 'Check the docs for dead links'],
  ember: ['w-issues', 'Sort the new issues'],
  borealis: ['w-prices', 'Compare the server prices'],
};

export function useWorkers() {
  const account = useCore().account ?? '';
  const get = () => bookOf(account);
  const book = useSyncExternalStore(subscribe, get, get);
  return useMemo(() => ({
    of: (at: Address): Worker | undefined => {
      const kept = book[selection(at)];
      if (kept || !__HUB_FIXTURES__ || !fixtureModeActive()) return kept;
      const s = at.index === 1 ? SAMPLE[at.computer.name] : undefined;
      const realm = (fixtureModeActive() ? fixtureComputer(at.computer.id) : undefined)?.realm_ids[0];
      return s && realm ? { sid: s[0], name: s[1], computer: computerHandle(at.computer), realm, id: at.computer.id, at: 0 } : undefined;
    },
    keep: (rows: readonly Item[], worker: Worker) => {
      const next = { ...bookOf(account), ...Object.fromEntries(rows.map((row) => [selection(row), worker])) };
      put(account, Object.fromEntries(Object.entries(next).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP)));
    },
    /** The browser of its own computer a chat was last given: its number and its place on this page. */
    ownOf: (sid: string, id: string): { n: number; at: string } | undefined => {
      const kept = Object.entries(book).filter(([, w]) => w.sid === sid && w.id === id).sort((a, b) => b[1].at - a[1].at)[0]?.[0];
      const sample = __HUB_FIXTURES__ && fixtureModeActive() ? Object.entries(SAMPLE).find(([, s]) => s[0] === sid)?.[0] : undefined;
      const world = sample && fixtureModeActive() ? fixtureComputer(id) : undefined;
      const computer = world?.name === sample ? world : undefined;
      const at = kept ?? (computer ? selection({ computer: { ...computer, server_name: computer.server_name ?? '' }, index: 1 }) : undefined);
      const n = Number(at?.slice(at.lastIndexOf(':') + 1));
      return at && Number.isInteger(n) && n > 0 ? { n, at } : undefined;
    },
    drop: (at: Address) => {
      const { [selection(at)]: gone, ...rest } = bookOf(account);
      if (gone) put(account, rest);
    },
  }), [book, account]);
}
