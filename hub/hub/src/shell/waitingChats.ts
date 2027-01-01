// The chats of every running computer of the chosen realm: the one reading behind "needs you" and "working" in the top bar, at the menu,
// at the bell and on Home. A number that comes from the lists some page happened to read changes with where one has been, so the shell
// reads them itself, once for all pages. Here it says which of them wait; menuWork.ts useAllMenuChats looks at the same answers.
//   - page 1 of each computer's chats, under the same key as the chat list and the menu: one read serves all of them.
//   - READ_MAX computers at most, the top bar's first, as the chat list does it (pages/ai/parts/allChats.logic.ts ALL_MAX).
//   - again LIST_MS after the last answer, whoever asked for it; a hidden page asks for nothing.
//   - a computer whose agent asks for a password is not asked (agentHeld).
//   - `known`: each has answered or failed, or PATIENCE is over (also where the list of computers itself does not come). Until then no place shows a number, so none jumps up later.
//   - `atLeast`: one of them failed, is silent or was not asked, so there may be more: the numbers then say "4+", as the Bots' do.
//   - with one realm chosen, the same computers are asked for all their realms too, only for what waits there: such a chat or Bot counts
//     and has its row everywhere, with its realm's name (live.tsx). Its requests and Bots are read every LIST_MS, its chats only every
//     NOW_MS while nothing waits there: a saved approval, or a chat another program holds, is in no list of requests. A computer that is
//     only in another realm is asked too where the list of computers holds it (`far`); behind a realm's own host the list does not, and
//     then nothing is known of it. No number waits for such a computer, and none says "at least" for it.
// What it only observes, as before: the chosen realm's requests (gates) and Bots, which others in the shell read.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  agentHeld, botNeedsYou, botTasksWaiting, chatListReads, chatListRealm, chatPlace, chatWaits, computerBotsRead, computerHandle, coreSource, everyRealmBotsRead, markPinned, onPinned, pinnedAt, pinnedRev,
  PATIENCE, recentComputers, recentFirst, useAgentBackoffRev, useCore, usePatience, useRealms, useVisible, type BotList, type ChatGatePage, type ChatListIn, type ChatSessionPage, type Target,
} from '@core';
import { chatTitle } from '@kit/ask.pure';
import type { ChatsUnheard } from './context';
import { waitingRows, type WaitingRow } from './waitingChats.logic';

const bots = coreSource('bots', { reads: { computerBots: computerBotsRead, everyRealmBots: everyRealmBotsRead } });
const chats = coreSource('ai', { reads: chatListReads });
const observe = { enabled: false, refetchInterval: false } as const;
const text = (v: unknown) => (typeof v === 'string' ? v : '');

export const READ_MAX = 8;
export const LIST_MS = 60_000;
export { PATIENCE };
/** What a list says of who works and waits holds this long: three of the shell's own readings. */
export const NOW_MS = 3 * LIST_MS;

export interface Host { id: string; project: string; name: string; /** Its server's name, as its address needs it. */ node: string }
/** A Bot that waits in another realm than the chosen one. `row`: what its computer's list says of it. */
export interface FarBot { computerId: string; realm: string; id: string; name: string; row: Readonly<Record<string, unknown>> }
export interface RealmChats { waiting: readonly WaitingRow[]; bots: readonly FarBot[]; known: boolean; atLeast: boolean; /** PATIENCE is over in this place: whoever has not answered by now is not waited for. */ late: boolean }

const openOf = (hosts: readonly Host[]) => hosts.filter((h) => h.node && !agentHeld({ project: { id: h.project }, container: { id: h.id } }));
/** The top bar's, then the ones the person was on before it: the same ones as the chat list reads (allChats.logic.ts followedComputers). */
const currentFirst = (open: readonly Host[], current: string | undefined) => recentFirst(open, recentComputers(current));
/** The computers whose chats the shell reads again and again. */
export const readAgain = (hosts: readonly Host[], current: string | undefined): ReadonlySet<string> => new Set(currentFirst(openOf(hosts), current).slice(0, READ_MAX).map((h) => h.id));
/** A Bot of a list as waitingRows takes it. */
const saysOf = (b: Readonly<Record<string, unknown>>) => ({ id: text(b.id), uid: text(b.uid), realm: text(b.realm), waits: botNeedsYou(b), tasks: botTasksWaiting(b) ?? 0 });
/** One computer's read: page 1 of its chats, of its own realm alone where its agent refused all of them (`here`). */
const readOf = (h: Host, shown: string) => {
  const target = { project: { id: h.project }, container: { id: h.id, server_name: h.node } };
  const { here, realm } = chatListRealm(chatPlace(target, shown), shown);
  return { h, here, ask: { target, realm, page: 1 } satisfies ChatListIn };
};

export interface MoreChats { /** Running computers whose chats are not read. */ left: number; reading: boolean }

/** The chats of the computers past READ_MAX, for the search: read once when a person asks for them (`asked` counts how often), READ_MAX
 *  at a time. The answers lie under the same keys as the others, so useAllMenuChats has them. One that failed, or was read
 *  longer than NOW_MS ago, is in `left`, and is read again when asked for again; while the window
 *  that asked stays open, the latter is read again by itself. */
export function useMoreChats(hosts: readonly Host[] | undefined, asked: number): MoreChats {
  const core = useCore();
  useAgentBackoffRev();
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const reads = currentFirst(openOf(hosts ?? []), core.target?.container.id).slice(READ_MAX).map((h) => readOf(h, core.realm));
  const wide = reads.filter((x) => !x.here), plain = reads.filter((x) => x.here);
  const seen = [
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', wide.map((x) => x.ask), observe),
    ...chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessionsHere', plain.map((x) => x.ask), observe),
  ];
  const all = [...wide, ...plain].map((x, i) => ({ ...x, q: seen[i] }));
  const refused = all.filter((x) => !x.here && x.q?.error?.code === 'realm_scope_unsupported').map((x) => chatPlace(x.ask.target, core.realm)).join('\n');
  useEffect(() => { if (core.realm === 'all' && refused) for (const p of refused.split('\n')) markPinned(p); }, [core.realm, refused]);

  const mayAsk = core.account !== null && !core.loggingOut;
  const has = (x: (typeof all)[number]) => !!x.q?.data && Date.now() - x.q.dataUpdatedAt <= NOW_MS;
  const waits = asked > 0 && mayAsk ? all.filter((x) => !has(x) && !x.q?.isError) : [];
  const failed = useRef<readonly (() => unknown)[]>([]);
  failed.current = all.flatMap((x) => (x.q?.isError ? [() => x.q!.refetch()] : []));
  useEffect(() => { if (asked > 0) for (const again of failed.current) void again(); }, [asked]);
  const next = new Set(waits.slice(0, READ_MAX));
  const once = { enabled: true, refetchInterval: false } as const;
  chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', [...next].filter((x) => !x.here).map((x) => x.ask), once);
  chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessionsHere', [...next].filter((x) => x.here).map((x) => x.ask), once);
  return { left: mayAsk ? all.filter((x) => !has(x) || x.q?.isError).length : 0, reading: waits.length > 0 || (asked > 0 && all.some((x) => x.q?.isFetching)) };
}

/** `hosts`: the running computers, undefined while their list is read (an empty list would pass for "all have answered"). `extra`: the
 *  chats the shell's own look found waiting on the top bar's computer. `asks`: the open chats that wait now (context.tsx openGates).
 *  `far`: the running computers that are only in other realms, as far as the list read holds them. Mounted once (live.tsx). */
export function useRealmChats(hosts: readonly Host[] | undefined, far: readonly Host[], extra: readonly WaitingRow[], asks: ReadonlySet<string>): { chats: RealmChats; /** Kept apart from `chats`, which stay the same object while computers fall silent. */ unheard: ChatsUnheard } {
  const core = useCore();
  const visible = useVisible();
  useAgentBackoffRev();
  useSyncExternalStore(onPinned, pinnedRev, pinnedRev);
  const place = JSON.stringify([core.account, core.realm, core.gen]);
  const current = core.target?.container.id;
  const open = openOf(hosts ?? []);
  const read = currentFirst(open, current).slice(0, READ_MAX).map((h) => readOf(h, core.realm));
  // Once shown, the reads stay on while the page is hidden: that asks nothing, and coming back does not read every computer again.
  const shown = useRef('');
  if (visible) shown.current = place;
  const own = { enabled: core.account !== null && !core.loggingOut && shown.current === place, refetchInterval: LIST_MS } as const;
  // An agent that refused all realms at once is asked for its own: another read, under another name.
  const plain = read.filter((x) => x.here).map((x) => x.ask);
  const wide = read.filter((x) => !x.here).map((x) => x.ask);
  const sWide = chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', wide, own);
  const sPlain = chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessionsHere', plain, own);
  const gWide = chats.useQueries<ChatGatePage, ChatListIn>('chats.gates', wide, observe);
  const gPlain = chats.useQueries<ChatGatePage, ChatListIn>('chats.gatesHere', plain, observe);
  const lists = bots.useQueries<BotList, string>('computerBots', read.map((x) => x.h.id), observe);
  const sessionsOf = ({ here, ask }: (typeof read)[number]) => (here ? sPlain : sWide)[(here ? plain : wide).indexOf(ask)];

  // A chat that waits is never hidden by the chosen realm: the same computers are asked for all their realms too. An agent that cannot
  // answer that is remembered, and not asked again while this realm stays chosen.
  const served = useRealms().rows?.map((r) => r.id);
  const beyond = core.realm === 'all' ? [] : [...read.map((x) => ({ h: x.h, near: true })), ...openOf(far).slice(0, READ_MAX).map((h) => ({ h, near: false }))]
    .map((x) => ({ ...x, ask: { target: readOf(x.h, core.realm).ask.target, realm: 'all', page: 1 } satisfies ChatListIn }))
    .filter((x) => !pinnedAt(chatPlace(x.ask.target, 'all')));
  // The computers where something waits in another realm: their chats are read as often as the others. One that comes to it is read at
  // once, so that a request whose chat no list has named yet gets its title.
  const [busy, setBusy] = useState('');
  const often = beyond.filter((x) => busy.includes(x.h.id)).map((x) => x.ask);
  const seldom = beyond.filter((x) => !busy.includes(x.h.id)).map((x) => x.ask);
  const sOften = chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', often, own);
  const sSeldom = chats.useQueries<ChatSessionPage, ChatListIn>('chats.sessions', seldom, { ...own, refetchInterval: NOW_MS });
  const sBeyond = beyond.map(({ ask }) => (often.includes(ask) ? sOften[often.indexOf(ask)] : sSeldom[seldom.indexOf(ask)]));
  const gBeyond = chats.useQueries<ChatGatePage, ChatListIn>('chats.gates', beyond.map((x) => x.ask), own);
  const bBeyond = bots.useQueries<BotList, Target>('everyRealmBots', beyond.map((x) => x.ask.target), own);

  const cannot = (code: string | null | undefined) => code === 'realm_scope_unsupported';
  const cannotBeyond = (i: number) => [sBeyond[i], gBeyond[i], bBeyond[i]].some((q) => cannot(q?.error?.code));
  const refused = [
    ...read.filter((x) => core.realm === 'all' && !x.here && cannot(sessionsOf(x)?.error?.code)).map((x) => chatPlace(x.ask.target, 'all')),
    // The chat lists ask the same place in All realms, so only their own refusal is remembered there.
    ...beyond.filter((_, i) => cannot(sBeyond[i]?.error?.code)).map((x) => chatPlace(x.ask.target, 'all')),
  ].join('\n');
  useEffect(() => { if (refused) for (const p of refused.split('\n')) markPinned(p); }, [refused]);

  const answered = [
    ...read.map((x, i) => [sessionsOf(x), lists[i]]),
    ...beyond.flatMap((x, i) => (!x.near || cannotBeyond(i) ? [] : [[sBeyond[i], gBeyond[i], bBeyond[i]]])),
  ].map((said) => (said.every((q) => !!q?.data && !q.isError) ? 'yes' : said.every((q) => !!q?.data || !!q?.isError) ? 'failed' : 'waits'));
  /** Whose answer each of `answered` is. */
  const asked = [...read.map((x) => x.h), ...beyond.flatMap((x, i) => (!x.near || cannotBeyond(i) ? [] : [x.h]))];
  // Each computer has its own wait: one that starts later is asked first, and is not called silent while its first read is on its way.
  // One that did not answer stays so while it is asked again, until it answers: its name does not come and go with every try.
  const lost = useRef<{ place: string; ids: ReadonlySet<string> }>({ place, ids: new Set() });
  const wasLost = (id: string) => lost.current.place === place && lost.current.ids.has(id);
  const isOver = usePatience(asked.filter((h, i) => answered[i] === 'waits' && !wasLost(h.id)).map((h) => `${place}|${h.id}`));
  const isLost = (h: Host, i: number) => answered[i] === 'failed' || (answered[i] === 'waits' && (wasLost(h.id) || isOver(`${place}|${h.id}`)));
  const lostNow = new Set(asked.filter(isLost).map((h) => h.id));
  lost.current = { place, ids: lostNow };
  // Which place the wait is over in, and which one is known. Once known it stays so: a computer that starts later adds to the number.
  const [late, setLate] = useState('');
  useEffect(() => {
    if (!visible) return undefined;
    const id = setTimeout(() => setLate(place), PATIENCE);
    return () => clearTimeout(id);
  }, [place, visible]);
  const knownIn = useRef('');
  if (late === place || (hosts !== undefined && !answered.includes('waits'))) knownIn.current = place;

  const rows = core.account && !core.loggingOut ? waitingRows(read.map((x, i) => {
    const { h, here, ask } = x;
    const s = sessionsOf(x);
    const g = (here ? gPlain : gWide)[(here ? plain : wide).indexOf(ask)];
    const list = lists[i];
    return {
      id: h.id, handle: computerHandle({ id: h.id, name: h.name }),
      sessions: s?.data && !s.isError ? s.data.sessions : null,
      gates: g?.data && !g.isError ? g.data.gates : null,
      open: [...asks].flatMap((k) => (k.startsWith(h.id + '|') ? [k.slice(h.id.length + 1)] : [])),
      gatesNewer: !!g?.data && !g.isError && g.data.omitted === 0 && g.data.total <= g.data.gates.length && g.dataUpdatedAt > (s?.dataUpdatedAt ?? 0),
      bots: list?.data && !list.isError ? list.data.items.map(saysOf) : [],
    };
  }), core.realm, { waits: chatWaits, title: (x) => chatTitle(x.name, x.firstMessage) }) : [];
  // The others: of a realm this login serves, or started in All realms.
  const other = (r: string) => r !== core.realm && (r === 'global' || !!served?.includes(r));
  const signedIn = core.account !== null && !core.loggingOut;
  const botsAt = (i: number) => { const q = bBeyond[i]; return q?.data && !q.isError ? q.data : undefined; };
  const farBots = signedIn ? beyond.flatMap(({ h }, i) => (botsAt(i)?.bots ?? []).flatMap((b): FarBot[] => {
    const row = other(b.realm) ? botsAt(i)?.items.find((r) => r.id === b.id && r.realm === b.realm) : undefined;
    return row && botNeedsYou(row) ? [{ computerId: h.id, realm: b.realm, id: b.id, name: b.name, row }] : [];
  })) : [];
  const elsewhere = signedIn ? waitingRows(beyond.map(({ h }, i) => {
    const s = sBeyond[i], g = gBeyond[i];
    return {
      id: h.id, handle: computerHandle({ id: h.id, name: h.name }),
      sessions: s?.data && !s.isError ? s.data.sessions : null,
      gates: g?.data && !g.isError ? g.data.gates : null,
      open: [...asks].flatMap((k) => (k.startsWith(h.id + '|') ? [k.slice(h.id.length + 1)] : [])),
      gatesNewer: !!g?.data && !g.isError && g.data.omitted === 0 && g.data.total <= g.data.gates.length && g.dataUpdatedAt > (s?.dataUpdatedAt ?? 0),
      // Only those that count here: an agent of any other Bot has its own row.
      bots: (botsAt(i)?.items ?? []).map(saysOf).filter((b) => farBots.some((x) => x.computerId === h.id && x.realm === b.realm && x.id === b.id)),
    };
  }), other, { waits: chatWaits, title: (x) => chatTitle(x.name, x.firstMessage) }) : [];
  const busyNow = [...new Set(elsewhere.map((r) => r.id))].sort().join(' ');
  useEffect(() => setBusy(busyNow), [busyNow]);
  const has = new Set(rows.map((r) => r.id));
  const now: RealmChats = {
    // A computer whose lists say nothing keeps what the shell's own look found there.
    waiting: [...rows, ...extra.filter((r) => !has.has(r.id) && !read.some((x) => x.h.id === r.id)), ...elsewhere],
    bots: farBots,
    known: knownIn.current === place,
    late: late === place,
    atLeast: hosts === undefined || open.length > read.length || answered.some((a) => a !== 'yes'),
  };
  const unheardNow: ChatsUnheard = {
    unread: [...new Set([...lostNow, ...(hosts ?? []).filter((h) => !open.includes(h)).map((h) => h.id)])].sort(),
    unasked: open.filter((h) => !read.some((x) => x.h.id === h.id)).map((h) => h.id).sort(),
    asking: asked.some((h, i) => answered[i] === 'waits' && !lostNow.has(h.id)),
  };
  const key = JSON.stringify(now), unheardKey = JSON.stringify(unheardNow);
  const same = useMemo(() => now, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` is all of it: the same rows keep the same list
  const unheard = useMemo(() => unheardNow, [unheardKey]); // eslint-disable-line react-hooks/exhaustive-deps -- as above
  return { chats: same, unheard };
}
