// computerOpened.ts: "the person opened a computer", the one fact Home's Start here card needs and no server answer holds.
//
// Contract, in plain words:
//   - A computer counts as opened when this Hub handed one of its programs' pages to the browser (hostEnv().openExternal;
//     where a terminal has no browser to open, its address copied and shown for the person: kit openOutside.ts) or
//     loaded one inside a page (the Desktop tab while its desktop runs, a Board tile: they call noteComputerOpened). It
//     says the person went there, not that the page answered: a frame's load and a new tab tell the Hub no more. A plain
//     link that opens its own tab (the Desktop tab's Open) is not heard. OPENS names the programs; an HTTP port, a
//     script, the agent or a Bot address is not the computer, so it proves nothing. Reading a computer's page or its
//     state proves nothing either.
//   - It is kept in Home's own account preference ('hub_home_v1', field `opened`: the computer's id), beside what Home
//     stores there: encrypted, per account, removed at sign-out. So "not recorded" means "not known in this browser",
//     never "never opened".
//   - While the preference store is still opening, or cannot be read, nothing is written over it: the fact stays in this
//     page's memory for the account shown, and is stored with the store's next notice. When another tab stored its own
//     change first, the fact is stored again on top of that one (at most WRITES times in all).
import { useSyncExternalStore } from 'react';
import { capture } from './ctx';
import { onExternalOpened } from './host-env';
import { programOfPortUrl } from './hosts';
import { accountPref, type AccountPref } from './prefs';

const KEY = 'hub_home_v1';
/** The programs whose page is the computer itself: its terminal, its desktop, and the pages that work on its files. */
const OPENS: ReadonlySet<string> = new Set(['terminal', 't', 'desktop', 'display', 'files', 'browser', 'code', 'workspaces']);

type Doc = Record<string, unknown>;
const docOf = (raw: unknown): Doc => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Doc) : {});
/** The stored field: a computer id, or null for anything else. */
export const openedIdOf = (raw: unknown): string | null => {
  const id = docOf(raw).opened;
  return typeof id === 'string' && /^[0-9a-f]{24}$/.test(id) ? id : null;
};

const WRITES = 3;
/** `writes`: how often it was handed to the store. */
let seen: { account: string; computer: string; writes: number } | null = null;
const listeners = new Set<() => void>();
let made: AccountPref<Doc> | null = null;
function pref(): AccountPref<Doc> {
  if (!made) {
    made = accountPref(KEY, docOf);
    made.subscribe(() => { store(); for (const l of [...listeners]) l(); });
  }
  return made;
}
const shown = (): string | null => {
  try { const a = capture().account; return a === null || a === undefined ? null : String(a); } catch { return null; }
};

function store(): void {
  if (!seen || seen.writes >= WRITES || seen.account !== shown()) return;
  const p = pref();
  const st = p.status();
  if (st === 'loading' || st === 'locked' || (seen.writes > 0 && st !== 'conflict')) return;
  const doc = p.get();
  seen.writes += 1; // before the write: the write itself notifies
  if (openedIdOf(doc) !== seen.computer) p.set({ ...doc, opened: seen.computer });
}

/** The person opened `url`: remembered when it is a program page of a computer (see the contract), else nothing. */
export function noteComputerOpened(url: string): void {
  const at = programOfPortUrl(url);
  const account = shown();
  if (!at || !OPENS.has(at.program) || account === null) return;
  if (seen && seen.account === account && seen.computer === at.computer) return;
  seen = { account, computer: at.computer, writes: 0 };
  store();
  for (const l of [...listeners]) l();
}

const read = (): string | null => {
  const account = shown();
  if (account === null) return null;
  if (seen && seen.account === account) return seen.computer;
  return openedIdOf(pref().get());
};
const subscribe = (l: () => void): (() => void) => {
  pref();
  listeners.add(l);
  return () => { listeners.delete(l); };
};
/** The id of the computer the person last opened, or null: not known in this browser. */
export function useComputerOpened(): string | null {
  return useSyncExternalStore(subscribe, read, read);
}

/** A step of the session reset (dispose.ts): what this page saw belongs to the session that ends. */
export function resetComputerOpened(): void { seen = null; }

onExternalOpened(noteComputerOpened);
