// Which browsers an agent works in now. The browser itself cannot say it: our agent works by single calls, and only a program that stays
// connected counts there. So it comes from the chat the browser was given to (workers.ts): from the chat at the side while it is open, at
// once and with its steps, else from its computer's list of chats, which the page asks for again while it is in sight. A chat started
// somewhere else that uses a browser by its own choice is not known here.
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  agentHeld, chatListReads, chatListRealm, chatPlace, coreSource, onPinned, pinnedRev, useAgentBackoffRev, useCore, type ChatListIn, type ChatSessionPage,
} from '@core';
import type { ConvBlock } from '@kit/agent/source';
import { selection, targetOf, type Address } from '../logic';
import { atWork, onAtWork, setAtWork, type AtWork } from './atWork';
import { useWorkers, type Worker } from './workers';

const chats = coreSource('ai', { reads: chatListReads });
const LOOK_EVERY = 5000;

// What the open chats say, by chat. An open chat is newer than any list.
const open = new Map<string, { on: boolean; steps: number }>();
let version = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const chatKey = (w: Pick<Worker, 'id' | 'realm' | 'sid'>) => `${w.id}|${w.realm}|${w.sid}`;
function say(key: string, now: { on: boolean; steps: number } | null) {
  const old = open.get(key);
  if (now ? old?.on === now.on && old.steps === now.steps : !old) return;
  if (now) open.set(key, now); else open.delete(key);
  version++;
  for (const l of [...listeners]) l();
}

/** The steps of the turn that runs: those after the person's last message. */
export function stepsNow(blocks: readonly ConvBlock[]): number {
  return blocks.slice(blocks.findLastIndex((b) => b.k === 'user') + 1)
    .reduce((n, b) => (b.k === 'steps' ? n + b.rows.filter((r) => r.kind !== 'note').length : n), 0);
}

/** Whether the agent has to be told that it has the browser again. While it works it asks the browser itself, and a message would only stand
 *  in line; but when its turn ends without another step (`from`: its steps when it got the browser back), it did not notice. */
export function tellNow({ state, steps, from, canSend }: { state: string | undefined; steps: number; from: number | null; canSend: boolean }): 'send' | 'later' | 'no' {
  if (state !== 'idle') return 'later';
  if (from !== null && steps > from) return 'no';
  return canSend ? 'send' : 'later';
}

/** Tells the page what the chat at the side does. `state` undefined or loading: it does not know yet, and the list counts. */
export function useSayWork(worker: Worker, state: string | undefined, blocks: readonly ConvBlock[] | undefined) {
  const key = chatKey(worker);
  const known = state !== undefined && state !== 'loading';
  const steps = known && blocks ? stepsNow(blocks) : 0;
  useEffect(() => { say(key, known ? { on: state === 'running', steps } : null); }, [key, known, state, steps]);
  useEffect(() => () => say(key, null), [key]);
}

/** Keeps the list of agents at work true for these browsers, all the page knows, and answers with it. */
export function useAtWork(rows: readonly Address[]): ReadonlyMap<string, AtWork> {
  const found = useFound(rows);
  useEffect(() => { setAtWork(found); }, [found]);
  return useSyncExternalStore(onAtWork, atWork, atWork);
}

/** Asks for the lists again, while the page is in sight. The menu only looks at what was read. */
export function useLookAtWork(rows: readonly Address[]) { useFound(rows, true); }

function useFound(rows: readonly Address[], look = false): ReadonlyMap<string, AtWork> {
  const core = useCore();
  const workers = useWorkers();
  useAgentBackoffRev();
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const said = useSyncExternalStore(subscribe, () => version, () => version);
  const given = rows.flatMap((row) => { const worker = workers.of(row); return worker ? [{ at: selection(row), worker }] : []; });
  // The chat runs on one of the computers shown here, mostly the browser's own.
  const hosts = [...new Set(given.map((g) => g.worker.id))].flatMap((id) => {
    const row = rows.find((r) => r.computer.id === id);
    if (!row?.computer.server_name || agentHeld(targetOf(row))) return [];
    const target = targetOf(row), { here, realm } = chatListRealm(chatPlace(target, core.realm), core.realm);
    return [{ id, here, ask: { target, realm, page: 1 } satisfies ChatListIn }];
  });
  const on = look && core.account !== null && !core.loggingOut;
  const how = { enabled: on, refetchInterval: on ? LOOK_EVERY : false } as const;
  // An agent that refused all realms at once is asked for its own: another read, under another name.
  const wide = hosts.filter((h) => !h.here), plain = hosts.filter((h) => h.here);
  const answers = [
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', wide.map((h) => h.ask), how),
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessionsHere', plain.map((h) => h.ask), how),
  ];
  const listed = [...wide, ...plain].flatMap(({ id }, i) => {
    const read = answers[i];
    return read?.data && !read.isError ? read.data.sessions.filter((c) => c.state === 'running').map((c) => ({ key: chatKey({ id, realm: c.realm, sid: c.id }), name: c.name })) : [];
  });
  const found = given.flatMap(({ at, worker }): [string, AtWork][] => {
    const key = chatKey(worker), side = open.get(key), row = listed.find((c) => c.key === key);
    if (side ? !side.on : !row) return [];
    return [[at, { name: row?.name || worker.name, ...(side && side.steps > 0 ? { steps: side.steps } : {}) }]];
  });
  const word = JSON.stringify(found);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `word` is what it holds, `said` moves with the open chats
  return useMemo(() => new Map(found), [word, said]);
}
