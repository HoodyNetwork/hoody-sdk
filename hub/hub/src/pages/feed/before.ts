// What was answered before this visit, for "Earlier cards": the line of cards knows only the ones that came since the page was opened.
// Pure: no React, no request. The Map holds every question that was ever decided, the messages to the Bot hold the last answers that
// have no place there. Both come from the agent, so all of it stands there again after a reload and on another device.
import type { Card, Place, Work, WorkItem } from './types';

export interface Before {
  key: string;
  question: string;
  /** What was decided, in the person's words; '' where it was ignored. */
  value: string;
  /** An answer without words of its own: an idea that was wanted, a finished thing that is not right. */
  says?: 'card.yes' | 'card.notForMe';
  /** Its place on the Map, where it can be changed; '' when it has none. */
  place: string;
  /** The card it was answered on, to open it; '' where the agent does not name it. */
  card: string;
  at: number;
}
/** The agent names an answer to an idea or to a finished thing by its card. */
const cardIn = (id: string): string => /^(?:idea|outcome):([^:]+)/.exec(id)?.[1] ?? '';

/** What the Bot is told without a card: the goal, the folder, a wish, words about what is being made, what was wrong with a sheet. */
const NO_CARD: readonly string[] = ['goal', 'folder', 'wish', 'words', 'measured'];
const SAYS: Partial<Record<string, Before['says']>> = { wanted: 'card.yes', again: 'card.notForMe' };
/** Taken back, left to the Bot, or answered for the person: nothing they said. */
const isNoAnswer = ({ what, value }: WorkItem): boolean => what === 'open' || what === 'for_you' || (value === '' && !SAYS[what]);

/** The newest first, each question once. `shown`: the cards of this visit, which stand there themselves. */
export function beforeOf(places: readonly Place[] | undefined, work: Work | null | undefined, shown: readonly Card[]): Before[] {
  const isShown = (id: string, card = ''): boolean => shown.some((c) => c.id === card || (c.place !== '' && c.place === id) || id === c.id || id === `idea:${c.id}` || id.startsWith(`outcome:${c.id}`));
  const all = new Map<string, Before>();
  for (const p of places ?? []) {
    if ((p.state === 'decided' || p.state === 'ignored') && !isShown(p.id, p.card)) all.set(p.id, { key: p.id, question: p.question, value: p.state === 'ignored' ? '' : p.value, place: p.id, card: p.card, at: p.at });
  }
  // The newest message first: of a matter that went out twice its last answer stands. What the Map has is as new as the Map says.
  // What is open again there, or on its way to the Bot as open, is no answer any more, though no message has said so yet.
  const takenBack = new Set([
    ...(places ?? []).filter((p) => p.state === 'open' || p.state === 'for_you').map((p) => p.id),
    ...(work?.waiting ?? []).filter((i) => i.what === 'open').map((i) => i.id),
  ]);
  for (const news of work?.sent ?? []) {
    for (const item of news.items) {
      if (NO_CARD.includes(item.what) || all.has(item.id) || takenBack.has(item.id) || isShown(item.id)) continue;
      if (isNoAnswer(item)) takenBack.add(item.id);
      else {
        const says = item.value === '' ? SAYS[item.what] : undefined;
        all.set(item.id, { key: item.id, question: item.question, value: item.value, ...(says ? { says } : {}), place: '', card: cardIn(item.id), at: news.at });
      }
    }
  }
  return [...all.values()].sort((a, b) => b.at - a.at);
}
