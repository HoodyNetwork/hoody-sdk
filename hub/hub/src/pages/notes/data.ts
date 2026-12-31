// The notes page's data. Live: the computer list goes through core (coreSource) and each computer's Notes through
// coreApi (api() to its Notes program). Under the fixture transport (hub:dev, hub:shots, tests) the same hooks
// answer from fixtures.ts. The rules are in logic.ts, the New note flow in flows.ts.
import { computerState, containersRoute, coreSource, fixtureModeActive, pageFixtures, stringOrEmpty as str, useComputersAll, wholeFirstPage } from '@core';
import { aboutEnded } from '@kit/askAboutEnded';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Api, NotesApi } from './api';
import { coreApi } from './coreApi';
import { fixtureApiOf } from './fixtureApiSeam';
import { MAX_COMPUTERS } from './logic';
import { aboutId } from './parts/noteView';
import { presentOf } from './remove';
import type { Computer, Loaded, Section } from './types';

const rec = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {});

export function toComputers(raw: unknown): Computer[] {
  const d = rec(rec(raw).data ?? raw);
  const rows = Array.isArray(d.computers) ? d.computers : Array.isArray(raw) ? raw : [];
  const out: Computer[] = [];
  for (const r of rows.map(rec)) {
    const id = str(r.id);
    if (!id) continue;
    out.push({ id, projectId: str(r.project_id), name: str(r.name) || id, ...(str(r.server_name) ? { serverName: str(r.server_name) } : {}), state: computerState(r.status), ...(typeof r.color === 'string' ? { color: r.color } : {}), ...(str(rec(r.server).country) ? { country: str(rec(r.server).country) } : {}) });
  }
  return out;
}

/** The computers read: the first page's computers, and whether that page is the whole list (its own pagination says so, and
 *  every row was readable), the only case where the page may say how many computers there are. */
export interface ComputersRead {
  list: Computer[];
  whole: boolean;
}

/** The list as the page reads it: a body without a list is a read error, and so is an EMPTY first page of a longer list (a computer
 *  may be on a later page): neither is "no computers" (the page would say Get a computer). A non-empty page lists what it holds. */
export function readComputers(raw: unknown): ComputersRead {
  const d = rec(rec(raw).data ?? raw);
  if (!Array.isArray(d.computers) && !Array.isArray(raw)) throw { kind: 'unavailable', status: 0, code: 'BAD_LIST' };
  const out = toComputers(raw);
  const pages = rec(d.pagination).totalPages;
  const rows = Array.isArray(d.computers) ? d.computers.length : out.length;
  if (rows === 0 && (typeof pages === 'number' && pages > 1)) throw { kind: 'unavailable', status: 0, code: 'BAD_LIST' };
  return { list: out, whole: wholeFirstPage(d, LIST_PAGE) && out.length === rows };
}

/** The computers list's first page (its pagination says whether the list goes on). */
export const LIST_PAGE = 100;

const source = coreSource(
  'notes',
  { reads: { computers: { route: containersRoute, input: () => ({ query: { page: 1, limit: LIST_PAGE } }), staleTime: 15_000, select: readComputers } } } as never,
  // The ship build (__HUB_FIXTURES__ false) holds no fixture module: the fallback is given only in a fixture build,
  // the only build where coreSource answers from it (fixtureModeActive needs __HUB_FIXTURES__).
  pageFixtures('notes'),
);

/** The account's computers in the shown realm (the first page): `data` the computers, `whole` whether that is all of them. */
export function useComputers() {
  const { data, ...q } = source.useQuery<ComputersRead>('computers');
  return { ...q, data: data?.list, whole: data?.whole === true };
}

/** The linked computer, as far as the list tells. `pending`: pages are still being read, so one not found yet is not known
 *  to be missing. `failed` (with `error`): the search did not end in a complete list (a page failed or was unreadable, the
 *  list went past the pages read, or it took several pages read at different moments), so a computer not found is unknown,
 *  never missing; `retry` reads the pages again. Neither: the search was complete, and a computer not found is missing.
 *  A computer found with `failed`: a page's last read failed, so that row may be the one kept from an earlier read (core
 *  keeps the rows shown before): its state is not this read's, and the error with Try again says so. */
export interface LinkedComputer {
  computer: Computer | undefined;
  pending: boolean;
  failed: boolean;
  error: unknown;
  /** Reads the later pages again (Try again, and Refresh: a linked computer started since is then read too). */
  retry(): void;
}
const NOT_COMPLETE = { kind: 'unavailable', status: 0, code: 'LIST_INCOMPLETE' };
const noRetry = () => undefined;

/** The computer a note link names (?sel=<computer id>~…), found in the list's first page, else by reading every page (core's
 *  useComputersAll, read only then): the pages' own pagination says whether the list goes on, never the row count. */
export function useLinkedComputer(id: string | undefined, first: readonly Computer[] | undefined): LinkedComputer {
  const inFirst = id && first ? first.find((c) => c.id === id) : undefined;
  const walk = !!id && !!first && !inFirst;
  const all = useComputersAll({ enabled: walk });
  const later = useMemo(() => (walk && id && all.rows ? toComputers(all.rows.filter((r) => r.id === id))[0] : undefined), [walk, id, all.rows]);
  if (inFirst || !walk) return { computer: inFirst, pending: false, failed: false, error: undefined, retry: noRetry };
  // Found, but a page's last read failed: core keeps the rows shown before, so the row may be an earlier read's.
  if (later) return { computer: later, pending: false, failed: all.failed, error: all.failed ? all.error : undefined, retry: all.retry };
  const pending = !all.failed && (all.loading || all.more);
  // Missing only once one complete read of the list proves it: anything short of that is unknown.
  const failed = !pending && !all.complete;
  return { computer: undefined, pending, failed, error: failed ? (all.failed ? all.error : NOT_COMPLETE) : undefined, retry: all.retry };
}

/** The Notes reads outside of a render: for a list that asks for notes only once it is opened. */
export const notesApi = (): NotesApi => (fixtureModeActive() ? fixtureApiOf() : coreApi());
export const useApi = (): NotesApi => useMemo(notesApi, []);

/** The computers whose Notes the page reads: the first MAX_COMPUTERS, in the list's order. */
export const shownOf = (all: readonly Computer[] | undefined): Computer[] => (all ?? []).slice(0, MAX_COMPUTERS);

export interface Notes {
  loads: Readonly<Record<string, Loaded>>;
  /** Read one computer's Notes again. */
  reload(c: Computer): void;
  reloadAll(): void;
  /** Refresh: `next` is the computer list read again (undefined: that read failed). Every running computer of it is read
   *  again, a computer that started since the last list included, once the page shows that list. */
  refresh(next: Promise<readonly Computer[] | undefined>): Promise<void>;
}

/** What a Notes read of a computer depends on: its state, and where the read is sent (coreApi's targetOf). */
const readKey = (c: Computer): string => `${c.id}:${c.state}:${c.projectId}:${c.serverName ?? ''}`;
const keyOf = (list: readonly Computer[]): string => list.map(readKey).join(',');

/** Whether Notes says that a note the list does not hold is not there: its own "not found" for that very note (presentOf). Read
 *  once for each note opened (`computer` undefined: nothing to ask). No answer, and any other answer, is false: the note's own
 *  page then shows what it has. `entry`: it is there, and an entry of a table, which this page neither moves nor deletes. */
export function useNoteGone(api: NotesApi, computer: Computer | undefined, nb: string | undefined, id: string): { gone: boolean; entry: boolean } {
  const [gone, setGone] = useState<string | null>(null);
  const [entry, setEntry] = useState<string | null>(null);
  const key = computer && nb !== undefined ? `${readKey(computer)}|${nb}|${id}` : null;
  const at = useRef(computer);
  at.current = computer;
  useEffect(() => {
    const c = at.current;
    if (key === null || !c || nb === undefined) return;
    let on = true;
    void api.present(c, nb, id).then((r) => {
      if (!on) return;
      const said = presentOf(r, id);
      if (said === 'there' && r.ok && (r.body as { type?: unknown }).type === 'record') setEntry(key);
      if (said !== 'gone') return;
      aboutEnded(aboutId(c.id, id));
      setGone(key);
    });
    return () => { on = false; };
  }, [api, key, nb, id]);
  return { gone: key !== null && gone === key, entry: key !== null && entry === key };
}

export interface Sections {
  /** A computer's sections by name; undefined while they are not read, or could not be. */
  of(id: string | undefined): readonly Section[] | undefined;
  /** One made just now, until the next read has it. */
  add(c: Computer, section: Section): void;
}

/** The sections of every computer whose Notes answered, read behind its notes and again with them. */
export function useSections(shown: readonly Computer[], loads: Readonly<Record<string, Loaded>>, api: Api, enabled: boolean): Sections {
  const [lists, setLists] = useState<Record<string, { nb: string; list: readonly Section[] }>>({});
  const readFor = useRef(new Map<string, Loaded>());
  const alive = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!enabled || !api.sections) return;
    for (const c of shown) {
      const l = loads[c.id];
      if (l?.state !== 'ok' || !l.me || readFor.current.get(c.id) === l) continue;
      const me = l.me;
      readFor.current.set(c.id, l);
      void api.sections(c, me).then((list) => {
        if (list && alive.current && readFor.current.get(c.id) === l) setLists((p) => ({ ...p, [c.id]: { nb: me.notebookId, list } }));
      });
    }
  }, [shown, loads, api, enabled]);
  return useMemo(() => ({
    of: (id) => {
      const l = id === undefined ? undefined : loads[id];
      const got = id === undefined ? undefined : lists[id];
      return got && l?.state === 'ok' && l.me?.notebookId === got.nb ? [...got.list].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)) : undefined;
    },
    add: (c, section) => setLists((p) => { const was = p[c.id]; return was && !was.list.some((x) => x.id === section.id) ? { ...p, [c.id]: { ...was, list: [...was.list, section] } } : p; }),
  }), [lists, loads]);
}

/** Each running computer's Notes, read once when the list arrives and again on request. */
export function useNotes(shown: readonly Computer[], api: Api): Notes {
  const [loads, setLoads] = useState<Record<string, Loaded>>({});
  const gen = useRef(0);
  // The newest read of each computer: an older read's answer that comes after a newer one (a refresh still out when a
  // delete's or a create's read answered) is dropped, never shown over the newer list.
  const newest = useRef(new Map<string, number>());
  // The readKey of each computer's newest read: a computer whose key in the list differs from it is read again.
  const readAs = useRef(new Map<string, string>());
  const set = useCallback((id: string, v: Loaded) => setLoads((p) => ({ ...p, [id]: v })), []);
  const run = useCallback(
    (c: Computer) => {
      const g = gen.current;
      const n = (newest.current.get(c.id) ?? 0) + 1;
      newest.current.set(c.id, n);
      const same = readAs.current.get(c.id) === readKey(c);
      readAs.current.set(c.id, readKey(c));
      // Keep a settled list or rejection while the same computer is being read again.
      setLoads((p) => {
        const last = p[c.id];
        if (last?.state === 'ok') return p;
        if (same && last && last.state !== 'loading' && last.readError) return { ...p, [c.id]: { ...last, waiting: true } };
        return { ...p, [c.id]: { state: 'loading' } };
      });
      void api.load(c).then((r) => {
        if (g !== gen.current || newest.current.get(c.id) !== n) return;
        set(c.id, r ?? { state: 'cantTell' });
      });
    },
    [api, set],
  );
  const key = keyOf(shown);
  // The set the effect below last took, and whether its next run reads every running computer (a Refresh asked for it).
  const done = useRef<string | null>(null);
  const wantAll = useRef(false);
  const latest = useRef(shown);
  latest.current = shown;
  const shownLoads = useRef(loads);
  shownLoads.current = loads;
  useEffect(() => {
    const g = gen;
    g.current++;
    // Another set of computers (one started, stopped or joined): a list already shown stays, with the open note and its frame.
    // Only a running computer's shown list is kept; one with none, or whose read was still out (its answer is no longer this
    // generation's) or failed, is read now, and so is one whose newest read has another readKey than the list's row
    // (a linked computer past the first page, read from its cached row before its own page answered).
    const running = latest.current.filter((c) => c.state === 'running');
    const kept: Record<string, Loaded> = {};
    for (const c of running) {
      const was = shownLoads.current[c.id];
      if (was?.state === 'ok') kept[c.id] = was;
    }
    setLoads(kept);
    done.current = key;
    const all = wantAll.current;
    wantAll.current = false;
    for (const c of running) if (all || !kept[c.id] || readAs.current.get(c.id) !== readKey(c)) run(c);
    return () => {
      g.current++;
    };
  }, [key, run]);
  const reload = useCallback((c: Computer) => run(c), [run]);
  const reloadAll = useCallback(() => {
    for (const c of latest.current) if (c.state === 'running') run(c);
  }, [run]);
  const refresh = useCallback(async (next: Promise<readonly Computer[] | undefined>) => {
    const list = await next;
    // The same computers as the set read last (or the list read failed): read them all now. Another set: the effect
    // that takes it reads every running computer of it (a read now would belong to the generation it ends).
    if (!list || keyOf(list) === done.current) reloadAll();
    else wantAll.current = true;
  }, [reloadAll]);
  return { loads, reload, reloadAll, refresh };
}
