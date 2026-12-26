// cardPlace: where a log puts a card that waits for the person, when the card arrives, when its page opens and when Show asks for
// it. What is asked is read before the buttons that answer it: a log at its end showed "Allow once" of a tall card with the command
// it allows above the edge. A card the log's end shows whole is not placed: the log follows its end as ever.
// Used by the agent transcript (SessionView.tsx, ConversationView.tsx) and the Bots page's thread (pages/bots/parts/activityScroll.ts).

/** What stays free over the card. */
export const CARD_GAP = 8;

export interface CardAt {
  /** The card's top in the log's content, and its height. */
  top: number;
  height: number;
  /** The log's visible height. */
  room: number;
  /** The log's scroll place at its end. */
  end: number;
  /** Where the card's question begins (its heading), from the card's top: over it stands only the line that says it waits. Given, a
   *  card a little taller than the log is shown by its end when everything from the question to the buttons fits. */
  asked?: number | undefined;
}

/** The scroll place that shows the card from its start; null when the log's end shows the card whole (or it is not laid out yet). */
export function cardPlace({ top, height, room, end, asked }: CardAt): number | null {
  if (height <= 0 || room <= 0 || top >= end - 1) return null;
  if (asked !== undefined && height > room && height - asked + CARD_GAP <= room) return Math.max(0, Math.ceil(top + height - room));
  // A card that fits by itself (something follows it) is shown whole: the space over it gives way first.
  const over = height > room ? CARD_GAP : Math.min(CARD_GAP, room - height);
  const start = Math.floor(top - over);
  // Whole pixels only: rounded towards its start, a card with hardly any room to spare would lose the last one of its lower edge.
  const whole = height > room ? start : Math.max(start, Math.min(Math.floor(top), Math.ceil(top + height - room)));
  return Math.max(0, whole);
}

/** cardPlace for a card drawn in a log that scrolls by itself. */
export function cardPlaceIn(log: HTMLElement, card: HTMLElement): number | null {
  const a = log.getBoundingClientRect();
  const b = card.getBoundingClientRect();
  const heading = card.querySelector('h3')?.getBoundingClientRect();
  return cardPlace({ top: b.top - a.top - log.clientTop + log.scrollTop, height: b.height, room: log.clientHeight, end: log.scrollHeight - log.clientHeight, asked: heading && heading.top - b.top });
}

/** Show, from outside the log: the card's start for a card taller than its log, else the nearest place that shows it whole. */
export function bringCard(log: HTMLElement | null, card: HTMLElement): void {
  const at = log && card.getBoundingClientRect().height > log.clientHeight ? cardPlaceIn(log, card) : null;
  if (log && at !== null) log.scrollTop = at;
  else card.scrollIntoView?.({ block: 'nearest' });
}
