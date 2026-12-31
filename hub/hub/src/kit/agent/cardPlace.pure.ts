// Where a log puts a card that waits for the person, from numbers alone: the rule the page (cardPlace.ts) and the terminal
// (cardPlace.term.ts) share.

/** What stays free over the card, and under its two answers where the log stops there. */
export const CARD_GAP = 8;

export interface CardAt {
  /** The card's top in the log's content, and its height. */
  top: number;
  height: number;
  /** The log's visible height. */
  room: number;
  /** The log's scroll place at its end. */
  end: number;
  /** Where the card's question begins (its heading), from the card's top: over it stands only the line that says it waits, or which
   *  of several requests it is. Given, a card a little taller than the log is shown by its end when everything from the question to
   *  the buttons fits. */
  asked?: number | undefined;
  /** Where "Allow once" and "Deny" end, from the card's top (answerEdge). Given, a card taller than the log is shown from its start
   *  where both are whole from there, else moved just as far as they need, while its question stays in sight: what follows them can
   *  be scrolled to. */
  answers?: number | undefined;
}

/** The scroll place that shows the card from its start, or its question with both answers where the start would cut them; null when the
 *  log's end shows the card whole (or it is not laid out yet). */
export function cardPlace({ top, height, room, end, asked, answers }: CardAt): number | null {
  if (height <= 0 || room <= 0 || top >= end - 1) return null;
  if (asked !== undefined && height > room) {
    // The place from which both answers are whole: before or at the card's start, it is shown from there, with every line over them.
    const both = answers === undefined ? Infinity : Math.ceil(top + answers + CARD_GAP - room);
    if (both > top - CARD_GAP && height - asked + CARD_GAP <= room) return Math.max(0, Math.ceil(top + height - room));
    if (both <= top + asked) return Math.max(0, both, Math.floor(top - CARD_GAP));
  }
  // A card that fits by itself (something follows it) is shown whole: the space over it gives way first.
  const over = height > room ? CARD_GAP : Math.min(CARD_GAP, room - height);
  const start = Math.floor(top - over);
  // Whole pixels only: rounded towards its start, a card with hardly any room to spare would lose the last one of its lower edge.
  const whole = height > room ? start : Math.max(start, Math.min(Math.floor(top), Math.ceil(top + height - room)));
  return Math.max(0, whole);
}

/** Two edges of a box on the screen. */
export type Span = { top: number; bottom: number };
