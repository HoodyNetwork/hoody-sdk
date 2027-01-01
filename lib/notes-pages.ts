/**
 * Notes pages by id or by path: `box.notes.pages.read()`, `write()`, `append()`, `edit()`, `undo()`, `move()`.
 * Browser-safe (no Node imports). Maintained in lib/, not generated.
 *
 * A page is named by its id or by its path, the names from the section down: `Work/Plans/Roadmap`. A `/` or `\` inside a
 * name is written `\/` or `\\`, as the Notes server writes them in the paths it answers. A single name works when exactly
 * one place of the notebook has it.
 *
 * `write` never replaces a text somebody changed meanwhile. The text of `read(page, { edit: true })` begins with a line
 * that names the page and its version; `write` takes the line off and has the server compare the version. A text without a
 * version is only written to a page that has no text yet, or with `replace: true`. A last line marks the end, so that a text
 * that was cut on its way can be told; `write` takes it out again.
 *
 * The `hoody notes` commands use the same code over their own HTTP client (cli/notes-page-commands.ts), so the requests go
 * through NotesTransport and nothing here imports the client.
 */
import { ValidationError } from '../generated/errors.js';
import type { NotesDocumentEditRequest, NotesDocumentEditResponse } from '../generated/types.js';
import type {} from '../generated/notes/notes.service.js';

// ─── The requests ─────────────────────────────────────────────────────────────

export interface NotesCall {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  query?: Record<string, string | number>;
  headers?: Record<string, string>;
  body?: Record<string, unknown>;
  /** The answer is text, not JSON. */
  text?: boolean;
  /** One attempt under sendKeyed's edit deadline. Disable the HTTP client's own retries. */
  attemptTimeoutMs?: number;
  signal?: AbortSignal;
}

/**
 * Sends one request. Rejects on any non-2xx with an error that carries `status`, and `code`, `retryAfterMs` and `outcome`
 * where they are known (both HTTP clients do).
 */
export interface NotesTransport {
  request(call: NotesCall): Promise<{ data: unknown; etag?: string }>;
  /** Tests pass a clock that does not wait. */
  clock?: { now(): number; sleep(ms: number, signal?: AbortSignal): Promise<void> };
}

interface CallError { status?: number; response?: unknown; code?: string; retryAfterMs?: number; outcome?: string; message?: string }
const factsOf = (e: unknown): CallError => (e !== null && typeof e === 'object' ? (e as CallError) : {});

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const stop = (): void => { clearTimeout(timer); reject(signal!.reason); };
    const timer = setTimeout(() => { signal?.removeEventListener('abort', stop); resolve(); }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/** How long a request waits for a block somebody is typing in. */
export const BUSY_WAIT_MS = 30_000;

// Leave one second to wait and enough time to repeat even if the first body stalls.
const ATTEMPT_MS = (BUSY_WAIT_MS - 1000) / 2;

async function editAttempt(t: NotesTransport, call: NotesCall, attemptTimeoutMs: number) {
  const timeout = AbortSignal.timeout(attemptTimeoutMs);
  const signal = call.signal ? AbortSignal.any([call.signal, timeout]) : timeout;
  const answer = await t.request({ ...call, signal, attemptTimeoutMs });
  const data = answer.data as Partial<NotesDocumentEditResponse['data']> | null;
  if (!Array.isArray(data?.edits) || (data.editId !== null && typeof data.editId !== 'string')) {
    throw Object.assign(new Error('Incomplete edit answer'), { status: 0 });
  }
  return answer;
}

/** A single deadline for busy blocks and, for edits and undos, lost answers as well. */
export async function sendKeyed(t: NotesTransport, call: NotesCall, key = randomKey(), onBusy?: () => void, retryLost = false): Promise<{ data: unknown; etag?: string }> {
  const clock = t.clock ?? { now: () => performance.now(), sleep };
  const start = clock.now();
  const end = start + BUSY_WAIT_MS;
  const request = { ...call, headers: { ...call.headers, 'X-Idempotency-Key': key } };
  const latest = end - (retryLost ? 1000 : 0);
  for (;;) {
    call.signal?.throwIfAborted();
    try {
      if (!retryLost) return await t.request(request);
      return await editAttempt(t, request, Math.min(ATTEMPT_MS, Math.floor(end - clock.now())));
    } catch (e) {
      call.signal?.throwIfAborted();
      const { status, code, retryAfterMs } = factsOf(e);
      const busy = status === 409 && code === 'block_busy';
      const wait = Math.max(retryAfterMs ?? 0, 1000);
      if ((!busy && !(retryLost && unanswered(e, true))) || clock.now() + wait > latest) throw e;
      await clock.sleep(wait, call.signal);
      if (busy && onBusy && clock.now() - start >= 2000) {
        onBusy();
        onBusy = undefined;
      }
      if (clock.now() > latest) throw e;
    }
  }
}

/** True when the request may have been carried out all the same: no answer came, or only one of something in between. */
function unanswered(e: unknown, edit = false): boolean {
  const { status, code, outcome, message, response } = factsOf(e);
  if (edit) {
    // Headers alone count as 'answered' in both clients. A broken success has status 0,
    // and a refusal whose JSON could not be read keeps its status but loses its body.
    if (status === 0 || outcome === 'not_sent') return true;
    if (status && !code && (!response || typeof response !== 'object')) return true;
  }
  if (outcome !== undefined && outcome !== 'answered') return outcome === 'unknown';
  if (status === 0 && outcome === 'answered') return true; // the answer began and broke off
  if (status === 502 || status === 504 || (status === 503 && (edit || code === undefined))) return true;
  // Notes waited a minute for the first request with this key, and it still runs.
  return status === 409 && code !== 'block_busy' && /still running/i.test(message ?? '');
}

/** A key the caller chose. The server takes at most 256 characters and cuts spaces off. */
function givenKey(key: string | undefined): string | undefined {
  if (key === undefined) return undefined;
  if (typeof key !== 'string' || !/^[\x21-\x7e]{1,200}$/.test(key)) throw new ValidationError('An idempotency key is 1 to 200 letters, digits or signs, without spaces', 'idempotencyKey');
  return key;
}

const randomKey = (): string => {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

// ─── Errors ───────────────────────────────────────────────────────────────────

export type NotesPageErrorCode =
  /** Nothing in the notebook has this id, path or name. */
  | 'not_found'
  /** Several have it: `matches` lists them. */
  | 'ambiguous'
  /** It is there, but it is not something this can be done to. */
  | 'wrong_type'
  /** The page has a text, and the caller named no version of it. */
  | 'version_required'
  /** Somebody changed the page after it was read. Nothing was written. */
  | 'page_changed'
  /** The text was read from another page. */
  | 'other_page'
  | 'no_edit'
  | 'already_undone'
  | 'empty_text'
  /** More than Notes takes for one request. */
  | 'too_long'
  /** No answer came: it may have been stored. `idempotencyKey` makes a repeat safe. */
  | 'outcome_unknown'
  /** The move would let more people read it: `readers` lists their user ids. */
  | 'new_readers'
  /** Notes on this computer is too old for this. */
  | 'too_old';

/** A refusal of these helpers. Refusals of the server arrive as ApiError. */
export class NotesPageError extends Error {
  readonly code: NotesPageErrorCode;
  readonly matches?: NotesPlace[];
  readonly readers?: string[];
  /** `not_found` for a path of which only the last name is missing: where it would be, and that name. */
  readonly missing?: { parent: NotesPlace; name: string };
  /** `outcome_unknown`: repeat the call with this key, and what was stored is not stored again. */
  readonly idempotencyKey?: string;
  /** Exact target for a repeat or an explicit undo. */
  readonly pageId?: string;
  readonly editId?: string;

  constructor(code: NotesPageErrorCode, message: string, more: { matches?: NotesPlace[]; readers?: string[]; missing?: { parent: NotesPlace; name: string }; idempotencyKey?: string; pageId?: string; editId?: string; cause?: unknown } = {}) {
    super(message);
    this.name = 'NotesPageError';
    this.code = code;
    if (more.matches) this.matches = more.matches;
    if (more.readers) this.readers = more.readers;
    if (more.missing) this.missing = more.missing;
    if (more.idempotencyKey !== undefined) this.idempotencyKey = more.idempotencyKey;
    if (more.pageId !== undefined) this.pageId = more.pageId;
    if (more.editId !== undefined) this.editId = more.editId;
    if (more.cause !== undefined) (this as { cause?: unknown }).cause = more.cause;
  }
}

// ─── Paths ────────────────────────────────────────────────────────────────────

/** A section, channel, page, folder, database, database entry (`record`) or file of a notebook. */
export interface NotesPlace {
  id: string;
  type: string;
  name: string;
  /** The names from the section down, `/` between them. */
  path: string;
  parentId: string | null;
}

/** Everything that can stand in a path. Messages and database views have no name to go by. */
const NAMED = new Set(['section', 'channel', 'page', 'folder', 'database', 'record', 'file']);
/** The types `GET /nodes` is asked for one by one when the tree is too large for one answer. */
const IN_TREE = ['section', 'channel', 'page', 'folder', 'database', 'file'];
const ID = /^[0-9a-z]{24,28}$/;
/** `PUT …/document` and `POST …/document/append` take these. */
export const WITH_TEXT = ['page', 'record'];
const PAGE_GOES_INTO = ['section', 'page', 'folder'];

/** One name as a step of a path. The same rule as `escapePathName` in Notes. */
export const escapeStep = (name: string): string => name.replace(/[\\/]/g, (c) => `\\${c}`);

/** The names in a path. A `\` that stands before any other character is itself. */
export function stepsOf(path: string): string[] {
  const steps = [''];
  for (let i = 0; i < path.length; i++) {
    const c = path[i]!;
    if (c === '/') steps.push('');
    else if (c === '\\' && (path[i + 1] === '/' || path[i + 1] === '\\')) steps[steps.length - 1] += path[++i]!;
    else steps[steps.length - 1] += c;
  }
  return steps;
}

const KIND: Record<string, string> = {
  section: 'a section', channel: 'a channel', page: 'a page', folder: 'a folder', database: 'a database',
  record: 'a database entry', file: 'a file', message: 'a message', database_view: 'a database view',
};
/** `a page`, `a folder`. */
export const kindOf = (type: string): string => KIND[type] ?? 'something else';
/** `Work/Plans/Roadmap`, or words for a place without a name. */
export const shown = (p: { path: string }): string => (p.path === '' ? 'the place without a name' : `"${p.path}"`);

const same = (a: string, b: string): boolean => a.normalize('NFC') === b.normalize('NFC');
const nearly = (a: string, b: string): boolean => a.normalize('NFKC').trim().toLowerCase() === b.normalize('NFKC').trim().toLowerCase();

export interface RawNode { id: string; type: string; rootId?: string; parentId?: string | null; name?: unknown; attributes?: { name?: unknown } | null }
const nameOf = (n: RawNode): string => {
  const name = n.name ?? n.attributes?.name;
  return typeof name === 'string' ? name : '';
};

export interface NotesPageOptions {
  /** The notebook. Left out: the caller's own default notebook. */
  notebookId?: string;
  signal?: AbortSignal;
}

/** Finds what an id, a path or a name stands for. One per command or SDK call. */
export class NotesFinder {
  private features?: Promise<Set<string>>;

  /** `what` is the command or method that asked, for a Notes that is too old for it. */
  constructor(readonly t: NotesTransport, readonly notebookId: string, readonly what: string, readonly signal?: AbortSignal) {}

  static async open(t: NotesTransport, what: string, options: NotesPageOptions = {}): Promise<NotesFinder> {
    options.signal?.throwIfAborted();
    let id = options.notebookId;
    if (id === undefined) {
      const { data } = await t.request({ method: 'GET', path: '/api/v1/notes/me', ...(options.signal ? { signal: options.signal } : {}) });
      id = (data as { notebookId?: string } | null)?.notebookId;
      if (!id) throw new Error('Notes did not say which notebook is the default one. Give notebookId.');
    }
    // It becomes one step of the URL: "." and ".." would name another route.
    if (typeof id !== 'string' || id === '' || /^\.{1,2}$/.test(id)) throw new ValidationError('notebookId must be the id of a notebook', 'notebookId');
    return new NotesFinder(t, id, what, options.signal);
  }

  /** `path` is under the notebook. */
  call(method: NotesCall['method'], path: string, more: Partial<NotesCall> = {}): NotesCall {
    return { method, path: `/api/v1/notes/notebooks/${encodeURIComponent(this.notebookId)}${path}`, ...(this.signal ? { signal: this.signal } : {}), ...more };
  }

  async get<T>(path: string, query?: NotesCall['query']): Promise<T> {
    return (await this.t.request(this.call('GET', path, query ? { query } : {}))).data as T;
  }

  /** Refuses, before anything is changed, when Notes on the computer lacks one of these features. */
  async needs(...wanted: string[]): Promise<void> {
    this.features ??= this.t.request({ method: 'GET', path: '/api/v1/notes/capabilities', ...(this.signal ? { signal: this.signal } : {}) }).then(
      ({ data }) => new Set((data as { features?: string[] } | null)?.features ?? []),
      (e: unknown) => {
        if (factsOf(e).status === 404) return new Set<string>();
        throw e;
      },
    );
    const has = await this.features;
    if (!wanted.every((f) => has.has(f))) throw this.tooOld();
  }

  tooOld(): NotesPageError {
    return new NotesPageError('too_old', `${this.what} does not work here: Notes on this computer is too old for it. Restart the computer to update Notes, then try again.`);
  }

  private async list(query: Record<string, string>, incomplete?: () => void): Promise<RawNode[]> {
    const all: RawNode[] = [];
    for (;;) {
      const { nodes, total } = await this.get<{ nodes: RawNode[]; total: number }>('/nodes', { ...query, limit: 100, offset: all.length });
      all.push(...nodes);
      if (all.length >= total) return all;
      if (nodes.length === 0) {
        incomplete?.();
        return all;
      }
    }
  }

  /** Follow depth continuations, then account for nodes the sidebar omits (records, views and messages). */
  async descendants(place: NotesPlace): Promise<{ children: number; atLeast: boolean }> {
    const seen = new Set([place.id]);
    const pending = [place.id];
    let atLeast = false;
    let truncated = false;
    while (pending.length) {
      const parentId = pending.pop()!;
      const tree = await this.get<{ items: { nodeId: string; more: boolean }[]; truncated: boolean }>('/tree', { parentId, depth: 20, limit: 2000 });
      truncated ||= tree.truncated && !tree.items.some((item) => item.more);
      const before = seen.size;
      for (const item of tree.items) {
        if (seen.has(item.nodeId)) continue;
        seen.add(item.nodeId);
        if (item.more) pending.push(item.nodeId);
      }
      if (parentId !== place.id && seen.size === before) atLeast = true;
    }

    // Check an apparent leaf cheaply. For a subtree use the paged section list instead of one request per node.
    if (seen.size === 1 && !truncated) {
      const { total } = await this.get<{ total: number }>('/nodes', { parentId: place.id, limit: 1 });
      if (total === 0) return { children: 0, atLeast: false };
    }
    const rootId = (await this.node(place.id))?.rootId;
    const nodes = await this.list(rootId ? { rootId } : {}, () => { atLeast = true; });
    const below = new Map<string, string[]>();
    for (const { id, parentId } of nodes) {
      if (!parentId) continue;
      const ids = below.get(parentId) ?? [];
      ids.push(id);
      below.set(parentId, ids);
    }
    const fromTree = seen.size;
    // Set iteration also visits the descendants added while walking it.
    for (const parent of seen) for (const id of below.get(parent) ?? []) seen.add(id);
    if (truncated && seen.size === fromTree) atLeast = true;
    return { children: seen.size - 1, atLeast };
  }

  /** What is directly in `parent`, or the sections. */
  async children(parent: NotesPlace | null): Promise<NotesPlace[]> {
    const nodes = await this.list(parent === null ? { type: 'section' } : { parentId: parent.id });
    return nodes.filter((n) => NAMED.has(n.type)).map((n) => {
      const name = nameOf(n);
      return { id: n.id, type: n.type, name, path: parent === null ? escapeStep(name) : `${parent.path}/${escapeStep(name)}`, parentId: parent?.id ?? null };
    });
  }

  /** The node with this id as Notes answers it, or undefined. */
  async node(id: string): Promise<RawNode | undefined> {
    try {
      return await this.get<RawNode>(`/nodes/${encodeURIComponent(id)}`);
    } catch (e) {
      if (factsOf(e).status === 404) return undefined;
      throw e;
    }
  }

  /** The place with this id, or undefined. */
  async byId(id: string): Promise<NotesPlace | undefined> {
    const node = await this.node(id);
    if (node === undefined) return undefined;
    const names = [escapeStep(nameOf(node))];
    const seen = new Set([node.id]);
    for (let up = node.parentId; up && !seen.has(up);) {
      seen.add(up);
      const above = await this.node(up);
      if (above === undefined) break;
      names.unshift(escapeStep(nameOf(above)));
      up = above.parentId;
    }
    return { id: node.id, type: node.type, name: nameOf(node), path: names.join('/'), parentId: node.parentId ?? null };
  }

  /** Every place of the notebook but database entries. */
  private async everything(): Promise<NotesPlace[]> {
    let nodes: RawNode[] | undefined;
    try {
      const tree = await this.get<{ items: { nodeId: string; type: string; name: string; parentId: string | null; more?: boolean }[]; truncated: boolean }>('/tree', { depth: 20, limit: 2000 });
      if (!tree.truncated && !tree.items.some((i) => i.more === true)) nodes = tree.items.map((i) => ({ id: i.nodeId, type: i.type, name: i.name, parentId: i.parentId }));
    } catch (e) {
      // An older Notes has no such route.
      if (factsOf(e).status !== 404) throw e;
    }
    // A large notebook: the node list has pages, the tree has none.
    nodes ??= (await Promise.all(IN_TREE.map((type) => this.list({ type })))).flat();
    const byId = new Map(nodes.map((n) => [n.id, n]));
    return nodes.map((n) => {
      const names: string[] = [];
      const seen = new Set<string>();
      for (let at: RawNode | undefined = n; at && !seen.has(at.id); at = at.parentId ? byId.get(at.parentId) : undefined) {
        seen.add(at.id);
        names.unshift(escapeStep(nameOf(at)));
      }
      return { id: n.id, type: n.type, name: nameOf(n), path: names.join('/'), parentId: n.parentId ?? null };
    });
  }

  /**
   * The one place `typed` stands for, of one of the types in `accept` (default: any). `inside` limits it to what is
   * directly in that place. Throws NotesPageError: not_found, ambiguous or wrong_type.
   */
  async find(typed: string, accept?: readonly string[], inside?: NotesPlace): Promise<NotesPlace> {
    if (typeof typed !== 'string' || typed === '') throw new ValidationError('Give the id or the path of a page', 'page');
    if (ID.test(typed)) {
      const hit = await this.byId(typed);
      if (hit !== undefined) return this.one(typed, [hit], accept);
      // A name can look like an id.
    }
    const steps = stepsOf(typed.startsWith('/') ? typed.slice(1) : typed);
    if (steps.length === 1 && !typed.startsWith('/')) {
      const name = steps[0]!;
      const all = inside ? await this.children(inside) : await this.everything();
      const hits = all.filter((p) => same(p.name, name));
      if (hits.length === 0) throw this.none(typed, name, inside, all);
      return this.one(typed, hits, accept);
    }
    let level: (NotesPlace | null)[] = [null];
    for (const [i, name] of steps.entries()) {
      const all = (await Promise.all(level.map((p) => this.children(p)))).flat();
      const hits = all.filter((p) => same(p.name, name));
      if (hits.length === 0) {
        const above = level.filter((p) => p !== null);
        const parent = i === steps.length - 1 && above.length === 1 ? above[0] : undefined;
        throw this.none(typed, name, above.length === 1 ? above[0] : undefined, all, parent);
      }
      level = hits;
    }
    return this.one(typed, level as NotesPlace[], accept);
  }

  private one(typed: string, hits: NotesPlace[], accept?: readonly string[]): NotesPlace {
    const fit = accept ? hits.filter((p) => accept.includes(p.type)) : hits;
    if (fit.length === 1) return fit[0]!;
    if (fit.length > 1) {
      throw new NotesPageError('ambiguous', `"${typed}" is the name of ${fit.length} places in the notebook. Use the id of the one you mean: ${fit.map((p) => `${p.id} (${kindOf(p.type)}, ${shown(p)})`).join(', ')}.`, { matches: fit });
    }
    const [hit] = hits;
    throw new NotesPageError('wrong_type', `${shown(hit!)} is ${kindOf(hit!.type)}. This takes ${orList(accept!.map(kindOf))}.`, { matches: hits });
  }

  private none(typed: string, name: string, above: NotesPlace | undefined, beside: NotesPlace[], parent?: NotesPlace): NotesPageError {
    const like = beside.find((p) => nearly(p.name, name));
    const where = above ? `in ${shown(above)}` : 'in the notebook';
    const text = name === ''
      ? `"${typed}" has an empty name in it. Leave out the extra /.`
      : `There is no "${name}" ${where}.${like ? ` There is ${shown(like)}: capitals and spaces count.` : ''}`;
    return new NotesPageError('not_found', text, parent && name !== '' ? { missing: { parent, name } } : {});
  }
}

const orList = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);

// ─── The line on top of a text to edit ────────────────────────────────────────

const LINE = /^\uFEFF?\s*<!--\s*notes:page\s+id="([0-9a-z]+)"\s+version="([^"\r\n]*)"\s*-->[ \t]*(?:\r?\n|$)/;
/** The version of a page nobody has written yet. */
const UNWRITTEN = 'none';

const lineOf = (id: string, etag: string | undefined): string =>
  `<!-- notes:page id="${id}" version="${etag === undefined ? UNWRITTEN : etag.replace(/^"|"$/g, '')}" -->\n`;

/** The line under a text to edit. */
const END = '<!-- notes:end -->\n';
const END_LINE = /^[ \t]*<!--[ \t]*notes:end[ \t]*-->[ \t]*(?:\r?\n|$)/gm;

/**
 * Takes the first line and the end line off. `version` is an ETag, or null for a page that had no text. `ended` is false
 * when the end line is missing: the text was cut, or somebody took the line out. It need not be the last line: a text
 * added after it stays, in a paragraph of its own.
 */
export function takeLine(text: string): { text: string; id?: string; version?: string | null; ended?: boolean } {
  const m = LINE.exec(text);
  if (m) {
    const rest = text.slice(m[0].length);
    const end = [...rest.matchAll(END_LINE)].pop();
    const after = end ? rest.slice(end.index + end[0].length) : '';
    return {
      text: end ? rest.slice(0, end.index) + (after.trim() === '' ? after : `\n${after}`) : rest,
      id: m[1]!, version: m[2] === UNWRITTEN ? null : `"${m[2]}"`, ended: end !== undefined,
    };
  }
  if (/^\uFEFF?\s*<!--\s*notes:page\b/.test(text)) throw new ValidationError('The first line of the text, <!-- notes:page … -->, was changed. Put it back as it was read, or read the page again.', 'markdown');
  return { text };
}

// ─── read, write, append, move ────────────────────────────────────────────────

export interface NotesReadOptions extends NotesPageOptions {
  /** For changing the page: blocks that Markdown cannot carry stay as marked lines, a first line names the page and its version for `write`, and a last line marks the end. */
  edit?: boolean;
}

export interface NotesPageText extends NotesPlace {
  markdown: string;
  /** With `edit`: the version that was read. Absent when the page has no text yet. */
  etag?: string;
}

export interface NotesWriteOptions extends NotesPageOptions {
  /** Write only when the page is still at this version (the `etag` of a read). Goes before the version in the text. Not together with `replace`. */
  etag?: string;
  /** Replace what is there, whatever it is, and whatever version the text names. */
  replace?: boolean;
  /** Remove the marked blocks whose line is no longer in the text. Without it such a text is refused. */
  removeMissing?: boolean;
  /** An empty text is refused unless this is true. */
  allowEmpty?: boolean;
  /** For a page that is created. Left out: a key made from the place and the name, so a repeated call makes no second page. */
  idempotencyKey?: string;
}

export interface NotesAppendOptions extends NotesPageOptions {
  /** Create the page when its path leads to no page yet. */
  create?: boolean;
  /** A repeated call with the same key and the same text adds the text once. Left out: a new key for each call. */
  idempotencyKey?: string;
}

/** What the page could not hold as it was sent, and what was stored instead. */
export interface NotesRepair { rule?: string; did?: string; count?: number; blocks?: string[]; [field: string]: unknown }

export interface NotesWritten extends NotesPlace {
  /** The page was made by this call. */
  created: boolean;
  /** The version that was stored, for the next `write`. */
  etag?: string;
  repairs?: NotesRepair[];
  /** After a `write` over an older text: how many of its blocks stayed, came and went. A comment on a removed block has no place on the page any more. */
  blockCounts?: { kept: number; new: number; removed: number };
}

export interface NotesMoveOptions extends NotesPageOptions {
  /** Put it before this node of the section (id, or its name there). */
  before?: string;
  /** Put it after this node of the section (id, or its name there). */
  after?: string;
  /** Only say what would happen. */
  dryRun?: boolean;
  /** Move it even though more people can read it at the new place: all of them, or only the people with these user ids. */
  allowNewReaders?: boolean | string[];
}

export interface NotesMoved extends NotesPlace {
  /** False for a dry run, and when it was there already. */
  moved: boolean;
  /** Where it was. */
  from: { id: string; path: string } | null;
  previous: { parentId: string | null; before?: string | null; after?: string | null };
  /** User ids of the people who can read it only at the new place, and only at the old one. */
  gainedReaders: string[];
  lostReaders: string[];
}

/** 64-bit FNV-1a: the key only has to be the same for the same place and name. */
function hash(text: string): string {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(byte)) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0');
}

const repairsOf = (data: unknown): { repairs?: NotesRepair[] } => {
  const repairs = (data as { repairs?: NotesRepair[] } | null)?.repairs;
  return Array.isArray(repairs) && repairs.length > 0 ? { repairs } : {};
};

export async function readPage(f: NotesFinder, page: string, edit = false): Promise<NotesPageText> {
  if (edit) await f.needs('document-markdown');
  const at = await f.find(page, WITH_TEXT);
  const { data, etag } = await f.t.request(f.call('GET', `/nodes/${at.id}/document`, { text: true, query: { output: 'md', ...(edit ? { markers: '1' } : {}) } }));
  const text = typeof data === 'string' ? data : '';
  if (!edit) return { ...at, markdown: text };
  return { ...at, markdown: `${lineOf(at.id, etag)}${text}${text === '' || text.endsWith('\n') ? '' : '\n'}${END}`, ...(etag !== undefined ? { etag } : {}) };
}

/** What Notes takes as the Markdown of one request. */
export const MAX_MARKDOWN_BYTES = 1024 * 1024;
function checkLength(text: string): void {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_MARKDOWN_BYTES) throw new NotesPageError('too_long', `The text has ${bytes} bytes, and Notes takes ${MAX_MARKDOWN_BYTES} (1 MiB) at once. Nothing was written. Send the first part with write and add the others with append, one after the other.`);
}

/** Sends a request that changes something. When no answer comes, the error says so and holds the key for the repeat. */
export async function change(f: NotesFinder, what: string, key: string | undefined, send: () => Promise<{ data: unknown; etag?: string }>, then?: string): Promise<{ data: unknown; etag?: string }> {
  let foreign = false;
  try {
    const answer = await send();
    // Notes answers a change with an object, or with nothing. A text is the page of a proxy or a sign-in.
    foreign = typeof answer.data === 'string' && answer.data.trim() !== '';
    if (foreign) throw new Error('The answer was not from Notes: a page of something in between.');
    return answer;
  } catch (e) {
    if (!foreign && (f.signal?.aborted || !unanswered(e))) throw e;
    throw new NotesPageError('outcome_unknown', `No answer came, so it is not known whether ${what}. ${then ?? (key === undefined ? 'Repeat the same call: a text that was stored is not stored twice.' : `Repeat the same call with the idempotency key ${key}: what was stored is not stored twice.`)}`, { ...(key !== undefined ? { idempotencyKey: key } : {}), cause: e });
  }
}

/** More pages of one name than anybody deletes in the week a key lives. */
const MAX_EARLIER_PAGES = 50;

/**
 * Makes the page. Two calls for the same new page at the same moment make one: the idempotency key comes from the place
 * and the name, so the server answers the second with the page of the first. Undefined when the second had another text;
 * the page is there then.
 *
 * Keys live for days, so the page of an earlier call can have been deleted, moved or renamed since. Then the next key is
 * made from this one, never by chance: whoever creates the page at that moment comes to the same key.
 */
async function createPage(f: NotesFinder, { parent, name }: { parent: NotesPlace; name: string }, markdown: string | undefined, given?: string): Promise<NotesWritten | undefined> {
  if (!PAGE_GOES_INTO.includes(parent.type)) {
    throw new NotesPageError('wrong_type', `${shown(parent)} is ${kindOf(parent.type)}, and a page cannot be made in it. It can be made in ${orList(PAGE_GOES_INTO.map(kindOf))}.`, { matches: [parent] });
  }
  const call = f.call('POST', '/nodes', { body: { type: 'page', parentId: parent.id, attributes: { name }, ...(markdown !== undefined ? { markdown } : {}) } });
  const first = given ?? `page-${hash(JSON.stringify([f.notebookId, parent.id, name]))}`;
  for (let n = 0; n < MAX_EARLIER_PAGES; n++) {
    const key = n === 0 ? first : `${first}-${n}`;
    let data: RawNode;
    try {
      data = (await change(f, `"${name}" was created`, first, () => sendKeyed(f.t, call, key))).data as RawNode;
    } catch (e) {
      // The key was used with another text. No other refusal means that a page was made.
      const { status, code } = factsOf(e);
      if (status !== 409 || code !== 'bad_request') throw e;
      if ((await f.children(parent)).some((p) => p.type === 'page' && same(p.name, name))) return undefined;
      continue;
    }
    const now = await f.node(data.id);
    if (now !== undefined && now.parentId === parent.id && same(nameOf(now), name)) {
      return { id: data.id, type: 'page', name, path: `${parent.path}/${escapeStep(name)}`, parentId: parent.id, created: true, ...repairsOf(data) };
    }
  }
  throw new NotesPageError('page_changed', `"${name}" in ${shown(parent)} was created and deleted too often this week to tell the pages apart. Nothing was written. Give another idempotency key.`);
}

/** The page, or where it would be made. */
async function pageOrPlace(f: NotesFinder, page: string): Promise<{ at: NotesPlace } | { missing: { parent: NotesPlace; name: string } }> {
  try {
    return { at: await f.find(page, WITH_TEXT) };
  } catch (e) {
    if (e instanceof NotesPageError && e.missing) return { missing: e.missing };
    // One name says nothing about the place a new page would go into.
    if (e instanceof NotesPageError && e.code === 'not_found' && !page.startsWith('/') && stepsOf(page).length === 1) {
      throw new NotesPageError('not_found', `${e.message} For a new page, give the section or folder too, for example "Work/${page}".`);
    }
    throw e;
  }
}

const changed = (p: { path: string }): NotesPageError =>
  new NotesPageError('page_changed', `Somebody changed ${shown(p)} after it was read. Nothing was written. Read the page again and repeat your change.`);

export async function writePage(f: NotesFinder, page: string, given: string, options: NotesWriteOptions = {}): Promise<NotesWritten> {
  if (typeof given !== 'string') throw new ValidationError('The text of the page must be a string', 'markdown');
  // The caller's own condition must not go away without a word. The version in a text may: that is what replace is for.
  if (options.etag !== undefined && options.replace === true) throw new ValidationError('Give etag or replace, not both', 'replace');
  const key = givenKey(options.idempotencyKey);
  const { text, id, version } = takeLine(given);
  if (text.trim() === '' && options.allowEmpty !== true) throw new NotesPageError('empty_text', 'The text is empty. Nothing was written.');
  checkLength(text);
  await f.needs('document-markdown');
  const target = await pageOrPlace(f, page);
  if ('missing' in target) {
    // A text that was read from a page belongs to that page, not to a new one.
    if (id !== undefined || options.etag !== undefined) throw new NotesPageError('not_found', `There is no "${target.missing.name}" in ${shown(target.missing.parent)}, and the text was read from a page that existed. It may have been moved, renamed or deleted. Nothing was written.`);
    const made = await createPage(f, target.missing, text, key);
    if (made) return made;
    throw new NotesPageError('page_changed', `Somebody else created "${target.missing.name}" in ${shown(target.missing.parent)} at the same moment. Nothing was written. Read the page and repeat your change.`);
  }
  const { at } = target;
  if (id !== undefined && id !== at.id) throw new NotesPageError('other_page', `The text was read from another page (${id}), not from ${shown(at)}. Nothing was written.`);

  const expected = options.replace === true ? undefined : options.etag ?? version;
  const put = async (precondition: Record<string, string>): Promise<NotesWritten> => {
    const call = f.call('PUT', `/nodes/${at.id}/document`, { headers: precondition, body: { markdown: text }, ...(options.removeMissing ? { query: { removeMissing: '1' } } : {}) });
    const { data, etag } = await change(f, 'the text was stored', undefined, () => f.t.request(call));
    const { blockCounts } = (data ?? {}) as Pick<NotesWritten, 'blockCounts'>;
    return { ...at, created: false, ...(etag !== undefined ? { etag } : {}), ...repairsOf(data), ...(blockCounts ? { blockCounts } : {}) };
  };
  if (options.replace === true) return put({});
  try {
    return await put(typeof expected === 'string' ? { 'If-Match': expected } : { 'If-None-Match': '*' });
  } catch (e) {
    const facts = factsOf(e);
    if (facts.status !== 412) throw e;
    const now = await f.t.request(f.call('GET', `/nodes/${at.id}/document`, { text: true, query: { output: 'md', markers: '1' } }));
    const stored = typeof now.data === 'string' ? now.data : '';
    // An earlier try was stored and its answer was lost: this one meets the version of the first. What was to be there is there.
    if (stored.trim() === text.trim()) return { ...at, created: false, ...(now.etag !== undefined ? { etag: now.etag } : {}) };
    if (expected !== undefined) throw changed(at);
    // Opened in the app and left empty: there is no text to lose.
    if (stored.trim() === '' && now.etag !== undefined) {
      return put({ 'If-Match': now.etag }).catch((again: unknown) => { throw factsOf(again).status === 412 ? changed(at) : again; });
    }
    throw new NotesPageError('version_required', `${shown(at)} already has a text, and yours does not say which version it replaces. Nothing was written. Read the page for editing and send that text back with your changes, or replace it whatever it holds.`);
  }
}

export async function appendToPage(f: NotesFinder, page: string, given: string, options: NotesAppendOptions = {}): Promise<NotesWritten & { blocks: string[] }> {
  if (typeof given !== 'string') throw new ValidationError('The text must be a string', 'markdown');
  const key = givenKey(options.idempotencyKey) ?? randomKey();
  const { text } = takeLine(given);
  if (text.trim() === '') throw new NotesPageError('empty_text', 'The text is empty. Nothing was added.');
  checkLength(text);
  await f.needs('document-markdown');
  let at: NotesPlace;
  let created = false;
  if (options.create === true) {
    const target = await pageOrPlace(f, page);
    if ('missing' in target) {
      // First the page, then the text under the caller's key: a repeat finds the page and adds nothing twice.
      const made = await createPage(f, target.missing, undefined);
      created = made !== undefined;
      // Undefined: somebody made it with a text at the same moment, and this one goes under theirs.
      at = made ?? await f.find(page, WITH_TEXT);
    } else at = target.at;
  } else at = await f.find(page, WITH_TEXT);
  const call = f.call('POST', `/nodes/${at.id}/document/append`, { body: { markdown: text } });
  const { data, etag } = await change(f, 'the text was added', key, () => sendKeyed(f.t, call, key)).catch((e: unknown) => {
    // The new page stays when its text is refused, so the caller has to hear of it.
    if (created && e !== null && typeof e === 'object') (e as { createdPage?: NotesPlace }).createdPage = at;
    throw e;
  });
  return { ...at, created, ...(etag !== undefined ? { etag } : {}), ...repairsOf(data), blocks: (data as { appendedBlockIds?: string[] } | null)?.appendedBlockIds ?? [] };
}

export interface NotesEditOptions extends NotesPageOptions {
  /** Reuse this key and the same edits after a lost answer. Defaults to a fresh key per call. */
  idempotencyKey?: string;
}

export interface NotesUndoOptions extends NotesPageOptions {
  /** Required to take back an undo. Otherwise the latest edit is selected. */
  editId?: string;
}

export type NotesEdited = NotesPlace & NotesDocumentEditResponse['data'];

async function applyEdit(f: NotesFinder, at: NotesPlace, call: NotesCall, key: string, editId: string | undefined, onBusy?: () => void): Promise<NotesEdited> {
  f.signal?.throwIfAborted();
  try {
    const { data } = await sendKeyed(f.t, call, key, onBusy, true);
    return { ...at, ...data as NotesDocumentEditResponse['data'] };
  } catch (e) {
    if (f.signal?.aborted) {
      const reason = f.signal.reason;
      throw Object.assign(new Error(reason?.message ?? String(reason), { cause: reason }), {
        name: reason?.name ?? 'AbortError', code: reason?.code, idempotencyKey: key, pageId: at.id, editId,
      });
    }
    if (!unanswered(e, true)) throw e;
    const what = editId === undefined ? 'the page was edited' : 'the edit was undone';
    const again = editId === undefined ? `the same edits and idempotency key ${key}` : `editId ${editId}`;
    throw new NotesPageError('outcome_unknown', `No answer came, so it is not known whether ${what}. Repeat the same call with ${again}.`, {
      pageId: at.id, ...(editId !== undefined ? { editId } : {}), idempotencyKey: key, cause: e,
    });
  }
}

export async function editPage(f: NotesFinder, page: string, body: NotesDocumentEditRequest, options: NotesEditOptions = {}, onBusy?: () => void): Promise<NotesEdited> {
  const key = givenKey(options.idempotencyKey) ?? randomKey();
  const at = await f.find(page, WITH_TEXT);
  const call = f.call('POST', `/nodes/${at.id}/document/edits`, { body: structuredClone({ ...body }) });
  return applyEdit(f, at, call, key, undefined, onBusy);
}

export async function undoPageEdit(f: NotesFinder, page: string, options: NotesUndoOptions = {}, onBusy?: () => void): Promise<NotesEdited> {
  const at = await f.find(page, WITH_TEXT);
  const path = `/nodes/${at.id}/document`;
  let id = options.editId;
  if (id === undefined) {
    const { lastEdit } = await f.get<{ lastEdit: { editId: string; undoes: string | null } | null }>(path);
    if (lastEdit === undefined) throw f.tooOld();
    if (lastEdit === null) throw new NotesPageError('no_edit', 'There is no edit to undo on this page.', { pageId: at.id });
    id = lastEdit.editId;
    if (lastEdit.undoes != null) {
      throw new NotesPageError('already_undone', 'The last edit on this page was taken back already.', { pageId: at.id, editId: id });
    }
    // Even when canUndo is false, ask for the server's comparison of the changed blocks.
  }
  if (typeof id !== 'string' || !id.trim() || /^\.{1,2}$/.test(id)) throw new ValidationError('Give an edit ID.', 'editId');
  const call = f.call('POST', `${path}/edits/${encodeURIComponent(id)}/undo`);
  return applyEdit(f, at, call, `undo-${id}`, id, onBusy);
}

/** A move whose ids are settled: what was shown to a person is what is moved, whatever happens to the paths meanwhile. */
export interface NotesMovePlan {
  at: NotesPlace;
  target: NotesPlace;
  /** Only what would happen. */
  look(): Promise<NotesMoved>;
  /** Move it. Refused with `new_readers` when people could read it there who are not allowed to. */
  go(allowNewReaders: NotesMoveOptions['allowNewReaders']): Promise<NotesMoved>;
}

/** For a change that a repeated call may find done, and then refuses. */
export const LOOK_FIRST = 'Look before you repeat it.';

export async function planMove(f: NotesFinder, page: string, to: string, options: NotesMoveOptions = {}): Promise<NotesMovePlan> {
  if (options.before !== undefined && options.after !== undefined) throw new ValidationError('Give before or after, not both', 'before');
  await f.needs('move');
  const at = await f.find(page);
  const target = await f.find(to);
  const beside: Record<string, string> = {};
  for (const side of ['before', 'after'] as const) {
    if (options[side] !== undefined) beside[side] = (await f.find(options[side], undefined, target)).id;
  }
  type Answer = { moved: boolean; previous?: NotesMoved['previous']; gainedReaders?: string[]; lostReaders?: string[] };
  // The server refuses when it is not in fromParentId any more.
  const body = { parentId: target.id, ...beside, ...(at.parentId ? { fromParentId: at.parentId } : {}) };
  const send = async (dryRun: boolean): Promise<NotesMoved> => {
    const post = () => sendKeyed(f.t, f.call('POST', `/nodes/${at.id}/move`, { body: { ...body, ...(dryRun ? { dryRun } : {}) } }), randomKey());
    const data = (await (dryRun ? post() : change(f, `${shown(at)} was moved`, undefined, post, LOOK_FIRST))).data as Answer;
    const from = at.parentId === null ? null : { id: at.parentId, path: at.path.slice(0, at.path.length - escapeStep(at.name).length - 1) };
    return {
      ...at, path: `${target.path}/${escapeStep(at.name)}`, parentId: target.id, moved: data.moved && !dryRun,
      from, previous: data.previous ?? { parentId: at.parentId }, gainedReaders: data.gainedReaders ?? [], lostReaders: data.lostReaders ?? [],
    };
  };
  return {
    at, target,
    look: () => send(true),
    go: async (allowed) => {
      if (allowed !== true) {
        const { gainedReaders } = await send(true);
        const known = new Set(Array.isArray(allowed) ? allowed : []);
        if (gainedReaders.some((id) => !known.has(id))) {
          throw new NotesPageError('new_readers', `In ${shown(target)} ${gainedReaders.length === 1 ? '1 more person' : `${gainedReaders.length} more people`} could read ${shown(at)}. Nothing was moved.`, { readers: gainedReaders });
        }
      }
      return send(false);
    },
  };
}

export async function movePage(f: NotesFinder, page: string, to: string, options: NotesMoveOptions = {}): Promise<NotesMoved> {
  const plan = await planMove(f, page, to, options);
  return options.dryRun === true ? plan.look() : plan.go(options.allowNewReaders);
}

// ─── box.notes.pages ──────────────────────────────────────────────────────────

/** Pages by id or by path. `page` is an id, a path such as `Work/Plans/Roadmap`, or a name that only one page has. */
export interface NotesPages {
  /** The text of a page or database entry as Markdown. */
  read(page: string, options?: NotesReadOptions): Promise<NotesPageText>;
  /**
   * Replace the text of a page. When only the last name of the path is missing, the page is made there.
   * Rejects with NotesPageError `page_changed` when somebody changed it since it was read, and `version_required` when
   * the page has a text and neither the text nor `etag` says which version it replaces. `outcome_unknown` means that no
   * answer came: repeat the call.
   */
  write(page: string, markdown: string, options?: NotesWriteOptions): Promise<NotesWritten>;
  /**
   * Add Markdown at the end of a page. `blocks` holds the ids of the new blocks. Rejects with NotesPageError
   * `outcome_unknown` when no answer came: repeat the call with the `idempotencyKey` of the error.
   */
  append(page: string, markdown: string, options?: NotesAppendOptions): Promise<NotesWritten & { blocks: string[] }>;
  /**
   * Apply the edits together. Wait up to 30 seconds while somebody is typing or an answer is lost.
   * New words are Markdown, except in code, where they stay as they are. Elsewhere a backslash keeps a sign as text.
   * Words that would start a heading or a list item are refused (`text_is_block`): read with `edit: true` and use write().
   * After outcome_unknown repeat with the error's idempotencyKey. Pass signal to cancel. After sending, the abort error carries pageId and idempotencyKey.
   */
  edit(page: string, body: NotesDocumentEditRequest, options?: NotesEditOptions): Promise<NotesEdited>;
  /**
   * Take back the latest edit, waiting as for edit(). An undo requires an explicit editId to take it back.
   * Repeat with the same editId after a lost answer. After sending, cancellation returns pageId, editId and idempotencyKey on the abort error.
   */
  undo(page: string, options?: NotesUndoOptions): Promise<NotesEdited>;
  /**
   * Move a page, folder, database or file into another place, with everything in it. Rejects with NotesPageError
   * `new_readers`, before anything is moved, when more people could read it there, unless `allowNewReaders` is true, and
   * `outcome_unknown` when no answer came: look where it is before you move it again.
   */
  move(page: string, to: string, options?: NotesMoveOptions): Promise<NotesMoved>;
}

declare module '../generated/notes/notes.service.js' {
  interface NotesService {
    readonly pages: NotesPages;
  }
}

interface ServiceInternals {
  http: { request(method: string, path: string, data?: Record<string, unknown>): Promise<{ data: unknown; etag?: string }> };
  buildTemplateUrl(path: string, vars: Record<string, string | number | undefined>): string;
}

const sdkTransport = (svc: ServiceInternals): NotesTransport => ({
  request: ({ method, path, query, headers, body, text, signal, attemptTimeoutMs }) => svc.http.request(method, svc.buildTemplateUrl(path, {}), {
    ...(query ? { query } : {}), ...(headers ? { headers } : {}), ...(body ? { body } : {}), ...(signal ? { signal } : {}),
    // A 412 or a page_changed must come from the server as it is now, and the version is in a header.
    cache: false, answersEtag: true, bodyAsData: true,
    ...(text ? { responseType: 'text' } : {}),
    ...(headers?.['X-Idempotency-Key'] ? { idempotencyKeyHeader: 'X-Idempotency-Key' } : {}),
    ...(attemptTimeoutMs !== undefined ? { timeoutMs: attemptTimeoutMs, retries: 0, keyedInProgressWait: false } : {}),
    middlewareContext: { _kitNamespace: 'notes' },
  }),
});

function pagesOf(svc: ServiceInternals): NotesPages {
  const t = sdkTransport(svc);
  return {
    read: async (page, options = {}) => readPage(await NotesFinder.open(t, options.edit === true ? 'notes.pages.read() with edit' : 'notes.pages.read()', options), page, options.edit === true),
    write: async (page, markdown, options = {}) => writePage(await NotesFinder.open(t, 'notes.pages.write()', options), page, markdown, options),
    append: async (page, markdown, options = {}) => appendToPage(await NotesFinder.open(t, 'notes.pages.append()', options), page, markdown, options),
    edit: async (page, body, options = {}) => editPage(await NotesFinder.open(t, 'notes.pages.edit()', options), page, body, options),
    undo: async (page, options = {}) => undoPageEdit(await NotesFinder.open(t, 'notes.pages.undo()', options), page, options),
    move: async (page, to, options = {}) => movePage(await NotesFinder.open(t, 'notes.pages.move()', options), page, to, options),
  };
}

/** Put `pages` beside the generated sub-services of `client.notes`. A client that has it is left alone. */
export function installNotesPages(client: object): void {
  const notes = (client as { notes?: ServiceInternals & { pages?: NotesPages } }).notes;
  if (notes && !Object.prototype.hasOwnProperty.call(notes, 'pages')) notes.pages = pagesOf(notes);
}
