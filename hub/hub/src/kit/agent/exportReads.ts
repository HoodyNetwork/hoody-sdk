import { agent, api, computersList, computersPageOf, defineRoute, queryClient, realmLabel, type Ctx, type Target } from '@core';
import { catalogOf, delegatesOf, logOf, readExports, taskOf, transcriptOf, usageOf, type ExportDoc, type Reads, type Source } from './export';
import { explainReplies, storedSenders } from './exportMessages';
import { exportWords } from './exportWords';
import type { Batch } from './exportOutput';

export interface ChatSelection {
  target: Target;
  id: string;
  kind: Source['kind'];
  realm: string;
  title: string;
  bot?: string;
}

const task = defineRoute({ method: 'GET', path: '/sessions/:id/tasks/:tid/transcript', scope: 'agent', maxBytes: 16777216 });
export const exportRoutes = {
  // limit 0: the whole list, the finished agents with the open ones.
  delegates: defineRoute({ method: 'GET', path: '/bots/:id/delegates', scope: 'agent', realm: 'bot', query: ['limit'] }),
  log: defineRoute({ method: 'GET', path: '/bots/:id/log', scope: 'agent', realm: 'bot', query: ['since', 'limit'] }),
  archive: defineRoute({ method: 'GET', path: '/bots/:id/archive', scope: 'agent', realm: 'bot', query: ['since', 'limit'] }),
};

/** An answer arrived, but not in a form the export can read. Not a TypeError: the kit takes that for a lost connection. */
export class UnreadableAnswer extends Error {
  override readonly name = 'UnreadableAnswer';
}

async function checked<T>(call: Promise<unknown>, valid: (x: unknown) => x is T): Promise<T> {
  const body = await call;
  if (!valid(body)) throw new UnreadableAnswer('Invalid chat response');
  return body;
}

function routes(ctx: Ctx, target: Target, realm: string, failed: (error: unknown) => void): Reads {
  const input = (id: string, signal: AbortSignal) => ({ ctx, target, realm, signal, params: { id } });
  const log = (key: 'log' | 'archive'): Reads['log'] => (id, since, limit, signal) =>
    checked(api(exportRoutes[key], { ...input(id, signal), query: { since, limit } }), logOf)
      .catch(error => { if (key === 'log') failed(error); throw error; });
  return {
    async transcript(id, signal) {
      try {
        const result = await api(agent.sessionRoutes.transcript, input(id, signal)) as { status: number; body: unknown };
        if (result.status !== 200 || !transcriptOf(result.body, id, realm)) throw new UnreadableAnswer('Invalid transcript');
        return result.body;
      } catch (error) { failed(error); throw error; }
    },
    tasks: (id, signal) => checked(api(agent.autoReviewRoutes.tasks, input(id, signal)), catalogOf),
    task: async (id, tid, signal) => {
      const body = await api(task, { ...input(id, signal), params: { id, tid } });
      if (!taskOf(body, id, tid)) throw new TypeError('Invalid task');
      return body;
    },
    usage: (id, after_id, signal) => checked(api(agent.usageRoutes.session, { ...input(id, signal), query: { after_id } }), usageOf),
    log: log('log'), archive: log('archive'),
    delegates: (id, signal) => checked(api(exportRoutes.delegates, { ...input(id, signal), query: { limit: 0 } }), delegatesOf),
  };
}

// kitSend rejects an oversized successful answer before parsing JSON.
// A server error (including HTTP 413) is a different failure.
function overLimit(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const { kind, code, status } = error as Record<string, unknown>;
  return kind === 'too_large' && code === 'too_large' && typeof status === 'number' && Number.isInteger(status) && status >= 200 && status < 300;
}

// The target supplies the id. Its server_name routes calls and can be shared
// by many computers. Use only rows already cached for this account and realm.
function computerNames() {
  const names = new Map<string, string>();
  const key = computersList.key(undefined);
  const queryKey = key.slice(0, key.indexOf(computersList.route.id) + 1);
  for (const [, raw] of queryClient.getQueriesData({ queryKey })) {
    if (raw === undefined) continue;
    try {
      for (const row of computersPageOf(raw).rows) {
        if (typeof row?.id === 'string' && typeof row.name === 'string' && row.name.trim()) names.set(row.id, row.name);
      }
    } catch {
      // An unreadable computer list does not prevent a transcript export.
    }
  }
  return names;
}

export async function readSelection(chats: readonly ChatSelection[], ctx: Ctx, signal: AbortSignal,
  progress: (count: number) => void): Promise<Batch> {
  const words = exportWords();
  const names = computerNames();
  const targets = new Map(chats.map(c => [c.target.container.id, c.target]));
  const sources = chats.map(({ target, ...chat }) => ({ ...chat, computer: target.container.id }));
  const identity = (s: Source) => JSON.stringify([s.kind === 'bot', s.computer, s.realm, s.id]);
  const failures = new Map<string, unknown>();
  const results = await readExports(sources, s => routes(ctx, targets.get(s.computer)!, s.realm,
    error => failures.set(identity(s), error)), {
    signal, progress, archive: true, words, retry: error => !overLimit(error),
    senders: storedSenders(chats.length === 1 ? chats[0]?.bot : undefined),
  });
  const docs = results.flatMap(d => d ? [d] : []);
  const unread = sources.flatMap((s, i) => {
    if (results[i]) return [];
    const tooLarge = s.kind !== 'bot' && overLimit(failures.get(identity(s)));
    return [{ title: s.title || words.untitled, reason: tooLarge ? words.tooLarge : words.unreadChat }];
  });
  if (!docs.length && !sources.some(s => s.kind !== 'bot' && overLimit(failures.get(identity(s))))) {
    throw failures.values().next().value ?? new UnreadableAnswer('No transcript');
  }
  function describe(doc: ExportDoc) {
    doc.computerName = names.get(doc.computer);
    const label = realmLabel(doc.realm);
    if (label.kind === 'alias') doc.realmName = label.text;
    for (const helper of doc.helpers) describe(helper);
  }
  for (const doc of new Set(docs)) {
    describe(doc);
    explainReplies(doc, words);
  }
  return { docs, unread, words };
}
