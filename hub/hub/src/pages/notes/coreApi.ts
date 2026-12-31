// The real Api: every call is one declared route sent through core's api() to a computer's Notes. Reads are
// always fresh; the create is sent once and never resent (a lost answer is read back by the flow).
import { api, capture, download, errorInfo, reachOf, outcomeOf, resumableStream, save, type CallInput, type Route, type Target } from '@core';
import type { NotesApi, Settled } from './api';
import { viewEvent } from './aware';
import { FIND_EACH, FIND_TYPES, parseHits, parseNotebooks, type FoundOn, type Notebook } from './find';
import { MD_BYTES, RECENT, RECENT_MANY,capsRefused, capsState, clean, fileName, hasFeature, parseLinks, parseMe, parseRecent, retryDelay, stateOf, unusedNotebook } from './logic';
import { routes } from './routes';
import { parseSections } from './sections';
import type { Computer, Loaded, NotesState, Rejection } from './types';

export const targetOf = (c: Computer): Target => ({ project: { id: c.projectId }, container: { id: c.id, ...(c.serverName ? { server_name: c.serverName } : {}) } });

/** Notes sends something every 15 s on the stream of open pages; one silent for three times that is dead. */
const VIEWS_IDLE_MS = 45_000;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function call(route: Route, input: CallInput, change = false): Promise<Settled> {
  try {
    return { ok: true, body: (await api(route, input)) ?? {} };
  } catch (e) {
    const k = outcomeOf(e, change);
    return { ok: false, err: { ...(e && typeof e === 'object' ? (e as Rejection) : {}), notSent: k === 'not_sent', pending: k === 'pending', stale: k === 'stale' } };
  }
}

/** A read; one busy answer with a short Retry-After is waited out once. */
async function read(route: Route, input: CallInput): Promise<Settled> {
  let r = await call(route, input);
  if (!r.ok && stateOf(r.err) === 'busy') {
    const d = retryDelay(r.err);
    if (d !== null) {
      await wait(d);
      r = await call(route, input);
    }
  }
  return r;
}

/** A refused read as the computer's state; null when the read was dropped. */
function failed(s: NotesState, rejection: Rejection): Loaded | null {
  if (s === 'dropped') return null;
  // The Notes response can include private data. Keep only support facts and the transport verdict.
  return { state: s === 'ok' ? 'unexpected' : s, readError: errorInfo(rejection), noReply: reachOf(rejection) === 'unreachable' };
}

/** How long the notebooks of a computer count as known while words are typed. */
const BOOKS_MS = 60_000;
interface Books { list: readonly Notebook[]; usual: string }

/** The notebooks to search on one computer. Its capabilities come first: they say whether Notes has the search, and asking an unused Notes
 *  for anything else could open its notebook. */
async function booksOf(target: Target): Promise<Books | FoundOn> {
  const caps = await read(routes.caps, { target });
  if (!caps.ok) return { state: capsRefused(caps.err) === 'older' ? 'titles' : 'away' };
  const state = capsState(caps.body);
  if (state === 'unused') return { state: 'ok', hits: [], more: false, partial: false };
  if (state === 'unexpected') return { state: 'away' };
  if (!hasFeature(caps.body, 'search')) return { state: 'titles' };
  const [meR, listR] = await Promise.all([read(routes.me, { target }), read(routes.notebooks, { target })]);
  const me = meR.ok ? parseMe(meR.body) : null;
  const list = listR.ok ? parseNotebooks(listR.body) : null;
  return me && list ? { list, usual: me.notebookId } : { state: 'away' };
}

export function coreApi(): NotesApi {
  const books = new Map<string, { at: number; books: Books }>();
  return {
    async find(c, q): Promise<FoundOn> {
      const target = targetOf(c);
      // Known for this account, realm and address of the computer only.
      const at = [capture().gen, c.id, c.projectId, c.serverName].join(' ');
      const kept = books.get(at);
      const known = kept && Date.now() - kept.at < BOOKS_MS ? kept.books : await booksOf(target);
      if ('state' in known) return known;
      if (known !== kept?.books) books.set(at, { at: Date.now(), books: known });
      const said = await Promise.all(known.list.flatMap((nb) => FIND_TYPES.map(async (type) => {
        const r = await read(routes.search, { target, params: { nb: nb.id }, query: { q, type, limit: FIND_EACH } });
        return r.ok ? parseHits(r.body, c, nb, nb.id === known.usual) : null;
      })));
      const good = said.filter((x) => x !== null);
      // A notebook may be gone since: the next search asks again which there are.
      if (good.length < said.length) books.delete(at);
      if (said.length && !good.length) return { state: 'away' };
      return { state: 'ok', hits: good.flatMap((x) => x.hits), more: good.some((x) => x.more), partial: good.length < said.length || good.some((x) => x.partial) };
    },
    async load(c, purpose): Promise<Loaded | null> {
      const target = targetOf(c);
      let moves: boolean | undefined;
      let trash = false;
      let views = false;
      let writers: boolean | undefined;
      let limit = RECENT;
      if (purpose !== 'create') {
        const caps = await read(routes.caps, { target });
        if (!caps.ok) return failed(capsRefused(caps.err), caps.err);
        const cs = capsState(caps.body);
        views = hasFeature(caps.body, 'views');
        if (cs === 'unused') return unusedNotebook(views);
        if (cs !== 'ok') return { state: cs };
        moves = hasFeature(caps.body, 'move');
        trash = hasFeature(caps.body, 'trash');
        writers = hasFeature(caps.body, 'writers');
        if (hasFeature(caps.body, 'recent-since')) limit = RECENT_MANY;
      }
      const meR = await read(routes.me, { target });
      if (!meR.ok) {
        return failed(stateOf(meR.err), meR.err);
      }
      const me = parseMe(meR.body);
      if (!me) return { state: 'unexpected' };
      const rec = await read(routes.recent, { target, params: { nb: me.notebookId }, query: { limit } });
      if (!rec.ok) {
        return failed(stateOf(rec.err), rec.err);
      }
      const recent = parseRecent(rec.body, me);
      if (recent && recent.items.length >= limit) recent.more = true;
      return recent ? { state: 'ok', me, recent, trash, views, ...(moves === undefined ? {} : { moves }), ...(writers === undefined ? {} : { writers }) } : { state: 'unexpected' };
    },
    send: (c, nb, body) => call(routes.create, { target: targetOf(c), params: { nb }, body }, true),
    node: (c, nb, sent) => call(routes.node, { target: targetOf(c), params: { nb, id: sent.id } }),
    remove: (c, nb, id) => call(routes.remove, { target: targetOf(c), params: { nb, id } }, true),
    present: (c, nb, id) => call(routes.node, { target: targetOf(c), params: { nb, id } }),
    views(c, nb, label, on) {
      const s = resumableStream(routes.views, {
        target: targetOf(c),
        params: { nb },
        query: { label },
        // Notes keeps no history: every connection starts with a snapshot of what is open now.
        keys: { since: 'since', incarnation: null },
        idleMs: VIEWS_IDLE_MS,
        onEvent: (name, data) => {
          const e = viewEvent(name, data);
          if (e) on(e);
        },
        onState: (x) => {
          if (x.state === 'connecting' || x.state === 'reconnecting' || x.state === 'paused') on({ k: 'lost' });
          else if (x.state === 'closed' && x.reason !== 'aborted') on({ k: 'refused' });
        },
      });
      if (s.refused && s.refused !== 'STALE' && s.refused !== 'ABORTED') on({ k: 'refused' });
      return s.close;
    },
    async sections(c, me) {
      const r = await read(routes.sections, { target: targetOf(c), params: { nb: me.notebookId }, query: { type: 'section', limit: 100 } });
      return r.ok ? parseSections(r.body, me) : null;
    },
    addSection: (c, nb, body) => call(routes.create, { target: targetOf(c), params: { nb }, body }, true),
    move: (c, nb, id, body) => call(routes.move, { target: targetOf(c), params: { nb, id }, body }, !body.dryRun),
    async people(c, nb, section) {
      const r = await read(routes.people, { target: targetOf(c), params: { nb, id: section } });
      const list = r.ok ? (r.body as { collaborators?: unknown }).collaborators : null;
      return Object.fromEntries((Array.isArray(list) ? list : []).flatMap((p: { userId?: unknown; name?: unknown; username?: unknown } | null) => {
        const name = clean(p?.name, 40) || clean(p?.username, 40);
        return typeof p?.userId === 'string' && name ? [[p.userId, name]] : [];
      }));
    },
    async linked(c, nb, id) {
      const ask = (direction: 'in' | 'out') => call(routes.links, { target: targetOf(c), params: { nb, id }, query: { direction, limit: 20 } });
      const [into, out] = await Promise.all([ask('in'), ask('out')]);
      if (!into.ok && !out.ok) return null;
      const list = [...(into.ok ? parseLinks(into.body, 'in') : []), ...(out.ok ? parseLinks(out.body, 'out') : [])];
      // Two pages that link to each other are one row.
      return list.filter((n, i) => n.id !== id && list.findIndex((m) => m.id === n.id) === i);
    },
    async text(c, nb, id) {
      try {
        const r = await download(routes.document, { target: targetOf(c), params: { nb, id }, query: { output: 'md' }, maxBytes: MD_BYTES });
        return { ok: true, text: await new Blob(r.parts).text() };
      } catch (e) {
        return outcomeOf(e) === 'stale' ? null : { ok: false, err: e };
      }
    },
    async download(c, nb, n) {
      try {
        const r = await download(routes.document, { target: targetOf(c), params: { nb, id: n.id }, query: { output: 'md' }, maxBytes: MD_BYTES });
        const s = save(fileName(n.title), r.parts, { maxBytes: MD_BYTES });
        return 'ok' in s ? 'saved' : 'failed';
      } catch (e) {
        const k = outcomeOf(e);
        if (k === 'stale') return 'dropped';
        return (e as Rejection)?.kind === 'too_large' ? 'tooBig' : 'failed';
      }
    },
  };
}
