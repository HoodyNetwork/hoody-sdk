// chat-work.ts: the computer a chat's work runs on. A chat lives on one computer's agent; a task given to an agent may work on another
// one, and then its row names that one (`computer_id`; the agent leaves its own computer out).
//
//   - useChatWork(chat) reads the chat's own row once and answers `work`: 'own' (it works where it lives), a computer (the other one,
//     from the computer list), or null while that is not known: being read, the read failed, or a computer this list does not hold.
//   - An agent that says twice that it has no row of the chat (404 not_found) says nothing against its own computer: 'own'. It is asked
//     again all the same, so a row that comes later counts. Any other 404 (a proxy, an agent without this route) is no answer.
//   - A read that failed is asked again after a pause that grows to five minutes, never before the answer's Retry-After, not while the
//     computer asks for a password (agent-backoff.ts) and not while the page is hidden. Once the pauses are through it is asked no
//     more: each question starts an agent that went to rest, or keeps it from resting. A refusal (401, 403) is not asked again at all.
//     Only a missing login of the computer goes on: its address answers that itself, and the login may be given meanwhile.
//   - `again`: there once the asking has stopped without an answer; a press asks anew. Opening the chat again does too.
import { useCallback, useEffect, useRef, useState } from 'react';
import { agentHeld, AUTH_REQUIRED, useAgentBackoffRev } from './agent-backoff';
import { agentRoutes } from './agent/routes';
import { useVisible } from './chat-attention.web';
import { sessionAnswerOf } from './chat-lists';
import { COMPUTER_LOGIN } from './computer-login';
import { useComputersAll } from './power';
import { coreSource } from './source';

export interface ChatWorkAt { readonly project: string; readonly computer: string; readonly server: string; readonly realm: string; readonly sid: string }
export interface WorkComputer { readonly id: string; readonly project: string; readonly name: string; readonly server?: string }

/** A read that failed is asked again after these pauses: the computer may have been started since. */
const AGAIN_MS: readonly number[] = [15_000, 30_000, 60_000, 300_000];
const pause = (nth: number): number => AGAIN_MS[Math.min(Math.max(nth, 0), AGAIN_MS.length - 1)] as number;
/** The longest Retry-After that is waited for as it is. */
const DAY_MS = 86_400_000;
/** The first "no such chat" is asked again this soon: the row of a chat that just began can come a moment later. */
const SOON_MS = 2_000;

const source = coreSource('chatWork', {
  reads: {
    row: {
      route: agentRoutes.session,
      input: (p: ChatWorkAt) => ({ target: { project: { id: p.project }, container: { id: p.computer, server_name: p.server } }, realm: p.realm, params: { id: p.sid } }),
      select: (raw: unknown) => {
        const row = sessionAnswerOf(raw);
        if (!row) throw new Error('NOT_A_CHAT');
        return row.on ?? '';
      },
      // A chat never moves to another computer.
      staleTime: Infinity,
    },
  },
});

export interface ChatWork { readonly work: 'own' | WorkComputer | null; readonly again: (() => void) | null }

export function useChatWork(at: ChatWorkAt): ChatWork {
  const q = source.useQuery<string, ChatWorkAt>('row', at);
  const failed = q.isError && q.data === undefined;
  const missing = failed && q.error.status === 404 && q.error.code === 'not_found';
  const { refetch, errorUpdatedAt } = q;
  // When the agent first said that it has no row of this chat, and whether it said so again at another moment: a second place that
  // opens the chat asks at once, and two answers of one moment count as one. Once sure it stays so, whatever the clock does.
  const [none, setNone] = useState({ of: '', first: 0, sure: false });
  const of = `${at.project}/${at.computer}/${at.server}/${at.realm}/${at.sid}`;
  const sure = none.of === of && none.sure;
  useEffect(() => {
    if (missing) setNone((n) => (n.of === of ? { ...n, sure: n.sure || Math.abs(errorUpdatedAt - n.first) >= SOON_MS / 2 } : { of, first: errorUpdatedAt, sure: false }));
  }, [missing, errorUpdatedAt, of]);
  // How many failures this chat has seen here: each one makes the pause longer. `gone`: in one of them the agent had no row. The first
  // of those starts the pauses anew, so a computer that did not answer for a while and then has no row yet is asked again soon.
  const [tries, setTries] = useState({ of: '', at: 0, n: 0, gone: false });
  useEffect(() => {
    if (!failed) return;
    setTries((x) => {
      if (x.of !== of) return { of, at: errorUpdatedAt, n: 1, gone: missing };
      if (x.at === errorUpdatedAt) return x;
      return { of, at: errorUpdatedAt, n: missing && !x.gone ? 1 : x.n + 1, gone: x.gone || missing };
    });
  }, [failed, missing, errorUpdatedAt, of]);
  const visible = useVisible();
  useAgentBackoffRev();
  const rests = !visible || agentHeld({ project: { id: at.project }, container: { id: at.computer } });
  const soon = missing && !sure;
  // The quick second question of a chat without a row is no step of the pauses.
  const quick = none.of === of ? 1 : 0;
  const step = tries.of === of ? tries.n - 1 - quick : 0;
  const status = failed ? q.error.status : undefined;
  // Only a 401 makes the computer rest (agent-backoff.ts); a 403 for a login that does not reach this program is a refusal.
  const signIn = failed && status === 401 && (q.error.code === COMPUTER_LOGIN || q.error.code === AUTH_REQUIRED);
  const over = failed && !signIn && (status === 401 || status === 403 || (!soon && step >= AGAIN_MS.length));
  const asked = failed ? q.error.retryAfterMs : null;
  const wait = Math.max(soon ? SOON_MS : pause(step), Math.min(asked ?? 0, DAY_MS));
  useEffect(() => {
    if (!failed || over || rests) return undefined;
    // Counted from the answer: a page that was hidden longer than the pause asks as it is shown again.
    const timer = setTimeout(() => void refetch(), Math.min(wait, Math.max(0, errorUpdatedAt + wait - Date.now())));
    return () => clearTimeout(timer);
  }, [failed, over, rests, wait, errorUpdatedAt, refetch]);
  const on = q.data ?? '';
  const other = on !== '' && on !== at.computer;
  const list = useComputersAll({ enabled: other, throughId: on });
  const row = list.rows?.find((r) => r.id === on);
  // The list that names the other computer could not be read: asked again by itself, at the same pace and with the same regard for a
  // refusal and for the time the answer names.
  const why = list.error as { status?: number | null; retryAfterMs?: number | null; retryAfter?: number | null } | null | undefined;
  // A list that had an answer before stays failed while it is read again: that question is waited for first.
  const lost = other && list.failed && !row && !list.refreshing && !list.paused;
  const named = why?.retryAfterMs ?? (why?.retryAfter ?? 0) * 1000;
  const [listAsks, setListAsks] = useState(0);
  const listOver = lost && (why?.status === 401 || why?.status === 403 || listAsks >= AGAIN_MS.length);
  const readList = useRef(list.retry);
  useEffect(() => { readList.current = list.retry; });
  useEffect(() => {
    if (!lost || listOver || !visible) return undefined;
    const timer = setTimeout(() => { setListAsks((n) => n + 1); readList.current(); }, Math.max(pause(listAsks), Math.min(named, DAY_MS)));
    return () => clearTimeout(timer);
  }, [lost, listOver, visible, listAsks, named]);
  const askRow = useCallback(() => { setTries((x) => ({ ...x, n: quick })); void refetch(); }, [refetch, quick]);
  const askList = useCallback(() => { setListAsks(0); readList.current(); }, []);
  const again = over && !sure ? askRow : listOver ? askList : null;
  if (q.data === undefined) return { work: sure ? 'own' : null, again };
  if (!other) return { work: 'own', again: null };
  if (!row || typeof row.project_id !== 'string' || typeof row.name !== 'string') return { work: null, again };
  return { work: { id: on, project: row.project_id, name: row.name, ...(typeof row.server_name === 'string' ? { server: row.server_name } : {}) }, again: null };
}
