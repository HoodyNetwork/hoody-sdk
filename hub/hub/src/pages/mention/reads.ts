// What the "@" list knows of the computers: each folder, and each computer's notes, programs and terminals, read once when the list asks for
// it and kept for this sign-in. The last answer stays in sight while it is read again. What the person opened is read at once; a search over
// the computers runs a few reads at a time and one for each computer, so one that does not answer holds up its own rows and no others.
import { api, defineRoute, programModel, programRoutes, type Target } from '@core';
import type { MentionFile, MentionRead, MentionSection as Section, MentionThing } from '@kit';
import { computerOf, freshListing, type FilesComputer } from '../files/links';
import type { NotesComputer, notesApi } from '../notes/links';

type NotesApi = ReturnType<typeof notesApi>;

/** An answer older than this is read again the next time the list asks for it. */
const FRESH_MS = 15_000;
const AT_ONCE = 6;
/** A read that takes longer has failed: for what the person opened, and for one of a search. */
const OPENED_MS = 20_000;
const SEARCH_MS = 6_000;

const terminalsRoute = defineRoute({ method: 'GET', path: '/api/v1/terminal/sessions', scope: 'kit', kit: 'terminal', index: 0, maxBytes: 4 << 20, timeoutMs: 15000 });

// The whole account's list: the realm host of the realm shown at the top doesn't list a chat's computers when the chat has another realm.
const accountRoute = defineRoute<{ data?: { computers?: unknown[]; pagination?: { totalPages?: unknown } } }>({ method: 'GET', path: '/computers', scope: 'base', query: ['page', 'limit'] });
const PAGES_MAX = 10;
const PAGE_ROWS = 100;
const parts = new WeakSet<readonly unknown[]>();
/** Whether this list stopped at its limit: a computer that is missing in it may well be there. */
export const isPart = (rows: readonly unknown[]): boolean => parts.has(rows);
/** Every computer of the account, each with its realms (mentionComputers keeps the chat's), up to PAGES_MAX pages (isPart). */
export async function readAccount(): Promise<FilesComputer[]> {
  const rows = new Map<string, FilesComputer>();
  for (let page = 1; ; page++) {
    const { data } = await api(accountRoute, { query: { page, limit: PAGE_ROWS } });
    if (!Array.isArray(data?.computers)) throw new Error('NOT_A_LIST');
    for (const raw of data.computers) { const c = computerOf(raw); if (c) rows.set(c.id, c); }
    const all = data.pagination?.totalPages;
    if (typeof all === 'number' ? page >= all : data.computers.length < PAGE_ROWS) return [...rows.values()];
    if (page === PAGES_MAX) {
      const some = [...rows.values()];
      parts.add(some);
      return some;
    }
  }
}

/** `short`: it failed in a search's short time, which says nothing about a read the person asks for. `longer`: gives a read that is on its
 *  way the time of one the person opened. */
interface Kept { value: MentionRead<unknown>; at: number; out: boolean; short?: boolean; longer?: () => void }
export interface MentionReads {
  subscribe: (cb: () => void) => () => void;
  /** Grows with every answer. */
  version: () => number;
  get: <T>(key: string) => MentionRead<T>;
  /** Reads it unless a fresh answer is here or the read is on its way. `searchOn`: one of a search, on that computer; it waits in line. */
  ask: <T>(key: string, read: () => Promise<readonly T[]>, searchOn?: string) => void;
  /** Its answer is out of date: the next ask reads it again. */
  stale: (key: string) => void;
}

const within = <T>(read: Promise<T>, ms: number, onLonger: (longer: () => void) => void): Promise<T> => new Promise((done, fail) => {
  const stop = () => fail(new Error('NO_ANSWER'));
  let timer = setTimeout(stop, ms);
  onLonger(() => { clearTimeout(timer); timer = setTimeout(stop, OPENED_MS); });
  read.then(done, fail).finally(() => clearTimeout(timer));
});

export function mentionReads(now: () => number = Date.now): MentionReads {
  const kept = new Map<string, Kept>();
  const subs = new Set<() => void>();
  /** `run` says whether an answer came. */
  const line: { key: string; on: string; run: (ms: number) => Promise<boolean> }[] = [];
  const running = new Set<string>();
  /** Computers whose last read of a search failed: the others go first. */
  const slow = new Set<string>();
  let version = 0;
  const changed = () => { version++; subs.forEach((f) => f()); };
  const next = () => {
    while (running.size < AT_ONCE) {
      const well = line.findIndex((x) => !running.has(x.on) && !slow.has(x.on));
      const i = well >= 0 ? well : line.findIndex((x) => !running.has(x.on));
      if (i < 0) return;
      const [x] = line.splice(i, 1) as [(typeof line)[number]];
      running.add(x.on);
      void x.run(SEARCH_MS).then((came) => {
        if (came) slow.delete(x.on); else slow.add(x.on);
        running.delete(x.on);
        next();
      });
    }
  };
  return {
    subscribe: (cb) => { subs.add(cb); return () => { subs.delete(cb); }; },
    version: () => version,
    get: <T>(key: string) => (kept.get(key)?.value ?? 'reading') as MentionRead<T>,
    stale: (key) => { const was = kept.get(key); if (was && !was.out) kept.set(key, { ...was, at: 0 }); },
    ask: (key, read, searchOn) => {
      const was = kept.get(key);
      if (was?.out) {
        // Opened while it still waits in the search's line: it is read now.
        const i = searchOn === undefined ? line.findIndex((x) => x.key === key) : -1;
        if (i >= 0) void (line.splice(i, 1)[0] as (typeof line)[number]).run(OPENED_MS);
        else if (searchOn === undefined) { was.longer?.(); delete was.longer; }
        return;
      }
      if (was && now() - was.at < FRESH_MS && !(was.short && searchOn === undefined)) return;
      kept.set(key, { value: was && was.value !== 'failed' ? was.value : 'reading', at: was?.at ?? 0, out: true });
      // The list said that it failed: it says now that it reads.
      if (was?.value === 'failed') changed();
      const run = (ms: number) => within(read(), ms, (longer) => { const mine = kept.get(key); if (mine && ms < OPENED_MS) mine.longer = longer; }).then(
        (value) => { kept.set(key, { value, at: now(), out: false }); changed(); return true; },
        // An answer from before stays: it is still the best there is.
        () => {
          const last = kept.get(key), short = last?.longer !== undefined;
          kept.set(key, { value: Array.isArray(last?.value) ? last.value : 'failed', at: now(), out: false, ...(short ? { short } : {}) });
          changed();
          return false;
        },
      );
      if (searchOn === undefined) { void run(OPENED_MS); return; }
      line.push({ key, on: searchOn, run });
      next();
    },
  };
}

const targetOf = (c: FilesComputer): Target => ({ project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } });
/** A name that can't be written as one line of a message is not offered, nor one with the joiner that a message loses on its way (askPlain). */
export const plainName = (name: string): boolean => name !== '' && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u2060]/u.test(name);

export async function readFolder(c: FilesComputer, dir: string): Promise<MentionFile[]> {
  const got = await freshListing(c, dir === '/' ? '/' : dir.replace(/\/+$/u, ''));
  if (got === 'failed') throw new Error('NOT_READ');
  // A folder is opened by its written name, which holds no quotation mark; a file keeps its exact path beside the words.
  return got.entries.filter((e) => !e.lossy && plainName(e.name) && !(e.dir && e.name.includes('"'))).map((e) => ({ name: e.name, dir: e.dir }));
}

/** The terminals of the program's session list, without desktops. Nothing else of a row is kept (it holds what was typed). */
export function terminalsOf(raw: unknown, nameOf: (id: string) => string): MentionThing[] {
  if (!Array.isArray(raw)) throw new Error('NOT_A_LIST');
  return raw.flatMap((r: unknown) => {
    const x = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
    const id = typeof x.terminal_id === 'string' || typeof x.terminal_id === 'number' ? String(x.terminal_id) : '';
    return x.desktop_mode !== true && /^[\w-]{1,64}$/u.test(id) ? [{ id, name: nameOf(id) }] : [];
  });
}

/** The person's own programs; the ones Hoody runs are left out. */
export function programsOf(raw: unknown): MentionThing[] {
  const m = programModel(raw);
  if (!m) throw new Error('NOT_A_LIST');
  return m.rows.filter((r) => r.scope === 'yours' && plainName(r.name)).map((r) => ({ id: r.id, name: r.name }));
}

export async function readThings(c: FilesComputer, section: Section, notes: () => NotesApi, terminalName: (id: string) => string): Promise<MentionThing[]> {
  if (section === 'programs') return programsOf(await api(programRoutes.overview, { target: targetOf(c), index: 1 }));
  if (section === 'terminals') return terminalsOf(await api(terminalsRoute, { target: targetOf(c) }), terminalName);
  const at: NotesComputer = { id: c.id, projectId: c.project_id, name: c.name, serverName: c.server_name, state: 'running' };
  const got = await notes().load(at);
  if (got?.state !== 'ok') throw new Error('NOT_READ');
  const me = got.me;
  if (!me) return [];
  return got.recent.items.filter((n) => n.title.replace(/["\s]/gu, '') !== '').map((n) => ({ id: n.id, notebook: me.notebookId, name: n.title.replace(/[\s"\u0000-\u001f]+/gu, ' ').trim(), ...(n.section ? { line: n.section } : {}) }));
}
