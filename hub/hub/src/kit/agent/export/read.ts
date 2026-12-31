import { catalogOf, delegatesOf, type Delegates, integer, logOf, object, str, taskOf, transcriptOf, usageOf, type Catalog, type Log, type Row, type Task, type Transcript, type Usage } from './answers.js';
import { empty, finish, logMessage, sessionDoc, taskDoc } from './model.js';
import { pages, queue } from './queue.js';
import type { ExportDoc, Options, Reads, Source } from './types.js';
import { initialize } from './secrets.js';

// A batch shares a cancellation signal and read limit. Bind routes per source if the target varies. Null retains the failed chat's position.
export async function readExports(sources: readonly Source[], routes: Reads | ((s: Source) => Reads), options: Options = {}) {
  const { read, progress } = queue(options);
  const routesFor = (s: Source) => typeof routes === 'function' ? routes(s) : routes;
  const time = options.exportedAt ?? new Date().toISOString();

  async function usage(d: ExportDoc, api: Reads) {
    const seen = new Set<number>();
    await pages<Usage>(cursor => read<Usage>(signal => api.usage(d.id, cursor, signal), usageOf),
      p => p.next_after_id, p => {
        // Totals already include every page. Never distribute a call by turn_id.
        d.usage ??= { items: [], totals: p.totals };
        const u = d.usage;
        u.totals = p.totals;
        const before = seen.size;
        for (const r of p.items) if (!seen.has(r.id)) {
          seen.add(r.id);
          u.items.push(r);
        }
        return seen.size - before;
      }, 'usage', d.missing);
  }

  async function tasks(d: ExportDoc, api: Reads) {
    const list = await read<Catalog>(signal => api.tasks(d.id, signal), catalogOf);
    if (!list) {
      d.missing.push({ code: 'failed', part: 'catalog' });
      return;
    }
    const ids = new Set(list.items.map(t => t.id));
    if (object(list.meta) && integer(list.meta.total) && list.meta.total !== ids.size) d.missing.push({ code: 'incomplete' });
    const results = await Promise.all(Array.from(ids, async tid => {
      const body = await read<Task>(signal => api.task(d.id, tid, signal), x => taskOf(x, d.id, tid));
      if (!body) return tid;
      progress(body.entries.length);
      return taskDoc(d, body);
    }));
    for (const result of results) {
      if (typeof result === 'string') d.missing.push({ code: 'failed', part: 'task', id: result });
      else d.helpers.push(result);
    }
  }

  async function loadSession(s: Source) {
    const api = routesFor(s);
    const body = await read<Transcript>(signal => api.transcript(s.id, signal), x => transcriptOf(x, s.id, s.realm));
    if (!body) return null;
    const d = sessionDoc(s, time, body, options.senders);
    if (options.helpers === false) d.missing.push({ code: 'noHelpers' });
    progress(d.messages.length, sources.length === 1 && options.helpers === false);
    await Promise.all([usage(d, api), options.helpers !== false && tasks(d, api)]);
    return finish(d);
  }

  // The same delegate can occur on multiple pages or in more than one selected chat.
  const sessions = new Map<string, Promise<ExportDoc | null>>();
  function session(s: Source) {
    const key = JSON.stringify([s.computer, s.realm, s.id]);
    let saved = sessions.get(key);
    if (!saved) {
      saved = loadSession(s);
      sessions.set(key, saved);
    }
    return saved;
  }

  async function bot(s: Source) {
    const api = routesFor(s);
    const d = empty(s, time);
    d.bot ||= d.title;
    if (!options.archive) d.missing.push({ code: 'noArchive' });
    if (options.helpers === false) d.missing.push({ code: 'noHelpers' });
    const seen = new Set<number>();
    const delegates = new Map<string, string>();
    async function log(archive: boolean) {
      const messages: ExportDoc['messages'] = [];
      const ok = await pages<Log>(cursor => read<Log>(signal => archive
        ? api.archive(s.id, cursor, 500, signal) : api.log(s.id, cursor, 500, signal), logOf),
      p => p.next_since, p => {
        const before = seen.size;
        for (const row of p.items) {
          if (seen.has(row.seq)) continue;
          seen.add(row.seq);
          messages.push(logMessage(d, row, archive));
          // A reply names the Bot's own session. Only an event or delegate reference names a helper.
          const from: Row = object(row.from) ? row.from : {};
          const sid = from.kind === 'delegate' ? str(from.id) || str(row.session_id)
            : row.role === 'event' || row.delegate_title ? str(row.session_id) : '';
          if (sid && (!delegates.has(sid) || row.delegate_title)) delegates.set(sid, str(row.delegate_title));
        }
        progress(seen.size - before);
        return seen.size - before;
      }, archive ? 'archive' : 'log', d.missing);
      return ok ? messages : null;
    }
    const live = await log(false);
    if (!live) return null;
    const archived = options.archive ? await log(true) : null;
    d.messages = archived ? archived.concat(live) : live;
    if (options.helpers !== false && api.delegates) {
      // The log names only the agents that reported something. The Bot's own list has them all, the finished ones too.
      const list = await read<Delegates>(signal => api.delegates!(s.id, signal), delegatesOf);
      if (!list) d.missing.push({ code: 'failed', part: 'catalog' });
      for (const row of list?.items ?? []) if (str(row.title) || !delegates.has(row.session_id)) delegates.set(row.session_id, str(row.title));
    }
    if (options.helpers !== false) {
      const children = await Promise.all(Array.from(delegates, async ([id, name]) =>
        await session({ id, kind: 'task', computer: s.computer, realm: s.realm, bot: d.bot,
          title: name || undefined, agent: name || undefined }) ?? id));
      for (const child of children) {
        if (typeof child === 'string') d.missing.push({ code: 'failed', part: 'helper', id: delegates.get(child) || child });
        else d.helpers.push(child);
      }
    }
    return finish(d);
  }

  const bots = new Map<string, Promise<ExportDoc | null>>();
  const docs = await Promise.all(sources.map(s => {
    if (s.kind !== 'bot') return session(s);
    const key = JSON.stringify([s.computer, s.realm, s.id]);
    const saved = bots.get(key) ?? bot(s);
    bots.set(key, saved);
    return saved;
  }));
  progress(0, true);
  return docs.map(d => d && initialize(d, options.words));
}

export async function readExport(source: Source, reads: Reads, options?: Options): Promise<ExportDoc | null> {
  return (await readExports([source], reads, options))[0] ?? null;
}

export type Get = (path: string, query: Record<string, number>, signal: AbortSignal) => Promise<unknown>;

export function readsOf(get: Get): Reads {
  const session = (id: string) => '/api/v1/agent/sessions/' + encodeURIComponent(id);
  async function body<T>(path: string, query: Record<string, number>, signal: AbortSignal, valid: (x: unknown) => x is T) {
    const x = await get(path, query, signal);
    if (!valid(x)) throw new TypeError(path);
    return x;
  }
  const log = (part: 'log' | 'archive'): Reads['log'] => (id, since, limit, signal) =>
    body('/api/v1/agent/bots/' + encodeURIComponent(id) + '/' + part, { since, limit }, signal, logOf);
  return {
    transcript: (id, signal) => body(session(id) + '/transcript', {}, signal,
      (x): x is Transcript => object(x) && transcriptOf(x, id, str(x.realm))),
    tasks: (id, signal) => body(session(id) + '/tasks', {}, signal, catalogOf),
    task: (id, tid, signal) => body(session(id) + '/tasks/' + encodeURIComponent(tid) + '/transcript', {}, signal,
      (x): x is Task => taskOf(x, id, tid)),
    usage: (id, after_id, signal) => body(session(id) + '/usage', { after_id }, signal, usageOf),
    log: log('log'), archive: log('archive'),
  };
}
