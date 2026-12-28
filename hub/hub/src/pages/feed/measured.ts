// A finished sheet of paper is looked over for faults before its card comes: words cut off, words on each other. The page does that,
// for it is what draws the sheet (parts/Measuring.tsx), and the agent gives a faulty one back to the Bot. Here is what that means for
// everything else: until a sheet was looked over, or nobody could, the page takes it as still being worked on. Pure, but for what was
// found out here once and is kept in memory.
//
// The faults go to the agent and are never shown to the person.
import { isStandalone } from '@core';
import type { Card, FeedPage, Making, Outcome, OutcomeFile, Ready, Work } from './types';

/** One file of a finished card that nobody has looked over. `name`: this very text of it, so another text is another file. */
export interface ToMeasure { name: string; card: string; point: number; n: number; sum: string }

const isAsked = (f: OutcomeFile): boolean => f.measure === true && f.kind === 'page' && f.change !== 'deleted';
const askedIn = (card: string, { point, files }: Outcome): ToMeasure[] =>
  files.flatMap((f, n) => (isAsked(f) ? [{ name: JSON.stringify([card, point, n, f.sum]), card, point, n, sum: f.sum }] : []));

/** Whether this page can look a sheet over at all: the Hub in one file lets no script run in a frame. */
export const canMeasure = (): boolean => !isStandalone();

/** Whether this card can still go back to the Bot, so that nobody says yet that it is finished. */
export const mayGoBack = (card: Card): boolean => canMeasure() && (card.outcomes ?? []).some((o) => askedIn(card.id, o).length > 0);

const isEnd = (state: string | undefined): boolean => state === 'done' || state === 'not_done';
/** Those that ended count as being worked on. */
function stillAt(work: Work, isHeld: (point: number, news: string) => boolean, making: Making | undefined): Work {
  let more = 0;
  const sent = work.sent.map((news) => ({
    ...news,
    items: news.items.map((item) => {
      if (item.point === undefined || !isEnd(item.state) || !isHeld(item.point, news.id)) return item;
      more++;
      return { ...item, state: 'working' as const, card: '' };
    }),
  }));
  const now = work.making ?? making;
  return more === 0 && now === work.making ? work : { ...work, sent, onTheWay: work.onTheWay === null ? null : work.onTheWay + more, ...(now ? { making: now } : {}) };
}

/** What the agent said, without the finished things that were not looked over: `held`. A card with several results comes with the
 *  others. `making`: what was being made a moment ago; when that is one of them, it is still being made. */
export function holdBack(page: FeedPage, isFree: (name: string) => boolean, making: Making | undefined): { page: FeedPage; held: ToMeasure[]; order: string[] } {
  const held: ToMeasure[] = [];
  const cards = page.cards.flatMap((card): Card[] => {
    if (card.state !== 'waiting' || !card.outcomes) return [card];
    const outcomes = card.outcomes.filter((o) => {
      const asked = askedIn(card.id, o).filter((f) => !isFree(f.name));
      held.push(...asked);
      return asked.length === 0;
    });
    return outcomes.length === card.outcomes.length ? [card] : outcomes.length > 0 ? [{ ...card, outcomes }] : [];
  });
  const waiting = page.cards.filter((c) => c.state === 'waiting');
  if (held.length === 0) return { page, held, order: waiting.map((c) => c.id) };
  const points = new Set(held.map((f) => f.point));
  const goesOn = making && points.has(making.point) ? making : undefined;
  const isHeld = ({ card, outcome }: Ready): boolean => held.some((f) => f.card === card && f.point === outcome.point);
  const feed = {
    ...page.feed, ...(page.feed.ready ? { ready: page.feed.ready.filter((r) => !isHeld(r)) } : {}),
    ...(page.feed.work ? { work: stillAt(page.feed.work, (point) => points.has(point), goesOn) } : {}),
  };
  // A card that is held back waits all the same, so nobody says that there is nothing more. Only what is still shown as being made
  // stands where cards do when none waits.
  const isMade = (c: Card): boolean => goesOn !== undefined && !cards.some((x) => x.id === c.id) && c.outcomes?.some((o) => o.point === goesOn.point) === true;
  return { page: { ...page, feed, cards }, held, order: waiting.filter((c) => !isMade(c)).map((c) => c.id) };
}

/** The list of Feeds can be ahead of the cards, and says nothing of what is to be looked over: what ended meanwhile is news only when
 *  it comes with the cards. */
export function notBefore(listed: Work | null | undefined, known: Work | null | undefined): Work | null | undefined {
  if (!listed || !known) return listed;
  const ended = new Set(known.sent.flatMap((news) => news.items.filter((i) => isEnd(i.state)).map((i) => `${news.id}/${i.point}`)));
  const isNews = (point: number, news: string): boolean => !ended.has(`${news}/${point}`);
  const isAny = listed.sent.some((news) => news.items.some((i) => i.point !== undefined && isEnd(i.state) && isNews(i.point, news.id)));
  return isAny ? stillAt(listed, isNews, known.making) : listed;
}

// ── what a frame has said ─────────────────────────────────────────────────────────

/** The most the agent counts, and the most of each. */
const FAULTS = 20;
const LETTERS = 200;

/** `null` in each: that was not measured, which never means that all is well. */
export interface Measured {
  /** Styles in the text of a page count for nothing in the frames of this Hub. */
  isBare: boolean;
  faults: string[] | null;
  gap: number | null;
  sizes: number[] | null;
  /** How large a page is that is no sheet, where that was asked. */
  size?: { w: number; h: number };
}
/** No picture is larger than this, on either side. */
const SIDE_MOST = 16_000;
const sideOf = (v: unknown): number => (typeof v === 'number' && v >= 1 ? Math.min(SIDE_MOST, Math.ceil(v)) : 0);
const listOf = <T,>(v: unknown, isOne: (x: unknown) => x is T): T[] | null => (Array.isArray(v) && v.every(isOne) ? v : null);
/** What came out of a frame, where it is what the script in it says; anything else is no answer. */
export function measuredOf(raw: unknown): Measured | null {
  if (typeof raw !== 'object' || raw === null || !('isBare' in raw) || typeof raw.isBare !== 'boolean') return null;
  const { isBare, faults, gap, sizes, wide, high } = raw as { isBare: boolean; faults?: unknown; gap?: unknown; sizes?: unknown; wide?: unknown; high?: unknown };
  const [w, h] = [sideOf(wide), sideOf(high)];
  const isShare = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= 1;
  return {
    isBare, gap: isShare(gap) ? gap : null, sizes: listOf(sizes, isShare),
    faults: listOf(faults, (x): x is string => typeof x === 'string')?.slice(0, FAULTS).map((x) => [...x].slice(0, LETTERS).join('')) ?? null,
    ...(w > 0 && h > 0 ? { size: { w, h } } : {}),
  };
}

/** What is known about the gap of a sheet: how far down it is, and how large each answer stands in it. A key without a value was asked
 *  about, and nobody could say. */
export interface Gap { y: number | undefined; sizes: Readonly<Record<string, number | undefined>> }
const gaps = new Map<string, Gap>();
const GAPS_KEPT = 20;
export const knownGap = (html: string): Gap | undefined => gaps.get(html);
export function noteGap(html: string, words: readonly string[], found: Measured | null): void {
  const was = gaps.get(html);
  gaps.delete(html);
  gaps.set(html, { y: found?.gap ?? was?.y, sizes: { ...was?.sizes, ...Object.fromEntries(words.map((w, i) => [w, found?.sizes?.[i]])) } });
  if (gaps.size > GAPS_KEPT) gaps.delete(gaps.keys().next().value!);
}

/** Whether styles count in the frames here. null: no frame has said it yet. */
let bare: boolean | null = null;
const listeners = new Set<() => void>();
export function listenBare(tell: () => void): () => void {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}
export const isBareKnown = (): boolean => bare !== null || !canMeasure();
/** Until a frame has said that they do, they do not: so nothing stands in one without its look, not for a moment. */
export const isBare = (): boolean => bare ?? true;
export function noteBare(is: boolean): void {
  if (bare === is) return;
  bare = is;
  for (const tell of [...listeners]) tell();
}
export function forgetMeasured(): void {
  gaps.clear();
  bare = null;
}
