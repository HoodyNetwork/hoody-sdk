// What the one line over the cards says about the Bot (parts/BotLine.tsx). Pure: no React, no clock.
//
// Everything it can say takes the same place, always in this one line and never beside each other. It goes by each single answer of
// the person and never by a whole message: one of three can be done while the Bot is still at the others. On a card that was answered
// the line speaks of that answer; on any other card, of what is new, then of what is on its way, then of what happened last.
//
// "Done" is said only where the Bot said so itself. "Answered" is all that is known otherwise.
import type { DeckState, FileTrouble, Press } from './deck';
import { isAnswered, isIgnored } from './ignore';
import { oneLine } from './words';
import type { Card, Dispatch, ItemState, NoCard, OverWhy, SentNews, Work, WorkItem } from './types';

/** Whether the Bot hears of this press. A "no" to an idea, "Good" to a finished thing, "Not now" and what should be different in a draft
 *  of the Feed's own (it writes the new one itself) stay with the Feed. */
export const isTold = (card: Pick<Card, 'kind'>, { kind }: Pick<Press, 'kind'>): boolean =>
  kind === 'own' || kind === 'choice' || kind === 'take_all' || (card.kind === 'idea' && kind === 'good') || (card.kind === 'outcome' && kind === 'not_for_me');

/** Whether the Bot gets this press by itself, in some seconds. While the Feed is paused, has no Bot or only asks, it stays here. */
export const goesOut = (card: Pick<Card, 'kind'>, press: Pick<Press, 'kind'>, work: Work | null | undefined): boolean =>
  isTold(card, press) && (work?.state === 'waits' || work?.state === 'sending' || work?.state === 'idle');

export type Say =
  /** `undo`: the key of the press that can still be taken back, `until` when, where that is known. `trouble`: the Bot is to hear of it
   *  and cannot be reached now, in the agent's words ('' where it has none). */
  | { is: 'sent' | 'noted' | 'ignored'; undo: string | null; until: number | null; trouble?: string }
  /** A card was just gone past: it comes back later, or it was a finished thing and is found under Made. */
  | { is: 'later' | 'next' }
  /** `since`: when the Bot began, 0 where that is not known. */
  | { is: 'working'; since: number }
  /** The Bot is at work, and says at what. */
  | { is: 'making'; what: string }
  /** The Bot has replied, and a helper of it goes on. */
  | { is: 'helps' }
  | { is: 'no_bot' | 'off' | 'none' | 'rest' }
  | { is: 'answered'; text: string; reply: number | null }
  /** The Bot has it in mind and makes nothing of it now, in its own sentence. */
  | { is: 'keeps'; text: string }
  /** What somebody said in Improve was taken. `wish`: its id, to take it back; '' where that is not known. */
  | { is: 'wish'; text: string; wish: string }
  /** The agent took no answer to this card any more; with `why` only its files are missing, and the card is open again. */
  | { is: 'refused'; card: string; why?: FileTrouble }
  /** The Bot says so itself. `card` shows it, `title` in one line ('' where it is not known here), `more`: so many others with it. */
  | { is: 'done' | 'not_done'; title: string; card: string; more: number }
  | { is: 'asks'; title: string; card: string }
  | { is: 'over'; why: OverWhy; news: string }
  /** The last answers got no card of their own. */
  | { is: 'no_card'; code: NoCard['code']; message: string }
  | { is: 'trouble'; text: string }
  /** No connection, and the page knows it: `count` answers are kept here, and `undo` takes the last one back. */
  | { is: 'offline'; undo: string | null; count: number };

/** One answer the Bot was sent, with its message. */
export interface Matter { item: WorkItem; news: SentNews; state: ItemState }
/** An older agent says it for the whole message only. That it was answered says nothing about what became of each. */
const stateOf = (item: WorkItem, news: SentNews): ItemState => item.state ?? (news.state === 'answered' ? 'said' : news.state);
/** The newest message first. */
export const mattersOf = (work: Work): Matter[] => work.sent.flatMap((news) => news.items.map((item) => ({ item, news, state: stateOf(item, news) })));
const isOnItsWay = ({ state }: Matter): boolean => state === 'sent' || state === 'working';
/** The Bot has something of the person's already; what only waits to be sent does not count. */
export const isAtWork = (work: Work): boolean => mattersOf(work).some(isOnItsWay);
/** Nothing comes of it, so nothing is said about it: words about what is being made and what was wrong with a sheet (measured.ts), once
 *  the Bot has replied (what became of them comes with that thing), and a question that was ignored. */
const isSettled = ({ item, state }: Matter): boolean => ((item.what === 'words' || item.what === 'measured') && state === 'said') || state === 'ignored';

/** Every one that was sent as words about what is being made. */
export const toldTo = (work: Work): WorkItem[] => [...work.waiting, ...work.sent.flatMap((n) => n.items)].filter((i) => i.what === 'words');
/** Whether these words are among them. `known`: the names of those that were there before the press. */
export const isToldTo = (work: Work, text: string, known: readonly string[]): boolean => toldTo(work).some((i) => !known.includes(i.id) && oneLine(i.value) === oneLine(text));

/** The agent names a matter by its place on the Map, or by the card it is about: with the number of the result behind it, or without
 *  one where the words were about all of them. */
export const isOf = (card: Pick<Card, 'id' | 'place'>) => ({ id }: WorkItem): boolean =>
  id === card.id || (card.place !== '' && id === card.place) || id === `idea:${card.id}` || id === `outcome:${card.id}` || id.startsWith(`outcome:${card.id}:`);

/** Whether a matter that waits or was sent is an answer to this card, under every name the agent has for it: "Take all" is named by the
 *  place of each of its questions, and one the Bot asked once more by the place of before. */
const isAnswerTo = (card: Pick<Card, 'id' | 'place'> & Partial<Pick<Card, 'items'>>): ((i: WorkItem) => boolean) => {
  const isIt = isOf(card);
  return (i) => isIt(i) || i.askedAgain === card.id || card.items?.some(({ place }) => place !== '' && place === i.id) === true;
};

/** Whether the agent still holds the answer to this card back, so it can be taken back there. Its state is one for all answers, also
 *  those for another Bot; which of them wait only the two lists say. After a failure it tries again by itself, and until then they wait.
 *  An older agent does not say what waits for another Bot (`forOthers` is missing): while it says that something waits, it can be this one. */
export function stillWaits(work: Work | null | undefined, card: (Pick<Card, 'id' | 'place'> & Partial<Pick<Card, 'items'>>) | undefined): boolean {
  if (!work || !card || (work.state !== 'waits' && work.state !== 'sending' && work.state !== 'trouble')) return false;
  if (work.state === 'waits' && work.forOthers === undefined) return true;
  return [...work.waiting, ...(work.forOthers ?? [])].some(isAnswerTo(card));
}

/** The switch "Send my answers to the Bot" counts from its press on as well (`to`; null: nobody is turning it). */
export function turned(work: Work | null, to: Dispatch | null): Work | null {
  if (!work || to === null || work.state === 'no_bot') return work;
  return to === 'off' ? { ...work, state: 'off' } : work.state === 'off' ? { ...work, state: 'idle' } : work;
}

/** What the agent said last, with what is on its way to it from here: an answer counts from its press on, and what was taken back
 *  does not any more: as many as the agent named for that card, in both lists. So the line never says what was true before the press,
 *  however long the agent needs. An answer it does not name is not counted off, also where it can still be taken back (stillWaits). */
export function workNow({ feed, outbox }: Pick<DeckState, 'feed' | 'outbox'>): Work | null {
  const work = feed?.work ?? null;
  if (!work) return null;
  let { waiting, forOthers, onTheWay: count } = work;
  for (const o of outbox) {
    const isIt = isAnswerTo(o.card);
    const named = waiting.filter(isIt).length + (forOthers?.filter(isIt).length ?? 0);
    const waits = named > 0;
    if (o.type === 'undo') {
      if (!waits) continue;
      waiting = waiting.filter((i) => !isIt(i));
      forOthers = forOthers?.filter((i) => !isIt(i));
      if (count !== null) count = Math.max(0, count - named);
    } else if (goesOut(o.card, o.press, work) && !waits && !mattersOf(work).some((m) => isOnItsWay(m) && isIt(m.item))) {
      // Where the agent names it already, only the answer to the press has not come yet.
      waiting = [...waiting, { id: o.card.id, what: o.press.kind === 'good' ? 'wanted' : 'decided', question: o.card.title, value: o.press.value ?? o.press.text ?? '', before: '' }];
      if (count !== null) count++;
    }
  }
  // An Undo gives `waiting` a new list as well, also where only the other one named the answer.
  if (waiting === work.waiting) return work;
  const isEmpty = waiting.length === 0 && (forOthers?.length ?? 0) === 0;
  const state = work.state === 'idle' && !isEmpty ? 'waits' : work.state === 'waits' && isEmpty ? 'idle' : work.state;
  return { ...work, ...(forOthers ? { forOthers } : {}), state, waiting, onTheWay: count };
}

/** How many answers of the person are not dealt with yet: they wait, were sent, or are being worked on. The agent counts them where
 *  it can. */
export const onTheWay = (work: Work | null | undefined): number =>
  work ? work.onTheWay ?? work.waiting.length + mattersOf(work).filter(isOnItsWay).length : 0;

/** What the line says while there is no connection. */
export const offlineSay = ({ takeable, outbox }: Pick<DeckState, 'takeable' | 'outbox'>): Say =>
  ({ is: 'offline', undo: takeable?.key ?? null, count: outbox.filter((o) => o.type === 'answer' && isAnswered(o.card, o.press)).length });

/** The press that can still be taken back: it goes before everything else, for it is over soon. */
export function takesBack({ takeable, given, feed }: Pick<DeckState, 'takeable' | 'given' | 'feed'>): Say | null {
  const g = takeable && Object.values(given).find((x) => x.key === takeable.key);
  if (!g) return null;
  const work = feed?.work, ignored = isIgnored(g.card, g.press);
  return {
    is: ignored ? 'ignored' : goesOut(g.card, g.press, work) ? 'sent' : 'noted', undo: g.key, until: takeable.untilSent ? work?.sendsAt ?? null : null,
    // It waits for the Bot all the same, so "Noted" would hide that it is not there.
    ...(!ignored && work?.state === 'trouble' && isTold(g.card, g.press) ? { trouble: work.trouble } : {}),
  };
}

/** Which Bot hears the answer to this card. The first one of the Feed hears everything but the answers to the other Bots' own questions;
 *  an older agent tells it those too, and names them among what is for it. */
export function heardBy(work: Work | null | undefined, card: Pick<Card, 'id' | 'place' | 'bot' | 'from'> | undefined, first: string): string {
  if (!card) return first;
  const isIt = isOf(card);
  if (work && [...work.waiting, ...work.sent.flatMap((n) => n.items)].some(isIt)) return first;
  return card.bot !== '' && (card.from === 'bot' || work?.forOthers?.some(isIt)) ? card.bot : first;
}

/** What going past this card means. null: it was only read, and nothing is to be said. Only a draft of the Feed's own is found again
 *  under "Made"; what a Bot finished is not in that list. */
export function wentPast({ kind }: Pick<Card, 'kind'>): Say | null {
  if (kind === 'result') return { is: 'next' };
  // Only these the agent brings again.
  return kind === 'question' || kind === 'approval' ? { is: 'later' } : null;
}

// ── what is new ───────────────────────────────────────────────────────────────────

/** What ended, by a name of its own: news once, when it is first seen here. */
export function endedOf(feed: Pick<DeckState, 'feed'>['feed']): string[] {
  const all = feed?.work ? mattersOf(feed.work).filter((m) => !isOnItsWay(m) && !isSettled(m)).map(nameOf) : [];
  return feed?.noCard ? [...all, noCardName(feed.noCard)] : all;
}
const nameOf = ({ item, news, state }: Matter): string => `${news.id}/${item.point ?? item.id}/${state}`;
const noCardName = (n: NoCard): string => `no_card/${n.at}/${n.answers.join()}`;
/** What goes first, when several are new at once: what asks for something, then what is finished. */
const RANK: readonly ItemState[] = ['question', 'done', 'not_done', 'over', 'said', 'noted', 'later'];

export interface Looks {
  /** What has ended a moment ago (endedOf). */
  fresh: readonly string[];
  /** Those of them whose turn it is. What comes meanwhile is said after them and never in their place, whatever it is: "Show it" goes
   *  on leading to the card it names. */
  first?: readonly string[];
  /** A card of the line, by its id. */
  cardOf: (id: string) => Card | undefined;
  /** It is still to come, behind the card on the screen. */
  isAhead: (id: string) => boolean;
}

function ofMatter({ item, news, state }: Matter, more: number, { cardOf }: Looks): Say {
  const card = item.card ?? '';
  switch (state) {
    case 'waits':
    case 'sent': return { is: 'sent', undo: null, until: null };
    case 'working': return news.helps ? { is: 'helps' } : { is: 'working', since: news.beganAt ?? 0 };
    case 'done':
    case 'not_done': return { is: state, title: cardOf(card)?.outcomes?.find((o) => o.point === item.point)?.title ?? '', card, more };
    case 'question': return { is: 'asks', title: cardOf(card)?.title ?? '', card };
    case 'said': return { is: 'answered', text: news.text, reply: news.reply };
    case 'noted':
    case 'later': return item.note ? { is: 'keeps', text: item.note } : { is: 'rest' };
    case 'ignored': return { is: 'rest' };
    case 'over': return { is: 'over', why: news.why ?? '', news: news.id };
  }
}

/** `here`: the card on the screen. null: nothing is known, so nothing is said. That the Bot works is said with what it is making, where
 *  the agent names that. */
export function sayOf(state: Pick<DeckState, 'given' | 'feed'>, here: Card | undefined, looks: Looks): Say | null {
  const say = sayOfWork(state, here, looks);
  const making = state.feed?.work?.making;
  return making && say && SAID_BY_MAKING.includes(say.is) ? { is: 'making', what: making.what } : say;
}
const SAID_BY_MAKING: readonly Say['is'][] = ['working', 'helps', 'none', 'rest'];
function sayOfWork(state: Pick<DeckState, 'given' | 'feed'>, here: Card | undefined, looks: Looks): Say | null {
  const work: Work | null = state.feed?.work ?? null;
  if (!work) return null;
  if (work.state === 'trouble') return { is: 'trouble', text: work.trouble };
  if (work.state === 'no_bot' || work.state === 'off') return { is: work.state };
  const all = mattersOf(work).filter((m) => !isSettled(m));
  // Nothing goes on before somebody signs the Bot in, so that stays, on every card, until the Bot was sent something again.
  const stuck = all.find((m) => m.state === 'over' && m.news.why === 'signed_out' && m.news === work.sent[0]);
  if (stuck) return ofMatter(stuck, 0, looks);
  const g = here && state.given[here.id];
  if (g && isAnswered(g.card, g.press) && g.stands !== 'refused') {
    if (!isTold(g.card, g.press)) return { is: 'noted', undo: null, until: null };
    const isMine = isOf(g.card);
    const mine = work.waiting.some(isMine) ? undefined : all.find((m) => isMine(m.item));
    // Not gone out yet, or not among the last ten any more: that it was sent stays true.
    return mine ? ofMatter(mine, 0, looks) : { is: 'sent', undo: null, until: null };
  }
  // The card on the screen says it itself.
  const turn = (m: Matter): number => (looks.first?.includes(nameOf(m)) ? 0 : 1);
  const news = all.filter((m) => looks.fresh.includes(nameOf(m)) && !(here && m.item.card === here.id)).sort((a, b) => turn(a) - turn(b) || RANK.indexOf(a.state) - RANK.indexOf(b.state));
  if (news[0]) return ofMatter(news[0], news.filter((m) => m.state === 'done' || m.state === 'not_done').length - 1, looks);
  const noCard = state.feed?.noCard;
  const noCardSay: Say | null = noCard ? { is: 'no_card', code: noCard.code, message: noCard.message } : null;
  if (noCard && noCardSay && looks.fresh.includes(noCardName(noCard))) return noCardSay;
  const working = all.find((m) => m.state === 'working');
  if (working) return ofMatter(working, 0, looks);
  if (work.state === 'waits' || work.state === 'sending' || all.some(isOnItsWay)) return { is: 'sent', undo: null, until: null };
  if (noCardSay) return noCardSay;
  if (all.length === 0) return { is: work.sent.length > 0 ? 'rest' : 'none' };
  // What came of the last message. What a card shows is said again only while that card is still to come.
  const isShown = ({ state, item }: Matter): boolean => (state === 'done' || state === 'not_done' || state === 'question' || Boolean(item.card)) && !looks.isAhead(item.card ?? '');
  const last = all.find((m) => m.news === all[0]!.news && !isShown(m));
  return last ? ofMatter(last, 0, looks) : { is: 'rest' };
}

/** The answer the card that is being made goes on from, in words; null: none is being made, or nobody says for which answer. It is
 *  known from the press on, and only where the agent will say it as well: else the words would be there for a moment and go. */
export function comingFrom({ feed, outbox, given }: Pick<DeckState, 'feed' | 'outbox' | 'given'>): string | null {
  if (!feed || feed.noCard === undefined) return null;
  const words = (press: Press): string => press.value ?? press.text ?? '';
  const mine = outbox.findLast((o) => o.type === 'answer' && isAnswered(o.card, o.press) && !outbox.some((u) => u.type === 'undo' && u.key === o.key));
  if (mine?.type === 'answer') return words(mine.press) || null;
  const keys = feed.working.findLast((w) => w.kind === 'cards' && (w.answers?.length ?? 0) > 0)?.answers ?? [];
  const g = Object.values(given).find((x) => x.key === keys.at(-1));
  return g ? words(g.press) || null : null;
}
