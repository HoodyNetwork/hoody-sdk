// What Home can say at once: who one talks with (Bots and chats) and their last words, what they do now, and what happened since the last
// visit. Only from reads the Hub makes anyway; what is not known is left out, never guessed.
import { useBotActivity } from '@core';
import { usePageLink, useShellData, useStrings } from '@kit';
import { botHref, useAllMenuChats, useMenuBots } from '@kit/atWork';
import { fewNames, saidOf } from '../away/AwayList';
import { useAway } from '../away/read';
import type { AwayKind, AwayRow } from '../away/rows';
import awayStrings from '../away/strings.en.json';
import { placeOf } from '../away/WhileAway';
import type { Overview } from '../data';
import { links } from '../links';
import { tileTarget } from '../logic';

export type Provider = ReturnType<typeof useAllMenuChats>[number]['provider'];

/** Somebody one talks with. */
export interface Talk {
  readonly id: string;
  /** The name the lists of what waits know it by. */
  readonly ref: string;
  readonly kind: 'bot' | 'chat';
  /** A Bot's key; '' for a chat. */
  readonly key: string;
  readonly name: string;
  readonly provider?: Provider;
  readonly computer: string;
  readonly on: string;
  readonly href: string;
  readonly at: number | null;
  readonly waits: boolean;
  readonly works: boolean;
  /** Its own words: what it asks, else what it said last; '' where nothing is known. */
  readonly says: string;
  /** What a Bot is for, as the person wrote it. */
  readonly role: string;
  readonly tasks: number;
}
export interface Done {
  readonly id: string;
  readonly kind: AwayKind | 'chat';
  /** A chat's realm and number. */
  readonly ref?: string;
  readonly provider?: Provider;
  readonly who: string;
  readonly says: string;
  /** The name of its computer, and its id where that is known. */
  readonly on: string;
  readonly home?: string;
  readonly exit?: number;
  readonly at: number;
  readonly bad: boolean;
  readonly href: string;
}
export interface Facts {
  readonly talks: readonly Talk[];
  readonly done: readonly Done[];
  /** What happened is still being read. */
  readonly reading: boolean;
  /** What did not answer, as a sentence; '' when everything did. */
  readonly unread: string;
  /** Asks it once more. */
  readonly again: () => void;
  readonly since: number | null;
  readonly now: number;
}

const BAD: ReadonlySet<AwayKind> = new Set(['failed', 'runFailed', 'ended', 'runLost']);
/** Without a last visit: the last day. */
const DAY = 86_400_000;
/** An agent's chat, from its address (chatTail): its realm and its own number. */
const refOf = (tail: string): string => { const m = /^\/c\/([^?]+)\?(.*)$/.exec(tail); return m?.[1] ? `${new URLSearchParams(m[2]).get('realm') ?? ''}/${decodeURIComponent(m[1])}` : ''; };
/** A sentence shorter than this ("Here they are.") says too little alone. */
const SHORT = 24;
/** The first sentence of what a Bot said, with the next one where it is a short one; the whole of it is in its chat, one press away. */
export const firstSentence = (text: string): string => {
  const all = text.trim();
  for (const end of all.matchAll(/[。！？]|[.!?؟](?=\s|$)/gu)) {
    if (/[。！？]/.test(end[0]) || end.index + 1 >= SHORT) return all.slice(0, end.index + 1);
  }
  return all;
};

export function useFacts(ov: Overview): Facts {
  const a = useStrings(awayStrings);
  const data = useShellData();
  const bots = useMenuBots();
  const chats = useAllMenuChats();
  const read = useAway(ov.computers, ov.listWhole);
  const activity = useBotActivity();
  const pages = { mail: usePageLink('mail'), programs: usePageLink('programs'), computers: usePageLink('computers'), schedules: usePageLink('schedules'), bots: usePageLink('bots'), ai: usePageLink('ai') };
  const nameOf = (id: string) => data.computers.find((c) => c.id === id)?.name ?? '';
  const quote = new Map(read.away.rows.filter((r) => r.kind === 'said').map((r) => [r.id.slice('said:'.length), r.quote ?? ''] as const));
  const last = new Map((activity ?? []).flatMap((x) => x.bots.map((b) => [b.key, b.at] as const)));

  const talks: Talk[] = [
    ...(pages.bots ? bots : []).map((b): Talk => ({
      id: `bot:${b.key}`, ref: b.key, kind: 'bot', key: b.key, name: b.name, computer: b.computer, on: nameOf(b.computer), href: botHref(pages.bots!.href, b.key, b.realm, data.realmId),
      at: b.at ?? last.get(b.key) ?? null, waits: b.waiting, works: b.running && !b.waiting, says: b.ask || quote.get(b.key) || '', role: b.role, tasks: b.tasks,
    })),
    ...(pages.ai ? chats : []).map((c): Talk => ({
      id: `chat:${c.tail}`, ref: refOf(c.tail), kind: 'chat', key: '', name: c.title, provider: c.provider, computer: c.computer.id, on: c.computer.name, href: pages.ai!.href + c.tail,
      at: c.at || null, waits: c.waiting, works: c.active && !c.waiting, says: '', role: '', tasks: 0,
    })),
  ].sort((x, y) => Number(y.waits) - Number(x.waits) || Number(y.works) - Number(x.works) || (y.at ?? 0) - (x.at ?? 0));

  const whoOf = (r: AwayRow): string => r.who || (r.kind === 'mail' ? a('who.mail') : r.kind === 'linkNew' || r.kind === 'linkOn' ? a('who.link') : r.kind === 'ended' ? a('who.program') : a('who.schedule'));
  const now = read.now || Date.now(), from = read.away.since ?? now - DAY;
  // A chat whose agent worked since and now rests has finished its turn: its answer stands there. One whose list was read too long ago
  // may still be working, so nothing is said of it.
  const old = new Set(chats.filter((c) => c.old).map((c) => `chat:${c.tail}`));
  const rested = talks.filter((x) => x.kind === 'chat' && !x.waits && !x.works && !old.has(x.id) && x.at !== null && x.at > from).map((x): Done => ({ id: x.id, kind: 'chat', ref: x.ref, provider: x.provider, who: x.name, says: '', on: x.on, home: x.computer, at: x.at!, bad: false, href: x.href }));
  const happened = read.away.rows.map((r): Done => {
    const { page, path } = placeOf(r, ov.computers);
    return { id: r.id, kind: r.kind, who: whoOf(r), says: r.kind === 'said' ? firstSentence(r.quote ?? '') : saidOf(r, a), on: r.computer ?? '', exit: r.exit, at: r.at, bad: BAD.has(r.kind), href: tileTarget(pages[page], path)?.href ?? links.home };
  });
  const done = [...happened, ...rested].sort((x, y) => y.at - x.at);

  const { missing, noAccount } = read.away;
  // While the first computer is being made nothing can have happened yet, so nothing is missed.
  const unread = ov.firstMaking ? '' : noAccount ? a('missing.account') : missing.length > 0 ? a('missing', { names: fewNames(missing) }) : '';
  return { talks, done, reading: read.away.state === 'reading', unread, again: read.again, since: read.away.since, now };
}
